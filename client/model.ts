import type {
  PluginAgentSnapshot,
  PluginTheme,
  PluginWorkspaceSnapshot,
  WorkspaceIndicator,
} from "@getpaseo/plugin";
import type { SidebarTimeBasis } from "../shared/settings";

export type WorkspaceBucketKey = "live" | "pinned" | "today" | "week" | "older";

export const BUCKET_ORDER: readonly WorkspaceBucketKey[] = [
  "live",
  "pinned",
  "today",
  "week",
  "older",
];

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

export function isLiveIndicator(indicator: WorkspaceIndicator): boolean {
  return (
    indicator === "failed" ||
    indicator === "needs_input" ||
    indicator === "running" ||
    indicator === "waiting" ||
    indicator === "attention"
  );
}

export function getIndicatorRank(indicator: WorkspaceIndicator): number {
  switch (indicator) {
    case "failed":
      return 0;
    case "needs_input":
      return 1;
    case "running":
      return 2;
    case "waiting":
      return 3;
    case "attention":
      return 4;
    case "done":
    default:
      return 5;
  }
}

export function parseIsoMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export type WorkspaceTimingFields = Pick<
  PluginWorkspaceSnapshot,
  "createdAt" | "lastPromptAt" | "statusEnteredAt"
>;

export type WorkspaceBucketFields = WorkspaceTimingFields &
  Pick<PluginWorkspaceSnapshot, "indicator" | "pinnedAt">;

export function getWorkspaceActivityMs(
  ws: WorkspaceTimingFields,
  basis: SidebarTimeBasis = "lastPrompt",
): number {
  if (basis === "created") {
    return (
      parseIsoMs(ws.createdAt) ||
      parseIsoMs(ws.lastPromptAt) ||
      parseIsoMs(ws.statusEnteredAt)
    );
  }
  if (basis === "status") {
    return (
      parseIsoMs(ws.statusEnteredAt) ||
      parseIsoMs(ws.lastPromptAt) ||
      parseIsoMs(ws.createdAt)
    );
  }
  return parseIsoMs(ws.lastPromptAt) || parseIsoMs(ws.createdAt) || parseIsoMs(ws.statusEnteredAt);
}

export function getStartOfLocalDayMs(nowMs: number): number {
  const d = new Date(nowMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function classifyWorkspaceBucket(
  ws: WorkspaceBucketFields,
  nowMs: number,
  basis: SidebarTimeBasis = "lastPrompt",
): WorkspaceBucketKey {
  if (isLiveIndicator(ws.indicator)) {
    return "live";
  }
  if (ws.pinnedAt) {
    return "pinned";
  }
  const activityMs = getWorkspaceActivityMs(ws, basis);
  const startOfToday = getStartOfLocalDayMs(nowMs);
  if (activityMs >= startOfToday) {
    return "today";
  }
  if (nowMs - activityMs <= 7 * MS_PER_DAY) {
    return "week";
  }
  return "older";
}

export function isOlderThanDays(
  ws: PluginWorkspaceSnapshot,
  nowMs: number,
  days: number,
  basis: SidebarTimeBasis = "lastPrompt",
): boolean {
  const activityMs = getWorkspaceActivityMs(ws, basis);
  if (activityMs <= 0) return true;
  return nowMs - activityMs >= days * MS_PER_DAY;
}

export function compareWorkspaces(
  a: PluginWorkspaceSnapshot,
  b: PluginWorkspaceSnapshot,
  basis: SidebarTimeBasis = "lastPrompt",
): number {
  const rankDiff = getIndicatorRank(a.indicator) - getIndicatorRank(b.indicator);
  if (rankDiff !== 0) return rankDiff;

  // Within pinned, respect pinnedAt desc so recently pinned stay predictable
  if (a.pinnedAt && b.pinnedAt) {
    const pinDiff = parseIsoMs(b.pinnedAt) - parseIsoMs(a.pinnedAt);
    if (pinDiff !== 0) return pinDiff;
  }

  const timeDiff = getWorkspaceActivityMs(b, basis) - getWorkspaceActivityMs(a, basis);
  if (timeDiff !== 0) return timeDiff;

  return (a.title || a.name).localeCompare(b.title || b.name) || a.ref.key.localeCompare(b.ref.key);
}

export function matchesWorkspaceQuery(
  ws: PluginWorkspaceSnapshot,
  hostLabel: string,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  const haystack = [
    ws.title ?? "",
    ws.name,
    ws.projectDisplayName,
    hostLabel,
    ws.branch ?? "",
    ...ws.labels,
  ]
    .join(" ")
    .toLowerCase();
  return normalizedQuery
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => haystack.includes(token));
}

export function formatRelativeTime(
  timestampMs: number,
  nowMs: number,
  justNowText: string,
): string {
  if (!timestampMs || timestampMs <= 0) return "";
  const diff = Math.max(0, nowMs - timestampMs);
  if (diff < MS_PER_MINUTE) return justNowText;
  if (diff < MS_PER_HOUR) return `${Math.floor(diff / MS_PER_MINUTE)}m`;
  if (diff < MS_PER_DAY) return `${Math.floor(diff / MS_PER_HOUR)}h`;
  const days = Math.floor(diff / MS_PER_DAY);
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.floor(months / 12)}y`;
}

export function getWorkspaceIndicatorColor(
  indicator: WorkspaceIndicator,
  theme: PluginTheme,
): string {
  switch (indicator) {
    case "failed":
      return theme.colors.statusDanger;
    case "needs_input":
      return theme.colors.statusWarning;
    case "running":
      return theme.colors.statusSuccess;
    case "waiting":
      return theme.colors.accent;
    case "attention":
      return theme.colors.statusSuccess;
    case "done":
    default:
      return theme.colors.foregroundMuted;
  }
}

export const AGENT_PINNED_META_KEY = "focusSidebar.pinnedAt";

export function getAgentPinnedAt(
  agent: { readonly metadata?: Readonly<Record<string, unknown>> | null },
): string | null {
  const val = agent.metadata?.[AGENT_PINNED_META_KEY];
  return typeof val === "string" && val.length > 0 ? val : null;
}

export function agentPriority(agent: PluginAgentSnapshot) {
  if (agent.attentionReason === "permission" || agent.status === "error" || agent.attentionReason === "error") return 0;
  if (agent.status === "running" || agent.status === "initializing") return 1;
  if (getAgentPinnedAt(agent)) return 2;
  return 3;
}

// A read acknowledgement can update lastActivityAt without a new turn.
export function keepChatOrder<T extends { key: string }>(
  recent: readonly T[], previous: readonly T[] | undefined, started: ReadonlySet<string>,
): readonly T[] {
  if (!previous?.length) return recent;
  const remaining = new Map(recent.map((ref) => [ref.key, ref]));
  const resumed: T[] = [];
  const retained: T[] = [];
  for (const ref of previous) {
    const current = remaining.get(ref.key);
    if (!current) continue;
    if (!started.has(ref.key)) retained.push(current);
    remaining.delete(ref.key);
  }
  let index = 0;
  const rest: T[] = [];
  for (const ref of recent) {
    if (remaining.has(ref.key)) rest.push(ref);
    else if (started.has(ref.key)) resumed.push(ref);
    else rest.push(retained[index++]);
  }
  const next = resumed.length ? [...resumed, ...rest] : rest;
  return next.length === previous.length && next.every((item, i) => item === previous[i])
    ? previous
    : next;
}

export function getAgentDotColor(
  agent: PluginAgentSnapshot,
  theme: PluginTheme,
): string {
  if (agent.status === "error" || agent.attentionReason === "error") {
    return theme.colors.statusDanger;
  }
  if (agent.attentionReason === "permission") {
    return theme.colors.statusWarning;
  }
  if (agent.status === "running" || agent.status === "initializing") {
    return theme.colors.statusSuccess;
  }
  if (agent.requiresAttention && agent.attentionReason === "finished") {
    return theme.colors.statusSuccess;
  }
  return theme.colors.foregroundMuted;
}

export function getWorkspaceDisplayTitle(ws: PluginWorkspaceSnapshot): string {
  const title = ws.title?.trim();
  if (title) return title;
  return ws.name?.trim() || ws.projectDisplayName || ws.id;
}

export function getAgentDisplayTitle(agent: PluginAgentSnapshot): string {
  const title = agent.title?.trim();
  if (title) return title;
  const providerShort = agent.provider.split("/")[0] || agent.provider;
  return providerShort || agent.id.slice(0, 8);
}

/** Deterministic subtle accent tint for custom label chips. */
const LABEL_PALETTE = [
  "#3b82f6",
  "#8b5cf6",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
];

export function getLabelColor(label: string): string {
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = (hash * 31 + label.charCodeAt(i)) | 0;
  }
  return LABEL_PALETTE[Math.abs(hash) % LABEL_PALETTE.length];
}
