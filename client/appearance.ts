import { Platform } from "react-native";
import type { PluginTheme } from "@getpaseo/plugin";
import {
  DEFAULT_APPEARANCE_SETTINGS,
  type AppearanceSettings,
} from "../shared/settings";

export interface ResolvedAppearance {
  readonly fontFamily: string | undefined;
  readonly titleFontSize: number;
  readonly titleLineHeight: number;
  readonly metaFontSize: number;
  readonly sectionFontSize: number;
  readonly subFontSize: number;
  readonly rowMinHeight: number;
  readonly rowPaddingVertical: number;
  readonly rowPaddingHorizontal: number;
  readonly rowMarginHorizontal: number;
  readonly rowGap: number;
  readonly subRowHeight: number;
  readonly titleOpacity: number;
  readonly titleActiveOpacity: number;
  readonly metaOpacity: number;
  readonly detailOpacity: number;
  readonly sectionOpacity: number;
  readonly labelStyle: AppearanceSettings["labelStyle"];
}

const SYSTEM_SANS = Platform.select({
  web: '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
  default: undefined,
});

const MONO_FONT = Platform.select({
  web: 'ui-monospace, "SF Mono", "JetBrains Mono", "Cascadia Code", Menlo, Monaco, Consolas, monospace',
  ios: "Menlo",
  default: "monospace",
});

export function resolveFontFamily(settings: AppearanceSettings): string | undefined {
  switch (settings.fontPreset) {
    case "paseo":
      // Undefined inherits Paseo's own configured UI font
      return undefined;
    case "system":
      return SYSTEM_SANS;
    case "mono":
      return MONO_FONT;
    case "custom": {
      const custom = settings.customFont.trim();
      if (!custom) return undefined;
      if (Platform.OS === "web") {
        return `${custom}, ${SYSTEM_SANS ?? "sans-serif"}`;
      }
      return custom;
    }
  }
}

export function resolveAppearance(
  rawSettings: AppearanceSettings | null | undefined,
  theme: PluginTheme,
): ResolvedAppearance {
  const settings = rawSettings ?? DEFAULT_APPEARANCE_SETTINGS;
  const hostBase = theme.fontSize?.base ?? 13;
  const titleFontSize =
    settings.fontSize === "auto"
      ? Math.max(12, Math.min(16, hostBase))
      : Number(settings.fontSize);

  const metaFontSize = Math.max(10, Math.round((titleFontSize - 1.5) * 10) / 10);
  const sectionFontSize = Math.max(10, Math.round((titleFontSize - 2) * 10) / 10);
  const subFontSize = Math.max(10.5, Math.round((titleFontSize - 1) * 10) / 10);

  const densityMetrics =
    settings.density === "compact"
      ? {
          rowMinHeight: 42,
          rowPaddingVertical: 5,
          rowPaddingHorizontal: 9,
          rowMarginHorizontal: 5,
          rowGap: 2,
          subRowHeight: 24,
        }
      : settings.density === "spacious"
        ? {
            rowMinHeight: 54,
            rowPaddingVertical: 9,
            rowPaddingHorizontal: 12,
            rowMarginHorizontal: 6,
            rowGap: 4,
            subRowHeight: 30,
          }
        : {
            // comfortable (default): matches Paseo's breathing room cleanly
            rowMinHeight: 48,
            rowPaddingVertical: 7,
            rowPaddingHorizontal: 10,
            rowMarginHorizontal: 6,
            rowGap: 3,
            subRowHeight: 27,
          };

  // Match Paseo's native workspaceBranchText (opacity: 0.76 normal, 0.96–1.0 active/hover)
  const toneMetrics =
    settings.textTone === "softer"
      ? {
          titleOpacity: 0.66,
          titleActiveOpacity: 0.9,
          metaOpacity: 0.72,
          sectionOpacity: 0.68,
        }
      : settings.textTone === "crisp"
        ? {
            titleOpacity: 0.88,
            titleActiveOpacity: 1,
            metaOpacity: 0.88,
            sectionOpacity: 0.84,
          }
        : {
            titleOpacity: 0.76,
            titleActiveOpacity: 0.96,
            metaOpacity: 0.8,
            sectionOpacity: 0.75,
          };

  // Near-white text needs less opacity on dark sidebars. Keep more contrast on light and low-contrast themes.
  const foreground = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(theme.colors.foreground);
  const brightText = foreground?.slice(1).every((channel) => parseInt(channel, 16) >= 224);

  return {
    fontFamily: resolveFontFamily(settings),
    detailOpacity: brightText ? 0.54 : 0.65,
    titleFontSize,
    titleLineHeight: Math.round(titleFontSize * 1.38),
    metaFontSize,
    sectionFontSize,
    subFontSize,
    ...densityMetrics,
    ...toneMetrics,
    labelStyle: settings.labelStyle,
  };
}
