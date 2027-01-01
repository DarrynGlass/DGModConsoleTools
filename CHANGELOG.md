# Changelog

## v0.2.0 Alpha — unreleased ([#3](https://github.com/DarrynGlass/DGModConsoleTools/issues/3))

- Use **Send Code to Roll20** beside **Raw** on a GitHub file page. Added GM_xmlhttpRequest and connection permissions for github.com and raw.githubusercontent.com to download the matching UTF-8 JavaScript file. Added Tampermonkey shared read, write and change-listener grants. URL queries and fragments are excluded from provenance.
- Use **Paste Staged Code** in the selected Roll20 Mod to confirm full replacement. Nonblank editors require matching names. Save manually. No publishing or sandbox actions.
- Recheck the source and editor after confirmation, reject expired data over 24 hours old, warn at 5 MiB and block incompatible Ace line endings or BOM. Verify readback and limit recovery to unchanged targets with known text.
- Added real Ace document and simulated cross-tab tests. Live validation, exact-commit CI and independent review remain release requirements.

## v0.1.1 Alpha 1 — 2026-12-31

Initial public preview of DGModConsoleTools.

### Added

- Copy All button for the complete Mod Script Output Console.
- Clear button to clear console output without restarting the sandbox.
- Copy & Clear button with clipboard-success checking and protection against clearing output that changes during the copy operation.
- Toolbar placement above Roll20's Mod Script Output Console.
- Temporary operation feedback and initialization diagnostics.

### Notes

- Live-tested by the project owner in Roll20: all three buttons reported working.
- Extended compatibility testing and automated regression coverage remain future work.
- GitHub-to-Roll20 source transfer is explicitly out of scope for v0.1.1 and is planned for a later development version.

## v0.1.2 — review remediation (development)

### Added
- Node.js regression tests covering toolbar installation, Copy All, Clear, Copy & Clear, clipboard failures, empty output, output changes during asynchronous copying, and large-output confirmation.
- GitHub Actions CI for syntax checks and regression tests on pushes and pull requests.
- Explicit confirmation before copying output of 5 MiB or more; output is never silently truncated.

### Changed
- Narrowed MutationObserver to the console panel's immediate parent and direct child-list changes.
- Disconnect the observer on pagehide.
- Bumped userscript version to 0.1.2.

### Validation status
- Automated tests and CI are being introduced; results must be retrieved from the exact remediation commit before this change is considered verified.
- No coverage percentage gate is imposed for this small browser userscript. Behavioral regression coverage is the acceptance criterion.
