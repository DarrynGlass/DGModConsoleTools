# DGModConsoleTools

A Tampermonkey userscript that adds practical controls to Roll20's Mod Script Output Console.

## Current release

**v0.1.2 Alpha** — console controls with additional regression safeguards.

### Features

- **Copy All** — copies the complete Ace editor output to the clipboard.
- **Clear** — clears the Mod Script Output Console without restarting the sandbox.
- **Copy & Clear** — copies the current output and clears it only after clipboard writing succeeds. If the console changes while copying, it is not cleared.

The userscript adds its toolbar above Roll20's Mod Script Output Console. It does not modify Mod source code, save scripts, publish scripts, or restart the sandbox.

## Installation

1. Install the Tampermonkey browser extension.
2. Open the [DGModConsoleTools userscript](https://raw.githubusercontent.com/DarrynGlass/DGModConsoleTools/v0.1.2/DGModConsoleTools.user.js).
3. Review the script in Tampermonkey and confirm installation.
4. Open Roll20's Mod Script Sandbox page and refresh it.
5. Find the **Copy All**, **Clear**, and **Copy & Clear** buttons above the Mod Script Output Console.

## Compatibility

- Intended for Roll20's Mod Script Sandbox page at `https://app.roll20.net/campaigns/scripts/*`.
- Uses Roll20's Ace Editor instance for the output console.
- Requires a browser environment where the Clipboard API is available and permitted.

Roll20 may change its page structure or editor implementation. Compatibility should be rechecked after significant Roll20 interface changes.

## Safety and scope

This is a debugging convenience, not a deployment tool. It does not automatically save or publish Mod Scripts, restart the sandbox, or transmit console contents to an external service. Clipboard operations are initiated only when the user clicks a copy button.

## Development

The v0.1.1 implementation is preserved as the stable baseline. Version 0.1.2 adds regression safeguards and development tooling while retaining the original console controls. GitHub-to-Roll20 source transfer remains separate future work.

See [CHANGELOG.md](CHANGELOG.md) for release history.


## Development checks

Run `npm install`, `npm run check`, and `npm test` with Node.js 22 or newer. GitHub Actions runs syntax validation and the regression suite on pushes and pull requests. Large console output (5 MiB or more) requires explicit confirmation before copying; content is never truncated. The console observer is scoped to the console panel's immediate parent and is disconnected on page hide.
