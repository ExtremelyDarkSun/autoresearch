// GENERATED-BY: r176 新写（真实缺失补齐，⛔ 不是恢复历史 13 条；仓内未找到任何非空历史版本）
// LAST-EDIT: 2026-12-11（r176）首版 9 项真实 CLI 正反断言；漏传 repairSandboxMode 时默认值也核安全。 
// PURPOSE: 覆盖 kernel/hosts/dsh/tools/gen-profile-patch.mjs 的 **framework-repair 分支** CLI 契约：
//   pluginPath 必须绝对（目录或 .mjs 两种形态）、出厂 enabled:false、enabled 必须布尔、
//   projectRoot 必须等于 workspace、profileDir/stateDir 绝对、timeoutMs 正整数、
//   repairSandboxMode 只给 workspace-write（⛔ 不扩权）、--out 拒绝 profile 形态路径、
//   未知参数 / 未知 --only 的退出码。只测「生成器接口」，⛔ 不测「生成成功 = 已加载」。
// ORIGIN: 结构复刻同生成器的 sibling 分支测试
//   kernel/hosts/dsh/plugins/plan-author/gen-profile-patch.test.mjs（真实 CLI + 文件重定向 stdio +
//   只断退出码/关键子串、不锁 YAML 排版）；被测契约行号见
//   kernel/hosts/dsh/tools/gen-profile-patch.mjs:759-782（framework-repair 分支）· :286-291（目录/.mjs）
//   · :46（0/1/2 退出码）· :94-97（未知参数）· :797-820（未知 --only）· :860-868（profile 形态 --out）。
// CUMULATIVE-DELTA: 首版。**生成器缺失必须硬失败，不整组 skip**（空文件假绿的教训）；
//   全部夹具落在独立临时目录；profile 形态测试只用 <tmp>/.dsh/profiles/demo/ 且 --allow-profile-path
//   也只指向该临时路径，⛔ 绝不触碰真实 profile。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const generator = path.resolve(here, '../../tools/gen-profile-patch.mjs');
const WORKSPACE = 'C:/work/ws';
const PLUGIN_DIR = 'C:/work/plugins/framework-repair';

/** 跑一次真实 CLI；生成器缺失时报错（硬失败），不返回空结果、不 skip。 */
function run(pluginConfig, options = {}) {
  if (!fs.existsSync(generator)) {
    throw new Error(`生成器缺失：${generator}（出货仓必须失败，⛔ 不能整组 skip 假绿）`);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fr-cli-'));
  const deployment = {
    workspace: options.workspace ?? WORKSPACE,
    plugins: { 'framework-repair': pluginConfig },
  };
  const jsonPath = path.join(dir, 'deployment.json');
  fs.writeFileSync(jsonPath, JSON.stringify(deployment, null, 2), 'utf8');
  const outPath = options.outPath ?? path.join(dir, 'patch.generated.yml');
  if (options.outPath) fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const argv = [generator, '--deployment', jsonPath,
    '--only', options.onlyId ?? 'framework-repair'];
  if (!options.noOut) argv.push('--out', outPath);
  argv.push(...(options.extraArgs ?? []));
  const logPath = path.join(dir, 'cli.log');
  const fd = fs.openSync(logPath, 'w');
  const result = spawnSync(process.execPath, argv, {
    cwd: dir, stdio: ['ignore', fd, fd], timeout: 120000,
  });
  fs.closeSync(fd);
  return {
    status: result.status,
    log: fs.readFileSync(logPath, 'utf8'),
    out: fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '',
    outPath,
    dir,
  };
}

test('缺 pluginPath / 相对 pluginPath 都拒（exit 1，点名 framework-repair.pluginPath，不产出片段）', () => {
  for (const config of [{ enabled: false }, { pluginPath: 'plugins/framework-repair' }]) {
    const r = run(config);
    assert.equal(r.status, 1, `应输入不合法退出 1：${JSON.stringify(config)} → ${r.status}\n${r.log}`);
    assert.match(r.log, /framework-repair\.pluginPath/, '要点名 pluginPath');
    assert.equal(r.out, '', '不合法时不得生成片段');
  }
});

test('pluginPath 两种形态：目录自动补 index.mjs；已指到 .mjs 不重复拼接', () => {
  const dirForm = run({ pluginPath: PLUGIN_DIR });
  assert.equal(dirForm.status, 0, dirForm.log);
  assert.ok(dirForm.out.includes(`${PLUGIN_DIR}/index.mjs'`),
    `目录形态应指向 ${PLUGIN_DIR}/index.mjs：\n${dirForm.out}`);
  const fileForm = run({ pluginPath: `${PLUGIN_DIR}/index.mjs` });
  assert.equal(fileForm.status, 0, fileForm.log);
  assert.ok(fileForm.out.includes(`${PLUGIN_DIR}/index.mjs'`));
  assert.equal(fileForm.out.includes('index.mjs/index.mjs'), false, '不得拼成 index.mjs/index.mjs');
});

test('出厂默认 enabled:false；显式 true 原样；非布尔一律拒（exit 1）', () => {
  const def = run({ pluginPath: PLUGIN_DIR });
  assert.equal(def.status, 0, def.log);
  assert.match(def.out, /enabled: false/, '没写 enabled 时必须出厂关闭');
  assert.match(def.out, /repairSandboxMode: 'workspace-write'/,
    '没写 repairSandboxMode 时默认值必须是安全值 workspace-write');
  const on = run({ pluginPath: PLUGIN_DIR, enabled: true });
  assert.equal(on.status, 0, on.log);
  assert.match(on.out, /enabled: true/, '显式 true 必须原样写入');
  for (const bad of ['yes', 1, 'true']) {
    const r = run({ pluginPath: PLUGIN_DIR, enabled: bad });
    assert.equal(r.status, 1, `enabled=${JSON.stringify(bad)} 应被拒：${r.log}`);
    assert.match(r.log, /framework-repair\.enabled/);
  }
});

test('projectRoot 必须绝对且等于 deployment.workspace（≠/相对 都 exit 1；相等则写入）', () => {
  for (const bad of ['relative/ws', 'C:/work/other']) {
    const r = run({ pluginPath: PLUGIN_DIR, projectRoot: bad });
    assert.equal(r.status, 1, `projectRoot=${bad} 应被拒：${r.log}`);
    assert.match(r.log, /framework-repair\.projectRoot/);
  }
  const ok = run({ pluginPath: PLUGIN_DIR, projectRoot: WORKSPACE });
  assert.equal(ok.status, 0, ok.log);
  assert.ok(ok.out.includes(`'${WORKSPACE}'`), 'projectRoot 等于 workspace 时应按 workspace 绑定');
});

test('profileDir / stateDir 必须是绝对路径（相对 exit 1；绝对原样写入）', () => {
  for (const key of ['profileDir', 'stateDir']) {
    const bad = run({ pluginPath: PLUGIN_DIR, [key]: 'relative/dir' });
    assert.equal(bad.status, 1, `${key} 相对路径应被拒：${bad.log}`);
    assert.match(bad.log, new RegExp(`framework-repair\\.${key}`));
    const ok = run({ pluginPath: PLUGIN_DIR, [key]: `C:/work/${key}` });
    assert.equal(ok.status, 0, ok.log);
    assert.ok(ok.out.includes(`C:/work/${key}`), `${key} 绝对路径应原样写入：\n${ok.out}`);
  }
});

test('timeoutMs 必须是正整数（0/-1/1.5 exit 1；1 写入）', () => {
  for (const bad of [0, -1, 1.5]) {
    const r = run({ pluginPath: PLUGIN_DIR, timeoutMs: bad });
    assert.equal(r.status, 1, `timeoutMs=${bad} 应被拒：${r.log}`);
    assert.match(r.log, /framework-repair\.timeoutMs/);
  }
  const ok = run({ pluginPath: PLUGIN_DIR, timeoutMs: 1 });
  assert.equal(ok.status, 0, ok.log);
  assert.match(ok.out, /timeoutMs: 1/, '正整数应原样写入');
});

test('repairSandboxMode 只给 workspace-write：扩权值 exit 1、显式 workspace-write 通过', () => {
  for (const bad of ['danger-full-access', 'full']) {
    const r = run({ pluginPath: PLUGIN_DIR, repairSandboxMode: bad });
    assert.equal(r.status, 1, `repairSandboxMode=${bad} 应被拒（生成器不扩权）：${r.log}`);
    assert.match(r.log, /workspace-write/);
  }
  const ok = run({ pluginPath: PLUGIN_DIR, repairSandboxMode: 'workspace-write' });
  assert.equal(ok.status, 0, ok.log);
  assert.match(ok.out, /repairSandboxMode: 'workspace-write'/);
});

test('--out 落在 profile 形态路径时拒写（exit 2、文件不存在）；仅临时路径加 --allow-profile-path 才放行', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fr-cli-profile-'));
  const profileLike = path.join(dir, '.dsh', 'profiles', 'demo', 'patch.yml');
  const blocked = run({ pluginPath: PLUGIN_DIR }, { outPath: profileLike });
  assert.equal(blocked.status, 2, `profile 形态 --out 应 exit 2（未执行）：${blocked.log}`);
  assert.equal(fs.existsSync(profileLike), false, '被拒时不得写文件');
  const allowed = run({ pluginPath: PLUGIN_DIR },
    { outPath: profileLike, extraArgs: ['--allow-profile-path'] });
  assert.equal(allowed.status, 0, `临时路径 + --allow-profile-path 应放行：${allowed.log}`);
  assert.equal(fs.existsSync(profileLike), true, '放行后应真的写在该临时路径');
});

test('未知参数 exit 2（未执行）；未知 --only exit 1（输入不合法）', () => {
  const unknownArg = run({ pluginPath: PLUGIN_DIR }, { extraArgs: ['--no-such-flag'] });
  assert.equal(unknownArg.status, 2, `未知参数应 exit 2：${unknownArg.log}`);
  assert.match(unknownArg.log, /不认识的参数/);
  const unknownOnly = run({ pluginPath: PLUGIN_DIR }, { onlyId: 'no-such-plugin' });
  assert.equal(unknownOnly.status, 1, `未知 --only 应 exit 1：${unknownOnly.log}`);
  assert.match(unknownOnly.log, /不认识的插件 id/);
});
