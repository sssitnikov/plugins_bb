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
  updates = [],
  pins = [];
const threads = ["a", "b", "c"].map((id, i) => ({
  id,
  projectId: "p",
  parentThreadId: [null, "a", "b"][i],
  sectionId: null,
  displayTitle: id,
  indicator: "none",
  providerId: "codex",
  ...(id === "a" ? { isPinned: true, pinSortKey: "2", pinnedAt: 2 } : {}),
}));
threads.push({
  id: "d",
  projectId: "p",
  parentThreadId: null,
  sectionId: null,
  displayTitle: "d",
  indicator: "none",
  providerId: "codex",
  isPinned: true,
  pinSortKey: "1",
  pinnedAt: 1,
});
threads.find((t) => t.id === "c").providerId = "claude-code";
const menus = new Map();
const iconNames = [];
const sdk = {
  threads: {
    experimental_listPluginMetadata: async () => ({
      threads: [
        {
          threadId: "a",
          metadata: { task: "https://jira.example.org/browse/QA-42" },
        },
      ],
    }),
    update: async (x) => {
      updates.push(x);
      const t = threads.find((t) => t.id === x.threadId);
      if ("sectionId" in x) t.sectionId = x.sectionId;
      if ("parentThreadId" in x) t.parentThreadId = x.parentThreadId;
    },
    reorderPinned: async (x) => {
      pins.push(x);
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
    UrlLink: "test-link",
    definePluginApp: (f) => f,
    useSdk: () => sdk,
    useBbNavigate: () => ({ toCompose: (x) => (compose = x) }),
    experimental_ProviderIcon: "test-agent-icon",
    experimental_useProviders: () => ({
      status: "ready",
      providers: [
        { id: "codex", displayName: "Codex" },
        { id: "claude-code", displayName: "Claude Code" },
      ],
    }),
    experimental_ThreadRowMetadata: "test-row-metadata",
    experimental_icons: { register: () => {} },
    experimental_useSidebarThreads: () => ({
      threads,
      sections,
      projects: [{ name: "Test", id: "p" }],
      status: "ready",
    }),
    experimental_ThreadActionsMenu: (p) => {
      menus.set(p.thread.id, p.inline);
      return p.trigger({ onClick: p.inline[0].action.run });
    },
    experimental_ThreadActionsContextMenu: (p) => p.children,
    experimental_Icon: (p) => {
      iconNames.push(p?.name);
      return null;
    },
    experimental_ThreadStatusGlyph: () => null,
  },
};
const plugin = await import("../dist/app.js");
plugin.default({
  slots: {
    experimental_threadList: (r) => (slot = r),
    experimental_threadHeaderRow: () => {},
    messageAction: () => {},
    experimental_threadRowMetadata: () => {},
  },
  experimental_icons: { register: () => {} },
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

async function drag(source, target, allowed = true, extra = {}) {
  const data = new Map();
  const event = {
    clientY: 15,
    currentTarget: { getBoundingClientRect: () => ({ top: 0, height: 30 }) },
    ...extra,
    preventDefault() {},
    dataTransfer: {
      setData: (k, v) => data.set(k, v),
      getData: (k) => data.get(k),
    },
  };
  await act(async () => source.props.onDragStart(event));
  const zone =
    typeof target === "function"
      ? target()
      : target
        ? handle(target).parent
        : root.root.findByProps({ "data-drop-root": "" });
  if (allowed) {
    await act(async () => zone.props.onDragOver(event));
    if (extra.checkLine) {
      assert.match(zone.props.style.boxShadow, /inset/);
      assert.equal(
        zone
          .findAllByType("span")
          .some((n) => n.children.includes("↳ Сабтред")),
        false,
      );
    }
    await act(async () => zone.props.onDrop(event));
    return zone;
  }
  assert.equal(zone.props.onDrop, undefined);
  await act(async () => source.props.onDragEnd());
  return undefined;
}
await drag(
  root.root.findByProps({ "data-sidebar-thread-id": "a" }),
  () => root.root.findByProps({ "data-sidebar-thread-id": "d" }).parent,
  true,
  { altKey: true, clientY: 25 },
);

assert.deepEqual(
  pins.at(-1),
  { threadId: "a", previousThreadId: "d", nextThreadId: null },
  "alt-drop reorders pinned threads via BB",
);
assert.equal(
  root.root.findAllByProps({ title: "Переместить дерево в папку" }).length,
  0,
);
assert.equal(root.root.findAllByProps({ title: "Действия треда" }).length, 4);
assert.equal(
  root.root
    .findByProps({ "aria-label": "Действия треда · a" })
    .findAllByType("circle").length,
  3,
);
assert.equal(
  root.root.findByType("test-link").props.href,
  "https://jira.example.org/browse/QA-42",
);
assert.equal(
  root.root.findAllByType("test-agent-icon").length,
  4,
  "agent icon on every row",
);
assert.ok(JSON.stringify(root.toJSON()).includes("Codex"));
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
assert.equal(root.root.findAllByProps({ title: "Новая подпапка" }).length, 0);
assert.equal(
  root.root.findAllByProps({ title: "Название и цвет папки" }).length,
  0,
);
await click("Действия папки");
assert.equal(
  root.root.findByProps({ title: "Действия папки" }).props["aria-expanded"],
  true,
);
await click("Название и цвет папки");
assert.ok(
  iconNames.includes("Apple") && iconNames.includes("Android"),
  "domain icons present in the folder palette",
);
await click("#ec4899");
assert.equal(JSON.parse(stored)["color:folder"], "#ec4899");
await act(async () =>
  root.root.findByProps({ "aria-label": "Значок Rocket" }).props.onClick(),
);
assert.equal(JSON.parse(stored)["icon:folder"], "Rocket");
await act(async () =>
  root.root.findByProps({ title: "Сбросить значок" }).props.onClick(),
);
assert.equal(JSON.parse(stored)["icon:folder"], undefined);
await act(async () =>
  root.root.findByProps({ "aria-label": "Значок Rocket" }).props.onClick(),
);
assert.ok(iconNames.includes("Rocket"), "folder header draws the chosen icon");
await change({ "aria-label": "Свой значок эмодзи" }, "🤖");
assert.equal(
  JSON.parse(stored)["icon:folder"],
  "emoji:🤖",
  "custom emoji icon saved",
);
await change({ "aria-label": "Свой значок эмодзи" }, "");
await click("Organize ⌄");
await change(
  { "aria-label": "Базовый адрес Jira" },
  "https://jira.example.org/",
);
assert.equal(JSON.parse(stored)["jira"], "https://jira.example.org/");
await click("Organize ⌄");
await click("Действия папки");
await click("Новый тред · Test");
assert.equal(root.root.findAllByProps({ title: "Новая подпапка" }).length, 0);
assert.equal(compose.placement.sectionId, "folder");
const folder = (id) => root.root.findByProps({ "data-folder": id });
async function sub(id, name) {
  await act(async () =>
    folder(id).findByProps({ title: "Действия папки" }).props.onClick(),
  );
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
await drag(root.root.findByProps({ "data-sidebar-thread-id": "c" }), "folder2");
assert.deepEqual(
  threads.map((t) => t.sectionId),
  ["folder", "folder", "folder2", null],
);
assert.deepEqual(
  threads.map((t) => t.parentThreadId),
  [null, "a", null, null],
);
await drag(root.root.findByProps({ "data-sidebar-thread-id": "d" }), "folder2");
assert.deepEqual(
  threads.map((t) => t.sectionId),
  ["folder", "folder", "folder2", "folder2"],
);
await act(async () => handle("folder").props.onClick());
assert.equal(root.root.findAllByType("a").length, 0);
await change({ type: "search" }, "regression");
assert.equal(root.root.findAllByType("a").length, 2);
await change({ type: "search" }, "");
await act(async () => handle("folder").props.onClick());
await drag(handle("folder1"), "");
assert.equal(handle("folder2").props.title, "Android / Regression");
await drag(handle("folder1"), "folder");
assert.equal(handle("folder2").props.title, "QA / Android / Regression");
await drag(root.root.findByProps({ "data-sidebar-thread-id": "a" }), "");
assert.deepEqual(
  threads.map((t) => t.sectionId),
  [null, null, "folder2", "folder2"],
);
threads.push({
  id: "e",
  projectId: "p",
  parentThreadId: "a",
  sectionId: null,
  displayTitle: "e",
  indicator: "none",
  providerId: "codex",
});
await click("Organize ⌄");
await click("Organize ⌄");
await drag(
  root.root.findByProps({ "data-sidebar-thread-id": "e" }),
  () => root.root.findByProps({ "data-sidebar-thread-id": "b" }).parent,
  true,
  { altKey: true, clientY: 25 },
);
assert.equal(
  JSON.parse(stored)["order:b"],
  "10",
  "alt-drop stores manual order",
);
assert.equal(JSON.parse(stored)["order:e"], "20");
const sibling = (id) => root.root.findByProps({ "data-sidebar-thread-id": id });
const siblings = () =>
  root.root
    .findAllByType("a")
    .map((a) => a.props["data-sidebar-thread-id"])
    .filter((id) => id === "b" || id === "e");
await drag(sibling("e"), () => sibling("b").parent, true, {
  clientY: 4,
  checkLine: true,
});
assert.deepEqual(siblings(), ["e", "b"]);
await drag(sibling("e"), () => sibling("b").parent, true, {
  clientY: 27,
  checkLine: true,
});
assert.deepEqual(siblings(), ["b", "e"]);
assert.equal(threads.at(-1).parentThreadId, "a");
threads.pop();
const runMenu = (id, key) =>
  act(async () =>
    menus
      .get(id)
      .find((x) => x.key === key)
      .action.run(),
  );
await runMenu("a", "task-deck-pin-up");
assert.deepEqual(pins.at(-1), {
  threadId: "a",
  previousThreadId: null,
  nextThreadId: "d",
});
await runMenu("d", "task-deck-pin-down");
assert.deepEqual(pins.at(-1), {
  threadId: "d",
  previousThreadId: "a",
  nextThreadId: null,
});
assert.ok(!menus.get("d").some((x) => x.key === "task-deck-pin-up"));
assert.ok(!menus.get("a").some((x) => x.key === "task-deck-pin-down"));
assert.ok(!menus.get("b").some((x) => x.key.startsWith("task-deck-pin")));
const thread = (id) => root.root.findByProps({ "data-sidebar-thread-id": id });
const nest = (from, to, allowed = true) =>
  drag(thread(from), () => thread(to).parent, allowed);
const detach = (id) =>
  act(async () =>
    menus
      .get(id)
      .find((x) => x.key === "task-deck-detach")
      .action.run(),
  );
await nest("c", "b");
const before = updates.length;
await nest("a", "c", false);
await nest("b", "b", false);
await nest("b", "a"); // centre of current parent is a no-op, edges can detach
assert.equal(updates.length, before);
await detach("b");
assert.deepEqual(
  threads.map((t) => t.parentThreadId),
  [null, null, "b", null],
);
await drag(thread("a"), "folder2");
await nest("b", "a");
assert.equal(threads[2].sectionId, "folder2");
assert.deepEqual(
  updates.findLast((x) => x.threadId === "b"),
  {
    threadId: "b",
    parentThreadId: "a",
    sectionId: "folder2",
  },
);
assert.deepEqual(
  threads.map((t) => t.parentThreadId),
  [null, "a", "b", null],
);
await nest("c", "a");
assert.equal(threads[2].parentThreadId, "a");
await nest("c", "b");
assert.equal(threads[2].parentThreadId, "b");
{
  const data = new Map();
  const event = {
    preventDefault() {},
    dataTransfer: {
      setData: (k, v) => data.set(k, v),
      getData: (k) => data.get(k),
    },
  };
  await act(async () => thread("c").props.onDragStart(event));
  const drop = root.root.findByProps({ "data-drop-root": "" });
  assert.equal(drop.props["aria-label"], "Сделать самостоятельным");
  assert.equal(drop.props.children, undefined);
  assert.match(drop.props.className, /\babsolute\b/);
  assert.match(drop.parent.props.className, /\bh-0\b/);
  await act(async () => drop.props.onDragOver(event));
  await act(async () => drop.props.onDrop(event));
}
assert.deepEqual(
  threads.map((t) => t.parentThreadId),
  [null, "a", null, null],
);
await click("Сабтреды");
assert.equal(root.root.findAllByType("a").length, 3);
await click("Organize ⌄");
await click("Недавние");
assert.equal(root.root.findAllByType("a").length, 4);
await drag(thread("c"), () => thread("b").parent, true, {
  clientY: 2,
  checkLine: true,
});
assert.equal(JSON.parse(stored)["order:recent:c"], "10");
assert.equal(threads[1].parentThreadId, "a");
await drag(thread("b"), "");
assert.equal(threads[1].parentThreadId, null);
await click("Organize ⌄");
await click("Проекты");
await drag(thread("c"), () => thread("b").parent, true, {
  clientY: 26,
  checkLine: true,
});
assert.equal(JSON.parse(stored)["order:projects:c"], "20");
assert.equal(JSON.parse(stored)["order:recent:c"], "10");
await click("Organize ⌄");
await click("Папки");
const edge = (id, group, end) =>
  drag(
    thread(id),
    () => {
      const zone = root.root.findByProps({
        "data-edge-zone": "edge:" + group + ":" + end,
      });
      assert.equal(zone.props.children, undefined);
      assert.match(zone.props.className, /\babsolute\b/);
      assert.match(zone.parent.props.className, /\bh-0\b/);
      return zone;
    },
    true,
    { checkLine: true },
  );
const rendered = () =>
  root.root.findAllByType("a").map((a) => a.props["data-sidebar-thread-id"]);
await nest("c", "b");
await edge("c", "folder2", "start");
assert.equal(threads[2].parentThreadId, null);
assert.equal(threads[2].sectionId, "folder2");
assert.ok(rendered().indexOf("c") < rendered().indexOf("b"));
await edge("c", "folder2", "end");
assert.ok(rendered().indexOf("b") < rendered().indexOf("c"));
await nest("c", "b");
await nest("b", "a");
await drag(thread("c"), () => thread("b").parent, true, {
  clientY: 2,
  checkLine: true,
});
assert.equal(threads[2].parentThreadId, "a");
assert.ok(rendered().indexOf("c") < rendered().indexOf("b"));
await edge("c", "children:a", "end");
assert.equal(threads[2].parentThreadId, "a");
assert.ok(rendered().indexOf("c") > rendered().indexOf("b"));
await edge("c", "children:a", "start");
assert.ok(rendered().indexOf("c") < rendered().indexOf("b"));
await drag(thread("c"), () => thread("a").parent, true, {
  clientY: 28,
  checkLine: true,
});
assert.equal(threads[2].parentThreadId, null);
assert.equal(threads[2].sectionId, "folder2");
await edge("d", "folder2", "end");
assert.deepEqual(pins.at(-1), {
  threadId: "d",
  previousThreadId: "a",
  nextThreadId: null,
});
await edge("d", "folder2", "start");
assert.deepEqual(pins.at(-1), {
  threadId: "d",
  previousThreadId: null,
  nextThreadId: "a",
});
await edge("c", "children:a", "start");
assert.equal(threads[2].parentThreadId, "a");
assert.ok(rendered().indexOf("c") < rendered().indexOf("b"));
await runMenu("c", "task-deck-last");
assert.ok(rendered().indexOf("c") > rendered().indexOf("b"));
await runMenu("c", "task-deck-first");
assert.ok(rendered().indexOf("c") < rendered().indexOf("b"));
await nest("c", "b");
await runMenu("c", "task-deck-promote");
assert.equal(threads[2].parentThreadId, "a");
assert.ok(rendered().indexOf("c") > rendered().indexOf("b"));
assert.ok(!menus.get("c").some((x) => x.key === "task-deck-promote"));
await act(async () => root.unmount());
console.log("Sidebar OK");
