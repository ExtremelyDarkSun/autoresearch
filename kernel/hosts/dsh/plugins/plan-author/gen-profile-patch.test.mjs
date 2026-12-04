// PORTING: plan-author 迁移时新增的**生成器契约测试**（独立文件，只调用真实 CLI，不改生成器源码）。
// PURPOSE: 覆盖 kernel/hosts/dsh/tools/gen-profile-patch.mjs 对 plan-author 的参数化契约：
//   pluginPath 必填且必须是本机绝对路径、出厂 enabled:false、目录自动补 index.mjs、enabled 必须是布尔、
//   agentOptions 必须 provider+model 成对、数值参数必须是正整数、三个目录参数必须是绝对路径。
//   ⛔ 不测「生成成功 = 已加载」：生成器只产出给人复核的片段（见 README「未验证」一节）。
// ORIGIN: gen-profile-patch.mjs 的 buildPlanAuthor / pluginName / 退出码约定（0 生成 · 1 输入不合法 · 2 未执行）。
// 说明：断言只看退出码与关键子串，不锁死 YAML 排版 —— 生成器由主会话维护，排版调整不该打穿本测试。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const generator = path.resolve(here, '../../tools/gen-profile-patch.mjs');
const present = fs.existsSync(generator);
// 本仓库里没有生成器（例如本插件被单独拷走）时整组跳过，并说明跳过原因。
const skip = present ? false : `找不到 ${path.relative(here, generator)}：本插件被单独拷贝时生成器不在。`;

const testRoot = process.env.PLAN_AUTHOR_TEST_ROOT ?? path.join(os.tmpdir(), 'dsh-plan-author-generator-tests');
const WORKSPACE = 'C:/work/ws';
const PLUGIN_DIR = 'C:/work/plugins/plan-author';

/**
 * 跑一次真实 CLI（不捕获管道：stdout/stderr 直接重定向到文件，避免受限环境里管道不可用）。
 * @param {object} pluginConfig - deployment.plugins['plan-author'] 的内容。
 * @param {object} [options] - 覆盖项。
 * @returns {{status: number, log: string, out: string, dir: string}} 退出码、控制台输出、生成的片段。
 */
function run(pluginConfig, options = {}) {
  fs.mkdirSync(testRoot, { recursive: true });
  const dir = fs.mkdtempSync(path.join(testRoot, 'gen-'));
  const deployment = { workspace: options.workspace ?? WORKSPACE, plugins: { 'plan-author': pluginConfig } };
  const jsonPath = path.join(dir, 'deployment.json');
  fs.writeFileSync(jsonPath, JSON.stringify(deployment, null, 2), 'utf8');
  const outPath = path.join(dir, 'patch.generated.yml');
  const logPath = path.join(dir, 'cli.log');
  const fd = fs.openSync(logPath, 'w');
  const result = spawnSync(
    process.execPath,
    [generator, '--deployment', jsonPath, '--only', 'plan-author', '--out', outPath],
    { cwd: dir, stdio: ['ignore', fd, fd], timeout: 120000 },
  );
  fs.closeSync(fd);
  return {
    status: result.status,
    log: fs.readFileSync(logPath, 'utf8'),
    out: fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '',
    dir,
  };
}

test('缺 pluginPath 直接拒绝：本插件没有 npm 发布物，必须给本地源码路径', { skip }, () => {
  const r = run({ enabled: false });
  assert.equal(r.status, 1, `应输入不合法退出 1（实际 ${r.status}）：${r.log}`);
  assert.match(r.log, /plan-author\.pluginPath/, '要点名 pluginPath');
  assert.equal(r.out, '', '不合法时不得生成片段');
});

test('pluginPath 不是绝对路径也拒绝', { skip }, () => {
  const r = run({ pluginPath: 'plugins/plan-author' });
  assert.equal(r.status, 1);
  assert.match(r.log, /pluginPath/);
});

test('出厂默认 enabled:false，name 指向 pluginPath 下的 index.mjs，projectRoot 取 workspace', { skip }, () => {
  const r = run({ pluginPath: PLUGIN_DIR });
  assert.equal(r.status, 0, `应生成成功（实际 ${r.status}）：${r.log}`);
  assert.match(r.out, /- id: plan-author/);
  assert.match(r.out, /enabled: false/, '没写 enabled 时必须出厂关闭');
  assert.ok(r.out.includes(`${PLUGIN_DIR}/index.mjs`), `name 应指向 ${PLUGIN_DIR}/index.mjs：\n${r.out}`);
  assert.ok(r.out.includes(`'${WORKSPACE}'`), 'projectRoot 必须取 workspace');
});

test('pluginPath 已经指到 index.mjs 时不再重复拼接', { skip }, () => {
  const r = run({ pluginPath: `${PLUGIN_DIR}/index.mjs` });
  assert.equal(r.status, 0, r.log);
  assert.ok(r.out.includes(`${PLUGIN_DIR}/index.mjs'`));
  assert.equal(r.out.includes('index.mjs/index.mjs'), false, '不得拼成 index.mjs/index.mjs');
});

test('enabled 必须是布尔值：字符串/数字都拒', { skip }, () => {
  for (const bad of ['yes', 1, 'true']) {
    const r = run({ pluginPath: PLUGIN_DIR, enabled: bad });
    assert.equal(r.status, 1, `enabled=${JSON.stringify(bad)} 应被拒：${r.log}`);
    assert.match(r.log, /plan-author\.enabled/);
  }
  const ok = run({ pluginPath: PLUGIN_DIR, enabled: true });
  assert.equal(ok.status, 0, ok.log);
  assert.match(ok.out, /enabled: true/, '显式 true 时必须原样写进配置（出厂默认不由这里改）');
});

test('agentOptions 必须 provider + model 成对：缺一个、多一个键、空串都拒', { skip }, () => {
  const both = run({ pluginPath: PLUGIN_DIR, agentOptions: { provider: 'p1', model: 'm1' } });
  assert.equal(both.status, 0, both.log);
  assert.ok(both.out.includes(`provider: 'p1'`), `缺 provider：\n${both.out}`);
  assert.ok(both.out.includes(`model: 'm1'`), `缺 model：\n${both.out}`);
  for (const agentOptions of [{ provider: 'p1' }, { model: 'm1' }, {}, { provider: 'p1', model: 'm1', extra: 'x' }, { provider: '', model: 'm1' }]) {
    const r = run({ pluginPath: PLUGIN_DIR, agentOptions });
    assert.equal(r.status, 1, `agentOptions=${JSON.stringify(agentOptions)} 应被拒：${r.log}`);
    assert.match(r.log, /agentOptions/);
  }
});

test('数值参数必须是正整数：0、负数、小数都拒', { skip }, () => {
  for (const key of ['timeoutMs', 'maxTurnsPerWorkflow', 'maxWorkflowsPerSession', 'minPlanChars', 'maxPromptChars']) {
    for (const bad of [0, -1, 1.5]) {
      const r = run({ pluginPath: PLUGIN_DIR, [key]: bad });
      assert.equal(r.status, 1, `${key}=${bad} 应被拒：${r.log}`);
      assert.match(r.log, new RegExp(`plan-author\\.${key}`));
    }
    const ok = run({ pluginPath: PLUGIN_DIR, [key]: 1 });
    assert.equal(ok.status, 0, `${key}=1 应通过：${ok.log}`);
    assert.ok(ok.out.includes(`${key}: 1`), `${key}=1 应写进配置：\n${ok.out}`);
  }
});

test('profileDir / stateDir / diagnosticsDir 必须是绝对路径', { skip }, () => {
  for (const key of ['profileDir', 'stateDir', 'diagnosticsDir']) {
    const bad = run({ pluginPath: PLUGIN_DIR, [key]: 'relative/dir' });
    assert.equal(bad.status, 1, `${key} 相对路径应被拒：${bad.log}`);
    assert.match(bad.log, new RegExp(`plan-author\\.${key}`));
    const ok = run({ pluginPath: PLUGIN_DIR, [key]: `C:/work/${key}` });
    assert.equal(ok.status, 0, ok.log);
    assert.ok(ok.out.includes(`C:/work/${key}`), `${key} 绝对路径应原样写进配置：\n${ok.out}`);
  }
});
