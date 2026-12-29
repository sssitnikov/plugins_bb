import test from "node:test";
import assert from "node:assert/strict";
import { chunks, segments, isRussian } from "./translate.ts";

test("Сегменты отделяют код от прозы", () => {
  const parts = segments("до `code` после\n```js\nconst a = 1;\n```\nконец");
  assert.deepEqual(
    parts.map((p) => p.code),
    [false, true, false, true, false],
  );
  assert.equal(parts[1].text, "`code`");
});

test("Чанки не превышают лимит и собираются обратно", () => {
  const text = Array.from({ length: 80 }, (_, i) => `Sentence ${i} text. `).join("");
  const list = chunks(text, 300);
  assert.ok(list.every((c) => c.length <= 310));
  assert.equal(list.join(" ").replace(/\s+/g, " ").trim().length, text.trim().length);
});

test("Русский текст распознаётся", () => {
  assert.equal(isRussian("Привет, мир, как дела?"), true);
  assert.equal(isRussian("Hello world, how are you doing today?"), false);
});
