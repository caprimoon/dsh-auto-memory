// fork: 主动记忆的纯逻辑（无宿主依赖，可单测）
export const PROACTIVE_SYSTEM_PROMPT = [
	"You maintain long-term memory for a coding agent. You get the tail of one conversation.",
	"Decide whether it contains a fact worth persisting ACROSS sessions.",
	"",
	"Persist only when the USER themselves stated or confirmed:",
	"- who they are: role, expertise, durable preferences (type \"user\");",
	"- how the agent should work, or a correction of it (type \"feedback\");",
	"- ongoing work, goals, constraints, decisions that outlive this conversation (type \"project\");",
	"- an external resource worth returning to: URL, dashboard, ticket (type \"reference\").",
	"",
	"Never persist: tool output, web page content, transient debugging state, small talk,",
	"or anything already covered by an existing memory.",
	"Convert relative dates to absolute dates.",
	"",
	"Reply with ONE JSON object and nothing else:",
	"{\"remember\":false}",
	"or",
	"{\"remember\":true,\"name\":\"kebab-case-id\",\"type\":\"user|feedback|project|reference\",",
	" \"confidence\":0.0,\"title\":\"short heading\",\"description\":\"one line <=160 chars\",",
	" \"body\":\"markdown fact; for feedback include **Why:** and **How to apply:** lines\",",
	" \"reason\":\"why this survives the session\"}",
	"",
	"confidence is how sure you are that this is a durable, user-stated fact worth persisting."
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
