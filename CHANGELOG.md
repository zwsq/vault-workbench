# Changelog

All notable changes to the "Vault Workbench" extension are documented in
this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.7.0] - 2026-12-15

### Added

- **Version History & Diff…** — on a KV v2 secret, review available versions and
  pick two to compare side by side in the editor. Optional notification actions
  let you open a minimal HTML unified JSON diff in a browser, reveal it in the
  file explorer, or save a copy. No HTML file is created unless requested.

## [0.6.0] - 2026-10-26

### Changed

- Command palette titles use an action-first **— Vault** suffix (e.g. Add Group —
  Vault) instead of a `Vault:` prefix.
- **Add / Edit Connection** offer **Normal** or **Advanced** mode. Normal
  (recommended) is token-first and lists all mounts/paths the token can access
  when browsing. Advanced adds optional KV mount, path prefix, and KV version to
  restrict the explorer. Edit opens Advanced first when a restriction is already
  set; choosing Normal clears it. Existing connections are unchanged until edited.
- **Expired / missing token** — operations offer **Re-authenticate…**, which
  opens the Vault web UI login page and prompts you to paste a new token.
  **Set Token** uses the same open-UI-or-paste flow.

## [0.5.0] - 2026-10-20

### Added

- **Connection groups** — organize Vault connections into named groups.
  Create/rename/delete groups from the Vault Explorer; move connections with
  **Move to Group…**; reorder groups and connections with **Move Up** /
  **Move Down**.

## [0.4.1] - 2026-10-13

### Changed

- Opened secrets show the **connection name** in the editor title and breadcrumbs
  (e.g. `prod / secret / apps / api.json`) so same paths across environments are
  distinguishable.

## [0.4.0] - 2026-10-13

### Added

- **Compare secrets** — right-click secrets and **Add to Compare** (exactly 2,
  across any connections). Use the Vault Explorer **Compare Selected** button
  to pick the source, then open a native side-by-side diff. **Clear Compare**
  empties the list; adding an already-staged secret removes it.

## [0.3.1] - 2026-08-27

### Changed

- Updated Marketplace listing icon and activity-bar Vault icon.

## [0.3.0] - 2026-08-25

### Added

- **Copy To…** — recursively copy a mount, folder, or secret to another
  connection/mount/path. Existing destination secrets are skipped (never
  overwritten); version history is not copied.

### Fixed

- **Search In This Path** now keeps the connection of the selected tree node
  instead of resetting to the first / default Vault instance.
- Search/replace textareas expand vertically with content; horizontal
  scrolling is disabled (long lines wrap).

### Changed

- Search & Replace panel matches VS Code find-widget style: each field on its
  own full-width row, auto-growing textareas, and trailing icon actions
  (match options, search, replace).

## [0.2.0] - 2026-08-19

### Added

- **Download as ZIP** — right-click a mount or folder to download all secrets
  as a `.zip` archive.
- **Recursive delete** — right-click a folder or secret to delete it (folders
  delete all nested secrets recursively). Two-step confirmation with path
  re-typing for folders.
- **Rename** — rename secrets and folders from the context menu. Folders are
  moved recursively with a warning that version history will be lost.
  Duplicate-name check prevents accidental overwrites.
- **Refresh in context menu** — right-click a connection, mount, or folder to
  refresh just that subtree.
- Auto-refresh of the Vault Explorer after creating, deleting, or renaming
  secrets.

### Fixed

- **New secret save bug** — creating a new secret no longer opens the OS
  "Save As" dialog; Ctrl+S now saves directly to Vault via the `vault:`
  filesystem provider.
- **Duplicate save prevention** — pressing Ctrl+S multiple times without
  changing the document no longer writes redundant versions to Vault.

## [0.1.0] - 2026-07-20

### Added

- Initial release.
- Multiple token-based Vault connections; tokens stored in SecretStorage,
  metadata kept local-only (excluded from Settings Sync).
- KV v1 & v2 support with auto-detection and Enterprise namespace support.
- Per-connection Skip TLS Verification and optional Path Prefix for scoped tokens.
- Lazy Vault Explorer tree; secrets open as JSON and save back (CAS for v2).
- Search panel (regex / match case / whole word / keys / values) scoped to
  connection + mount + path, with concurrency, cancellation, and progress.
- Replace preview with inline before/after diff, batch replace with
  success/skip/fail report, optional backups + restore, JSON/CSV export,
  read-only mode, and a metadata-only Output log.
