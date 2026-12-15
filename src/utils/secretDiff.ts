import { SecretData } from "../models/secret";
import { renderSecretDocument } from "../search/document";

export interface TicketDiffContext {
  connectionName: string;
  mount: string;
  path: string;
  fromVersion: number;
  toVersion: number;
}

export type DiffLineKind = "eq" | "add" | "del";

export interface DiffLine {
  kind: DiffLineKind;
  text: string;
}

/** Deep equality via stable JSON (good enough for Vault KV JSON objects). */
export function valuesEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (isPlainObject(value)) {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      out[key] = sortKeys(obj[key]);
    }
    return out;
  }
  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Pretty JSON used for both editor and HTML diffs. */
export function formatValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (value === undefined) {
    return "(undefined)";
  }
  if (value === null) {
    return "null";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value, null, 2);
}

/**
 * Focus the diff on changed branches while keeping scalar siblings for context.
 *
 * - Entirely equal trees → omitted (`undefined`)
 * - Inside a changed object: unchanged nested objects/arrays are dropped, but
 *   unchanged scalars/nulls stay so the parent object remains readable
 * - Changed nested objects are pruned recursively the same way
 */
export function pruneToChanges(
  from: unknown,
  to: unknown
): { from: unknown; to: unknown } | undefined {
  if (valuesEqual(from, to)) {
    return undefined;
  }

  if (isPlainObject(from) && isPlainObject(to)) {
    const fromOut: Record<string, unknown> = {};
    const toOut: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(from), ...Object.keys(to)]);

    for (const key of [...keys].sort()) {
      const hasFrom = Object.prototype.hasOwnProperty.call(from, key);
      const hasTo = Object.prototype.hasOwnProperty.call(to, key);

      if (!hasFrom) {
        toOut[key] = to[key];
        continue;
      }
      if (!hasTo) {
        fromOut[key] = from[key];
        continue;
      }

      if (valuesEqual(from[key], to[key])) {
        // Keep unchanged scalars as context; skip unchanged nested objects/arrays.
        if (isPlainObject(from[key]) || Array.isArray(from[key])) {
          continue;
        }
        fromOut[key] = from[key];
        toOut[key] = to[key];
        continue;
      }

      const nested = pruneToChanges(from[key], to[key]);
      if (!nested) {
        continue;
      }
      fromOut[key] = nested.from;
      toOut[key] = nested.to;
    }

    if (Object.keys(fromOut).length === 0 && Object.keys(toOut).length === 0) {
      return undefined;
    }
    return { from: fromOut, to: toOut };
  }

  // Arrays or scalars that differ: keep both values as-is.
  return { from, to };
}

/**
 * Line-oriented LCS diff of two texts (unified / inline style).
 * Suitable for pretty-printed JSON documents.
 */
export function lineDiff(fromText: string, toText: string): DiffLine[] {
  const a = splitLines(fromText);
  const b = splitLines(toText);
  const n = a.length;
  const m = b.length;

  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ kind: "eq", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: "del", text: a[i] });
      i++;
    } else {
      out.push({ kind: "add", text: b[j] });
      j++;
    }
  }
  while (i < n) {
    out.push({ kind: "del", text: a[i++] });
  }
  while (j < m) {
    out.push({ kind: "add", text: b[j++] });
  }
  return out;
}

function splitLines(text: string): string[] {
  if (text.length === 0) {
    return [];
  }
  return text.replace(/\n$/, "").split("\n");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Escape text and turn http(s) URLs into clickable links. */
export function escapeAndLinkify(text: string): string {
  const urlRe = /https?:\/\/[^\s"'<>\\]+/gi;
  let out = "";
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = urlRe.exec(text)) !== null) {
    out += escapeHtml(text.slice(last, match.index));
    const raw = match[0];
    const url = raw.replace(/[),.;!?]+$/g, "");
    const trailing = raw.slice(url.length);
    const safe = escapeHtml(url);
    out += `<a href="${safe}" target="_blank" rel="noopener noreferrer">${safe}</a>${escapeHtml(trailing)}`;
    last = match.index + raw.length;
  }
  out += escapeHtml(text.slice(last));
  return out;
}

/**
 * Portable HTML: metadata + unified JSON line diff focused on changes,
 * with unchanged scalar siblings kept for context. URLs are hyperlinked.
 */
export function formatTicketDiffHtml(
  ctx: TicketDiffContext,
  fromData: SecretData,
  toData: SecretData
): string {
  const pruned = pruneToChanges(fromData, toData);
  const fromText = pruned
    ? renderSecretDocument(
        isPlainObject(pruned.from) ? (pruned.from as SecretData) : { value: pruned.from }
      )
    : "";
  const toText = pruned
    ? renderSecretDocument(isPlainObject(pruned.to) ? (pruned.to as SecretData) : { value: pruned.to })
    : "";

  const lines = pruned ? lineDiff(fromText, toText) : [];

  const body =
    !pruned || lines.length === 0
      ? `<tr class="eq"><td class="pfx"></td><td class="txt">(no changes)</td></tr>`
      : lines
          .map((line) => {
            const prefix = line.kind === "add" ? "+" : line.kind === "del" ? "−" : "";
            return `<tr class="${line.kind}"><td class="pfx">${prefix}</td><td class="txt">${escapeAndLinkify(line.text)}</td></tr>`;
          })
          .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<title>Vault secret change — ${escapeHtml(ctx.path)}</title>
<style>
  :root {
    color-scheme: light dark;
    --page: #f0f2f5;
    --card: #ffffff;
    --fg: #1f2328;
    --muted: #656d76;
    --border: #d0d7de;
    --shadow: 0 1px 2px rgba(31,35,40,.06), 0 8px 24px rgba(31,35,40,.06);
    --eq-fg: #424a53;
    --eq-bg: transparent;
    --add-bg: #acf2bd;
    --add-fg: #0a3d1a;
    --add-mark: #1a7f37;
    --del-bg: #ffc1c0;
    --del-fg: #6e0b14;
    --del-mark: #cf222e;
    --link: #0969da;
    --pill-bg: #eaeef2;
    --pill-fg: #1f2328;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --page: #0d1117;
      --card: #161b22;
      --fg: #e6edf3;
      --muted: #9da7b3;
      --border: #30363d;
      --shadow: 0 1px 2px rgba(0,0,0,.4), 0 8px 24px rgba(0,0,0,.35);
      --eq-fg: #c9d1d9;
      --eq-bg: transparent;
      --add-bg: #1b4332;
      --add-fg: #b7f0c8;
      --add-mark: #3dd68c;
      --del-bg: #5c1a1a;
      --del-fg: #ffc9c5;
      --del-mark: #ff7b72;
      --link: #58a6ff;
      --pill-bg: #21262d;
      --pill-fg: #e6edf3;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 28px 16px 48px;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    font-size: 14px;
    line-height: 1.5;
    color: var(--fg);
    background: var(--page);
  }
  .card {
    max-width: 920px;
    margin: 0 auto;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  header {
    padding: 20px 22px 16px;
    border-bottom: 1px solid var(--border);
  }
  header h1 {
    margin: 0 0 10px;
    font-size: 18px;
    font-weight: 650;
    letter-spacing: -0.01em;
  }
  .meta {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 14px;
    margin: 0;
    font-size: 13px;
  }
  .meta dt { color: var(--muted); font-weight: 500; }
  .meta dd { margin: 0; word-break: break-word; }
  .meta code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
    padding: 1px 6px;
    border-radius: 4px;
    background: var(--pill-bg);
  }
  .versions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .pill {
    display: inline-block;
    padding: 2px 10px;
    border-radius: 999px;
    background: var(--pill-bg);
    color: var(--pill-fg);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    font-weight: 600;
  }
  .legend {
    display: flex;
    gap: 14px;
    padding: 10px 22px;
    border-bottom: 1px solid var(--border);
    font-size: 12px;
    color: var(--muted);
  }
  .legend span::before {
    content: "";
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 2px;
    margin-right: 6px;
    vertical-align: -1px;
  }
  .legend .l-add::before { background: var(--add-bg); box-shadow: inset 0 0 0 1px var(--add-mark); }
  .legend .l-del::before { background: var(--del-bg); box-shadow: inset 0 0 0 1px var(--del-mark); }
  .diff-wrap { overflow: auto; }
  table.diff {
    width: 100%;
    border-collapse: collapse;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
    line-height: 1.55;
  }
  table.diff td {
    padding: 3px 12px;
    vertical-align: top;
    white-space: pre-wrap;
    word-break: break-word;
  }
  table.diff .pfx {
    width: 1.6em;
    padding-right: 0;
    text-align: center;
    user-select: none;
    font-weight: 700;
    opacity: 0.95;
  }
  tr.eq td { color: var(--eq-fg); background: var(--eq-bg); }
  tr.add td { color: var(--add-fg); background: var(--add-bg); }
  tr.del td { color: var(--del-fg); background: var(--del-bg); }
  tr.add .pfx { color: var(--add-mark); }
  tr.del .pfx { color: var(--del-mark); }
  tr.add { box-shadow: inset 3px 0 0 var(--add-mark); }
  tr.del { box-shadow: inset 3px 0 0 var(--del-mark); }
  a {
    color: var(--link);
    text-decoration: underline;
    text-underline-offset: 2px;
    word-break: break-all;
  }
  tr.add a, tr.del a { color: inherit; font-weight: 650; text-decoration-thickness: 1.5px; }
</style>
</head>
<body>
  <article class="card">
    <header>
      <h1>Vault secret change</h1>
      <dl class="meta">
        <dt>Connection</dt><dd>${escapeHtml(ctx.connectionName)}</dd>
        <dt>Mount</dt><dd>${escapeHtml(ctx.mount)}</dd>
        <dt>Path</dt><dd><code>${escapeHtml(ctx.path)}</code></dd>
        <dt>Versions</dt>
        <dd class="versions"><span class="pill">v${ctx.fromVersion}</span> → <span class="pill">v${ctx.toVersion}</span></dd>
      </dl>
    </header>
    <div class="legend">
      <span class="l-del">Removed</span>
      <span class="l-add">Added</span>
    </div>
    <div class="diff-wrap">
      <table class="diff" role="presentation">
${body}
      </table>
    </div>
  </article>
</body>
</html>
`;
}
