# Focus Sidebar for Paseo

A high-density, cross-host focus workspace sidebar plugin for [Paseo](https://paseo.sh), designed for rapidly switching between 3–5 active tasks across multiple machines without losing visibility into live status or drowning in old workspaces.

![Focus Sidebar View](assets/screenshot-en.png)

![Display & Font Settings](assets/screenshot-settings-en.png)

## Features

- **Four-Tier Focus Layout**:
  - **Live / Attention**: Automatically surfaces running, waiting, permission-pending, errored, and unread-finished workspaces.
  - **Pinned**: Synced with Paseo's native workspace pinning for a stable top working set.
  - **Today & Last 7 Days**: Time-bucketed by last prompt time (configurable) so recent work stays immediately accessible.
  - **Older (Collapsed by Default)**: Keeps historical clutter folded into a single row (auto-expanded when searching), with a **Clean up** modal for batch-archiving unpinned idle workspaces (`> 30 days` or all `Older`).
- **Compact Two-Line Rows Matching Paseo's Native Contrast**:
  - **Line 1**: Status indicator dot, single-line title, and relative time — hovering on desktop swaps to inline **Pin/Unpin**, **Rename & Labels**, and two-step safe **Archive** actions (with a touch action sheet on compact/mobile layouts).
  - **Line 2**: Host badge (when multiple hosts are connected), project name, custom group labels, and an interactive **Agent dot-matrix pill**.
- **Inline Agent Expansion**:
  - Click any workspace's Agent dot-matrix pill to expand all agents inside that workspace in place and jump directly to any agent.
- **Cross-Host & Label Filtering**:
  - Instant search across title, project, host, branch, and labels, plus wrapping host filter pills (with live online indicators) and custom label filter pills.
- **Customizable Typography & Display**:
  - Persisted settings available in **Settings → Focus Sidebar** and directly from the sidebar's quick sliders button:
    - Row spacing: `Compact` / `Comfortable` / `Spacious`
    - Font family: `Follow Paseo` / `System Sans` / `Monospace` / custom font name
    - Font size: `Follow Paseo` or `12px`–`16px`
    - Text softness: `Extra soft` / `Paseo native` / `Higher contrast`
    - Label chip style: `Muted neutral` / `Subtle color tint`
    - Timestamp & bucket basis: `Last prompt` / `Workspace created` / `Status changed`
- **One-Click View Switching**:
  - Toggle seamlessly between **Focus Sidebar** and Paseo's default sidebar via the top bar button, the sidebar header entry, **Settings → Appearance → Sidebar View**, or Command Center (`Toggle Focus Sidebar`).
- **Localized**: Built-in English and Simplified Chinese (`zh-CN`).

## Installation

### From the Paseo Plugin Registry

```bash
paseo plugin add azhc/focus-sidebar
```

### From GitHub

```bash
paseo plugin add git:Azhc/paseo-focus-sidebar
```

### From a local directory

```bash
paseo plugin add /path/to/paseo-focus-sidebar
```

## Privacy & Security

- **Zero network requests, zero subprocesses, zero filesystem reads, zero runtime npm dependencies**.
- Uses only Paseo's official client hooks (`useWorkspaces`, `useAgents`, `useHosts`), standard Paseo workspace actions (`setPinned`, `setTitle`, `setLabel`, `archive`), and Paseo-managed host settings (`appearance`).

## Development

```bash
npm install
npm run typecheck
npm run screenshots # Regenerate privacy-safe 2x EN & zh-CN assets (uses local Chrome/Chromium or CHROME_PATH)
```

Requires Paseo `>=0.21.5`.

## License

[Apache-2.0](LICENSE)
