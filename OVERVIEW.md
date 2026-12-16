Focus Sidebar replaces Paseo's nested host-and-project directory tree with a flat, cross-host focus workspace view designed for switching rapidly between 3–5 active tasks while keeping live agent status visible and historical clutter out of the way.

Workspaces across all connected Paseo hosts are organized into four clear tiers:
- **Live / Attention**: Workspaces with running, waiting, permission-pending, errored, or unread-finished agents float automatically to the top.
- **Pinned**: Manually pinned workspaces synced with Paseo's native pin state for a stable, predictable working set.
- **Today & Last 7 Days**: Recent workspaces grouped by last prompt time (configurable in settings) so active work stays within immediate reach.
- **Older**: Collapsed by default into a single header row with a **Clean up** action that safely batch-archives unpinned idle workspaces older than 30 days or all Older items.

Each workspace renders as a clean two-line row matched to Paseo's native soft sidebar contrast:
- **Line 1**: Status indicator dot, single-line title, and relative activity time. On desktop web, hovering reveals quick actions for **Pin/Unpin**, **Rename & Labels**, and a two-step safe **Archive** button; on compact/touch layouts, a row menu opens the same actions.
- **Line 2**: Host pill (when multiple hosts are connected), project name, custom group labels, and an interactive **Agent dot-matrix badge** showing how many agents are attached and their live states. Clicking the badge expands the workspace's agents in place so you can jump directly to any agent without losing your place.

The top bar provides keyword search (auto-expanding Older matches), wrapping cross-host filter pills with live online status dots, wrapping custom label filter pills, a quick **Display & Font Settings** modal, and a one-click button to switch back to Paseo's default sidebar. Under **Settings → Focus Sidebar** (or the quick sliders button in the top bar), you can customize row spacing (`Compact`, `Comfortable`, `Spacious`), font family (`Follow Paseo`, `System Sans`, `Monospace`, or a custom font name), font size (`Follow Paseo` or `12px–16px`), text softness, label styling, and timestamp/bucket basis (`Last prompt`, `Workspace created`, or `Status changed`). You can also toggle between Focus Sidebar and Paseo's default tree from the sidebar header row, **Settings → Appearance → Sidebar View**, or the Command Center (`Toggle Focus Sidebar`).

No external accounts, tokens, subprocesses, filesystem reads, or network requests are used. The plugin runs entirely on Paseo's built-in client state hooks (`useWorkspaces`, `useAgents`, `useHosts`), standard Paseo workspace mutations (`setPinned`, `setTitle`, `setLabel`, `archive`), and a host-scoped settings document (`appearance`) managed by Paseo.
