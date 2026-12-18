# 接口与数据契约（阶段 1 评审稿）

唯一真源：`src/shared/contracts.ts`。本文件与代码同步修改。

## 统一响应

所有接口（含错误）返回 `ApiResponse<T>` envelope：`{code, message, data, traceId}`。
成功 `code=0, message="ok"`；失败 `data=null`，`message` 为英文机器码，中文文案由前端按 `ERROR_TEXT` 映射。
`traceId` 为服务端 `crypto.randomUUID()`，同值写入 `X-Trace-Id` 响应头与服务端日志。

错误码 → HTTP：40001→400、40101→401、40301→403、40401→404、40901→409、42901→429、50001→500。

分页：`Page<T> = {list, page, pageSize, total}`；默认 20、上限 100；列表只返回列表字段，大字段（JD 全文、result_json）仅详情返回。

## 路由表（同源前缀 /functions/v1/app）

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | /api/v1/healthz | 无 | 进程存活 |
| GET | /api/v1/readyz | 无 | DB 连通 + schema 版本 |
| GET | /api/v1/site | 无 | SiteConfig 一次拿全 |
| GET | /api/v1/regions | 无 | 34 省级行政区 |
| GET | /api/v1/regions/:code/policies | 无 | Page<Policy> |
| GET | /api/v1/rules?level= | 无 | 规则库公开（列表字段，不含 pattern 全文？pattern 为透明度卖点，列表即含） |
| GET | /api/v1/bases | 无 | 法律依据列表（含 status） |
| POST | /api/v1/scans | 匿名 cookie | {text, provinceCode?} → ScanResult |
| GET | /api/v1/scans/:id | 匿名 cookie | 仅本人 anon_id 可读 |
| POST | /api/v1/scans/:id/evidence | 匿名 cookie | 路径参数 scanId（仅本人 anon_id）→ EvidenceReceipt |
| GET | /api/v1/samples | 无 | 启用的示例 JD（含全文，卡片点开用） |
| GET | /api/v1/stats/overview?provinceCode&days | 无 | 只读 stats_daily |
| POST | /api/admin/login | 无 | {password} → session cookie + csrfToken |
| POST | /api/admin/logout | session | 销毁 session |
| GET | /api/admin/overview | session | 后台首页数据量概览 |
| PUT | /api/admin/site | session+CSRF | 改 site_config |
| PUT | /api/admin/rules/:id | session+CSRF | 改规则 |
| POST | /api/admin/rules | session+CSRF | 新增规则 |
| PUT | /api/admin/policies/:id | session+CSRF | 改分省政策 |
| PUT | /api/admin/samples/:id | session+CSRF | 改示例 JD |
| PUT | /api/admin/stats | session+CSRF | 改某日某省统计行 |
| POST | /api/admin/restore-seed | session+CSRF | 一键恢复种子（幂等 upsert） |
| GET | /api/admin/logs | session | 审计日志分页 |

## 扫描语义

- 规则 `pattern` 为 JS 正则源串（服务端 `new RegExp(pattern, "g")` 执行，存库可热改）；`negate` 为否定词正则（如 `不要求|不限|无需`），命中窗口前 6 字内出现否定词则该命中降级为 notice 并不计入红黄。
- 命中返回 start/end 为原文 UTF-16 偏移，前端据此高亮。
- `level=notice`（⚪待确认）只提示不下结论；`basisStatus=pending` 的依据前端显示"待核实"。
- 评分：100 - 18×red - 8×yellow - 2×notice，下限 0；结论文案按 red/yellow 是否存在分三档。
- 留证：content_hash = sha256(结构化结果 JSON + 服务端时间 ISO)；凭证码 = 16 位大写字母数字（crypto 随机）；页面明写"单方记录≠法律证据"。
- 不存 JD 原文：scans 表仅 text_hash(sha256) + result_json。

## 缓存与热更新

服务端不做内存缓存（Serverless 实例无常）。内容接口直读库 + `ETag = max(updated_at)`；前端内容类 query `staleTime: 0`，后台保存后 invalidate。统计类 `staleTime: 30s`。

## 限流（尽力而为）

单实例内存计数：/api/v1/scans 10 req/min/IP，全局 60 req/min/IP；多实例下不精确，docs 明示局限；Zod 长度上限兜底（JD ≤ 8000 字）。

## 相对 v3 提示词的偏差记录

1. `rules.level` CHECK 增加 `'notice'`（⚪待确认需要可热改的规则载体），前端 Level 筛选仍三档 + notice 灰标。
2. 增加第 ⑩ 张表 `admin_sessions`（Serverless 无进程内存，session 落库）。
3. 密码哈希用 node:crypto scrypt（Deno 兼容），不用 argon2/bcrypt 原生包。
4. 安全响应头手写等价 helmet；限流为尽力而为（见上）。
5. 增加 `GET /api/v1/bases` 与后台若干 PUT/POST 路由（契约表细化，语义不变）。

## 法律依据核实记录（verified_at = 2026-11-17）

| code | 文件 | 核实来源（官方具体原文页） |
|---|---|---|
| LABOR_LAW_12 | 劳动法（2018 修正）第 12 条 | 国家法律法规数据库 flk.npc.gov.cn 详情页，第十二条对照全文 |
| EMP_PROMO_3 / _26 / _27 / _31 | 就业促进法（2015 修正）第 3/26/27/31 条 | 中国政府网静态全文页（gov.cn/guoqing），各条逐字核对 |
| WOMEN_LAW_43 | 妇女权益保障法（2022 修订）第 43 条 | 国家法律法规数据库详情页，第四十三条五项全文核对 |
| HR_MARKET_24 | 人力资源市场暂行条例第 24 条 | 中国政府网国务院公报（第 700 号）全文页，第二十四条逐字核对 |
| EMP_SERVICE_20 | 就业服务与就业管理规定（2018 修订）第 20 条 | 人社部官网部令页（劳动保障部令第 28 号），第二十条逐字核对 |
| MOE_2021_XZ | 教育部 2021 届就业创业通知（教学〔2020〕5 号）第 6 条 | 教育部官网原文页，"不得将毕业院校、学习方式作为限制性条件"逐字核对 |
| MOE_2025_3BAN | 教育部 2025 届就业创业通知（教就业〔2024〕5 号）第 21 条 | 教育部官网原文页，"三严禁"要求逐字核对 |
| NINE_DEPT_2019 | 九部门《关于进一步规范招聘行为促进妇女就业的通知》（人社部发〔2019〕17 号） | 人社部官网原文页 |
| NON_FULLTIME_2020 | 五部门非全日制研究生就业通知（教研厅函〔2019〕1 号） | 教育部官网原文页，平等就业机会/教育形式限制性条件逐字核对 |

所有 url 字段均指向官方具体文书页（非官网首页），并逐条核实可访问；引文与所引文件原文一致。2013 年"三严禁"通知（教学厅〔2013〕5 号）已失效，不再作为依据，院校类规则改引现行有效的 2021 届通知（MOE_2021_XZ）。前端一律显示核实日期；status=pending 的依据显示"待核实"角标。