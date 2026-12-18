// 把 Function 入口打成单文件自包含 ESM，供 Qoder Sites 云端打包（functionDirectory=dist-function）。
// 内联 zod 与 src/shared/contracts.ts；仅保留平台注入的 ./_qoder/backend.mjs 与 node: 内置为 external。
// 不修改 functions/ 源码：单一真源仍是 src/shared/contracts.ts，本地仍走 dev/function-local.ts。
import { rolldown } from "rolldown";
import { mkdir } from "node:fs/promises";

const OUT_DIR = "dist-function";
const OUT_FILE = `${OUT_DIR}/index.ts`;

await mkdir(OUT_DIR, { recursive: true });

const bundle = await rolldown({
  input: "functions/index.ts",
  platform: "neutral",
  treeshake: true,
  external: (id) => id.includes("_qoder/") || id.startsWith("node:"),
});

await bundle.write({
  file: OUT_FILE,
  format: "esm",
  minify: false,
});
await bundle.close();

console.log(`[build-function] wrote ${OUT_FILE}`);