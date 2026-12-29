import react from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { act, create } from "react-test-renderer";
import assert from "node:assert/strict";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let slot, root;
const texts = new Map([["thr_a#1", "Hello world, this is an English reply."]]);
const queries = [];
globalThis.fetch = async (url) => {
  queries.push(String(url));
  return {
    ok: true,
    json: async () => [["Привет, мир, это английский ответ.", "en"]],
  };
};
const sdk = {
  threads: {
    message: async ({ threadId, seq }) => ({
      message: { text: texts.get(threadId + "#" + seq) ?? "" },
    }),
  },
};
globalThis.__bbPluginRuntime = {
  react,
  jsxRuntime,
  pluginSdkApp: {
    definePluginApp: (f) => f,
    useSdk: () => sdk,
    experimental_useThread: () => ({
      status: "ready",
      thread: { status: "idle" },
    }),
    experimental_Icon: () => null,
    Markdown: "test-md",
  },
};
const plugin = await import("../dist/app.js");
let cs;
plugin.default({
  slots: {
    experimental_messageMetadata: (r) => (slot = r),
  },
  contentScripts: {
    register: (r) => (cs = r),
  },
});
assert.ok(slot, "metadata slot registered");
assert.equal(cs?.id, "reasoning-ru", "content script registered");
const mount = (threadId, seq, role) =>
  act(async () => {
    root = create(
      react.createElement(slot.component, {
        message: { threadId, messageSeq: seq, role },
      }),
    );
  });
await mount("thr_a", 1, "user");
assert.equal(root.root.findAllByType("test-md").length, 0);
await mount("thr_b", 2, "assistant");
assert.equal(root.root.findAllByType("test-md").length, 0);
await mount("thr_a", 1, "assistant");
await act(async () => new Promise((r) => setTimeout(r, 20)));
const md = root.root.findByType("test-md");
assert.equal(md.props.content, "Привет, мир, это английский ответ.");
assert.ok(queries[0].includes("clients5.google.com"), "google endpoint");
await act(async () =>
  root.root
    .findByProps({ "aria-expanded": true })
    .props.onClick(),
);
assert.equal(root.root.findAllByType("test-md").length, 0);
await mount("thr_a", 1, "assistant");
assert.equal(
  root.root.findByType("test-md").props.content,
  "Привет, мир, это английский ответ.",
);
assert.equal(queries.length, 1, "cached translation avoids refetch");
await act(async () => root.unmount());
console.log("Auto-translate OK");
