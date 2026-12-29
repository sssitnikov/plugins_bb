import { useState, useEffect, useRef } from "react";
import {
  definePluginApp,
  UrlLink,
  experimental_useSidebarThreads as useList,
  experimental_copyToClipboard as copy,
  experimental_useProviders as useProviders,
  useBbNavigate,
  useSdk,
  type ExperimentalThreadHeaderRowProps as Props,
  type PluginSidebarThread as Thread,
} from "@get-bb/plugin-sdk/app";
import { taskTarget, parseLink, reference, forward } from "./logic";
import { AgentMark, agentName } from "./agent";
import { customIcons } from "./icons";
import { Sidebar, useAccent, useTrackerBase } from "./sidebar";
import { Log } from "./log";
const transfer = new EventTarget();

function AgentBadge({ thread }: { thread: Thread }) {
  const { providers } = useProviders();
  return (
    <AgentMark
      providers={providers}
      providerId={thread.providerId}
      className="size-3.5"
    />
  );
}

const modes = [
  "Задача",
  "Тред",
  "Сабтред",
  "Передать",
  "Обзор",
  "Папки",
  "Лог",
] as const;
type Mode = (typeof modes)[number];
function state(t?: Thread) {
  if (t?.hasPendingInteraction) return "Нужен ответ";
  if (t?.status === "active") return "В работе";
  if (t?.status === "starting") return "Запуск";
  return t?.status === "idle" ? "Свободен" : t?.status || "BB";
}
function Deck(props: Props) {
  return <Bar key={props.threadId} {...props} />;
}
function Bar({ threadId, projectId, environment }: Props) {
  const { threads, projects } = useList(),
    sdk = useSdk(),
    nav = useBbNavigate();
  const { providers } = useProviders();
  const list = threads.filter((t) => !t.isArchived && !t.isHidden);
  const here = list.find((t) => t.id === threadId);
  const accent = useAccent(here?.sectionId);
  const parent = here?.parentThreadId;
  const children = list.filter((t) => t.parentThreadId === threadId);
  const branch = here?.environment?.branchName;
  const [label, setLabel] = useState(""),
    [edit, setEdit] = useState(""),
    [mode, setMode] = useState<Mode | null>(null);
  const [query, setQuery] = useState(""),
    [target, setTarget] = useState(""),
    [link, setLink] = useState(""),
    [quote, setQuote] = useState(""),
    [comment, setComment] = useState("");
  const [prompt, setPrompt] = useState(""),
    [title, setTitle] = useState(""),
    [model, setModel] = useState(""),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [notice, setNotice] = useState("");
  const [models, setModels] = useState<
    { id: string; model: string; displayName: string }[]
  >([]);
  type EnvRow = {
    id: string;
    name: string | null;
    path: string | null;
    branchName: string | null;
  };
  const [dirs, setDirs] = useState<EnvRow[]>([]),
    [pool, setPool] = useState<EnvRow[]>([]);
  const picking = mode === "Тред" || mode === "Сабтред";
  const environmentId = environment?.id;
  useEffect(() => {
    if (!picking) return;
    const controller = new AbortController();
    sdk.providers
      .models({
        providerId: "acp-opencode",
        ...(environmentId ? { environmentId } : { projectId }),
        preferCached: true,
        signal: controller.signal,
      })
      .then((result) => {
        if (!controller.signal.aborted) setModels(result.models);
      })
      .catch(() => {
        if (!controller.signal.aborted) setModels([]);
      });
    return () => controller.abort();
  }, [sdk, picking, environmentId, projectId]);
  const base = useTrackerBase();
  const targetTask = taskTarget(
    label,
    base,
    here?.title,
    branch,
    here?.titleFallback,
  );
  const task =
    (/^https?:\/\//i.test(label) && targetTask.key ? targetTask.key : label) ||
    targetTask.key ||
    here?.displayTitle ||
    "Указать задачу";
  const revision = useRef(0);
  useEffect(() => {
    let live = true;
    const v = revision.current;
    sdk.threads.getPluginMetadata({ threadId }).then(
      (x) => {
        if (live && v === revision.current && typeof x.task === "string")
          setLabel(x.task);
      },
      (e) => {
        if (live) setErr(String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [sdk, threadId]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 2700);
    return () => clearTimeout(id);
  }, [notice]);
  const dirsOpen = mode === "Папки";
  useEffect(() => {
    if (!dirsOpen) return;
    let dead = false;
    (async () => {
      try {
        const [links, envs] = await Promise.all([
          sdk.threads.experimental_environments.list({ threadId }),
          sdk.environments.list({ limit: 50 }),
        ]);
        if (dead) return;
        const linked = new Set(links.environments.map((l) => l.environmentId)),
          rows: EnvRow[] = envs
            .filter((e) => e.status === "ready")
            .map((e) => ({
              id: e.id,
              name: e.name,
              path: e.path,
              branchName: e.branchName,
            })),
          byId = new Map(rows.map((r) => [r.id, r]));
        setDirs(
          links.environments
            .map((l) => byId.get(l.environmentId))
            .filter((x): x is EnvRow => !!x),
        );
        setPool(
          rows.filter(
            (r) => r.id !== environmentId && !linked.has(r.id),
          ),
        );
      } catch {
        if (!dead) {
          setDirs([]);
          setPool([]);
        }
      }
    })();
    return () => {
      dead = true;
    };
  }, [sdk, dirsOpen, threadId, environmentId]);
  async function refreshDirs() {
    const [links, envs] = await Promise.all([
      sdk.threads.experimental_environments.list({ threadId }),
      sdk.environments.list({ limit: 50 }),
    ]);
    const linked = new Set(links.environments.map((l) => l.environmentId)),
      rows: EnvRow[] = envs
        .filter((e) => e.status === "ready")
        .map((e) => ({
          id: e.id,
          name: e.name,
          path: e.path,
          branchName: e.branchName,
        })),
      byId = new Map(rows.map((r) => [r.id, r]));
    setDirs(
      links.environments
        .map((l) => byId.get(l.environmentId))
        .filter((x): x is EnvRow => !!x),
    );
    setPool(rows.filter((r) => r.id !== environmentId && !linked.has(r.id)));
  }
  function attachDir(id: string) {
    run(async () => {
      await sdk.threads.experimental_environments.attach({
        threadId,
        environmentId: id,
      });
      await refreshDirs();
    });
  }
  function detachDir(id: string) {
    run(async () => {
      await sdk.threads.experimental_environments.detach({
        threadId,
        environmentId: id,
      });
      await refreshDirs();
    });
  }
  function newDir() {
    run(async () => {
      const env = await sdk.environments.experimental_create({
        projectId,
        hold: "thread",
        threadId,
        wait: true,
      });
      await sdk.threads.experimental_environments.attach({
        threadId,
        environmentId: env.id,
      });
      await refreshDirs();
    });
  }
  function open(m: Mode | null) {
    setMode(m);
    setEdit(label);
    if (m === "Сабтред") setTitle(here?.displayTitle || "");
    setErr("");
    setQuery("");
    setTarget("");
    setNotice("");
  }
  useEffect(() => {
    function receive(e: Event) {
      const ref = (e as CustomEvent<string>).detail;
      if (!busy && parseLink(ref).threadId === threadId) {
        open("Передать");
        setLink(ref);
        setQuote("");
        setComment("");
      }
    }
    transfer.addEventListener("share", receive);
    return () => transfer.removeEventListener("share", receive);
  }, [busy, threadId, label]);
  const lock = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  const name = (t: Thread) =>
    projects.find((p) => p.id === t.projectId)?.name || t.projectId;
  const matches = list
    .filter(
      (t) =>
        t.id !== threadId &&
        [t.displayTitle, t.environment?.branchName, t.id, name(t), t.providerId]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => rank(b) - rank(a));
  function rank(t: Thread) {
    return (
      Number(t.hasPendingInteraction) * 8 +
      Number(t.parentThreadId === threadId || t.id === parent) * 4 +
      Number(t.projectId === projectId) * 2 +
      Number(t.isPinned)
    );
  }
  const dest = matches.find((t) => t.id === target);
  const child = mode === "Сабтред";
  async function create() {
    const result = await sdk.threads.spawn({
      projectId,
      environment: environment
        ? { type: "reuse", environmentId: environment.id }
        : { type: "project-default" },
      prompt: prompt.trim(),
      sectionId: here?.sectionId ?? undefined,
      title: title.trim() || undefined,
      ...(child
        ? { parentThreadId: threadId, pluginMetadata: { task: label || task } }
        : {}),
      ...(model
        ? {
            providerId: "acp-opencode",
            model: model === "auto" ? undefined : model,
          }
        : {}),
    });
    setTitle("");
    setPrompt("");
    open(null);
    nav.toThread(result.id);
  }
  async function send() {
    if (!dest) throw Error("Выберите получателя");
    const src = parseLink(link);
    if (src.threadId === dest.id) throw Error("Выберите другой тред");
    await sdk.threads.message(src);
    await sdk.threads.send({
      threadId: dest.id,
      mode: "queue-if-active",
      input: [
        {
          type: "text",
          mentions: [],
          text: forward(reference(src.threadId, src.seq), comment, quote),
        },
      ],
    });
    setLink("");
    setQuote("");
    setComment("");
    open(null);
    setNotice("Передано · " + dest.displayTitle);
  }
  const input =
    "w-full min-w-0 rounded-md border border-border bg-background px-2 py-1.5 text-xs";
  const btn =
    "shrink-0 rounded-md px-2 py-1 hover:bg-muted disabled:opacity-50";
  const primary =
    btn +
    " bg-primary text-primary-foreground hover:opacity-85 hover:bg-primary";
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 border-b border-border px-3 py-1.5 text-xs text-foreground"
      onKeyDown={(e) => {
        if (!busy && e.key === "Escape") open(null);
      }}
    >
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto whitespace-nowrap">
        {parent && (
          <button
            className={btn}
            title="Родительский тред"
            onClick={() => nav.toThread(parent)}
          >
            ↑
          </button>
        )}
        <button
          title={task + " · Изменить задачу"}
          className="shrink-0 max-w-64 truncate rounded-md px-2 py-1 font-medium"
          aria-label="Изменить задачу"
          style={{
            backgroundColor: accent + "22",
            boxShadow: "inset 3px 0 " + accent,
          }}
          onClick={() => open(mode === "Задача" ? null : "Задача")}
        >
          ◆ {targetTask.href && task === targetTask.key ? null : task}
        </button>
        {targetTask.href && (
          <UrlLink
            href={targetTask.href}
            title={"Открыть в Jira · " + targetTask.href}
            className="shrink-0 rounded-md px-1.5 py-1 font-medium hover:underline"
            style={{ backgroundColor: accent + "22" }}
          >
            {targetTask.key} ↗
          </UrlLink>
        )}
        <span
          className="mr-auto flex min-w-0 items-center gap-1 truncate text-muted-foreground"
          title={branch || ""}
        >
          {state(here)}
          {here && (
            <>
              · <AgentMark providers={providers} providerId={here.providerId} className="size-3.5" />
              <span className="truncate">
                {agentName(providers, here.providerId)}
              </span>
            </>
          )}
        </span>
        {modes.slice(1).map((m) => (
          <button
            key={m}
            aria-expanded={mode === m}
            className={btn + (mode === m ? " bg-muted font-medium" : "")}
            onClick={() => open(mode === m ? null : m)}
          >
            {m === "Тред"
              ? "+ Тред"
              : m === "Сабтред"
                ? "↳ Сабтред"
                : m === "Передать"
                  ? "↗ Передать"
                  : m === "Лог"
                    ? "Лог"
                    : m === "Папки"
                      ? "Папки"
                      : "Обзор · " + children.length}
          </button>
        ))}
      </div>
      {mode && (
        <div className="mt-2 flex max-h-[40vh] flex-col gap-2 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex items-center justify-between">
            <strong>
              {mode} · {projects.find((p) => p.id === projectId)?.name}
            </strong>
            <button
              aria-label="Закрыть"
              className={btn}
              onClick={() => open(null)}
            >
              ✕
            </button>
          </div>
          {mode === "Лог" && <Log threadId={threadId} />}
          {mode === "Папки" && (
            <div className="flex flex-col gap-4">
              <div className="text-muted-foreground">
                Основная папка ·{" "}
                {environment
                  ? here?.environment?.name || environment.id
                  : "проекта по умолчанию"}
              </div>
              {dirs.length ? (
                dirs.map((d) => (
                  <div
                    key={d.id}
                    className="flex min-w-0 items-center gap-2 py-2"
                  >
                    <span
                      className="min-w-0 flex-1 truncate"
                      title={d.path || d.id}
                    >
                      {d.name || d.path || d.id}
                      {d.branchName ? " · " + d.branchName : ""}
                    </span>
                    <button
                      className={btn}
                      title="Отвязать папку"
                      aria-label={"Отвязать " + (d.name || d.path || d.id)}
                      disabled={busy}
                      onClick={() => detachDir(d.id)}
                    >
                      ✕
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-muted-foreground">
                  Дополнительных папок нет
                </div>
              )}
              <button className={btn + " self-start"} disabled={busy} onClick={newDir}>
                + Новая рабочая папка
              </button>
              {pool.length ? (
                <>
                  <div className="pt-1 text-muted-foreground">
                    Прикрепить существующую:
                  </div>
                  {pool.map((p) => (
                    <button
                      key={p.id}
                      className={btn + " justify-start py-2 text-left"}
                      title={p.path || p.id}
                      disabled={busy}
                      onClick={() => attachDir(p.id)}
                    >
                      + {p.name || p.path || p.id}
                      {p.branchName ? " · " + p.branchName : ""}
                    </button>
                  ))}
                </>
              ) : null}
            </div>
          )}
          {mode === "Задача" && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const raw = edit.trim();
                  const task = /^https?:\/\//i.test(raw)
                    ? taskTarget(raw, base).href || raw
                    : raw;
                  if (
                    /^https?:\/\//i.test(task) &&
                    !taskTarget(task, base).href
                  )
                    throw Error(
                      "Нужна ссылка HTTPS вида https://jira.example.org/browse/QA-321",
                    );
                  revision.current++;
                  await sdk.threads.updatePluginMetadata({
                    threadId,
                    set: { task },
                  });
                  setLabel(task);
                  globalThis.dispatchEvent?.(
                    new CustomEvent("task-deck:task", {
                      detail: { threadId, task },
                    }),
                  );
                  open(null);
                });
              }}
            >
              <input
                className={input}
                autoFocus
                maxLength={1024}
                aria-label="Задача"
                placeholder="QA-321, ссылка Jira или подпись · пусто для автоопределения"
                value={edit}
                onChange={(e) => setEdit(e.target.value)}
              />
              <button className={primary}>Сохранить</button>
            </form>
          )}
          {(mode === "Тред" || child) && (
            <>
              <div className="text-muted-foreground">
                {child
                  ? "Родитель · " + (here?.displayTitle || threadId) + " · "
                  : ""}
                {environment
                  ? "Общая папка · " +
                    (branch || here?.environment?.name || environment.id)
                  : "Среда проекта по умолчанию"}
              </div>
              <input
                className={input}
                placeholder="Название (необязательно)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <textarea
                className={input}
                autoFocus
                rows={3}
                value={prompt}
                placeholder="Что поручить агенту?"
                onChange={(e) => setPrompt(e.target.value)}
              />
              <div className="flex items-center gap-2">
                <select
                  className={input}
                  aria-label="Агент"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                >
                  <option value="">Агент проекта</option>
                  <option value="auto">OpenCode · По умолчанию</option>
                  {models.map((x) => (
                    <option key={x.id} value={x.model}>
                      OpenCode · {x.displayName}
                    </option>
                  ))}
                </select>
                <button
                  className={primary}
                  disabled={!prompt.trim()}
                  onClick={() => run(create)}
                >
                  Запустить {child ? "сабтред" : "тред"}
                </button>
              </div>
            </>
          )}
          {mode === "Передать" && (
            <>
              <div className="flex gap-2">
                <input
                  className={input}
                  value={link}
                  placeholder="Ссылка BB или @thread:thr_…#msg=…"
                  onChange={(e) => {
                    setLink(e.target.value);
                    setQuote("");
                  }}
                />
                <button
                  className={btn}
                  disabled={!link}
                  onClick={() =>
                    run(async () => {
                      if (!(await copy({ text: reference(...pair(link)) })))
                        throw Error("Буфер недоступен");
                      setNotice("Ссылка скопирована");
                    })
                  }
                >
                  Копировать
                </button>
              </div>
              <button
                className={btn + " self-start"}
                disabled={!link}
                onClick={() =>
                  run(async () => {
                    if (quote) return setQuote("");
                    const { message } = await sdk.threads.message(
                      parseLink(link),
                    );
                    if (!message.text) throw Error("Нет текста для цитаты");
                    setQuote(message.text);
                  })
                }
              >
                {quote ? "Убрать цитату" : "+ Приложить текст сообщения"}
              </button>
              <textarea
                className={input}
                placeholder="Комментарий получателю"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </>
          )}
          {(mode === "Обзор" || mode === "Передать") && (
            <>
              <input
                className={input}
                value={query}
                placeholder="Поиск по тредам, проектам, веткам и агентам"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setTarget("");
                }}
              />
              {mode === "Обзор" ? (
                <div className="max-h-48 overflow-y-auto">
                  {!matches.length && "Нет других тредов"}
                  {matches.map((t) => (
                    <button
                      key={t.id}
                      className={
                        btn + " flex w-full items-center gap-2 text-left"
                      }
                      onClick={() => nav.toThread(t.id)}
                    >
                      <span className="truncate">
                        {t.parentThreadId === threadId
                          ? "↳ "
                          : t.id === parent
                            ? "↑ "
                            : ""}
                        {t.displayTitle}
                      </span>
                      <span className="ml-auto shrink-0 text-muted-foreground">
                        {name(t)} · {state(t)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <select
                    className={input}
                    value={target}
                    aria-label="Получатель"
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    <option value="">
                      Выберите получателя ({matches.length})
                    </option>
                    {matches.map((t) => (
                      <option key={t.id} value={t.id}>
                        {name(t)} · {t.displayTitle} · {t.id.slice(-5)}
                      </option>
                    ))}
                  </select>
                  {link && (
                    <pre className="max-h-32 shrink-0 overflow-auto whitespace-pre-wrap break-words rounded-md bg-background p-2">
                      {forward(link, comment, quote)}
                    </pre>
                  )}
                  <button
                    className={primary + " self-end"}
                    disabled={!dest || !link}
                    onClick={() => run(send)}
                  >
                    Отправить
                    {dest ? " → " + name(dest) + " / " + dest.displayTitle : ""}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}
      {err && (
        <div role="alert" className="break-words py-1 text-destructive">
          {err}
        </div>
      )}
      {(busy || notice) && (
        <div role="status" className="truncate py-1">
          {busy ? "Выполняется…" : notice}
        </div>
      )}
    </fieldset>
  );
}
function pair(link: string): [string, number] {
  const { threadId, seq } = parseLink(link);
  return [threadId, seq];
}
export default definePluginApp((app) => {
  for (const [name, component] of Object.entries(customIcons))
    app.experimental_icons.register({ name, component });
  app.slots.experimental_threadList({
    id: "folders",
    title: "Task Deck · Папки",
    description: "Цветные папки, проекты и деревья тредов",
    component: Sidebar,
  });
  app.slots.experimental_threadHeaderRow({
    id: "task-deck",
    order: 10,
    component: Deck,
  });
  app.slots.messageAction({
    id: "transfer",
    title: "Передать в тред",
    icon: "Send",
    experimental_surfaces: ["thread-view"],
    experimental_item: ({ message: m }) =>
      m.experimental_settled
        ? {
            label: "Передать в тред",
            run() {
              transfer.dispatchEvent(
                new CustomEvent("share", {
                  detail: reference(m.threadId, m.experimental_messageSeq),
                }),
              );
            },
          }
        : null,
  });
  app.slots.experimental_threadRowMetadata({
    id: "agent",
    order: 10,
    component: AgentBadge,
  });
});
