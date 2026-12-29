// Translation helpers: split a message into code and prose, translate the
// prose through a public endpoint, keep code intact.

export function isRussian(text: string) {
  const cyr = (text.match(/[\u0400-\u04ff]/g) || []).length;
  const lat = (text.match(/[A-Za-z]/g) || []).length;
  return cyr >= lat;
}

export function segments(text: string) {
  const parts: { code: boolean; text: string }[] = [];
  const re = /```[\s\S]*?(?:```|$)|`[^`\n]+`/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) parts.push({ code: false, text: text.slice(last, i) });
    parts.push({ code: true, text: m[0] });
    last = i + m[0].length;
  }
  if (last < text.length) parts.push({ code: false, text: text.slice(last) });
  return parts;
}

export function chunks(text: string, limit: number) {
  if (text.length <= limit) return [text];
  const out: string[] = [];
  let cur = "";
  const push = () => {
    if (cur) out.push(cur);
    cur = "";
  };
  for (const para of text.split(/\n{2,}/)) {
    if (para.length <= limit) {
      if ((cur + "\n\n" + para).length > limit) push();
      cur = cur ? cur + "\n\n" + para : para;
      continue;
    }
    for (const sentence of para.split(/(?<=[.!?;:]\s|\n)/)) {
      if (sentence.length > limit) {
        push();
        for (let i = 0; i < sentence.length; i += limit)
          out.push(sentence.slice(i, i + limit));
        continue;
      }
      if ((cur + " " + sentence).trim().length > limit) push();
      cur = cur ? cur + " " + sentence : sentence;
    }
  }
  push();
  return out;
}

async function googleChunk(text: string, signal?: AbortSignal) {
  const res = await fetch(
    "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=ru&q=" +
      encodeURIComponent(text),
    { signal },
  );
  if (!res.ok) throw Error("Google Translate HTTP " + res.status);
  const rows = await res.json();
  if (!Array.isArray(rows) || !rows.length) throw Error("Пустой ответ");
  if (typeof rows[0] === "string")
    return { text: rows[0], source: typeof rows[1] === "string" ? rows[1] : "" };
  const text0 = rows
    .map((r: unknown) => (Array.isArray(r) ? r[0] : ""))
    .filter((s): s is string => typeof s === "string")
    .join("");
  const source = Array.isArray(rows[0]) ? rows[0][1] : "";
  return { text: text0, source: typeof source === "string" ? source : "" };
}

async function myMemoryChunk(text: string, signal?: AbortSignal) {
  const res = await fetch(
    "https://api.mymemory.translated.net/get?q=" +
      encodeURIComponent(text.slice(0, 450)) +
      "&langpair=en|ru",
    { signal },
  );
  if (!res.ok) throw Error("MyMemory HTTP " + res.status);
  const data = await res.json();
  const t = data?.responseData?.translatedText;
  if (typeof t !== "string" || !t || /MYMEMORY WARNING|QUERY LENGTH/i.test(t))
    throw Error("MyMemory не смог перевести");
  return t;
}

export async function translateMessage(text: string, signal?: AbortSignal) {
  if (text.length > 20_000) return "";
  let source = "";
  const out: string[] = [];
  for (const part of segments(text)) {
    if (part.code) {
      out.push(part.text);
      continue;
    }
    for (const chunk of chunks(part.text, 1200)) {
      let translated = "";
      try {
        const r = await googleChunk(chunk, signal);
        translated = r.text;
        source = source || r.source;
      } catch (e) {
        if (signal?.aborted) throw e;
        for (const small of chunks(chunk, 450))
          translated += (translated ? " " : "") + (await myMemoryChunk(small, signal));
      }
      out.push(translated);
    }
  }
  return source === "ru" ? "" : out.join("").trim();
}
