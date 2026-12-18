import os from "node:os";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { identityRpc, PLUGIN_VERSION } from "./shared/identity";

export default function contribute(server: PluginServerContext) {
  // Appearance settings are device-scoped and live on the client, so nothing to register here.
  server.handle(identityRpc, () => ({
    hostname: os.hostname(),
    version: PLUGIN_VERSION,
  }));
  return () => {};
}
