import { test } from "node:test";
import assert from "node:assert/strict";
import {
  escapeAndLinkify,
  formatTicketDiffHtml,
  formatValue,
  lineDiff,
  pruneToChanges,
  valuesEqual,
} from "../utils/secretDiff";

test("lineDiff marks added and removed JSON lines", () => {
  const from = '{\n  "host": "old",\n  "port": 1\n}\n';
  const to = '{\n  "host": "new",\n  "port": 1,\n  "region": "eu"\n}\n';
  const lines = lineDiff(from, to);
  assert.ok(lines.some((l) => l.kind === "del" && l.text.includes('"host": "old"')));
  assert.ok(lines.some((l) => l.kind === "add" && l.text.includes('"host": "new"')));
  assert.ok(lines.some((l) => l.kind === "add" && l.text.includes('"region": "eu"')));
});

test("pruneToChanges drops unchanged objects but keeps scalar siblings", () => {
  const pruned = pruneToChanges(
    {
      Keep: { same: true },
      Services: {
        Auditing: "http://audit",
        BrokerUserAuthentication: "http://auth",
        BrokerUserManagement: "http://mgmt",
      },
    },
    {
      Keep: { same: true },
      Services: {
        Auditing: "http://audit",
        BrokerHost: "http://broker",
      },
      ApplicationUrl: { BaseApiUrl: "https://api.example" },
    }
  );
  assert.ok(pruned);
  assert.deepEqual(pruned!.from, {
    Services: {
      Auditing: "http://audit",
      BrokerUserAuthentication: "http://auth",
      BrokerUserManagement: "http://mgmt",
    },
  });
  assert.deepEqual(pruned!.to, {
    ApplicationUrl: { BaseApiUrl: "https://api.example" },
    Services: {
      Auditing: "http://audit",
      BrokerHost: "http://broker",
    },
  });
});

test("pruneToChanges keeps unchanged scalars inside a changed object", () => {
  const pruned = pruneToChanges(
    {
      Sso: {
        Authority: "https://sso.example",
        ClientId: "app",
        Redis: {},
      },
    },
    {
      Sso: {
        Authority: "https://sso.example",
        ClientId: "app",
        Redis: {
          BlockDeviceChannelName: "device_logout_channel",
          BlockedDeviceKey: "devicelogoutstream",
        },
      },
    }
  );
  assert.ok(pruned);
  assert.deepEqual(pruned!.from, {
    Sso: {
      Authority: "https://sso.example",
      ClientId: "app",
      Redis: {},
    },
  });
  assert.deepEqual(pruned!.to, {
    Sso: {
      Authority: "https://sso.example",
      ClientId: "app",
      Redis: {
        BlockDeviceChannelName: "device_logout_channel",
        BlockedDeviceKey: "devicelogoutstream",
      },
    },
  });
});

test("pruneToChanges returns undefined when equal", () => {
  assert.equal(pruneToChanges({ a: 1 }, { a: 1 }), undefined);
});

test("valuesEqual treats object key order as irrelevant", () => {
  assert.equal(valuesEqual({ a: 1, b: 2 }, { b: 2, a: 1 }), true);
  assert.equal(valuesEqual({ a: 1 }, { a: 2 }), false);
});

test("formatTicketDiffHtml omits unchanged objects", () => {
  const html = formatTicketDiffHtml(
    {
      connectionName: "staging",
      mount: "secret",
      path: "apps/api",
      fromVersion: 3,
      toVersion: 8,
    },
    {
      Keep: { huge: "unchanged-block" },
      host: "old",
    },
    {
      Keep: { huge: "unchanged-block" },
      host: "new",
    }
  );
  assert.doesNotMatch(html, /unchanged-block/);
  assert.match(html, /class="del"/);
  assert.match(html, /class="add"/);
  assert.match(html, /&quot;host&quot;: &quot;old&quot;/);
  assert.match(html, /&quot;host&quot;: &quot;new&quot;/);
});

test("escapeAndLinkify turns URLs into anchors", () => {
  const html = escapeAndLinkify('  "url": "https://api.example.com/v1",');
  assert.match(
    html,
    /<a href="https:\/\/api\.example\.com\/v1" target="_blank" rel="noopener noreferrer">https:\/\/api\.example\.com\/v1<\/a>/
  );
  assert.match(html, /&quot;url&quot;/);
});

test("formatTicketDiffHtml hyperlinks URLs in changed lines", () => {
  const html = formatTicketDiffHtml(
    {
      connectionName: "staging",
      mount: "secret",
      path: "apps/api",
      fromVersion: 1,
      toVersion: 2,
    },
    { BaseApiUrl: "https://old.example.com" },
    { BaseApiUrl: "https://new.example.com/path" }
  );
  assert.match(html, /href="https:\/\/old\.example\.com"/);
  assert.match(html, /href="https:\/\/new\.example\.com\/path"/);
});

test("formatValue pretty-prints objects", () => {
  assert.equal(formatValue("plain"), "plain");
  assert.equal(formatValue({ a: 1 }), '{\n  "a": 1\n}');
});
