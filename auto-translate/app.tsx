import { useState, useEffect } from "react";
import {
  definePluginApp,
  Markdown,
  experimental_Icon as Icon,
  experimental_useThread as useThread,
  useSdk,
} from "@get-bb/plugin-sdk/app";
import { isRussian, translateMessage } from "./translate";
import { mount as mountReasoning } from "./content";

const cache = new Map<string, string>();
function Translate({
  message,
}: {
  message: { threadId: string; messageSeq: number; role: string };
}) {
  const sdk = useSdk(),
    live = useThread(message.threadId);
  const streaming =
    live.status === "ready" && live.thread.status === "active";
  const key = message.threadId + "#" + message.messageSeq;
  const [ru, setRu] = useState<string | null>(() => cache.get(key) ?? null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (message.role !== "assistant") return;
    if (cache.has(key)) {
      setRu(cache.get(key)!);
      return;
    }
    const controller = new AbortController();
    let prev = "";
    async function run() {
      for (let attempt = 0; ; attempt++) {
        const res = await sdk.threads.message({
          threadId: message.threadId,
          seq: message.messageSeq,
          signal: controller.signal,
        });
        const text = res.message?.text ?? "";
        if (!text) return;
        const settled = !streaming || text === prev || attempt >= 8;
        prev = text;
        if (settled) break;
        await new Promise((r) => setTimeout(r, 3000));
        if (controller.signal.aborted) return;
      }
      if (isRussian(prev)) {
        cache.set(key, "");
        return;
      }
      const translated = await translateMessage(prev, controller.signal);
      if (controller.signal.aborted) return;
      cache.set(key, translated);
      if (translated) setRu(translated);
    }
    run().catch(() => {
      if (!controller.signal.aborted) cache.set(key, "");
    });
    return () => controller.abort();
  }, [key, message.role, sdk, streaming]);
  if (!ru) return null;
  return (
    <div className="mb-1 rounded-md border border-border bg-muted/30 p-2 text-xs">
      <button
        className="flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="Languages" className="size-3.5" />
        Перевод {open ? "▴" : "▾"}
      </button>
      {open && (
        <div className="mt-1">
          <Markdown content={ru} />
        </div>
      )}
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_messageMetadata({
    id: "translate-ru",
    component: Translate,
  });
  app.contentScripts.register({ id: "reasoning-ru", mount: mountReasoning });
});
