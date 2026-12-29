# Focus Sidebar for Paseo

A high-density, cross-host focus workspace sidebar plugin for [Paseo](https://paseo.sh), designed for rapidly switching between 3–5 active tasks across multiple machines without losing visibility into live status, project navigation, or drowning in old workspaces.

![Focus Sidebar View](assets/screenshot-en.png)

![Display & Font Settings](assets/screenshot-settings-en.png)

## Features

- **Top Recent Chats Section**:
  - Collapsible **Recent chats** section at the top of the sidebar listing recent conversations across all visible workspaces and hosts (default 5; configurable `Hidden / 3 / 5 / 8 / 10` in settings), sorted by **Needs you → Running → Pinned → Recent** with stable anti-jump ordering and zero-jolt hover actions.
- **Paseo-Native By Time / By Project Switcher**:
  - The device remembers your view. **By Time** puts live and pinned workspaces first.
  - **By Time mode**: Organizes remaining workspaces into **Today**, **Last 7 Days**, and **Older** (collapsed by default and auto-expanded when searching), with a **Clean up** modal for batch-archiving unpinned idle workspaces (`> 30 days` or all `Older`).
  - **By Project mode**: Groups all workspaces by project with native Paseo `ProjectIcon` headers, collapse toggles, and a per-project **`+`** button to launch a new workspace directly in that project.
- **Quick `+` New Workspace Picker**:
  - Click **`+`** in the top bar to search across all connected hosts' projects and open Paseo's native New Workspace screen pre-selected to any project (`navigation.openProject`).
- **Compact Two-Line Virtualized Rows**:
  - **Line 1**: Status indicator dot, single-line title, pin icon, desktop hover quick actions (**+ New chat**, **Pin/Unpin**, **Rename & Labels**, and two-step safe **Archive**; with a `…` / long-press action sheet on compact/mobile), and a chat count trigger (with a needs-input indicator when an agent requires permission).
  - **Line 2**: Host name, project name, custom labels, and relative activity time, tuned for WCAG AA contrast across light, dark, and pure-black themes.
- **Quick New Chat in Workspace**:
  - Click **`+`** on any workspace row hover bar, inside the Chat Picker header, or in the mobile action sheet to create and open a new child agent in that workspace (local or remote), with automatic pre-selection of the workspace's latest provider/model and optional title and initial prompt.
- **Inline Workspace Chat Drawer & Searchable Chat Picker**:
  - Click a workspace's chat count to expand a unified **inline chat drawer** showing its top 5 conversations (configurable from 1 to 10 in settings) with a continuous 1px thread guide and zero-jolt desktop hover action overlays.
  - Click **View all N chats** in the drawer footer to open the full **Chat Picker** (floating popover on desktop, full-height overlay on compact/mobile) with live search, status tabs (**All** / **Needs you** / **Running**, plus **Pinned** when pinned chats exist), and `FlatList` virtualization for 100+ conversations.
  - Pin important conversations via `agent.metadata` into a dedicated **Pinned** group (synced across devices).
  - Chat order remains stable across read acknowledgements and only promotes a chat when a new turn starts.
  - On the rendering host, open chat tabs stay synced with Paseo with both an explicit **Archive** button (with confirmation) and a **×** button that invokes Paseo's native tab close action. On other hosts, recent chats are listed and × asks for confirmation before archiving the selected conversation and its child agents. If local layout data is unavailable, × leaves the conversation unchanged.
  - Preview three workspaces per project by default (configurable from 1 to 10 in settings).
- **High-Performance Rendering**:
  - Per-row selection store (`useSyncExternalStore`), layered collection isolation, precompiled `StyleSheet` tokens, and `FlatList` virtualization keep workspace and chat switching responsive even with 60+ workspaces and 100+ conversations on mobile.
- **Cross-Host & Label Filtering**:
  - Instant search across workspace titles, projects, hosts, branches, labels, and conversations, plus a collapsible filter drawer for host pills (with live online indicators) and custom label pills.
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
