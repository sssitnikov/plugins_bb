export function issue(...sources: (string | null | undefined)[]) {
  for (const source of sources) {
    const m = source?.match(
      /(?:^|[^a-z0-9])([a-z][a-z0-9_]{1,14}-\d+)(?![a-z0-9])/i,
    );
    if (m) return m[1].toUpperCase();
  }
  return "";
}
export function parseLink(raw: string) {
  const m = raw
    .trim()
    .match(
      /^(?:@thread:|(?:[a-z][a-z0-9+.-]*:\/\/[^\s?#]*)?(?:\/projects\/[\w-]+)?\/threads\/)(thr_[\w-]+)[?#]msg=(\d+)$/i,
    );
  if (!m || !Number.isSafeInteger(+m[2]) || +m[2] < 1)
    throw Error("Вставьте ссылку BB на конкретное сообщение с msg=…");
  return { threadId: m[1], seq: +m[2] };
}
export function reference(id: string, seq: number) {
  return "@thread:" + id + "#msg=" + seq;
}
export function forward(link: string, comment: string, quote: string) {
  return [
    comment.trim(),
    link,
    quote
      ? quote
          .split("\n")
          .map((x) => "> " + x)
          .join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
