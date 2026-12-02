import assert from "node:assert/strict";
import { test } from "node:test";
import { folderEntries } from "../src/lib/folders";

test("subfolders retain their full path and parent-first order even when received out of order", () => {
  const entries = folderEntries([
    { id: "dev", name: "Desarrollo", parentId: "sap" },
    { id: "work", name: "Trabajo", parentId: null },
    { id: "sap", name: "SAP", parentId: "work" },
    { id: "home", name: "Personal", parentId: null },
    { id: "sap-home", name: "SAP", parentId: "home" },
  ]);
  assert.deepEqual(entries.map((entry) => entry.path), ["Trabajo", "Trabajo / SAP", "Trabajo / SAP / Desarrollo", "Personal", "Personal / SAP"]);
  assert.deepEqual(entries[2].ancestors, ["work", "sap"]);
  assert.equal(entries[2].depth, 2);
  assert.equal(entries[1].hasChildren, true);
  assert.equal(entries[2].hasChildren, false);
});

test("legacy, orphaned and cyclic folder data remains visible without looping", () => {
  const entries = folderEntries([
    { id: "legacy", name: "Anterior", parentId: null },
    { id: "orphan", name: "Huérfana", parentId: "missing" },
    { id: "a", name: "A", parentId: "b" },
    { id: "b", name: "B", parentId: "a" },
  ]);
  assert.equal(entries.length, 4);
  assert.equal(new Set(entries.map((entry) => entry.folder.id)).size, 4);
  assert.equal(entries.find((entry) => entry.folder.id === "orphan")?.depth, 0);
});
