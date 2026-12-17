// GENERATED-BY: portable migration from kaggle-context candidate
// LAST-EDIT: 2026-12-15
// PURPOSE: 在字节预算之前减掉指定项目规则文件开头的完整 HTML 维护注释头；正文逐字保留，异常原样回退。
// ORIGIN: kernel/hosts/dsh/plugins/kaggle-context（自包含移植）
// CUMULATIVE-DELTA: 首版：四项作用域白名单、五项必需字段校验、正文后缀逐字保留。

import { isAbsolute, join, resolve } from "node:path";

/** 只允许这四项相对项目根路径；不按 basename 或目录通配放行。 */
export const INSTRUCTION_SCOPES = Object.freeze([
	"AGENTS.md",
	"AutoDL实验/AGENTS.md",
	"AutoDL实验/框架/AGENTS.md",
	"Kaggle平台/AGENTS.md",
]);

const REQUIRED_FIELDS = Object.freeze([
	"GENERATED-BY",
	"LAST-EDIT",
	"PURPOSE",
	"ORIGIN",
	"CUMULATIVE-DELTA",
]);

const ALLOWED_FIELDS = new Set([
	...REQUIRED_FIELDS,
	"PREVIOUS-LAST-EDIT",
	"HEADER-HISTORY",
]);

const FIELD_LINE = /^([A-Z][A-Z0-9-]*):(.*)$/;

function unchanged(source, reason) {
	return {
		changed: false,
		content: source,
		reason,
		headerBytes: 0,
	};
}

/**
 * 纯函数：只移除文件开头完整的 HTML 维护注释头，返回其后的逐字后缀（含换行）。
 * 任何残缺或意外格式都返回 changed:false 且 content 与输入完全一致。
 * @param {string} source
 * @returns {{changed:boolean, content:string, reason:string, headerBytes:number}}
 */
export function reduceMaintenanceHeader(source) {
	if (typeof source !== "string") {
		return { changed: false, content: source, reason: "not-text", headerBytes: 0 };
	}
	if (!source.startsWith("<!--")) return unchanged(source, "no-leading-comment");
	if (source.startsWith("<!--\r\n")) {
		// ok
	} else if (!source.startsWith("<!--\n")) {
		return unchanged(source, "unexpected-comment-open");
	}
	const close = source.indexOf("-->", 4);
	if (close < 0) return unchanged(source, "incomplete-header");
	const after = close + 3;
	if (after < source.length) {
		const ch = source[after];
		if (ch === "\r") {
			if (source[after + 1] !== "\n") return unchanged(source, "unexpected-after-header");
		} else if (ch !== "\n") {
			return unchanged(source, "unexpected-after-header");
		}
	}
	const inner = source.slice(4, close);
	const lines = inner.split(/\r?\n/);
	if (lines.length === 0 || lines[0] !== "") return unchanged(source, "unexpected-comment-open");

	let first = 1;
	let last = lines.length;
	while (last > first && lines[last - 1].trim() === "") last -= 1;

	const counts = new Map();
	const values = new Map();
	let current = null;
	let sawField = false;

	for (let i = first; i < last; i += 1) {
		const line = lines[i];
		const match = FIELD_LINE.exec(line);
		if (match !== null) {
			const label = match[1];
			if (!ALLOWED_FIELDS.has(label)) return unchanged(source, "unexpected-field");
			sawField = true;
			counts.set(label, (counts.get(label) ?? 0) + 1);
			current = label;
			values.set(label, (values.get(label) ?? "") + match[2]);
		} else {
			if (!sawField || current === null) return unchanged(source, "unexpected-header-layout");
			values.set(current, `${values.get(current) ?? ""}\n${line}`);
		}
	}

	for (const label of REQUIRED_FIELDS) {
		if (counts.get(label) !== 1) return unchanged(source, "missing-or-duplicate-field");
		if ((values.get(label) ?? "").trim() === "") return unchanged(source, "empty-field");
	}

	const headerBytes = Buffer.byteLength(source.slice(0, after), "utf8");
	return {
		changed: true,
		content: source.slice(after),
		reason: "header-removed",
		headerBytes,
	};
}

function normalized(pathValue, caseInsensitive) {
	const absolute = resolve(pathValue);
	return caseInsensitive ? absolute.toLowerCase() : absolute;
}

/**
 * 判定路径是否恰为项目根下四项白名单之一；不做任何读取。
 * 相对路径按项目根解析；`..` 越界、未知路径、归档路径一律返回 null。
 * @param {string} projectRoot
 * @param {string} candidatePath
 * @returns {string|null}
 */
export function classifyInstructionPath(projectRoot, candidatePath) {
	if (typeof projectRoot !== "string" || typeof candidatePath !== "string") return null;
	const root = resolve(projectRoot);
	const candidate = isAbsolute(candidatePath)
		? resolve(candidatePath)
		: resolve(root, candidatePath);
	const caseInsensitive = process.platform === "win32";
	const candidateKey = normalized(candidate, caseInsensitive);
	for (const scope of INSTRUCTION_SCOPES) {
		const allowed = join(root, ...scope.split("/"));
		if (candidateKey === normalized(allowed, caseInsensitive)) return scope;
	}
	return null;
}
