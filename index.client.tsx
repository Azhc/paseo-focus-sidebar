import { useSyncExternalStore } from "react";
import type {
  PluginClientContext,
  PluginSidebarItemProps,
  PluginSidebarViewProps,
} from "@getpaseo/plugin/client";
import { useTranslation } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { FocusSidebarView } from "./client/focus-sidebar";
import { messages } from "./client/i18n";
import { FocusSidebarSettingsScreen } from "./client/settings-screen";

const FOCUS_VIEW_ID = "focus";
const TOGGLE_ACTION_ID = "toggle-focus-sidebar";

export default function contribute(client: PluginClientContext) {
  function SidebarToggleItem(_props: PluginSidebarItemProps) {
    const { t } = useTranslation(messages);
    const active = useSyncExternalStore(
      (listener) => client.sidebarView.subscribe(listener),
      () => client.sidebarView.isActive(FOCUS_VIEW_ID),
      () => false,
    );

    return (
      <SidebarRow
        icon="ListFilter"
        label={active ? t("sidebarSwitchToDefault") : t("sidebarSwitchToFocus")}
        active={active}
        onPress={() => {
          void client.sidebarView.toggle(FOCUS_VIEW_ID);
        }}
      />
    );
  }

  const handleSelectDefault = () => {
    void client.sidebarView.selectDefault();
  };

  function BoundFocusSidebarView(props: PluginSidebarViewProps) {
    return (
      <FocusSidebarView
        {...props}
        workspaceLayout={client.workspaceLayout}
        onSelectDefault={handleSelectDefault}
      />
    );
  }

  const cleanups = [
    client.addSidebarView({
      id: FOCUS_VIEW_ID,
      title: messages.message("viewTitle"),
      description: messages.message("viewDescription"),
      Component: BoundFocusSidebarView,
    }),

    client.addSidebarHeaderItem({
      id: "toggle-focus",
      title: messages.message("sidebarSwitchToFocus"),
      Component: SidebarToggleItem,
    }),

    client.addSettingsScreen({
      id: "appearance",
      title: messages.message("settingsTitle"),
      icon: "SlidersHorizontal",
      Component: FocusSidebarSettingsScreen,
    }),

    client.addAction({
      id: TOGGLE_ACTION_ID,
      title: messages.message("toggleAction"),
      icon: "ListFilter",
      context: "global",
      run: () => client.sidebarView.toggle(FOCUS_VIEW_ID),
    }),

    client.addCommandCenterItem({
      id: "toggle-focus-sidebar-cmd",
      action: TOGGLE_ACTION_ID,
      keywords: [
        "sidebar",
        "focus",
        "tree",
        "worktree",
        "compact",
        "焦点",
        "工作树",
        "侧边栏",
      ],
    }),
  ];

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}
