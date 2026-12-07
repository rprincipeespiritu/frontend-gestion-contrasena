import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { canFill, safeOrigin, filterLogins } from "../src/sites.js";
import { VaultSession, LOCK_AFTER_MS } from "../dist/vault.js";
import { fixture } from "./fixtures.mjs";
import { SessionStore } from "../dist/session.js";

test("autofill requires an exact safe origin, including scheme and port", () => {
  assert.equal(canFill("https://example.com/login", "https://example.com/account"), true);
  assert.equal(canFill("example.com", "https://example.com"), true);
  for (const url of ["https://example.com.evil.test", "https://sub.example.com", "http://example.com", "https://example.com:8443", "https://example.com@evil.test", "https://user@example.com", "javascript:alert(1)", "chrome://settings", "file:///example.com", ""]) {
    assert.equal(canFill("https://example.com", url), false, url);
  }
  assert.equal(safeOrigin("http://localhost:43119/login"), "http://localhost:43119");
  assert.equal(safeOrigin("http://127.0.0.1:1234"), "http://127.0.0.1:1234");
  assert.equal(safeOrigin("http://192.168.1.1"), null);
});

test("search does not expose passwords and site filtering uses the same origin policy", () => {
  const items = [{ name: "Local", username: "alice", password: "secret-needle", url: "https://example.com" }];
  assert.equal(filterLogins(items, "secret-needle", "", false).length, 0);
  assert.equal(filterLogins(items, "Alice", "https://example.com/login", true).length, 1);
  assert.equal(filterLogins(items, "", "https://sub.example.com", true).length, 0);
});

test("web-compatible encryption, bearer auth, partial corruption and session expiry", async (t) => {
  const data = await fixture();
  const requests = [];
  const session = new VaultSession(async (url, init) => {
    requests.push({ url, init });
    const response = data.response(new URL(url).pathname, init.body ? JSON.parse(init.body) : {}, init.headers.Authorization);
    return new Response(JSON.stringify(response ?? {}), { status: response ? 200 : 401 });
  });
  const result = await session.login(data.registered.email, data.password);
  assert.deepEqual(result, { skipped: 1 });
  assert.equal(session.items.length, 3);
  assert.equal(session.items[0].password, data.records[0].password);
  assert.equal(requests.every(({ init }) => init.credentials === "omit" && init.redirect === "error"), true);
  assert.equal(JSON.stringify(requests).includes(data.password), false);
  assert.equal(requests[2].init.headers.Authorization, "Bearer fixture-token");
  const now = Date.now;
  t.after(() => { Date.now = now; });
  Date.now = () => now() + LOCK_AFTER_MS + 1;
  session.touch(); // An expired session must not be resurrected by interaction.
  assert.equal(session.unlocked, false);
  assert.deepEqual(session.items, []);
});

test("wrong credentials and a lock during login never populate the vault", async () => {
  const data = await fixture();
  const session = new VaultSession(async (url, init) => {
    const result = data.response(new URL(url).pathname, init.body ? JSON.parse(init.body) : {}, init.headers.Authorization);
    return new Response(JSON.stringify(result ?? {}), { status: result ? 200 : 401 });
  });
  await assert.rejects(session.login(data.registered.email, "incorrecta"), /Revisa el correo/);
  assert.equal(session.unlocked, false);
  let release;
  const delayed = new VaultSession(() => new Promise((resolve) => { release = resolve; }));
  const pending = delayed.login(data.registered.email, data.password);
  delayed.lock();
  release(new Response(JSON.stringify(data.response("/api/auth/prelogin"))));
  await assert.rejects(pending, /cancelada/);
  assert.deepEqual(delayed.items, []);
});

test("automatic suggestions run only in supported top-level pages with isolated extension messaging", async () => {
  const manifest = JSON.parse(await readFile(new URL("../dist/manifest.json", import.meta.url)));
  assert.deepEqual(manifest.permissions, ["activeTab", "scripting", "clipboardWrite", "storage", "alarms"]);
  assert.deepEqual(manifest.host_permissions, ["https://*/*", "http://localhost/*", "http://127.0.0.1/*"]);
  assert.equal(manifest.content_scripts[0].all_frames, false);
  assert.deepEqual(manifest.content_scripts[0].matches, manifest.host_permissions);
  assert.equal(manifest.externally_connectable, undefined);
  assert.equal(manifest.background.type, "module");
  assert.equal(manifest.content_security_policy.extension_pages.includes("connect-src http://localhost:4000;"), true);
});

test("temporary sessions survive worker replacement, expire before any read, and cannot be revived by touch", async () => {
  let memory = {}, now = 1000, alarm;
  const storage = {
    get: async () => structuredClone(memory),
    set: async (value) => { memory = structuredClone(value); },
    remove: async (key) => { delete memory[key]; },
  };
  const alarms = { create: async (_, value) => { alarm = value.when; }, clear: async () => { alarm = null; } };
  const first = new SessionStore(storage, alarms, () => now);
  const items = [{ id: "demo", password: "fictional" }];
  await first.save(items);
  assert.equal(alarm, now + LOCK_AFTER_MS);
  const replacement = new SessionStore(storage, alarms, () => now);
  assert.deepEqual((await replacement.read()).items, items);
  now += LOCK_AFTER_MS - 1;
  assert.equal((await replacement.read()).expiresAt, 1000 + LOCK_AFTER_MS, "background suggestions do not extend the session");
  now += 1;
  assert.equal(await replacement.read(true), null);
  assert.deepEqual(memory, {});
  await replacement.save(items);
  await replacement.lock();
  assert.equal(await first.read(), null);
});
