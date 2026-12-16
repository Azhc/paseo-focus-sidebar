import type { PluginServerContext } from "@getpaseo/plugin/server";
import { appearanceSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(appearanceSettings);
  return () => {};
}
