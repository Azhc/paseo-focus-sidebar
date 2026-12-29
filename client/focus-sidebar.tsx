import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
} from "react";
import {
  Modal as Overlay,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import {
  getPaseoClient,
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
  ProviderIcon,
  ScrollView,
  TextInput,
  useToast,
} from "@getpaseo/plugin/client/ui";
import {
  useSidebarTree,
  type ActiveFollowSnapshot,
  type SidebarTreeBridge,
} from "./sidebar-tree";
import type { AppearanceSettings, SidebarGroupMode, SidebarTimeBasis } from "../shared/settings";
import { resolveAppearance, type ResolvedAppearance } from "./appearance";
import { messages } from "./i18n";
import {
  AGENT_PINNED_META_KEY,
  agentPriority,
  keepChatOrder,
  BUCKET_ORDER,
  classifyWorkspaceBucket,
  compareWorkspaces,
  formatRelativeTime,
  getAgentDisplayTitle,
  getAgentDotColor,
  getAgentPinnedAt,
  getLabelColor,
  getWorkspaceActivityMs,
  getWorkspaceDisplayTitle,
  getWorkspaceIndicatorColor,
  isLiveIndicator,
  isOlderThanDays,
  matchesWorkspaceQuery,
  parseIsoMs,
  type WorkspaceBucketKey,
} from "./model";
import {
  AppearanceSettingsControls,
  useAppearanceSettingsState,
} from "./settings-screen";

const IS_WEB = Platform.OS === "web";
const WEB_INPUT_RESET = IS_WEB
  ? ({ outlineColor: "transparent", outlineWidth: 0, outlineStyle: "solid" } as const)
  : {};

// Frozen single-property inline hints preserved for DOM layout & E2E button matching.
const WS_TITLE_BTN_INLINE = { minWidth: 0 } as const;
const AGENT_BTN_INLINE = { paddingLeft: 10, paddingRight: 5 } as const;

const EMPTY_AGENTS: readonly AgentRef[] = Object.freeze([]);
const EMPTY_MATCHES: ReadonlyMap<string, readonly AgentRef[]> = new Map();
const EMPTY_COUNTS: ReadonlyMap<string, number> = new Map();

const S = StyleSheet.create({
  flex1: { flex: 1 },
  flex1Min0: { flex: 1, minHeight: 0 },
  compactPickerOverlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 10 },
  rootPureBlack: { backgroundColor: "#0f1012" },
  rootTransparent: { backgroundColor: "transparent" },
  minH36: { minHeight: 36 },
  minH24: { minHeight: 24 },
  rowCenter: { flexDirection: "row", alignItems: "center" },
  rowCenterGap2: { flexDirection: "row", alignItems: "center", gap: 2 },
  rowCenterGap3: { flexDirection: "row", alignItems: "center", gap: 3 },
  rowCenterGap4: { flexDirection: "row", alignItems: "center", gap: 4 },
  rowCenterGap5: { flexDirection: "row", alignItems: "center", gap: 5 },
  rowCenterGap6: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowCenterGap8: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowCenterBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  wsCardBase: { paddingRight: 8, borderRadius: 8, gap: 2 },
  wsTitleBtn: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  wsDotWrap: { width: 12, height: 12, marginLeft: -2, alignItems: "center", justifyContent: "center", borderRadius: 6 },
  wsDot: { width: 6, height: 6, borderRadius: 3 },
  wsActionBtn: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  wsQuickBtn: { paddingHorizontal: 4, paddingVertical: 3, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  wsQuickConfirmBtn: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  wsDesktopOverlayActions: { position: "absolute", right: 6, bottom: 3, flexDirection: "row", alignItems: "center", gap: 2, paddingLeft: 8, paddingVertical: 1, borderRadius: 6 },
  wsCountPill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 5.5, paddingVertical: 2, borderRadius: 99 },
  wsSubRow: { flexDirection: "row", alignItems: "center", gap: 5, paddingLeft: 18, paddingRight: 3 },
  wsTagWrap: { paddingHorizontal: 5, paddingVertical: 0.5, borderRadius: 4, flexShrink: 1, minWidth: 0 },
  agentRowBase: { position: "relative", flexDirection: "row", alignItems: "center", marginHorizontal: 8, borderRadius: 7 },
  agentBtnBase: { flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0, gap: 8 },
  agentDotWrap: { width: 11, height: 11, marginLeft: -2, borderRadius: 99, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  agentDot: { width: 5.5, height: 5.5, borderRadius: 99 },
  agentCloseCompact: { width: 28, height: 36, alignItems: "center", justifyContent: "center" },
  agentCloseDesktop: { width: 24, height: 26, alignItems: "center", justifyContent: "center" },
  agentActionCompact: { width: 28, height: 36, alignItems: "center", justifyContent: "center" },
  agentActionDesktop: { width: 24, height: 26, alignItems: "center", justifyContent: "center" },
  agentDesktopOverlay: { position: "absolute", right: 3, top: 2, bottom: 2, flexDirection: "row", alignItems: "center", gap: 1, paddingLeft: 8, borderRadius: 6 },
  agentDesktopHiddenX: { position: "absolute", right: 3, top: 2, bottom: 2, justifyContent: "center", opacity: 0 },
  inlineDrawerOuter: { position: "relative", borderLeftWidth: 1, borderRightWidth: 1, paddingRight: 6, paddingVertical: 1.5 },
  inlineDrawerFirst: { paddingTop: 5 },
  inlineDrawerLastChat: { paddingBottom: 5 },
  inlineDrawerBottom: { borderBottomWidth: 1, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, paddingBottom: 6 },
  inlineTreeRail: { position: "absolute", top: 0, width: 1 },
  inlineMoreOuter: { borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderTopWidth: 1, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, overflow: "hidden" },
  inlineMoreBtn: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingRight: 11, paddingVertical: 6.5 },
  recentCardBase: { position: "relative", marginHorizontal: 6, paddingLeft: 10, paddingRight: 6, paddingVertical: 4, borderRadius: 8, gap: 1 },
  recentTopRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  recentSubRow: { flexDirection: "row", alignItems: "center", gap: 5, paddingLeft: 18, paddingRight: 4 },
  recentDesktopOverlay: { position: "absolute", right: 4, top: 3, flexDirection: "row", alignItems: "center", gap: 1, paddingLeft: 8, borderRadius: 6 },
  recentSectionDivider: { height: 1, marginHorizontal: 10, marginTop: 2, marginBottom: 8 },
  headerBox: { paddingHorizontal: 10, paddingVertical: 8, gap: 7, borderBottomWidth: 1 },
  iconBtn26: { width: 26, height: 26, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 7, paddingLeft: 9, paddingRight: 5, borderRadius: 7, borderWidth: 1 },
  filterBtn: { width: 22, height: 22, borderRadius: 5, alignItems: "center", justifyContent: "center" },
  pillWrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 },
  hostDot: { width: 5, height: 5, borderRadius: 99, opacity: 0.85 },
  bucketRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 5 },
  bulkChip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, borderWidth: 1 },
  moreRow: { paddingLeft: 24, paddingVertical: 6, marginBottom: 8 },
  emptyBox: { padding: 24, alignItems: "center" },
  listContent: { paddingTop: 6, paddingBottom: 18 },
  pickerBody: { flex: 1, minHeight: 0, paddingTop: 12 },
  pickerHeader: { flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 14, marginBottom: 10 },
  pickerSearchWrap: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 7, borderWidth: 1, marginHorizontal: 12, paddingHorizontal: 10 },
  pickerTabs: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, gap: 4, borderBottomWidth: 1 },
  pickerSectionHeader: { height: 28, paddingHorizontal: 16, justifyContent: "center" },
  pickerListContent: { paddingTop: 4, paddingBottom: 10 },
  pickerCloseDesktop: { position: "absolute", top: 12, right: 14, padding: 5, borderRadius: 6 },
  pickerPanelBase: { position: "absolute", borderRadius: 12, borderWidth: 1, shadowColor: "#000000", shadowRadius: 26, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  segTrack: { flexDirection: "row", alignItems: "center", borderRadius: 7, padding: 2, gap: 2 },
  segOpt: { flex: 1, height: 25, borderRadius: 5.5, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderWidth: 1 },
  segLightShadow: { shadowColor: "#000000", shadowOffset: { width: 0, height: 1 }, shadowRadius: 2, shadowOpacity: 0.06, elevation: 1 },
  projHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, paddingVertical: 5, marginHorizontal: 4, borderRadius: 6, gap: 6 },
  projHeaderLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, overflow: "hidden" },
  projPlusBtn: { width: 22, height: 22, borderRadius: 5, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  statusDot: { width: 5.5, height: 5.5, borderRadius: 99 },
  shrink0: { flexShrink: 0 },
  shrink1: { flexShrink: 1 },
});

function withAlpha(hexOrColor: string, alpha: number, fallback: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hexOrColor.trim());
  if (!m) return fallback;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isLightHex(hexOrColor: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hexOrColor.trim());
  if (!m) return false;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150;
}

function blendHex(baseHex: string, overlayHex: string, alpha: number, fallback: string): string {
  const a = /^#([0-9a-f]{6})$/i.exec(baseHex.trim());
  const b = /^#([0-9a-f]{6})$/i.exec(overlayHex.trim());
  if (!a || !b) return fallback;
  const r = Math.round(
    parseInt(a[1].slice(0, 2), 16) * (1 - alpha) + parseInt(b[1].slice(0, 2), 16) * alpha,
  );
  const g = Math.round(
    parseInt(a[1].slice(2, 4), 16) * (1 - alpha) + parseInt(b[1].slice(2, 4), 16) * alpha,
  );
  const bl = Math.round(
    parseInt(a[1].slice(4, 6), 16) * (1 - alpha) + parseInt(b[1].slice(4, 6), 16) * alpha,
  );
  return `rgb(${r}, ${g}, ${bl})`;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err);
}

type WebDomNode = {
  contains: (other: unknown) => boolean;
  addEventListener: (type: string, listener: (e: { target?: unknown }) => void) => void;
  removeEventListener: (type: string, listener: (e: { target?: unknown }) => void) => void;
};

type WebDomGlobals = {
  addEventListener?: (type: string, listener: (e: { target?: unknown }) => void) => void;
  removeEventListener?: (type: string, listener: (e: { target?: unknown }) => void) => void;
  requestAnimationFrame?: (cb: () => void) => number;
  cancelAnimationFrame?: (id: number) => void;
  document?: { activeElement?: unknown; body?: unknown };
};

function isWebDomNode(value: unknown): value is WebDomNode {
  return typeof value === "object" && value !== null && "contains" in value && "addEventListener" in value;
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

// ---------------------------------------------------------------------------
// Per-key SelectionStore so active/selected changes re-render ONLY 1-2 rows.
// ---------------------------------------------------------------------------
type SelectionChannel = "activeWorkspace" | "selectedWorkspace" | "activeAgent";

class SelectionStore {
  private values: Record<SelectionChannel, string | null>;
  private listeners: Record<SelectionChannel, Map<string, Set<() => void>>> = {
    activeWorkspace: new Map(),
    selectedWorkspace: new Map(),
    activeAgent: new Map(),
  };

  constructor(initial: Record<SelectionChannel, string | null>) {
    this.values = { ...initial };
  }

  get(channel: SelectionChannel, key: string): boolean {
    return this.values[channel] === key;
  }

  set(channel: SelectionChannel, next: string | null): void {
    const prev = this.values[channel];
    if (prev === next) return;
    this.values[channel] = next;
    const map = this.listeners[channel];
    if (prev) {
      const set = map.get(prev);
      if (set) {
        for (const fn of set) fn();
      }
    }
    if (next) {
      const set = map.get(next);
      if (set) {
        for (const fn of set) fn();
      }
    }
  }

  subscribe(channel: SelectionChannel, key: string, listener: () => void): () => void {
    const map = this.listeners[channel];
    let set = map.get(key);
    if (!set) {
      set = new Set();
      map.set(key, set);
    }
    set.add(listener);
    return () => {
      set.delete(listener);
      if (set.size === 0) map.delete(key);
    };
  }
}

function useSelectionFlag(store: SelectionStore, channel: SelectionChannel, key: string): boolean {
  return useSyncExternalStore(
    useCallback((listener) => store.subscribe(channel, key, listener), [store, channel, key]),
    () => store.get(channel, key),
    () => store.get(channel, key),
  );
}

// ---------------------------------------------------------------------------
// Live PickerDataStore so opening/closing ChatPicker never re-renders SidebarDataShell.
// ---------------------------------------------------------------------------
interface PickerLiveSnapshot {
  visibleByWorkspace: ReadonlyMap<string, readonly AgentRef[]>;
  layouts: ReadonlyMap<string, PluginWorkspaceLayout>;
  hostLabelById: ReadonlyMap<string, string>;
  appearance: ResolvedAppearance;
  themeTokens: SidebarThemeTokens;
  nowMs: number;
}

class PickerDataStore {
  private snapshot: PickerLiveSnapshot | null = null;
  private listeners = new Set<() => void>();

  get(): PickerLiveSnapshot | null {
    return this.snapshot;
  }

  publish(next: PickerLiveSnapshot): void {
    const prev = this.snapshot;
    if (
      prev &&
      prev.visibleByWorkspace === next.visibleByWorkspace &&
      prev.layouts === next.layouts &&
      prev.hostLabelById === next.hostLabelById &&
      prev.appearance === next.appearance &&
      prev.themeTokens === next.themeTokens &&
      prev.nowMs === next.nowMs
    ) {
      return;
    }
    this.snapshot = next;
    for (const fn of this.listeners) fn();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

// ---------------------------------------------------------------------------
// Stable theme, appearance, and precomputed row styles
// ---------------------------------------------------------------------------
function useStableTheme(theme: PluginTheme): PluginTheme {
  const ref = useRef(theme);
  const prev = ref.current;
  if (prev !== theme) {
    const a = prev.colors;
    const b = theme.colors;
    const same =
      prev.fontSize?.base === theme.fontSize?.base &&
      a.surface0 === b.surface0 &&
      a.surface1 === b.surface1 &&
      a.surface2 === b.surface2 &&
      a.foreground === b.foreground &&
      a.foregroundMuted === b.foregroundMuted &&
      a.accent === b.accent &&
      a.accentForeground === b.accentForeground &&
      a.border === b.border &&
      a.statusDanger === b.statusDanger &&
      a.statusSuccess === b.statusSuccess &&
      a.statusWarning === b.statusWarning;
    if (!same) {
      ref.current = theme;
    }
  }
  return ref.current;
}

function useStableAppearance(settings: AppearanceSettings, theme: PluginTheme): ResolvedAppearance {
  const { fontSize, density, textTone, fontPreset, customFont, labelStyle } = settings;
  const fg = theme.colors.foreground;
  const hostBase = theme.fontSize?.base;
  return useMemo(
    () =>
      resolveAppearance(
        {
          ...settings,
          fontSize,
          density,
          textTone,
          fontPreset,
          customFont,
          labelStyle,
        },
        theme,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fontSize, density, textTone, fontPreset, customFont, labelStyle, fg, hostBase],
  );
}

interface SidebarThemeTokens {
  isLight: boolean;
  isPureBlack: boolean;
  softSurface: string;
  softBorder: string;
  dividerColor: string;
  searchBorderIdle: string;
  searchBorderFocus: string;
  filterActiveBg: string;
  newWsBg: string;
  wsActiveBg: string;
  wsHoverBg: string;
  wsActiveSolidBg: string;
  wsHoverSolidBg: string;
  wsExpandedHeaderBg: string;
  wsExpandedHeaderHoverBg: string;
  wsExpandedHoverSolidBg: string;
  wsDrawerBg: string;
  wsGroupBorder: string;
  treeGuideColor: string;
  wsCountPillBg: string;
  wsTagBg: string;
  agentActiveBg: string;
  agentHoverBg: string;
  agentActiveSolidBg: string;
  agentHoverSolidBg: string;
  inlineAgentActiveSolidBg: string;
  inlineAgentHoverSolidBg: string;
  pickerActiveSolidBg: string;
  pickerHoverSolidBg: string;
  panelBg: string;
  panelBorder: string;
  pickerSearchBg: string;
  pickerSearchFocusBorder: string;
  pickerTabActiveBg: string;
  pillSelectedBorder: string;
  pillSelectedBg: string;
  // Precomputed text & container styles reused by all rows
  wsCardMargins: ViewStyle;
  wsCardMarginsSpacer: ViewStyle;
  wsTitleNormal: TextStyle;
  wsTitleHighlighted: TextStyle;
  wsDetailText: TextStyle;
  wsHostText: TextStyle;
  wsProjectText: TextStyle;
  wsTimeText: TextStyle;
  wsSepText: TextStyle;
  wsTagTextNormal: TextStyle;
  wsTagTextHighlighted: TextStyle;
  wsCountTextNormal: TextStyle;
  wsCountTextPill: TextStyle;
  wsWarnText: TextStyle;
  wsConfirmDangerBg: string;
  wsConfirmDangerText: TextStyle;
  agentTitleNormal: TextStyle;
  agentTitleActive: TextStyle;
  inlineAgentTitleNormal: TextStyle;
  inlineAgentTitleActive: TextStyle;
  agentMetaTime: TextStyle;
  agentMetaStatusBase: TextStyle;
}

function buildSidebarThemeTokens(theme: PluginTheme, appearance: ResolvedAppearance): SidebarThemeTokens {
  const c = theme.colors;
  const isLight = isLightHex(c.surface0);
  const isPureBlack = c.surface0.toLowerCase() === "#000000";
  const metaBase: TextStyle = {
    fontSize: appearance.metaFontSize,
    fontFamily: appearance.fontFamily,
    fontWeight: "400",
  };
  const detailText: TextStyle = {
    ...metaBase,
    color: c.foreground,
    opacity: appearance.detailOpacity,
  };
  const wsCardBase: ViewStyle = {
    marginHorizontal: appearance.rowMarginHorizontal,
    paddingLeft: appearance.rowPaddingHorizontal,
    paddingVertical: Math.max(5, appearance.rowPaddingVertical - 1),
  };
  let panelBg = c.surface1;
  if (isPureBlack) {
    panelBg = "#141619";
  } else if (isLight) {
    panelBg = c.surface0;
  }
  const sidebarBaseHex = isPureBlack ? "#0f1012" : c.surface0;
  const wsActiveAlpha = isLight ? 0.065 : 0.06;
  const wsExpandedHeaderAlpha = isLight ? 0.036 : 0.04;
  const wsExpandedHoverAlpha = isLight ? 0.052 : 0.054;
  const wsDrawerAlpha = isLight ? 0.015 : 0.018;
  const agentActiveAlpha = isLight ? 0.065 : 0.07;
  const agentHoverAlpha = isLight ? 0.038 : 0.04;
  const inlineActiveCompositeAlpha = wsDrawerAlpha + (1 - wsDrawerAlpha) * agentActiveAlpha;
  const inlineHoverCompositeAlpha = wsDrawerAlpha + (1 - wsDrawerAlpha) * agentHoverAlpha;

  return {
    isLight,
    isPureBlack,
    softSurface: withAlpha(c.foreground, 0.045, c.surface1),
    softBorder: withAlpha(c.foreground, isLight ? 0.08 : 0.07, c.border),
    dividerColor: withAlpha(c.foreground, isLight ? 0.07 : 0.06, "transparent"),
    searchBorderIdle: withAlpha(c.foreground, isLight ? 0.06 : 0.05, "transparent"),
    searchBorderFocus: withAlpha(c.foreground, 0.22, c.border),
    filterActiveBg: withAlpha(c.foreground, isLight ? 0.09 : 0.12, c.surface2),
    newWsBg: withAlpha(c.foreground, isLight ? 0.065 : 0.075, c.surface2),
    wsActiveBg: withAlpha(c.foreground, wsActiveAlpha, c.surface2),
    wsHoverBg: withAlpha(c.foreground, 0.038, c.surface1),
    wsActiveSolidBg: blendHex(sidebarBaseHex, c.foreground, wsActiveAlpha, c.surface2),
    wsHoverSolidBg: blendHex(sidebarBaseHex, c.foreground, 0.038, c.surface1),
    wsExpandedHeaderBg: withAlpha(c.foreground, wsExpandedHeaderAlpha, c.surface1),
    wsExpandedHeaderHoverBg: withAlpha(c.foreground, wsExpandedHoverAlpha, c.surface2),
    wsExpandedHoverSolidBg: blendHex(sidebarBaseHex, c.foreground, wsExpandedHoverAlpha, c.surface2),
    wsDrawerBg: withAlpha(c.foreground, wsDrawerAlpha, c.surface1),
    wsGroupBorder: withAlpha(c.foreground, isLight ? 0.1 : 0.085, c.border),
    treeGuideColor: withAlpha(c.foreground, isLight ? 0.11 : 0.1, c.border),
    wsCountPillBg: withAlpha(c.foreground, 0.055, c.surface2),
    wsTagBg: withAlpha(c.foreground, isLight ? 0.055 : 0.06, c.surface2),
    agentActiveBg: withAlpha(c.foreground, agentActiveAlpha, c.surface2),
    agentHoverBg: withAlpha(c.foreground, agentHoverAlpha, c.surface1),
    agentActiveSolidBg: blendHex(sidebarBaseHex, c.foreground, agentActiveAlpha, c.surface2),
    agentHoverSolidBg: blendHex(sidebarBaseHex, c.foreground, agentHoverAlpha, c.surface1),
    inlineAgentActiveSolidBg: blendHex(
      sidebarBaseHex,
      c.foreground,
      inlineActiveCompositeAlpha,
      c.surface2,
    ),
    inlineAgentHoverSolidBg: blendHex(
      sidebarBaseHex,
      c.foreground,
      inlineHoverCompositeAlpha,
      c.surface1,
    ),
    pickerActiveSolidBg: blendHex(panelBg, c.foreground, agentActiveAlpha, c.surface2),
    pickerHoverSolidBg: blendHex(panelBg, c.foreground, agentHoverAlpha, c.surface1),
    panelBg,
    panelBorder: withAlpha(c.foreground, isLight ? 0.12 : 0.11, c.border),
    pickerSearchBg: withAlpha(c.foreground, isLight ? 0.045 : 0.05, c.surface2),
    pickerSearchFocusBorder: withAlpha(c.foreground, 0.24, c.border),
    pickerTabActiveBg: withAlpha(c.foreground, isLight ? 0.08 : 0.11, c.surface2),
    pillSelectedBorder: withAlpha(c.foreground, 0.18, c.border),
    pillSelectedBg: withAlpha(c.foreground, isLight ? 0.08 : 0.1, c.surface2),
    wsCardMargins: { ...wsCardBase, marginBottom: 2 },
    wsCardMarginsSpacer: { ...wsCardBase, marginBottom: 10 },
    wsTitleNormal: {
      flexShrink: 1,
      fontSize: appearance.titleFontSize,
      lineHeight: appearance.titleLineHeight,
      fontFamily: appearance.fontFamily,
      color: c.foreground,
      fontWeight: "500",
      opacity: Math.min(1, appearance.titleOpacity + 0.08),
    },
    wsTitleHighlighted: {
      flexShrink: 1,
      fontSize: appearance.titleFontSize,
      lineHeight: appearance.titleLineHeight,
      fontFamily: appearance.fontFamily,
      color: c.foreground,
      fontWeight: "600",
      opacity: appearance.titleActiveOpacity,
    },
    wsDetailText: detailText,
    wsHostText: { ...detailText, flexShrink: 0, maxWidth: "42%" },
    wsProjectText: { ...detailText, flexShrink: 1 },
    wsTimeText: { ...detailText, marginLeft: "auto", fontVariant: ["tabular-nums"] },
    wsSepText: { ...metaBase, color: c.foreground, opacity: appearance.detailOpacity * 0.65 },
    wsTagTextNormal: { ...detailText, opacity: Math.min(1, appearance.detailOpacity + 0.05) },
    wsTagTextHighlighted: { ...detailText, opacity: Math.min(1, appearance.detailOpacity + 0.1) },
    wsCountTextNormal: {
      ...detailText,
      opacity: Math.min(1, appearance.detailOpacity + 0.05),
      fontVariant: ["tabular-nums"],
    },
    wsCountTextPill: {
      ...detailText,
      opacity: Math.min(1, appearance.detailOpacity + 0.14),
      fontVariant: ["tabular-nums"],
    },
    wsWarnText: { ...metaBase, fontWeight: "500", color: c.statusWarning },
    wsConfirmDangerBg: withAlpha(c.statusDanger, isLight ? 0.14 : 0.16, c.surface2),
    wsConfirmDangerText: {
      fontSize: appearance.metaFontSize - 0.5,
      fontWeight: "600",
      fontFamily: appearance.fontFamily,
      color: c.statusDanger,
    },
    agentTitleNormal: {
      flex: 1,
      fontSize: appearance.titleFontSize,
      fontFamily: appearance.fontFamily,
      color: c.foreground,
      opacity: Math.min(1, appearance.titleOpacity + 0.05),
      fontWeight: "400",
    },
    agentTitleActive: {
      flex: 1,
      fontSize: appearance.titleFontSize,
      fontFamily: appearance.fontFamily,
      color: c.foreground,
      opacity: appearance.titleActiveOpacity,
      fontWeight: "600",
    },
    inlineAgentTitleNormal: {
      flex: 1,
      fontSize: appearance.subFontSize,
      fontFamily: appearance.fontFamily,
      color: c.foreground,
      opacity: Math.min(1, appearance.titleOpacity + 0.03),
      fontWeight: "400",
    },
    inlineAgentTitleActive: {
      flex: 1,
      fontSize: appearance.subFontSize,
      fontFamily: appearance.fontFamily,
      color: c.foreground,
      opacity: appearance.titleActiveOpacity,
      fontWeight: "600",
    },
    agentMetaTime: {
      fontSize: appearance.metaFontSize - 0.5,
      fontFamily: appearance.fontFamily,
      fontWeight: "400",
      fontVariant: ["tabular-nums"],
      color: c.foreground,
      opacity: appearance.detailOpacity,
      flexShrink: 0,
    },
    agentMetaStatusBase: {
      fontSize: appearance.metaFontSize - 0.5,
      fontFamily: appearance.fontFamily,
      fontWeight: "500",
      fontVariant: ["tabular-nums"],
      opacity: 0.95,
      flexShrink: 0,
    },
  };
}

interface AgentRowStrings {
  justNow: string;
  noChatLayout: string;
  statusFailed: string;
  statusNeedsInput: string;
  statusRunning: string;
  statusAttention: string;
  closeChat: string;
  pinChat: string;
  unpinChat: string;
  archiveChat: string;
  archiveChatWarning: string;
  formatArchiveChatWarning: (host: string) => string;
  toastChatPinned: string;
  toastChatUnpinned: string;
  toastChatArchived: string;
  cancel: string;
}

type TranslateFn = ReturnType<typeof useTranslation<typeof messages.resources.en>>["t"];

function useStableAgentStrings(t: TranslateFn, host: string): AgentRowStrings {
  const tRef = useRef(t);
  tRef.current = t;
  const formatArchiveChatWarning = useCallback(
    (h: string) => tRef.current("archiveChatWarning", { host: h }),
    [],
  );
  const ref = useRef<AgentRowStrings | null>(null);
  const next: AgentRowStrings = {
    justNow: t("justNow"),
    noChatLayout: t("noChatLayout"),
    statusFailed: t("statusFailed"),
    statusNeedsInput: t("statusNeedsInput"),
    statusRunning: t("statusRunning"),
    statusAttention: t("statusAttention"),
    closeChat: t("closeChat"),
    pinChat: t("pinChat"),
    unpinChat: t("unpinChat"),
    archiveChat: t("archiveChat"),
    archiveChatWarning: t("archiveChatWarning", { host }),
    formatArchiveChatWarning,
    toastChatPinned: t("toastChatPinned"),
    toastChatUnpinned: t("toastChatUnpinned"),
    toastChatArchived: t("toastChatArchived"),
    cancel: t("cancel"),
  };
  const prev = ref.current;
  if (
    prev &&
    prev.justNow === next.justNow &&
    prev.noChatLayout === next.noChatLayout &&
    prev.statusFailed === next.statusFailed &&
    prev.statusNeedsInput === next.statusNeedsInput &&
    prev.statusRunning === next.statusRunning &&
    prev.statusAttention === next.statusAttention &&
    prev.closeChat === next.closeChat &&
    prev.pinChat === next.pinChat &&
    prev.unpinChat === next.unpinChat &&
    prev.archiveChat === next.archiveChat &&
    prev.archiveChatWarning === next.archiveChatWarning &&
    prev.toastChatPinned === next.toastChatPinned &&
    prev.toastChatUnpinned === next.toastChatUnpinned &&
    prev.toastChatArchived === next.toastChatArchived &&
    prev.cancel === next.cancel
  ) {
    return prev;
  }
  ref.current = next;
  return next;
}

interface WorkspaceRowStrings {
  justNow: string;
  secPinned: string;
  moreActions: string;
  statusNeedsInput: string;
  newChat: string;
  pin: string;
  unpin: string;
  edit: string;
  archive: string;
  confirmArchive: string;
  openChats: (count: number) => string;
  openChatsSample: string;
}

function useStableWorkspaceStrings(t: TranslateFn): WorkspaceRowStrings {
  const tRef = useRef(t);
  tRef.current = t;
  const openChats = useCallback((count: number) => tRef.current("openChats", { count }), []);
  const ref = useRef<WorkspaceRowStrings | null>(null);
  const justNow = t("justNow");
  const secPinned = t("secPinned");
  const moreActions = t("moreActions");
  const statusNeedsInput = t("statusNeedsInput");
  const newChat = t("newChat");
  const pin = t("pin");
  const unpin = t("unpin");
  const edit = t("edit");
  const archive = t("archive");
  const confirmArchive = t("confirmArchive");
  const openChatsSample = t("openChats", { count: 0 });
  const prev = ref.current;
  if (
    prev &&
    prev.justNow === justNow &&
    prev.secPinned === secPinned &&
    prev.moreActions === moreActions &&
    prev.statusNeedsInput === statusNeedsInput &&
    prev.newChat === newChat &&
    prev.pin === pin &&
    prev.unpin === unpin &&
    prev.edit === edit &&
    prev.archive === archive &&
    prev.confirmArchive === confirmArchive &&
    prev.openChatsSample === openChatsSample
  ) {
    return prev;
  }
  const next: WorkspaceRowStrings = {
    justNow,
    secPinned,
    moreActions,
    statusNeedsInput,
    newChat,
    pin,
    unpin,
    edit,
    archive,
    confirmArchive,
    openChats,
    openChatsSample,
  };
  ref.current = next;
  return next;
}

// ---------------------------------------------------------------------------
// AgentSubRow
// ---------------------------------------------------------------------------
interface AgentSubRowProps {
  rowHeight: number;
  compact: boolean;
  indented?: boolean;
  isDrawerFirst?: boolean;
  isLastChat?: boolean;
  isDrawerLast?: boolean;
  drawerMarginHorizontal?: number;
  drawerRailLeft?: number;
  spacerAfter?: boolean;
  warningHost?: string;
  agentRef: AgentRef;
  selectionStore: SelectionStore;
  nowMs: number;
  theme: PluginTheme;
  tokens: SidebarThemeTokens;
  strings: AgentRowStrings;
  onCloseTab?: (ref: AgentRef) => void;
  onTogglePin: (ref: AgentRef, currentlyPinned: boolean) => Promise<void>;
  onCheckRemoteArchive: (ref: AgentRef) => boolean;
  onArchiveAgent: (ref: AgentRef) => Promise<boolean>;
  onConfirmChange?: (delta: 1 | -1) => void;
  onSelect: (ref: AgentRef) => void;
}

const AgentSubRow = memo(function AgentSubRow({
  compact,
  rowHeight,
  indented,
  isDrawerFirst,
  isLastChat,
  isDrawerLast,
  drawerMarginHorizontal = 6,
  drawerRailLeft = 14,
  spacerAfter,
  warningHost,
  agentRef,
  selectionStore,
  nowMs,
  theme,
  tokens,
  strings,
  onCloseTab,
  onTogglePin,
  onCheckRemoteArchive,
  onArchiveAgent,
  onConfirmChange,
  onSelect,
}: AgentSubRowProps) {
  const agent = useAgent(agentRef);
  const isActive = useSelectionFlag(selectionStore, "activeAgent", agentRef.key);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!confirm || !onConfirmChange) return;
    onConfirmChange(1);
    return () => onConfirmChange(-1);
  }, [confirm, onConfirmChange]);

  if (!agent) return null;

  const isPinned = Boolean(getAgentPinnedAt(agent));

  async function requestArchive(confirmed: boolean, isExplicitLocalArchive: boolean) {
    if (busy) return;
    if (!confirmed) {
      if (isExplicitLocalArchive || onCheckRemoteArchive(agentRef)) {
        setConfirm(true);
      }
      return;
    }
    setBusy(true);
    try {
      const ok = await onArchiveAgent(agentRef);
      if (ok) setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  async function handlePinPress() {
    if (busy) return;
    setBusy(true);
    try {
      await onTogglePin(agentRef, isPinned);
    } finally {
      setBusy(false);
    }
  }

  const dotColor = getAgentDotColor(agent, theme);
  const title = getAgentDisplayTitle(agent);
  const lastMs = Date.parse(agent.lastActivityAt) || 0;
  const rel = formatRelativeTime(lastMs, nowMs, strings.justNow);

  let statusText = "";
  if (agent.status === "error" || agent.attentionReason === "error") {
    statusText = strings.statusFailed;
  } else if (agent.attentionReason === "permission") {
    statusText = strings.statusNeedsInput;
  } else if (agent.status === "running" || agent.status === "initializing") {
    statusText = strings.statusRunning;
  } else if (agent.requiresAttention && agent.attentionReason === "finished") {
    statusText = strings.statusAttention;
  }

  const desktopHoverMode = IS_WEB && !compact;
  const showActions = hovered || focused || !desktopHoverMode;
  const metaText = statusText || rel;

  const webHoverProps = IS_WEB
    ? ({
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
      } as Record<string, unknown>)
    : {};

  let agentRowBg = "transparent";
  if (isActive) {
    agentRowBg = tokens.agentActiveBg;
  } else if (hovered) {
    agentRowBg = tokens.agentHoverBg;
  }

  const desktopOverlayBg = indented
    ? isActive
      ? tokens.inlineAgentActiveSolidBg
      : tokens.inlineAgentHoverSolidBg
    : isActive
      ? tokens.pickerActiveSolidBg
      : tokens.pickerHoverSolidBg;

  const titleStyle = indented
    ? isActive
      ? tokens.inlineAgentTitleActive
      : tokens.inlineAgentTitleNormal
    : isActive
      ? tokens.agentTitleActive
      : tokens.agentTitleNormal;

  const rowEl = (
    <View
      {...webHoverProps}
      style={[
        S.agentRowBase,
        indented ? { marginHorizontal: 0 } : null,
        { height: rowHeight, backgroundColor: agentRowBg },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ selected: isActive }}
        onPress={() => onSelect(agentRef)}
        style={[S.agentBtnBase, { height: rowHeight }, AGENT_BTN_INLINE]}
      >
        <View
          style={[
            S.agentDotWrap,
            {
              backgroundColor: statusText
                ? withAlpha(dotColor, tokens.isLight ? 0.16 : 0.22, "transparent")
                : "transparent",
            },
          ]}
        >
          <View
            style={[
              S.agentDot,
              {
                backgroundColor: dotColor,
                opacity: statusText ? 0.96 : 0.34,
              },
            ]}
          />
        </View>
        <Text
          numberOfLines={1}
          style={titleStyle}
        >
          {title}
        </Text>
        {isPinned ? (
          <Icon name="Pin" size={11} color={theme.colors.foregroundMuted} />
        ) : null}
        {metaText ? (
          <Text
            numberOfLines={1}
            style={
              statusText
                ? [tokens.agentMetaStatusBase, { color: dotColor, paddingRight: desktopHoverMode ? 4 : 0 }]
                : [tokens.agentMetaTime, { paddingRight: desktopHoverMode ? 4 : 0 }]
            }
          >
            {metaText}
          </Text>
        ) : null}
      </Pressable>
      {desktopHoverMode ? (
        showActions ? (
          <View style={[S.agentDesktopOverlay, { backgroundColor: desktopOverlayBg }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isPinned ? strings.unpinChat : strings.pinChat}
              disabled={busy}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={S.agentActionDesktop}
              onPress={() => void handlePinPress()}
            >
              <Icon
                name={isPinned ? "PinOff" : "Pin"}
                size={12.5}
                color={isPinned ? theme.colors.statusWarning : theme.colors.foregroundMuted}
              />
            </Pressable>
            {onCloseTab ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={strings.archiveChat}
                disabled={busy}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                style={S.agentActionDesktop}
                onPress={() => void requestArchive(false, true)}
              >
                <Icon name="Archive" size={12.5} color={theme.colors.foregroundMuted} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={onCloseTab ? strings.closeChat : strings.archiveChat}
              disabled={busy}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={S.agentCloseDesktop}
              onPress={() => (onCloseTab ? onCloseTab(agentRef) : void requestArchive(false, false))}
            >
              <Icon name="X" size={13} color={theme.colors.foregroundMuted} />
            </Pressable>
          </View>
        ) : (
          <View style={S.agentDesktopHiddenX}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={onCloseTab ? strings.closeChat : strings.archiveChat}
              disabled={busy}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={S.agentCloseDesktop}
              onPress={() => (onCloseTab ? onCloseTab(agentRef) : void requestArchive(false, false))}
            >
              <Icon name="X" size={13} color={theme.colors.foregroundMuted} />
            </Pressable>
          </View>
        )
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isPinned ? strings.unpinChat : strings.pinChat}
            disabled={busy}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={S.agentActionCompact}
            onPress={() => void handlePinPress()}
          >
            <Icon
              name={isPinned ? "PinOff" : "Pin"}
              size={12.5}
              color={isPinned ? theme.colors.statusWarning : theme.colors.foregroundMuted}
            />
          </Pressable>
          {onCloseTab ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.archiveChat}
              disabled={busy}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={S.agentActionCompact}
              onPress={() => void requestArchive(false, true)}
            >
              <Icon name="Archive" size={12.5} color={theme.colors.foregroundMuted} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={onCloseTab ? strings.closeChat : strings.archiveChat}
            disabled={busy}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={S.agentCloseCompact}
            onPress={() => (onCloseTab ? onCloseTab(agentRef) : void requestArchive(false, false))}
          >
            <Icon name="X" size={13} color={theme.colors.foregroundMuted} />
          </Pressable>
        </>
      )}
      {confirm && (
        <Modal
          open
          title={strings.archiveChat}
          onOpenChange={(open) => {
            if (!busy) setConfirm(open);
          }}
        >
          <Modal.Content>
            <Text style={{ color: theme.colors.foreground }}>{title}</Text>
            <Text style={{ color: theme.colors.foregroundMuted, marginVertical: 12 }}>
              {warningHost ? strings.formatArchiveChatWarning(warningHost) : strings.archiveChatWarning}
            </Text>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 20 }}>
              <Pressable disabled={busy} onPress={() => setConfirm(false)}>
                <Text style={{ color: theme.colors.foreground }}>{strings.cancel}</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => void requestArchive(true, Boolean(onCloseTab))}>
                <Text style={{ color: theme.colors.statusDanger }}>{strings.archiveChat}</Text>
              </Pressable>
            </View>
          </Modal.Content>
        </Modal>
      )}
    </View>
  );

  if (!indented) return rowEl;
  return (
    <View
      style={[
        S.inlineDrawerOuter,
        {
          marginHorizontal: drawerMarginHorizontal,
          paddingLeft: drawerRailLeft + 7,
          backgroundColor: tokens.wsDrawerBg,
          borderColor: tokens.wsGroupBorder,
        },
        isDrawerFirst ? S.inlineDrawerFirst : null,
        isLastChat && !isDrawerLast ? S.inlineDrawerLastChat : null,
        isDrawerLast ? S.inlineDrawerBottom : null,
        isDrawerLast ? { marginBottom: spacerAfter ? 12 : 8 } : null,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          S.inlineTreeRail,
          {
            left: drawerRailLeft,
            bottom: isLastChat ? 9 : 0,
            backgroundColor: tokens.treeGuideColor,
          },
        ]}
      />
      {rowEl}
    </View>
  );
});

// ---------------------------------------------------------------------------
// RecentChatRow: top-level cross-workspace recent chat shortcut row.
// ---------------------------------------------------------------------------
const RecentChatRow = memo(function RecentChatRow({
  agentRef,
  workspaceRef,
  host,
  showHostChip,
  compact,
  spacerAfter,
  selectionStore,
  nowMs,
  theme,
  tokens,
  strings,
  onCloseTab,
  onTogglePin,
  onCheckRemoteArchive,
  onArchiveAgent,
  onSelect,
}: {
  agentRef: AgentRef;
  workspaceRef: WorkspaceRef;
  host: string;
  showHostChip: boolean;
  compact: boolean;
  spacerAfter?: boolean;
  selectionStore: SelectionStore;
  nowMs: number;
  theme: PluginTheme;
  tokens: SidebarThemeTokens;
  strings: AgentRowStrings;
  onCloseTab?: (ref: AgentRef) => void;
  onTogglePin: (ref: AgentRef, currentlyPinned: boolean) => Promise<void>;
  onCheckRemoteArchive: (ref: AgentRef) => boolean;
  onArchiveAgent: (ref: AgentRef) => Promise<boolean>;
  onSelect: (ref: AgentRef) => void;
}) {
  const agent = useAgent(agentRef);
  const wsTitle = useWorkspace(workspaceRef, (ws) => getWorkspaceDisplayTitle(ws));
  const isActive = useSelectionFlag(selectionStore, "activeAgent", agentRef.key);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!agent) return null;

  const isPinned = Boolean(getAgentPinnedAt(agent));
  const dotColor = getAgentDotColor(agent, theme);
  const title = getAgentDisplayTitle(agent);
  const lastMs = Date.parse(agent.lastActivityAt) || 0;
  const rel = formatRelativeTime(lastMs, nowMs, strings.justNow);

  let statusText = "";
  if (agent.status === "error" || agent.attentionReason === "error") {
    statusText = strings.statusFailed;
  } else if (agent.attentionReason === "permission") {
    statusText = strings.statusNeedsInput;
  } else if (agent.status === "running" || agent.status === "initializing") {
    statusText = strings.statusRunning;
  } else if (agent.requiresAttention && agent.attentionReason === "finished") {
    statusText = strings.statusAttention;
  }

  const desktopHoverMode = IS_WEB && !compact;
  const showActions = hovered || focused || !desktopHoverMode;
  const metaText = statusText || rel;

  async function requestArchive(confirmed: boolean, isExplicitLocalArchive: boolean) {
    if (busy) return;
    if (!confirmed) {
      if (isExplicitLocalArchive || onCheckRemoteArchive(agentRef)) {
        setConfirm(true);
      }
      return;
    }
    setBusy(true);
    try {
      const ok = await onArchiveAgent(agentRef);
      if (ok) setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  async function handlePinPress() {
    if (busy) return;
    setBusy(true);
    try {
      await onTogglePin(agentRef, isPinned);
    } finally {
      setBusy(false);
    }
  }

  let rowBg = "transparent";
  if (isActive) {
    rowBg = tokens.agentActiveBg;
  } else if (hovered) {
    rowBg = tokens.agentHoverBg;
  }
  const desktopOverlayBg = isActive ? tokens.agentActiveSolidBg : tokens.agentHoverSolidBg;

  return (
    <View>
      <View
        {...(IS_WEB ? { onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false) } : {})}
        style={[
          S.recentCardBase,
          {
            marginBottom: spacerAfter ? 6 : 2,
            backgroundColor: rowBg,
          },
        ]}
      >
        <View style={S.recentTopRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityState={{ selected: isActive }}
            onPress={() => onSelect(agentRef)}
            style={[S.wsTitleBtn, compact ? S.minH36 : S.minH24, WS_TITLE_BTN_INLINE]}
          >
            <View
              style={[
                S.agentDotWrap,
                {
                  backgroundColor: statusText
                    ? withAlpha(dotColor, tokens.isLight ? 0.16 : 0.22, "transparent")
                    : "transparent",
                },
              ]}
            >
              <View
                style={[
                  S.agentDot,
                  {
                    backgroundColor: dotColor,
                    opacity: statusText ? 0.96 : 0.34,
                  },
                ]}
              />
            </View>
            <Text
              numberOfLines={1}
              style={isActive ? tokens.agentTitleActive : tokens.agentTitleNormal}
            >
              {title}
            </Text>
            {isPinned ? (
              <Icon name="Pin" size={11} color={theme.colors.foregroundMuted} />
            ) : null}
            {metaText && desktopHoverMode ? (
              <Text
                numberOfLines={1}
                style={
                  statusText
                    ? [tokens.agentMetaStatusBase, { color: dotColor, paddingRight: 4 }]
                    : [tokens.agentMetaTime, { paddingRight: 4 }]
                }
              >
                {metaText}
              </Text>
            ) : null}
          </Pressable>
          {!desktopHoverMode ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isPinned ? strings.unpinChat : strings.pinChat}
                disabled={busy}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                style={S.agentActionCompact}
                onPress={() => void handlePinPress()}
              >
                <Icon
                  name={isPinned ? "PinOff" : "Pin"}
                  size={12.5}
                  color={isPinned ? theme.colors.statusWarning : theme.colors.foregroundMuted}
                />
              </Pressable>
              {onCloseTab ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={strings.archiveChat}
                  disabled={busy}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  style={S.agentActionCompact}
                  onPress={() => void requestArchive(false, true)}
                >
                  <Icon name="Archive" size={12.5} color={theme.colors.foregroundMuted} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={onCloseTab ? strings.closeChat : strings.archiveChat}
                disabled={busy}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                style={S.agentActionCompact}
                onPress={() => (onCloseTab ? onCloseTab(agentRef) : void requestArchive(false, false))}
              >
                <Icon name="X" size={13} color={theme.colors.foregroundMuted} />
              </Pressable>
            </>
          ) : null}
        </View>
        <Pressable
          onPress={() => onSelect(agentRef)}
          accessible={false}
          focusable={false}
          style={S.recentSubRow}
        >
          {wsTitle ? (
            <Text numberOfLines={1} style={tokens.wsProjectText}>
              {wsTitle}
            </Text>
          ) : null}
          {showHostChip && host ? (
            <>
              {wsTitle ? <Text style={tokens.wsSepText}>·</Text> : null}
              <Text numberOfLines={1} style={tokens.wsHostText}>
                {host}
              </Text>
            </>
          ) : null}
          {metaText && !desktopHoverMode ? (
            <Text
              numberOfLines={1}
              style={
                statusText
                  ? [tokens.agentMetaStatusBase, { color: dotColor, marginLeft: "auto" }]
                  : [tokens.agentMetaTime, { marginLeft: "auto" }]
              }
            >
              {metaText}
            </Text>
          ) : null}
        </Pressable>
        {desktopHoverMode && showActions ? (
          <View style={[S.recentDesktopOverlay, { backgroundColor: desktopOverlayBg }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isPinned ? strings.unpinChat : strings.pinChat}
              disabled={busy}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={S.agentActionDesktop}
              onPress={() => void handlePinPress()}
            >
              <Icon
                name={isPinned ? "PinOff" : "Pin"}
                size={12.5}
                color={isPinned ? theme.colors.statusWarning : theme.colors.foregroundMuted}
              />
            </Pressable>
            {onCloseTab ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={strings.archiveChat}
                disabled={busy}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                style={S.agentActionDesktop}
                onPress={() => void requestArchive(false, true)}
              >
                <Icon name="Archive" size={12.5} color={theme.colors.foregroundMuted} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={onCloseTab ? strings.closeChat : strings.archiveChat}
              disabled={busy}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={S.agentCloseDesktop}
              onPress={() => (onCloseTab ? onCloseTab(agentRef) : void requestArchive(false, false))}
            >
              <Icon name="X" size={13} color={theme.colors.foregroundMuted} />
            </Pressable>
          </View>
        ) : null}
        {confirm && (
          <Modal
            open
            title={strings.archiveChat}
            onOpenChange={(open) => {
              if (!busy) setConfirm(open);
            }}
          >
            <Modal.Content>
              <Text style={{ color: theme.colors.foreground }}>{title}</Text>
              <Text style={{ color: theme.colors.foregroundMuted, marginVertical: 12 }}>
                {strings.formatArchiveChatWarning(host)}
              </Text>
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 20 }}>
                <Pressable disabled={busy} onPress={() => setConfirm(false)}>
                  <Text style={{ color: theme.colors.foreground }}>{strings.cancel}</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={() => void requestArchive(true, Boolean(onCloseTab))}>
                  <Text style={{ color: theme.colors.statusDanger }}>{strings.archiveChat}</Text>
                </Pressable>
              </View>
            </Modal.Content>
          </Modal>
        )}
      </View>
      {spacerAfter ? (
        <View style={[S.recentSectionDivider, { backgroundColor: tokens.softBorder }]} />
      ) : null}
    </View>
  );
});

// ---------------------------------------------------------------------------
// InlineMoreChatsRow: opens the full ChatPicker popover/overlay when > N chats.
// ---------------------------------------------------------------------------
const InlineMoreChatsRow = memo(function InlineMoreChatsRow({
  workspaceRef,
  label,
  compact,
  drawerMarginHorizontal = 6,
  drawerRailLeft = 14,
  spacerAfter,
  theme,
  tokens,
  onOpenChats,
}: {
  workspaceRef: WorkspaceRef;
  label: string;
  compact: boolean;
  drawerMarginHorizontal?: number;
  drawerRailLeft?: number;
  spacerAfter?: boolean;
  theme: PluginTheme;
  tokens: SidebarThemeTokens;
  onOpenChats: (ref: WorkspaceRef, x: number, y: number) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const anchor = useRef<View>(null);

  const handlePress = () => {
    if (compact || !anchor.current?.measureInWindow) {
      onOpenChats(workspaceRef, 0, 0);
      return;
    }
    anchor.current.measureInWindow((x, y, width) => onOpenChats(workspaceRef, x + width, y));
  };

  return (
    <View
      ref={anchor}
      collapsable={false}
      style={[
        S.inlineMoreOuter,
        {
          marginHorizontal: drawerMarginHorizontal,
          backgroundColor: tokens.wsDrawerBg,
          borderColor: tokens.wsGroupBorder,
          borderTopColor: tokens.dividerColor,
          marginBottom: spacerAfter ? 12 : 8,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={handlePress}
        {...(IS_WEB ? { onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false) } : {})}
        style={[
          S.inlineMoreBtn,
          {
            paddingLeft: drawerRailLeft + 15,
            backgroundColor: hovered ? tokens.agentHoverBg : "transparent",
          },
        ]}
      >
        <Text
          style={
            hovered
              ? [tokens.wsDetailText, { opacity: Math.min(1, (tokens.wsDetailText.opacity as number) + 0.22) }]
              : tokens.wsDetailText
          }
        >
          {label}
        </Text>
        <Icon name="ChevronRight" size={11.5} color={theme.colors.foregroundMuted} />
      </Pressable>
    </View>
  );
});

// ---------------------------------------------------------------------------
// WorkspaceRow
// ---------------------------------------------------------------------------
type ChatTarget = { ref: WorkspaceRef; x: number; y: number; search: string };

interface WorkspaceRowProps {
  workspaceRef: WorkspaceRef;
  selectionStore: SelectionStore;
  count: number;
  needsPermission: boolean;
  isExpanded: boolean;
  host: string;
  showProject: boolean;
  nowMs: number;
  timeBasis: SidebarTimeBasis;
  compact: boolean;
  spacerAfter?: boolean;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  tokens: SidebarThemeTokens;
  strings: WorkspaceRowStrings;
  onOpenWorkspace: (ref: WorkspaceRef) => void;
  onToggleChats: (wsKey: string) => void;
  onNewChat: (ws: PluginWorkspaceSnapshot) => void;
  onTogglePin: (ws: PluginWorkspaceSnapshot) => void;
  onEdit: (ws: PluginWorkspaceSnapshot) => void;
  onArchive: (ws: PluginWorkspaceSnapshot) => void;
  onActions: (ws: PluginWorkspaceSnapshot) => void;
}

const WorkspaceRow = memo(function WorkspaceRow({
  workspaceRef,
  selectionStore,
  count,
  needsPermission,
  isExpanded,
  host,
  showProject,
  nowMs,
  timeBasis,
  compact,
  spacerAfter,
  theme,
  appearance,
  tokens,
  strings,
  onOpenWorkspace,
  onToggleChats,
  onNewChat,
  onTogglePin,
  onEdit,
  onArchive,
  onActions,
}: WorkspaceRowProps) {
  const ws = useWorkspace(workspaceRef);
  const isActive = useSelectionFlag(selectionStore, "activeWorkspace", workspaceRef.key);
  const selected = useSelectionFlag(selectionStore, "selectedWorkspace", workspaceRef.key);
  const [hovered, setHovered] = useState(false);
  const [actionsFocused, setActionsFocused] = useState(false);
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchor = useRef<View>(null);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  if (!ws) return null;

  const title = getWorkspaceDisplayTitle(ws);
  const colors = theme.colors;
  const highlighted = selected || isActive;
  const dot = needsPermission ? colors.statusWarning : getWorkspaceIndicatorColor(ws.indicator, theme);
  const live = needsPermission || isLiveIndicator(ws.indicator);
  const desktopInlineActions = IS_WEB && !compact;
  const showDesktopActions = desktopInlineActions && (hovered || actionsFocused || confirmingArchive);
  const showCompactActions = !desktopInlineActions && (actionsFocused || (compact && highlighted) || !IS_WEB);
  const showCountPill = selected || isExpanded || hovered;
  const project = showProject ? ws.projectDisplayName : "";
  const [firstLabel] = ws.labels;
  const relativeTime = formatRelativeTime(getWorkspaceActivityMs(ws, timeBasis), nowMs, strings.justNow);
  const accessibleName = [title, ws.pinnedAt && strings.secPinned, host, project, ...ws.labels, relativeTime]
    .filter(Boolean)
    .join(" · ");
  const muted = colors.foregroundMuted;

  let rowBg = isExpanded ? tokens.wsExpandedHeaderBg : "transparent";
  if (highlighted) {
    rowBg = tokens.wsActiveBg;
  } else if (hovered) {
    rowBg = isExpanded ? tokens.wsExpandedHeaderHoverBg : tokens.wsHoverBg;
  }
  const desktopOverlayBg = highlighted
    ? tokens.wsActiveSolidBg
    : isExpanded
      ? tokens.wsExpandedHoverSolidBg
      : tokens.wsHoverSolidBg;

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
    onArchive(ws);
  };

  const toggleChats = () => {
    onToggleChats(workspaceRef.key);
  };

  const minHStyle = compact ? S.minH36 : S.minH24;

  return (
    <View
      ref={anchor}
      collapsable={false}
      {...(IS_WEB ? { onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false) } : {})}
      style={[
        S.wsCardBase,
        { position: "relative" },
        spacerAfter ? tokens.wsCardMarginsSpacer : tokens.wsCardMargins,
        isExpanded
          ? {
              marginBottom: 0,
              borderTopLeftRadius: 10,
              borderTopRightRadius: 10,
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderBottomWidth: 1,
              borderColor: tokens.wsGroupBorder,
              borderBottomColor: tokens.dividerColor,
            }
          : null,
        { backgroundColor: rowBg },
      ]}
    >
      <View style={S.rowCenterGap4}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibleName}
          accessibilityState={{ selected: isActive }}
          onPress={() => onOpenWorkspace(workspaceRef)}
          onLongPress={() => onActions(ws)}
          style={[S.wsTitleBtn, minHStyle, WS_TITLE_BTN_INLINE]}
        >
          <View
            style={[
              S.wsDotWrap,
              {
                backgroundColor: live
                  ? withAlpha(dot, tokens.isLight ? 0.16 : 0.22, "transparent")
                  : "transparent",
              },
            ]}
          >
            <View style={[S.wsDot, { backgroundColor: dot, opacity: live ? 1 : 0.34 }]} />
          </View>
          <Text
            numberOfLines={1}
            style={highlighted ? tokens.wsTitleHighlighted : tokens.wsTitleNormal}
          >
            {title}
          </Text>
          {ws.pinnedAt && <Icon name="Pin" size={11} color={muted} />}
        </Pressable>
        {!desktopInlineActions ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.moreActions}
            onFocus={() => setActionsFocused(true)}
            onBlur={() => setActionsFocused(false)}
            onPress={() => onActions(ws)}
            style={[
              S.wsActionBtn,
              minHStyle,
              { width: showCompactActions ? (compact ? 28 : 22) : 0, opacity: showCompactActions ? 1 : 0 },
            ]}
          >
            <Icon name="Ellipsis" size={14} color={muted} />
          </Pressable>
        ) : null}
        {count > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: isExpanded }}
            accessibilityLabel={[strings.openChats(count), needsPermission && strings.statusNeedsInput]
              .filter(Boolean)
              .join(" · ")}
            onPress={toggleChats}
            style={[S.rowCenterGap3, minHStyle]}
          >
            {needsPermission && <Text style={tokens.wsWarnText}>{strings.statusNeedsInput}</Text>}
            <View
              style={[
                S.wsCountPill,
                { backgroundColor: showCountPill ? tokens.wsCountPillBg : "transparent" },
              ]}
            >
              <Text style={showCountPill ? tokens.wsCountTextPill : tokens.wsCountTextNormal}>
                {count}
              </Text>
              <Icon name={isExpanded ? "ChevronDown" : "ChevronRight"} size={11} color={muted} />
            </View>
          </Pressable>
        )}
      </View>
      <Pressable
        onPress={() => onOpenWorkspace(workspaceRef)}
        accessible={false}
        focusable={false}
        style={S.wsSubRow}
      >
        <Text numberOfLines={1} style={tokens.wsHostText}>
          {host}
        </Text>
        {project ? (
          <>
            <Text style={tokens.wsSepText}>·</Text>
            <Text numberOfLines={1} style={tokens.wsProjectText}>
              {project}
            </Text>
          </>
        ) : null}
        {firstLabel ? (
          <>
            <View
              style={[
                S.wsTagWrap,
                {
                  backgroundColor:
                    appearance.labelStyle === "tinted"
                      ? withAlpha(
                          getLabelColor(firstLabel),
                          tokens.isLight ? 0.13 : 0.16,
                          tokens.wsTagBg,
                        )
                      : tokens.wsTagBg,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={highlighted ? tokens.wsTagTextHighlighted : tokens.wsTagTextNormal}
              >
                {firstLabel}
              </Text>
            </View>
            {ws.labels.length > 1 && <Text style={tokens.wsDetailText}>+{ws.labels.length - 1}</Text>}
          </>
        ) : null}
        {relativeTime ? <Text style={tokens.wsTimeText}>{relativeTime}</Text> : null}
      </Pressable>
      {showDesktopActions ? (
        <View style={[S.wsDesktopOverlayActions, { backgroundColor: desktopOverlayBg }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.newChat}
            onFocus={() => setActionsFocused(true)}
            onBlur={() => setActionsFocused(false)}
            onPress={() => onNewChat(ws)}
            style={S.wsQuickBtn}
          >
            <Icon name="Plus" size={13} color={muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ws.pinnedAt ? strings.unpin : strings.pin}
            onFocus={() => setActionsFocused(true)}
            onBlur={() => setActionsFocused(false)}
            onPress={() => onTogglePin(ws)}
            style={S.wsQuickBtn}
          >
            <Icon
              name={ws.pinnedAt ? "PinOff" : "Pin"}
              size={12.5}
              color={ws.pinnedAt ? colors.statusWarning : muted}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.edit}
            onFocus={() => setActionsFocused(true)}
            onBlur={() => setActionsFocused(false)}
            onPress={() => onEdit(ws)}
            style={S.wsQuickBtn}
          >
            <Icon name="Pencil" size={12.5} color={muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={confirmingArchive ? strings.confirmArchive : strings.archive}
            onFocus={() => setActionsFocused(true)}
            onBlur={() => setActionsFocused(false)}
            onPress={handleArchivePress}
            style={[
              confirmingArchive ? S.wsQuickConfirmBtn : S.wsQuickBtn,
              confirmingArchive ? { backgroundColor: tokens.wsConfirmDangerBg } : null,
            ]}
          >
            {confirmingArchive ? (
              <Text style={tokens.wsConfirmDangerText}>{strings.confirmArchive}</Text>
            ) : (
              <Icon name="Archive" size={12.5} color={muted} />
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

// ---------------------------------------------------------------------------
// ChatPicker
// ---------------------------------------------------------------------------
const ChatPicker = memo(function ChatPicker({
  target,
  pickerDataStore,
  selectionStore,
  compact,
  onDismiss,
  onSelect,
  onNewChat,
  theme,
}: {
  target: ChatTarget;
  pickerDataStore: PickerDataStore;
  selectionStore: SelectionStore;
  compact: boolean;
  onDismiss: () => void;
  onSelect: (ref: AgentRef) => void;
  onNewChat: (ws: PluginWorkspaceSnapshot) => void;
  theme: PluginTheme;
}) {
  const live = useSyncExternalStore(
    useCallback((listener) => pickerDataStore.subscribe(listener), [pickerDataStore]),
    () => pickerDataStore.get(),
    () => pickerDataStore.get(),
  );
  const ws = useWorkspace(target.ref);
  const { t } = useTranslation(messages);
  const paseo = usePaseo();
  const toast = useToast();
  const { width, height } = useWindowDimensions();
  const [text, setText] = useState(target.search);
  const [filter, setFilter] = useState<"all" | "0" | "1" | "2">("all");
  const [searchFocused, setSearchFocused] = useState(false);
  const panelRef = useRef<View | null>(null);
  const confirmRef = useRef(0);
  const listRef = useRef<{ scrollToOffset?: (params: { offset: number; animated?: boolean }) => void } | null>(null);
  const didMountRef = useRef(false);

  const handleConfirmChange = useCallback((delta: 1 | -1) => {
    confirmRef.current = Math.max(0, confirmRef.current + delta);
  }, []);

  useEffect(() => {
    const g: WebDomGlobals = globalThis;
    if (!IS_WEB || compact || !g.addEventListener || !g.removeEventListener) return;
    const onWindowBlur = (e: { target?: unknown }) => {
      if (e.target === globalThis && confirmRef.current === 0) onDismiss();
    };
    let frame = 0;
    const rawNode: unknown = panelRef.current;
    const node = isWebDomNode(rawNode) ? rawNode : null;
    const onFocusOut = () => {
      if (!g.requestAnimationFrame || !node) return;
      g.cancelAnimationFrame?.(frame);
      frame = g.requestAnimationFrame(() => {
        if (confirmRef.current > 0) return;
        const activeEl = g.document?.activeElement;
        if (activeEl && activeEl !== g.document?.body && !node.contains(activeEl)) {
          onDismiss();
        }
      });
    };
    g.addEventListener("blur", onWindowBlur);
    node?.addEventListener("focusout", onFocusOut);
    return () => {
      g.cancelAnimationFrame?.(frame);
      g.removeEventListener?.("blur", onWindowBlur);
      node?.removeEventListener("focusout", onFocusOut);
    };
  }, [compact, onDismiss]);

  const agents = live?.visibleByWorkspace.get(target.ref.key) ?? EMPTY_AGENTS;
  const chatLayout = live?.layouts.get(target.ref.key);
  const host = live?.hostLabelById.get(target.ref.hostId) ?? target.ref.hostId;
  const appearance = live?.appearance;
  const tokens = live?.themeTokens;
  const nowMs = live?.nowMs ?? Date.now();

  const needle = text.trim().toLowerCase();
  const order = useMemo(() => new Map(agents.map((agent, index) => [agent.key, index])), [agents]);
  const pinnedAgents = useAgents(
    useMemo(
      () => ({
        hosts: [target.ref.hostId],
        where: (a: PluginAgentSnapshot) => order.has(a.ref.key) && Boolean(getAgentPinnedAt(a)),
      }),
      [target.ref.hostId, order],
    ),
  );
  const hasPinned = pinnedAgents.length > 0;
  useEffect(() => {
    if (filter === "2" && !hasPinned) setFilter("all");
  }, [filter, hasPinned]);

  const sections = useAgents(
    useMemo(
      () => ({
        hosts: [target.ref.hostId],
        where: (a: PluginAgentSnapshot) =>
          order.has(a.ref.key) &&
          (filter === "all" ||
            (filter === "2" ? Boolean(getAgentPinnedAt(a)) : String(agentPriority(a)) === filter)) &&
          (!needle || getAgentDisplayTitle(a).toLowerCase().includes(needle)),
        groupBy: (a: PluginAgentSnapshot) => String(agentPriority(a)),
        orderBy: (a: PluginAgentSnapshot, b: PluginAgentSnapshot) => {
          const pinA = getAgentPinnedAt(a);
          const pinB = getAgentPinnedAt(b);
          if (pinA && pinB) {
            const pinDiff = parseIsoMs(pinB) - parseIsoMs(pinA);
            if (pinDiff !== 0) return pinDiff;
          }
          return order.get(a.ref.key)! - order.get(b.ref.key)!;
        },
      }),
      [target.ref.hostId, order, needle, filter],
    ),
  );

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    listRef.current?.scrollToOffset?.({ offset: 0, animated: false });
  }, [filter, needle]);

  const colors = theme.colors;
  const muted = colors.foregroundMuted;
  const rowHeight = compact ? 46 : (appearance?.subRowHeight ?? 27) + 10;
  const sectionHeight = 28;

  const list = useMemo(() => {
    const rows: Array<
      | { key: string; offset: number; agent: AgentRef }
      | { key: string; offset: number; section: "0" | "1" | "2" | "3"; count: number }
    > = [];
    let offset = 0;
    let count = 0;
    for (const section of ["0", "1", "2", "3"] as const) {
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

  const rowStrings = useStableAgentStrings(t, host);
  const rowStringsRef = useRef(rowStrings);
  rowStringsRef.current = rowStrings;

  const sectionTitle = useMemo(
    () => ({
      "0": t("chatNeedsYou"),
      "1": t("statusRunning"),
      "2": t("chatPinned"),
      "3": t("chatRecent"),
    }),
    [t],
  );

  const handleCloseTab = useMemo(() => {
    if (!chatLayout) return undefined;
    return (ref: AgentRef) => {
      try {
        const tabId = agentTabs(chatLayout)?.get(ref.id);
        if (tabId) chatLayout.close(tabId);
        else toast.error(rowStringsRef.current.noChatLayout);
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    };
  }, [chatLayout, toast]);

  const handleTogglePinAgent = useCallback(
    async (agentRef: AgentRef, currentlyPinned: boolean) => {
      try {
        await paseo.agents.ref(agentRef).setMetadata({
          [AGENT_PINNED_META_KEY]: currentlyPinned ? null : new Date().toISOString(),
        });
        toast.show(
          currentlyPinned
            ? rowStringsRef.current.toastChatUnpinned
            : rowStringsRef.current.toastChatPinned,
          { variant: "success" },
        );
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    },
    [paseo, toast],
  );

  const handleCheckRemoteArchive = useCallback(
    (agentRef: AgentRef): boolean => {
      try {
        // A missing layout alone does not establish that the conversation is remote.
        const localId = paseo.agents.ref(agentRef.id).address.serverId;
        if (!localId || localId === agentRef.hostId) {
          toast.error(rowStringsRef.current.noChatLayout);
          return false;
        }
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err));
        return false;
      }
    },
    [paseo, toast],
  );

  const handleArchiveAgent = useCallback(
    async (agentRef: AgentRef): Promise<boolean> => {
      try {
        await paseo.agents.ref(agentRef).archive();
        toast.show(rowStringsRef.current.toastChatArchived, { variant: "info" });
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err));
        return false;
      }
    },
    [paseo, toast],
  );

  const getChatItemLayout = useCallback(
    (_: unknown, index: number) => {
      const item = list.rows[index];
      return {
        index,
        length: item && "section" in item ? sectionHeight : rowHeight,
        offset: item?.offset ?? 0,
      };
    },
    [list.rows, rowHeight],
  );

  const renderChatItem = useCallback(
    ({ item }: { item: (typeof list.rows)[number] }) => {
      if ("section" in item) {
        let sectionColor = muted;
        if (item.section === "0") {
          sectionColor = colors.statusWarning;
        } else if (item.section === "1") {
          sectionColor = colors.statusSuccess;
        }
        return (
          <View style={S.pickerSectionHeader}>
            <View style={S.rowCenterGap4}>
              {item.section === "2" ? <Icon name="Pin" size={10} color={muted} /> : null}
              <Text accessibilityRole="header" style={{ fontSize: 11, fontWeight: "600", color: sectionColor }}>
                {sectionTitle[item.section]} · {item.count}
              </Text>
            </View>
          </View>
        );
      }
      if (!tokens) return null;
      return (
        <AgentSubRow
          agentRef={item.agent}
          selectionStore={selectionStore}
          compact={compact}
          rowHeight={rowHeight}
          nowMs={nowMs}
          theme={theme}
          tokens={tokens}
          strings={rowStrings}
          onSelect={onSelect}
          onCloseTab={handleCloseTab}
          onTogglePin={handleTogglePinAgent}
          onCheckRemoteArchive={handleCheckRemoteArchive}
          onArchiveAgent={handleArchiveAgent}
          onConfirmChange={handleConfirmChange}
        />
      );
    },
    [
      muted,
      colors.statusWarning,
      colors.statusSuccess,
      sectionTitle,
      selectionStore,
      compact,
      rowHeight,
      nowMs,
      theme,
      tokens,
      rowStrings,
      onSelect,
      handleCloseTab,
      handleTogglePinAgent,
      handleCheckRemoteArchive,
      handleArchiveAgent,
      handleConfirmChange,
    ],
  );

  if (!appearance || !tokens) return null;

  const panelWidth = Math.min(374, width - 24);
  const panelHeight = Math.min(height - 24, 596, 162 + Math.max(4, agents.length) * rowHeight);
  const left = Math.max(12, Math.min(target.x + 14, width - panelWidth - 12));
  const top = Math.max(12, Math.min(target.y - 18, height - panelHeight - 12));

  const body = (
    <View style={S.pickerBody}>
      <View style={S.pickerHeader}>
        {compact && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("backToList")}
            onPress={onDismiss}
            hitSlop={8}
            style={{ padding: 6 }}
          >
            <Icon name="ArrowLeft" color={colors.foreground} size={18} />
          </Pressable>
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: colors.foreground }}>
            {ws ? getWorkspaceDisplayTitle(ws) : host}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 11,
              fontWeight: "400",
              color: colors.foreground,
              opacity: appearance.detailOpacity,
            }}
          >
            {[host, ws?.projectDisplayName, ws?.labels.join(", ")].filter(Boolean).join(" · ")}
          </Text>
        </View>
        {ws ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("newChat")}
            onPress={() => onNewChat(ws)}
            hitSlop={6}
            style={[
              S.iconBtn26,
              { backgroundColor: tokens.newWsBg, marginRight: compact ? 0 : 28 },
            ]}
          >
            <Icon name="Plus" size={14.5} color={colors.foreground} />
          </Pressable>
        ) : !compact ? (
          <View style={{ width: 25 }} />
        ) : null}
      </View>
      <View
        style={[
          S.pickerSearchWrap,
          {
            backgroundColor: tokens.pickerSearchBg,
            borderColor: searchFocused ? tokens.pickerSearchFocusBorder : tokens.dividerColor,
            height: compact ? 38 : 32,
          },
        ]}
      >
        <Icon name="Search" size={13.5} color={muted} />
        <TextInput
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          autoFocus={!compact}
          value={text}
          onChangeText={setText}
          placeholder={t("chatSearch")}
          accessibilityLabel={t("chatSearch")}
          placeholderTextColor={muted}
          style={{
            flex: 1,
            minWidth: 0,
            color: colors.foreground,
            fontSize: 12.5,
            paddingVertical: 0,
            ...WEB_INPUT_RESET,
          }}
        />
        {text ? (
          <Pressable onPress={() => setText("")} accessibilityLabel={t("clearChatSearch")} hitSlop={6}>
            <Icon name="X" size={13.5} color={muted} />
          </Pressable>
        ) : null}
      </View>
      <View style={[S.pickerTabs, { borderBottomColor: tokens.dividerColor }]}>
        {(hasPinned ? (["all", "0", "1", "2"] as const) : (["all", "0", "1"] as const)).map((id) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === id }}
            onPress={() => setFilter(id)}
            style={{
              paddingHorizontal: 8,
              paddingVertical: compact ? 7 : 5,
              borderRadius: 6,
              backgroundColor: filter === id ? tokens.pickerTabActiveBg : "transparent",
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: filter === id ? "600" : "500",
                color: filter === id ? colors.foreground : muted,
              }}
            >
              {id === "all" ? t("chatAll") : sectionTitle[id]}
            </Text>
          </Pressable>
        ))}
        <Text
          style={{
            flex: 1,
            textAlign: "right",
            fontSize: 11,
            fontVariant: ["tabular-nums"],
            color: colors.foreground,
            opacity: appearance.detailOpacity,
          }}
        >
          {list.count} / {agents.length}
        </Text>
      </View>
      <FlatList
        ref={listRef as never}
        data={list.rows}
        keyExtractor={(item) => item.key}
        style={S.flex1Min0}
        contentContainerStyle={S.pickerListContent}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={compact ? 15 : 16}
        maxToRenderPerBatch={compact ? 10 : 12}
        windowSize={3}
        getItemLayout={getChatItemLayout}
        ListEmptyComponent={
          <Text style={{ padding: 24, color: muted, textAlign: "center" }}>
            {t(agents.length ? "emptyChats" : "noAgents")}
          </Text>
        }
        renderItem={renderChatItem}
      />
      {!compact && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("backToList")}
          onPress={onDismiss}
          hitSlop={6}
          style={S.pickerCloseDesktop}
        >
          <Icon name="X" color={muted} size={15} />
        </Pressable>
      )}
    </View>
  );

  if (compact) {
    return (
      <View
        style={[
          S.compactPickerOverlay,
          { backgroundColor: tokens.isPureBlack ? "#0f1012" : colors.surface0 },
        ]}
      >
        {body}
      </View>
    );
  }

  const webBackdropProps = IS_WEB
    ? ({
        onClick: onDismiss,
        onContextMenu: (e: { preventDefault?: () => void }) => {
          e.preventDefault?.();
          onDismiss();
        },
      } as Record<string, unknown>)
    : {};

  return (
    <Overlay
      transparent
      visible
      onRequestClose={() => {
        if (confirmRef.current === 0) onDismiss();
      }}
      animationType="none"
    >
      <View style={S.flex1}>
        <View
          {...webBackdropProps}
          onStartShouldSetResponder={() => true}
          onResponderRelease={onDismiss}
          style={{ flex: 1, backgroundColor: "transparent" }}
        />
        <View
          ref={panelRef}
          style={[
            S.pickerPanelBase,
            {
              left,
              top,
              width: panelWidth,
              height: panelHeight,
              borderColor: tokens.panelBorder,
              backgroundColor: tokens.panelBg,
              shadowOpacity: tokens.isLight ? 0.15 : 0.38,
            },
          ]}
        >
          {body}
        </View>
      </View>
    </Overlay>
  );
});

// ---------------------------------------------------------------------------
// EditWorkspaceModal
// ---------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------
// PaseoSegmentedControl
// ---------------------------------------------------------------------------
interface SegmentedOption<V extends string> {
  readonly value: V;
  readonly label: string;
  readonly icon: string;
}

const PaseoSegmentedControl = memo(function PaseoSegmentedControl<V extends string>({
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
  const isLight = isLightHex(theme.colors.surface0);
  const trackBg = withAlpha(theme.colors.foreground, isLight ? 0.055 : 0.045, theme.colors.surface1);
  const selectedBg = isLight
    ? theme.colors.surface0
    : withAlpha(theme.colors.foreground, 0.11, theme.colors.surface2);
  const selectedBorder = withAlpha(theme.colors.foreground, isLight ? 0.09 : 0.08, "transparent");
  const hoverBg = withAlpha(theme.colors.foreground, 0.04, "transparent");

  return (
    <View style={[S.segTrack, { backgroundColor: trackBg }]}>
      {options.map((opt) => {
        const selected = opt.value === value;
        const hovered = !selected && hoveredValue === opt.value;
        const webHoverProps = IS_WEB
          ? ({
              onMouseEnter: () => setHoveredValue(opt.value),
              onMouseLeave: () => setHoveredValue((prev) => (prev === opt.value ? null : prev)),
            } as Record<string, unknown>)
          : {};

        let optBg = "transparent";
        if (selected) {
          optBg = selectedBg;
        } else if (hovered) {
          optBg = hoverBg;
        }

        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[
              S.segOpt,
              {
                borderColor: selected ? selectedBorder : "transparent",
                backgroundColor: optBg,
              },
              selected && isLight ? S.segLightShadow : null,
            ]}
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
                fontWeight: selected ? "600" : "400",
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
}) as <V extends string>(props: {
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange: (next: V) => void;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
}) => React.ReactElement;

// ---------------------------------------------------------------------------
// ProjectSectionHeader & ProjectPickerRow
// ---------------------------------------------------------------------------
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
  groupKey: string;
  onToggle: (groupKey: string) => void;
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
  groupKey,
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
      onPress={() => onToggle(groupKey)}
      style={[S.projHeaderRow, { backgroundColor: hovered ? hoverBg : "transparent" }]}
      {...webHoverProps}
    >
      <View style={S.projHeaderLeft}>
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
        {pending > 0 && (
          <View style={[S.rowCenterGap3, S.shrink0]}>
            <View style={[S.statusDot, { backgroundColor: theme.colors.statusWarning }]} />
            <Text style={{ fontSize: 11, fontVariant: ["tabular-nums"], color: theme.colors.statusWarning }}>
              {pending}
            </Text>
          </View>
        )}
        {running > 0 && (
          <View style={[S.rowCenterGap3, S.shrink0]}>
            <View style={[S.statusDot, { backgroundColor: theme.colors.statusSuccess }]} />
            <Text style={{ fontSize: 11, fontVariant: ["tabular-nums"], color: theme.colors.statusSuccess }}>
              {running}
            </Text>
          </View>
        )}
        {showHostChip ? (
          <Text
            numberOfLines={1}
            style={{
              fontSize: appearance.sectionFontSize - 0.5,
              fontFamily: appearance.fontFamily,
              color: theme.colors.foreground,
              opacity: appearance.detailOpacity,
              flexShrink: 0,
            }}
          >
            · {hostLabel}
          </Text>
        ) : null}
      </View>

      <Pressable
        accessibilityLabel={t("newInProject")}
        onPress={(e) => {
          e.stopPropagation?.();
          onCreateWorkspace(projectRef);
        }}
        style={[S.projPlusBtn, { backgroundColor: plusHovered ? chipBg : "transparent" }]}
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
        <View style={S.rowCenterGap6}>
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

// ---------------------------------------------------------------------------
// Isolated subcomponents so focus/modal/search/project-status hooks only run when needed
// ---------------------------------------------------------------------------
const SidebarSearchBar = memo(function SidebarSearchBar({
  query,
  onChangeQuery,
  compact,
  hasFilterToggle,
  filtersOpen,
  filterActive,
  onToggleFilters,
  theme,
  tokens,
  searchPlaceholder,
  clearLabel,
  filtersLabel,
}: {
  query: string;
  onChangeQuery: (next: string) => void;
  compact: boolean;
  hasFilterToggle: boolean;
  filtersOpen: boolean;
  filterActive: boolean;
  onToggleFilters: () => void;
  theme: PluginTheme;
  tokens: SidebarThemeTokens;
  searchPlaceholder: string;
  clearLabel: string;
  filtersLabel: string;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        S.searchWrap,
        {
          backgroundColor: tokens.softSurface,
          borderColor: focused ? tokens.searchBorderFocus : tokens.searchBorderIdle,
          height: compact ? 36 : 30,
        },
      ]}
    >
      <Icon name="Search" size={13.5} color={theme.colors.foregroundMuted} />
      <TextInput
        accessibilityLabel={searchPlaceholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        value={query}
        onChangeText={onChangeQuery}
        placeholder={searchPlaceholder}
        placeholderTextColor={theme.colors.foregroundMuted}
        style={{
          flex: 1,
          minWidth: 0,
          fontSize: 12.5,
          paddingVertical: 0,
          color: theme.colors.foreground,
          ...WEB_INPUT_RESET,
        }}
      />
      {!!query && (
        <Pressable
          accessibilityLabel={clearLabel}
          onPress={() => onChangeQuery("")}
          hitSlop={4}
          style={{ padding: 2 }}
        >
          <Icon name="X" size={12.5} color={theme.colors.foregroundMuted} />
        </Pressable>
      )}
      {hasFilterToggle && (
        <Pressable
          accessibilityLabel={filtersLabel}
          accessibilityState={{ expanded: filtersOpen }}
          onPress={onToggleFilters}
          hitSlop={5}
          style={[
            S.filterBtn,
            { backgroundColor: filterActive ? tokens.filterActiveBg : "transparent" },
          ]}
        >
          <Icon
            name="ListFilter"
            size={14}
            color={filterActive ? theme.colors.foreground : theme.colors.foregroundMuted}
          />
        </Pressable>
      )}
    </View>
  );
});

function sameMatchesMap(
  left: ReadonlyMap<string, readonly AgentRef[]>,
  right: ReadonlyMap<string, readonly AgentRef[]>,
): boolean {
  if (left === right) return true;
  if (left.size !== right.size) return false;
  for (const [k, v] of left) {
    const other = right.get(k);
    if (!other || other.length !== v.length) return false;
    for (let i = 0; i < v.length; i += 1) {
      if (v[i] !== other[i]) return false;
    }
  }
  return true;
}

const AgentSearchCollector = memo(function AgentSearchCollector({
  normalizedQuery,
  visibleByWorkspace,
  onMatches,
}: {
  normalizedQuery: string;
  visibleByWorkspace: ReadonlyMap<string, readonly AgentRef[]>;
  onMatches: (next: ReadonlyMap<string, readonly AgentRef[]>) => void;
}) {
  const searchGroups = useAgents(
    useMemo(
      () => ({
        where: (a: PluginAgentSnapshot) =>
          !a.background && getAgentDisplayTitle(a).toLowerCase().includes(normalizedQuery),
        groupBy: (a: PluginAgentSnapshot) => a.workspace.key,
      }),
      [normalizedQuery],
    ),
  );

  const matches = useMemo(() => {
    const result = new Map<string, readonly AgentRef[]>();
    for (const group of searchGroups) {
      const keys = new Set(group.items.map((ref) => ref.key));
      const found = visibleByWorkspace.get(group.key)?.filter((ref) => keys.has(ref.key));
      if (found?.length) result.set(group.key, found);
    }
    return result;
  }, [searchGroups, visibleByWorkspace]);

  useLayoutEffect(() => {
    onMatches(matches);
  }, [matches, onMatches]);

  return null;
});

const NewWorkspaceModal = memo(function NewWorkspaceModal({
  projectRefs,
  hostLabelById,
  showHostChip,
  theme,
  appearance,
  onSelectProject,
  onClose,
}: {
  projectRefs: readonly ProjectRef[];
  hostLabelById: ReadonlyMap<string, string>;
  showHostChip: boolean;
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onSelectProject: (ref: ProjectRef) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(messages);
  const [projectSearchQuery, setProjectSearchQuery] = useState("");
  const filterQuery = projectSearchQuery.trim().toLowerCase();

  return (
    <Modal
      title={t("newWorkspaceModalTitle")}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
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
                  filterQuery={filterQuery}
                  theme={theme}
                  appearance={appearance}
                  onSelect={onSelectProject}
                />
              ))}
            </View>
          )}
        </View>
      </Modal.Content>
    </Modal>
  );
});

const BulkArchiveModal = memo(function BulkArchiveModal({
  selectedHostId,
  nowMs,
  timeBasis,
  olderAllRefs,
  theme,
  appearance,
  onClose,
}: {
  selectedHostId: string | null;
  nowMs: number;
  timeBasis: SidebarTimeBasis;
  olderAllRefs: readonly WorkspaceRef[];
  theme: PluginTheme;
  appearance: ResolvedAppearance;
  onClose: () => void;
}) {
  const { t } = useTranslation(messages);
  const paseo = usePaseo();
  const toast = useToast();
  const [bulkBusy, setBulkBusy] = useState(false);

  const older30dRefs = useWorkspaces(
    useMemo(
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
    ),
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
        toast.show(t("toastBulkArchived", { count: archivedCount }), { variant: "success" });
        onClose();
      } finally {
        setBulkBusy(false);
      }
    },
    [bulkBusy, paseo, toast, t, onClose],
  );

  return (
    <Modal
      title={t("bulkModalTitle")}
      open
      onOpenChange={(open) => {
        if (!open && !bulkBusy) onClose();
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
            onPress={onClose}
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
  );
});

// ---------------------------------------------------------------------------
// NewAgentModal: quickly spawn a new child agent inside a parent workspace.
// Mounted only when open so zero provider queries run during normal sidebar use.
// ---------------------------------------------------------------------------
interface ProviderModelOption {
  readonly id: string;
  readonly label: string;
  readonly isDefault?: boolean;
}

interface ProviderChoice {
  readonly provider: string;
  readonly label: string;
  readonly models: readonly ProviderModelOption[];
}

function pickDefaultModelId(
  models: readonly ProviderModelOption[],
  preferredModelId?: string | null,
): string {
  if (preferredModelId && models.some((m) => m.id === preferredModelId)) {
    return preferredModelId;
  }
  const def = models.find((m) => m.isDefault);
  return def?.id ?? models[0]?.id ?? "";
}

const NewAgentModal = memo(function NewAgentModal({
  workspace,
  pickerDataStore,
  workspaceLayout,
  theme,
  onCreated,
  onClose,
}: {
  workspace: PluginWorkspaceSnapshot;
  pickerDataStore: PickerDataStore;
  workspaceLayout: (id: string) => PluginWorkspaceLayout;
  theme: PluginTheme;
  onCreated: (ref: AgentRef) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(messages);
  const paseo = usePaseo();
  const toast = useToast();
  const live = pickerDataStore.get();
  const appearance = live?.appearance;
  const hostLabel = live?.hostLabelById.get(workspace.hostId) ?? workspace.hostId;
  const latestRef = live?.visibleByWorkspace.get(workspace.ref.key)?.[0];
  const latestAgent = useAgent(latestRef ?? "");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [providers, setProviders] = useState<readonly ProviderChoice[]>([]);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const [creating, setCreating] = useState(false);

  const preferredRef = useRef<{ provider: string | null; model: string | null }>({
    provider: null,
    model: null,
  });
  if (latestAgent) {
    const raw = latestAgent.provider || "";
    const slash = raw.indexOf("/");
    preferredRef.current = {
      provider: slash > 0 ? raw.slice(0, slash) : raw || null,
      model: latestAgent.model || (slash > 0 ? raw.slice(slash + 1) : null),
    };
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    (async () => {
      try {
        let hostClient = paseo;
        if (typeof getPaseoClient === "function") {
          try {
            hostClient = getPaseoClient(workspace.hostId) as typeof paseo;
          } catch {
            hostClient = paseo;
          }
        }
        const cwd = workspace.directory || undefined;
        const snap = await hostClient.providers.snapshot(cwd ? { cwd } : undefined);
        const rawEntries = snap.entries?.length
          ? snap.entries
          : (snap.compactSnapshot?.entries ?? []);

        const choices: ProviderChoice[] = [];
        for (const entry of rawEntries) {
          if (entry.enabled === false || entry.status === "unavailable" || entry.status === "error") {
            continue;
          }
          let rawModels = (entry.models ?? []).filter((m) => m.isSelectable !== false);
          if (rawModels.length === 0 && entry.status === "ready") {
            try {
              const res = await hostClient.providers.listModels(entry.provider, cwd ? { cwd } : undefined);
              rawModels = (res.models ?? []).filter((m) => m.isSelectable !== false);
            } catch {
              /* ignore model fallback errors */
            }
          }
          if (rawModels.length === 0) continue;

          let visibleModels = rawModels;
          if (entry.shownModels?.length) {
            const shown = new Set(entry.shownModels);
            const filtered = rawModels.filter((m) => shown.has(m.id));
            if (filtered.length > 0) visibleModels = filtered;
          } else {
            const nonLegacy = rawModels.filter((m) => !m.legacy);
            if (nonLegacy.length > 0) visibleModels = nonLegacy;
          }

          choices.push({
            provider: entry.provider,
            label: entry.label || entry.provider,
            models: visibleModels.map((m) => ({
              id: m.id,
              label: m.label || m.id,
              isDefault: m.isDefault,
            })),
          });
        }

        if (cancelled) return;
        setProviders(choices);
        const pref = preferredRef.current;
        const initialProvider =
          (pref.provider && choices.find((c) => c.provider === pref.provider)) || choices[0];
        if (initialProvider) {
          setSelectedProvider(initialProvider.provider);
          setSelectedModel(
            pickDefaultModelId(
              initialProvider.models,
              initialProvider.provider === pref.provider ? pref.model : null,
            ),
          );
        } else {
          setSelectedProvider("");
          setSelectedModel("");
        }
      } catch (err) {
        if (!cancelled) setLoadError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [paseo, workspace.hostId, workspace.directory]);

  const currentProvider = useMemo(
    () => providers.find((p) => p.provider === selectedProvider) ?? providers[0] ?? null,
    [providers, selectedProvider],
  );

  const handleSelectProvider = (choice: ProviderChoice) => {
    setSelectedProvider(choice.provider);
    setSelectedModel(pickDefaultModelId(choice.models));
  };

  const handleCreate = async () => {
    if (creating || !currentProvider || !selectedModel) return;
    setCreating(true);
    try {
      const cleanedTitle = titleInput.trim();
      const cleanedPrompt = promptInput.trim();
      const created = await paseo.workspaces.ref(workspace.ref).agents.create({
        config: { provider: `${currentProvider.provider}/${selectedModel}` },
        ...(cleanedTitle ? { title: cleanedTitle } : {}),
        ...(cleanedPrompt ? { prompt: cleanedPrompt } : {}),
      });
      const agentRef: AgentRef = {
        kind: "agent",
        key: JSON.stringify([workspace.hostId, created.id]),
        hostId: workspace.hostId,
        id: created.id,
      };
      try {
        if (paseo.agents.ref(created.id).address.serverId === workspace.hostId) {
          workspaceLayout(workspace.id).open({
            panelId: "paseo/agent",
            params: { agentId: created.id },
          });
        }
      } catch {
        /* remote or unavailable layout */
      }
      toast.show(t("toastChatCreated"), { variant: "success" });
      onCreated(agentRef);
    } catch (err) {
      toast.error(t("toastError", { error: getErrorMessage(err) }));
    } finally {
      setCreating(false);
    }
  };

  const fontFamily = appearance?.fontFamily;
  const canCreate = !loading && !creating && Boolean(currentProvider && selectedModel);

  return (
    <Modal
      title={t("newChatModalTitle")}
      open
      onOpenChange={(open) => {
        if (!open && !creating) onClose();
      }}
    >
      <Modal.Content>
        <View style={{ gap: 13 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 12,
              fontFamily,
              color: theme.colors.foregroundMuted,
            }}
          >
            {[getWorkspaceDisplayTitle(workspace), hostLabel, workspace.projectDisplayName]
              .filter(Boolean)
              .join(" · ")}
          </Text>

          {loading ? (
            <View style={{ paddingVertical: 14, alignItems: "center" }}>
              <Text style={{ fontSize: 12.5, fontFamily, color: theme.colors.foregroundMuted }}>
                {t("newChatLoadingProviders")}
              </Text>
            </View>
          ) : loadError ? (
            <Text style={{ fontSize: 12.5, fontFamily, color: theme.colors.statusDanger }}>
              {loadError}
            </Text>
          ) : providers.length === 0 ? (
            <Text style={{ fontSize: 12.5, fontFamily, color: theme.colors.foregroundMuted }}>
              {t("newChatNoProviders")}
            </Text>
          ) : (
            <>
              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "500",
                    fontFamily,
                    color: theme.colors.foreground,
                    opacity: 0.85,
                  }}
                >
                  {t("newChatProviderLabel")}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {providers.map((choice) => {
                    const active = choice.provider === currentProvider?.provider;
                    return (
                      <Pressable
                        key={choice.provider}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => handleSelectProvider(choice)}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: active ? theme.colors.foregroundMuted : theme.colors.border,
                          backgroundColor: active
                            ? withAlpha(theme.colors.foreground, 0.1, theme.colors.surface2)
                            : theme.colors.surface1,
                        }}
                      >
                        {typeof ProviderIcon === "function" ? (
                          <ProviderIcon
                            provider={choice.provider}
                            hostId={workspace.hostId}
                            size={14}
                          />
                        ) : (
                          <Icon name="Bot" size={14} color={theme.colors.foregroundMuted} />
                        )}
                        <Text
                          style={{
                            fontSize: 12.5,
                            fontWeight: active ? "600" : "400",
                            fontFamily,
                            color: active ? theme.colors.foreground : theme.colors.foregroundMuted,
                          }}
                        >
                          {choice.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {currentProvider ? (
                <View style={{ gap: 6 }}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "500",
                      fontFamily,
                      color: theme.colors.foreground,
                      opacity: 0.85,
                    }}
                  >
                    {t("newChatModelLabel")}
                  </Text>
                  <ScrollView
                    nestedScrollEnabled
                    style={{ maxHeight: 132 }}
                    showsVerticalScrollIndicator={false}
                  >
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      {currentProvider.models.map((m) => {
                        const active = m.id === selectedModel;
                        return (
                          <Pressable
                            key={m.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => setSelectedModel(m.id)}
                            style={{
                              paddingHorizontal: 9,
                              paddingVertical: 5,
                              borderRadius: 7,
                              borderWidth: 1,
                              borderColor: active
                                ? theme.colors.foregroundMuted
                                : theme.colors.border,
                              backgroundColor: active
                                ? withAlpha(theme.colors.foreground, 0.1, theme.colors.surface2)
                                : "transparent",
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: active ? "600" : "400",
                                fontFamily,
                                color: active
                                  ? theme.colors.foreground
                                  : theme.colors.foregroundMuted,
                              }}
                            >
                              {m.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>
              ) : null}

              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "500",
                    fontFamily,
                    color: theme.colors.foreground,
                    opacity: 0.85,
                  }}
                >
                  {t("newChatTitleLabel")}
                </Text>
                <TextInput
                  value={titleInput}
                  onChangeText={setTitleInput}
                  placeholder={t("newChatTitlePlaceholder")}
                  placeholderTextColor={theme.colors.foregroundMuted}
                  style={{
                    height: 35,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    paddingHorizontal: 10,
                    fontSize: 12.5,
                    fontFamily,
                    color: theme.colors.foreground,
                    backgroundColor: theme.colors.surface1,
                    ...WEB_INPUT_RESET,
                  }}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "500",
                    fontFamily,
                    color: theme.colors.foreground,
                    opacity: 0.85,
                  }}
                >
                  {t("newChatPromptLabel")}
                </Text>
                <TextInput
                  value={promptInput}
                  onChangeText={setPromptInput}
                  onSubmitEditing={() => {
                    if (canCreate) void handleCreate();
                  }}
                  multiline
                  placeholder={t("newChatPromptPlaceholder")}
                  placeholderTextColor={theme.colors.foregroundMuted}
                  style={{
                    minHeight: 62,
                    maxHeight: 120,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12.5,
                    fontFamily,
                    color: theme.colors.foreground,
                    backgroundColor: theme.colors.surface1,
                    textAlignVertical: "top",
                    ...WEB_INPUT_RESET,
                  }}
                />
              </View>
            </>
          )}

          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 2 }}>
            <Pressable
              disabled={creating}
              onPress={onClose}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: theme.colors.border,
                opacity: creating ? 0.5 : 1,
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontFamily,
                  color: theme.colors.foregroundMuted,
                }}
              >
                {t("cancel")}
              </Text>
            </Pressable>

            <Pressable
              disabled={!canCreate}
              onPress={() => {
                void handleCreate();
              }}
              style={{
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: theme.colors.accent,
                opacity: canCreate ? 1 : 0.5,
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: "600",
                  fontFamily,
                  color: theme.colors.accentForeground,
                }}
              >
                {creating ? t("newChatCreating") : t("newChatCreate")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal.Content>
    </Modal>
  );
});

// ---------------------------------------------------------------------------
// Main list row union + MemoizedMainList
// ---------------------------------------------------------------------------
type MainListRow =
  | { kind: "recent-header"; key: string; count: number; isCollapsed: boolean }
  | {
      kind: "recent-chat";
      key: string;
      agentRef: AgentRef;
      workspaceRef: WorkspaceRef;
      host: string;
      hasLayout: boolean;
      spacerAfter: boolean;
    }
  | { kind: "bucket"; key: string; bucketKey: WorkspaceBucketKey; count: number; isCollapsed: boolean }
  | {
      kind: "project";
      key: string;
      groupKey: string;
      rawProjKey: string;
      projRef: ProjectRef | undefined;
      fallbackTitle: string;
      count: number;
      running: number;
      pending: number;
      projHostLabel: string;
      isCollapsed: boolean;
    }
  | { kind: "workspace"; key: string; ref: WorkspaceRef; spacerAfter: boolean; isExpanded: boolean }
  | {
      kind: "inline-chat";
      key: string;
      workspaceRef: WorkspaceRef;
      agentRef: AgentRef;
      host: string;
      hasLayout: boolean;
      isDrawerFirst: boolean;
      isLastChat: boolean;
      isDrawerLast: boolean;
      spacerAfter: boolean;
    }
  | { kind: "inline-more"; key: string; workspaceRef: WorkspaceRef; totalCount: number; spacerAfter: boolean }
  | { kind: "more"; key: string; groupKey: string; full: boolean; remaining: number };

const keyExtractorMain = (item: MainListRow) => item.key;

const MemoizedMainList = memo(function MemoizedMainList({
  data,
  renderItem,
  compact,
  emptyText,
  metaFontSize,
  fontFamily,
  mutedColor,
  metaOpacity,
}: {
  data: readonly MainListRow[];
  renderItem: (info: { item: MainListRow }) => React.ReactElement | null;
  compact: boolean;
  emptyText: string;
  metaFontSize: number;
  fontFamily: string | undefined;
  mutedColor: string;
  metaOpacity: number;
}) {
  const emptyEl = useMemo(
    () => (
      <View style={S.emptyBox}>
        <Text
          style={{
            fontSize: metaFontSize + 0.5,
            fontFamily,
            color: mutedColor,
            opacity: metaOpacity,
          }}
        >
          {emptyText}
        </Text>
      </View>
    ),
    [emptyText, metaFontSize, fontFamily, mutedColor, metaOpacity],
  );

  return (
    <FlatList
      data={data as MainListRow[]}
      keyExtractor={keyExtractorMain}
      renderItem={renderItem}
      style={S.flex1}
      contentContainerStyle={S.listContent}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={compact ? 11 : 14}
      maxToRenderPerBatch={8}
      windowSize={3}
      ListEmptyComponent={emptyEl}
    />
  );
});

// ---------------------------------------------------------------------------
// SidebarListShell: owns groupMode, query, label filter, tree state, workspace buckets, modals.
// Does NOT run the 300+ agent collection queries!
// ---------------------------------------------------------------------------
interface SidebarListShellProps {
  theme: PluginTheme;
  compact: boolean;
  appearance: ResolvedAppearance;
  tokens: SidebarThemeTokens;
  appearanceSettingsValues: AppearanceSettings;
  updateAppearanceField: <K extends keyof AppearanceSettings>(
    key: K,
    value: AppearanceSettings[K],
  ) => Promise<void>;
  nowMs: number;
  hosts: ReturnType<typeof useHosts>;
  hostLabelById: ReadonlyMap<string, string>;
  selectedHostId: string | null;
  onSelectHostId: (next: string | null) => void;
  availableLabels: readonly string[];
  projectRefs: readonly ProjectRef[];
  projectRefByKey: ReadonlyMap<string, ProjectRef>;
  visibleByWorkspace: ReadonlyMap<string, readonly AgentRef[]>;
  prioritizedByWorkspace: ReadonlyMap<string, readonly AgentRef[]>;
  orderedTopChats: readonly { agentRef: AgentRef; workspaceKey: string }[];
  layouts: ReadonlyMap<string, PluginWorkspaceLayout>;
  permissionWorkspaceKeys: ReadonlySet<string>;
  selectionStore: SelectionStore;
  treeBridgeRef: MutableRefObject<SidebarTreeBridge | null>;
  onOpenWorkspace: (ref: WorkspaceRef) => void;
  onOpenAgent: (ref: AgentRef) => void;
  onOpenProject: (ref: ProjectRef) => void;
  onOpenPicker: (target: ChatTarget) => void;
  onNewChat: (ws: PluginWorkspaceSnapshot) => void;
  onSelectDefault: () => void;
}

const SidebarListShell = memo(function SidebarListShell({
  theme,
  compact,
  appearance,
  tokens,
  appearanceSettingsValues,
  updateAppearanceField,
  nowMs,
  hosts,
  hostLabelById,
  selectedHostId,
  onSelectHostId,
  availableLabels,
  projectRefs,
  projectRefByKey,
  visibleByWorkspace,
  prioritizedByWorkspace,
  orderedTopChats,
  layouts,
  permissionWorkspaceKeys,
  selectionStore,
  treeBridgeRef,
  onOpenWorkspace,
  onOpenAgent,
  onOpenProject,
  onOpenPicker,
  onNewChat,
  onSelectDefault,
}: SidebarListShellProps) {
  const { t } = useTranslation(messages);
  const paseo = usePaseo();
  const toast = useToast();
  const timeBasis = appearanceSettingsValues.timeBasis;
  const projectLimit = Number(appearanceSettingsValues.projectLimit);
  const recentChatsLimit = Number(appearanceSettingsValues.recentChatsLimit);
  const workspaceChatLimit = Number(appearanceSettingsValues.workspaceChatLimit);

  const [groupMode, setGroupMode] = useState<SidebarGroupMode>(appearanceSettingsValues.groupMode);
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
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editingWs, setEditingWs] = useState<PluginWorkspaceSnapshot | null>(null);
  const [touchMenuWs, setTouchMenuWs] = useState<PluginWorkspaceSnapshot | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<PluginWorkspaceSnapshot | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [appearanceModalOpen, setAppearanceModalOpen] = useState(false);
  const [newWsModalOpen, setNewWsModalOpen] = useState(false);
  const [searchMatches, setSearchMatches] = useState<ReadonlyMap<string, readonly AgentRef[]>>(EMPTY_MATCHES);

  const tree = useSidebarTree(appearanceSettingsValues, groupMode);
  const treeRef = useRef(tree);
  treeRef.current = tree;

  // Expose tree.follow to ActiveTreeFollower synchronously.
  treeBridgeRef.current = useMemo(() => ({ follow: tree.follow }), [tree.follow]);

  useEffect(() => {
    if (selectedLabel && !availableLabels.includes(selectedLabel)) {
      setSelectedLabel(null);
    }
  }, [selectedLabel, availableLabels]);

  const normalizedQuery = query.trim().toLowerCase();
  const matches = normalizedQuery ? searchMatches : EMPTY_MATCHES;

  const handleSearchMatches = useCallback((next: ReadonlyMap<string, readonly AgentRef[]>) => {
    setSearchMatches((prev) => (sameMatchesMap(prev, next) ? prev : next));
  }, []);

  const bucketWhere = useCallback(
    (ws: PluginWorkspaceSnapshot) => {
      if (ws.background || ws.archivingAt) return false;
      if (selectedLabel && !ws.labels.includes(selectedLabel)) return false;
      if (normalizedQuery) {
        const hostLabel = hostLabelById.get(ws.hostId) ?? ws.hostId;
        if (!matches.has(ws.ref.key) && !matchesWorkspaceQuery(ws, hostLabel, normalizedQuery)) {
          return false;
        }
      }
      return true;
    },
    [selectedLabel, normalizedQuery, hostLabelById, matches],
  );

  const bucketQuery = useMemo(
    () => ({
      ...(selectedHostId ? { hosts: [selectedHostId] } : {}),
      where: bucketWhere,
      orderBy: (a: PluginWorkspaceSnapshot, b: PluginWorkspaceSnapshot) => {
        if (groupMode === "project" && Boolean(a.pinnedAt) !== Boolean(b.pinnedAt)) {
          return a.pinnedAt ? -1 : 1;
        }
        return compareWorkspaces(a, b, timeBasis);
      },
      groupBy: (ws: PluginWorkspaceSnapshot) => {
        if (groupMode === "project") {
          return { key: `proj:${ws.project.key}`, title: ws.projectDisplayName };
        }
        return classifyWorkspaceBucket(ws, nowMs, timeBasis);
      },
    }),
    [selectedHostId, bucketWhere, groupMode, nowMs, timeBasis],
  );

  const statuses = useWorkspaces(
    useMemo(() => {
      if (groupMode !== "project") {
        return { hosts: [] as string[], groupBy: (ws: PluginWorkspaceSnapshot) => ws.project.key };
      }
      return {
        ...(selectedHostId ? { hosts: [selectedHostId] } : {}),
        where: (ws: PluginWorkspaceSnapshot) => bucketWhere(ws) && isLiveIndicator(ws.indicator),
        groupBy: (ws: PluginWorkspaceSnapshot) =>
          `${ws.indicator === "running" ? "running" : "pending"}:${ws.project.key}`,
      };
    }, [groupMode, selectedHostId, bucketWhere]),
  );
  const counts = useMemo<ReadonlyMap<string, number>>(
    () => (statuses.length ? new Map(statuses.map((g) => [g.key, g.items.length])) : EMPTY_COUNTS),
    [statuses],
  );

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

  const olderAllRefs = bucketsByKey.get("older") ?? [];

  const workspaceStrings = useStableWorkspaceStrings(t);
  const agentRowStrings = useStableAgentStrings(t, "");
  const agentRowStringsRef = useRef(agentRowStrings);
  agentRowStringsRef.current = agentRowStrings;
  const layoutsRef = useRef(layouts);
  layoutsRef.current = layouts;
  const searchContextRef = useRef({ query, matches });
  searchContextRef.current = { query, matches };

  const handleOpenChats = useCallback(
    (ref: WorkspaceRef, x: number, y: number) => {
      const currentSearch = searchContextRef.current;
      onOpenPicker({
        ref,
        x,
        y,
        search: currentSearch.matches.has(ref.key) ? currentSearch.query.trim() : "",
      });
    },
    [onOpenPicker],
  );

  const handleToggleWorkspaceChats = useCallback((wsKey: string) => {
    treeRef.current.toggleWorkspace(wsKey);
  }, []);

  const handleToggleProject = useCallback((groupKey: string) => {
    treeRef.current.toggleProject(groupKey);
  }, []);

  const handleCloseInlineChatTab = useCallback(
    (wsKey: string, ref: AgentRef) => {
      const wsLayout = layoutsRef.current.get(wsKey);
      if (!wsLayout) return;
      try {
        const tabId = agentTabs(wsLayout)?.get(ref.id);
        if (tabId) wsLayout.close(tabId);
        else toast.error(agentRowStringsRef.current.noChatLayout);
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    },
    [toast],
  );

  const closeHandlersCacheRef = useRef<Map<string, (ref: AgentRef) => void>>(new Map());
  const getCloseTabHandler = useCallback(
    (wsKey: string, hasLayout: boolean) => {
      if (!hasLayout) return undefined;
      let fn = closeHandlersCacheRef.current.get(wsKey);
      if (!fn) {
        fn = (ref: AgentRef) => handleCloseInlineChatTab(wsKey, ref);
        closeHandlersCacheRef.current.set(wsKey, fn);
      }
      return fn;
    },
    [handleCloseInlineChatTab],
  );

  const handleTogglePinAgentInline = useCallback(
    async (agentRef: AgentRef, currentlyPinned: boolean) => {
      try {
        await paseo.agents.ref(agentRef).setMetadata({
          [AGENT_PINNED_META_KEY]: currentlyPinned ? null : new Date().toISOString(),
        });
        toast.show(
          currentlyPinned
            ? agentRowStringsRef.current.toastChatUnpinned
            : agentRowStringsRef.current.toastChatPinned,
          { variant: "success" },
        );
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    },
    [paseo, toast],
  );

  const handleCheckRemoteArchiveInline = useCallback(
    (agentRef: AgentRef): boolean => {
      try {
        const localId = paseo.agents.ref(agentRef.id).address.serverId;
        if (!localId || localId === agentRef.hostId) {
          toast.error(agentRowStringsRef.current.noChatLayout);
          return false;
        }
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err));
        return false;
      }
    },
    [paseo, toast],
  );

  const handleArchiveAgentInline = useCallback(
    async (agentRef: AgentRef): Promise<boolean> => {
      try {
        await paseo.agents.ref(agentRef).archive();
        toast.show(agentRowStringsRef.current.toastChatArchived, { variant: "info" });
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err));
        return false;
      }
    },
    [paseo, toast],
  );

  const handleOpenProjectFromModal = useCallback(
    (ref: ProjectRef) => {
      setNewWsModalOpen(false);
      onOpenProject(ref);
    },
    [onOpenProject],
  );

  const handleToggleFilters = useCallback(() => {
    setFiltersOpen((prev) => !prev);
  }, []);

  const handleTogglePin = useCallback(
    async (ws: PluginWorkspaceSnapshot) => {
      try {
        const nextPinned = !ws.pinnedAt;
        await paseo.workspaces.ref(ws.ref).setPinned(nextPinned);
        toast.show(nextPinned ? t("toastPinned") : t("toastUnpinned"), { variant: "success" });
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

  const showHostChip = hosts.length > 1 || selectedHostId !== null;
  const hasFilters = Boolean(normalizedQuery || selectedHostId || selectedLabel);
  const totalVisible = bucketGroups.reduce((sum, g) => sum + g.items.length, 0);
  const filterActive = Boolean(filtersOpen || selectedHostId || selectedLabel);

  const pillStyle = (selected: boolean): ViewStyle => ({
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: selected ? tokens.pillSelectedBorder : tokens.softBorder,
    backgroundColor: selected ? tokens.pillSelectedBg : "transparent",
    flexShrink: 0,
  });

  const activeCollapsedBuckets = tree.collapsedBuckets;
  const activeExpandedWorkspaces = tree.workspaces;
  const activeExpandedProjects = groupMode === "project" ? tree.projects : null;
  const activeFullProjects = groupMode === "project" ? tree.full : null;

  const visibleWorkspaceByKey = useMemo(() => {
    const map = new Map<string, WorkspaceRef>();
    for (const g of bucketGroups) {
      for (const ref of g.items) {
        map.set(ref.key, ref);
      }
    }
    return map;
  }, [bucketGroups]);

  const topRecentChats = useMemo(() => {
    if (recentChatsLimit <= 0 || visibleWorkspaceByKey.size === 0) return [];
    const out: Array<{ agentRef: AgentRef; workspaceRef: WorkspaceRef; host: string; hasLayout: boolean }> = [];
    for (const entry of orderedTopChats) {
      const wsRef = visibleWorkspaceByKey.get(entry.workspaceKey);
      if (!wsRef) continue;
      if (normalizedQuery) {
        const wsMatches = matches.get(entry.workspaceKey);
        if (wsMatches && !wsMatches.some((m) => m.key === entry.agentRef.key)) continue;
      }
      out.push({
        agentRef: entry.agentRef,
        workspaceRef: wsRef,
        host: hostLabelById.get(entry.agentRef.hostId) ?? entry.agentRef.hostId,
        hasLayout: layouts.has(entry.workspaceKey),
      });
      if (out.length >= recentChatsLimit) break;
    }
    return out;
  }, [recentChatsLimit, visibleWorkspaceByKey, orderedTopChats, normalizedQuery, matches, hostLabelById, layouts]);

  const mainRows = useMemo<MainListRow[]>(() => {
    const out: MainListRow[] = [];
    if (totalVisible === 0) return out;

    const expandedSet = new Set(activeExpandedWorkspaces);

    const pushWorkspaceAndChats = (ref: WorkspaceRef, isLastInSection: boolean) => {
      const found = matches.get(ref.key);
      const prioritized = prioritizedByWorkspace.get(ref.key) ?? visibleByWorkspace.get(ref.key) ?? EMPTY_AGENTS;
      let chats: readonly AgentRef[] = prioritized;
      if (found) {
        const foundSet = new Set(found.map((a) => a.key));
        const orderedFound = prioritized.filter((a) => foundSet.has(a.key));
        chats = orderedFound.length ? orderedFound : found;
      }
      const totalCount = visibleByWorkspace.get(ref.key)?.length ?? chats.length;
      const isExpanded = expandedSet.has(ref.key) && chats.length > 0;

      out.push({
        kind: "workspace",
        key: ref.key,
        ref,
        spacerAfter: !isExpanded && isLastInSection,
        isExpanded,
      });

      if (!isExpanded) return;

      const preview = chats.slice(0, workspaceChatLimit);
      const hasMoreChats = totalCount > preview.length;
      const host = hostLabelById.get(ref.hostId) ?? ref.hostId;
      const hasLayout = layouts.has(ref.key);
      for (let j = 0; j < preview.length; j += 1) {
        const isLastPreview = j === preview.length - 1;
        out.push({
          kind: "inline-chat",
          key: `inline:${ref.key}:${preview[j].key}`,
          workspaceRef: ref,
          agentRef: preview[j],
          host,
          hasLayout,
          isDrawerFirst: j === 0,
          isLastChat: isLastPreview,
          isDrawerLast: !hasMoreChats && isLastPreview,
          spacerAfter: !hasMoreChats && isLastPreview && isLastInSection,
        });
      }
      if (hasMoreChats) {
        out.push({
          kind: "inline-more",
          key: `inline-more:${ref.key}`,
          workspaceRef: ref,
          totalCount,
          spacerAfter: isLastInSection,
        });
      }
    };

    if (topRecentChats.length > 0) {
      const recentCollapsed = !normalizedQuery && activeCollapsedBuckets.includes("recentChats");
      out.push({
        kind: "recent-header",
        key: "header:recentChats",
        count: topRecentChats.length,
        isCollapsed: recentCollapsed,
      });
      if (!recentCollapsed) {
        for (let i = 0; i < topRecentChats.length; i += 1) {
          const item = topRecentChats[i];
          out.push({
            kind: "recent-chat",
            key: `recent:${item.agentRef.key}`,
            agentRef: item.agentRef,
            workspaceRef: item.workspaceRef,
            host: item.host,
            hasLayout: item.hasLayout,
            spacerAfter: i === topRecentChats.length - 1,
          });
        }
      }
    }

    if (groupMode === "time") {
      for (const bucketKey of BUCKET_ORDER) {
        const refs = bucketsByKey.get(bucketKey);
        if (!refs || refs.length === 0) continue;
        const isCollapsed = !normalizedQuery && activeCollapsedBuckets.includes(bucketKey);
        out.push({
          kind: "bucket",
          key: `bucket:${bucketKey}`,
          bucketKey,
          count: refs.length,
          isCollapsed,
        });
        if (!isCollapsed) {
          for (let i = 0; i < refs.length; i += 1) {
            pushWorkspaceAndChats(refs[i], i === refs.length - 1);
          }
        }
      }
      return out;
    }
    for (const group of projectGroups) {
      const rawProjKey = group.key.slice("proj:".length);
      const projRef = projectRefByKey.get(rawProjKey);
      const isCollapsed = !normalizedQuery && !activeExpandedProjects?.includes(group.key);
      const full = Boolean(activeFullProjects?.includes(group.key));
      const rows = full || normalizedQuery ? group.items : group.items.slice(0, projectLimit);
      const hasMore = !isCollapsed && !normalizedQuery && group.items.length > projectLimit;
      const firstWsHostId = group.items[0]?.hostId ?? projRef?.hostId ?? "";
      const projHostLabel = hostLabelById.get(firstWsHostId) ?? firstWsHostId;
      out.push({
        kind: "project",
        key: `header:${group.key}`,
        groupKey: group.key,
        rawProjKey,
        projRef,
        fallbackTitle: group.title ?? rawProjKey,
        count: group.items.length,
        running: counts.get(`running:${rawProjKey}`) ?? 0,
        pending: counts.get(`pending:${rawProjKey}`) ?? 0,
        projHostLabel,
        isCollapsed,
      });
      if (!isCollapsed) {
        for (let i = 0; i < rows.length; i += 1) {
          pushWorkspaceAndChats(rows[i], !hasMore && i === rows.length - 1);
        }
        if (hasMore) {
          out.push({
            kind: "more",
            key: `more:${group.key}`,
            groupKey: group.key,
            full,
            remaining: group.items.length - projectLimit,
          });
        }
      }
    }
    return out;
  }, [
    totalVisible,
    topRecentChats,
    groupMode,
    bucketsByKey,
    normalizedQuery,
    activeCollapsedBuckets,
    activeExpandedWorkspaces,
    activeExpandedProjects,
    activeFullProjects,
    projectGroups,
    projectRefByKey,
    projectLimit,
    workspaceChatLimit,
    matches,
    prioritizedByWorkspace,
    visibleByWorkspace,
    layouts,
    hostLabelById,
    counts,
  ]);

  const bucketTitles = useMemo<Record<WorkspaceBucketKey, string>>(
    () => ({
      live: t("secLive"),
      pinned: t("secPinned"),
      today: t("secToday"),
      week: t("secWeek"),
      older: t("secOlder"),
    }),
    [t],
  );
  const topRecentChatsTitle = t("topRecentChats");
  const bulkArchiveLabel = t("bulkArchive");
  const showLessLabel = t("showLess");
  const tRef = useRef(t);
  tRef.current = t;
  const inlineRowHeight = compact ? 40 : appearance.subRowHeight + 4;
  const drawerRailLeft = appearance.rowPaddingHorizontal + 4;

  const renderMainItem = useCallback(
    ({ item }: { item: MainListRow }) => {
      if (item.kind === "recent-header") {
        return (
          <View>
            <Pressable
              onPress={() => treeRef.current.toggleBucket("recentChats")}
              style={S.bucketRow}
            >
              <View style={S.rowCenterGap5}>
                <Icon
                  name={item.isCollapsed ? "ChevronRight" : "ChevronDown"}
                  size={11}
                  color={theme.colors.foregroundMuted}
                />
                <Icon name="MessageSquare" size={11} color={theme.colors.foregroundMuted} />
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
                  {topRecentChatsTitle} · {item.count}
                </Text>
              </View>
            </Pressable>
            {item.isCollapsed ? (
              <View style={[S.recentSectionDivider, { backgroundColor: tokens.softBorder }]} />
            ) : null}
          </View>
        );
      }
      if (item.kind === "recent-chat") {
        return (
          <RecentChatRow
            agentRef={item.agentRef}
            workspaceRef={item.workspaceRef}
            host={item.host}
            showHostChip={showHostChip}
            compact={compact}
            spacerAfter={item.spacerAfter}
            selectionStore={selectionStore}
            nowMs={nowMs}
            theme={theme}
            tokens={tokens}
            strings={agentRowStrings}
            onSelect={onOpenAgent}
            onCloseTab={getCloseTabHandler(item.workspaceRef.key, item.hasLayout)}
            onTogglePin={handleTogglePinAgentInline}
            onCheckRemoteArchive={handleCheckRemoteArchiveInline}
            onArchiveAgent={handleArchiveAgentInline}
          />
        );
      }
      if (item.kind === "inline-chat") {
        return (
          <AgentSubRow
            agentRef={item.agentRef}
            selectionStore={selectionStore}
            compact={compact}
            indented
            isDrawerFirst={item.isDrawerFirst}
            isLastChat={item.isLastChat}
            isDrawerLast={item.isDrawerLast}
            drawerMarginHorizontal={appearance.rowMarginHorizontal}
            drawerRailLeft={drawerRailLeft}
            spacerAfter={item.spacerAfter}
            warningHost={item.host}
            rowHeight={inlineRowHeight}
            nowMs={nowMs}
            theme={theme}
            tokens={tokens}
            strings={agentRowStrings}
            onSelect={onOpenAgent}
            onCloseTab={getCloseTabHandler(item.workspaceRef.key, item.hasLayout)}
            onTogglePin={handleTogglePinAgentInline}
            onCheckRemoteArchive={handleCheckRemoteArchiveInline}
            onArchiveAgent={handleArchiveAgentInline}
          />
        );
      }
      if (item.kind === "inline-more") {
        return (
          <InlineMoreChatsRow
            workspaceRef={item.workspaceRef}
            label={tRef.current("moreChats", { count: item.totalCount })}
            compact={compact}
            drawerMarginHorizontal={appearance.rowMarginHorizontal}
            drawerRailLeft={drawerRailLeft}
            spacerAfter={item.spacerAfter}
            theme={theme}
            tokens={tokens}
            onOpenChats={handleOpenChats}
          />
        );
      }
      if (item.kind === "workspace") {
        const ref = item.ref;
        const found = matches.get(ref.key);
        const visible = visibleByWorkspace.get(ref.key);
        return (
          <WorkspaceRow
            key={ref.key}
            workspaceRef={ref}
            selectionStore={selectionStore}
            count={found?.length ?? visible?.length ?? 0}
            needsPermission={permissionWorkspaceKeys.has(ref.key)}
            isExpanded={item.isExpanded}
            host={hostLabelById.get(ref.hostId) ?? ref.hostId}
            showProject={groupMode === "time"}
            nowMs={nowMs}
            timeBasis={timeBasis}
            theme={theme}
            appearance={appearance}
            tokens={tokens}
            compact={compact}
            spacerAfter={item.spacerAfter}
            strings={workspaceStrings}
            onOpenWorkspace={onOpenWorkspace}
            onNewChat={onNewChat}
            onTogglePin={handleTogglePin}
            onEdit={setEditingWs}
            onArchive={handleArchive}
            onActions={setTouchMenuWs}
            onToggleChats={handleToggleWorkspaceChats}
          />
        );
      }
      if (item.kind === "bucket") {
        return (
          <View style={{ marginBottom: item.isCollapsed ? 8 : 0 }}>
            <Pressable
              onPress={() => treeRef.current.toggleBucket(item.bucketKey)}
              style={S.bucketRow}
            >
              <View style={S.rowCenterGap5}>
                <Icon
                  name={item.isCollapsed ? "ChevronRight" : "ChevronDown"}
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
                  {bucketTitles[item.bucketKey]} · {item.count}
                </Text>
              </View>
              {item.bucketKey === "older" && item.count > 0 ? (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation?.();
                    setBulkModalOpen(true);
                  }}
                  style={[S.bulkChip, { borderColor: tokens.softBorder }]}
                >
                  <Text
                    style={{
                      fontSize: appearance.sectionFontSize - 0.5,
                      fontFamily: appearance.fontFamily,
                      color: theme.colors.foregroundMuted,
                      opacity: appearance.metaOpacity,
                    }}
                  >
                    {bulkArchiveLabel}
                  </Text>
                </Pressable>
              ) : null}
            </Pressable>
          </View>
        );
      }
      if (item.kind === "project") {
        return (
          <View style={{ marginBottom: item.isCollapsed ? 8 : 0 }}>
            {item.projRef ? (
              <ProjectSectionHeader
                projectRef={item.projRef}
                fallbackTitle={item.fallbackTitle}
                count={item.count}
                running={item.running}
                pending={item.pending}
                hostLabel={item.projHostLabel}
                showHostChip={showHostChip}
                isCollapsed={item.isCollapsed}
                theme={theme}
                appearance={appearance}
                groupKey={item.groupKey}
                onToggle={handleToggleProject}
                onCreateWorkspace={handleOpenProjectFromModal}
              />
            ) : (
              <Pressable
                onPress={() => handleToggleProject(item.groupKey)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                  gap: 5,
                }}
              >
                <Icon
                  name={item.isCollapsed ? "ChevronRight" : "ChevronDown"}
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
                  {item.fallbackTitle} · {item.count}
                </Text>
              </Pressable>
            )}
          </View>
        );
      }
      return (
        <Pressable
          onPress={() => treeRef.current.toggleFull(item.groupKey)}
          style={S.moreRow}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: appearance.metaFontSize }}>
            {item.full ? showLessLabel : tRef.current("moreProjects", { count: item.remaining })}
          </Text>
        </Pressable>
      );
    },
    [
      matches,
      visibleByWorkspace,
      selectionStore,
      permissionWorkspaceKeys,
      hostLabelById,
      groupMode,
      nowMs,
      timeBasis,
      theme,
      appearance,
      tokens,
      compact,
      workspaceStrings,
      agentRowStrings,
      topRecentChatsTitle,
      inlineRowHeight,
      drawerRailLeft,
      onOpenWorkspace,
      onOpenAgent,
      onNewChat,
      handleTogglePin,
      handleArchive,
      handleOpenChats,
      handleToggleWorkspaceChats,
      getCloseTabHandler,
      handleTogglePinAgentInline,
      handleCheckRemoteArchiveInline,
      handleArchiveAgentInline,
      bucketTitles,
      bulkArchiveLabel,
      showHostChip,
      handleToggleProject,
      handleOpenProjectFromModal,
      showLessLabel,
    ],
  );

  const segmentedOptions = useMemo(
    () =>
      [
        { value: "time" as const, label: t("groupByTime"), icon: "Clock" },
        { value: "project" as const, label: t("groupByProject"), icon: "Folder" },
      ] as const,
    [t],
  );

  const closeBulkModal = useCallback(() => setBulkModalOpen(false), []);
  const closeNewWsModal = useCallback(() => setNewWsModalOpen(false), []);

  return (
    <View style={S.flex1Min0}>
      {normalizedQuery ? (
        <AgentSearchCollector
          normalizedQuery={normalizedQuery}
          visibleByWorkspace={visibleByWorkspace}
          onMatches={handleSearchMatches}
        />
      ) : null}

      <View style={[S.headerBox, { borderBottomColor: tokens.softBorder }]}>
        <View style={S.rowCenterGap2}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              marginLeft: 4,
              fontSize: 13,
              fontWeight: "600",
              letterSpacing: 0.1,
              color: theme.colors.foreground,
              opacity: appearance.titleActiveOpacity,
            }}
          >
            {t("workspaceList")}
          </Text>
          {!normalizedQuery && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("collapseAll")}
              style={S.iconBtn26}
              onPress={() => treeRef.current.collapse(groupMode === "time")}
            >
              <Icon name="ChevronsDownUp" size={14} color={theme.colors.foregroundMuted} />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("appearanceButton")}
            onPress={() => setAppearanceModalOpen(true)}
            style={S.iconBtn26}
          >
            <Icon name="SlidersHorizontal" size={14} color={theme.colors.foregroundMuted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("sidebarSwitchToDefault")}
            onPress={onSelectDefault}
            style={S.iconBtn26}
          >
            <Icon name="PanelLeft" size={14} color={theme.colors.foregroundMuted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("newWorkspace")}
            onPress={() => setNewWsModalOpen(true)}
            style={[S.iconBtn26, { marginLeft: 2, backgroundColor: tokens.newWsBg }]}
          >
            <Icon name="Plus" size={15} color={theme.colors.foreground} />
          </Pressable>
        </View>

        <SidebarSearchBar
          query={query}
          onChangeQuery={setQuery}
          compact={compact}
          hasFilterToggle={Boolean(
            hosts.length > 1 || availableLabels.length > 0 || selectedHostId || selectedLabel,
          )}
          filtersOpen={filtersOpen}
          filterActive={filterActive}
          onToggleFilters={handleToggleFilters}
          theme={theme}
          tokens={tokens}
          searchPlaceholder={t("searchPlaceholder")}
          clearLabel={t("clearChatSearch")}
          filtersLabel={t("filters")}
        />

        {filtersOpen && (
          <>
            {hosts.length > 1 ? (
              <ScrollView nestedScrollEnabled style={{ maxHeight: 62 }} showsVerticalScrollIndicator={false}>
                <View style={S.pillWrap}>
                  <Pressable onPress={() => onSelectHostId(null)} style={pillStyle(selectedHostId === null)}>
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
                    let onlineColor = theme.colors.foregroundMuted;
                    if (host.status === "online") {
                      onlineColor = theme.colors.statusSuccess;
                    } else if (host.status === "error") {
                      onlineColor = theme.colors.statusDanger;
                    }
                    return (
                      <Pressable
                        key={host.serverId}
                        onPress={() => onSelectHostId(selected ? null : host.serverId)}
                        style={pillStyle(selected)}
                      >
                        <View style={[S.hostDot, { backgroundColor: onlineColor }]} />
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

            {availableLabels.length > 0 ? (
              <ScrollView nestedScrollEnabled style={{ maxHeight: 58 }} showsVerticalScrollIndicator={false}>
                <View style={S.pillWrap}>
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
          </>
        )}

        <PaseoSegmentedControl<SidebarGroupMode>
          value={groupMode}
          onChange={handleGroupModeChange}
          theme={theme}
          appearance={appearance}
          options={segmentedOptions}
        />
      </View>

      <MemoizedMainList
        data={mainRows}
        renderItem={renderMainItem}
        compact={compact}
        emptyText={hasFilters ? t("emptyFiltered") : t("emptyAll")}
        metaFontSize={appearance.metaFontSize}
        fontFamily={appearance.fontFamily}
        mutedColor={theme.colors.foregroundMuted}
        metaOpacity={appearance.metaOpacity}
      />

      {newWsModalOpen ? (
        <NewWorkspaceModal
          projectRefs={projectRefs}
          hostLabelById={hostLabelById}
          showHostChip={showHostChip}
          theme={theme}
          appearance={appearance}
          onSelectProject={handleOpenProjectFromModal}
          onClose={closeNewWsModal}
        />
      ) : null}

      {appearanceModalOpen ? (
        <Modal
          title={t("appearanceButton")}
          open={appearanceModalOpen}
          onOpenChange={setAppearanceModalOpen}
        >
          <Modal.Content>
            <AppearanceSettingsControls theme={theme} />
          </Modal.Content>
        </Modal>
      ) : null}

      {editingWs ? (
        <EditWorkspaceModal
          workspace={editingWs}
          availableLabels={availableLabels}
          theme={theme}
          appearance={appearance}
          onClose={() => setEditingWs(null)}
          onSave={handleSaveEdit}
        />
      ) : null}

      {touchMenuWs ? (
        <Modal
          title={getWorkspaceDisplayTitle(touchMenuWs)}
          open
          onOpenChange={(open) => {
            if (!open) setTouchMenuWs(null);
          }}
        >
          <Modal.Content>
            <View style={{ gap: 8 }}>
              <Text style={{ color: theme.colors.foregroundMuted }}>
                {[
                  hostLabelById.get(touchMenuWs.hostId),
                  touchMenuWs.projectDisplayName,
                  ...touchMenuWs.labels,
                  formatRelativeTime(
                    getWorkspaceActivityMs(touchMenuWs, timeBasis),
                    nowMs,
                    t("justNow"),
                  ),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              <Pressable
                onPress={() => {
                  const wsTarget = touchMenuWs;
                  setTouchMenuWs(null);
                  onNewChat(wsTarget);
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
                <Icon name="Plus" size={15} color={theme.colors.foreground} />
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: "500",
                    fontFamily: appearance.fontFamily,
                    color: theme.colors.foreground,
                  }}
                >
                  {t("newChat")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const wsTarget = touchMenuWs;
                  setTouchMenuWs(null);
                  void handleTogglePin(wsTarget);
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
                  const wsTarget = touchMenuWs;
                  setTouchMenuWs(null);
                  setEditingWs(wsTarget);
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
                  const wsTarget = touchMenuWs;
                  setTouchMenuWs(null);
                  setArchiveTarget(wsTarget);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  padding: 12,
                  borderRadius: 8,
                  backgroundColor: withAlpha(
                    theme.colors.statusDanger,
                    0.12,
                    theme.colors.surface1,
                  ),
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
          </Modal.Content>
        </Modal>
      ) : null}

      {archiveTarget ? (
        <Modal
          open
          title={t("archive")}
          onOpenChange={(open) => {
            if (!open) setArchiveTarget(null);
          }}
        >
          <Modal.Content>
            <Text style={{ color: theme.colors.foreground }}>
              {t("archiveWorkspacePrompt", { name: getWorkspaceDisplayTitle(archiveTarget) })}
            </Text>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 20 }}>
              <Pressable onPress={() => setArchiveTarget(null)}>
                <Text style={{ color: theme.colors.foreground }}>{t("cancel")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const wsTarget = archiveTarget;
                  setArchiveTarget(null);
                  void handleArchive(wsTarget);
                }}
              >
                <Text style={{ color: theme.colors.statusDanger }}>{t("archive")}</Text>
              </Pressable>
            </View>
          </Modal.Content>
        </Modal>
      ) : null}

      {bulkModalOpen ? (
        <BulkArchiveModal
          selectedHostId={selectedHostId}
          nowMs={nowMs}
          timeBasis={timeBasis}
          olderAllRefs={olderAllRefs}
          theme={theme}
          appearance={appearance}
          onClose={closeBulkModal}
        />
      ) : null}
    </View>
  );
});

// ---------------------------------------------------------------------------
// SidebarDataShell: owns agent/host/project/label collections.
// NEVER receives `active` or `pickerTarget` so clicking workspaces/chats
// or opening/closing ChatPicker does NOT re-run these queries!
// ---------------------------------------------------------------------------
interface SidebarDataShellProps {
  theme: PluginTheme;
  compact: boolean;
  workspaceLayout: (id: string) => PluginWorkspaceLayout;
  selectionStore: SelectionStore;
  pickerDataStore: PickerDataStore;
  treeBridgeRef: MutableRefObject<SidebarTreeBridge | null>;
  onOpenWorkspace: (ref: WorkspaceRef) => void;
  onOpenAgent: (ref: AgentRef) => void;
  onOpenProject: (ref: ProjectRef) => void;
  onOpenPicker: (target: ChatTarget) => void;
  onNewChat: (ws: PluginWorkspaceSnapshot) => void;
  onSelectDefault: () => void;
}

const SidebarDataShell = memo(function SidebarDataShell({
  theme,
  compact,
  workspaceLayout,
  selectionStore,
  pickerDataStore,
  treeBridgeRef,
  onOpenWorkspace,
  onOpenAgent,
  onOpenProject,
  onOpenPicker,
  onNewChat,
  onSelectDefault,
}: SidebarDataShellProps) {
  const paseo = usePaseo();
  const hosts = useHosts();
  const {
    values: appearanceSettingsValues,
    updateField: updateAppearanceField,
  } = useAppearanceSettingsState();
  const appearance = useStableAppearance(appearanceSettingsValues, theme);
  const themeTokens = useMemo(
    () => buildSidebarThemeTokens(theme, appearance),
    [theme, appearance],
  );

  const [selectedHostId, setSelectedHostId] = useState<string | null>(null);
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

  const labelGroups = useWorkspaces(
    useMemo(
      () => ({
        ...(selectedHostId ? { hosts: [selectedHostId] } : {}),
        where: (ws: PluginWorkspaceSnapshot) =>
          !ws.background && !ws.archivingAt && ws.labels.length > 0,
        groupBy: (ws: PluginWorkspaceSnapshot) => ws.labels,
      }),
      [selectedHostId],
    ),
  );

  const availableLabels = useMemo(
    () => labelGroups.map((g) => g.key).sort((a, b) => a.localeCompare(b)),
    [labelGroups],
  );

  const projectRefs = useProjects(
    useMemo(() => (selectedHostId ? { hosts: [selectedHostId] } : undefined), [selectedHostId]),
  );

  const projectRefByKey = useMemo(() => {
    const map = new Map<string, ProjectRef>();
    for (const ref of projectRefs) {
      map.set(ref.key, ref);
    }
    return map;
  }, [projectRefs]);

  const groups = useAgents(
    useMemo(
      () => ({
        where: (a: PluginAgentSnapshot) => !a.background,
        groupBy: (a: PluginAgentSnapshot) => ({ key: a.workspace.key, title: a.workspaceId }),
        orderBy: (a: PluginAgentSnapshot, b: PluginAgentSnapshot) =>
          b.lastActivityAt.localeCompare(a.lastActivityAt) || a.ref.key.localeCompare(b.ref.key),
      }),
      [],
    ),
  );

  // Layouts are scoped to this plugin installation. Never guess another host's tabs.
  const layoutsCacheRef = useRef<Map<string, PluginWorkspaceLayout>>(new Map());
  const layouts = useMemo(() => {
    const result = new Map<string, PluginWorkspaceLayout>();
    for (const group of groups) {
      const first = group.items[0];
      if (!first || !group.title) continue;
      try {
        if (paseo.agents.ref(first.id).address.serverId === first.hostId) {
          result.set(group.key, workspaceLayout(group.title));
        }
      } catch {
        /* disconnected host */
      }
    }
    const prev = layoutsCacheRef.current;
    if (
      result.size === prev.size &&
      Array.from(result.entries()).every(([k, v]) => prev.get(k) === v)
    ) {
      return prev;
    }
    layoutsCacheRef.current = result;
    return result;
  }, [groups, paseo, workspaceLayout]);

  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    const cleanups = Array.from(layouts.values(), (l) => l.subscribe(refresh));
    return () => {
      for (const unsubscribe of cleanups) {
        unsubscribe();
      }
    };
  }, [layouts]);

  const running = useAgents(
    useMemo(
      () => ({
        where: (a: PluginAgentSnapshot) => !a.background && a.status === "running",
      }),
      [],
    ),
  );

  const previous = useRef<{ running: Set<string>; chats: Map<string, readonly AgentRef[]> } | null>(
    null,
  );
  const ordered = useMemo(() => {
    const prior = previous.current;
    const started = new Set(
      running.filter((ref) => !prior?.running.has(ref.key)).map((ref) => ref.key),
    );
    const chats = new Map<string, readonly AgentRef[]>();
    for (const group of groups) {
      chats.set(group.key, keepChatOrder(group.items, prior?.chats.get(group.key), started));
    }
    return { running: new Set(running.map((ref) => ref.key)), chats };
  }, [groups, running]);
  useEffect(() => {
    previous.current = ordered;
  }, [ordered]);

  const visibleByWorkspace = useMemo(() => {
    const result = new Map(ordered.chats);
    for (const [wsKey, wsLayout] of layouts) {
      const tabs = agentTabs(wsLayout);
      // Only a missing layout falls back to recent chats. A known empty layout stays empty.
      if (tabs) result.set(wsKey, result.get(wsKey)!.filter((ref) => tabs.has(ref.id)));
    }
    return result;
  }, [ordered, layouts, revision]);

  const rankedGroups = useAgents(
    useMemo(
      () => ({
        where: (a: PluginAgentSnapshot) => !a.background,
        groupBy: (a: PluginAgentSnapshot) => String(agentPriority(a)),
        orderBy: (a: PluginAgentSnapshot, b: PluginAgentSnapshot) => {
          const pa = agentPriority(a);
          const pb = agentPriority(b);
          if (pa === 2 && pb === 2) {
            const pinDiff = parseIsoMs(getAgentPinnedAt(b)) - parseIsoMs(getAgentPinnedAt(a));
            if (pinDiff !== 0) return pinDiff;
          }
          return b.lastActivityAt.localeCompare(a.lastActivityAt) || a.ref.key.localeCompare(b.ref.key);
        },
      }),
      [],
    ),
  );

  const prevRecentTopRef = useRef<{ running: Set<string>; recent: readonly AgentRef[] } | null>(null);
  const stabilizedRecentTop = useMemo(() => {
    const prior = prevRecentTopRef.current;
    const started = new Set(
      running.filter((ref) => !prior?.running.has(ref.key)).map((ref) => ref.key),
    );
    const recentRaw = rankedGroups.find((g) => g.key === "3")?.items ?? EMPTY_AGENTS;
    return {
      running: new Set(running.map((ref) => ref.key)),
      recent: keepChatOrder(recentRaw, prior?.recent, started),
    };
  }, [rankedGroups, running]);
  useEffect(() => {
    prevRecentTopRef.current = stabilizedRecentTop;
  }, [stabilizedRecentTop]);

  const { orderedTopChats, prioritizedByWorkspace } = useMemo(() => {
    const wsKeyByAgentKey = new Map<string, string>();
    for (const [wsKey, refs] of visibleByWorkspace) {
      for (const ref of refs) {
        wsKeyByAgentKey.set(ref.key, wsKey);
      }
    }
    const top: Array<{ agentRef: AgentRef; workspaceKey: string }> = [];
    const byWs = new Map<string, AgentRef[]>();
    const bands: readonly (readonly AgentRef[])[] = [
      rankedGroups.find((g) => g.key === "0")?.items ?? EMPTY_AGENTS,
      rankedGroups.find((g) => g.key === "1")?.items ?? EMPTY_AGENTS,
      rankedGroups.find((g) => g.key === "2")?.items ?? EMPTY_AGENTS,
      stabilizedRecentTop.recent,
    ];
    for (const band of bands) {
      for (const agentRef of band) {
        const wsKey = wsKeyByAgentKey.get(agentRef.key);
        if (!wsKey) continue;
        top.push({ agentRef, workspaceKey: wsKey });
        let arr = byWs.get(wsKey);
        if (!arr) {
          arr = [];
          byWs.set(wsKey, arr);
        }
        arr.push(agentRef);
      }
    }
    return {
      orderedTopChats: top,
      prioritizedByWorkspace: byWs as ReadonlyMap<string, readonly AgentRef[]>,
    };
  }, [visibleByWorkspace, rankedGroups, stabilizedRecentTop]);

  const permissionGroups = useAgents(
    useMemo(
      () => ({
        where: (a: PluginAgentSnapshot) => !a.background && a.attentionReason === "permission",
        groupBy: (a: PluginAgentSnapshot) => a.workspace.key,
      }),
      [],
    ),
  );

  const permissionWorkspaceKeys = useMemo(() => {
    const set = new Set<string>();
    for (const group of permissionGroups) {
      const visible = visibleByWorkspace.get(group.key);
      if (!visible?.length) continue;
      if (group.items.length === 1) {
        const targetKey = group.items[0].key;
        if (visible.some((ref) => ref.key === targetKey)) set.add(group.key);
      } else {
        const permKeys = new Set(group.items.map((ref) => ref.key));
        if (visible.some((ref) => permKeys.has(ref.key))) set.add(group.key);
      }
    }
    return set;
  }, [permissionGroups, visibleByWorkspace]);

  // Publish latest live snapshot for ChatPicker without re-rendering SidebarDataShell on picker open/close.
  const liveSnapshot = useMemo<PickerLiveSnapshot>(
    () => ({
      visibleByWorkspace,
      layouts,
      hostLabelById,
      appearance,
      themeTokens,
      nowMs,
    }),
    [visibleByWorkspace, layouts, hostLabelById, appearance, themeTokens, nowMs],
  );
  // Ensure initial snapshot is available before ChatPicker mounts, and notify open picker synchronously on updates.
  if (!pickerDataStore.get()) {
    pickerDataStore.publish(liveSnapshot);
  }
  useLayoutEffect(() => {
    pickerDataStore.publish(liveSnapshot);
  }, [pickerDataStore, liveSnapshot]);

  return (
    <SidebarListShell
      theme={theme}
      compact={compact}
      appearance={appearance}
      tokens={themeTokens}
      appearanceSettingsValues={appearanceSettingsValues}
      updateAppearanceField={updateAppearanceField}
      nowMs={nowMs}
      hosts={hosts}
      hostLabelById={hostLabelById}
      selectedHostId={selectedHostId}
      onSelectHostId={setSelectedHostId}
      availableLabels={availableLabels}
      projectRefs={projectRefs}
      projectRefByKey={projectRefByKey}
      visibleByWorkspace={visibleByWorkspace}
      prioritizedByWorkspace={prioritizedByWorkspace}
      orderedTopChats={orderedTopChats}
      layouts={layouts}
      permissionWorkspaceKeys={permissionWorkspaceKeys}
      selectionStore={selectionStore}
      treeBridgeRef={treeBridgeRef}
      onOpenWorkspace={onOpenWorkspace}
      onOpenAgent={onOpenAgent}
      onOpenProject={onOpenProject}
      onOpenPicker={onOpenPicker}
      onNewChat={onNewChat}
      onSelectDefault={onSelectDefault}
    />
  );
});

// ---------------------------------------------------------------------------
// ActiveTreeFollower: isolated single-entity observer for `active.workspace`.
// Only triggers a state update in useSidebarTree when a collapsed bucket/project needs to open.
// ---------------------------------------------------------------------------
function ActiveTreeFollower({
  active,
  treeBridgeRef,
}: {
  active: PluginSidebarViewProps["active"];
  treeBridgeRef: MutableRefObject<SidebarTreeBridge | null>;
}) {
  const selected = useWorkspace(active.workspace ?? "", (ws): ActiveFollowSnapshot => ({
    project: `proj:${ws.project.key}`,
    indicator: ws.indicator,
    pinnedAt: ws.pinnedAt,
    createdAt: ws.createdAt,
    lastPromptAt: ws.lastPromptAt,
    statusEnteredAt: ws.statusEnteredAt,
  }));
  const current = JSON.stringify([active.workspace?.key, active.agent?.key]);

  useLayoutEffect(() => {
    if (!selected) return;
    treeBridgeRef.current?.follow(selected, current);
  }, [selected, current, treeBridgeRef]);

  return null;
}

// ---------------------------------------------------------------------------
// FocusSidebarView: thin outer shell stabilizing host props and isolating `active` & `pickerTarget`.
// ---------------------------------------------------------------------------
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
  const stableTheme = useStableTheme(theme);
  const compact = layout.compact;
  const compactRef = useRef(compact);
  compactRef.current = compact;

  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;
  const handleOpenWorkspace = useCallback(
    (ref: WorkspaceRef) => navigationRef.current.openWorkspace(ref),
    [],
  );
  const handleOpenAgent = useCallback(
    (ref: AgentRef) => navigationRef.current.openAgent(ref),
    [],
  );
  const handleOpenProject = useCallback(
    (ref: ProjectRef) => navigationRef.current.openProject(ref),
    [],
  );

  const workspaceLayoutRef = useRef(workspaceLayout);
  workspaceLayoutRef.current = workspaceLayout;
  const stableWorkspaceLayout = useCallback(
    (id: string) => workspaceLayoutRef.current(id),
    [],
  );

  const onSelectDefaultRef = useRef(onSelectDefault);
  onSelectDefaultRef.current = onSelectDefault;
  const stableOnSelectDefault = useCallback(() => onSelectDefaultRef.current(), []);

  const [pickerTarget, setPickerTarget] = useState<ChatTarget | null>(null);
  const [newAgentWorkspace, setNewAgentWorkspace] = useState<PluginWorkspaceSnapshot | null>(null);

  const selectionStoreRef = useRef<SelectionStore | null>(null);
  if (!selectionStoreRef.current) {
    selectionStoreRef.current = new SelectionStore({
      activeWorkspace: active.workspace?.key ?? null,
      selectedWorkspace: null,
      activeAgent: active.agent?.key ?? null,
    });
  }
  const selectionStore = selectionStoreRef.current;

  const pickerDataStoreRef = useRef<PickerDataStore | null>(null);
  if (!pickerDataStoreRef.current) {
    pickerDataStoreRef.current = new PickerDataStore();
  }
  const pickerDataStore = pickerDataStoreRef.current;

  const treeBridgeRef = useRef<SidebarTreeBridge | null>(null);

  const activeWorkspaceKey = active.workspace?.key ?? null;
  const activeAgentKey = active.agent?.key ?? null;
  const selectedWorkspaceKey = pickerTarget?.ref.key ?? null;

  useLayoutEffect(() => {
    selectionStore.set("activeWorkspace", activeWorkspaceKey);
  }, [selectionStore, activeWorkspaceKey]);

  useLayoutEffect(() => {
    selectionStore.set("activeAgent", activeAgentKey);
  }, [selectionStore, activeAgentKey]);

  useLayoutEffect(() => {
    selectionStore.set("selectedWorkspace", selectedWorkspaceKey);
  }, [selectionStore, selectedWorkspaceKey]);

  const handleDismissPicker = useCallback(() => setPickerTarget(null), []);
  const handleOpenNewChat = useCallback((ws: PluginWorkspaceSnapshot) => {
    setPickerTarget(null);
    setNewAgentWorkspace(ws);
  }, []);
  const handleCloseNewChat = useCallback(() => setNewAgentWorkspace(null), []);
  const handleAgentCreated = useCallback((ref: AgentRef) => {
    setNewAgentWorkspace(null);
    setPickerTarget(null);
    navigationRef.current.openAgent(ref);
  }, []);
  const handleSelectChat = useCallback((ref: AgentRef) => {
    navigationRef.current.openAgent(ref);
    if (compactRef.current) {
      setPickerTarget(null);
    }
  }, []);

  const isPureBlack = stableTheme.colors.surface0.toLowerCase() === "#000000";

  return (
    <View style={[S.flex1Min0, isPureBlack ? S.rootPureBlack : S.rootTransparent]}>
      <View
        style={S.flex1Min0}
        pointerEvents={compact && pickerTarget ? "none" : "auto"}
        accessibilityElementsHidden={Boolean(compact && pickerTarget)}
        importantForAccessibility={compact && pickerTarget ? "no-hide-descendants" : "auto"}
      >
        <SidebarDataShell
          theme={stableTheme}
          compact={compact}
          workspaceLayout={stableWorkspaceLayout}
          selectionStore={selectionStore}
          pickerDataStore={pickerDataStore}
          treeBridgeRef={treeBridgeRef}
          onOpenWorkspace={handleOpenWorkspace}
          onOpenAgent={handleOpenAgent}
          onOpenProject={handleOpenProject}
          onOpenPicker={setPickerTarget}
          onNewChat={handleOpenNewChat}
          onSelectDefault={stableOnSelectDefault}
        />
      </View>
      {pickerTarget ? (
        <ChatPicker
          key={pickerTarget.ref.key}
          target={pickerTarget}
          pickerDataStore={pickerDataStore}
          selectionStore={selectionStore}
          compact={compact}
          onDismiss={handleDismissPicker}
          onSelect={handleSelectChat}
          onNewChat={handleOpenNewChat}
          theme={stableTheme}
        />
      ) : null}
      {newAgentWorkspace ? (
        <NewAgentModal
          workspace={newAgentWorkspace}
          pickerDataStore={pickerDataStore}
          workspaceLayout={stableWorkspaceLayout}
          theme={stableTheme}
          onCreated={handleAgentCreated}
          onClose={handleCloseNewChat}
        />
      ) : null}
      <ActiveTreeFollower active={active} treeBridgeRef={treeBridgeRef} />
    </View>
  );
}
