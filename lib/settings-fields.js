// fork: 运行时设置的可写字段白名单与逐字段校验（无宿主依赖，可单测）
export const SETTABLE_FIELDS = {
	maxBytes: {
		kind: "number",
		min: 1024,
		max: 65536,
		step: 512
	},
	minImportance: {
		kind: "number",
		min: 0,
		max: 10,
		step: 1
	},
	staleAfterDays: {
		kind: "number",
		min: 0,
		max: 3650,
		step: 1
	},
	autoSummarize: { kind: "boolean" },
	autoSummarizeMaxMemories: {
		kind: "number",
		min: 1,
		max: 20,
		step: 1
	},
	proactive: { kind: "boolean" },
	proactiveMode: {
		kind: "enum",
		values: ["hybrid", "ask", "auto"]
	},
	proactiveMinNewLines: {
		kind: "number",
		min: 1,
		max: 20,
		step: 1
	},
	proactiveMaxTokens: {
		kind: "number",
		min: 200,
		max: 8192,
		step: 100
	},
	proactiveMinConfidence: {
		kind: "number",
		min: 0.1,
		max: 1,
		step: 0.05,
		integer: false
	},
	proactiveProvider: {
		kind: "string",
		maxLength: 64
	},
	proactiveModel: {
		kind: "string",
		maxLength: 128
	}
};

/** 单字段校验：类型与范围都合法才收；畸形静默丢弃（面板允许部分成功）。 */
export function validateField(field, value) {
	if (!Object.hasOwn(SETTABLE_FIELDS, field)) return void 0;
	const spec = SETTABLE_FIELDS[field];
	if (spec === undefined) return void 0;
	if (spec.kind === "boolean") return typeof value === "boolean" ? value : void 0;
	if (spec.kind === "enum") return typeof value === "string" && spec.values.includes(value) ? value : void 0;
	if (spec.kind === "string") {
		if (typeof value !== "string") return void 0;
		const trimmed = value.trim();
		return trimmed.length <= (spec.maxLength ?? 128) ? trimmed : void 0;
	}
	if (typeof value !== "number" || !Number.isFinite(value)) return void 0;
	if (spec.integer !== false && !Number.isSafeInteger(value)) return void 0;
	if (value < spec.min || value > spec.max) return void 0;
	return value;
}
