import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  useSettings,
  useTranslation,
  type PluginSurfaceProps,
  type SettingsState,
} from "@getpaseo/plugin/client";
import {
  ScrollView,
  SettingsCard,
  SettingsInput,
  SettingsSection,
  SettingsSwitch,
  SettingsSelect,
  useToast,
} from "@getpaseo/plugin/client/ui";
import {
  appearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
  type AppearanceSettings,
  type SidebarDensity,
  type SidebarFontPreset,
  type SidebarFontSizeOption,
  type SidebarLabelStyle,
  type SidebarRecentChatsLimit,
  type SidebarTextTone,
  type SidebarTimeBasis,
} from "../shared/settings";
import { messages } from "./i18n";

export function useAppearanceSettingsState(): {
  values: AppearanceSettings;
  state: SettingsState<typeof appearanceSettings.schema>;
  updateField: <K extends keyof AppearanceSettings>(
    key: K,
    value: AppearanceSettings[K],
  ) => Promise<void>;
  resetAll: () => Promise<void>;
} {
  const state = useSettings(appearanceSettings);
  const toast = useToast();
  const { t } = useTranslation(messages);
  const values =
    state.status === "ready" ? state.values : DEFAULT_APPEARANCE_SETTINGS;

  const updateField = useCallback(
    async <K extends keyof AppearanceSettings>(
      key: K,
      value: AppearanceSettings[K],
    ) => {
      if (state.status !== "ready") return;
      const next: AppearanceSettings = { ...state.values, [key]: value };
      const ok = await state.save(next, state.revision);
      if (!ok && state.saveError) {
        toast.error(t("toastError", { error: state.saveError }));
      }
    },
    [state, toast, t],
  );

  const resetAll = useCallback(async () => {
    await state.reset();
  }, [state]);

  return { values, state, updateField, resetAll };
}

export function AppearanceSettingsControls({
  theme,
}: Pick<PluginSurfaceProps, "theme">) {
  const { t } = useTranslation(messages);
  const { values, state, updateField, resetAll } = useAppearanceSettingsState();
  const [customFontDraft, setCustomFontDraft] = useState(values.customFont);

  useEffect(() => {
    setCustomFontDraft(values.customFont);
  }, [values.customFont]);

  const disabled = state.status !== "ready" || state.saving;

  return (
    <View style={{ gap: 12 }}>
      <SettingsSection title={t("treeDisplay")}>
        <SettingsCard>
          <SettingsSelect<SidebarRecentChatsLimit>
            label={t("recentChatsLimit")}
            value={values.recentChatsLimit}
            disabled={disabled}
            options={[
              { label: t("recentChatsOff"), value: "0" },
              { label: "3", value: "3" },
              { label: "5", value: "5" },
              { label: "8", value: "8" },
              { label: "10", value: "10" },
            ]}
            onValueChange={(value) => void updateField("recentChatsLimit", value)}
          />
          <SettingsSelect label={t("workspaceChatLimit")} value={values.workspaceChatLimit} disabled={disabled}
            options={Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), value: String(i + 1) }))}
            onValueChange={(value) => void updateField("workspaceChatLimit", value)} />
          <SettingsSelect label={t("projectLimit")} value={values.projectLimit} disabled={disabled}
            options={Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), value: String(i + 1) }))}
            onValueChange={(value) => void updateField("projectLimit", value)} />
          {(["singleProject", "followActive", "rememberTree"] as const).map((key) => (
            <SettingsSwitch key={key} label={t(key)} value={values[key]} disabled={disabled}
              onValueChange={(value) => void updateField(key, value)} />
          ))}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t("settingsSectionDisplay")}>
        <SettingsCard>
          <SettingsSelect<SidebarDensity>
            label={t("settingsDensity")}
            hint={t("settingsDensityHint")}
            value={values.density}
            disabled={disabled}
            options={[
              { value: "compact", label: t("densityCompact") },
              { value: "comfortable", label: t("densityComfortable") },
              { value: "spacious", label: t("densitySpacious") },
            ]}
            onValueChange={(val) => {
              void updateField("density", val);
            }}
          />

          <SettingsSelect<SidebarFontPreset>
            label={t("settingsFontPreset")}
            hint={t("settingsFontPresetHint")}
            value={values.fontPreset}
            disabled={disabled}
            options={[
              { value: "paseo", label: t("fontPaseo") },
              { value: "system", label: t("fontSystem") },
              { value: "mono", label: t("fontMono") },
              { value: "custom", label: t("fontCustom") },
            ]}
            onValueChange={(val) => {
              void updateField("fontPreset", val);
            }}
          />

          {values.fontPreset === "custom" ? (
            <SettingsInput
              label={t("settingsCustomFont")}
              hint={t("settingsCustomFontHint")}
              initialValue={customFontDraft}
              placeholder="PingFang SC, Inter, JetBrains Mono"
              disabled={disabled}
              onChangeText={(text) => {
                setCustomFontDraft(text);
                void updateField("customFont", text);
              }}
            />
          ) : null}

          <SettingsSelect<SidebarFontSizeOption>
            label={t("settingsFontSize")}
            hint={t("settingsFontSizeHint")}
            value={values.fontSize}
            disabled={disabled}
            options={[
              { value: "auto", label: t("fontSizeAuto") },
              { value: "12", label: "12px" },
              { value: "13", label: "13px" },
              { value: "14", label: "14px" },
              { value: "15", label: "15px" },
              { value: "16", label: "16px" },
            ]}
            onValueChange={(val) => {
              void updateField("fontSize", val);
            }}
          />

          <SettingsSelect<SidebarTextTone>
            label={t("settingsTextTone")}
            hint={t("settingsTextToneHint")}
            value={values.textTone}
            disabled={disabled}
            options={[
              { value: "softer", label: t("toneSofter") },
              { value: "native", label: t("toneNative") },
              { value: "crisp", label: t("toneCrisp") },
            ]}
            onValueChange={(val) => {
              void updateField("textTone", val);
            }}
          />

          <SettingsSelect<SidebarLabelStyle>
            label={t("settingsLabelStyle")}
            value={values.labelStyle}
            disabled={disabled}
            options={[
              { value: "neutral", label: t("labelNeutral") },
              { value: "tinted", label: t("labelTinted") },
            ]}
            onValueChange={(val) => {
              void updateField("labelStyle", val);
            }}
          />

          <SettingsSelect<SidebarTimeBasis>
            label={t("settingsTimeBasis")}
            hint={t("settingsTimeBasisHint")}
            value={values.timeBasis}
            disabled={disabled}
            options={[
              { value: "lastPrompt", label: t("timeLastPrompt") },
              { value: "created", label: t("timeCreated") },
              { value: "status", label: t("timeStatus") },
            ]}
            onValueChange={(val) => {
              void updateField("timeBasis", val);
            }}
          />
        </SettingsCard>
      </SettingsSection>

      <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
        <Pressable
          disabled={disabled}
          onPress={() => {
            void resetAll();
          }}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: theme.colors.border,
            opacity: disabled ? 0.5 : 1,
          }}
        >
          <Text
            style={{
              fontSize: 12,
              color: theme.colors.foregroundMuted,
            }}
          >
            {t("resetDefaults")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function FocusSidebarSettingsScreen({ theme }: PluginSurfaceProps) {
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, gap: 16 }}
    >
      <AppearanceSettingsControls theme={theme} />
    </ScrollView>
  );
}
