import react from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { act, create } from "react-test-renderer";
import assert from "node:assert/strict";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let slot, root, stored, compose;
Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: () => stored, setItem: (k, v) => (stored = v) },
});
const sections = [],
  updates = [];
const threads = ["a", "b", "c"].map((id, i) => ({
  id,
  projectId: "p",
  parentThreadId: [null, "a", "b"][i],
  displayTitle: id,
  indicator: "none",
  providerId: "codex",
}));
const sdk = {
  threads: {
    update: async (x) => {
      updates.push(x);
      threads.find((t) => t.id === x.threadId).sectionId = x.sectionId;
    },
  },
  threadSections: {
    create: async ({ name }) => {
      const s = { id: "folder", name };
      sections.push(s);
      return s;
    },
  },
};
globalThis.__bbPluginRuntime = {
  react,
  jsxRuntime,
  pluginSdkApp: {
    definePluginApp: (f) => f,
    useSdk: () => sdk,
    useBbNavigate: () => ({ toCompose: (x) => (compose = x) }),
    experimental_useSidebarThreads: () => ({
      threads,
      sections,
      projects: [{ name: "Test", id: "p" }],
      status: "ready",
    }),
    experimental_ThreadActionsMenu: () => null,
    experimental_ThreadActionsContextMenu: (p) => p.children,
    experimental_Icon: () => null,
    experimental_ThreadStatusGlyph: () => null,
  },
};
const plugin = await import("../dist/app.js");
plugin.default({
  slots: {
    experimental_threadList: (r) => (slot = r),
    experimental_threadHeaderRow: () => {},
    messageAction: () => {},
  },
});
await act(async () => {
  root = create(
    react.createElement(slot.component, {
      activeThreadId: "b",
      activeProjectId: "p",
      onNavigate() {},
    }),
  );
});
const click = (s) =>
  act(async () => {
    const b = root.root
      .findAllByType("button")
      .find((b) => b.props.title === s || b.children.includes(s));
    assert.ok(b, s);
    b.props.onClick();
  });
const change = (p, value) =>
  act(async () => {
    root.root
      .findByProps(p)
      .props.onChange({ target: { value, checked: true } });
  });
await click("Новая папка");
await change({ placeholder: "Название папки" }, "QA");
await change({ type: "checkbox" }, true);
await act(async () =>
  root.root.findByType("form").props.onSubmit({ preventDefault() {} }),
);
assert.deepEqual(
  updates.map((t) => t.threadId),
  ["a", "b", "c"],
);
await click("Название и цвет папки");
await click("#ec4899");
assert.equal(JSON.parse(stored)["color:folder"], "#ec4899");
await click("Новый тред · Test");
assert.equal(compose.placement.sectionId, "folder");
await click("Сабтреды");
assert.equal(root.root.findAllByType("a").length, 1);
await click("Organize ⌄");
await click("Недавние");
assert.equal(root.root.findAllByType("a").length, 3);
await act(async () => root.unmount());
console.log("Sidebar OK");
