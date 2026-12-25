import { useEffect, useState } from "react";
import { useSettings, useWorkspace, type PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { BUCKET_ORDER, classifyWorkspaceBucket } from "./model";
import { treeSettings, type AppearanceSettings } from "../shared/settings";

function toggle(keys: string[], key: string, single = false) {
  if (keys.includes(key)) return keys.filter((item) => item !== key);
  return single ? [key] : [...keys, key];
}

const empty = treeSettings.schema.parse({});

export function useSidebarTree(active: PluginSidebarViewProps["active"], options: AppearanceSettings) {
  const saved = useSettings(treeSettings);
  const [local, setLocal] = useState<typeof empty | null>(null);
  const ready = saved.status === "ready";
  const tree = local ?? (ready && options.rememberTree ? saved.values : empty);
  const workspace = active.workspace?.key;
  const selected = useWorkspace(active.workspace ?? "", (ws) => ({
    project: `proj:${ws.project.key}`,
    bucket: classifyWorkspaceBucket(ws, Date.now(), options.timeBasis),
  }));
  const project = selected?.project;
  const bucket = selected?.bucket;
  const current = JSON.stringify([workspace, active.agent?.key]);
  const { singleProject, singleWorkspace, rememberTree, followActive } = options;

  // Follow navigation once. Explicitly folding the current row must still work.
  useEffect(() => {
    if (!ready || !workspace || !project || current === tree.current) return;
    const open = (keys: string[], key: string, single: boolean) =>
      single ? [key] : keys.includes(key) ? keys : [...keys, key];
    setLocal({
      ...tree, current,
      collapsedBuckets: followActive ? tree.collapsedBuckets.filter((key) => key !== bucket) : tree.collapsedBuckets,
      projects: followActive || !tree.current ? open(tree.projects, project, singleProject) : tree.projects,
      workspaces: followActive && active.agent ? open(tree.workspaces, workspace, singleWorkspace) : tree.workspaces,
    });
  }, [ready, workspace, project, bucket, current, tree, followActive, active.agent, singleProject, singleWorkspace]);

  useEffect(() => {
    if (!ready || saved.saving || saved.saveError) return;
    const next = rememberTree ? local : empty;
    if (!next || JSON.stringify(next) === JSON.stringify(saved.values)) return;
    const timer = setTimeout(() => void saved.save(next, saved.revision), 200);
    return () => clearTimeout(timer);
  }, [ready, saved, local, rememberTree]);

  return {
    ...tree,
    toggleProject: (key: string) => setLocal({ ...tree, projects: toggle(tree.projects, key, singleProject) }),
    toggleWorkspace: (key: string) => setLocal({ ...tree, workspaces: toggle(tree.workspaces, key, singleWorkspace) }),
    toggleFull: (key: string) => setLocal({ ...tree, full: toggle(tree.full, key) }),
    toggleBucket: (key: string) => setLocal({ ...tree, collapsedBuckets: toggle(tree.collapsedBuckets, key) }),
    collapse: (time: boolean) => setLocal({
      ...tree, current, workspaces: [], full: [],
      projects: time ? tree.projects : [],
      collapsedBuckets: time ? [...BUCKET_ORDER] : tree.collapsedBuckets,
    }),
  };
}
