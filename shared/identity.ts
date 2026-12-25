import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Keep in sync with package.json. */
export const PLUGIN_VERSION = "0.3.1";

/**
 * Answers "which host's plugin installation is rendering this sidebar?".
 * Paseo shows one plugin view per plugin id across all hosts, so with the plugin
 * installed on several hosts only one installation actually draws it.
 */
export const identityRpc = defineRpc({
  name: "identity",
  input: z.object({}),
  output: z.object({
    hostname: z.string(),
    version: z.string(),
  }),
});
