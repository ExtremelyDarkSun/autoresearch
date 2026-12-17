// GENERATED-BY: portable migration test
// LAST-EDIT: 2026-12-15
// PURPOSE: 离线验证 kaggle-context 的维护头解析、作用域白名单、默认关闭的局部 provider、loadKaggleInstructions 集成入口、流式去头与可选参考 SDK 联动；不依赖原项目或固定盘符。
// ORIGIN: kernel/hosts/dsh/plugins/kaggle-context（自包含测试）
// CUMULATIVE-DELTA: 首版：全部夹具在系统临时目录合成，SDK 仅在提供 KAGGLE_DSH_SDK_ROOT 时加载并校验缺失。

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createReadStream, promises as fsp } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
	INSTRUCTION_SCOPES,
	classifyInstructionPath,
	createBudgetPrefixProvider,
	loadKaggleInstructions,
	reduceMaintenanceHeader,
} from "./index.mjs";

const HEADER = [
	"<!--",
	"GENERATED-BY: fixture",
	"LAST-EDIT: 2026-12-15",
	"PURPOSE: fixture purpose",
	"ORIGIN: fixture origin",
	"CUMULATIVE-DELTA: fixture delta",
	"-->",
].join("\n");

const BODY = "\n\n# 正文\n\n用户纠正：这一句必须原样保留。\n规则尾行  \n";
const ORIGINAL = `${HEADER}${BODY}`;

function sha256(text) {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

async function withTemp(fn) {
	const dir = await mkdtemp(join(tmpdir(), "kaggle-context-"));
	try {
		return await fn(dir);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

async function writeAt(root, rel, content) {
	const full = join(root, ...rel.split("/"));
	await mkdir(dirname(full), { recursive: true });
	await writeFile(full, content, "utf8");
	return full;
}

async function collect(iterable) {
	let out = "";
	for await (const chunk of iterable) out += chunk;
	return out;
}

function makeLocalProvider(chunkBytes = 16 * 1024) {
	const calls = { resolve: 0, stat: 0, streamText: 0, resolveTargets: [], statTargets: [], streamTargets: [] };
	return {
		calls,
		async resolve(pathValue, opts = {}) {
			calls.resolve += 1;
			const absolute = resolve(opts?.cwd ?? process.cwd(), pathValue);
			const target = { targetKey: absolute, displayPath: absolute };
			calls.resolveTargets.push(target);
			return target;
		},
		async stat(target, signal) {
			calls.stat += 1;
			calls.statTargets.push(target);
			signal?.throwIfAborted?.();
			try {
				const info = await fsp.stat(target.targetKey);
				return {
					type: info.isFile() ? "file" : info.isDirectory() ? "directory" : "other",
					...(info.isFile() ? { size: info.size } : {}),
					version: `${info.mtimeMs}:${info.size}`,
				};
			} catch (error) {
				if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return undefined;
				throw error;
			}
		},
		async streamText(target, signal) {
			calls.streamText += 1;
			calls.streamTargets.push(target);
			signal?.throwIfAborted?.();
			return createReadStream(target.targetKey, { encoding: "utf8", highWaterMark: chunkBytes, signal });
		},
	};
}

function makeMemoryProvider(entries, sourceChunkChars = Number.POSITIVE_INFINITY) {
	const calls = { resolve: 0, stat: 0, streamText: 0, closed: 0, resolveTargets: [], statTargets: [], streamTargets: [] };
	return {
		calls,
		async resolve(pathValue, opts = {}) {
			calls.resolve += 1;
			const absolute = resolve(opts?.cwd ?? process.cwd(), pathValue);
			const target = { targetKey: absolute, displayPath: absolute };
			calls.resolveTargets.push(target);
			return target;
		},
		async stat(target, signal) {
			calls.stat += 1;
			calls.statTargets.push(target);
			signal?.throwIfAborted?.();
			const content = entries.get(target.targetKey);
			if (content === undefined) return undefined;
			const size = Buffer.byteLength(content, "utf8");
			return { type: "file", size, version: `mem:${size}` };
		},
		async streamText(target, signal) {
			calls.streamText += 1;
			calls.streamTargets.push(target);
			signal?.throwIfAborted?.();
			const content = entries.get(target.targetKey);
			if (content === undefined) {
				const error = new Error("not found");
				error.code = "ENOENT";
				throw error;
			}
			return (async function* () {
				try {
					if (content.length === 0) return;
					for (let offset = 0; offset < content.length; offset += sourceChunkChars) {
						signal?.throwIfAborted?.();
						yield content.slice(offset, offset + sourceChunkChars);
					}
				} finally {
					calls.closed += 1;
				}
			})();
		},
	};
}

test("维护头解析与作用域白名单：完整五项才减，异常及非白名单原样", async () => {
	for (const body of ["", "\n", BODY, "\r\n\r\n# CRLF 正文\r\n"]) {
		const result = reduceMaintenanceHeader(`${HEADER}${body}`);
		assert.equal(result.changed, true);
		assert.equal(result.content, body);
		assert.equal(result.headerBytes, Buffer.byteLength(HEADER, "utf8"));
	}
	const crlfHeader = HEADER.replaceAll("\n", "\r\n");
	const crlfBody = "\r\n\r\n# 正文\r\n";
	assert.equal(reduceMaintenanceHeader(`${crlfHeader}${crlfBody}`).content, crlfBody);

	const extended = [
		"<!--",
		"GENERATED-BY: g",
		"LAST-EDIT: l",
		"PREVIOUS-LAST-EDIT: old",
		"PURPOSE: p",
		"ORIGIN: o",
		"CUMULATIVE-DELTA: first",
		"续行值",
		"HEADER-HISTORY: path-->",
		"",
		"# 正文",
		"",
	].join("\n");
	assert.equal(reduceMaintenanceHeader(extended).content, "\n\n# 正文\n");

	for (const [name, source] of [
		["无注释头", "# 标题\n"],
		["BOM", `\uFEFF${HEADER}\n正文`],
		["未闭合", HEADER.slice(0, -3)],
		["头后无换行", `${HEADER}正文`],
		["空字段", HEADER.replace("PURPOSE: fixture purpose", "PURPOSE:   ")],
		["重复字段", HEADER.replace("PURPOSE: fixture purpose", "PURPOSE: fixture purpose\nPURPOSE: p2")],
		["未知字段", HEADER.replace("PURPOSE: fixture purpose", "PURPOSE: fixture purpose\nFOO: x")],
		["缺字段", HEADER.split("\n").filter((line) => !line.startsWith("ORIGIN:")).join("\n") + "\n正文"],
	]) {
		const result = reduceMaintenanceHeader(source);
		assert.equal(result.changed, false, name);
		assert.equal(result.content, source, name);
		assert.equal(result.headerBytes, 0, name);
	}

	await withTemp(async (root) => {
		const project = join(root, "project");
		assert.deepEqual([...INSTRUCTION_SCOPES], [
			"AGENTS.md",
			"AutoDL实验/AGENTS.md",
			"AutoDL实验/框架/AGENTS.md",
			"Kaggle平台/AGENTS.md",
		]);
		for (const scope of INSTRUCTION_SCOPES) {
			assert.equal(classifyInstructionPath(project, scope), scope);
			assert.equal(classifyInstructionPath(project, join(project, ...scope.split("/"))), scope);
		}
		for (const denied of [
			"AGENTS.local.md",
			"CLAUDE.md",
			"other/AGENTS.md",
			"AutoDL实验/框架/archive/AGENTS.md",
			"AutoDL实验/.. /AGENTS.md",
			join(root, "outside", "AGENTS.md"),
		]) {
			assert.equal(classifyInstructionPath(project, denied), null, denied);
		}
	});
});

test("projectRoot 必须是非空绝对路径；provider 默认关闭且不改原 provider", async () => {
	await withTemp(async (root) => {
		const project = join(root, "project");
		await mkdir(project, { recursive: true });
		const base = makeLocalProvider();
		for (const bad of [undefined, "", "   ", "project", "./project", null, 123]) {
			assert.throws(() => createBudgetPrefixProvider(base, { projectRoot: bad }), TypeError, String(bad));
		}
		const keysBefore = Object.getOwnPropertyNames(base).sort();
		const provider = createBudgetPrefixProvider(base, { projectRoot: project });
		assert.equal(provider.enabled, false);
		assert.equal(provider.writeText, undefined);
		assert.equal(provider.readText, undefined);
		assert.equal(provider.setEnabled(true), true);
		assert.equal(provider.setEnabled(false), false);
		assert.deepEqual(Object.getOwnPropertyNames(base).sort(), keysBefore);
	});
});

test("默认关闭时原文透传；启用后仅流式减头，stat 保留原始大小与版本，停用恢复", async () => {
	await withTemp(async (root) => {
		const project = join(root, "project");
		const home = join(root, "home");
		await mkdir(project, { recursive: true });
		await mkdir(home, { recursive: true });
		const file = await writeAt(project, "AGENTS.md", ORIGINAL);
		const unknown = await writeAt(project, "other/AGENTS.md", ORIGINAL);
		const outside = await writeAt(root, "outside/AGENTS.md", ORIGINAL);
		const global = await writeAt(home, "AGENTS.md", ORIGINAL);
		const base = makeLocalProvider(17);
		const provider = createBudgetPrefixProvider(base, { projectRoot: project });
		const hashBefore = sha256(await readFile(file, "utf8"));

		const originalTarget = await provider.resolve(file);
		const originalInfo = await provider.stat(originalTarget);
		assert.equal(await collect(await provider.streamText(originalTarget)), ORIGINAL);

		provider.setEnabled(true);
		assert.equal(await readFile(file, "utf8"), ORIGINAL, "启用时不得改写源文件或拦截全局 fs");
		const wrapped = await provider.resolve(file);
		const wrappedBase = base.calls.resolveTargets.at(-1);
		assert.notEqual(wrapped, originalTarget);
		assert.notEqual(wrapped, wrappedBase);
		const streamsBeforeStat = base.calls.streamText;
		const stat = await provider.stat(wrapped);
		assert.equal(stat.size, originalInfo.size);
		assert.equal(stat.version, originalInfo.version);
		assert.equal(stat.size, Buffer.byteLength(ORIGINAL, "utf8"));
		assert.equal(base.calls.streamText, streamsBeforeStat, "stat 不得读取正文");
		assert.equal(base.calls.statTargets.at(-1), wrappedBase);
		assert.equal(await collect(await provider.streamText(wrapped)), BODY);
		assert.equal(base.calls.streamTargets.at(-1), wrappedBase);

		for (const pathValue of [unknown, outside, global]) {
			const target = await provider.resolve(pathValue);
			assert.equal(await collect(await provider.streamText(target)), ORIGINAL, pathValue);
			assert.equal((await provider.stat(target)).size, Buffer.byteLength(ORIGINAL, "utf8"), pathValue);
		}

		provider.setEnabled(false);
		assert.equal((await provider.stat(wrapped)).size, Buffer.byteLength(ORIGINAL, "utf8"));
		assert.equal(base.calls.statTargets.at(-1), wrappedBase);
		assert.equal(await collect(await provider.streamText(wrapped)), ORIGINAL);
		assert.equal(base.calls.streamTargets.at(-1), wrappedBase);
		assert.equal(sha256(await readFile(file, "utf8")), hashBefore);
	});
});

test("loadKaggleInstructions 默认关闭，启用后经局部 provider 减头，显式绝对路径必填", async () => {
	await withTemp(async (root) => {
		const project = join(root, "project");
		await mkdir(project, { recursive: true });
		const file = await writeAt(project, "AGENTS.md", ORIGINAL);
		const base = makeLocalProvider();
		const options = { projectRoot: project, cwd: project, maxBytes: 65536, marker: "keep" };
		let calls = 0;
		async function fakeLoader(receivedOptions, fileSystem) {
			calls += 1;
			assert.equal(receivedOptions, options, "options 原样交给加载器");
			assert.equal(receivedOptions.marker, "keep");
			const target = await fileSystem.resolve("AGENTS.md", { cwd: project });
			const info = await fileSystem.stat(target);
			const text = await collect(await fileSystem.streamText(target));
			return { text, size: info.size, path: file };
		}

		const disabled = await loadKaggleInstructions(fakeLoader, options, base);
		assert.equal(calls, 1);
		assert.equal(disabled.text, ORIGINAL);
		assert.equal(disabled.size, Buffer.byteLength(ORIGINAL, "utf8"));

		const enabled = await loadKaggleInstructions(fakeLoader, options, base, true);
		assert.equal(calls, 2);
		assert.equal(enabled.text, BODY);
		assert.equal(enabled.size, Buffer.byteLength(ORIGINAL, "utf8"));
		assert.equal(disabled.size, enabled.size);

		const before = calls;
		for (const badOptions of [null, {}, { projectRoot: "relative/root" }, { projectRoot: "" }]) {
			await assert.rejects(
				() => loadKaggleInstructions(fakeLoader, badOptions, base, true),
				TypeError,
			);
		}
		await assert.rejects(() => loadKaggleInstructions(null, options, base), TypeError);
		assert.equal(calls, before, "参数非法时不得调用加载器");
	});
});

test("窗口/分块/取消/提前关闭：跨 chunk 判断闭合，异常原文回退，底层迭代器关闭", async () => {
	await withTemp(async (root) => {
		const project = join(root, "project");
		await mkdir(project, { recursive: true });
		const file = join(project, "AGENTS.md");
		const body = "\n\n# 正文\n尾部 TAIL\n";
		const valid = `${HEADER}${body}`;

		async function run(source, sourceChunkChars, extra = {}) {
			const base = makeMemoryProvider(new Map([[file, source]]), sourceChunkChars);
			const provider = createBudgetPrefixProvider(base, {
				projectRoot: project,
				enabled: true,
				chunkBytes: 1024,
				...extra,
			});
			const target = await provider.resolve(file);
			const streamsBefore = base.calls.streamText;
			const info = await provider.stat(target);
			assert.equal(info.size, Buffer.byteLength(source, "utf8"));
			assert.equal(base.calls.streamText, streamsBefore, "stat 不得预读正文");
			const text = await collect(await provider.streamText(target));
			assert.equal(base.calls.streamText, streamsBefore + 1, "每次读取只用一条数据流");
			return text;
		}

		for (const chunkChars of [1, 2, HEADER.length, HEADER.length + 1]) {
			assert.equal(await run(valid, chunkChars), body, `chunk=${chunkChars}`);
		}
		const crlfHeader = HEADER.replaceAll("\n", "\r\n");
		const crlfBody = "\r\n\r\n# 正文\r\n";
		for (const chunkChars of [1, crlfHeader.length + 1]) {
			assert.equal(await run(`${crlfHeader}${crlfBody}`, chunkChars), crlfBody);
		}
		assert.equal(await run(`${HEADER}正文紧跟`, 1), `${HEADER}正文紧跟`);
		assert.equal(await run(`${HEADER}\r正文`, 1), `${HEADER}\r正文`);
		assert.equal(await run(`${HEADER.slice(0, -3)}\n正文`, 1), `${HEADER.slice(0, -3)}\n正文`);
		const missingField = valid.replace("PURPOSE: fixture purpose\n", "");
		assert.equal(await run(missingField, 1), missingField);
		assert.equal(await run(valid, 1, { maxHeaderBytes: 16 }), valid);

		const base = makeMemoryProvider(new Map([[file, valid]]));
		const provider = createBudgetPrefixProvider(base, { projectRoot: project, enabled: true, chunkBytes: 4096 });
		const target = await provider.resolve(file);
		const controller = new AbortController();
		controller.abort(new Error("stop-before-call"));
		const resolveCalls = base.calls.resolve;
		const statCalls = base.calls.stat;
		const streamCalls = base.calls.streamText;
		await assert.rejects(() => provider.resolve(file, { signal: controller.signal }));
		await assert.rejects(() => provider.stat(target, controller.signal));
		await assert.rejects(() => provider.streamText(target, controller.signal));
		assert.deepEqual([base.calls.resolve, base.calls.stat, base.calls.streamText], [resolveCalls, statCalls, streamCalls]);

		const iterator = (await provider.streamText(target))[Symbol.asyncIterator]();
		const first = await iterator.next();
		assert.equal(first.done, false);
		await iterator.return();
		assert.ok(base.calls.closed > 0, "提前关闭应关闭底层迭代器");
	});
});

test("仓库 project 模板的维护头可减且正文逐字保留", async () => {
	const templatePath = fileURLToPath(new URL("../../../../../project/AGENTS.md", import.meta.url));
	const source = await readFile(templatePath, "utf8");
	const reduced = reduceMaintenanceHeader(source);
	assert.equal(reduced.changed, true);
	assert.ok(reduced.content.startsWith("\n# 研究项目入口"));
	assert.equal(reduced.content, source.slice(source.indexOf("-->") + 3));
});

test("可选参考 SDK：提供 KAGGLE_DSH_SDK_ROOT 时用真实 loadBaselineInstructions 对比启停", async (t) => {
	const sdkRoot = process.env.KAGGLE_DSH_SDK_ROOT || process.env.DSH_SDK_ROOT || "";
	if (!sdkRoot) {
		t.skip("未提供 KAGGLE_DSH_SDK_ROOT/DSH_SDK_ROOT，跳过真实 SDK 联动");
		return;
	}
	const sdkFile = resolve(sdkRoot, "packages/context/agent-instructions/lib/index.js");
	await assert.doesNotReject(
		() => fsp.access(sdkFile),
		`指定的 SDK 根缺少指令加载模块：${sdkFile}`,
	);
	const { loadBaselineInstructions, renderAgentInstructions } = await import(pathToFileURL(sdkFile).href);

	await withTemp(async (root) => {
		const project = join(root, "project");
		const home = join(root, "home");
		await mkdir(project, { recursive: true });
		await mkdir(home, { recursive: true });
		const file = await writeAt(project, "AGENTS.md", ORIGINAL);
		const base = makeLocalProvider();
		const options = {
			cwd: project,
			dshHome: home,
			projectRoot: project,
			maxBytes: 65536,
			maxSourceBytes: 1 << 20,
			instructionFileCandidates: ["AGENTS.md"],
			localInstructionFileCandidates: [],
		};

		const before = await loadKaggleInstructions(loadBaselineInstructions, options, base);
		assert.ok(before);
		assert.ok(before.text.includes("GENERATED-BY:"));
		assert.equal(
			before.text,
			renderAgentInstructions([{ absolutePath: file, displayPath: "AGENTS.md", content: ORIGINAL }], { maxBytes: 65536 }).text,
		);

		const after = await loadKaggleInstructions(loadBaselineInstructions, options, base, true);
		assert.ok(after);
		assert.equal(after.omitted.length, 0);
		assert.equal(after.truncated.length, 0);
		assert.ok(!after.text.includes("GENERATED-BY:"));
		assert.ok(after.text.includes(BODY.trim()));
		assert.equal(
			after.text,
			renderAgentInstructions([{ absolutePath: file, displayPath: "AGENTS.md", content: BODY }], { maxBytes: 65536 }).text,
		);
		assert.ok(Buffer.byteLength(after.text, "utf8") < Buffer.byteLength(before.text, "utf8"));
	});
});
