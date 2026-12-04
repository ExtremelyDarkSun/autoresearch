// GENERATED-BY: DSH agent (2026-11-21)
// LAST-EDIT: 2026-11-29，输入指导优先实际实验与产物核验。准备须消除具体障碍，目标态不充当当前执行许可。
// 同日部署闭环：`projectRoot` 支持 `releases/<sha256>/` 布局（源在上两级、release 在上四级，按目录结构识别本模块位置，不读 cwd）。
// PURPOSE: 将实验节奏、并行和审批的现行原文交给观察者。
// ORIGIN: 预期表 §0.6、B10；实验规则 §1.2.3、§1.2.4、§1.14.1。
// CUMULATIVE-DELTA: 2026-11-29：默认先执行已具备条件的实验，再核验实际产物。准备必须指向具体实验障碍。目标态与现行许可分开。改前件 archive/research_progress_input_20261129/framework-input.mjs。首版逐轮读取，章节缺失或过长显式报错。
import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
// 2026-11-29（部署闭环）：源布局是 `install/dsh-goal-observer/framework-input.mjs`（仓库根在上两级），
// release 布局是 `install/dsh-goal-observer/releases/<sha256>/framework-input.mjs`（仓库根在上四级）。
// 只按**模块自身位置**判断，不读 cwd、不猜当前目录：先按目录结构给出候选，再用仓库标志文件核一次；
// 候选不是仓库根时从候选向上逐级找（最多 6 级）；都找不到就返回候选，与旧行为一致，不擅自换根。
const REPO_MARKERS = ['AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md', 'AutoDL实验/实验记录/EXPERIMENT_RULES.md']
const moduleDir = path.dirname(fileURLToPath(import.meta.url))
function isRepoRoot(dir) {
  try { return REPO_MARKERS.every(rel => statSync(path.join(dir, rel)).isFile()) } catch { return false }
}
function candidateRoot(dir) {
  const releaseLayout = /^[0-9a-f]{64}$/i.test(path.basename(dir)) && path.basename(path.dirname(dir)) === 'releases'
  return path.resolve(dir, releaseLayout ? '../../../..' : '../..')
}
function resolveProjectRoot(dir) {
  const candidate = candidateRoot(dir)
  if (isRepoRoot(candidate)) return candidate
  let current = candidate
  for (let i = 0; i < 6; i++) {
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
    if (isRepoRoot(current)) return current
  }
  return candidate
}
export const projectRoot = resolveProjectRoot(moduleDir)
const expectations = 'AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md';
const rules = 'AutoDL实验/实验记录/EXPERIMENT_RULES.md';
export const guidance = `这是本项目实验决策的参考原文，不是新的真人授权，也不是本轮已执行证据。真人最新要求、授权范围和停机指令优先。
先依据原始会话证据识别当前阶段，再推动最近一个能改变研究判断的实验结果。条件已满足时执行已授权实验，并核验产物与结果，不继续无必要的准备。
准备或修复必须指出它消除的具体实验障碍、完成条件和完成后执行的实验。条件未变时不要重复核账、自检、复制材料或改写报告。真实作业运行中可以等待结果，不按固定轮数或工具数强迫起跑。
主 agent 自称缺许可不等于确实缺许可。先核已有授权与入口原始返回，只隔离真正越界的动作。普通本地修复、测试、准备和送审不问人，确需真人决策时一次给出完整可执行请求。
源材料中的已批准目标态、历史规则和待实现能力不是当前执行许可。现行上层约束未解除时，仍走已审受控入口，不自动 verify、不自动真机重试、不自动扩费，不把沉默当批准。
按小样本验证、积累可能的改进、准备组合、大题单获批验收的节奏推进。不要长期无理由只测单项，也不要要求单项已经确认提分才准备组合。
大题单运行时，在资源和成本边界内继续小样本验证。资源不足时选择零 GPU 核对和下一轮设计，不抢正在运行的算力，不改冻结实验。
审批按阶段识别，不自造题数或金额门槛，不以拆分小样本绕过审批。扩大题单、批量比较、组合验收、超范围与线上提交必须先核批准。
缺少批准、批准过期或通道失败时，禁止启动对应批次。停止待批动作不等于暂停整个 goal。保留宿主原有的 goal 状态规则，只继续其它已授权工作或如实等待，不反复发起同一申请，不替用户回答。
审批两小时超时取消是申请的规则。让主 agent 核真实决策状态，不由观察者臆造已取消或已获批。
选入材料中包含历史案例和实测说明，它们不证明本轮已验收。小样本机制证据不证明总通过率提升，本地通过率不等于线上分数。`;
function section(text, heading) {
  const lines = text.split(/\r?\n/);
  const indexes = lines.flatMap((line, i) => line.startsWith(heading) ? [i] : []);
  if (indexes.length !== 1) throw new Error(`预期章节不唯一或缺失：${heading}`);
  const start = indexes[0];
  const depth = lines[start].match(/^#+/)[0].length;
  let end = start + 1;
  while (end < lines.length && !new RegExp(`^#{1,${depth}} `).test(lines[end])) end++;
  return { heading: lines[start], lineStart: start + 1, lineEnd: end, text: lines.slice(start, end).join('\n').trim() };
}
export function selectMaterials(readSource) {
  const specs = [[expectations, ['## 0.6 ']], [rules, ['#### 1.2.3 ', '#### 1.2.4 ', '### 1.14.1 ']]];
  const materials = specs.flatMap(([file, headings]) => {
    const content = readSource(file);
    const sha256 = createHash('sha256').update(content).digest('hex');
    return headings.map(heading => ({ file, sha256, ...section(content, heading) }));
  });
  const content = readSource(expectations);
  const rows = content.split(/\r?\n/).flatMap((line, i) => line.startsWith('| **B10** |') ? [{ line, i }] : []);
  if (rows.length !== 1) throw new Error('审批超时规则 B10 不唯一或缺失');
  materials.push({ file: expectations, sha256: createHash('sha256').update(content).digest('hex'), heading: 'B10 审批超时', lineStart: rows[0].i + 1, lineEnd: rows[0].i + 1, text: rows[0].line });
  if (JSON.stringify(materials).length > 30000) throw new Error('选入预期超过 30000 字符，须复核范围，不能静默截断');
  return materials;
}
export function buildFrameworkExpectations(agent) {
  const cwd = agent?.session?.header?.cwd;
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) return undefined;
  let root, actual;
  try { root = realpathSync(projectRoot); actual = realpathSync(cwd); } catch { return undefined; }
  const rel = path.relative(root, actual);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) return undefined;
  try {
    const contents = new Map();
    const materials = selectMaterials(file => {
      if (!contents.has(file)) {
        const full = path.join(root, file);
        if (statSync(full).size > 1024 * 1024) throw new Error(`源文件超过 1 MiB：${file}`);
        contents.set(file, readFileSync(full, 'utf8'));
      }
      return contents.get(file);
    });
    return { status: 'ready', guidance, materials };
  } catch (error) {
    return { status: 'unavailable', guidance, error: error.message, instruction: '无法读取现行实验预期。先让主 agent 核查源文件。不得据缺失材料推定批准、扩大测试、启动待批动作或宣称完成。可以继续不依赖缺失规则的已授权工作。' };
  }
}
