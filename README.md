# Focus Sidebar for Paseo

A high-density, cross-host focus workspace sidebar plugin for [Paseo](https://paseo.sh), designed for rapidly switching between 3–5 active tasks across multiple machines without losing visibility into live status, project navigation, or drowning in old workspaces.

![Focus Sidebar View](assets/screenshot-en.png)

![Display & Font Settings](assets/screenshot-settings-en.png)

## Features

- **Paseo-Native By Time / By Project Switcher**:
  - The device remembers your view. **By Time** puts live and pinned workspaces first.
  - **By Time mode**: Organizes remaining workspaces into **Today**, **Last 7 Days**, and **Older** (collapsed by default and auto-expanded when searching), with a **Clean up** modal for batch-archiving unpinned idle workspaces (`> 30 days` or all `Older`).
  - **By Project mode**: Groups all workspaces by project with native Paseo `ProjectIcon` headers, collapse toggles, and a per-project **`+`** button to launch a new workspace directly in that project.
- **Quick `+` New Workspace Picker**:
  - Click **`+`** in the top bar to search across all connected hosts' projects and open Paseo's native New Workspace screen pre-selected to any project (`navigation.openProject`).
- **Compact Two-Line Rows Matching Paseo's Native Contrast**:
  - **Line 1**: Status indicator dot, single-line title, and relative time — hovering on desktop swaps to inline **Pin/Unpin**, **Rename & Labels**, and two-step safe **Archive** actions (with a touch action sheet on compact/mobile layouts).
  - **Line 2**: Host badge (when multiple hosts are connected), project name, custom group labels, and an interactive **Agent dot-matrix pill**.
- **Inline Agent Expansion**:
  - Expand the badge to switch between open chats or use × to invoke Paseo's native tab close action. Only the host rendering the sidebar exposes tab layouts. When the layout is unavailable, recent chats remain searchable and can be opened. On other hosts, × asks for confirmation before archiving the conversation and its child agents. If the local layout is unavailable, × leaves the conversation unchanged.
  - Preview three workspaces per project and three chats per workspace by default. Adjust each limit from 1 to 10 in settings.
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

- **Zero network requests, zero subprocesses, zero filesystem reads, zero runtime npm dependencies**. The only host data read is `os.hostname()`, shown in the sidebar footer so you can tell which host's plugin installation is rendering the view.
- Uses only Paseo's official client hooks (`useWorkspaces`, `useProjects`, `useAgents`, `useHosts`), standard Paseo workspace/navigation actions (`setPinned`, `setTitle`, `setLabel`, `archive`, `navigation.openProject`), and Paseo-managed host settings (`appearance`).

## Development

```bash
npm install
npm run typecheck
npm run screenshots # Regenerate privacy-safe 2x EN & zh-CN assets (uses local Chrome/Chromium or CHROME_PATH)
```

Requires Paseo `>=0.21.5`.

## License

[Apache-2.0](LICENSE)
