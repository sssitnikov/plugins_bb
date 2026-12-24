import { useState, useSyncExternalStore, type ReactNode } from "react";
import {
  experimental_useSidebarThreads as useList,
  experimental_Icon as Icon,
  experimental_ThreadActionsMenu as Menu,
  experimental_ThreadActionsContextMenu as Context,
  experimental_ThreadStatusGlyph as Glyph,
  useSdk,
  useBbNavigate,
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
const small =
  "inline-flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-muted hover:text-foreground";
const field =
  "min-w-0 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs";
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
  const [panel, show] = useState(""),
    [query, search] = useState(""),
    [name, rename] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [include, check] = useState(false);
  const view = prefs.view || "folders",
    accent = color(prefs);
  const all = threads.filter((t) => !t.isArchived && !t.isHidden);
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
    save("closed:folders:" + (id || ""), "");
  }
  const q = query.trim().toLowerCase();
  const matching = new Set<string>();
  if (q)
    for (const t of all)
      if (
        [
          t.displayTitle,
          t.environment?.branchName,
          projectNames.get(t.projectId),
          t.providerId,
          sections.find((s) => s.id === root(t).sectionId)?.name,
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
  const visible = all
    .filter((t) => !q || matching.has(t.id))
    .sort(
      (a, b) =>
        Number(b.isPinned) - Number(a.isPinned) || b.updatedAt - a.updatedAt,
    );
  const roots = visible.filter((t) => !byId.has(t.parentThreadId || ""));
  const groups =
    view === "projects"
      ? projects
          .map((p) => ({
            id: p.id,
            name: p.name,
            rows: roots.filter((t) => t.projectId === p.id),
          }))
          .filter((g) => g.rows.length)
      : [...sections, { id: "", name: "Без папки" }].map((s) => ({
          ...s,
          rows: roots.filter((t) =>
            s.id
              ? t.sectionId === s.id
              : !sections.some((f) => f.id === t.sectionId),
          ),
        }));
  function editor(id: string) {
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
    return (
      <div key={t.id}>
        <Context thread={t}>
          <div
            className="group flex min-w-0 items-center rounded-md py-0.5 hover:bg-muted"
            style={{
              paddingLeft: Math.min(depth, 6) * 10,
              backgroundColor: selected ? c + "22" : undefined,
              boxShadow: selected ? "inset 3px 0 " + c : undefined,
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
            <a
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
              <div
                className={
                  "truncate " + (t.isUnread || selected ? "font-semibold" : "")
                }
              >
                {t.displayTitle}
              </div>
              {prefs.compact !== "1" && (
                <div className="truncate text-[10px] text-muted-foreground">
                  {projectNames.get(t.projectId)} · {t.providerId}
                  {t.hasPendingInteraction ? " · Нужен ответ" : ""}
                </div>
              )}
            </a>
            <Glyph indicator={t.indicator} size="compact" />
            <button
              className={small + " text-muted-foreground"}
              title="Переместить дерево в папку"
              onClick={() => toggle("move:" + t.id)}
            >
              <Icon name="FolderInput" className="size-3.5" />
            </button>
            <Menu
              thread={t}
              trigger={(props) => (
                <button {...props} className={small} title="Действия треда">
                  <Icon name="Ellipsis" className="size-4" />
                </button>
              )}
            />
          </div>
        </Context>
        {panel === "move:" + t.id && (
          <div className="rounded-md border border-border p-2">
            <div className="mb-1 break-words text-muted-foreground">
              Всё дерево · {main.displayTitle} ({family(main).length})
            </div>
            {[...sections, { id: "", name: "Без папки" }].map((s) => (
              <button
                key={s.id}
                className="block w-full truncate rounded px-1 py-1 text-left hover:bg-muted"
                onClick={() => run(() => move(main, s.id || null))}
              >
                {(main.sectionId || "") === s.id ? "✓ " : ""}
                {s.name}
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
        {!closed && nest.map((x) => row(x, depth + 1, c))}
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
        className={field}
        placeholder="Поиск по тредам"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {status === "error"
        ? "Ошибка загрузки"
        : status === "loading"
          ? "Загрузка…"
          : q && !visible.length
            ? "Ничего не найдено"
            : view === "recent"
              ? visible.map((t) => row(t, 0, color(prefs, root(t).sectionId)))
              : groups.map((g) => {
                  const key = "closed:" + view + ":" + g.id,
                    closed = !q && prefs[key] === "1",
                    folder = view === "folders" && !!g.id,
                    c = folder ? color(prefs, g.id) : accent;
                  if (q && !g.rows.length) return null;
                  const projectId =
                    view === "projects"
                      ? g.id
                      : activeProjectId ||
                        projects.find((p) => p.isPersonal)?.id ||
                        projects[0]?.id;
                  return (
                    <section key={g.id} className="mt-2">
                      <div className="flex items-center gap-1">
                        <button
                          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1 font-medium hover:bg-muted"
                          aria-expanded={!closed}
                          onClick={() => save(key, closed ? "" : "1")}
                        >
                          <Icon
                            name={closed ? "ChevronRight" : "ChevronDown"}
                            className="size-3"
                          />
                          <Icon
                            name={
                              folder
                                ? closed
                                  ? "Folder"
                                  : "FolderOpen"
                                : view === "projects"
                                  ? "Layers"
                                  : "Inbox"
                            }
                            style={{ color: c }}
                            className="size-4 shrink-0"
                          />
                          <span className="truncate">{g.name}</span>
                          <span className="text-muted-foreground">
                            {g.rows.length}
                          </span>
                        </button>
                        {folder && (
                          <button
                            className={small}
                            title="Название и цвет папки"
                            onClick={() => {
                              toggle("edit:" + g.id);
                              rename(g.name);
                            }}
                          >
                            <Icon name="Palette" className="size-3.5" />
                          </button>
                        )}
                        {projectId && (
                          <button
                            className={small}
                            title={
                              "Новый тред · " + projectNames.get(projectId)
                            }
                            onClick={() => {
                              save(key, "");
                              nav.toCompose({
                                projectId,
                                focusPrompt: true,
                                ...(folder
                                  ? {
                                      placement: {
                                        sectionId: g.id,
                                        pinned: false,
                                      },
                                    }
                                  : {}),
                              });
                              onNavigate();
                            }}
                          >
                            <Icon name="Plus" className="size-4" />
                          </button>
                        )}
                      </div>
                      {folder && panel === "edit:" + g.id && (
                        <div className="rounded-lg border border-border p-2">
                          {editor(g.id)}
                          <Colors
                            value={c}
                            change={(v) => save("color:" + g.id, v)}
                          />
                        </div>
                      )}
                      {!closed &&
                        (g.rows.length ? (
                          g.rows.map((t) => row(t, 0, c))
                        ) : (
                          <div className="px-3 py-2 text-muted-foreground">
                            Пока пусто
                          </div>
                        ))}
                    </section>
                  );
                })}
    </fieldset>
  );
}
