import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal as Overlay, Platform, Pressable, Text, View, useWindowDimensions, type ViewStyle } from "react-native";
import {
  useAgent,
  useAgents,
  useHosts,
  usePaseo,
  useProject,
  useProjects,
  useTranslation,
  useWorkspace,
  type PluginWorkspaceLayout,
  useWorkspaces,
  type AgentRef,
  type PluginSidebarViewProps,
  type ProjectRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import type { PluginAgentSnapshot, PluginTheme, PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import {
  FlatList,
  Icon,
  Modal,
  ProjectIcon,
  ScrollView,
  TextInput,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useSidebarTree } from "./sidebar-tree";
import type { SidebarGroupMode, SidebarTimeBasis } from "../shared/settings";
import { resolveAppearance, type ResolvedAppearance } from "./appearance";
import { messages } from "./i18n";
import {
  agentPriority,
  keepChatOrder,
  BUCKET_ORDER,
  classifyWorkspaceBucket,
  compareWorkspaces,
  formatRelativeTime,
  getAgentDisplayTitle,
  getAgentDotColor,
  getLabelColor,
  getWorkspaceActivityMs,
  getWorkspaceDisplayTitle,
  getWorkspaceIndicatorColor,
  isLiveIndicator,
  isOlderThanDays,
  matchesWorkspaceQuery,
  type WorkspaceBucketKey,
} from "./model";
import {
  AppearanceSettingsControls,
  useAppearanceSettingsState,
} from "./settings-screen";

const IS_WEB = Platform.OS === "web";

function withAlpha(hexOrColor: string, alpha: number, fallback: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hexOrColor.trim());
  if (!m) return fallback;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err);
}

function agentTabs(layout: PluginWorkspaceLayout) {
  const { panes, tabs } = layout.get();
  if (!panes.length && !tabs.length) return null;
  const ids = new Map<string, string>();
  for (const tab of tabs) {
    if (tab.panelId === "paseo/agent" && typeof tab.params.agentId === "string") {
      ids.set(tab.params.agentId, tab.id);
    }
  }
  return ids;
}


interface AgentSubRowProps {
  rowHeight: number;
  compact: boolean;
  agentRef: AgentRef;
  isActive: boolean;
  nowMs: number;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onCloseTab?: (ref: AgentRef) => void;
  onSelect: (ref: AgentRef) => void;
}

const AgentSubRow = memo(function AgentSubRow({
  compact,
  rowHeight,
  agentRef,
  isActive,
  nowMs,
  theme,
  appearance,
  onCloseTab,
  onSelect,
}: AgentSubRowProps) {
  const agent = useAgent(agentRef);
  const { t } = useTranslation(messages);
  const [hovered, setHovered] = useState(false);
  const paseo = usePaseo();
  const toast = useToast();
  const hosts = useHosts();
  const [focused, setFocused] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!agent) return null;

  async function requestArchive(confirmed: boolean) {
    if (busy) return;
    try {
      // A missing layout alone does not establish that the conversation is remote.
      const localId = paseo.agents.ref(agentRef.id).address.serverId;
      if (!localId || localId === agentRef.hostId) {
        toast.error(t("noChatLayout"));
        return;
      }
      if (!confirmed) {
        setConfirm(true);
        return;
      }
      setBusy(true);
      await paseo.agents.ref(agentRef).archive();
      setConfirm(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const dotColor = getAgentDotColor(agent, theme);
  const title = getAgentDisplayTitle(agent);
  const lastMs = Date.parse(agent.lastActivityAt) || 0;
  const rel = formatRelativeTime(lastMs, nowMs, t("justNow"));

  let statusText = "";
  if (agent.status === "error" || agent.attentionReason === "error") {
    statusText = t("statusFailed");
  } else if (agent.attentionReason === "permission") {
    statusText = t("statusNeedsInput");
  } else if (agent.status === "running" || agent.status === "initializing") {
    statusText = t("statusRunning");
  } else if (agent.requiresAttention && agent.attentionReason === "finished") {
    statusText = t("statusAttention");
  }

  const showClose = hovered || focused || compact || !IS_WEB;
  const metaText = statusText || rel;
  const activeBg = withAlpha(theme.colors.foreground, 0.08, theme.colors.surface2);
  const hoverBg = withAlpha(theme.colors.foreground, 0.045, theme.colors.surface1);

  const webHoverProps = IS_WEB
    ? ({
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
      } as Record<string, unknown>)
    : {};

  return (
    <View {...webHoverProps} style={{ flexDirection: "row", alignItems: "center", height: rowHeight, marginHorizontal: 7, borderRadius: 7,
      backgroundColor: isActive ? activeBg : hovered ? hoverBg : "transparent" }}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: isActive }}
      onPress={() => onSelect(agentRef)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
        minWidth: 0,
        height: rowHeight,
        paddingLeft: 10,
        paddingRight: 5,
        gap: 9,
      }}
    >
      <View
        style={{
          width: 5,
          height: 5,
          borderRadius: 99,
          backgroundColor: dotColor,
          opacity: statusText ? 0.9 : 0.35,
          flexShrink: 0,
        }}
      />
      <Text
        numberOfLines={1}
        style={{
          flex: 1,
          fontSize: appearance.titleFontSize,
          fontFamily: appearance.fontFamily,
          color: theme.colors.foreground,
          opacity: isActive ? appearance.titleActiveOpacity : appearance.titleOpacity,
          fontWeight: isActive ? "500" : "400",
        }}
      >
        {title}
      </Text>
      {metaText ? (
        <Text
          numberOfLines={1}
          style={{
            fontSize: appearance.metaFontSize - 0.5,
            fontFamily: appearance.fontFamily,
            color: statusText ? dotColor : theme.colors.foreground,
            opacity: statusText ? 0.9 : appearance.detailOpacity,
            flexShrink: 0,
          }}
        >
          {metaText}
        </Text>
      ) : null}
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={onCloseTab ? t("closeChat") : t("archiveChat")}
      disabled={busy} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={{ padding: compact ? 13 : 8, opacity: showClose ? 1 : 0 }}
      onPress={() => onCloseTab ? onCloseTab(agentRef) : requestArchive(false)}>
      <Icon name="X" size={13} color={theme.colors.foregroundMuted} />
    </Pressable>
    {confirm && !onCloseTab && (
      <Modal open title={t("archiveChat")} onOpenChange={(open) => { if (!busy) setConfirm(open); }}>
        <Modal.Content>
          <Text style={{ color: theme.colors.foreground }}>{title}</Text>
          <Text style={{ color: theme.colors.foregroundMuted, marginVertical: 12 }}>
            {t("archiveChatWarning", { host: hosts.find((h) => h.serverId === agentRef.hostId)?.label || agentRef.hostId })}
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 20 }}>
            <Pressable disabled={busy} onPress={() => setConfirm(false)}>
              <Text style={{ color: theme.colors.foreground }}>{t("cancel")}</Text>
            </Pressable>
            <Pressable disabled={busy} onPress={() => requestArchive(true)}>
              <Text style={{ color: theme.colors.statusDanger }}>{t("archiveChat")}</Text>
            </Pressable>
          </View>
        </Modal.Content>
      </Modal>
    )}
    </View>
  );
});

type ChatTarget = { ref: WorkspaceRef; x: number; y: number; search: string };

interface WorkspaceRowProps {
  workspaceRef: WorkspaceRef;
  isActive: boolean;
  selected: boolean;
  count: number;
  needsPermission: boolean;
  host: string;
  showProject: boolean;
  nowMs: number;
  timeBasis: SidebarTimeBasis;
  compact: boolean;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onOpenWorkspace: (ref: WorkspaceRef) => void;
  onChats: (x: number, y: number) => void;
  onActions: (ws: PluginWorkspaceSnapshot) => void;
}

const WorkspaceRow = memo(function WorkspaceRow({
  workspaceRef, isActive, selected, count, needsPermission, host, showProject, nowMs, timeBasis, compact, theme, appearance,
  onOpenWorkspace, onChats, onActions,
}: WorkspaceRowProps) {
  const ws = useWorkspace(workspaceRef);
  const { t } = useTranslation(messages);
  const [hovered, setHovered] = useState(false);
  const anchor = useRef<View>(null);
  if (!ws) return null;
  const title = getWorkspaceDisplayTitle(ws);
  const colors = theme.colors;
  const highlighted = selected || isActive;
  const dot = needsPermission ? colors.statusWarning : getWorkspaceIndicatorColor(ws.indicator, theme);
  const live = needsPermission || isLiveIndicator(ws.indicator);
  const showActions = compact || hovered || !IS_WEB;
  const project = showProject ? ws.projectDisplayName : "";
  const [firstLabel] = ws.labels;
  const relativeTime = formatRelativeTime(getWorkspaceActivityMs(ws, timeBasis), nowMs, t("justNow"));
  const accessibleName = [title, ws.pinnedAt && t("secPinned"), host, project, ...ws.labels, relativeTime].filter(Boolean).join(" · ");
  const meta = { fontSize: appearance.metaFontSize, fontFamily: appearance.fontFamily, fontWeight: "400" as const };
  const detail = { ...meta, color: colors.foreground, opacity: appearance.detailOpacity };
  const chipBg = withAlpha(colors.foreground, 0.06, colors.surface2);
  const chip = { paddingHorizontal: 5, borderRadius: 4, backgroundColor: chipBg };
  const chipText = { ...detail, opacity: appearance.detailOpacity + (highlighted ? 0.1 : 0.05) };
  const muted = colors.foregroundMuted;
  const openChats = () => {
    if (compact || !anchor.current?.measureInWindow) return onChats(0, 0);
    anchor.current.measureInWindow((x, y, width) => onChats(x + width, y));
  };
  return (
    <View
      ref={anchor} collapsable={false}
      {...(IS_WEB ? { onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false) } : {})}
      style={{ marginHorizontal: appearance.rowMarginHorizontal + 3, paddingLeft: appearance.rowPaddingHorizontal - 1,
        paddingRight: 3, paddingVertical: Math.max(2, appearance.rowPaddingVertical - 4), borderRadius: 7,
        borderWidth: 1, borderColor: highlighted ? withAlpha(colors.accent, 0.28, colors.border) : "transparent",
        backgroundColor: highlighted ? withAlpha(colors.accent, 0.1, colors.surface2)
          : hovered ? withAlpha(colors.foreground, 0.055, colors.surface1) : "transparent" }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Pressable accessibilityRole="button" accessibilityLabel={accessibleName} accessibilityState={{ selected: isActive }}
          onPress={() => onOpenWorkspace(workspaceRef)} onLongPress={() => onActions(ws)}
          style={{ flex: 1, minWidth: 0, minHeight: compact ? 40 : 26, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 12, height: 12, marginHorizontal: -3, alignItems: "center", justifyContent: "center",
            borderRadius: 6, backgroundColor: live ? withAlpha(dot, 0.2, "transparent") : "transparent" }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot, opacity: live ? 1 : 0.55 }} />
          </View>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: appearance.titleFontSize, fontFamily: appearance.fontFamily,
            color: colors.foreground, fontWeight: highlighted ? "600" : "500",
            opacity: highlighted ? appearance.titleActiveOpacity : appearance.titleOpacity + 0.06 }}>{title}</Text>
          {ws.pinnedAt && <Icon name="Pin" size={11} color={muted} />}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t("moreActions")} onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)} onPress={() => onActions(ws)}
          style={{ padding: compact ? 9 : 4, minHeight: compact ? 40 : 26, justifyContent: "center", opacity: showActions ? 1 : 0 }}>
          <Icon name="Ellipsis" size={15} color={muted} />
        </Pressable>
        {count > 0 && <Pressable accessibilityRole="button"
          accessibilityLabel={[t("openChats", { count }), needsPermission && t("statusNeedsInput")].filter(Boolean).join(" · ")}
          onPress={openChats} style={{ flexDirection: "row", alignItems: "center", gap: 5, minHeight: compact ? 40 : 26 }}>
          {needsPermission && <Text style={{ ...meta, color: colors.statusWarning }}>{t("statusNeedsInput")}</Text>}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, minWidth: 40,
            paddingHorizontal: 6, paddingVertical: 2, borderRadius: 99, backgroundColor: chipBg }}>
            <Text style={{ ...chipText, fontVariant: ["tabular-nums"] }}>{count}</Text>
            <Icon name="ChevronRight" size={12} color={muted} />
          </View>
        </Pressable>}
      </View>
      <Pressable onPress={() => onOpenWorkspace(workspaceRef)} accessible={false} focusable={false}
        style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 14, paddingRight: 4 }}>
        <View style={{ ...chip, flexShrink: 0, maxWidth: "40%" }}>
          <Text numberOfLines={1} style={chipText}>{host}</Text>
        </View>
        {project ? <Text numberOfLines={1} style={{ ...detail, flexShrink: 1 }}>{project}</Text> : null}
        {firstLabel ? <>
          <View style={{ ...chip, flexShrink: 1, minWidth: 0,
            backgroundColor: appearance.labelStyle === "tinted" ? withAlpha(getLabelColor(firstLabel), 0.12, chipBg) : chipBg }}>
            <Text numberOfLines={1} style={chipText}>{firstLabel}</Text>
          </View>
          {ws.labels.length > 1 && <Text style={detail}>+{ws.labels.length - 1}</Text>}
        </> : null}
        {relativeTime ? <Text style={{ ...detail, marginLeft: "auto", fontVariant: ["tabular-nums"] }}>{relativeTime}</Text> : null}
      </Pressable>
    </View>
  );
});

function ChatPicker({ target, agents, compact, activeKey, onDismiss, onSelect, onCloseTab, theme, appearance, nowMs, host }: {
  target: ChatTarget;
  agents: readonly AgentRef[];
  compact: boolean;
  activeKey: string | null;
  onDismiss: () => void;
  onSelect: (ref: AgentRef) => void;
  onCloseTab?: (ref: AgentRef) => void;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  nowMs: number;
  host: string;
}) {
  const ws = useWorkspace(target.ref);
  const { t } = useTranslation(messages);
  const { width, height } = useWindowDimensions();
  const [text, setText] = useState(target.search);
  const [filter, setFilter] = useState<"all" | "0" | "1">("all");
  const [searchFocused, setSearchFocused] = useState(false);
  const needle = text.trim().toLowerCase();
  const order = useMemo(() => new Map(agents.map((agent, index) => [agent.key, index])), [agents]);
  const sections = useAgents(useMemo(() => ({
    where: (a: PluginAgentSnapshot) => order.has(a.ref.key) &&
      (filter === "all" || String(agentPriority(a)) === filter) &&
      (!needle || getAgentDisplayTitle(a).toLowerCase().includes(needle)),
    groupBy: (a: PluginAgentSnapshot) => String(agentPriority(a)),
    orderBy: (a: PluginAgentSnapshot, b: PluginAgentSnapshot) => order.get(a.ref.key)! - order.get(b.ref.key)!,
  }), [order, needle, filter]));
  const colors = theme.colors;
  const muted = colors.foregroundMuted;
  const rowHeight = compact ? 46 : appearance.subRowHeight + 10;
  const sectionHeight = 28;
  const list = useMemo(() => {
    const rows: Array<{ key: string; offset: number; agent: AgentRef } | { key: string; offset: number; section: "0" | "1" | "2"; count: number }> = [];
    let offset = 0;
    let count = 0;
    for (const section of ["0", "1", "2"] as const) {
      const items = sections.find((group) => group.key === section)?.items;
      if (!items?.length) continue;
      rows.push({ key: `section:${section}`, section, count: items.length, offset });
      offset += sectionHeight;
      for (const agent of items) {
        rows.push({ key: agent.key, agent, offset });
        offset += rowHeight;
      }
      count += items.length;
    }
    return { rows, count };
  }, [sections, rowHeight]);
  const sectionTitle = { "0": t("chatNeedsYou"), "1": t("statusRunning"), "2": t("chatRecent") };
  const panelWidth = Math.min(374, width - 24);
  const panelHeight = Math.min(height - 24, 596, 158 + Math.max(4, agents.length) * rowHeight);
  const left = Math.max(12, Math.min(target.x + 14, width - panelWidth - 12));
  const top = Math.max(12, Math.min(target.y - 18, height - panelHeight - 12));
  const body = (
    <View style={{ flex: 1, minHeight: 0, paddingTop: 12 }}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 14, marginBottom: 12 }}>
        {compact && <Pressable accessibilityRole="button" accessibilityLabel={t("backToList")} onPress={onDismiss} hitSlop={8} style={{ padding: 6 }}>
          <Icon name="ArrowLeft" color={colors.foreground} size={18} />
        </Pressable>}
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: colors.foreground }}>{ws ? getWorkspaceDisplayTitle(ws) : host}</Text>
          <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "400", color: colors.foreground, opacity: appearance.detailOpacity }}>{[host, ws?.projectDisplayName, ws?.labels.join(", ")].filter(Boolean).join(" · ")}</Text>
        </View>
        {!compact && <Pressable accessibilityRole="button" accessibilityLabel={t("backToList")} onPress={onDismiss} hitSlop={6} style={{ padding: 5 }}>
          <Icon name="X" color={muted} size={15} />
        </Pressable>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: withAlpha(colors.foreground, 0.055, colors.surface2),
        borderRadius: 7, borderWidth: 1, borderColor: searchFocused ? withAlpha(colors.accent, 0.6, colors.accent) : "transparent",
        marginHorizontal: 12, paddingHorizontal: 10, height: compact ? 40 : 34 }}>
        <Icon name="Search" size={14} color={muted} />
        <TextInput onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)} autoFocus={!compact} value={text} onChangeText={setText} placeholder={t("chatSearch")} accessibilityLabel={t("chatSearch")}
          placeholderTextColor={muted} style={{ flex: 1, minWidth: 0, color: colors.foreground, fontSize: 13, paddingVertical: 0, ...(IS_WEB ? { outlineColor: "transparent", outlineWidth: 0, outlineStyle: "solid" as const } : {}) }} />
        {text ? <Pressable onPress={() => setText("")} accessibilityLabel={t("clearChatSearch")} hitSlop={6}><Icon name="X" size={14} color={muted} /></Pressable> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 9, gap: 3 }}>
        {(["all", "0", "1"] as const).map((id) => (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: filter === id }} onPress={() => setFilter(id)}
            style={{ paddingHorizontal: 7, paddingVertical: compact ? 9 : 6, borderRadius: 6,
              backgroundColor: filter === id ? withAlpha(colors.accent, 0.13, colors.surface2) : "transparent" }}>
            <Text style={{ fontSize: 12, fontWeight: "500", color: filter === id ? colors.accent : muted }}>
              {id === "all" ? t("chatAll") : sectionTitle[id]}
            </Text>
          </Pressable>
        ))}
        <Text style={{ flex: 1, textAlign: "right", fontSize: 11, color: muted }}>{list.count} / {agents.length}</Text>
      </View>
      <FlatList key={filter + ":" + needle} data={list.rows} keyExtractor={(item) => item.key}
        style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ paddingBottom: 10 }} keyboardShouldPersistTaps="handled"
        initialNumToRender={16} getItemLayout={(_, index) => {
          const item = list.rows[index];
          return { index, length: item && "section" in item ? sectionHeight : rowHeight, offset: item?.offset ?? 0 };
        }}
        ListEmptyComponent={<Text style={{ padding: 24, color: muted, textAlign: "center" }}>{t(agents.length ? "emptyChats" : "noAgents")}</Text>}
        renderItem={({ item }) => "section" in item ? (
          <View style={{ height: sectionHeight, paddingHorizontal: 14, justifyContent: "center" }}>
            <Text accessibilityRole="header" style={{ fontSize: 11, fontWeight: "600",
              color: item.section === "0" ? colors.statusWarning : item.section === "1" ? colors.statusSuccess : muted }}>
              {sectionTitle[item.section]} · {item.count}
            </Text>
          </View>
        ) : <AgentSubRow agentRef={item.agent} isActive={item.key === activeKey} compact={compact} rowHeight={rowHeight}
          nowMs={nowMs} theme={theme} appearance={appearance} onSelect={onSelect} onCloseTab={onCloseTab} />} />
    </View>
  );
  if (compact) return body;
  return (
    <Overlay transparent visible onRequestClose={onDismiss} animationType="none">
      <View style={{ flex: 1 }}>
        <Pressable accessibilityLabel={t("backToList")} onPress={onDismiss} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.12)" }} />
        <View style={{ position: "absolute", left, top, width: panelWidth, height: panelHeight, borderRadius: 14,
          borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface1,
          shadowColor: "#000000", shadowOpacity: 0.24, shadowRadius: 22, shadowOffset: { width: 0, height: 9 }, elevation: 10 }}>
          {body}
        </View>
      </View>
    </Overlay>
  );
}

interface EditWorkspaceModalProps {
  workspace: PluginWorkspaceSnapshot | null;
  availableLabels: readonly string[];
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onClose: () => void;
  onSave: (
    ws: PluginWorkspaceSnapshot,
    nextTitle: string | null,
    nextLabels: readonly string[],
  ) => Promise<void>;
}

function EditWorkspaceModal({
  workspace,
  availableLabels,
  theme,
  appearance,
  onClose,
  onSave,
}: EditWorkspaceModalProps) {
  const { t } = useTranslation(messages);
  const [titleInput, setTitleInput] = useState("");
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const [newLabelInput, setNewLabelInput] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (workspace) {
      setTitleInput(workspace.title ?? "");
      setSelectedLabels([...workspace.labels]);
      setNewLabelInput("");
      setSaving(false);
    }
  }, [workspace]);

  const allChoices = useMemo(() => {
    const merged = new Set<string>([...availableLabels, ...selectedLabels]);
    return [...merged].sort((a, b) => a.localeCompare(b));
  }, [availableLabels, selectedLabels]);

  const toggleLabel = (label: string) => {
    setSelectedLabels((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    );
  };

  const addNewLabel = () => {
    const trimmed = newLabelInput.trim();
    if (!trimmed) return;
    if (!selectedLabels.includes(trimmed)) {
      setSelectedLabels((prev) => [...prev, trimmed]);
    }
    setNewLabelInput("");
  };

  const handleSave = async () => {
    if (!workspace || saving) return;
    setSaving(true);
    try {
      const cleanedTitle = titleInput.trim();
      await onSave(workspace, cleanedTitle.length > 0 ? cleanedTitle : null, selectedLabels);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t("modalEditTitle")}
      open={Boolean(workspace)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Modal.Content>
        <View style={{ gap: 14 }}>
          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: "500",
                fontFamily: appearance.fontFamily,
                color: theme.colors.foreground,
                opacity: 0.85,
              }}
            >
              {t("titleFieldLabel")}
            </Text>
            <TextInput
              value={titleInput}
              onChangeText={setTitleInput}
              placeholder={workspace?.name ?? t("titlePlaceholder")}
              placeholderTextColor={theme.colors.foregroundMuted}
              style={{
                height: 36,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: theme.colors.border,
                paddingHorizontal: 10,
                fontSize: 13,
                fontFamily: appearance.fontFamily,
                color: theme.colors.foreground,
                backgroundColor: theme.colors.surface1,
              }}
            />
          </View>

          <View style={{ gap: 8 }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: "500",
                fontFamily: appearance.fontFamily,
                color: theme.colors.foreground,
                opacity: 0.85,
              }}
            >
              {t("labelsFieldLabel")}
            </Text>

            {allChoices.length > 0 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {allChoices.map((lbl) => {
                  const active = selectedLabels.includes(lbl);
                  return (
                    <Pressable
                      key={lbl}
                      onPress={() => toggleLabel(lbl)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 99,
                        borderWidth: 1,
                        borderColor: active ? theme.colors.foregroundMuted : theme.colors.border,
                        backgroundColor: active
                          ? withAlpha(theme.colors.foreground, 0.1, theme.colors.surface2)
                          : "transparent",
                      }}
                    >
                      {active ? (
                        <Icon name="Check" size={11} color={theme.colors.foreground} />
                      ) : null}
                      <Text
                        style={{
                          fontSize: 12,
                          fontFamily: appearance.fontFamily,
                          color: active ? theme.colors.foreground : theme.colors.foregroundMuted,
                          opacity: active ? 0.92 : 0.85,
                        }}
                      >
                        {lbl}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TextInput
                value={newLabelInput}
                onChangeText={setNewLabelInput}
                onSubmitEditing={addNewLabel}
                placeholder={t("newLabelPlaceholder")}
                placeholderTextColor={theme.colors.foregroundMuted}
                style={{
                  flex: 1,
                  height: 34,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  paddingHorizontal: 10,
                  fontSize: 12.5,
                  fontFamily: appearance.fontFamily,
                  color: theme.colors.foreground,
                  backgroundColor: theme.colors.surface1,
                }}
              />
              <Pressable
                onPress={addNewLabel}
                style={{
                  height: 34,
                  paddingHorizontal: 12,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.surface2,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="Plus" size={14} color={theme.colors.foreground} />
              </Pressable>
            </View>
          </View>

          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
            <Pressable
              onPress={onClose}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontFamily: appearance.fontFamily,
                  color: theme.colors.foregroundMuted,
                }}
              >
                {t("cancel")}
              </Text>
            </Pressable>

            <Pressable
              disabled={saving}
              onPress={() => {
                void handleSave();
              }}
              style={{
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: theme.colors.accent,
                opacity: saving ? 0.6 : 1,
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: "600",
                  fontFamily: appearance.fontFamily,
                  color: theme.colors.accentForeground,
                }}
              >
                {t("save")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal.Content>
    </Modal>
  );
}

interface SegmentedOption<V extends string> {
  readonly value: V;
  readonly label: string;
  readonly icon: string;
}

/** Matches Paseo's native SegmentedControl (surface2 track + surface0 bordered thumb). */
function PaseoSegmentedControl<V extends string>({
  options,
  value,
  onChange,
  theme,
  appearance,
}: {
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange: (next: V) => void;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
}) {
  const [hoveredValue, setHoveredValue] = useState<V | null>(null);
  const hoverBg = withAlpha(theme.colors.foreground, 0.05, "transparent");

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: theme.colors.surface2,
        borderRadius: 8,
        padding: 2,
        gap: 2,
      }}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        const hovered = !selected && hoveredValue === opt.value;
        const webHoverProps = IS_WEB
          ? ({
              onMouseEnter: () => setHoveredValue(opt.value),
              onMouseLeave: () => setHoveredValue((prev) => (prev === opt.value ? null : prev)),
            } as Record<string, unknown>)
          : {};

        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={{
              flex: 1,
              height: 26,
              borderRadius: 6,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
              borderWidth: 1,
              borderColor: selected ? theme.colors.border : "transparent",
              backgroundColor: selected
                ? theme.colors.surface0
                : hovered
                  ? hoverBg
                  : "transparent",
              ...(selected
                ? {
                    shadowColor: "#000000",
                    shadowOffset: { width: 0, height: 1 },
                    shadowRadius: 2,
                    shadowOpacity: 0.14,
                    elevation: 1,
                  }
                : {}),
            }}
            {...webHoverProps}
          >
            <Icon
              name={opt.icon}
              size={12}
              color={selected ? theme.colors.foreground : theme.colors.foregroundMuted}
            />
            <Text
              numberOfLines={1}
              style={{
                fontSize: appearance.metaFontSize + 0.5,
                fontFamily: appearance.fontFamily,
                fontWeight: selected ? "500" : "400",
                color: selected ? theme.colors.foreground : theme.colors.foregroundMuted,
                opacity: selected ? appearance.titleActiveOpacity : appearance.metaOpacity,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface ProjectSectionHeaderProps {
  projectRef: ProjectRef;
  fallbackTitle: string;
  count: number;
  running: number;
  pending: number;
  hostLabel: string;
  showHostChip: boolean;
  isCollapsed: boolean;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onToggle: () => void;
  onCreateWorkspace: (ref: ProjectRef) => void;
}

const ProjectSectionHeader = memo(function ProjectSectionHeader({
  projectRef,
  fallbackTitle,
  count,
  running,
  pending,
  hostLabel,
  showHostChip,
  isCollapsed,
  theme,
  appearance,
  onToggle,
  onCreateWorkspace,
}: ProjectSectionHeaderProps) {
  const project = useProject(projectRef);
  const { t } = useTranslation(messages);
  const [hovered, setHovered] = useState(false);
  const [plusHovered, setPlusHovered] = useState(false);

  const displayName = project?.displayName || fallbackTitle;
  const chipBg = withAlpha(theme.colors.foreground, 0.06, theme.colors.surface2);
  const hoverBg = withAlpha(theme.colors.foreground, 0.045, theme.colors.surface1);

  const webHoverProps = IS_WEB
    ? ({
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
      } as Record<string, unknown>)
    : {};

  const plusHoverProps = IS_WEB
    ? ({
        onMouseEnter: () => setPlusHovered(true),
        onMouseLeave: () => setPlusHovered(false),
      } as Record<string, unknown>)
    : {};

  return (
    <Pressable
      onPress={onToggle}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 10,
        paddingVertical: 5,
        marginHorizontal: 4,
        borderRadius: 6,
        backgroundColor: hovered ? hoverBg : "transparent",
        gap: 6,
      }}
      {...webHoverProps}
    >
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          overflow: "hidden",
        }}
      >
        <Icon
          name={isCollapsed ? "ChevronRight" : "ChevronDown"}
          size={11}
          color={theme.colors.foregroundMuted}
        />
        <ProjectIcon project={projectRef} size={14} displayName={displayName} />
        <Text
          numberOfLines={1}
          style={{
            fontSize: appearance.sectionFontSize + 0.5,
            fontWeight: "500",
            fontFamily: appearance.fontFamily,
            color: theme.colors.foreground,
            opacity: hovered ? appearance.titleActiveOpacity : appearance.titleOpacity,
            flexShrink: 1,
          }}
        >
          {displayName}
        </Text>
        <Text
          style={{
            fontSize: appearance.sectionFontSize,
            fontFamily: appearance.fontFamily,
            color: theme.colors.foregroundMuted,
            opacity: appearance.sectionOpacity,
            flexShrink: 0,
          }}
        >
          · {count}
        </Text>
        {pending > 0 && <Text style={{ fontSize: 11, color: theme.colors.statusWarning }}>● {pending}</Text>}
        {running > 0 && <Text style={{ fontSize: 11, color: theme.colors.statusSuccess }}>● {running}</Text>}
        {showHostChip ? (
          <View
            style={{
              paddingHorizontal: 4.5,
              paddingVertical: 0.5,
              borderRadius: 4,
              backgroundColor: chipBg,
              flexShrink: 0,
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                fontSize: appearance.sectionFontSize - 1,
                fontFamily: appearance.fontFamily,
                color: theme.colors.foregroundMuted,
                opacity: appearance.metaOpacity,
              }}
            >
              {hostLabel}
            </Text>
          </View>
        ) : null}
      </View>

      <Pressable
        accessibilityLabel={t("newInProject")}
        onPress={(e) => {
          e.stopPropagation?.();
          onCreateWorkspace(projectRef);
        }}
        style={{
          width: 22,
          height: 22,
          borderRadius: 5,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: plusHovered ? chipBg : "transparent",
          flexShrink: 0,
        }}
        {...plusHoverProps}
      >
        <Icon
          name="Plus"
          size={13}
          color={plusHovered ? theme.colors.foreground : theme.colors.foregroundMuted}
        />
      </Pressable>
    </Pressable>
  );
});

const ProjectPickerRow = memo(function ProjectPickerRow({
  projectRef,
  hostLabel,
  showHostChip,
  filterQuery,
  theme,
  appearance,
  onSelect,
}: {
  projectRef: ProjectRef;
  hostLabel: string;
  showHostChip: boolean;
  filterQuery: string;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onSelect: (ref: ProjectRef) => void;
}) {
  const project = useProject(projectRef);
  const [hovered, setHovered] = useState(false);

  if (!project) return null;

  if (filterQuery) {
    const hay = `${project.displayName} ${project.rootPath} ${hostLabel}`.toLowerCase();
    if (!hay.includes(filterQuery)) return null;
  }

  const hoverBg = withAlpha(theme.colors.foreground, 0.06, theme.colors.surface2);
  const chipBg = withAlpha(theme.colors.foreground, 0.07, theme.colors.surface2);
  const webHoverProps = IS_WEB
    ? ({
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
      } as Record<string, unknown>)
    : {};

  return (
    <Pressable
      onPress={() => onSelect(projectRef)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: hovered ? hoverBg : "transparent",
      }}
      {...webHoverProps}
    >
      <ProjectIcon project={projectRef} size={18} displayName={project.displayName} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: "500",
              fontFamily: appearance.fontFamily,
              color: theme.colors.foreground,
              opacity: appearance.titleActiveOpacity,
              flexShrink: 1,
            }}
          >
            {project.displayName}
          </Text>
          {showHostChip ? (
            <View
              style={{
                paddingHorizontal: 5,
                paddingVertical: 1,
                borderRadius: 4,
                backgroundColor: chipBg,
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontFamily: appearance.fontFamily,
                  color: theme.colors.foregroundMuted,
                }}
              >
                {hostLabel}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 11,
            fontFamily: appearance.fontFamily,
            color: theme.colors.foregroundMuted,
            opacity: 0.8,
          }}
        >
          {project.rootPath}
        </Text>
      </View>
      <Icon name="Plus" size={14} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
});

interface FocusSidebarViewProps extends PluginSidebarViewProps {
  workspaceLayout: (id: string) => PluginWorkspaceLayout;
  onSelectDefault: () => void;
}

export function FocusSidebarView({
  theme,
  layout,
  active,
  navigation,
  workspaceLayout,
  onSelectDefault,
}: FocusSidebarViewProps) {
  const { t } = useTranslation(messages);
  const paseo = usePaseo();
  const toast = useToast();
  const hosts = useHosts();
  const {
    values: appearanceSettingsValues,
    updateField: updateAppearanceField,
  } = useAppearanceSettingsState();
  const timeBasis = appearanceSettingsValues.timeBasis;
  const appearance = useMemo(
    () => resolveAppearance(appearanceSettingsValues, theme),
    [appearanceSettingsValues, theme],
  );

  const [groupMode, setGroupMode] = useState<SidebarGroupMode>(
    appearanceSettingsValues.groupMode,
  );
  useEffect(() => {
    setGroupMode(appearanceSettingsValues.groupMode);
  }, [appearanceSettingsValues.groupMode]);

  const handleGroupModeChange = useCallback(
    (next: SidebarGroupMode) => {
      setGroupMode(next);
      void updateAppearanceField("groupMode", next);
    },
    [updateAppearanceField],
  );

  const [query, setQuery] = useState("");
  const [selectedHostId, setSelectedHostId] = useState<string | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const tree = useSidebarTree(active, appearanceSettingsValues);
  const projectLimit = Number(appearanceSettingsValues.projectLimit);
  const [editingWs, setEditingWs] = useState<PluginWorkspaceSnapshot | null>(null);
  const [touchMenuWs, setTouchMenuWs] = useState<PluginWorkspaceSnapshot | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [appearanceModalOpen, setAppearanceModalOpen] = useState(false);
  const [newWsModalOpen, setNewWsModalOpen] = useState(false);
  const [projectSearchQuery, setProjectSearchQuery] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const hostLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hosts) {
      map.set(h.serverId, h.label || h.serverId);
    }
    return map;
  }, [hosts]);

  useEffect(() => {
    if (selectedHostId && !hostLabelById.has(selectedHostId)) {
      setSelectedHostId(null);
    }
  }, [selectedHostId, hostLabelById]);

  const normalizedQuery = query.trim().toLowerCase();

  const labelGroupsQuery = useMemo(
    () => ({
      ...(selectedHostId ? { hosts: [selectedHostId] } : {}),
      where: (ws: PluginWorkspaceSnapshot) =>
        !ws.background && !ws.archivingAt && ws.labels.length > 0,
      groupBy: (ws: PluginWorkspaceSnapshot) => ws.labels,
    }),
    [selectedHostId],
  );
  const labelGroups = useWorkspaces(labelGroupsQuery);

  const availableLabels = useMemo(
    () => labelGroups.map((g) => g.key).sort((a, b) => a.localeCompare(b)),
    [labelGroups],
  );

  useEffect(() => {
    if (selectedLabel && !availableLabels.includes(selectedLabel)) {
      setSelectedLabel(null);
    }
  }, [selectedLabel, availableLabels]);

  const projectListQuery = useMemo(
    () => (selectedHostId ? { hosts: [selectedHostId] } : undefined),
    [selectedHostId],
  );
  const projectRefs = useProjects(projectListQuery);
  const projectRefByKey = useMemo(() => {
    const map = new Map<string, ProjectRef>();
    for (const ref of projectRefs) {
      map.set(ref.key, ref);
    }
    return map;
  }, [projectRefs]);

  const groups = useAgents(useMemo(() => ({
    where: (a: PluginAgentSnapshot) => !a.background,
    groupBy: (a: PluginAgentSnapshot) => ({ key: a.workspace.key, title: a.workspaceId }),
    orderBy: (a: PluginAgentSnapshot, b: PluginAgentSnapshot) =>
      b.lastActivityAt.localeCompare(a.lastActivityAt) || a.ref.key.localeCompare(b.ref.key),
  }), []));
  // Layouts are scoped to this plugin installation. Never guess another host's tabs.
  const layouts = useMemo(() => {
    const result = new Map<string, PluginWorkspaceLayout>();
    for (const group of groups) {
      const first = group.items[0];
      if (!first || !group.title) continue;
      try {
        if (paseo.agents.ref(first.id).address.serverId === first.hostId) {
          result.set(group.key, workspaceLayout(group.title));
        }
      } catch { /* disconnected host */ }
    }
    return result;
  }, [groups, paseo, workspaceLayout, hosts]);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    const cleanups = Array.from(layouts.values(), (layout) => layout.subscribe(refresh));
    return () => cleanups.forEach((unsubscribe) => unsubscribe());
  }, [layouts]);
  const running = useAgents(useMemo(() => ({
    where: (a: PluginAgentSnapshot) => !a.background && a.status === "running",
  }), []));
  const previous = useRef<{ running: Set<string>; chats: Map<string, readonly AgentRef[]> } | null>(null);
  const ordered = useMemo(() => {
    const prior = previous.current;
    const started = new Set(running.filter((ref) => !prior?.running.has(ref.key)).map((ref) => ref.key));
    const chats = new Map<string, readonly AgentRef[]>();
    for (const group of groups) {
      chats.set(group.key, keepChatOrder(group.items, prior?.chats.get(group.key), started));
    }
    return { running: new Set(running.map((ref) => ref.key)), chats };
  }, [groups, running]);
  useEffect(() => { previous.current = ordered; }, [ordered]);
  const visibleByWorkspace = useMemo(() => {
    const result = new Map(ordered.chats);
    for (const [key, layout] of layouts) {
      const tabs = agentTabs(layout);
      // Only a missing layout falls back to recent chats. A known empty layout stays empty.
      if (tabs) result.set(key, result.get(key)!.filter((ref) => tabs.has(ref.id)));
    }
    return result;
  }, [ordered, layouts, revision]);
  const permissions = useAgents(useMemo(() => ({
    where: (a: PluginAgentSnapshot) => !a.background && a.attentionReason === "permission",
  }), []));
  const permissionKeys = useMemo(() => new Set(permissions.map((ref) => ref.key)), [permissions]);
  const searchGroups = useAgents(useMemo(() => ({
    where: (a: PluginAgentSnapshot) => Boolean(normalizedQuery) && !a.background &&
      getAgentDisplayTitle(a).toLowerCase().includes(normalizedQuery),
    groupBy: (a: PluginAgentSnapshot) => a.workspace.key,
  }), [normalizedQuery]));
  const matches = useMemo(() => {
    const result = new Map<string, readonly AgentRef[]>();
    for (const group of searchGroups) {
      const keys = new Set(group.items.map((ref) => ref.key));
      const found = visibleByWorkspace.get(group.key)?.filter((ref) => keys.has(ref.key));
      if (found?.length) result.set(group.key, found);
    }
    return result;
  }, [searchGroups, visibleByWorkspace]);
  const bucketQuery = useMemo(
    () => ({
      ...(selectedHostId ? { hosts: [selectedHostId] } : {}),
      where: (ws: PluginWorkspaceSnapshot) => {
        if (ws.background || ws.archivingAt) return false;
        if (selectedLabel && !ws.labels.includes(selectedLabel)) return false;
        if (normalizedQuery) {
          const hostLabel = hostLabelById.get(ws.hostId) ?? ws.hostId;
          if (!matches.has(ws.ref.key) && !matchesWorkspaceQuery(ws, hostLabel, normalizedQuery)) return false;
        }
        return true;
      },
      orderBy: (a: PluginWorkspaceSnapshot, b: PluginWorkspaceSnapshot) => {
        if (groupMode === "project" && Boolean(a.pinnedAt) !== Boolean(b.pinnedAt)) return a.pinnedAt ? -1 : 1;
        return compareWorkspaces(a, b, timeBasis);
      },
      groupBy: (ws: PluginWorkspaceSnapshot) => {
        if (groupMode === "project") {
          return { key: `proj:${ws.project.key}`, title: ws.projectDisplayName };
        }
        return classifyWorkspaceBucket(ws, nowMs, timeBasis);
      },
    }),
    [selectedHostId, selectedLabel, normalizedQuery, matches, hostLabelById, nowMs, timeBasis, groupMode],
  );
  const statuses = useWorkspaces(useMemo(() => ({
    ...bucketQuery,
    where: (ws: PluginWorkspaceSnapshot) => groupMode === "project" && bucketQuery.where(ws) && isLiveIndicator(ws.indicator),
    groupBy: (ws: PluginWorkspaceSnapshot) => `${ws.indicator === "running" ? "running" : "pending"}:${ws.project.key}`,
  }), [bucketQuery, groupMode]));
  const counts = new Map(statuses.map((g) => [g.key, g.items.length]));
  const bucketGroups = useWorkspaces(bucketQuery);

  const bucketsByKey = useMemo(() => {
    const map = new Map<string, readonly WorkspaceRef[]>();
    for (const g of bucketGroups) {
      map.set(g.key, g.items);
    }
    return map;
  }, [bucketGroups]);

  const projectGroups = useMemo(
    () => bucketGroups.filter((g) => g.key.startsWith("proj:")),
    [bucketGroups],
  );

  const older30dQuery = useMemo(
    () => ({
      ...(selectedHostId ? { hosts: [selectedHostId] } : {}),
      where: (ws: PluginWorkspaceSnapshot) =>
        !ws.background &&
        !ws.archivingAt &&
        !ws.pinnedAt &&
        !isLiveIndicator(ws.indicator) &&
        classifyWorkspaceBucket(ws, nowMs, timeBasis) === "older" &&
        isOlderThanDays(ws, nowMs, 30, timeBasis),
    }),
    [selectedHostId, nowMs, timeBasis],
  );
  const older30dRefs = useWorkspaces(older30dQuery);
  const olderAllRefs = bucketsByKey.get("older") ?? [];

  const [target, setTarget] = useState<ChatTarget | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<PluginWorkspaceSnapshot | null>(null);
  const key = target?.ref.key;
  const chatLayout = key ? layouts.get(key) : undefined;
  const picker = target && (
    <ChatPicker key={target.ref.key} target={target} compact={layout.compact}
      agents={visibleByWorkspace.get(target.ref.key) ?? []} activeKey={active.agent?.key ?? null}
      host={hostLabelById.get(target.ref.hostId) ?? target.ref.hostId}
      onDismiss={() => setTarget(null)} onSelect={(ref) => { setTarget(null); navigation.openAgent(ref); }}
      onCloseTab={chatLayout ? (ref) => {
        try {
          const tabId = agentTabs(chatLayout)?.get(ref.id);
          if (tabId) chatLayout.close(tabId);
          else toast.error(t("noChatLayout"));
        } catch (err) { toast.error(getErrorMessage(err)); }
      } : undefined}
      theme={theme} appearance={appearance} nowMs={nowMs} />
  );
  const renderWorkspace = (ref: WorkspaceRef) => {
    const found = matches.get(ref.key);
    const visible = visibleByWorkspace.get(ref.key);
    return (
      <WorkspaceRow key={ref.key} workspaceRef={ref} selected={key === ref.key}
        count={found?.length ?? visible?.length ?? 0} needsPermission={visible?.some((agent) => permissionKeys.has(agent.key)) ?? false}
        host={hostLabelById.get(ref.hostId) ?? ref.hostId} showProject={groupMode === "time"} nowMs={nowMs} timeBasis={timeBasis}
        isActive={active.workspace?.key === ref.key} theme={theme} appearance={appearance} compact={layout.compact}
        onOpenWorkspace={navigation.openWorkspace} onActions={setTouchMenuWs}
        onChats={(x, y) => setTarget({ ref, x, y, search: found ? query.trim() : "" })} />
    );
  };

  const handleOpenProject = useCallback(
    (ref: ProjectRef) => {
      setNewWsModalOpen(false);
      setProjectSearchQuery("");
      navigation.openProject(ref);
    },
    [navigation],
  );

  const handleTogglePin = useCallback(
    async (ws: PluginWorkspaceSnapshot) => {
      try {
        const nextPinned = !ws.pinnedAt;
        await paseo.workspaces.ref(ws.ref).setPinned(nextPinned);
        toast.show(nextPinned ? t("toastPinned") : t("toastUnpinned"), {
          variant: "success",
        });
      } catch (err) {
        toast.error(t("toastError", { error: getErrorMessage(err) }));
      }
    },
    [paseo, toast, t],
  );

  const handleArchive = useCallback(
    async (ws: PluginWorkspaceSnapshot) => {
      try {
        await paseo.workspaces.ref(ws.ref).archive();
        toast.show(t("toastArchived"), { variant: "info" });
      } catch (err) {
        toast.error(t("toastError", { error: getErrorMessage(err) }));
      }
    },
    [paseo, toast, t],
  );

  const handleSaveEdit = useCallback(
    async (
      ws: PluginWorkspaceSnapshot,
      nextTitle: string | null,
      nextLabels: readonly string[],
    ) => {
      try {
        const handle = paseo.workspaces.ref(ws.ref);
        const currentTitle = ws.title?.trim() || null;
        if (nextTitle !== currentTitle) {
          await handle.setTitle(nextTitle);
        }

        const prevSet = new Set(ws.labels);
        const nextSet = new Set(nextLabels);
        for (const lbl of nextSet) {
          if (!prevSet.has(lbl)) {
            await handle.setLabel(lbl, { assigned: true });
          }
        }
        for (const lbl of prevSet) {
          if (!nextSet.has(lbl)) {
            await handle.setLabel(lbl, { assigned: false });
          }
        }

        toast.show(t("toastSaved"), { variant: "success" });
      } catch (err) {
        toast.error(t("toastError", { error: getErrorMessage(err) }));
      }
    },
    [paseo, toast, t],
  );

  const handleBulkArchive = useCallback(
    async (refs: readonly WorkspaceRef[]) => {
      if (bulkBusy || refs.length === 0) return;
      setBulkBusy(true);
      let archivedCount = 0;
      try {
        for (const ref of refs) {
          try {
            await paseo.workspaces.ref(ref).archive();
            archivedCount += 1;
          } catch {
            // Continue archiving remaining items
          }
        }
        toast.show(t("toastBulkArchived", { count: archivedCount }), {
          variant: "success",
        });
        setBulkModalOpen(false);
      } finally {
        setBulkBusy(false);
      }
    },
    [bulkBusy, paseo, toast, t],
  );

  const sectionTitle = (key: WorkspaceBucketKey): string => {
    switch (key) {
      case "live":
        return t("secLive");
      case "pinned":
        return t("secPinned");
      case "today":
        return t("secToday");
      case "week":
        return t("secWeek");
      case "older":
        return t("secOlder");
    }
  };

  const showHostChip = hosts.length > 1 || selectedHostId !== null;
  const hasFilters = Boolean(normalizedQuery || selectedHostId || selectedLabel);
  const totalVisible = bucketGroups.reduce((sum, g) => sum + g.items.length, 0);

  const softSurface = withAlpha(theme.colors.foreground, 0.04, theme.colors.surface1);
  const softBorder = withAlpha(theme.colors.foreground, 0.09, theme.colors.border);

  const pillStyle = (selected: boolean): ViewStyle => ({
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: selected ? withAlpha(theme.colors.foreground, 0.22, theme.colors.border) : softBorder,
    backgroundColor: selected
      ? withAlpha(theme.colors.foreground, 0.1, theme.colors.surface2)
      : "transparent",
    flexShrink: 0,
  });

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 === "#000000" ? theme.colors.surface2 : "transparent" }}>
      {picker}
      <View style={{ flex: 1, minHeight: 0, display: layout.compact && target ? "none" : "flex" }}>
      <View style={{ paddingHorizontal: 11, paddingVertical: 9, gap: 9, borderBottomWidth: 1, borderBottomColor: softBorder }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Text numberOfLines={1} style={{ flex: 1, marginLeft: 3, fontSize: 14, fontWeight: "600", color: theme.colors.foreground }}>{t("workspaceList")}</Text>
          {!normalizedQuery && <Pressable accessibilityRole="button" accessibilityLabel={t("collapseAll")} style={{ padding: 7 }} onPress={() => tree.collapse(groupMode === "time")}>
            <Icon name="ChevronsDownUp" size={15} color={theme.colors.foregroundMuted} />
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={t("appearanceButton")} onPress={() => setAppearanceModalOpen(true)} style={{ padding: 7 }}>
            <Icon name="SlidersHorizontal" size={15} color={theme.colors.foregroundMuted} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t("sidebarSwitchToDefault")} onPress={onSelectDefault} style={{ padding: 7 }}>
            <Icon name="PanelLeft" size={15} color={theme.colors.foregroundMuted} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t("newWorkspace")} onPress={() => { setProjectSearchQuery(""); setNewWsModalOpen(true); }} style={{ padding: 6, borderRadius: 7, backgroundColor: softSurface }}>
            <Icon name="Plus" size={17} color={theme.colors.foreground} />
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 10, backgroundColor: softSurface, borderRadius: 8, height: layout.compact ? 40 : 33 }}>
          <Icon name="Search" size={14} color={theme.colors.foregroundMuted} />
          <TextInput accessibilityLabel={t("searchPlaceholder")} value={query} onChangeText={setQuery} placeholder={t("searchPlaceholder")} placeholderTextColor={theme.colors.foregroundMuted}
            style={{ flex: 1, minWidth: 0, fontSize: 12.5, paddingVertical: 0, color: theme.colors.foreground }} />
          {!!query && <Pressable accessibilityLabel={t("clearChatSearch")} onPress={() => setQuery("")} hitSlop={4}><Icon name="X" size={13} color={theme.colors.foregroundMuted} /></Pressable>}
          {(hosts.length > 1 || availableLabels.length > 0 || selectedHostId || selectedLabel) && <Pressable accessibilityLabel={t("filters")} accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen(!filtersOpen)} hitSlop={5}>
            <Icon name="ListFilter" size={16} color={filtersOpen || selectedHostId || selectedLabel ? theme.colors.accent : theme.colors.foregroundMuted} />
          </Pressable>}
        </View>
        {filtersOpen && <>
        {/* Host filter pills: wrap cleanly and scroll vertically when overflowing */}
        {hosts.length > 1 ? (
          <ScrollView
            nestedScrollEnabled
            style={{ maxHeight: 62 }}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Pressable
                onPress={() => setSelectedHostId(null)}
                style={pillStyle(selectedHostId === null)}
              >
                <Text
                  style={{
                    fontSize: appearance.metaFontSize,
                    fontFamily: appearance.fontFamily,
                    fontWeight: selectedHostId === null ? "500" : "400",
                    color:
                      selectedHostId === null
                        ? theme.colors.foreground
                        : theme.colors.foregroundMuted,
                    opacity:
                      selectedHostId === null
                        ? appearance.titleActiveOpacity
                        : appearance.metaOpacity,
                  }}
                >
                  {t("allHosts")}
                </Text>
              </Pressable>
              {hosts.map((host) => {
                const selected = selectedHostId === host.serverId;
                const onlineColor =
                  host.status === "online"
                    ? theme.colors.statusSuccess
                    : host.status === "error"
                      ? theme.colors.statusDanger
                      : theme.colors.foregroundMuted;
                return (
                  <Pressable
                    key={host.serverId}
                    onPress={() => setSelectedHostId(selected ? null : host.serverId)}
                    style={pillStyle(selected)}
                  >
                    <View
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: 99,
                        backgroundColor: onlineColor,
                        opacity: 0.85,
                      }}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: appearance.metaFontSize,
                        fontFamily: appearance.fontFamily,
                        fontWeight: selected ? "500" : "400",
                        color: selected
                          ? theme.colors.foreground
                          : theme.colors.foregroundMuted,
                        opacity: selected
                          ? appearance.titleActiveOpacity
                          : appearance.metaOpacity,
                      }}
                    >
                      {host.label || host.serverId}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : null}

        {/* Label filter pills: wrap cleanly and scroll vertically when overflowing */}
        {availableLabels.length > 0 ? (
          <ScrollView
            nestedScrollEnabled
            style={{ maxHeight: 58 }}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Pressable
                onPress={() => setSelectedLabel(null)}
                style={pillStyle(selectedLabel === null)}
              >
                <Text
                  style={{
                    fontSize: appearance.metaFontSize,
                    fontFamily: appearance.fontFamily,
                    fontWeight: selectedLabel === null ? "500" : "400",
                    color:
                      selectedLabel === null
                        ? theme.colors.foreground
                        : theme.colors.foregroundMuted,
                    opacity:
                      selectedLabel === null
                        ? appearance.titleActiveOpacity
                        : appearance.metaOpacity,
                  }}
                >
                  {t("allLabels")}
                </Text>
              </Pressable>
              {availableLabels.map((lbl) => {
                const selected = selectedLabel === lbl;
                return (
                  <Pressable
                    key={lbl}
                    onPress={() => setSelectedLabel(selected ? null : lbl)}
                    style={pillStyle(selected)}
                  >
                    <Text
                      style={{
                        fontSize: appearance.metaFontSize,
                        fontFamily: appearance.fontFamily,
                        fontWeight: selected ? "500" : "400",
                        color: selected
                          ? theme.colors.foreground
                          : theme.colors.foregroundMuted,
                        opacity: selected
                          ? appearance.titleActiveOpacity
                          : appearance.metaOpacity,
                      }}
                    >
                      {lbl}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : null}
        </>}
        {/* Paseo-native SegmentedControl: By Time | By Project */}
        <PaseoSegmentedControl<SidebarGroupMode>
          value={groupMode}
          onChange={handleGroupModeChange}
          theme={theme}
          appearance={appearance}
          options={[
            { value: "time", label: t("groupByTime"), icon: "Clock" },
            { value: "project", label: t("groupByProject"), icon: "Folder" },
          ]}
        />
      </View>

      {/* Main scrollable list (Time buckets or Project groups) */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 6, paddingBottom: 18 }}
      >
        {totalVisible === 0 ? (
          <View style={{ padding: 24, alignItems: "center" }}>
            <Text
              style={{
                fontSize: appearance.metaFontSize + 0.5,
                fontFamily: appearance.fontFamily,
                color: theme.colors.foregroundMuted,
                opacity: appearance.metaOpacity,
              }}
            >
              {hasFilters ? t("emptyFiltered") : t("emptyAll")}
            </Text>
          </View>
        ) : (
          <>
            {(groupMode === "time"
              ? BUCKET_ORDER
              : []
            ).map((bucketKey) => {
              const refs = bucketsByKey.get(bucketKey);
              if (!refs || refs.length === 0) return null;

              const isCollapsed =
                !normalizedQuery && tree.collapsedBuckets.includes(bucketKey);

              return (
                <View key={bucketKey} style={{ marginBottom: 8 }}>
                  <Pressable
                    onPress={() => tree.toggleBucket(bucketKey)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingHorizontal: 12,
                      paddingVertical: 5,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                      <Icon
                        name={isCollapsed ? "ChevronRight" : "ChevronDown"}
                        size={11}
                        color={theme.colors.foregroundMuted}
                      />
                      <Text
                        style={{
                          fontSize: appearance.sectionFontSize,
                          fontWeight: "500",
                          fontFamily: appearance.fontFamily,
                          color: theme.colors.foregroundMuted,
                          opacity: appearance.sectionOpacity,
                          letterSpacing: 0.2,
                        }}
                      >
                        {sectionTitle(bucketKey)} · {refs.length}
                      </Text>
                    </View>

                    {bucketKey === "older" && refs.length > 0 ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation?.();
                          setBulkModalOpen(true);
                        }}
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                          borderRadius: 5,
                          borderWidth: 1,
                          borderColor: softBorder,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: appearance.sectionFontSize - 0.5,
                            fontFamily: appearance.fontFamily,
                            color: theme.colors.foregroundMuted,
                            opacity: appearance.metaOpacity,
                          }}
                        >
                          {t("bulkArchive")}
                        </Text>
                      </Pressable>
                    ) : null}
                  </Pressable>

                  {!isCollapsed
                    ? refs.map(renderWorkspace)
                    : null}
                </View>
              );
            })}

            {groupMode === "project"
              ? projectGroups.map((group) => {
                  const rawProjKey = group.key.slice("proj:".length);
                  const projRef = projectRefByKey.get(rawProjKey);
                  const isCollapsed = !normalizedQuery && !tree.projects.includes(group.key);
                  const full = tree.full.includes(group.key);
                  const rows = full || normalizedQuery ? group.items : group.items.slice(0, projectLimit);
                  const firstWsHostId = group.items[0]?.hostId ?? projRef?.hostId ?? "";
                  const projHostLabel =
                    hostLabelById.get(firstWsHostId) ?? firstWsHostId;

                  return (
                    <View key={group.key} style={{ marginBottom: 8 }}>
                      {projRef ? (
                        <ProjectSectionHeader
                          projectRef={projRef}
                          fallbackTitle={group.title ?? rawProjKey}
                          count={group.items.length}
                          running={counts.get(`running:${rawProjKey}`) ?? 0}
                          pending={counts.get(`pending:${rawProjKey}`) ?? 0}
                          hostLabel={projHostLabel}
                          showHostChip={showHostChip}
                          isCollapsed={isCollapsed}
                          theme={theme}
                          appearance={appearance}
                          onToggle={() => tree.toggleProject(group.key)}
                          onCreateWorkspace={handleOpenProject}
                        />
                      ) : (
                        <Pressable
                          onPress={() => tree.toggleProject(group.key)}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            paddingHorizontal: 12,
                            paddingVertical: 5,
                            gap: 5,
                          }}
                        >
                          <Icon
                            name={isCollapsed ? "ChevronRight" : "ChevronDown"}
                            size={11}
                            color={theme.colors.foregroundMuted}
                          />
                          <Text
                            numberOfLines={1}
                            style={{
                              fontSize: appearance.sectionFontSize + 0.5,
                              fontWeight: "500",
                              fontFamily: appearance.fontFamily,
                              color: theme.colors.foregroundMuted,
                              opacity: appearance.sectionOpacity,
                            }}
                          >
                            {group.title ?? rawProjKey} · {group.items.length}
                          </Text>
                        </Pressable>
                      )}

                      {!isCollapsed
                        ? rows.map(renderWorkspace)
                        : null}
                      {!isCollapsed && !normalizedQuery && group.items.length > projectLimit ? (
                        <Pressable onPress={() => tree.toggleFull(group.key)} style={{ paddingLeft: 24, paddingVertical: 6 }}>
                          <Text style={{ color: theme.colors.foregroundMuted, fontSize: appearance.metaFontSize }}>
                            {full ? t("showLess") : t("moreProjects", { count: group.items.length - projectLimit })}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })
              : null}
          </>
        )}
      </ScrollView>

      </View>
      {/* New Workspace Project Picker Modal */}
      <Modal
        title={t("newWorkspaceModalTitle")}
        open={newWsModalOpen}
        onOpenChange={(open) => {
          setNewWsModalOpen(open);
          if (!open) setProjectSearchQuery("");
        }}
      >
        <Modal.Content>
          <View style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                height: 34,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface1,
                paddingHorizontal: 9,
                gap: 6,
              }}
            >
              <Icon name="Search" size={13} color={theme.colors.foregroundMuted} />
              <TextInput
                value={projectSearchQuery}
                onChangeText={setProjectSearchQuery}
                placeholder={t("searchProjectPlaceholder")}
                placeholderTextColor={theme.colors.foregroundMuted}
                style={{
                  flex: 1,
                  fontSize: 12.5,
                  fontFamily: appearance.fontFamily,
                  color: theme.colors.foreground,
                  paddingVertical: 0,
                }}
              />
              {projectSearchQuery ? (
                <Pressable onPress={() => setProjectSearchQuery("")} style={{ padding: 2 }}>
                  <Icon name="X" size={12} color={theme.colors.foregroundMuted} />
                </Pressable>
              ) : null}
            </View>

            {projectRefs.length === 0 ? (
              <View style={{ paddingVertical: 18, alignItems: "center" }}>
                <Text
                  style={{
                    fontSize: 12.5,
                    fontFamily: appearance.fontFamily,
                    color: theme.colors.foregroundMuted,
                  }}
                >
                  {t("noProjects")}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 2 }}>
                {projectRefs.map((pRef) => (
                  <ProjectPickerRow
                    key={pRef.key}
                    projectRef={pRef}
                    hostLabel={hostLabelById.get(pRef.hostId) ?? pRef.hostId}
                    showHostChip={showHostChip}
                    filterQuery={projectSearchQuery.trim().toLowerCase()}
                    theme={theme}
                    appearance={appearance}
                    onSelect={handleOpenProject}
                  />
                ))}
              </View>
            )}
          </View>
        </Modal.Content>
      </Modal>

      {/* Quick Appearance & Font Settings Modal */}
      <Modal
        title={t("appearanceButton")}
        open={appearanceModalOpen}
        onOpenChange={setAppearanceModalOpen}
      >
        <Modal.Content>
          <AppearanceSettingsControls theme={theme} />
        </Modal.Content>
      </Modal>

      {/* Rename & Labels Modal */}
      <EditWorkspaceModal
        workspace={editingWs}
        availableLabels={availableLabels}
        theme={theme}
        appearance={appearance}
        onClose={() => setEditingWs(null)}
        onSave={handleSaveEdit}
      />

      {/* Touch / Mobile Action Modal */}
      <Modal
        title={touchMenuWs ? getWorkspaceDisplayTitle(touchMenuWs) : t("moreActions")}
        open={Boolean(touchMenuWs)}
        onOpenChange={(open) => {
          if (!open) setTouchMenuWs(null);
        }}
      >
        <Modal.Content>
          {touchMenuWs ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: theme.colors.foregroundMuted }}>{[hostLabelById.get(touchMenuWs.hostId), touchMenuWs.projectDisplayName, ...touchMenuWs.labels, formatRelativeTime(getWorkspaceActivityMs(touchMenuWs, timeBasis), nowMs, t("justNow"))].filter(Boolean).join(" · ")}</Text>
              <Pressable
                onPress={() => {
                  const target = touchMenuWs;
                  setTouchMenuWs(null);
                  void handleTogglePin(target);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  padding: 12,
                  borderRadius: 8,
                  backgroundColor: theme.colors.surface1,
                }}
              >
                <Icon
                  name={touchMenuWs.pinnedAt ? "PinOff" : "Pin"}
                  size={15}
                  color={theme.colors.foreground}
                />
                <Text
                  style={{
                    fontSize: 13.5,
                    fontFamily: appearance.fontFamily,
                    color: theme.colors.foreground,
                  }}
                >
                  {touchMenuWs.pinnedAt ? t("unpin") : t("pin")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const target = touchMenuWs;
                  setTouchMenuWs(null);
                  setEditingWs(target);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  padding: 12,
                  borderRadius: 8,
                  backgroundColor: theme.colors.surface1,
                }}
              >
                <Icon name="Pencil" size={15} color={theme.colors.foreground} />
                <Text
                  style={{
                    fontSize: 13.5,
                    fontFamily: appearance.fontFamily,
                    color: theme.colors.foreground,
                  }}
                >
                  {t("edit")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const target = touchMenuWs;
                  setTouchMenuWs(null);
                  setArchiveTarget(target);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  padding: 12,
                  borderRadius: 8,
                  backgroundColor: withAlpha(theme.colors.statusDanger, 0.12, theme.colors.surface1),
                }}
              >
                <Icon name="Archive" size={15} color={theme.colors.statusDanger} />
                <Text
                  style={{
                    fontSize: 13.5,
                    fontFamily: appearance.fontFamily,
                    fontWeight: "600",
                    color: theme.colors.statusDanger,
                  }}
                >
                  {t("archive")}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </Modal.Content>
      </Modal>

      {archiveTarget && <Modal open title={t("archive")} onOpenChange={(open) => { if (!open) setArchiveTarget(null); }}>
        <Modal.Content>
          <Text style={{ color: theme.colors.foreground }}>{t("archiveWorkspacePrompt", { name: getWorkspaceDisplayTitle(archiveTarget) })}</Text>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 20 }}>
            <Pressable onPress={() => setArchiveTarget(null)}><Text style={{ color: theme.colors.foreground }}>{t("cancel")}</Text></Pressable>
            <Pressable onPress={() => { setArchiveTarget(null); void handleArchive(archiveTarget); }}><Text style={{ color: theme.colors.statusDanger }}>{t("archive")}</Text></Pressable>
          </View>
        </Modal.Content>
      </Modal>}
      {/* Bulk Archive Modal */}
      <Modal
        title={t("bulkModalTitle")}
        open={bulkModalOpen}
        onOpenChange={(open) => {
          if (!open && !bulkBusy) setBulkModalOpen(false);
        }}
      >
        <Modal.Content>
          <View style={{ gap: 12 }}>
            <Text
              style={{
                fontSize: 12.5,
                lineHeight: 18,
                fontFamily: appearance.fontFamily,
                color: theme.colors.foregroundMuted,
              }}
            >
              {t("bulkModalDesc")}
            </Text>

            {older30dRefs.length > 0 ? (
              <Pressable
                disabled={bulkBusy}
                onPress={() => {
                  void handleBulkArchive(older30dRefs);
                }}
                style={{
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  borderRadius: 8,
                  backgroundColor: theme.colors.accent,
                  alignItems: "center",
                  opacity: bulkBusy ? 0.6 : 1,
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    fontFamily: appearance.fontFamily,
                    color: theme.colors.accentForeground,
                  }}
                >
                  {bulkBusy
                    ? t("archiving")
                    : t("bulkArchive30d", { count: older30dRefs.length })}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              disabled={bulkBusy || olderAllRefs.length === 0}
              onPress={() => {
                void handleBulkArchive(olderAllRefs);
              }}
              style={{
                paddingVertical: 10,
                paddingHorizontal: 14,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: withAlpha(theme.colors.statusDanger, 0.5, theme.colors.border),
                backgroundColor: withAlpha(theme.colors.statusDanger, 0.1, "transparent"),
                alignItems: "center",
                opacity: bulkBusy || olderAllRefs.length === 0 ? 0.5 : 1,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "600",
                  fontFamily: appearance.fontFamily,
                  color: theme.colors.statusDanger,
                }}
              >
                {bulkBusy
                  ? t("archiving")
                  : t("bulkArchiveAllOlder", { count: olderAllRefs.length })}
              </Text>
            </Pressable>

            <Pressable
              disabled={bulkBusy}
              onPress={() => setBulkModalOpen(false)}
              style={{
                paddingVertical: 8,
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontFamily: appearance.fontFamily,
                  color: theme.colors.foregroundMuted,
                }}
              >
                {t("cancel")}
              </Text>
            </Pressable>
          </View>
        </Modal.Content>
      </Modal>
    </View>
  );
}
