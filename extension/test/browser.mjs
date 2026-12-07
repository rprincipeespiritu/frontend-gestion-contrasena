import assert from "node:assert/strict";
import { mkdir, cp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { fixture } from "./fixtures.mjs";

const production = process.argv.includes("--production");
const built = fileURLToPath(new URL(production ? "../dist-production" : "../dist", import.meta.url));
const output = new URL(production ? "../test-results/production/" : "../test-results/", import.meta.url);
await mkdir(output, { recursive: true });
const site = production ? "https://demo.cifralock.test" : "http://localhost:43119";
const data = await fixture({ siteUrl: `${site}/login` });
let offline = false;
const requests = [];
// A real local HTTP fixture also verifies extension-origin fetch without CORS
// headers. Use a random port; never bind to or call the user's backend on 4000.
const server = createServer(async (req, res) => {
  if (offline) { req.socket.destroy(); return; }
  let text = "";
  for await (const chunk of req) text += chunk;
  requests.push({ path: req.url, body: text });
  const payload = data.response(req.url, text ? JSON.parse(text) : {}, req.headers.authorization);
  res.writeHead(payload ? 200 : 401, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload ?? {}));
});
await new Promise((resolve) => server.listen(0, "localhost", resolve));
const api = production ? "https://backend-gestion-contrasena-production.up.railway.app" : `http://localhost:${server.address().port}`;
const dist = fileURLToPath(new URL("unpacked/", output));
await cp(built, dist, { recursive: true });
for (const file of production ? [] : ["config.js", "manifest.json"]) {
  const path = new URL(`unpacked/${file}`, output);
  await writeFile(path, (await readFile(path, "utf8")).replaceAll("http://localhost:4000", api));
}
const context = await chromium.launchPersistentContext("", {
  channel: "chromium", headless: true, viewport: production ? { width: 1280, height: 800 } : { width: 420, height: 780 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const errors = [];
let panel;
async function suggestionText(page) {
  // Chrome DevTools can inspect our closed shadow root; page JavaScript cannot.
  const devtools = await context.newCDPSession(page);
  try {
    const { root } = await devtools.send("DOM.getDocument", { depth: -1, pierce: true });
    const walk = (node) => [node.nodeValue || "", ...(node.children || []).map(walk), ...(node.shadowRoots || []).map(walk)].flat().join(" ");
    return walk(root);
  } finally { await devtools.detach(); }
}
function installPanelAdapters(site) {
  const query = chrome.tabs.query.bind(chrome.tabs);
  chrome.tabs.query = async (filter) => {
    if (filter.active) {
      const tabs = await query({});
      return tabs.filter((tab) => tab.url?.startsWith(`${site}/`));
    }
    return query(filter);
  };
  navigator.clipboard.writeText = async (value) => { window.copied = value; };
}
context.on("page", (page) => page.on("pageerror", (error) => errors.push(error.message)));
try {
  // Production uses the exact package, CSP and HTTPS origins. Only API responses
  // and the demo website are intercepted; no real user's credentials are used.
  if (production) await context.route(`${api}/**`, async (route) => {
    if (offline) return route.abort("connectionfailed");
    const request = route.request();
    const body = request.postData() || "";
    const path = new URL(request.url()).pathname;
    requests.push({ path, body });
    const payload = data.response(path, body ? JSON.parse(body) : {}, request.headers().authorization);
    await route.fulfill({ status: payload ? 200 : 401, contentType: "application/json", body: JSON.stringify(payload ?? {}) });
  });
  await context.route(`${site}/**`, (route) => route.fulfill({
    contentType: "text/html", body: '<!doctype html><html><head><style>body{font:16px system-ui;background:#f6f8fc;padding:32px 12px}form{background:white;border:1px solid #ddd;border-radius:16px;padding:24px}label{display:block;margin-bottom:24px}input{display:block;box-sizing:border-box;width:100%;margin-top:10px;padding:14px;border:1px solid #bbb;border-radius:8px}button{padding:10px 24px}</style></head><body><h1>Acceso de prueba</h1><form><label>Usuario<input id="username" autocomplete="username"></label><label>Clave<input id="password" type="password" autocomplete="current-password"></label><button>Entrar</button></form><script>window.submissions=0; document.querySelector("form").onsubmit=e=>{e.preventDefault();window.submissions++};</script></body></html>',
  }));
  const manager = await context.newPage();
  await manager.goto("chrome://extensions");
  const card = manager.locator("extensions-item").filter({ hasText: "CifraLock" });
  await card.waitFor();
  const id = await card.getAttribute("id");
  assert.ok(id && /^[a-p]{32}$/.test(id), "Chrome loaded the real extension");
  const target = await context.newPage();
  await target.goto(`${site}/login`);
  await target.bringToFront();
  await target.locator("#username").click();
  await target.locator("[data-cifralock-suggestions]").waitFor();
  assert.match(await suggestionText(target), /Desbloquear CifraLock/);
  assert.equal(await target.locator("#password").inputValue(), "");
  await target.screenshot({ path: fileURLToPath(new URL("inline-locked.png", output)) });
  await target.keyboard.press("Escape");
  panel = await context.newPage();
  // Open the real popup as a page for automation. Only active-tab selection and
  // clipboard writes are simulated; chrome.scripting and extension fetch are real.
  await panel.addInitScript(installPanelAdapters, site);
  await panel.goto(`chrome-extension://${id}/popup.html`);
  await panel.locator("#login-view").waitFor();
  await panel.locator("body").screenshot({ path: fileURLToPath(new URL("login.png", output)) });
  const login = async (password = data.password) => {
    await panel.locator("#email").fill(data.registered.email);
    await panel.locator("#password").fill(password);
    await panel.getByRole("button", { name: "Desbloquear bóveda", exact: true }).click();
  };
  await login("incorrecta");
  await panel.getByText("Revisa el correo y la contraseña maestra.", { exact: true }).waitFor();
  assert.equal(await panel.locator("#password").inputValue(), "");
  await login();
  await panel.locator("#vault-view").waitFor();
  assert.equal(await panel.locator("article").count(), 3);
  assert.equal(await panel.locator("article img, article script").count(), 0);
  const local = panel.locator("article").filter({ hasText: "Acceso local" });
  await local.getByRole("button", { name: "Copiar clave" }).click();
  assert.equal(await panel.evaluate(() => window.copied), data.records[0].password);
  await panel.locator("#search").fill(data.records[0].password);
  assert.equal(await panel.locator("article").count(), 0);
  await panel.locator("#search").fill("local");
  assert.equal(await panel.locator("article").count(), 1);
  await panel.locator("#search").fill("");
  await panel.locator("#site-only").check();
  assert.equal(await panel.locator("article").count(), 1);
  await local.getByRole("button", { name: "Autocompletar" }).click();
  await panel.getByText("Datos completados. Revisa el formulario antes de entrar.", { exact: true }).waitFor();
  assert.equal(await target.locator("#username").inputValue(), data.records[0].username);
  assert.equal(await target.locator("#password").inputValue(), data.records[0].password);
  assert.equal(await target.evaluate(() => window.submissions), 0);
  await panel.locator("body").screenshot({ path: fileURLToPath(new URL("vault.png", output)) });
  // Recheck the form on every click, even after DOM changes.
  await target.evaluate(() => { document.querySelector("form").action = "https://other.example.test/login"; document.querySelector("#password").value = ""; });
  await local.getByRole("button", { name: "Autocompletar" }).click();
  await panel.getByText(/No se encontró un formulario/).waitFor();
  assert.equal(await target.locator("#password").inputValue(), "");
  await target.evaluate(() => { document.querySelector("form").removeAttribute("action"); document.querySelector("form").append(Object.assign(document.createElement("input"), { type: "password", id: "confirmation" })); });
  await local.getByRole("button", { name: "Autocompletar" }).click();
  await panel.getByText(/No se encontró un formulario/).waitFor();
  assert.equal(await target.locator("#password").inputValue(), "");
  await target.evaluate(() => { document.querySelector("#confirmation").remove(); document.querySelector("#password").autocomplete = "new-password"; });
  await local.getByRole("button", { name: "Autocompletar" }).click();
  await panel.getByText(/No se encontró un formulario/).waitFor();
  assert.equal(await target.locator("#password").inputValue(), "");
  await target.evaluate(() => { document.querySelector("#password").autocomplete = "current-password"; document.querySelector("button").setAttribute("formaction", "https://other.example.test"); });
  await local.getByRole("button", { name: "Autocompletar" }).click();
  await panel.getByText(/No se encontró un formulario/).waitFor();
  assert.equal(await target.locator("#password").inputValue(), "");
  await panel.locator("#site-only").uncheck();
  assert.equal(await panel.locator("article").filter({ hasText: "Otro sitio" }).getByRole("button", { name: "Autocompletar" }).isDisabled(), true);
  await panel.locator("#search").fill("local");
  await panel.getByRole("button", { name: "Bloquear", exact: true }).click();
  assert.equal(await panel.locator("article").count(), 0);
  await login();
  await panel.locator("#vault-view").waitFor();
  await panel.close();
  // No extension icon or popup is needed after unlocking: focus opens suggestions.
  await target.bringToFront();
  await target.reload();
  await target.locator("#username").click();
  await target.locator("[data-cifralock-suggestions]").waitFor();
  const suggested = await suggestionText(target);
  assert.match(suggested, /Acceso local/);
  assert.match(suggested, /usuario-local/);
  assert.equal(suggested.includes(data.records[0].password), false);
  assert.equal(suggested.includes("Otro sitio"), false);
  assert.equal(await target.evaluate(() => document.querySelector("[data-cifralock-suggestions]").shadowRoot), null);
  assert.equal(await target.locator("#password").inputValue(), "", "focus must never fill automatically");
  await target.screenshot({ path: fileURLToPath(new URL("inline-suggestions.png", output)) });
  await target.keyboard.press("ArrowDown");
  await target.keyboard.press("Enter");
  await target.waitForFunction(() => document.querySelector("#password").value === "clave-local-ficticia");
  assert.equal(await target.locator("#username").inputValue(), data.records[0].username);
  assert.equal(await target.evaluate(() => window.submissions), 0);
  // Delegated listeners support forms rendered later by SPAs.
  await target.evaluate(() => { document.querySelector("form").outerHTML = '<form><input id="username" autocomplete="username"><input id="password" type="password" autocomplete="current-password"></form>'; });
  await target.locator("#password").click();
  await target.locator("[data-cifralock-suggestions]").waitFor();
  await target.keyboard.press("Escape");
  assert.equal(await target.locator("[data-cifralock-suggestions]").count(), 0);
  // Reject new-password and cross-origin forms before showing any suggestions.
  await target.evaluate(() => { document.querySelector("#password").autocomplete = "new-password"; });
  await target.locator("#username").click();
  assert.equal(await target.locator("[data-cifralock-suggestions]").count(), 0);
  await target.evaluate(() => { document.querySelector("#password").autocomplete = "current-password"; document.querySelector("form").action = "https://other.example.test"; });
  await target.locator("#password").click();
  assert.equal(await target.locator("[data-cifralock-suggestions]").count(), 0);
  await target.reload();
  panel = await context.newPage();
  await panel.addInitScript(installPanelAdapters, site);
  await panel.goto(`chrome-extension://${id}/popup.html`);
  // Closing and reopening the popup must retain the temporary session.
  await panel.locator("#vault-view").waitFor();
  assert.equal(await panel.locator("article").count(), 3);
  await panel.evaluate(async () => {
    const { vaultSession } = await chrome.storage.session.get("vaultSession");
    vaultSession.expiresAt = Date.now() - 1;
    await chrome.storage.session.set({ vaultSession });
  });
  await panel.getByText("Bóveda bloqueada por inactividad.", { exact: true }).waitFor();
  await target.bringToFront();
  await target.locator("#username").click();
  await target.locator("[data-cifralock-suggestions]").waitFor();
  assert.match(await suggestionText(target), /Desbloquear CifraLock/);
  assert.equal(await target.locator("#password").inputValue(), "");
  // Open the real Chrome popup from the inline unlock button, without the icon.
  await target.keyboard.press("ArrowDown");
  await target.keyboard.press("Enter");
  // Chrome action popups are extension views, not ordinary Playwright pages.
  await panel.waitForFunction(() => chrome.extension.getViews({ type: "popup" }).some((view) => view.document.querySelector("#login-view")), { timeout: 10000 });
  await panel.evaluate(() => chrome.extension.getViews({ type: "popup" }).forEach((view) => view.close()));
  await panel.reload();
  await panel.locator("#login-view").waitFor();
  assert.equal(await panel.locator("article").count(), 0);
  assert.equal(await panel.evaluate(() => localStorage.length + sessionStorage.length), 0);
  offline = true;
  await login();
  await panel.getByText(/No se pudo conectar/).waitFor();
  assert.equal(JSON.stringify(requests).includes(data.password), false);
  assert.deepEqual(errors, []);
  console.log("PASS: extensión real, cifrado, copia, sugerencias sin icono, desbloqueo desde formulario, relleno por teclado, SPA, restricciones de origen, sesión temporal, bloqueo y error de red.");
} catch (error) {
  console.error("Panel:", await panel?.locator("body").innerText().catch(() => "unavailable"));
  console.error("API paths:", requests.map((request) => request.path), "Page errors:", errors);
  throw error;
} finally {
  await context.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
