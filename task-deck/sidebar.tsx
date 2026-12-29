import { taskTarget } from "./logic";
import { trackerBase } from "./tracker";
import { AgentMark, agentName } from "./agent";
import { canPlace, folderTree } from "./folders";
import {
  type DragEvent,
  useState,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  experimental_useSidebarThreads as useList,
  experimental_Icon as Icon,
  experimental_ThreadActionsMenu as Menu,
  experimental_ThreadActionsContextMenu as Context,
  experimental_ThreadStatusGlyph as Glyph,
  experimental_ProviderIcon as ProviderIcon,
  experimental_useProviders as useProviders,
  useSdk,
  UrlLink,
  useBbNavigate,
  type PluginThreadActionsInlineItem,
  type PluginThreadListProps,
  type PluginSidebarThread as Thread,
} from "@get-bb/plugin-sdk/app";
const palette = [
  "#14b8a6",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#f97316",
  "#eab308",
  "#22c55e",
];
const folderIcons = [
  "Folder",
  "Briefcase",
  "Rocket",
  "Bug",
  "Star",
  "Heart",
  "Flag",
  "Target",
  "Zap",
  "Home",
  "Book",
  "Globe",
  "Server",
  "Database",
  "Cloud",
  "Terminal",
  "GitBranch",
  "Code",
  "Smartphone",
  "Apple",
  "Android",
  "FlaskConical",
  "TestTube",
  "Wrench",
  "Package",
  "Users",
  "Clock",
  "Shield",
  "ShoppingBag",
  "GraduationCap",
  "Puzzle",
];
const preferences = new EventTarget();
const storageKey = "task-deck:appearance:v1";
function subscribe(cb: () => void) {
  preferences.addEventListener("change", cb);
  globalThis.addEventListener?.("storage", cb);
  return () => {
    preferences.removeEventListener("change", cb);
    globalThis.removeEventListener?.("storage", cb);
  };
}
function snapshot() {
  try {
    return globalThis.localStorage?.getItem(storageKey) || "{}";
  } catch {
    return "{}";
  }
}
function read(raw: string): Record<string, string> {
  try {
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}
function save(key: string, value: string) {
  const p = read(snapshot());
  if (value) p[key] = value;
  else delete p[key];
  localStorage.setItem(storageKey, JSON.stringify(p));
  preferences.dispatchEvent(new Event("change"));
}
function usePrefs() {
  return read(useSyncExternalStore(subscribe, snapshot, snapshot));
}
function color(p: Record<string, string>, id?: string | null) {
  return (id && p["color:" + id]) || p.accent || palette[0];
}
export function useAccent(id?: string | null) {
  return color(usePrefs(), id);
}
export function useTrackerBase() {
  return usePrefs().jira || trackerBase;
}
const actionStyle =
  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted focus-visible:bg-muted";
const small =
  "inline-flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-muted hover:text-foreground";
const field =
  "min-w-0 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs";
function MoreDots() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="currentColor"
    >
      <circle cx="3" cy="8" r="1.35" />
      <circle cx="8" cy="8" r="1.35" />
      <circle cx="13" cy="8" r="1.35" />
    </svg>
  );
}
function Colors({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 py-1">
      {palette.map((c) => (
        <button
          key={c}
          title={c}
          aria-label={c}
          aria-pressed={value === c}
          className="size-4 rounded-full"
          style={{
            backgroundColor: c,
            outline: value === c ? "1px solid currentColor" : "",
            outlineOffset: 2,
          }}
          onClick={() => change(c)}
        />
      ))}
      <input
        aria-label="Свой цвет"
        title="Свой цвет"
        className="size-5 cursor-pointer"
        type="color"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      <button
        title="Сбросить цвет"
        className={small}
        onClick={() => change("")}
      >
        <Icon name="RotateCcw" className="size-3" />
      </button>
    </div>
  );
}
const views = [
  ["folders", "Папки"],
  ["projects", "Проекты"],
  ["recent", "Недавние"],
];
export function Sidebar({
  activeThreadId,
  activeProjectId,
  onNavigate,
}: PluginThreadListProps) {
  const { threads, sections, projects, status } = useList(),
    sdk = useSdk(),
    nav = useBbNavigate(),
    prefs = usePrefs();
  const { providers } = useProviders();
  const [panel, show] = useState(""),
    [query, search] = useState(""),
    [name, rename] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [include, check] = useState(false);
  const view = prefs.view || "folders",
    accent = color(prefs),
    base = useTrackerBase();
  const folders = folderTree(sections, prefs);
  const paths = new Map(folders.map((f) => [f.id, f]));
  const [drag, setDrag] = useState<{
    kind: "thread" | "folder";
    id: string;
  } | null>(null);
  const [over, highlight] = useState<string | null>(null);
  const [pos, setPos] = useState<string | null>(null);
  function reveal(id: string) {
    for (const key of [...(paths.get(id)?.ancestors ?? []), id])
      save("closed:folders:" + key, "");
  }
  function place(source: string, target: string) {
    if (!canPlace(folders, source, target))
      throw Error("Нельзя переместить папку в себя или её подпапку");
    save("parent:" + source, target);
    reveal(target);
    search("");
  }
  function clearDrag() {
    setDrag(null);
    highlight(null);
    setPos(null);
  }
  function draggable(kind: "thread" | "folder", id: string) {
    return {
      draggable: !busy,
      onDragStart: (e: DragEvent) => {
        if (busy) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData("application/x-bb-task-deck", kind + ":" + id);
        e.dataTransfer.effectAllowed = "move";
        setDrag({ kind, id });
      },
      onDragEnd: clearDrag,
    };
  }
  // Compute the position from the destination list, before the SDK refreshes the sidebar.
  async function placeInList(
    item: Thread,
    rows: Thread[],
    before: boolean,
    target?: Thread,
    changeParent?: () => Promise<void>,
  ) {
    const peers = rows.filter(
      (t) => t.id !== item.id && !!t.isPinned === !!item.isPinned,
    );
    const anchor =
      target && !!target.isPinned === !!item.isPinned ? target : undefined;
    let index = anchor
      ? peers.findIndex((t) => t.id === anchor.id)
      : before
        ? 0
        : peers.length;
    if (index < 0) return;
    if (anchor && !before) index++;
    if (target && !anchor) index = item.isPinned ? peers.length : 0;
    await changeParent?.();
    if (item.isPinned) {
      const neighbor = peers[index] ?? peers[index - 1];
      if (!neighbor) return;
      const rest = pinned.filter((t) => t.id !== item.id);
      const at =
        rest.findIndex((t) => t.id === neighbor.id) +
        (index === peers.length ? 1 : 0);
      await sdk.threads.reorderPinned({
        threadId: item.id,
        previousThreadId: rest[at - 1]?.id ?? null,
        nextThreadId: rest[at]?.id ?? null,
      });
    } else {
      const ids = peers.map((t) => t.id);
      ids.splice(index, 0, item.id);
      const next = read(snapshot());
      ids.forEach((id, i) => {
        next[orderKey(id)] = String((i + 1) * 10);
      });
      localStorage.setItem(storageKey, JSON.stringify(next));
      preferences.dispatchEvent(new Event("change"));
    }
  }
  function orderKey(id: string) {
    return view === "folders" ? "order:" + id : "order:" + view + ":" + id;
  }
  function listKey(t: Thread) {
    if (view === "recent") return "recent";
    if (t.parentThreadId && byId.has(t.parentThreadId))
      return "children:" + t.parentThreadId;
    return view === "projects"
      ? "project:" + t.projectId
      : "folder:" + (paths.get(t.sectionId || "")?.id ?? "");
  }
  function sameList(a: Thread, b: Thread) {
    return listKey(a) === listKey(b);
  }

  function dropMode(e: DragEvent): boolean | null {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientY - rect.top) / rect.height;
    if (e.altKey) return rel < 0.5;
    if (rel < 1 / 3) return true;
    if (rel > 2 / 3) return false;
    return null;
  }
  function crossMove(a: Thread, b: Thread) {
    if (sameList(a, b) || a.id === b.id) return false;
    if (b.parentThreadId) {
      const parent = byId.get(b.parentThreadId);
      return !!parent && canNest(a.id, parent);
    }
    return view !== "projects" || a.projectId === b.projectId;
  }
  async function moveToRoot(item: Thread, section: string | null) {
    if (view === "recent") return;
    const dest = view === "projects" ? (root(item).sectionId ?? null) : section;
    if (item.parentThreadId) await branch(item, dest);
    else if ((item.sectionId ?? null) !== dest) await move(item, dest);
  }
  function edgeZone(
    rows: Thread[],
    moveTo: string | null,
    atStart: boolean,
    parent?: Thread,
    depth = 0,
  ) {
    if (drag?.kind !== "thread" || busy) return null;
    const item = byId.get(drag.id);
    if (!item) return null;
    const changingParent = parent && item.parentThreadId !== parent.id;
    if (changingParent && !canNest(item.id, parent)) return null;
    if (!parent && view === "projects" && item.projectId !== rows[0]?.projectId)
      return null;
    const name = parent
      ? "children:" + parent.id
      : (moveTo ?? (view === "projects" ? rows[0]?.projectId : "list"));
    const zone = "edge:" + name + ":" + (atStart ? "start" : "end");
    return (
      <div key={zone} className="relative h-0">
        <div
          data-edge-zone={zone}
          className="absolute right-0 h-1.5"
          aria-label={
            (atStart ? "В начало" : "В конец") +
            (parent ? " сабтредов" : " списка")
          }
          style={{
            left: Math.min(depth, 6) * 10,
            zIndex: depth + 1,
            ...(atStart ? { top: 0 } : { bottom: 0 }),
            boxShadow:
              pos === zone
                ? "inset 0 " + (atStart ? "2px" : "-2px") + " 0 " + accent
                : undefined,
          }}
          onDragOver={(e: DragEvent) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setPos(zone);
            highlight(null);
          }}
          onDragLeave={(e: DragEvent) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null))
              setPos((prev) => (prev === zone ? null : prev));
          }}
          onDrop={(e: DragEvent) => {
            e.preventDefault();
            const sourceId = drag.id;
            clearDrag();
            if (
              e.dataTransfer.getData("application/x-bb-task-deck") !==
              "thread:" + sourceId
            )
              return;
            run(async () => {
              const peers = parent
                ? (children.get(parent.id) ?? [])
                : view === "recent"
                  ? all
                  : view === "projects"
                    ? all.filter(
                        (t) =>
                          !byId.has(t.parentThreadId || "") &&
                          t.projectId === item.projectId,
                      )
                    : all.filter(
                        (t) =>
                          !byId.has(t.parentThreadId || "") &&
                          (paths.get(t.sectionId || "")?.id || "") ===
                            (moveTo || ""),
                      );
              const sorted = [...peers].sort(
                item.isPinned ? pinLess : byManual,
              );
              await placeInList(
                item,
                sorted,
                atStart,
                undefined,
                parent
                  ? changingParent
                    ? () => reparent(item, parent)
                    : undefined
                  : () => moveToRoot(item, moveTo || null),
              );
              search("");
            });
          }}
        />
      </div>
    );
  }
  function destination(id: string, target?: Thread, top = false) {
    const zone = target ? "thread:" + target.id : id;
    const source = drag?.kind === "thread" ? byId.get(drag.id) : undefined;
    const nestable = !!target && !!source && canNest(source.id, target);
    const reorderable =
      !!target &&
      !!source &&
      !!source.isPinned === !!target.isPinned &&
      sameList(source, target) &&
      source.id !== target.id;
    const crossList = !!target && !!source && crossMove(source, target);
    if (target && !source) return {};
    if (target && !nestable && !reorderable && !crossList) return {};
    if (
      (!target && !top && view !== "folders") ||
      !drag ||
      busy ||
      (drag.kind === "folder" && !canPlace(folders, drag.id, id))
    )
      return {};
    return {
      onDragOver: (e: DragEvent) => {
        e.preventDefault();

        const before = target ? dropMode(e) : null;
        if (
          target &&
          (before === null ? !nestable : !(reorderable || crossList))
        ) {
          e.dataTransfer.dropEffect = "none";
          setPos(null);
          highlight(null);
          return;
        }
        e.dataTransfer.dropEffect = "move";
        if (before !== null) {
          setPos(zone + ":" + (before ? "before" : "after"));
          highlight(null);
        } else {
          setPos(null);
          highlight(zone);
        }
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          highlight((prev) => (prev === zone ? null : prev));
          setPos((prev) => (prev?.startsWith(zone + ":") ? null : prev));
        }
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        const before = target ? dropMode(e) : null;
        clearDrag();
        if (
          e.dataTransfer.getData("application/x-bb-task-deck") !==
          drag.kind + ":" + drag.id
        )
          return;
        if (target && before === null && !nestable) return;
        if (target && before !== null) {
          if (source && (reorderable || crossList)) {
            const rows = all
              .filter((t) => sameList(t, target))
              .sort(source.isPinned ? pinLess : byManual);
            run(async () => {
              await placeInList(
                source,
                rows,
                before,
                target,
                !crossList
                  ? undefined
                  : async () => {
                      if (target.parentThreadId)
                        await reparent(
                          source,
                          byId.get(target.parentThreadId)!,
                        );
                      else await moveToRoot(source, target.sectionId ?? null);
                    },
              );
              search("");
            });
          }
          return;
        }
        run(async () => {
          if (drag.kind === "folder") place(drag.id, id);
          else {
            const item = byId.get(drag.id);
            if (item) {
              if (target) await reparent(item, target);
              else if (top && item.parentThreadId) await reparent(item, null);
              else if (item.parentThreadId) await branch(item, id || null);
              else await move(root(item), id || null);
              search("");
            }
          }
        });
      },
      style:
        over === zone
          ? { backgroundColor: accent + "28", outline: "1px solid " + accent }
          : pos === zone + ":before"
            ? { boxShadow: "inset 0 2px 0 " + accent }
            : pos === zone + ":after"
              ? { boxShadow: "inset 0 -2px 0 " + accent }
              : undefined,
    };
  }
  const all = threads.filter((t) => !t.isArchived && !t.isHidden);
  const ids = JSON.stringify(all.map((t) => t.id).sort());
  const [labels, setLabels] = useState<Record<string, string>>({});
  useEffect(() => {
    const controller = new AbortController();
    const edits: Record<string, string> = {};
    function changed(event: Event) {
      const { threadId, task } = (event as CustomEvent).detail;
      edits[threadId] = task;
      setLabels((prev) => ({ ...prev, [threadId]: task }));
    }
    globalThis.addEventListener?.("task-deck:task", changed);
    async function load() {
      const list: string[] = JSON.parse(ids);
      const found: Record<string, string> = {};
      for (let start = 0; start < list.length; start += 200) {
        const batch = await sdk.threads.experimental_listPluginMetadata({
          threadIds: list.slice(start, start + 200),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        for (const { threadId, metadata } of batch.threads)
          if (typeof metadata.task === "string")
            found[threadId] = metadata.task;
      }
      setLabels({ ...found, ...edits });
    }
    load().catch(() => {
      if (!controller.signal.aborted)
        fail("Не удалось загрузить подписи задач");
    });
    return () => {
      controller.abort();
      globalThis.removeEventListener?.("task-deck:task", changed);
    };
  }, [ids, sdk]);
  const byId = new Map(all.map((t) => [t.id, t]));
  const current = byId.get(activeThreadId || "");
  const projectNames = new Map(projects.map((p) => [p.id, p.name]));
  const children = new Map<string, Thread[]>();
  for (const t of all)
    if (t.parentThreadId) {
      const c = children.get(t.parentThreadId) || [];
      c.push(t);
      children.set(t.parentThreadId, c);
    }
  function root(t: Thread) {
    while (t.parentThreadId && byId.has(t.parentThreadId))
      t = byId.get(t.parentThreadId)!;
    return t;
  }
  function family(t: Thread): Thread[] {
    return [t, ...(children.get(t.id) || []).flatMap(family)];
  }
  function canNest(sourceId: string, target: Thread) {
    const source = byId.get(sourceId);
    if (!source || source.parentThreadId === target.id) return false;
    let node: Thread | undefined = target;
    while (node) {
      if (node.id === sourceId) return false;
      node = byId.get(node.parentThreadId || "");
    }
    return true;
  }
  async function reparent(item: Thread, target: Thread | null) {
    if (target && !canNest(item.id, target)) return;
    const group = root(target ?? item);
    const sectionId = group.sectionId ?? null;
    await sdk.threads.update({
      threadId: item.id,
      parentThreadId: target?.id ?? null,
      sectionId,
    });
    await syncDescendants(item, sectionId);
    reveal(sectionId ?? "");
    save("closed:projects:" + group.projectId, "");
    let ancestor: Thread | undefined = target ?? undefined;
    while (ancestor) {
      save("tree:" + ancestor.id, "");
      ancestor = byId.get(ancestor.parentThreadId || "");
    }
    search("");
  }
  function toggle(key: string) {
    show(panel === key ? "" : key);
    rename("");
    check(false);
    fail("");
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await fn();
      show("");
      rename("");
      check(false);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  async function move(t: Thread, id: string | null) {
    for (const row of family(t))
      if ((row.sectionId ?? null) !== id)
        await sdk.threads.update({ threadId: row.id, sectionId: id });
    reveal(id || "");
  }
  async function branch(item: Thread, id: string | null) {
    await sdk.threads.update({
      threadId: item.id,
      parentThreadId: null,
      sectionId: id,
    });
    await syncDescendants(item, id);
    reveal(id || "");
  }
  async function syncDescendants(item: Thread, id: string | null) {
    for (const row of family(item).slice(1))
      if ((row.sectionId ?? null) !== id)
        await sdk.threads.update({ threadId: row.id, sectionId: id });
  }
  const q = query.trim().toLowerCase();
  const matching = new Set<string>();
  if (q)
    for (const t of all)
      if (
        [
          t.displayTitle,
          labels[t.id],
          t.environment?.branchName,
          projectNames.get(t.projectId),
          t.providerId,
          paths.get(root(t).sectionId || "")?.path,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)
      ) {
        let n: Thread | undefined = t;
        while (n) {
          matching.add(n.id);
          n = byId.get(n.parentThreadId || "");
        }
      }
  function pinLess(a: Thread, b: Thread) {
    const ka = a.pinSortKey ?? "\uffff" + String(a.pinnedAt ?? 0),
      kb = b.pinSortKey ?? "\uffff" + String(b.pinnedAt ?? 0);
    return ka < kb ? -1 : ka > kb ? 1 : (a.pinnedAt ?? 0) - (b.pinnedAt ?? 0);
  }
  const pinned = all.filter((t) => t.isPinned).sort(pinLess);
  const pinNeighbors = new Map<string, { prev?: Thread; next?: Thread }>();
  pinned.forEach((t, i) =>
    pinNeighbors.set(t.id, { prev: pinned[i - 1], next: pinned[i + 1] }),
  );
  const orderOf = (t: Thread) => {
    const v = prefs[orderKey(t.id)];
    return v === undefined ? null : Number(v);
  };
  const stamp = (t: Thread) => t.experimental_statusChangedAt ?? t.createdAt;
  const byManual: (a: Thread, b: Thread) => number = (a, b) => {
    const oa = orderOf(a),
      ob = orderOf(b);
    if (oa !== null && ob !== null) return oa - ob;
    if (oa !== null) return -1;
    if (ob !== null) return 1;
    return stamp(b) - stamp(a);
  };
  for (const list of children.values())
    list.sort(
      (a, b) =>
        Number(b.isPinned) - Number(a.isPinned) ||
        (a.isPinned ? pinLess(a, b) : byManual(a, b)),
    );
  const ordered = [...all].sort(
    (a, b) =>
      Number(b.isPinned) - Number(a.isPinned) ||
      (a.isPinned ? pinLess(a, b) : byManual(a, b)),
  );
  const visible = ordered.filter((t) => !q || matching.has(t.id));
  const peerLists = new Map<string, Thread[]>();
  const peerKey = (t: Thread) => (t.isPinned ? "pin:" : "normal:") + listKey(t);
  for (const t of ordered) {
    const key = peerKey(t);
    const list = peerLists.get(key) ?? [];
    list.push(t);
    peerLists.set(key, list);
  }
  const roots = visible.filter((t) => !byId.has(t.parentThreadId || ""));
  const folderRows = new Map<string, Thread[]>();
  const matchingFolders = new Set<string>();
  for (const t of roots) {
    const f = paths.get(t.sectionId || "");
    const id = f?.id || "";
    const rows = folderRows.get(id) ?? [];
    rows.push(t);
    folderRows.set(id, rows);
    for (const key of [...(f?.ancestors ?? []), id]) matchingFolders.add(key);
  }
  const parents = new Set(folders.map((f) => f.parent));
  const hits = new Set<string>();
  if (q)
    for (const f of folders)
      if (f.path.toLowerCase().includes(q))
        for (const id of [...f.ancestors, f.id]) hits.add(id);
  const groups =
    view === "projects"
      ? projects
          .map((p) => ({
            id: p.id,
            name: p.name,
            depth: 0,
            rows: roots.filter((t) => t.projectId === p.id),
          }))
          .filter((g) => g.rows.length)
      : [...folders, { id: "", name: "Без папки", ancestors: [] as string[] }]
          .filter((f) =>
            q
              ? matchingFolders.has(f.id) || hits.has(f.id)
              : !f.ancestors.some(
                  (id) => prefs["closed:folders:" + id] === "1",
                ),
          )
          .map((f) => ({
            id: f.id,
            name: f.name,
            depth: f.ancestors.length,
            rows: folderRows.get(f.id) ?? [],
          }));
  function editor(id: string, parent = "") {
    return (
      <form
        className="my-1 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          run(async () => {
            if (id) await sdk.threadSections.update({ id, name: name.trim() });
            else {
              const folder = await sdk.threadSections.create({
                name: name.trim(),
              });
              if (parent) {
                save("parent:" + folder.id, parent);
                reveal(parent);
              }
              search("");
              save("view", "folders");
              if (include && current) {
                check(false);
                rename("");
                show("");
                await move(root(current), folder.id);
              }
            }
          });
        }}
      >
        <input
          className={field}
          autoFocus
          maxLength={100}
          value={name}
          placeholder="Название папки"
          onChange={(e) => rename(e.target.value)}
        />
        <button disabled={!name.trim()} className={small} title="Сохранить">
          <Icon name="Check" className="size-4" />
        </button>
      </form>
    );
  }
  function row(t: Thread, depth: number, c: string): ReactNode {
    const nest =
      view !== "recent"
        ? (children.get(t.id) || []).filter((x) => !q || matching.has(x.id))
        : [];
    const closed = !q && prefs["tree:" + t.id] === "1",
      selected = activeThreadId === t.id;
    const main = root(t);
    const ticket = taskTarget(
      labels[t.id] || "",
      base,
      t.title,
      t.environment?.branchName,
      t.titleFallback || t.displayTitle,
    );
    const branchRow = !!t.parentThreadId;
    const inline: PluginThreadActionsInlineItem[] = [
      {
        key: "task-deck-move-tree",
        group: "2_organize",
        action: {
          label: branchRow
            ? "Переместить ветку в папку"
            : "Переместить дерево в папку",
          icon: "Folder" as const,
          run: () => toggle("move:" + t.id),
        },
      },
    ];
    if (t.parentThreadId)
      inline.push({
        key: "task-deck-detach",
        group: "2_organize",
        action: {
          label: "Сделать самостоятельным",
          icon: "ArrowUp",
          run: () => run(() => reparent(t, null)),
        },
      });
    const parent = byId.get(t.parentThreadId || "");
    const grandparent = byId.get(parent?.parentThreadId || "");
    if (parent && grandparent && canNest(t.id, grandparent))
      inline.push({
        key: "task-deck-promote",
        group: "2_organize",
        action: {
          label: "На уровень выше",
          icon: "ArrowUp",
          run: () =>
            run(() =>
              view === "recent"
                ? reparent(t, grandparent)
                : placeInList(
                    t,
                    children.get(grandparent.id) ?? [],
                    false,
                    parent,
                    () => reparent(t, grandparent),
                  ),
            ),
        },
      });
    const peers = peerLists.get(peerKey(t)) ?? [];
    for (const first of [true, false]) {
      if (peers.length < 2 || peers[first ? 0 : peers.length - 1].id === t.id)
        continue;
      inline.push({
        key: first ? "task-deck-first" : "task-deck-last",
        group: "2_organize",
        action: {
          label:
            (first ? "В начало" : "В конец") +
            (parent && view !== "recent" ? " сабтредов" : " списка"),
          icon: first ? "ArrowUp" : "ArrowDown",
          run: () => run(() => placeInList(t, peers, first)),
        },
      });
    }
    const pin = pinNeighbors.get(t.id);
    if (t.isPinned && pin?.prev) {
      const above = pin.prev,
        top = pinNeighbors.get(above.id)?.prev ?? null;
      inline.push({
        key: "task-deck-pin-up",
        group: "2_organize",
        action: {
          label: "Выше в закреплённых",
          icon: "ChevronUp" as const,
          run: () =>
            run(async () => {
              await sdk.threads.reorderPinned({
                threadId: t.id,
                previousThreadId: top?.id ?? null,
                nextThreadId: above.id,
              });
            }),
        },
      });
    }
    if (t.isPinned && pin?.next) {
      const below = pin.next,
        bottom = pinNeighbors.get(below.id)?.next ?? null;
      inline.push({
        key: "task-deck-pin-down",
        group: "2_organize",
        action: {
          label: "Ниже в закреплённых",
          icon: "ChevronDown" as const,
          run: () =>
            run(async () => {
              await sdk.threads.reorderPinned({
                threadId: t.id,
                previousThreadId: below.id,
                nextThreadId: bottom?.id ?? null,
              });
            }),
        },
      });
    }
    const { style: dropStyle, ...dropHandlers } = destination(t.id, t);
    return (
      <div key={t.id} className="mt-[3px]">
        <Context thread={t} inline={inline}>
          <div
            {...dropHandlers}
            className="group flex min-w-0 items-center rounded-md py-0.5 hover:bg-muted"
            style={{
              paddingLeft: Math.min(depth, 6) * 10,
              backgroundColor: selected ? c + "22" : undefined,
              ...dropStyle,
              boxShadow:
                [selected ? "inset 3px 0 " + c : "", dropStyle?.boxShadow]
                  .filter(Boolean)
                  .join(", ") || undefined,
            }}
          >
            {nest.length ? (
              <button
                className={small}
                aria-expanded={!closed}
                title="Сабтреды"
                onClick={() => save("tree:" + t.id, closed ? "" : "1")}
              >
                <Icon
                  name={closed ? "ChevronRight" : "ChevronDown"}
                  className="size-3.5"
                />
              </button>
            ) : (
              <span
                className="flex w-6 shrink-0 justify-center"
                style={{ color: c }}
              >
                {depth ? "↳" : t.isPinned ? "◆" : "•"}
              </span>
            )}
            <span className="mr-1.5 flex shrink-0">
              <AgentMark
                providers={providers}
                providerId={t.providerId}
                className="size-3.5"
              />
            </span>
            {ticket.href && (
              <UrlLink
                href={ticket.href}
                title={"Открыть в Jira · " + ticket.href}
                className="max-w-24 shrink-0 truncate rounded px-1 py-0.5 text-[10px] font-medium hover:underline"
                style={{ backgroundColor: c + "22", marginRight: 4 }}
              >
                {ticket.key}
              </UrlLink>
            )}
            <a
              {...draggable("thread", t.id)}
              href={t.href}
              data-sidebar-thread-shortcut-target=""
              data-sidebar-thread-id={t.id}
              aria-current={selected ? "page" : undefined}
              className="min-w-0 flex-1 py-1"
              title={t.displayTitle}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                nav.toThread(t.id);
                onNavigate();
              }}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <div
                  className={
                    "truncate " +
                    (t.isUnread || selected ? "font-semibold" : "")
                  }
                >
                  {ticket.href &&
                  t.displayTitle.toUpperCase().startsWith(ticket.key + " ")
                    ? t.displayTitle.slice(ticket.key.length).trim() ||
                      t.displayTitle
                    : t.displayTitle}
                </div>
              </div>
              {prefs.compact !== "1" && (
                <div className="truncate text-[10px] text-muted-foreground">
                  {agentName(providers, t.providerId)} ·{" "}
                  {projectNames.get(t.projectId)}
                  {t.hasPendingInteraction ? " · Нужен ответ" : ""}
                </div>
              )}
            </a>
            {over === "thread:" + t.id && (
              <span className="shrink-0 px-1 text-[10px] font-medium">
                ↳ Сабтред
              </span>
            )}
            <Glyph indicator={t.indicator} size="compact" />
            <Menu
              thread={t}
              inline={inline}
              trigger={(props) => (
                <button
                  {...props}
                  className={small + " text-muted-foreground"}
                  title="Действия треда"
                  aria-label={"Действия треда · " + t.displayTitle}
                >
                  <MoreDots />
                </button>
              )}
            />
          </div>
        </Context>
        {panel === "move:" + t.id && (
          <div className="rounded-md border border-border p-2">
            <div className="mb-1 break-words text-muted-foreground">
              {branchRow
                ? "Ветка · " + t.displayTitle + " (" + family(t).length + ")"
                : "Всё дерево · " +
                  main.displayTitle +
                  " (" +
                  family(main).length +
                  ")"}
            </div>
            {[...folders, { id: "", path: "Без папки" }].map((s) => (
              <button
                key={s.id}
                title={s.path}
                className="block w-full truncate rounded px-1 py-1 text-left hover:bg-muted"
                onClick={() =>
                  run(() =>
                    branchRow
                      ? branch(t, s.id || null)
                      : move(main, s.id || null),
                  )
                }
              >
                {(main.sectionId || "") === s.id ? "✓ " : ""}
                {s.path}
              </button>
            ))}
            <button
              className="py-1 font-medium"
              onClick={() => {
                toggle("new:" + t.id);
              }}
            >
              + Новая папка
            </button>
          </div>
        )}
        {panel === "new:" + t.id && (
          <form
            className="flex gap-1 p-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim())
                run(async () => {
                  const s = await sdk.threadSections.create({
                    name: name.trim(),
                  });
                  show("");
                  save("view", "folders");
                  await move(main, s.id);
                });
            }}
          >
            <input
              autoFocus
              className={field}
              placeholder="Название папки"
              maxLength={100}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <button className={small} title="Создать и переместить">
              ✓
            </button>
          </form>
        )}
        {!closed && nest.length > 0 && edgeZone(nest, null, true, t, depth + 1)}
        {!closed && nest.map((x) => row(x, depth + 1, c))}
        {!closed &&
          nest.length > 0 &&
          edgeZone(nest, null, false, t, depth + 1)}
      </div>
    );
  }
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 px-2 pb-4 text-xs text-foreground"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          show("");
          search("");
          fail("");
        }
      }}
    >
      <div className="flex items-center gap-1 py-2">
        <Icon name="Layers" className="size-4" style={{ color: accent }} />
        <strong className="mr-auto truncate">Task Deck</strong>
        <button
          className="rounded-md px-1.5 py-1 hover:bg-muted"
          aria-expanded={panel === "organize"}
          onClick={() => toggle("organize")}
        >
          Organize ⌄
        </button>
        <button
          className={small}
          title="Новая папка"
          onClick={() => toggle("create")}
        >
          <Icon name="FolderPlus" className="size-4" />
        </button>
      </div>
      {panel === "organize" && (
        <div className="mb-2 rounded-lg border border-border bg-muted/30 p-2">
          <div className="mb-1 font-medium">Вид · Task Deck</div>
          {views.map(([key, title]) => (
            <button
              key={key}
              className="flex w-full justify-between rounded px-1 py-1 hover:bg-muted"
              onClick={() => save("view", key)}
            >
              {title}
              {key === view ? " ✓" : ""}
            </button>
          ))}
          <label className="flex items-center gap-2 py-2">
            <input
              type="checkbox"
              checked={prefs.compact === "1"}
              onChange={(e) => save("compact", e.target.checked ? "1" : "")}
            />
            Компактные строки
          </label>
          Цвет акцента
          <Colors value={accent} change={(v) => save("accent", v)} />
          <label className="block pt-1">
            Базовый адрес Jira
            <input
              type="url"
              aria-label="Базовый адрес Jira"
              className={field}
              placeholder={trackerBase || "https://jira.example.org"}
              value={prefs.jira || ""}
              onChange={(e) => save("jira", e.target.value.trim())}
            />
          </label>
          <button className="pt-1 font-medium" onClick={() => toggle("create")}>
            + Новая папка
          </button>
        </div>
      )}
      {panel === "create" && (
        <div className="mb-2 rounded-lg border border-border p-2">
          Новая папка{editor("")}
          {current && (
            <label className="flex items-start gap-1.5">
              <input
                type="checkbox"
                checked={include}
                onChange={(e) => check(e.target.checked)}
              />
              Добавить текущее дерево ({family(root(current)).length})
            </label>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className="break-words text-destructive">
          {error}
        </div>
      )}
      <input
        type="search"
        aria-label="Поиск тредов"
        className={field + " mb-2"}
        placeholder="Поиск по тредам"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {drag &&
        (view === "folders" ||
          (drag.kind === "thread" && byId.get(drag.id)?.parentThreadId)) && (
          <div className="relative h-0">
            <div
              {...destination("", undefined, true)}
              className="absolute inset-x-0 bottom-0 z-10 h-2 rounded-sm"
              data-drop-root=""
              aria-label={
                drag.kind === "folder"
                  ? "На верхний уровень"
                  : byId.get(drag.id)?.parentThreadId
                    ? "Сделать самостоятельным"
                    : "Убрать дерево из папки"
              }
            />
          </div>
        )}
      {status === "error"
        ? "Ошибка загрузки"
        : status === "loading"
          ? "Загрузка…"
          : q && !visible.length && !groups.length
            ? "Ничего не найдено"
            : view === "recent"
              ? [
                  edgeZone(visible, null, true),
                  ...visible.map((t) =>
                    row(t, 0, color(prefs, root(t).sectionId)),
                  ),
                  edgeZone(visible, null, false),
                ]
              : groups.map((g, gi) => {
                  const key = "closed:" + view + ":" + g.id,
                    closed = !q && prefs[key] === "1",
                    folder = view === "folders" && !!g.id,
                    c = folder ? color(prefs, g.id) : accent;

                  const projectId =
                    view === "projects"
                      ? g.id
                      : activeProjectId ||
                        projects.find((p) => p.isPersonal)?.id ||
                        projects[0]?.id;
                  const actionsOpen = folder && panel === "actions:" + g.id;
                  function compose() {
                    if (!projectId) return;
                    show("");
                    save(key, "");
                    nav.toCompose({
                      projectId,
                      focusPrompt: true,
                      ...(folder
                        ? { placement: { sectionId: g.id, pinned: false } }
                        : {}),
                    });
                    onNavigate();
                  }
                  return (
                    <section
                      onBlur={(e) => {
                        if (
                          actionsOpen &&
                          !e.currentTarget.contains(e.relatedTarget)
                        )
                          show("");
                      }}
                      onKeyDown={(e) => {
                        if (actionsOpen && e.key === "Escape") {
                          e.stopPropagation();
                          show("");
                          e.currentTarget
                            .querySelector<HTMLButtonElement>(
                              'button[title="Действия папки"]',
                            )
                            ?.focus();
                        }
                      }}
                      key={g.id}
                      data-folder={folder ? g.id : undefined}
                      className={gi === 0 ? "" : g.depth ? "mt-[3px]" : "mt-5"}
                      style={{ marginLeft: Math.min(6, g.depth) * 10 }}
                    >
                      <div
                        className="flex items-center gap-1 rounded-md hover:bg-muted"
                        {...(folder || drag?.kind === "thread"
                          ? destination(g.id)
                          : {})}
                      >
                        <button
                          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-0.5 font-medium"
                          {...(folder ? draggable("folder", g.id) : {})}
                          title={paths.get(g.id)?.path || g.name}
                          aria-expanded={!closed}
                          onClick={() => {
                            if (actionsOpen) show("");
                            save(key, closed ? "" : "1");
                          }}
                        >
                          <Icon
                            name={closed ? "ChevronRight" : "ChevronDown"}
                            className="size-3"
                          />
                          <Icon
                            name={
                              folder &&
                              prefs["icon:" + g.id]?.startsWith("emoji:")
                                ? "Folder"
                                : folder
                                  ? prefs["icon:" + g.id]
                                    ? prefs["icon:" + g.id]
                                    : closed
                                      ? "Folder"
                                      : "FolderOpen"
                                  : view === "projects"
                                    ? "Layers"
                                    : "Inbox"
                            }
                            style={{ color: c }}
                            className={
                              prefs["icon:" + g.id]?.startsWith("emoji:")
                                ? "hidden"
                                : "size-4 shrink-0"
                            }
                          />
                          {prefs["icon:" + g.id]?.startsWith("emoji:") && (
                            <span
                              className="text-base leading-none"
                              style={{ color: c }}
                            >
                              {prefs["icon:" + g.id].slice(6)}
                            </span>
                          )}
                          <span className="truncate">{g.name}</span>
                          {view === "projects" && (
                            <span className="text-muted-foreground">
                              {g.rows.length}
                            </span>
                          )}
                        </button>
                        {folder ? (
                          <button
                            className={small + " text-muted-foreground"}
                            title="Действия папки"
                            aria-label={"Действия папки · " + g.name}
                            aria-expanded={actionsOpen}
                            onClick={() => toggle("actions:" + g.id)}
                          >
                            <MoreDots />
                          </button>
                        ) : (
                          projectId && (
                            <button
                              className={small}
                              title={
                                "Новый тред · " + projectNames.get(projectId)
                              }
                              onClick={compose}
                            >
                              <Icon name="Plus" className="size-4" />
                            </button>
                          )
                        )}
                      </div>
                      {actionsOpen && (
                        <div
                          role="group"
                          aria-label={"Действия · " + g.name}
                          className="my-1 rounded-lg border border-border bg-background p-1 shadow-sm"
                        >
                          {projectId && (
                            <button
                              className={actionStyle}
                              title={
                                "Новый тред · " + projectNames.get(projectId)
                              }
                              onClick={compose}
                            >
                              <Icon name="Plus" className="size-3.5" />
                              Новый тред
                            </button>
                          )}
                          <button
                            className={actionStyle}
                            title="Новая подпапка"
                            onClick={() => toggle("sub:" + g.id)}
                          >
                            <Icon name="FolderPlus" className="size-3.5" />
                            Новая подпапка
                          </button>
                          <button
                            className={actionStyle}
                            title="Название и цвет папки"
                            onClick={() => {
                              toggle("edit:" + g.id);
                              rename(g.name);
                            }}
                          >
                            <Icon name="Palette" className="size-3.5" />
                            Название и цвет папки
                          </button>
                        </div>
                      )}
                      {folder && panel === "sub:" + g.id && (
                        <div className="rounded-lg border border-border p-2">
                          <div className="break-words">
                            Новая подпапка · {paths.get(g.id)?.path}
                          </div>
                          {editor("", g.id)}
                          {current && (
                            <label className="flex items-start gap-1.5">
                              <input
                                type="checkbox"
                                checked={include}
                                onChange={(e) => check(e.target.checked)}
                              />
                              Добавить текущее дерево (
                              {family(root(current)).length})
                            </label>
                          )}
                        </div>
                      )}
                      {folder && panel === "edit:" + g.id && (
                        <div className="rounded-lg border border-border p-2">
                          {editor(g.id)}
                          <label>
                            Родительская папка
                            <select
                              className={field}
                              value={paths.get(g.id)?.parent || ""}
                              onChange={(e) => {
                                const target = e.target.value;
                                run(async () => place(g.id, target));
                              }}
                            >
                              <option value="">Верхний уровень</option>
                              {folders
                                .filter((f) => canPlace(folders, g.id, f.id))
                                .map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.path}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <Colors
                            value={c}
                            change={(v) => save("color:" + g.id, v)}
                          />
                          <label className="block pt-1">Значок</label>
                          <div className="flex flex-wrap items-center gap-1 py-1">
                            {folderIcons.map((name) => (
                              <button
                                key={name}
                                title={name}
                                aria-label={"Значок " + name}
                                aria-pressed={prefs["icon:" + g.id] === name}
                                className="flex size-6 items-center justify-center rounded-md hover:bg-muted"
                                style={{
                                  color: c,
                                  outline:
                                    prefs["icon:" + g.id] === name
                                      ? "1px solid currentColor"
                                      : "",
                                  outlineOffset: 1,
                                }}
                                onClick={() => save("icon:" + g.id, name)}
                              >
                                <Icon name={name} className="size-4" />
                              </button>
                            ))}
                            <button
                              title="Сбросить значок"
                              className={small}
                              onClick={() => save("icon:" + g.id, "")}
                            >
                              <Icon name="RotateCcw" className="size-3" />
                            </button>
                          </div>
                          <input
                            className={field + " mt-1"}
                            aria-label="Свой значок эмодзи"
                            placeholder="Или свой эмодзи, например 🚀"
                            maxLength={8}
                            value={
                              (prefs["icon:" + g.id] || "").startsWith("emoji:")
                                ? prefs["icon:" + g.id].slice(6)
                                : ""
                            }
                            onChange={(e) =>
                              save(
                                "icon:" + g.id,
                                e.target.value.trim()
                                  ? "emoji:" + e.target.value.trim()
                                  : "",
                              )
                            }
                          />
                        </div>
                      )}
                      {!closed &&
                        edgeZone(
                          g.rows,
                          view === "folders" ? g.id : null,
                          true,
                        )}
                      {!closed &&
                        (g.rows.length ? (
                          g.rows.map((t) => row(t, 0, c))
                        ) : folder && parents.has(g.id) ? null : (
                          <div className="px-3 py-2 text-muted-foreground">
                            Пока пусто
                          </div>
                        ))}
                      {!closed && g.rows.length
                        ? edgeZone(
                            g.rows,
                            view === "folders" ? g.id : null,
                            false,
                          )
                        : null}
                    </section>
                  );
                })}
    </fieldset>
  );
}
