import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const ts = require("typescript");
const sharp = require("sharp");
const root = new URL("./", import.meta.url);
const dist = new URL("dist/", root);
await mkdir(dist, { recursive: true });
for (const file of ["manifest.json", "popup.html", "popup.css", "popup.js", "vault.js", "sites.js", "fill.js", "background.js", "session.js"]) {
  await copyFile(new URL(`src/${file}`, root), new URL(file, dist));
}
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
  await sharp(svg).resize(size, size).png().toFile(fileURLToPath(new URL(`icon-${size}.png`, dist)));
}
console.log("Extensión DEV preparada en extension/dist (API: http://localhost:4000).");
