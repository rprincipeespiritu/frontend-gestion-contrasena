import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { VaultSession, API_URL } from "../dist-production/vault.js";
import { fixture } from "./fixtures.mjs";

test("production package restricts backend connections to the deployed HTTPS API", async () => {
  const root = new URL("../dist-production/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", root), "utf8"));
  assert.equal(manifest.name, "CifraLock");
  assert.equal(manifest.version, "0.3.0");
  assert.equal(API_URL, "https://backend-gestion-contrasena-production.up.railway.app");
  assert.deepEqual(manifest.host_permissions, ["https://*/*"]);
  assert.deepEqual(manifest.content_scripts[0].matches, ["https://*/*"]);
  assert.ok(manifest.content_security_policy.extension_pages.includes(`connect-src ${API_URL};`));
  assert.equal(manifest.homepage_url, "https://www.cifralock.com");
  const popup = await readFile(new URL("popup.html", root), "utf8");
  assert.ok(popup.includes('href="https://www.cifralock.com/register"'));
  assert.ok(popup.includes('href="https://www.cifralock.com/vault"'));
  assert.ok(popup.includes('href="https://www.cifralock.com/extension-privacy.html"'));
  assert.doesNotMatch(popup + JSON.stringify(manifest), /localhost|127\.0\.0\.1|DEV|\{\{/);
  const files = await readdir(root);
  assert.equal(files.some((file) => /\.env|\.map$|test|package|lock/.test(file)), false);
});

test("production login uses the same encrypted vault format and never sends the master password", async () => {
  const data = await fixture();
  const requests = [];
  const session = new VaultSession(async (url, init) => {
    assert.equal(new URL(url).origin, API_URL);
    requests.push({ url, init });
    const result = data.response(new URL(url).pathname, init.body ? JSON.parse(init.body) : {}, init.headers.Authorization);
    return new Response(JSON.stringify(result ?? {}), { status: result ? 200 : 401 });
  });
  await session.login(data.registered.email, data.password);
  assert.equal(session.items.length, 3);
  assert.equal(session.items[0].password, data.records[0].password);
  assert.equal(JSON.stringify(requests).includes(data.password), false);
  assert.equal(requests[2].init.headers.Authorization, "Bearer fixture-token");
  session.lock();
  assert.deepEqual(session.items, []);
});
