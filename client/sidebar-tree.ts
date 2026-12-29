import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSettings } from "@getpaseo/plugin/client";
import type { PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import { BUCKET_ORDER, classifyWorkspaceBucket } from "./model";
import { treeSettings, type AppearanceSettings, type SidebarGroupMode } from "../shared/settings";

function toggle(keys: string[], key: string, single = false) {
  if (keys.includes(key)) return keys.filter((item) => item !== key);
  return single ? [key] : [...keys, key];
}

function sameList(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

const empty = treeSettings.schema.parse({});

export type ActiveFollowSnapshot = Pick<
  PluginWorkspaceSnapshot,
  "indicator" | "pinnedAt" | "createdAt" | "lastPromptAt" | "statusEnteredAt"
> & {
  project: string;
};

export interface SidebarTreeBridge {
  follow: (snapshot: ActiveFollowSnapshot | null, current: string) => void;
}

export function useSidebarTree(
  options: AppearanceSettings,
  groupMode: SidebarGroupMode,
) {
  const saved = useSettings(treeSettings);
  const [local, setLocal] = useState<typeof empty | null>(null);
  const ready = saved.status === "ready";
  const tree = local ?? (ready && options.rememberTree ? saved.values : empty);
  const { singleProject, rememberTree, followActive, timeBasis } = options;

  const readyRef = useRef(ready);
  readyRef.current = ready;
  const treeRef = useRef(tree);
  treeRef.current = tree;
  const optionsRef = useRef({ singleProject, followActive, timeBasis });
  optionsRef.current = { singleProject, followActive, timeBasis };
  const groupModeRef = useRef(groupMode);
  groupModeRef.current = groupMode;

  const seenTimeRef = useRef("");
  const seenProjectRef = useRef("");
  const lastTargetRef = useRef<{ snapshot: ActiveFollowSnapshot; current: string } | null>(null);

  const applyFollow = useCallback((snapshot: ActiveFollowSnapshot, current: string, mode: SidebarGroupMode) => {
    if (!readyRef.current) return;
    const currentTree = treeRef.current;
    const { singleProject: single, followActive: shouldFollow, timeBasis: basis } = optionsRef.current;

    if (mode === "time") {
      const effectiveCurrent = seenTimeRef.current || currentTree.current;
      if (current === effectiveCurrent) return;
      seenTimeRef.current = current;
      if (!shouldFollow) return;
      const bucket = classifyWorkspaceBucket(snapshot, Date.now(), basis);
      if (!currentTree.collapsedBuckets.includes(bucket)) return;
      const nextBuckets = currentTree.collapsedBuckets.filter((key) => key !== bucket);
      if (sameList(nextBuckets, currentTree.collapsedBuckets)) return;
      setLocal({
        ...currentTree,
        current,
        collapsedBuckets: nextBuckets,
      });
      return;
    }

    const effectiveCurrent = seenProjectRef.current || currentTree.current;
    if (current === effectiveCurrent) return;
    seenProjectRef.current = current;
    const open = (keys: string[], key: string, singleOnly: boolean) => {
      if (singleOnly) return [key];
      return keys.includes(key) ? keys : [...keys, key];
    };
    const nextProjects = shouldFollow || !effectiveCurrent
      ? open(currentTree.projects, snapshot.project, single)
      : currentTree.projects;
    if (sameList(nextProjects, currentTree.projects)) return;
    setLocal({
      ...currentTree,
      current,
      projects: nextProjects,
    });
  }, []);

  const follow = useCallback((snapshot: ActiveFollowSnapshot | null, current: string) => {
    if (!snapshot) return;
    lastTargetRef.current = { snapshot, current };
    applyFollow(snapshot, current, groupModeRef.current);
  }, [applyFollow]);

  // Follow navigation once per mode, synchronously before paint when switching modes or finishing load.
  useLayoutEffect(() => {
    if (!ready || !lastTargetRef.current) return;
    applyFollow(lastTargetRef.current.snapshot, lastTargetRef.current.current, groupMode);
  }, [ready, groupMode, followActive, singleProject, timeBasis, applyFollow]);

  useEffect(() => {
    if (!ready || saved.saving || saved.saveError) return;
    const next = rememberTree ? local : empty;
    if (!next || JSON.stringify(next) === JSON.stringify(saved.values)) return;
    const timer = setTimeout(() => void saved.save(next, saved.revision), 200);
    return () => clearTimeout(timer);
  }, [ready, saved, local, rememberTree]);

  const toggleProject = useCallback(
    (key: string) => setLocal({ ...treeRef.current, projects: toggle(treeRef.current.projects, key, singleProject) }),
    [singleProject],
  );
  const toggleWorkspace = useCallback(
    (key: string) => setLocal({ ...treeRef.current, workspaces: toggle(treeRef.current.workspaces, key) }),
    [],
  );
  const toggleFull = useCallback(
    (key: string) => setLocal({ ...treeRef.current, full: toggle(treeRef.current.full, key) }),
    [],
  );
  const toggleBucket = useCallback(
    (key: string) => setLocal({ ...treeRef.current, collapsedBuckets: toggle(treeRef.current.collapsedBuckets, key) }),
    [],
  );
  const collapse = useCallback(
    (time: boolean) => {
      const current = lastTargetRef.current?.current ?? treeRef.current.current;
      if (time) {
        seenTimeRef.current = current;
      } else {
        seenProjectRef.current = current;
      }
      setLocal({
        ...treeRef.current,
        current,
        full: [],
        workspaces: [],
        projects: time ? treeRef.current.projects : [],
        collapsedBuckets: time ? [...BUCKET_ORDER, "recentChats"] : treeRef.current.collapsedBuckets,
      });
    },
    [],
  );

  return {
    ...tree,
    follow,
    toggleProject,
    toggleWorkspace,
    toggleFull,
    toggleBucket,
    collapse,
  };
}
