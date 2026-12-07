// Read-only smoke check against the public production API. No credentials.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { API_URL } from "../dist-production/config.js";

const dist = fileURLToPath(new URL("../dist-production/", import.meta.url));
const context = await chromium.launchPersistentContext("", {
  channel: "chromium", headless: true,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  const result = await worker.evaluate(async (API_URL) => {
    const response = await fetch(`${API_URL}/health`, { credentials: "omit", redirect: "error", signal: AbortSignal.timeout(20000) });
    const body = await response.json();
    return { origin: API_URL, status: response.status, ok: body.ok };
  }, API_URL);
  assert.equal(result.status, 200);
  assert.equal(result.ok, true);
  console.log("PASS: conexión HTTPS desde el servicio de la extensión:", result);
  const privacy = await context.newPage();
  await privacy.setViewportSize({ width: 1000, height: 900 });
  await privacy.goto(new URL("../../public/extension-privacy.html", import.meta.url).href);
  assert.match(await privacy.locator("h1").innerText(), /Privacidad/);
  assert.match(await privacy.locator("body").innerText(), /RPE SOFTWARE/);
  await privacy.screenshot({ path: fileURLToPath(new URL("../test-results/production/privacy-desktop.png", import.meta.url)), fullPage: true });
  await privacy.setViewportSize({ width: 390, height: 844 });
  assert.equal(await privacy.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await privacy.screenshot({ path: fileURLToPath(new URL("../test-results/production/privacy-mobile.png", import.meta.url)), fullPage: true });
} finally { await context.close(); }
