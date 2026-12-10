// GENERATED-BY: DSH agent (2026-11-21)
// LAST-EDIT: 2026-12-10，按仓库布局分开「原项目五章节」与「公共仓库契约材料」，缺件不再跨根补齐。
// PURPOSE: 将实验节奏、并行和审批的现行原文交给观察者。
// ORIGIN: 预期表 §0.6、B10；实验规则 §1.2.3、§1.2.4、§1.14.1；公共仓库 kernel/contracts（framework_expectations/research_core/context_budget）。
// CUMULATIVE-DELTA: 2026-12-10：同一份输出形状（5 份、带来源文件/哈希/行号）支持两种**互不冒充**的材料布局 ——
//   upstream = 原项目 `AutoDL实验/` 逐字五章节（选择器与旧版逐字一致）；portable = 公共仓库 `kernel/contracts/`
//   中性化契约五处（§0.6 表行、B10 表行、research_core §2、research_core §4、context_budget §4）。
//   仓库根只按**模块自身位置**的结构解析（install=上两级；kernel/adapters/dsh-source/<插件>=上四级；releases/<sha256>=上四级），
//   **不再向上逐级找根**：夹具/发行副本根缺必需材料时如实 unavailable，绝不改用祖先或其它根的材料。
//   输出新增 layout/sourceKind/materialOrigin，调用方可以区分中性化契约与逐字原文。外部项目仍返回 undefined（不自动纳入范围）。
//   2026-11-29：默认先执行已具备条件的实验，再核验实际产物。准备必须指向具体实验障碍。目标态与现行许可分开。
//   首版逐轮读取，章节缺失或过长显式报错。
import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

// ── 材料布局 ───────────────────────────────────────────────────────────────
// 两种布局的 selects 都是 5 项、都带真实来源 file/sha256/lineStart/lineEnd；但来源文件不同：
// upstream 只读原项目 `AutoDL实验/` 两份原文，portable 只读公共仓库 `kernel/contracts/` 三份契约。
// 不要互相替代：公共材料是中性化改写，不是原项目五章节原文。
const EXPECTATIONS = 'AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md';
const RULES = 'AutoDL实验/实验记录/EXPERIMENT_RULES.md';
const PORTABLE_EXPECTATIONS = 'kernel/contracts/framework_expectations.md';
const PORTABLE_CORE = 'kernel/contracts/research_core.md';
const PORTABLE_BUDGET = 'kernel/contracts/context_budget.md';

const UPSTREAM = {
  layout: 'upstream',
  sourceKind: 'verbatim-upstream',
  materialOrigin: '原项目 AutoDL实验 逐字原文（预期表 §0.6/B10、实验规则 §1.2.3/§1.2.4/§1.14.1）',
  anchors: [EXPECTATIONS, RULES],
  selects: [
    { file: EXPECTATIONS, heading: '## 0.6 ' },
    { file: RULES, heading: '#### 1.2.3 ' },
    { file: RULES, heading: '#### 1.2.4 ' },
    { file: RULES, heading: '### 1.14.1 ' },
    { file: EXPECTATIONS, row: '| **B10** |', label: 'B10 审批超时' },
  ],
};

const PORTABLE = {
  layout: 'portable',
  sourceKind: 'neutralized-portable',
  materialOrigin: '公共仓库 kernel/contracts 中性化契约（无编号表 §0.6 表行与 B10 表行、research_core §2/§4、context_budget §4），不是原项目逐字原文',
  anchors: [PORTABLE_EXPECTATIONS, PORTABLE_CORE],
  selects: [
    { file: PORTABLE_EXPECTATIONS, row: '| §0.6 ', label: '§0.6 迭代节奏（表行）' },
    { file: PORTABLE_EXPECTATIONS, row: '| B10 |', label: 'B10 审批超时（表行）' },
    { file: PORTABLE_CORE, heading: '## 2 六类工作共用一套生命周期' },
    { file: PORTABLE_CORE, heading: '## 4 审查与版本' },
    { file: PORTABLE_BUDGET, heading: '## 4 观察者 goal 主推，推进器补足' },
  ],
};

const LAYOUTS = { upstream: UPSTREAM, portable: PORTABLE };

function isFileAt(root, rel) {
  try { return statSync(path.join(root, rel)).isFile() } catch { return false }
}
// 仓库根只按当前根自身的锚点判定；两个锚点都在才算该布局。判定为 null 时**不上溯**去别处找材料。
export function detectLayout(root) {
  for (const spec of [UPSTREAM, PORTABLE]) if (spec.anchors.every(rel => isFileAt(root, rel))) return spec;
  return null;
}

// ── 仓库根：按模块自身位置的三种已知布局，读结构不读 cwd ──────────────────────
// 源布局   `<root>/kernel/adapters/dsh-source/<插件>/framework-input.mjs`      → 上四级
// install  `<root>/install/dsh-goal-observer/framework-input.mjs`             → 上两级
// release  `<root>/install/dsh-goal-observer/releases/<sha256>/framework-input.mjs` → 上四级
const moduleDir = path.dirname(fileURLToPath(import.meta.url));
function structuralRoot(dir) {
  const parent = path.basename(path.dirname(dir));
  const release = /^[0-9a-f]{64}$/i.test(path.basename(dir)) && parent === 'releases';
  return path.resolve(dir, release || parent === 'dsh-source' ? '../../../../' : '../../');
}
export const projectRoot = structuralRoot(moduleDir);
export const projectLayout = detectLayout(projectRoot)?.layout ?? null;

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

function row(text, prefix) {
  const lines = text.split(/\r?\n/);
  const rows = lines.flatMap((line, i) => line.startsWith(prefix) ? [{ line, i }] : []);
  if (rows.length !== 1) throw new Error(`预期行不唯一或缺失：${prefix}（命中 ${rows.length} 处）`);
  return { lineStart: rows[0].i + 1, lineEnd: rows[0].i + 1, text: rows[0].line };
}

// 逐轮重读：readSource 只按本次调用读取，不保留跨轮摘要缓存。
// 第二个参数默认 'upstream'（旧调用点与旧选择器语义），生产路径由 buildFrameworkExpectations 传检测出的布局。
export function selectMaterials(readSource, layout = 'upstream') {
  const spec = LAYOUTS[layout];
  if (!spec) throw new Error(`未知的材料布局：${layout}`);
  const contents = new Map();
  const read = file => { if (!contents.has(file)) contents.set(file, readSource(file)); return contents.get(file) };
  const materials = spec.selects.map(sel => {
    const content = read(sel.file);
    const sha256 = createHash('sha256').update(content).digest('hex');
    if (sel.row) return { file: sel.file, sha256, heading: sel.label ?? sel.row, ...row(content, sel.row) };
    return { file: sel.file, sha256, ...section(content, sel.heading) };
  });
  if (JSON.stringify(materials).length > 30000) throw new Error('选入预期超过 30000 字符，须复核范围，不能静默截断');
  return materials;
}

const UNAVAILABLE_INSTRUCTION = '无法读取现行实验预期。先让主 agent 核查源文件。不得据缺失材料推定批准、扩大测试、启动待批动作或宣称完成。可以继续不依赖缺失规则的已授权工作。';

function unavailable(spec, message) {
  return {
    status: 'unavailable',
    ...(spec ? { layout: spec.layout, sourceKind: spec.sourceKind, materialOrigin: spec.materialOrigin } : {}),
    guidance,
    error: message,
    instruction: UNAVAILABLE_INSTRUCTION,
  };
}

export function buildFrameworkExpectations(agent) {
  const cwd = agent?.session?.header?.cwd;
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) return undefined;
  let root, actual;
  try { root = realpathSync(projectRoot); actual = realpathSync(cwd); } catch { return undefined; }
  const rel = path.relative(root, actual);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) return undefined;
  // 只在**本仓库根自己的锚点**里判布局：缺件时如实 unavailable，不换根、不继承祖先仓库的材料。
  const spec = detectLayout(root);
  if (!spec) {
    return unavailable(null, `未识别到现行材料布局：${projectRoot} 既没有原项目 AutoDL实验 两份锚点，也没有公共仓库 kernel/contracts/framework_expectations.md + research_core.md。不会向上或向其它仓库根改用别的材料。`);
  }
  try {
    const materials = selectMaterials(file => {
      const full = path.join(root, file);
      let info;
      try { info = statSync(full); } catch { throw new Error(`材料文件缺失或不可读：${file}`); }
      if (!info.isFile()) throw new Error(`材料不是普通文件：${file}`);
      if (info.size > 1024 * 1024) throw new Error(`源文件超过 1 MiB：${file}`);
      return readFileSync(full, 'utf8');
    }, spec.layout);
    return { status: 'ready', layout: spec.layout, sourceKind: spec.sourceKind, materialOrigin: spec.materialOrigin, guidance, materials };
  } catch (error) {
    return unavailable(spec, error.message);
  }
}
