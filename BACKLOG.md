# Backlog

## Start a transfer from either GitHub or Roll20 with one click

**Status** Proposed for after the v0.2.0 alpha. Related to [#3](https://github.com/DarrynGlass/DGModConsoleTools/issues/3).

Use Beyond20 as a workflow reference. With a GitHub JavaScript file and a Roll20 Mod editor open, let the user start from either tab without a separate staging or paste step.

- **From GitHub** — Click **Send Code to Roll20** to propose the open file for the matching Roll20 editor.
- **From Roll20** — Click **Get Code from GitHub** to request the matching open GitHub file for the selected editor.
- **Confirm once in Roll20** — Show the repository, revision, filename, campaign and Mod. Warn that confirmation replaces the entire editor. Cancellation or timeout leaves the editor unchanged.

### Acceptance criteria

- When exactly one eligible source and destination are available, either starting point requires one click plus confirmation. Preserve additional large-file warnings.
- If a tab is missing or multiple tabs qualify, explain what needs attention. Never guess a destination or write to multiple editors.
- Bind each request to one file and editor. Reject stale, duplicate or changed requests. Preserve identity checks, blank-editor safeguards, exact-source checks and verified readback.
- Never automatically save, publish or restart the sandbox. Keep manual staging available as a fallback.
- Test both directions with multiple tabs, cancellation, navigation, closed tabs and simultaneous requests.

Before implementation, verify how Tampermonkey can notify the destination tab and surface confirmation when it is in the background.
