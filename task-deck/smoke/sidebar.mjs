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
      const s = {
        id: sections.length ? "folder" + sections.length : "folder",
        name,
      };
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
    experimental_ThreadActionsMenu: (p) =>
      p.trigger({ onClick: p.inline[0].action.run }),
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
assert.equal(
  root.root.findAllByProps({ title: "Переместить дерево в папку" }).length,
  0,
);
assert.equal(root.root.findAllByProps({ title: "Действия треда" }).length, 3);
assert.equal(
  root.root
    .findByProps({ "aria-label": "Действия треда · a" })
    .findAllByType("circle").length,
  3,
);
await click("Действия треда");
assert.ok(root.root.findAllByProps({ title: "Без папки" }).length >= 2);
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
const folder = (id) => root.root.findByProps({ "data-folder": id });
async function sub(id, name) {
  await act(async () =>
    folder(id).findByProps({ title: "Новая подпапка" }).props.onClick(),
  );
  await change({ placeholder: "Название папки" }, name);
  await act(async () =>
    root.root.findByType("form").props.onSubmit({ preventDefault() {} }),
  );
}
const handle = (id) =>
  folder(id)
    .findAllByType("button")
    .find((b) => b.props.draggable);
async function drag(source, target, allowed = true) {
  const data = new Map();
  const event = {
    preventDefault() {},
    dataTransfer: {
      setData: (k, v) => data.set(k, v),
      getData: (k) => data.get(k),
    },
  };
  await act(async () => source.props.onDragStart(event));
  const zone = target
    ? handle(target).parent
    : root.root.findByProps({ "data-drop-root": "" });
  if (allowed) {
    await act(async () => zone.props.onDragOver(event));
    await act(async () => zone.props.onDrop(event));
  } else {
    assert.equal(zone.props.onDrop, undefined);
    await act(async () => source.props.onDragEnd());
  }
}
await sub("folder", "Android");
await sub("folder1", "Regression");
for (const title of [
  "QA",
  "QA / Android",
  "QA / Android / Regression",
  "Без папки",
]) {
  const button = root.root.findByProps({ title });
  assert.deepEqual(
    button.findAllByType("span").map((s) => s.children.join("")),
    [title.split(" / ").at(-1)],
  );
}
assert.equal(handle("folder2").props.title, "QA / Android / Regression");
await drag(handle("folder"), "folder2", false);
await drag(root.root.findByProps({ "data-sidebar-thread-id": "b" }), "folder2");
assert.deepEqual(
  threads.map((t) => t.sectionId),
  ["folder2", "folder2", "folder2"],
);
await act(async () => handle("folder").props.onClick());
assert.equal(root.root.findAllByType("a").length, 0);
await change({ type: "search" }, "regression");
assert.equal(root.root.findAllByType("a").length, 3);
await change({ type: "search" }, "");
await act(async () => handle("folder").props.onClick());
await drag(handle("folder1"), "");
assert.equal(handle("folder2").props.title, "Android / Regression");
await drag(handle("folder1"), "folder");
assert.equal(handle("folder2").props.title, "QA / Android / Regression");
await drag(root.root.findByProps({ "data-sidebar-thread-id": "a" }), "");
assert.ok(threads.every((t) => t.sectionId === null));
await click("Сабтреды");
assert.equal(root.root.findAllByType("a").length, 1);
await click("Organize ⌄");
await click("Недавние");
assert.equal(root.root.findAllByType("a").length, 3);
await act(async () => root.unmount());
console.log("Sidebar OK");
