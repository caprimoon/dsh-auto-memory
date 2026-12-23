// 主动记忆的纯逻辑（无宿主依赖，可单测）
export const PROACTIVE_SYSTEM_PROMPT = [
	"You maintain long-term memory for a coding agent. You get the tail of one conversation.",
	"Decide whether it contains something worth persisting ACROSS sessions.",
	"",
	"REMEMBER only when the USER stated or confirmed a fact that (a) still guides future work and",
	"(b) cannot be recovered from the code, the commits, or the project docs. Good cases:",
	"- who they are: role, expertise, durable preferences (type \"user\");",
	"- how the agent should work, or a correction of it (type \"feedback\");",
	"- standing rules, plans, constraints or external resources that outlive this conversation and",
	"  are not written anywhere in the repository (type \"project\" or \"reference\").",
	"",
	"DO NOT remember implementation details. These are never memories, even when the user",
	"confirmed them in this conversation:",
	"- a constant, config key, flag or env var value (e.g. keep UNIT_ID as 10000);",
	"- a file, function or module path, a diff, a refactor step or a migration step;",
	"- a bug symptom or a one-off debugging finding;",
	"- anything a new session could learn by reading the code, git log, AGENTS.md or project docs.",
	"",
	"Durability test: imagine a fresh session with no memory of this conversation. If reading the",
	"repository answers it, answer remember=false. Only a sentence that preserves the USER's own",
	"intent — which the repo cannot tell you — deserves to be remembered.",
	"",
	"Confidence: 0.9 and above only when the user stated a standing rule in their own words.",
	"Confirmed implementation details belong below 0.3; they are skipped.",
	"",
	"Reply with ONE JSON object and nothing else:",
	"{\"remember\":false}",
	"or",
	"{\"remember\":true,\"name\":\"kebab-case-id\",\"type\":\"user|feedback|project|reference\",",
	" \"confidence\":0.0,\"title\":\"short heading\",\"description\":\"one line <=160 chars\",",
	" \"body\":\"markdown fact; for feedback include **Why:** and **How to apply:** lines\",",
	" \"reason\":\"why this survives the session and is not recoverable from the repo\"}"
].join("\n");


/** 各类型默认重要度（必须 >= minImportance 才会被注入/检索看重）。 */
export const PROACTIVE_IMPORTANCE = {
	user: 8,
	feedback: 7,
	project: 6,
	reference: 5
};

export function proactiveName(value) {
	return String(value ?? "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}

export function proactiveParse(raw) {
	const text = String(raw ?? "");
	const start = text.indexOf("{");
	const end = text.lastIndexOf("}");
	if (start < 0 || end <= start) return null;
	try {
		const value = JSON.parse(text.slice(start, end + 1));
		return value !== null && typeof value === "object" ? value : null;
	} catch {
		return null;
	}
}

/** 纯决策：write = 静默写；ask = 先问；skip = 不值得记。 */
export function proactiveDecision(mode, verdict, options) {
	if (verdict === null || verdict.remember !== true) return "skip";
	if (mode === "auto") return "write";
	if (mode === "ask") return "ask";
	const confidence = typeof verdict.confidence === "number" && Number.isFinite(verdict.confidence) ? verdict.confidence : 0.5;
	const threshold = typeof options?.proactiveMinConfidence === "number" ? options.proactiveMinConfidence : 0.8;
	if (["user", "project", "reference"].includes(verdict.type) && confidence >= threshold) return "write";
	return "ask";
}

/** 用户明确写成长久规则的句子，不算代码细节。 */
const LONG_RULE_RE = /(以后|今后|从现在起|始终|一律|都按|都要|必须|禁止|不要再|默认用|from now on|always|never|must not|by default)/i;
/** 全大写常量 / camelCase 标识符。 */
const IDENTIFIER_RE = /\b[A-Z][A-Z0-9_]{2,}\b|\b[a-z]+[A-Z][A-Za-z0-9]*\b/;
/** key = value 形式的取值。 */
const ASSIGN_RE = /=\s*['"`][^'"`]{1,40}['"`]/;
/** 路径样式的片段（a/b/c、./x/y、带扩展名）。 */
const PATH_RE = /(?:^|\s)(?:\.{0,2}\/)?[\w-]+(?:\/[\w.-]+){1,}|\b[\w./-]+\.(?:ts|tsx|js|jsx|vue|py|go|java|kt|rs|php|rb|css|scss|json|ya?ml)\b/;

/**
 * 判断候选是不是“代码/实现细节”：两个以上信号即判是；只有一个信号时，低置信也判是。
 * 命中后直接跳过，不静默写、也不弹询问卡片。
 */
export function looksLikeCodeDetail(text, confidence) {
	const value = String(text ?? "");
	if (value.length === 0) return false;
	if (LONG_RULE_RE.test(value)) return false;
	const signals = [IDENTIFIER_RE.test(value), ASSIGN_RE.test(value), PATH_RE.test(value)].filter(Boolean).length;
	if (signals >= 2) return true;
	const score = typeof confidence === "number" ? confidence : 0.5;
	return signals >= 1 && score < 0.7;
}
