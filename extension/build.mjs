import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const ts = require("typescript");
const sharp = require("sharp");
const root = new URL("./", import.meta.url);
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--production")) throw new Error("Uso: node build.mjs [--production]");
const production = args.includes("--production");
const environment = production ? {
  api: "https://backend-gestion-contrasena-production.up.railway.app",
  web: "https://www.cifralock.com",
  name: "CifraLock", title: "CifraLock", badge: "TU BÓVEDA",
  account: "tu cuenta de CifraLock", create: "Crear una cuenta",
} : {
  api: "http://localhost:4000", web: "http://localhost:3000",
  name: "CifraLock · DEV", title: "CifraLock DEV", badge: "DEV · LOCAL",
  account: "tu cuenta local de CifraLock", create: "Crear una cuenta local",
};
const dist = new URL(production ? "dist-production/" : "dist/", root);
await mkdir(dist, { recursive: true });
for (const file of ["manifest.json", "popup.html", "popup.css", "popup.js", "vault.js", "sites.js", "fill.js", "background.js", "session.js"]) {
  await copyFile(new URL(`src/${file}`, root), new URL(file, dist));
}
await writeFile(new URL("config.js", dist), `export const API_URL = ${JSON.stringify(environment.api)};\n`);
const manifest = JSON.parse(await readFile(new URL("src/manifest.json", root), "utf8"));
manifest.name = environment.name;
manifest.action.default_title = `Abrir ${environment.title}`;
manifest.homepage_url = environment.web;
manifest.content_security_policy.extension_pages = manifest.content_security_policy.extension_pages.replace("http://localhost:4000", environment.api);
if (production) {
  manifest.host_permissions = ["https://*/*"];
  manifest.content_scripts[0].matches = ["https://*/*"];
}
await writeFile(new URL("manifest.json", dist), JSON.stringify(manifest, null, 2) + "\n");
let popup = await readFile(new URL("src/popup.html", root), "utf8");
for (const [key, value] of Object.entries(environment)) popup = popup.replaceAll(`{{${key}}}`, value);
await writeFile(new URL("popup.html", dist), popup);
// Classic content scripts cannot import modules; reuse the form detector verbatim.
const formSource = await readFile(new URL("src/fill.js", root), "utf8");
const contentSource = await readFile(new URL("src/content.js", root), "utf8");
await writeFile(new URL("content.js", dist), `(() => {\n${formSource.replaceAll("export function", "function")}\n${contentSource}\n})();\n`);
// Share the exact vault format with the web application; never fork the cryptography.
const source = await readFile(new URL("../src/lib/crypto.ts", root), "utf8");
const result = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
});
await writeFile(new URL("crypto.js", dist), result.outputText);
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="30" fill="#365de8"/><path d="M64 25 94 38v24c0 20-15 33-30 42-15-9-30-22-30-42V38Z" fill="none" stroke="white" stroke-width="7" stroke-linejoin="round"/><path d="m49 63 11 11 22-24" fill="none" stroke="white" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>');
for (const size of [16, 32, 48, 128]) {
  let icon = sharp(svg).resize(size, size);
  if (size === 128) icon = sharp(svg).resize(96, 96).extend({ top: 16, bottom: 16, left: 16, right: 16, background: "#00000000" });
  await icon.png().toFile(fileURLToPath(new URL(`icon-${size}.png`, dist)));
}
console.log(`Extensión ${production ? "PRODUCCIÓN" : "DEV"} preparada en ${fileURLToPath(dist)} (API: ${environment.api}).`);
