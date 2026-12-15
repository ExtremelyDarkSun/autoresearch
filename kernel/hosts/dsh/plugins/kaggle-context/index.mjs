// GENERATED-BY: portable migration from kaggle-context candidate
// LAST-EDIT: 2026-12-15，enabled 选项可传动态谓词（与布尔值兼容）；每次调用按当前谓词求值，未传保持默认关闭。
// PURPOSE: 提供可独立接线的局部只读 provider 包装与 loadKaggleInstructions：默认关闭，只对白名单规则文件在渲染预算前减掉完整维护注释头。
// ORIGIN: kernel/hosts/dsh/plugins/kaggle-context（自包含移植）
// CUMULATIVE-DELTA: 首版：显式绝对 projectRoot、stat 保留原始大小与版本、仅在 streamText 单次可取消流中去头、target 映射按实例隔离、新增 loadKaggleInstructions 集成入口。
// 追加：enabled 可为布尔或同步谓词函数；谓词抛错按停用处理，setEnabled(false) 仍可强制停用；不改变真实参数、权限或白名单。

import { promises as fsp } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import {
	INSTRUCTION_SCOPES,
	classifyInstructionPath,
	reduceMaintenanceHeader,
} from "./reduction.mjs";

const DEFAULT_CHUNK_BYTES = 16 * 1024;
const DEFAULT_MAX_HEADER_BYTES = 64 * 1024;
const LF_COMMENT_OPEN = "<!--\n";
const CRLF_COMMENT_OPEN = "<!--\r\n";

export { INSTRUCTION_SCOPES, classifyInstructionPath, reduceMaintenanceHeader };

function assertPositiveInt(value, fallback, minimum, name) {
	if (value === undefined) return fallback;
	if (!Number.isInteger(value) || value < minimum) {
		throw new TypeError(`${name} must be an integer >= ${minimum}`);
	}
	return value;
}

function checkAbort(signal) {
	if (!signal?.aborted) return;
	if (typeof signal.throwIfAborted === "function") signal.throwIfAborted();
	const error = new Error("The operation was aborted");
	error.name = "AbortError";
	throw error;
}

function isMissing(error) {
	return error?.code === "ENOENT" || error?.code === "ENOTDIR";
}

function candidateAbsolutePath(pathValue, cwd, projectRoot) {
	if (isAbsolute(pathValue)) return resolve(pathValue);
	if (typeof cwd === "string" && isAbsolute(cwd)) return resolve(cwd, pathValue);
	return resolve(projectRoot, pathValue);
}

/**
 * 在词法白名单之后再用 realpath 核对，拒绝指向项目外或非白名单文件的符号链接。
 * 文件尚不存在时保留词法判定，让原 provider 的 stat 正常报告缺失。
 */
async function canonicalScope(projectRoot, absolutePath, signal) {
	checkAbort(signal);
	const lexical = classifyInstructionPath(projectRoot, absolutePath);
	if (lexical === null) return null;

	let realRoot;
	try {
		realRoot = await fsp.realpath(projectRoot);
	} catch (error) {
		if (isMissing(error)) return lexical;
		return null;
	}
	checkAbort(signal);

	let realCandidate;
	try {
		realCandidate = await fsp.realpath(absolutePath);
	} catch (error) {
		if (isMissing(error)) return lexical;
		return null;
	}
	checkAbort(signal);

	const realScope = classifyInstructionPath(realRoot, realCandidate);
	return realScope === lexical ? realScope : null;
}

/** 按 UTF-8 码点边界切块；每块不超过 maxBytes（maxBytes >= 4）。 */
function* splitChunks(text, maxBytes) {
	if (typeof text !== "string" || text.length === 0) return;
	let start = 0;
	let bytes = 0;
	for (let i = 0; i < text.length; ) {
		const codePoint = text.codePointAt(i);
		const width = codePoint > 0xffff ? 2 : 1;
		const piece = text.slice(i, i + width);
		const size = Buffer.byteLength(piece, "utf8");
		if (bytes > 0 && bytes + size > maxBytes) {
			yield text.slice(start, i);
			start = i;
			bytes = 0;
		}
		bytes += size;
		i += width;
	}
	if (start < text.length) yield text.slice(start);
}

function openingState(prefix, eof) {
	if (prefix.startsWith(LF_COMMENT_OPEN) || prefix.startsWith(CRLF_COMMENT_OPEN)) {
		return "valid";
	}
	if (LF_COMMENT_OPEN.startsWith(prefix) || CRLF_COMMENT_OPEN.startsWith(prefix)) {
		return eof ? "invalid" : "need-more";
	}
	return "invalid";
}

/**
 * 检查一次流的前缀：返回 null 表示需要继续读取；否则给出减头结果或原文回退。
 */
function inspectPrefix(prefix, maxHeaderBytes, eof) {
	const opening = openingState(prefix, eof);
	if (opening === "need-more") return null;
	if (opening === "invalid") return { reduced: false };

	const close = prefix.indexOf("-->", 4);
	if (close < 0) {
		if (Buffer.byteLength(prefix, "utf8") > maxHeaderBytes) return { reduced: false };
		return eof ? { reduced: false } : null;
	}
	if (Buffer.byteLength(prefix.slice(0, close + 3), "utf8") > maxHeaderBytes) {
		return { reduced: false };
	}

	const after = close + 3;
	if (after < prefix.length) {
		const ch = prefix[after];
		if (ch === "\r") {
			if (after + 1 >= prefix.length) {
				return eof ? { reduced: false } : null;
			}
			if (prefix[after + 1] !== "\n") return { reduced: false };
		} else if (ch !== "\n") {
			return { reduced: false };
		}
	} else if (!eof) {
		return null;
	}

	const reduced = reduceMaintenanceHeader(prefix);
	return reduced.changed ? { reduced: true, content: reduced.content } : { reduced: false };
}

async function* reducedStream(baseProvider, baseTarget, signal, chunkBytes, maxHeaderBytes) {
	checkAbort(signal);
	const iterable = await baseProvider.streamText(baseTarget, signal);
	const iterator = iterable[Symbol.asyncIterator]();
	let sourceDone = false;
	let prefix = "";
	let outputPrefix;
	try {
		for (;;) {
			checkAbort(signal);
			const step = await iterator.next();
			checkAbort(signal);
			if (step.done) {
				sourceDone = true;
				const decision = inspectPrefix(prefix, maxHeaderBytes, true);
				outputPrefix = decision.reduced ? decision.content : prefix;
				break;
			}
			prefix += String(step.value);
			const decision = inspectPrefix(prefix, maxHeaderBytes, false);
			if (decision !== null) {
				outputPrefix = decision.reduced ? decision.content : prefix;
				break;
			}
		}
		for (const piece of splitChunks(outputPrefix, chunkBytes)) {
			checkAbort(signal);
			yield piece;
		}
		if (!sourceDone) {
			for (;;) {
				checkAbort(signal);
				const step = await iterator.next();
				checkAbort(signal);
				if (step.done) {
					sourceDone = true;
					break;
				}
				for (const piece of splitChunks(String(step.value), chunkBytes)) {
					checkAbort(signal);
					yield piece;
				}
			}
		}
	} finally {
		if (!sourceDone && typeof iterator.return === "function") {
			try {
				await iterator.return();
			} catch {
				// 提前关闭失败不覆盖取消/读取错误。
			}
		}
	}
}

/**
 * 包装一个只读 provider（只需 resolve/stat/streamText）。
 * 默认关闭；关闭时所有调用按原样委托，不改变原 provider。打开后只拦截白名单规则文件。
 * @param {{resolve:Function, stat:Function, streamText:Function}} baseProvider
 * @param {{projectRoot:string, enabled?:boolean|Function, chunkBytes?:number, maxHeaderBytes?:number}} options
 */
export function createBudgetPrefixProvider(baseProvider, options = {}) {
	if (
		!baseProvider ||
		typeof baseProvider.resolve !== "function" ||
		typeof baseProvider.stat !== "function" ||
		typeof baseProvider.streamText !== "function"
	) {
		throw new TypeError("baseProvider must provide resolve, stat, and streamText");
	}
	if (
		typeof options.projectRoot !== "string" ||
		options.projectRoot.trim() === "" ||
		!isAbsolute(options.projectRoot)
	) {
		throw new TypeError("projectRoot must be a non-empty absolute path");
	}
	const projectRoot = resolve(options.projectRoot);
	const chunkBytes = assertPositiveInt(options.chunkBytes, DEFAULT_CHUNK_BYTES, 4, "chunkBytes");
	const maxHeaderBytes = assertPositiveInt(
		options.maxHeaderBytes,
		DEFAULT_MAX_HEADER_BYTES,
		16,
		"maxHeaderBytes",
	);
	let enabled = typeof options.enabled === "function" ? true : options.enabled === true;
	const enabledPredicate = typeof options.enabled === "function" ? options.enabled : null;
	const targetMeta = new WeakMap();

	function isActive() {
		if (!enabled) return false;
		if (enabledPredicate === null) return true;
		try {
			return enabledPredicate() === true;
		} catch {
			return false;
		}
	}

	function unwrap(target) {
		if (target === null || typeof target !== "object") return target;
		const meta = targetMeta.get(target);
		return meta === undefined ? target : meta.baseTarget;
	}

	const provider = {
		get enabled() {
			return isActive();
		},
		isEnabled() {
			return isActive();
		},
		setEnabled(value) {
			enabled = value === true;
			return isActive();
		},

		async resolve(pathValue, opts = {}) {
			if (!isActive()) return baseProvider.resolve(pathValue, opts);
			const signal = opts?.signal;
			checkAbort(signal);
			const target = await baseProvider.resolve(pathValue, opts);
			checkAbort(signal);
			if (!target || typeof target !== "object") return target;

			const absolute = candidateAbsolutePath(pathValue, opts?.cwd, projectRoot);
			const scope = await canonicalScope(projectRoot, absolute, signal);
			if (scope === null) return target;

			// 若 provider 暴露了绝对 displayPath，它也必须是同一白名单路径。
			if (typeof target.displayPath === "string" && isAbsolute(target.displayPath)) {
				const displayScope = await canonicalScope(projectRoot, target.displayPath, signal);
				if (displayScope !== scope) return target;
			}

			const wrapped = { ...target };
			targetMeta.set(wrapped, { baseTarget: target, scope, absolutePath: absolute });
			return wrapped;
		},

		async stat(target, signal) {
			if (isActive()) checkAbort(signal);
			return baseProvider.stat(unwrap(target), signal);
		},

		async streamText(target, signal) {
			const meta =
				target !== null && typeof target === "object" ? targetMeta.get(target) : undefined;
			if (!isActive()) {
				return baseProvider.streamText(meta === undefined ? target : meta.baseTarget, signal);
			}
			if (meta === undefined) return baseProvider.streamText(target, signal);
			checkAbort(signal);
			return reducedStream(
				baseProvider,
				meta.baseTarget,
				signal,
				chunkBytes,
				maxHeaderBytes,
			);
		},
	};

	return provider;
}

/**
 * 上层集成入口：用显式绝对 projectRoot 在本地创建只读 provider，再交给 SDK 或兼容加载器。
 * 默认关闭（enabled=false），关闭时逐字委托原 fs，不做任何全局拦截或改写。
 * @param {(options:object, fileSystem:object)=>Promise<any>} loadBaselineInstructions
 * @param {{projectRoot:string, [key:string]:any}} options
 * @param {{resolve:Function, stat:Function, streamText:Function}} fs
 * @param {boolean} [enabled=false]
 */
export async function loadKaggleInstructions(
	loadBaselineInstructions,
	options,
	fs,
	enabled = false,
) {
	if (typeof loadBaselineInstructions !== "function") {
		throw new TypeError("loadBaselineInstructions must be a function");
	}
	if (options === null || typeof options !== "object") {
		throw new TypeError("options must be an object");
	}
	const provider = createBudgetPrefixProvider(fs, {
		projectRoot: options.projectRoot,
		enabled: enabled === true,
	});
	return loadBaselineInstructions(options, provider);
}
