// 扫描引擎：正则命中 + 否定窗口 + 评分。纯函数，无 IO。
// 规则全部来自 DB（后台可热改），此处不硬编码任何规则。
import type { RuleHit, RuleLevel } from "../src/shared/contracts.ts";
import type { LegalBasisRow, RuleRow } from "./repo.ts";

const NEGATE_WINDOW = 6; // 命中点前 6 个字符内出现否定词则跳过
const MAX_MATCHES_PER_RULE = 50; // 防病态输入

export interface EngineOutcome {
  hits: RuleHit[];
  score: number;
  conclusion: string;
  counts: { red: number; yellow: number; green: number; notice: number };
}

export function compilePattern(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, "g");
  } catch {
    return null; // 后台热改可能写入非法正则：跳过该规则而不是让整次扫描失败
  }
}

export function isPatternValid(pattern: string): boolean {
  return compilePattern(pattern) !== null;
}

export function scanText(text: string, rules: RuleRow[], bases: LegalBasisRow[]): EngineOutcome {
  const basisStatus = new Map(bases.map((b) => [b.code, b.status]));
  const hits: RuleHit[] = [];
  const counts = { red: 0, yellow: 0, green: 0, notice: 0 };

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const re = compilePattern(rule.pattern);
    if (!re) continue;
    const negateRe = rule.negate ? compilePattern(rule.negate) : null;
    const seen = new Set<string>();
    let lastEnd = -1;
    let match: RegExpExecArray | null;
    let n = 0;
    re.lastIndex = 0;
    while ((match = re.exec(text)) !== null && n < MAX_MATCHES_PER_RULE) {
      if (match[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      const start = match.index;
      const end = start + match[0].length;
      const key = `${start}:${end}`;
      if (seen.has(key) || start < lastEnd) continue; // 同规则重叠命中只计一次
      seen.add(key);
      lastEnd = end;
      const before = text.slice(Math.max(0, start - NEGATE_WINDOW), start);
      if (negateRe) {
        negateRe.lastIndex = 0;
        if (negateRe.test(before)) continue; // “不限/不要求”等否定语境
      }
      const level = rule.level as RuleLevel;
      hits.push({
        ruleCode: rule.code,
        level,
        matchedText: match[0],
        start,
        end,
        explain: rule.explain,
        tip: rule.tip,
        basisCode: rule.basis_code,
        basisStatus: rule.basis_code
          ? ((basisStatus.get(rule.basis_code) as RuleHit["basisStatus"]) ?? "pending")
          : null,
      });
      counts[level] += 1;
      n += 1;
    }
  }

  hits.sort((a, b) => a.start - b.start);
  const score = Math.max(0, 100 - 18 * counts.red - 8 * counts.yellow - 2 * counts.notice);
  const conclusion =
    counts.red > 0
      ? "发现涉嫌违法的歧视性条款。建议保存证据，并通过 12333 人社热线或专业法律渠道咨询。本结果不构成法律意见。"
      : counts.yellow > 0
        ? "发现政策明确禁止的门槛类表述。建议对照法规依据进一步核实，必要时向人社部门反映。"
        : counts.notice > 0
          ? "存在“优先/倾向于”等模糊表述，可能构成隐性门槛，建议结合岗位实际要求判断。"
          : counts.green > 0
            ? "未发现明显歧视性门槛，检出的均为与岗位相关的合理要求。"
            : "未发现明显门槛条款。";

  return { hits, score, conclusion, counts };
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 去掉易混淆字符

export function evidenceCode(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function randomHex(byteLen: number): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
