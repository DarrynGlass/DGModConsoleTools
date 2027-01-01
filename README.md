# DGModConsoleTools

A Tampermonkey userscript that adds practical controls to Roll20's Mod Script Output Console.

## v0.2.0 Alpha (unreleased)

This branch adds manual GitHub Raw transfer to the v0.1.2 console tools. For local testing, install [the working-tree userscript](DGModConsoleTools.user.js) in Tampermonkey and refresh both pages. The [published v0.1.2 userscript](https://raw.githubusercontent.com/DarrynGlass/DGModConsoleTools/v0.1.2/DGModConsoleTools.user.js) has console controls only.

### Transfer a Mod

1. Open the normal GitHub file page at `https://github.com/owner/repo/blob/ref/path/Mod.js`. Click **Send Code to Roll20** beside **Raw**. Stay on the file page and check the confirmation below the button. This downloads the current file again, so a moving branch may differ from the open page. Prefer a commit URL for a fixed revision.
2. Check the active filename, byte count, timestamp, sanitized URL and transfer ID. One shared record is retained across tabs, including after insertion. The last completed write wins. After 24 hours you must stage again. Expiry blocks use but does not erase the stored code.
3. Open `https://app.roll20.net/campaigns/scripts/*`, select the intended Mod and click **Paste Staged Code**. Review the names and source details. For nonblank editors the names must match after trimming, removing one final `.js` case-insensitively, trimming again and ignoring case. A whitespace-only editor permits a different name with explicit confirmation.
4. Confirm **full replacement**, then inspect the result. Save separately if desired. Only transfer code you trust. The userscript never runs staged code, saves, publishes, toggles scripts or restarts the sandbox.

At 5 MiB or more, both actions require an extra confirmation. Large files can slow down the browser or exceed extension storage. Files are never truncated.

### Permissions and limitations

- Tampermonkey grants `GM_setValue` and `GM_getValue` store and recheck the source. `GM_addValueChangeListener` refreshes other tabs where available. The script uses `unsafeWindow` for Roll20's existing Ace instances. No GitHub API access or server setup is needed.
- The GitHub match covers repository paths so the button can follow navigation. It appears only on JavaScript file pages with a matching Raw link. `GM_xmlhttpRequest` and `@connect` for github.com and raw.githubusercontent.com allow an explicit download. Direct Raw requests are anonymous and reject redirects. The GitHub Raw route can use your GitHub session and follow redirects. The final URL must match the selected repository, revision and file on raw.githubusercontent.com. Query credentials are used only for the explicit request and omitted from stored and displayed URLs along with fragments. GitHub sign-in may not grant private Raw access. If access fails, check your GitHub and extension permissions and refresh the file page.
- Use nonempty UTF-8 without a BOM. Mixed line endings and bare CR are blocked. LF, CRLF, whitespace and trailing newlines must survive an isolated round trip through Roll20's Ace Document in the selected newline mode.
- Missing, ambiguous, read-only or changed editors block transfer. The script rechecks storage, selection, Ace bindings and contents after confirmation. If a write or readback fails, it attempts recovery only on the same target with the exact proposed text still present. Recovery is not guaranteed. Inspect the editor manually before saving.

### Console controls
- **Copy All** — copies the complete Ace editor output to the clipboard.
- **Clear** — clears the Mod Script Output Console without restarting the sandbox.
- **Copy & Clear** — copies the current output and clears it only after clipboard writing succeeds. If the console changes while copying, it is not cleared.

These controls remain above the output console and require clipboard permission for copying. Copying 5 MiB or more requires confirmation.

## Development checks

Use Node.js 22.12+ and run `npm ci`, `npm audit --audit-level=high`, `npm run check` and `npm test`. Tests use simulated tabs and storage with real ace-builds Documents and EditSessions. The installed Roll20 Ace build may differ.

Before release, complete [issue #3](https://github.com/DarrynGlass/DGModConsoleTools/issues/3) live checks in a disposable Mod. Check blank, matching and mismatched names, cancellation, tab switching, console isolation, exact formatting, large-file responsiveness and absence of automatic save or restart. Test private Raw access only with an authorized URL. Require CI and independent Grok review on the exact implementation commit.
