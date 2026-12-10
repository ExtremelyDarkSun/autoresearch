# GENERATED-BY: DSH agent（r98-status-publication，2026-12-10 +08:00）
# LAST-EDIT: 首版。
# PURPOSE: 把「实际事件 → 提交增量 → 独立 scribe 写页/审阅 → 发布已审快照」这条链纳入仓库测试面：
#   ① 迁移树里**真的有了** status-review 插件（此前只有 kernel/adapters/dsh-source 源快照，宿主目录没有）；
#   ② 复用的模块必须与来源逐字节相同（不是另造一份、没有悄悄改判据）；
#   ③ 端口改动只限 index.mjs 声明的那几处（没有把只读 provider 复活、没有魔改发布判据）；
#   ④ 真的跑一遍隔离假宿主 + 合成 SQLite + 临时专题的 Node 端到端套件，读回真实 pass/fail；
#   ⑤ 明确边界：源码已加 ≠ 已注册进 profile ≠ 真实 Host 已加载（本文件不声称后者）。
# ORIGIN: kernel/hosts/dsh/plugins/status-review/{index.mjs,plugin.test.mjs}；
#   来源快照 kernel/adapters/dsh-source/dsh-status-review/；公开宿主版池
#   kernel/hosts/dsh/plugins/framework-repair/continuable.mjs；
#   AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md §11 I11/I13/I14/I17（提交时机五类事件、
#   通过且版本未变才发布、同内容回原快照、未审链接只拦受控出口）。
# CUMULATIVE-DELTA: 首版。⛔ 不联网、⛔ 不连远端、⛔ 不读真实 session/专题库、⛔ 不改 profile；
#   只在临时目录里建合成专题与合成 topics.sqlite。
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
        for name in ('index.mjs', 'pool-adapter.mjs', 'plugin.test.mjs', *REUSED_FROM_SOURCE, 'continuable.mjs'):
            self.assertTrue((PLUGIN / name).is_file(), f'缺文件：{name}')
        # 审计 F4 的口径是「submit_topic_report 只在源快照里」；现在宿主插件目录里也有了。
        self.assertIn('submit_topic_report', (PLUGIN / 'index.mjs').read_text(encoding='utf-8'))

    def test_reused_modules_are_byte_identical(self):
        for name in REUSED_FROM_SOURCE:
            self.assertEqual(
                sha256(PLUGIN / name), sha256(SOURCE / name),
                f'{name} 与来源快照不一致：复用模块必须逐字节相同（判据漂移会直接改发布语义）',
            )
        self.assertEqual(
            sha256(PLUGIN / 'continuable.mjs'), sha256(PUBLIC_POOL),
            'continuable.mjs 必须与公开宿主版池逐字节相同（不是把旧读只读版搬回来）',
        )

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
        if cls.node is None:
            return
        # 真跑一遍：临时目录做 cwd，避免把测试产物落进仓库。
        with tempfile.TemporaryDirectory(prefix='r98_status_publication_') as tmp:
            cls.result = subprocess.run(
                [cls.node, '--test', str(PLUGIN / 'plugin.test.mjs')],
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

    def test_required_scenarios_present_in_suite(self):
        """真实生产链的关键环节必须在套件里有名字可查（防止删用例换绿）。"""
        source = (PLUGIN / 'plugin.test.mjs').read_text(encoding='utf-8')
        for scenario in (
            '没有显式 enabled:true',        # 装插件 ≠ 启用
            '真派独立 scribe 改页',          # 实际事件 → 提交增量 → 独立 scribe
            '发布已审快照',                  # 通过才发布
            '页面没变不催提交',              # 非事件负例
            '未绑定专题、别的项目根、子会话调用都拒绝',  # 错误 owner / 错 root / 身份伪装
            'STATUS\\.md 以外的文件',        # 越界写
            '相同已通过请求回同回执同快照',  # 重复成功
            '相同失败输入返回原失败',        # 重复失败
            'scribe未完整读到当前证据',      # 只认实际读取
            '读数/解释边界/用户原话/归因链一条不少',  # 不丢研究条件
            '未审链接',                      # 出口只发已审快照
            '审阅中途取消',                  # 安全停机不等审阅
        ):
            self.assertRegex(source, scenario, f'端到端套件缺场景：{scenario}')


def search(text: str, pattern: str) -> str:
    match = re.search(pattern, text)
    if match is None:
        raise AssertionError(f'从 Node 输出里读不到 {pattern!r}：\n{text[-2000:]}')
    return match.group(1)


if __name__ == '__main__':
    unittest.main()
