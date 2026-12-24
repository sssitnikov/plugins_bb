import react from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { act, create } from "react-test-renderer";
import assert from "node:assert/strict";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let row, action, root, sent, spawned, opened, saved;
const threads = ["thr_a", "thr_b"].map((id) => ({
  id,
  projectId: "proj_x",
  displayTitle: "QA-321 " + id,
  status: "idle",
  providerId: "codex",
}));
const sdk = {
  providers: {
    models: async () => ({
      models: [{ id: "local", model: "example/local", displayName: "Local" }],
    }),
  },
  threads: {
    getPluginMetadata: async () => ({}),
    updatePluginMetadata: async (x) => (saved = x),
    experimental_environments: {
      list: async () => ({ environments: [] }),
      attach: async () => ({ environments: [] }),
      detach: async () => ({ environments: [] }),
    },
    spawn: async (x) => {
      spawned = x;
      return { id: "thr_c" };
    },
    message: async () => ({ message: { text: "Test" } }),
    send: async (x) => (sent = x),
  },
  environments: {
    list: async () => [],
    experimental_create: async () => {
      throw Error("not in smoke");
    },
  },
};
globalThis.__bbPluginRuntime = {
  react,
  jsxRuntime,
  pluginSdkApp: {
    UrlLink: "test-link",
    definePluginApp: (f) => f,
    useSdk: () => sdk,
    useBbNavigate: () => ({ toThread: (id) => (opened = id) }),
    experimental_useSidebarThreads: () => ({
      threads,
      projects: [{ name: "Test", id: "proj_x" }],
    }),
    experimental_Icon: () => null,
    experimental_ThreadStatusGlyph: () => null,
    experimental_ProviderIcon: "test-agent-icon",
    experimental_icons: { register: () => {} },
    experimental_useProviders: () => ({
      status: "ready",
      providers: [{ id: "codex", displayName: "Codex" }],
    }),
  },
};
const plugin = await import("../dist/app.js");
let meta;
plugin.default({
  slots: {
    experimental_threadList: () => {},
    experimental_threadHeaderRow: (r) => (row = r),
    messageAction: (r) => (action = r),
    experimental_threadRowMetadata: (r) => (meta = r),
  },
  experimental_icons: { register: () => {} },
  contentScripts: { register: () => {} },
});
await act(async () => {
  root = create(
    react.createElement(row.component, {
      projectId: "proj_x",
      threadId: "thr_a",
      environment: { id: "env_x" },
    }),
  );
});
assert.equal(
  root.root.findAllByType("test-agent-icon").length,
  1,
  "agent icon in the header bar",
);
assert.ok(meta?.id === "agent" && !!meta.component, "row metadata registered");
const click = (s) =>
  act(async () => {
    const b = root.root
      .findAllByType("button")
      .find((b) => b.children.join("").includes(s));
    assert.ok(b, s);
    assert.ok(!b.props.disabled);
    b.props.onClick();
  });
const change = (tag, value) =>
  act(async () => {
    root.root.findByType(tag).props.onChange({ target: { value } });
  });
sdk.threads.events = {
  list: async ({ threadId, order }) => {
    assert.equal(threadId, "thr_a");
    assert.equal(order, "desc");
    return [
      {
        type: "system/error",
        data: { message: "test error" },
        seq: 22,
        createdAt: 1,
      },
      {
        type: "item/completed",
        data: {
          item: {
            type: "commandExecution",
            command: "test",
            aggregatedOutput: "done",
            exitCode: 0,
          },
        },
        seq: 21,
        createdAt: 1,
      },
    ];
  },
};
await click("Лог");
assert.equal(root.root.findAllByType("details").length, 2);
await act(async () =>
  root.root
    .findAllByType("input")
    .find((x) => x.props.type === "checkbox")
    .props.onChange({ target: { checked: true } }),
);
assert.equal(root.root.findAllByType("details").length, 1);
await click("Лог");
await click("◆");
await change("input", "https://jira.example.org/browse/QA-321?source=test");
await act(async () =>
  root.root.findByType("form").props.onSubmit({ preventDefault() {} }),
);
assert.equal(
  root.root.findByType("test-link").props.href,
  "https://jira.example.org/browse/QA-321",
);
await click("◆");
await change("input", "Task");
await act(async () =>
  root.root.findByType("form").props.onSubmit({ preventDefault() {} }),
);
assert.equal(saved.set.task, "Task");
await click("Папки");
assert.ok(JSON.stringify(root.toJSON()).includes("Основная папка"));
await click("Папки");
await click("↳ Сабтред");
await change("textarea", "hello");
await change("select", "example/local");
await click("Запустить");
assert.equal(spawned.parentThreadId, "thr_a");
assert.equal(spawned.providerId, "acp-opencode");
assert.equal(spawned.model, "example/local");
assert.equal(spawned.pluginMetadata.task, "Task");
assert.equal(opened, "thr_c");
await click("+ Тред");
await change("textarea", "test");
await click("Запустить");
assert.equal(spawned.parentThreadId, undefined);
await act(async () =>
  action
    .experimental_item({
      message: {
        threadId: "thr_a",
        experimental_messageSeq: 42,
        experimental_settled: true,
      },
    })
    .run(),
);
await change("select", "thr_b");
assert.equal(sent, undefined);
await click("Приложить");
await click("Отправить");
assert.equal(sent.threadId, "thr_b");
assert.equal(sent.input[0].text, "@thread:thr_a#msg=42\n\n> Test");
await act(async () => root.unmount());
console.log("UI smoke OK");
