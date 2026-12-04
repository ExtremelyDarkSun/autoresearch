// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 17:12 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00（0.2.0：作用域判定不变，仅文件头；绑定判定独立在 topic-binding.mjs）。
// PURPOSE: 沟通插件的主会话与项目作用域判定（纯函数，不查库）。
// ORIGIN: none。
// CUMULATIVE-DELTA: 第二版（0.2.0）。inProject/isRoot/sha 语义与首版一致；「当前有效专题绑定」由 topic-binding.mjs 另行判定，不混进这里。
import path from 'node:path';
import { createHash } from 'node:crypto';
export { COMMUNICATION_PROMPT, POLICY_VERSION } from './prompt.mjs';
export const sha = value => createHash('sha256').update(value).digest('hex');
export function inProject(cwd, root) {
  if (typeof cwd !== 'string' || typeof root !== 'string') return false;
  const rel = path.relative(path.resolve(root), path.resolve(cwd));
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}
export function isRoot(ctx, agent) {
  if (agent?.session?.header?.parentSession != null) return false;
  const roots = ctx.get('agents')?.roots?.();
  return Array.isArray(roots) && roots.some(item => item === agent || item?.id === agent?.id);
}
