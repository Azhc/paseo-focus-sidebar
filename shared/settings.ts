import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const DENSITY_VALUES = ["compact", "comfortable", "spacious"] as const;
export type SidebarDensity = (typeof DENSITY_VALUES)[number];

export const FONT_PRESET_VALUES = ["paseo", "system", "mono", "custom"] as const;
export type SidebarFontPreset = (typeof FONT_PRESET_VALUES)[number];

export const FONT_SIZE_VALUES = ["auto", "12", "13", "14", "15", "16"] as const;
export type SidebarFontSizeOption = (typeof FONT_SIZE_VALUES)[number];

export const TEXT_TONE_VALUES = ["softer", "native", "crisp"] as const;
export type SidebarTextTone = (typeof TEXT_TONE_VALUES)[number];

export const LABEL_STYLE_VALUES = ["neutral", "tinted"] as const;
export type SidebarLabelStyle = (typeof LABEL_STYLE_VALUES)[number];

export const TIME_BASIS_VALUES = ["lastPrompt", "created", "status"] as const;
export type SidebarTimeBasis = (typeof TIME_BASIS_VALUES)[number];

export const GROUP_MODE_VALUES = ["time", "project"] as const;
export type SidebarGroupMode = (typeof GROUP_MODE_VALUES)[number];

export const RECENT_CHATS_LIMIT_VALUES = ["0", "3", "5", "8", "10"] as const;
export type SidebarRecentChatsLimit = (typeof RECENT_CHATS_LIMIT_VALUES)[number];

export const appearanceSettingsSchema = z.object({
  recentChatsLimit: z.enum(RECENT_CHATS_LIMIT_VALUES).catch("5").default("5"),
  workspaceChatLimit: z.string().regex(/^(10|[1-9])$/).catch("5").default("5"),
  projectLimit: z.string().regex(/^(10|[1-9])$/).catch("3").default("3"),
  singleProject: z.boolean().default(true),
  followActive: z.boolean().default(true),
  rememberTree: z.boolean().default(true),
  density: z.enum(DENSITY_VALUES).catch("comfortable").default("comfortable"),
  fontPreset: z.enum(FONT_PRESET_VALUES).catch("paseo").default("paseo"),
  customFont: z.string().max(160).catch("").default(""),
  fontSize: z.enum(FONT_SIZE_VALUES).catch("auto").default("auto"),
  textTone: z.enum(TEXT_TONE_VALUES).catch("native").default("native"),
  labelStyle: z.enum(LABEL_STYLE_VALUES).catch("neutral").default("neutral"),
  timeBasis: z.enum(TIME_BASIS_VALUES).catch("lastPrompt").default("lastPrompt"),
  groupMode: z.enum(GROUP_MODE_VALUES).catch("time").default("time"),
});

export type AppearanceSettings = z.infer<typeof appearanceSettingsSchema>;

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  recentChatsLimit: "5",
  workspaceChatLimit: "5",
  projectLimit: "3",
  singleProject: true,
  followActive: true,
  rememberTree: true,
  density: "comfortable",
  fontPreset: "paseo",
  customFont: "",
  fontSize: "auto",
  textTone: "native",
  labelStyle: "neutral",
  timeBasis: "lastPrompt",
  groupMode: "time",
};

export const treeSettings = defineSettings({
  id: "sidebar-tree",
  scope: "device",
  version: 1,
  schema: z.object({
    collapsedBuckets: z.array(z.string()).default(["older"]),
    projects: z.array(z.string()).default([]),
    workspaces: z.array(z.string()).default([]),
    full: z.array(z.string()).default([]),
    current: z.string().default(""),
  }),
});

export const appearanceSettings = defineSettings({
  id: "appearance",
  // Device scope: one look on this device, no matter which host's installation renders the view.
  scope: "device",
  version: 1,
  schema: appearanceSettingsSchema,
});
