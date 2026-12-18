// 云端入口（Deno）。_qoder/backend.mjs 由平台在部署时注入，不随 ZIP 上传。
// 本地验证走 dev/function-local.ts（Node + fixture DB），Deno 运行时验证在发布后站点实测。
import { createDatabaseClient } from "./_qoder/backend.mjs";
import { createApp, readEnv } from "./app.ts";

const env = readEnv((key) => Deno.env.get(key));
const app = createApp({ env, db: createDatabaseClient() });

Deno.serve(app);
