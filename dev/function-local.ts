// 本地 Function 运行器：Node 24 原生 TS 类型剥离直接运行。
// 注入 fixture 环境变量与内存种子库，跑的是 functions/app.ts 真实路由。
// 云端 Deno 运行时验证在发布后站点实测（本机无 Deno）。
import { createServer } from "node:http";
import { createApp } from "../functions/app.ts";
import { createFixtureDb } from "./fixture-db.ts";

const env = {
  ADMIN_PASSWORD: "local-dev-admin-password",
  APP_SECRET: "local-dev-app-secret-0123456789abcdef",
  NODE_ENV: "development",
};

const app = createApp({ env, db: createFixtureDb() });

const server = createServer(async (req, res) => {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const bodyBuf = Buffer.concat(chunks);
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
      else headers.set(key, value);
    }
    const request = new Request(`http://127.0.0.1:8000${req.url ?? "/"}`, {
      method: req.method,
      headers,
      body: bodyBuf.length > 0 ? bodyBuf : undefined,
    });
    const response = await app(request);
    const text = await response.text();
    const outHeaders: Record<string, string | string[]> = {};
    response.headers.forEach((value, key) => {
      if (key === "set-cookie") {
        const list = response.headers.getSetCookie();
        if (list.length > 0) outHeaders[key] = list;
      } else {
        outHeaders[key] = value;
      }
    });
    res.writeHead(response.status, outHeaders);
    res.end(text);
  } catch (error) {
    console.error("local runner error:", error instanceof Error ? error.name : "unknown");
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        code: 50001,
        message: "服务暂时不可用，请稍后再试",
        data: null,
        traceId: "local",
      }),
    );
  }
});

server.listen(8000, "127.0.0.1", () => {
  console.log("[function-local] http://127.0.0.1:8000  (fixture DB seeded)");
  console.log("[function-local] admin password: local-dev-admin-password");
});
