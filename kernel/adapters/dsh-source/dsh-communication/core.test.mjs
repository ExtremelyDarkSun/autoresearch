// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 17:12 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00（0.2.0：作用域函数语义不变；当前专题绑定由 topic-binding.mjs 判定）。
// PURPOSE: 检查沟通插件只作用于目标项目 root，提示词稳定且不改路由。
// ORIGIN: none。
// CUMULATIVE-DELTA: 第二版（0.2.0）。inProject/isRoot 回归不变；提示词正文仍 v1.0.0（作用域变更不改指令）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inProject, isRoot, COMMUNICATION_PROMPT } from './core.mjs';
test('只匹配目标项目及其子目录，不匹配相同前缀目录', () => {
  assert.equal(inProject(process.cwd(), process.cwd()), true);
  assert.equal(inProject(`${process.cwd()}/install`, process.cwd()), true);
  assert.equal(inProject(`${process.cwd()}-other`, process.cwd()), false);
  assert.equal(inProject(undefined, process.cwd()), false);
});
test('有父会话或无法确认root均不注入', () => {
  const agent = { id: 'a', session: { header: {} } };
  const ctx = { get: () => ({ roots: () => [agent] }) };
  assert.equal(isRoot(ctx, agent), true);
  assert.equal(isRoot(ctx, { id: 'b', session: { header: { parentSession: 'a' } } }), false);
  assert.equal(isRoot({ get: () => undefined }, agent), false);
});
test('提示词区分提问和目标委托，要求证据边界与真实计量', () => {
  assert.match(COMMUNICATION_PROMPT, /先直接回应本次关心的事/);
  assert.match(COMMUNICATION_PROMPT, /持续做已授权的工作/);
  assert.match(COMMUNICATION_PROMPT, /不另调用模型或子会话润色/);
  assert.match(COMMUNICATION_PROMPT, /不补事实，不加强结论/);
  assert.match(COMMUNICATION_PROMPT, /宿主要求本轮最终答复时/);
});
