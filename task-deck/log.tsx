import { useEffect, useState } from "react";
import {
  useSdk,
  experimental_copyToClipboard as copy,
} from "@get-bb/plugin-sdk/app";
type Entry = {
  seq: number;
  time: string;
  title: string;
  body: string;
  failed: boolean;
};
type EventRow = Awaited<
  ReturnType<ReturnType<typeof useSdk>["threads"]["events"]["list"]>
>[number];
function entry(e: EventRow): Entry[] {
  const time = new Date(e.createdAt).toLocaleTimeString("ru-RU");
  let title: string = e.type,
    body = "",
    failed = false;
  if (e.type === "item/completed" || e.type === "item/started") {
    const item = e.data.item;
    if (item.type === "commandExecution") {
      if (e.type === "item/started") title = "Запуск команды";
      else {
        failed =
          item.status === "failed" ||
          (item.exitCode != null && item.exitCode !== 0);
        title = "Команда · " + (item.exitCode ?? item.status);
      }
      body = [item.command, item.aggregatedOutput].filter(Boolean).join("\n");
    } else if (item.type === "agentMessage" && e.type === "item/completed") {
      title = "Ответ агента";
      body = item.text;
    } else return [];
  } else if (e.type === "turn/completed") {
    const data = e.data;
    failed = !!data.error || data.status === "failed";
    title = failed ? "Ошибка" : "Завершение · " + (data.status || "готово");
    body = data.error?.message || "";
  } else if (e.type === "turn/started") title = "Начало работы";
  else if (e.type === "provider/error" || e.type === "system/error") {
    failed = true;
    title = "Ошибка";
    body = e.data.message;
  } else return [];
  if (body.length > 24000)
    body = body.slice(0, 2000) + "\n… вывод сокращён …\n" + body.slice(-22000);
  return [{ seq: e.seq, time, title, body, failed }];
}
export function Log({ threadId }: { threadId: string }) {
  const sdk = useSdk();
  const [items, set] = useState<Entry[]>([]),
    [auto, live] = useState(true),
    [q, search] = useState(""),
    [errors, filter] = useState(false),
    [revision, refresh] = useState(0),
    [error, report] = useState(""),
    [ready, loaded] = useState(false),
    [note, tell] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function read() {
      try {
        const rows = await sdk.threads.events.list({
          threadId,
          order: "desc",
          limit: 100,
          types: [
            "item/completed",
            "item/started",
            "turn/started",
            "turn/completed",
            "provider/error",
            "system/error",
          ],
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          set(rows.flatMap(entry));
          report("");
        }
      } catch (e) {
        if (!controller.signal.aborted) report(String(e));
      } finally {
        if (!controller.signal.aborted) {
          loaded(true);
          if (auto) timer = setTimeout(read, 5000);
        }
      }
    }
    read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [threadId, sdk, revision, auto]);
  const shown = items.filter(
    (x) =>
      (!errors || x.failed) &&
      (x.title + " " + x.body).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          className="min-w-20 flex-1 rounded-md border border-border bg-background px-2 py-1"
          placeholder="Поиск в логе"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={errors}
            onChange={(e) => filter(e.target.checked)}
          />{" "}
          Ошибки
        </label>
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => live(e.target.checked)}
          />{" "}
          Авто · 5 с
        </label>
        <button onClick={() => refresh((x) => x + 1)}>↻ Обновить</button>
      </div>
      {error && (
        <div role="alert" className="text-destructive">
          {error}
        </div>
      )}
      {note && <div role="status">{note}</div>}
      <div className="min-h-16 overflow-y-auto">
        {!shown.length &&
          !error &&
          (!ready ? "Загрузка…" : "Нет подходящих событий")}
        {shown.map((x) => (
          <details key={x.seq} className="border-b border-border py-1.5">
            <summary className="cursor-pointer truncate" title={x.title}>
              <span className="font-mono text-muted-foreground">{x.time} </span>
              <strong className={x.failed ? "text-destructive" : ""}>
                {x.title}
              </strong>{" "}
              {x.body.split("\n", 1)[0].slice(0, 120)}
            </summary>
            <div className="flex justify-between text-muted-foreground">
              <span>#{x.seq}</span>
              <button
                onClick={async () => {
                  try {
                    tell(
                      (await copy({ text: x.title + "\n" + x.body }))
                        ? "Скопировано · #" + x.seq
                        : "Буфер недоступен",
                    );
                  } catch {
                    tell("Буфер недоступен");
                  }
                }}
              >
                Копировать запись
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-all rounded-md bg-background p-2">
              {x.body}
            </pre>
          </details>
        ))}
      </div>
    </>
  );
}
