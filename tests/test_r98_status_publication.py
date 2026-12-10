# GENERATED-BY: DSH agent（r98-status-publication，2026-12-10 +08:00）
# LAST-EDIT: DSH agent（r105-status-write-fix，2026-12-11 +08:00）。scribe 写面从「事后目录比对」改成
#   「子会话 scope 上的执行前路径约束」。⇒ continuable.mjs 不再是与 framework-repair 副本「逐字节相同」，
#   而是**有界 delta**：只允许两个函数签名各加一个参数 + 插入写面约束那几行（逐行白名单），
#   并用「公开副本里所有含身份/停止/权限语义标记的行必须逐字仍在」来保证这些语义没被动过。
#   ⛔ 没有删测试：原来那条断言被更严的两条取代（有界 delta + 语义行保留），新增的写面套件也进本文件。
# PREVIOUS-LAST-EDIT: 首版。
# PURPOSE: 把「实际事件 → 提交增量 → 独立 scribe 写页/审阅 → 发布已审快照」这条链纳入仓库测试面：
#   ① 迁移树里**真的有了** status-review 插件（此前只有 kernel/adapters/dsh-source 源快照，宿主目录没有）；
#   ② 复用的模块必须与来源逐字节相同，唯一端口化的 continuable.mjs 只允许有界 delta（不是另造一份）；
#   ③ 端口改动只限声明的那几处（没有把只读 provider 复活、没有魔改发布判据）；
#   ④ 真的跑一遍隔离假宿主 + 合成 SQLite + 临时专题的 Node 端到端套件，读回真实 pass/fail；
#   ⑤ 写面限制必须**执行前**成立（写面套件里假宿主真的在改文件之前调用 guard）；
#   ⑥ 明确边界：源码已加 ≠ 已注册进 profile ≠ 真实 Host 已加载（本文件不声称后者）。
# ORIGIN: kernel/hosts/dsh/plugins/status-review/{index.mjs,plugin.test.mjs,write-guard.test.mjs}；
#   来源快照 kernel/adapters/dsh-source/dsh-status-review/；公开宿主版池
#   kernel/hosts/dsh/plugins/framework-repair/continuable.mjs；
#   AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md §11 I11/I12/I13/I14/I17（提交时机五类事件、
#   scribe 写面只有本专题 STATUS.md、通过且版本未变才发布、同内容回原快照、未审链接只拦受控出口）。
# CUMULATIVE-DELTA: 首版。⛔ 不联网、⛔ 不连远端、⛔ 不读真实 session/专题库、⛔ 不改 profile；
#   只在临时目录里建合成专题与合成 topics.sqlite。
import difflib
import hashlib
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLUGIN = ROOT / 'kernel' / 'hosts' / 'dsh' / 'plugins' / 'status-review'
SOURCE = ROOT / 'kernel' / 'adapters' / 'dsh-source' / 'dsh-status-review'
PUBLIC_POOL = ROOT / 'kernel' / 'hosts' / 'dsh' / 'plugins' / 'framework-repair' / 'continuable.mjs'

# 与来源快照逐字节相同的复用模块（改名/改动都算漂移，本测试直接判红）。
REUSED_FROM_SOURCE = (
    'core.mjs', 'binding.mjs', 'stream.mjs', 'operation-guard.mjs',
    'focus-hook.mjs', 'focus-events.mjs', 'focus.mjs', 'host.mjs',
)

# continuable.mjs 是唯一端口化的复用件（要给子会话挂执行前写面约束）。允许的 delta 是**有界**的：
# 只许动这两个函数签名，只许插入含下列标记的注释/代码行。其余任何一行变动都判红。
POOL_DELTA_SIGNATURES = ('export async function createContinuationPool(', 'async function run({')
POOL_DELTA_MARKERS = ('guardExec', 'writeScope', 'tools?.guard')
POOL_DELTA_MAX_ADDED = 26

# 这些行在公开宿主版池里出现，就**必须逐字仍在**插件副本里：身份/停止/权限语义不是「大概还在」。
POOL_PRESERVED_SEMANTICS = (
    "agent.ctx.tools.restrict({allow:entryAllow});",
    "'本子会话禁止该工具。'",
    "sdk.sandboxPolicy.setSandboxMode(agent.session,sandboxMode);",
    "if(requireReadOnly&&mode!=='read-only')throw new Error('续接子会话未保持只读模式。');",
    "if(entry.busy)throw new Error('同一子会话已有任务运行。');",
    "assertOpen(controller.signal,signal);",
    "assertChildUnused(key,childId)",
    "UNCONFIRMED_STOP",
    "pendingStops",
    "resolvePendingStop",
    "NO_REPLACEMENT",
    "allowReplacement===false",
    "carriedBudget",
    "settled=await Promise.allSettled",
    "if(entry.parkRequested&&!entry.retired)",
)


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def node_binary():
    """本机 Node（>=22 才有 node:sqlite；套件里会再核一次）。"""
    for candidate in (shutil.which('node'), r'C:\Program Files\nodejs\node.exe'):
        if candidate and Path(candidate).is_file():
            return candidate
    return None


class StatusPublicationSourceTest(unittest.TestCase):
    """源码面：插件真的在宿主目录里，且是「复用 + 有界端口」而不是另造实现。"""

    def test_plugin_exists_in_host_plugins_dir(self):
        self.assertTrue(PLUGIN.is_dir(), 'kernel/hosts/dsh/plugins/status-review 必须存在（审计 F4 的缺口面）')
        for name in ('index.mjs', 'pool-adapter.mjs', 'plugin.test.mjs', 'write-guard.test.mjs', *REUSED_FROM_SOURCE, 'continuable.mjs'):
            self.assertTrue((PLUGIN / name).is_file(), f'缺文件：{name}')
        # 审计 F4 的口径是「submit_topic_report 只在源快照里」；现在宿主插件目录里也有了。
        self.assertIn('submit_topic_report', (PLUGIN / 'index.mjs').read_text(encoding='utf-8'))

    def test_reused_modules_are_byte_identical(self):
        for name in REUSED_FROM_SOURCE:
            self.assertEqual(
                sha256(PLUGIN / name), sha256(SOURCE / name),
                f'{name} 与来源快照不一致：复用模块必须逐字节相同（判据漂移会直接改发布语义）',
            )

    def test_pool_copy_delta_is_bounded(self):
        """池副本相对公开宿主版只允许「写面约束」这一处 delta —— 逐行白名单，不靠印象。"""
        removed, added = pool_delta()
        self.assertEqual(len(removed), 2, f'只能改动两个函数签名，实际删/改了 {len(removed)} 行：{removed}')
        for line in removed:
            self.assertTrue(
                any(marker in line for marker in POOL_DELTA_SIGNATURES),
                f'被改动的行不是那两个函数签名：{line!r}',
            )
        self.assertLessEqual(len(added), POOL_DELTA_MAX_ADDED, f'delta 过大：新增 {len(added)} 行')
        signature_lines = 0
        in_declared_block = False
        for line in added:
            if any(marker in line for marker in POOL_DELTA_SIGNATURES):
                signature_lines += 1
                in_declared_block = False
                continue
            stripped = line.strip()
            if stripped.startswith('// PORT-DELTA'):
                in_declared_block = True
                continue
            if in_declared_block and stripped.startswith('//'):
                continue
            in_declared_block = False
            self.assertTrue(
                any(marker in line for marker in POOL_DELTA_MARKERS),
                f'新增行超出「写面约束」的声明范围：{line!r}',
            )
        self.assertEqual(signature_lines, 2, '两个函数签名都要真的加上新参数')
        added_text = ''.join(added)
        self.assertIn('guardExec', added_text, '池必须真的多出 guardExec 入口')
        self.assertIn('writeScope', added_text, '池必须真的多出 writeScope（每次 run 的写目标）')
        # 装不上约束就不启动：这条必须写在 agent/created 里（不是跑完再补）。
        self.assertIn("if(typeof agent.ctx.tools?.guard!=='function')throw", added_text,
                      '缺 tools.guard 时必须抛错拒绝启动该子会话')

    def test_pool_port_preserves_identity_stop_permission_semantics(self):
        """公开副本里所有含身份/停止/权限语义标记的行，必须逐字仍在插件副本里。"""
        public = PUBLIC_POOL.read_text(encoding='utf-8').splitlines()
        plugin = (PLUGIN / 'continuable.mjs').read_text(encoding='utf-8').splitlines()
        checked = 0
        for marker in POOL_PRESERVED_SEMANTICS:
            hits = [line for line in public if marker in line]
            self.assertTrue(hits, f'公开副本里找不到语义标记（测试前提坏了）：{marker}')
            for line in hits:
                checked += 1
                self.assertIn(line, plugin, f'身份/停止/权限语义行被改了：{marker} ⇒ {line!r}')
        self.assertGreaterEqual(checked, 20, f'核到的语义行太少（{checked}），说明标记选得不对')

    def test_port_changes_are_bounded(self):
        text = (PLUGIN / 'index.mjs').read_text(encoding='utf-8')
        # ① 已改用公开宿主版池 + 适配层。
        self.assertIn("import { createContinuationPool } from './continuable.mjs';", text)
        self.assertIn("import { adaptPool } from './pool-adapter.mjs';", text)
        self.assertIn('adaptPool(', text)
        # ② 不再注册旧的「只读 scribe provider」（新口径 scribe 可写、只写 STATUS.md）。
        #    只判代码行：头部注释里会提到这个名字（说明删了什么），不能当实现。
        self.assertIsNone(re.search(r'^\s*registerReadonlyScribeProvider\(', text, re.MULTILINE),
                          '旧的只读 scribe provider 不得再被真正调用')
        self.assertIn('collectReadObservations', text)
        # ③ 证据读取核验与越界兜底没有被删。
        for marker in ('requireEvidenceReads(', 'changedFiles(', 'edits 里没有留下改动痕迹'):
            self.assertIn(marker, text, f'发布判据被改动了：缺 {marker}')
        # ④ scribe 写面必须仍是这 5 个工具、且池按可写沙箱跑。
        self.assertIn("const SCRIBE_TOOLS = Object.freeze(['read', 'glob', 'grep', 'write', 'edit']);", text)
        self.assertIn("sandboxMode:'workspace-write',requireReadOnly:false", text)
        # ⑤ 写面限制必须真的挂进池（执行前 guard）＋派之前钉死唯一写目标＋事后写调用审计。
        #    只出现文案不算：这里核的是接线上真有这些入口。
        for marker in ('guardExec:scribeWriteGuard', 'await resolveWriteScope(root, args.topic)',
                       'auditWriteCalls(reviewer.events, writeScope', 'scribe-write-escaped',
                       'scribeWriteGuard:\'pre-exec-path-exact-bound-status-v1\''):
            self.assertIn(marker, text, f'写面限制的接线缺失：{marker}')
        # 页面不变也要审计：审计调用不能塞进 pageChanged 分支里。
        audit_at = text.index('auditWriteCalls(reviewer.events, writeScope')
        changed_at = text.index('if (pageChanged) {')
        self.assertLess(audit_at, changed_at, '写调用审计必须在「页面是否变化」判断之前无条件执行')

    def test_not_claimed_as_deployed(self):
        """源码已加 ≠ 已注册 ≠ 已加载：这里只核「没有把已加载标记写进源码树」。"""
        self.assertFalse((PLUGIN / 'cordis.patch.yml').exists(), '本 lane 不发 profile 补丁；登记/部署另验')
        self.assertFalse((PLUGIN / 'loaded.json').exists(), '不得在源码树里放已加载标记冒充已部署')
        example = ROOT / 'kernel' / 'hosts' / 'dsh' / 'config' / 'deployment.example.json'
        if example.is_file():
            self.assertNotIn('status-review', example.read_text(encoding='utf-8'),
                             '示例部署配置里不该已经登记本插件（真实 profile 改动不在本 lane）')


class StatusPublicationEndToEndTest(unittest.TestCase):
    """行为面：真跑隔离假宿主 + 合成 SQLite + 临时专题的端到端套件，读回真实计数。"""

    @classmethod
    def setUpClass(cls):
        cls.node = node_binary()
        cls.result = None
        cls.guard_result = None
        if cls.node is None:
            return
        # 真跑一遍：临时目录做 cwd，避免把测试产物落进仓库。
        with tempfile.TemporaryDirectory(prefix='r98_status_publication_') as tmp:
            cls.result = subprocess.run(
                [cls.node, '--test', str(PLUGIN / 'plugin.test.mjs')],
                cwd=tmp, capture_output=True, text=True, encoding='utf-8', errors='replace',
                timeout=600,
            )
            # 写面套件单独跑：它的假宿主会在**真的改文件之前**调用 guard。
            cls.guard_result = subprocess.run(
                [cls.node, '--test', str(PLUGIN / 'write-guard.test.mjs')],
                cwd=tmp, capture_output=True, text=True, encoding='utf-8', errors='replace',
                timeout=600,
            )

    def setUp(self):
        if self.node is None:
            self.skipTest('本机没有 node；端到端套件未运行（不当作通过）')

    def test_suite_runs_green(self):
        result = self.result
        self.assertIsNotNone(result, 'Node 套件没有产出结果')
        output = f'{result.stdout}\n{result.stderr}'
        self.assertEqual(result.returncode, 0, f'Node 端到端套件失败：\n{output[-4000:]}')
        tests = int(search(output, r'#?\s*tests (\d+)'))
        passed = int(search(output, r'#?\s*pass (\d+)'))
        failed = int(search(output, r'#?\s*fail (\d+)'))
        self.assertEqual(failed, 0, f'不得有失败用例：\n{output[-4000:]}')
        self.assertEqual(tests, passed, f'tests={tests} pass={passed}：有用例没通过')
        # 套件规模是最低证据：正例 + 5 类负例/去重/取消，不允许被削到 1–2 条还叫通过。
        self.assertGreaterEqual(tests, 11, f'端到端用例被削到只剩 {tests} 条')

    def test_write_guard_suite_runs_green(self):
        """写面限制套件：池的安装时机/目标切换 + 插件级越界写在执行前被拒。"""
        result = self.guard_result
        self.assertIsNotNone(result, '写面套件没有产出结果')
        output = f'{result.stdout}\n{result.stderr}'
        self.assertEqual(result.returncode, 0, f'写面套件失败：\n{output[-4000:]}')
        tests = int(search(output, r'#?\s*tests (\d+)'))
        passed = int(search(output, r'#?\s*pass (\d+)'))
        failed = int(search(output, r'#?\s*fail (\d+)'))
        self.assertEqual(failed, 0, f'不得有失败用例：\n{output[-4000:]}')
        self.assertEqual(tests, passed, f'tests={tests} pass={passed}：有用例没通过')
        self.assertGreaterEqual(tests, 10, f'写面用例被削到只剩 {tests} 条')

    def test_required_scenarios_present_in_suite(self):
        """真实生产链的关键环节必须在套件里有名字可查（防止删用例换绿）。"""
        source = (PLUGIN / 'plugin.test.mjs').read_text(encoding='utf-8')
        for scenario in (
            '没有显式 enabled:true',        # 装插件 ≠ 启用
            '真派独立 scribe 改页',          # 实际事件 → 提交增量 → 独立 scribe
            '发布已审快照',                  # 通过才发布
            '页面没变不催提交',              # 非事件负例
            '未绑定专题、别的项目根、子会话调用都拒绝',  # 错误 owner / 错 root / 身份伪装
            '以外的文件',                    # 目录比对兜底（绕过工具层的直接落盘）
            'scribe 越界写',                 # 写面限制：越界写被执行前拒 + 不发布
            '相同已通过请求回同回执同快照',  # 重复成功
            '相同失败输入返回原失败',        # 重复失败
            'scribe未完整读到当前证据',      # 只认实际读取
            '读数/解释边界/用户原话/归因链一条不少',  # 不丢研究条件
            '未审链接',                      # 出口只发已审快照
            '审阅中途取消',                  # 安全停机不等审阅
        ):
            self.assertRegex(source, scenario, f'端到端套件缺场景：{scenario}')

    def test_write_guard_scenarios_present_in_suite(self):
        """写面套件必须覆盖：安装时机、装不上不启动、换 topic 不串、越界相对/链接、write/edit、直接副作用边界。"""
        source = (PLUGIN / 'write-guard.test.mjs').read_text(encoding='utf-8')
        for scenario in (
            '首队列释放之前',                    # 安装时机
            '装不上 guard ⇒ 本轮不启动',         # fail closed：guard 装不上就不启动
            '换 writeScope 不残留前次授权',      # 同 child 换 topic 不串
            '跨专题 STATUS、研究代码、同 topic 的 TOPIC/EVIDENCE、嵌套子目录',
            '相对路径越界、上跳路径、项目外绝对路径、指向别处的符号链接',
            'edit 走同一条路径核验',             # write/edit 都验
            '绕过工具层直接落盘是检测层边界',     # 不假称隔离了所有 Node
            '是符号链接 ⇒ 派 scribe 之前就拒',   # 写目标必须可钉死
        ):
            self.assertRegex(source, scenario, f'写面套件缺场景：{scenario}')


def pool_delta():
    """continuable.mjs 相对公开宿主版池的全部差异：返回 (被删/改的行, 新增的行)。"""
    public = PUBLIC_POOL.read_text(encoding='utf-8').splitlines(keepends=True)
    plugin = (PLUGIN / 'continuable.mjs').read_text(encoding='utf-8').splitlines(keepends=True)
    removed, added = [], []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, public, plugin).get_opcodes():
        if tag == 'equal':
            continue
        removed.extend(public[i1:i2])
        added.extend(plugin[j1:j2])
    return removed, added


def search(text: str, pattern: str) -> str:
    match = re.search(pattern, text)
    if match is None:
        raise AssertionError(f'从 Node 输出里读不到 {pattern!r}：\n{text[-2000:]}')
    return match.group(1)


if __name__ == '__main__':
    unittest.main()
