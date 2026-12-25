import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, Text, View, type ViewStyle } from "react-native";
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
  previewRows,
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

const AgentDot = memo(function AgentDot({
  agentRef,
  theme,
}: {
  agentRef: AgentRef;
  theme: PluginTheme;
}) {
  const agent = useAgent(agentRef);
  const color = agent ? getAgentDotColor(agent, theme) : theme.colors.foregroundMuted;
  const isMuted =
    !agent ||
    (agent.status !== "running" &&
      agent.status !== "initializing" &&
      agent.status !== "error" &&
      !agent.requiresAttention);

  return (
    <View
      style={{
        width: 5,
        height: 5,
        borderRadius: 99,
        backgroundColor: color,
        opacity: isMuted ? 0.35 : 0.9,
      }}
    />
  );
});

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
  agentRef: AgentRef;
  isActive: boolean;
  nowMs: number;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onCloseTab?: (ref: AgentRef) => void;
  onSelect: (ref: AgentRef) => void;
}

const AgentSubRow = memo(function AgentSubRow({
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

  const metaText = statusText ? (rel ? `${statusText} · ${rel}` : statusText) : rel;
  const activeBg = withAlpha(theme.colors.foreground, 0.08, theme.colors.surface2);
  const hoverBg = withAlpha(theme.colors.foreground, 0.045, theme.colors.surface1);

  const webHoverProps = IS_WEB
    ? ({
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
      } as Record<string, unknown>)
    : {};

  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingRight: 6 }}>
    <Pressable
      onPress={() => onSelect(agentRef)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
        minWidth: 0,
        height: appearance.subRowHeight,
        paddingLeft: 24,
        paddingRight: 4,
        gap: 7,
        backgroundColor: isActive ? activeBg : hovered ? hoverBg : "transparent",
        borderRadius: 6,
        marginHorizontal: appearance.rowMarginHorizontal + 2,
      }}
      {...webHoverProps}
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
          fontSize: appearance.subFontSize,
          fontFamily: appearance.fontFamily,
          color: isActive ? theme.colors.foreground : theme.colors.foregroundMuted,
          opacity: isActive ? appearance.titleActiveOpacity : appearance.metaOpacity,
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
            color:
              statusText && agent.status !== "idle"
                ? dotColor
                : theme.colors.foregroundMuted,
            opacity: statusText ? 0.9 : appearance.metaOpacity,
            flexShrink: 0,
          }}
        >
          {metaText}
        </Text>
      ) : null}
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={onCloseTab ? t("closeChat") : t("archiveChat")}
      disabled={busy} hitSlop={4} style={{ padding: 4 }}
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

interface WorkspaceRowProps {
  workspaceRef: WorkspaceRef;
  hostLabel: string;
  showHostChip: boolean;
  hideProjectName?: boolean;
  isActive: boolean;
  activeAgentKey: string | null;
  isExpanded: boolean;
  openAgents: readonly AgentRef[];
  onCloseTab?: (ref: AgentRef) => void;
  agentLimit: number;
  prioritizeActive: boolean;
  fullAgents: boolean;
  matchedAgents?: readonly AgentRef[];
  onMore: (key: string) => void;
  isCompactLayout: boolean;
  nowMs: number;
  timeBasis: SidebarTimeBasis;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onToggleExpand: (key: string) => void;
  onOpenWorkspace: (ref: WorkspaceRef) => void;
  onOpenAgent: (ref: AgentRef) => void;
  onTogglePin: (ws: PluginWorkspaceSnapshot) => void;
  onEditWorkspace: (ws: PluginWorkspaceSnapshot) => void;
  onArchiveWorkspace: (ws: PluginWorkspaceSnapshot) => void;
  onOpenTouchActions: (ws: PluginWorkspaceSnapshot) => void;
}

const WorkspaceRow = memo(function WorkspaceRow({
  workspaceRef,
  hostLabel,
  showHostChip,
  hideProjectName = false,
  isActive,
  activeAgentKey,
  isExpanded,
  openAgents: agentRefs,
  onCloseTab,
  agentLimit,
  prioritizeActive,
  fullAgents,
  matchedAgents,
  onMore,
  isCompactLayout,
  nowMs,
  timeBasis,
  theme,
  appearance,
  onToggleExpand,
  onOpenWorkspace,
  onOpenAgent,
  onTogglePin,
  onEditWorkspace,
  onArchiveWorkspace,
  onOpenTouchActions,
}: WorkspaceRowProps) {
  const ws = useWorkspace(workspaceRef);
  const { t } = useTranslation(messages);
  const [hovered, setHovered] = useState(false);
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const visibleAgents = matchedAgents ?? previewRows(agentRefs, agentLimit, fullAgents, prioritizeActive ? activeAgentKey : null);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  if (!ws) return null;

  const displayTitle = getWorkspaceDisplayTitle(ws);
  const indicatorColor = getWorkspaceIndicatorColor(ws.indicator, theme);
  const isLive = isLiveIndicator(ws.indicator);
  const activityMs = getWorkspaceActivityMs(ws, timeBasis);
  const relTime = formatRelativeTime(activityMs, nowMs, t("justNow"));
  const showHoverActions = IS_WEB && !isCompactLayout && (hovered || confirmingArchive);

  // Soft Paseo-native neutral row surfaces (no harsh white or bright accent bars)
  const activeBg = withAlpha(theme.colors.foreground, 0.085, theme.colors.surface2);
  const hoverBg = withAlpha(theme.colors.foreground, 0.045, theme.colors.surface1);
  const chipBg = withAlpha(theme.colors.foreground, 0.06, theme.colors.surface2);
  const ringColor = withAlpha(indicatorColor, 0.2, "transparent");

  const handleArchivePress = () => {
    if (!confirmingArchive) {
      setConfirmingArchive(true);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => {
        setConfirmingArchive(false);
      }, 3500);
      return;
    }
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    setConfirmingArchive(false);
    onArchiveWorkspace(ws);
  };

  const webHoverProps = IS_WEB
    ? ({
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
      } as Record<string, unknown>)
    : {};

  const visibleLabels = ws.labels.slice(0, 2);
  const extraLabelCount = Math.max(0, ws.labels.length - visibleLabels.length);
  const hasLine2Meta = showHostChip || !hideProjectName || visibleLabels.length > 0;
  const singleLineMinHeight = Math.max(30, appearance.rowMinHeight - 14);
  const singleLinePaddingV = Math.max(4, appearance.rowPaddingVertical - 1.5);

  const agentPill =
    agentRefs.length > 0 ? (
      <Pressable
        onPress={(e) => {
          e.stopPropagation?.();
          onToggleExpand(workspaceRef.key);
        }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 3.5,
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: 99,
          backgroundColor: isExpanded
            ? withAlpha(theme.colors.foreground, 0.1, chipBg)
            : chipBg,
          flexShrink: 0,
        }}
      >
        {agentRefs.slice(0, 4).map((aRef) => (
          <AgentDot key={aRef.key} agentRef={aRef} theme={theme} />
        ))}
        {agentRefs.length > 1 ? (
          <Text
            style={{
              fontSize: appearance.metaFontSize - 0.5,
              fontFamily: appearance.fontFamily,
              color: theme.colors.foregroundMuted,
              opacity: appearance.metaOpacity,
            }}
          >
            {agentRefs.length}
          </Text>
        ) : null}
        <Icon
          name={isExpanded ? "ChevronDown" : "ChevronRight"}
          size={10}
          color={theme.colors.foregroundMuted}
        />
      </Pressable>
    ) : null;

  return (
    <View style={{ marginBottom: 1 }}>
      <Pressable
        onPress={() => onOpenWorkspace(workspaceRef)}
        style={{
          minHeight: hasLine2Meta ? appearance.rowMinHeight : singleLineMinHeight,
          paddingVertical: hasLine2Meta
            ? appearance.rowPaddingVertical
            : singleLinePaddingV,
          paddingHorizontal: appearance.rowPaddingHorizontal,
          marginHorizontal: appearance.rowMarginHorizontal,
          borderRadius: 7,
          backgroundColor: isActive ? activeBg : hovered ? hoverBg : "transparent",
          justifyContent: "center",
          gap: hasLine2Meta ? appearance.rowGap : 0,
        }}
        {...webHoverProps}
      >
        {/* Line 1: Status dot + Title + Time / Quick actions */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <View
            style={{
              width: 11,
              height: 11,
              borderRadius: 99,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isLive ? ringColor : "transparent",
              flexShrink: 0,
            }}
          >
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 99,
                backgroundColor: indicatorColor,
                opacity: isLive ? 0.92 : 0.3,
              }}
            />
          </View>

          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontSize: appearance.titleFontSize,
              lineHeight: appearance.titleLineHeight,
              fontFamily: appearance.fontFamily,
              fontWeight: isActive ? "500" : "400",
              color: theme.colors.foreground,
              opacity:
                isActive || hovered
                  ? appearance.titleActiveOpacity
                  : appearance.titleOpacity,
            }}
          >
            {displayTitle}
          </Text>

          {showHoverActions ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 0 }}>
              <Pressable
                accessibilityLabel={ws.pinnedAt ? t("unpin") : t("pin")}
                onPress={(e) => {
                  e.stopPropagation?.();
                  onTogglePin(ws);
                }}
                style={{
                  paddingHorizontal: 4,
                  paddingVertical: 2,
                  borderRadius: 4,
                }}
              >
                <Icon
                  name={ws.pinnedAt ? "PinOff" : "Pin"}
                  size={12.5}
                  color={ws.pinnedAt ? theme.colors.statusWarning : theme.colors.foregroundMuted}
                />
              </Pressable>

              <Pressable
                accessibilityLabel={t("edit")}
                onPress={(e) => {
                  e.stopPropagation?.();
                  onEditWorkspace(ws);
                }}
                style={{
                  paddingHorizontal: 4,
                  paddingVertical: 2,
                  borderRadius: 4,
                }}
              >
                <Icon name="Pencil" size={12.5} color={theme.colors.foregroundMuted} />
              </Pressable>

              <Pressable
                accessibilityLabel={confirmingArchive ? t("confirmArchive") : t("archive")}
                onPress={(e) => {
                  e.stopPropagation?.();
                  handleArchivePress();
                }}
                style={{
                  paddingHorizontal: confirmingArchive ? 5 : 4,
                  paddingVertical: 2,
                  borderRadius: 4,
                  backgroundColor: confirmingArchive
                    ? withAlpha(theme.colors.statusDanger, 0.16, theme.colors.surface2)
                    : "transparent",
                }}
              >
                {confirmingArchive ? (
                  <Text
                    style={{
                      fontSize: appearance.metaFontSize - 0.5,
                      fontWeight: "500",
                      fontFamily: appearance.fontFamily,
                      color: theme.colors.statusDanger,
                    }}
                  >
                    {t("confirmArchive")}
                  </Text>
                ) : (
                  <Icon name="Archive" size={12.5} color={theme.colors.foregroundMuted} />
                )}
              </Pressable>
              {!hasLine2Meta ? agentPill : null}
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0 }}>
              {!hasLine2Meta ? agentPill : null}
              {relTime ? (
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: appearance.metaFontSize,
                    fontFamily: appearance.fontFamily,
                    color: theme.colors.foregroundMuted,
                    opacity: appearance.metaOpacity,
                  }}
                >
                  {relTime}
                </Text>
              ) : null}
              {isCompactLayout || !IS_WEB ? (
                <Pressable
                  accessibilityLabel={t("moreActions")}
                  onPress={(e) => {
                    e.stopPropagation?.();
                    onOpenTouchActions(ws);
                  }}
                  style={{ padding: 2, borderRadius: 4 }}
                >
                  <Icon name="MoreHorizontal" size={13} color={theme.colors.foregroundMuted} />
                </Pressable>
              ) : null}
            </View>
          )}
        </View>

        {/* Line 2: Host · Project · Custom Labels + Right-side Agent dot matrix */}
        {hasLine2Meta ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingLeft: 18,
              gap: 8,
            }}
          >
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                overflow: "hidden",
              }}
            >
              {showHostChip ? (
                <View
                  style={{
                    paddingHorizontal: 5,
                    paddingVertical: 1,
                    borderRadius: 4,
                    backgroundColor: chipBg,
                    flexShrink: 0,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: appearance.metaFontSize - 0.5,
                      fontFamily: appearance.fontFamily,
                      color: theme.colors.foregroundMuted,
                      opacity: appearance.metaOpacity,
                    }}
                  >
                    {hostLabel}
                  </Text>
                </View>
              ) : null}

              {!hideProjectName ? (
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: appearance.metaFontSize,
                    fontFamily: appearance.fontFamily,
                    color: theme.colors.foregroundMuted,
                    opacity: appearance.metaOpacity,
                    flexShrink: 1,
                  }}
                >
                  {ws.projectDisplayName}
                </Text>
              ) : null}

              {visibleLabels.map((lbl) => {
                const tinted = appearance.labelStyle === "tinted";
                const lc = getLabelColor(lbl);
                return (
                  <View
                    key={lbl}
                    style={{
                      paddingHorizontal: 5,
                      paddingVertical: 1,
                      borderRadius: 4,
                      backgroundColor: tinted
                        ? withAlpha(lc, 0.12, chipBg)
                        : chipBg,
                      flexShrink: 0,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: appearance.metaFontSize - 0.5,
                        fontFamily: appearance.fontFamily,
                        color: tinted ? lc : theme.colors.foregroundMuted,
                        opacity: tinted ? 0.88 : appearance.metaOpacity,
                      }}
                    >
                      {lbl}
                    </Text>
                  </View>
                );
              })}

              {extraLabelCount > 0 ? (
                <Text
                  style={{
                    fontSize: appearance.metaFontSize - 0.5,
                    fontFamily: appearance.fontFamily,
                    color: theme.colors.foregroundMuted,
                    opacity: appearance.metaOpacity,
                    flexShrink: 0,
                  }}
                >
                  +{extraLabelCount}
                </Text>
              ) : null}
            </View>

            {agentPill}
          </View>
        ) : null}
      </Pressable>

      {/* Local expanded Agent sub-rows */}
      {isExpanded && agentRefs.length > 0 ? (
        <View style={{ paddingVertical: 2 }}>
          {visibleAgents.map((aRef) => (
            <AgentSubRow
              key={aRef.key}
              agentRef={aRef}
              isActive={activeAgentKey === aRef.key}
              nowMs={nowMs}
              theme={theme}
              appearance={appearance}
              onCloseTab={onCloseTab}
              onSelect={onOpenAgent}
            />
          ))}
          {!matchedAgents && agentRefs.length > agentLimit ? (
            <Pressable onPress={() => onMore(workspaceRef.key)} style={{ paddingVertical: 6, paddingLeft: 36 }}>
              <Text style={{ fontSize: appearance.metaFontSize, color: theme.colors.foregroundMuted }}>
                {fullAgents ? t("showLess") : t("moreAgents", { count: agentRefs.length - agentLimit })}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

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
      agentPriority(a) - agentPriority(b) || b.lastActivityAt.localeCompare(a.lastActivityAt),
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
  const openByWorkspace = useMemo(() => {
    const result = new Map<string, readonly AgentRef[]>();
    for (const group of groups) {
      const layout = layouts.get(group.key);
      if (!layout) continue;
      const tabs = agentTabs(layout);
      if (tabs) result.set(group.key, group.items.filter((ref) => tabs.has(ref.id)));
    }
    return result;
  }, [groups, layouts, revision]);
  // A known layout with zero chat tabs stays empty. Only unknown layouts use recent chats.
  const recentGroups = useAgents(useMemo(() => ({
    where: (a: PluginAgentSnapshot) => !a.background && !openByWorkspace.has(a.workspace.key),
    groupBy: (a: PluginAgentSnapshot) => a.workspace.key,
    orderBy: ["lastActivityAt", "desc"] as const,
  }), [openByWorkspace]));
  const visibleByWorkspace = useMemo(() => {
    const result = new Map(openByWorkspace);
    for (const group of recentGroups) result.set(group.key, group.items);
    return result;
  }, [openByWorkspace, recentGroups]);
  const searchGroups = useAgents(useMemo(() => ({
    where: (a: PluginAgentSnapshot) => Boolean(normalizedQuery) && !a.background &&
      getAgentDisplayTitle(a).toLowerCase().includes(normalizedQuery),
    groupBy: (a: PluginAgentSnapshot) => a.workspace.key,
    orderBy: ["lastActivityAt", "desc"] as const,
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

  const rowOptions = (key: string) => ({
    isExpanded: matches.has(key) || tree.workspaces.includes(key),
    openAgents: visibleByWorkspace.get(key) ?? [],
    onCloseTab: !layouts.has(key) ? undefined : (ref: AgentRef) => {
      const layout = layouts.get(key);
      if (!layout) return;
      try {
        const tabId = agentTabs(layout)?.get(ref.id);
        if (tabId) layout.close(tabId);
        else toast.error(t("noChatLayout"));
      } catch (err) { toast.error(getErrorMessage(err)); }
    },
    matchedAgents: matches.get(key),
    agentLimit: Number(appearanceSettingsValues.agentLimit),
    prioritizeActive: appearanceSettingsValues.followActive,
    fullAgents: tree.full.includes(key),
    onMore: tree.toggleFull,
    onToggleExpand: tree.toggleWorkspace,
  });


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
    <View style={{ flex: 1, minHeight: 0, backgroundColor: "transparent" }}>
      {/* Top soft filter bar */}
      <View
        style={{
          paddingHorizontal: 10,
          paddingTop: 8,
          paddingBottom: 8,
          borderBottomWidth: 1,
          borderBottomColor: softBorder,
          gap: 7,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              height: 30,
              borderRadius: 7,
              borderWidth: 1,
              borderColor: softBorder,
              backgroundColor: softSurface,
              paddingHorizontal: 8,
              gap: 6,
            }}
          >
            <Icon name="Search" size={12.5} color={theme.colors.foregroundMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("searchPlaceholder")}
              placeholderTextColor={theme.colors.foregroundMuted}
              style={{
                flex: 1,
                fontSize: appearance.metaFontSize + 0.5,
                fontFamily: appearance.fontFamily,
                color: theme.colors.foreground,
                opacity: appearance.titleActiveOpacity,
                paddingVertical: 0,
              }}
            />
            {query ? (
              <Pressable onPress={() => setQuery("")} style={{ padding: 2 }}>
                <Icon name="X" size={11.5} color={theme.colors.foregroundMuted} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityLabel={t("newWorkspace")}
            onPress={() => {
              setProjectSearchQuery("");
              setNewWsModalOpen(true);
            }}
            style={{
              height: 30,
              width: 30,
              borderRadius: 7,
              borderWidth: 1,
              borderColor: softBorder,
              backgroundColor: softSurface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="Plus" size={14} color={theme.colors.foregroundMuted} />
          </Pressable>

          {!normalizedQuery && (
            <Pressable accessibilityLabel={t("collapseAll")} hitSlop={5}
              onPress={() => tree.collapse(groupMode === "time")}
              style={{ padding: 6 }}>
              <Icon name="ChevronsDownUp" size={15} color={theme.colors.foregroundMuted} />
            </Pressable>
          )}
          <Pressable
            accessibilityLabel={t("appearanceButton")}
            onPress={() => setAppearanceModalOpen(true)}
            style={{
              height: 30,
              width: 30,
              borderRadius: 7,
              borderWidth: 1,
              borderColor: softBorder,
              backgroundColor: softSurface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="SlidersHorizontal" size={13} color={theme.colors.foregroundMuted} />
          </Pressable>

          <Pressable
            accessibilityLabel={t("sidebarSwitchToDefault")}
            onPress={onSelectDefault}
            style={{
              height: 30,
              width: 30,
              borderRadius: 7,
              borderWidth: 1,
              borderColor: softBorder,
              backgroundColor: softSurface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="PanelLeft" size={13} color={theme.colors.foregroundMuted} />
          </Pressable>
        </View>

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
                    ? refs.map((ref) => (
                        <WorkspaceRow
                          key={ref.key}
                          workspaceRef={ref}
                          hostLabel={hostLabelById.get(ref.hostId) ?? ref.hostId}
                          showHostChip={showHostChip}
                          isActive={active.workspace?.key === ref.key}
                          activeAgentKey={active.agent?.key ?? null}
                          {...rowOptions(ref.key)}
                          isCompactLayout={layout.compact}
                          nowMs={nowMs}
                          timeBasis={timeBasis}
                          theme={theme}
                          appearance={appearance}
                          onOpenWorkspace={navigation.openWorkspace}
                          onOpenAgent={navigation.openAgent}
                          onTogglePin={(ws) => {
                            void handleTogglePin(ws);
                          }}
                          onEditWorkspace={setEditingWs}
                          onArchiveWorkspace={(ws) => {
                            void handleArchive(ws);
                          }}
                          onOpenTouchActions={setTouchMenuWs}
                        />
                      ))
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
                  const rows = isCollapsed ? [] : previewRows(group.items, projectLimit, full || !!normalizedQuery,
                    appearanceSettingsValues.followActive ? active.workspace?.key : null);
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
                        ? rows.map((ref) => (
                            <WorkspaceRow
                              key={ref.key}
                              workspaceRef={ref}
                              hostLabel={hostLabelById.get(ref.hostId) ?? ref.hostId}
                              showHostChip={false}
                              hideProjectName
                              isActive={active.workspace?.key === ref.key}
                              activeAgentKey={active.agent?.key ?? null}
                              {...rowOptions(ref.key)}
                              isCompactLayout={layout.compact}
                              nowMs={nowMs}
                              timeBasis={timeBasis}
                              theme={theme}
                              appearance={appearance}
                              onOpenWorkspace={navigation.openWorkspace}
                              onOpenAgent={navigation.openAgent}
                              onTogglePin={(ws) => {
                                void handleTogglePin(ws);
                              }}
                              onEditWorkspace={setEditingWs}
                              onArchiveWorkspace={(ws) => {
                                void handleArchive(ws);
                              }}
                              onOpenTouchActions={setTouchMenuWs}
                            />
                          ))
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
                  void handleArchive(target);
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
