# GENERATED-BY: r91 observer contract regression (fifth independent lane)
# LAST-EDIT: 2026-12-10
# PURPOSE: 用真实安装器生成工作区，验证安装后的 reading_required 选中文档携带现行观察者要求
#          （按专题续接独立无工具子会话、同一 observerSession），并确认旧的「直接调用模型 /
#          不创建常驻子会话」不再作为现行命令注入。
# ORIGIN: 源 FRAMEWORK_EXPECTATIONS_2026-10-10 A3/H2（2026-11-22 单一观察者身份、2026-11-23
#         park/identity 冷续接裁定）与本仓库 2026-11-13 中性化文本（直接调用模型、不建常驻子会话）冲突。
# CUMULATIVE-DELTA: 新增回归；只读安装副本与正文，不启动宿主、不调用模型。
"""安装后的观察者契约一致性回归（规则层，不证明宿主加载或真实运行）。"""
import json
import re
import tempfile
import unittest
from pathlib import Path

from kernel.autoresearch.project_layout import initialize_layout

ROOT = Path(__file__).resolve().parents[1]
FRAMEWORK_REL = 'AutoDL实验/框架'
READING_REL = FRAMEWORK_REL + '/contracts/reading_required.json'
EXPECTATIONS_REL = FRAMEWORK_REL + '/contracts/framework_expectations.md'

#: 现行观察者要求的最小可定位标记：续接身份 + 无工具。
REQUIRED_MARKERS = ('observerSession', '无工具', '续接')
#: 旧口径：这些句子只能作为带取代指向的历史，不能是现行命令。
SUPERSEDED_COMMANDS = ('直接调用模型', '不创建常驻子会话', '不建常驻子会话', '无常驻子会话')
#: 同一行出现旧句时必须同时出现取代指向。
SUPERSEDE_HINTS = ('已被', '取代', '不是现行', '历史')

#: 109 个编号及其顺序（改顺序、删号、加号都必须判红）。
EXPECTED_IDS = (
    'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7',
    'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10',
    'C1', 'C2', 'C3', 'C4', 'C5', 'C6',
    'D1', 'D2', 'D3', 'D4', 'D5',
    'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8',
    'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F8', 'F7', 'F9',
    'G1', 'G2', 'G3', 'G4', 'G5', 'G6',
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9',
    'I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8', 'I9', 'I10',
    'J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7', 'J8',
    'K11', 'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9', 'K10', 'K12', 'K13', 'K14',
    'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'L12', 'L13', 'L14',
    'V1', 'V2', 'V3',
)


class InstalledObservanceContractTest(unittest.TestCase):
    """真实安装 → reading_required 选中文档 → 现行观察者要求。"""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(prefix='r91-observer-contract-')
        cls.dest = Path(cls.tmp.name) / 'workspace'
        cls.manifest = initialize_layout(ROOT, cls.dest, ROOT / 'profiles/agent-harness')
        cls.framework = cls.dest / FRAMEWORK_REL
        cls.reading = json.loads((cls.dest / READING_REL).read_text(encoding='utf-8'))
        cls.selected = [entry for entry in cls.reading['entries']
                        if entry.get('role') == 'researcher' and entry.get('phase') == 'open']
        cls.entry = next(entry for entry in cls.selected if entry['id'] == 'R7')
        cls.doc_bytes = (cls.framework / cls.entry['path']).read_bytes()
        cls.doc = cls.doc_bytes.decode('utf-8-sig')

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    # ---- 选择与定位 ------------------------------------------------------

    def test_installed_reading_selects_the_expectations_document(self):
        """安装副本的 reading_required 在 researcher/open 阶段选出 109 预期正文（整份读）。"""
        self.assertTrue((self.dest / READING_REL).is_file(), READING_REL)
        self.assertEqual('framework', self.reading.get('path_base'))
        self.assertEqual(['R1', 'R6', 'R7', 'R9'], [entry['id'] for entry in self.selected])
        self.assertEqual('contracts/framework_expectations.md', self.entry['path'])
        self.assertEqual('full_document', self.entry['scope'])
        self.assertEqual((self.framework / self.entry['path']).resolve(),
                         (self.dest / EXPECTATIONS_REL).resolve())
        self.assertIn('## 完整编号表', self.doc)
        # 安装副本确实是被复制/改写过的安装件，不是仓库模板原文（证明读的是安装件）。
        template = (ROOT / 'kernel/contracts/framework_expectations.md').read_text(encoding='utf-8')
        self.assertNotEqual(template, self.doc)

    def test_numbering_and_order_are_preserved(self):
        """109 编号与顺序原样保留（只纠正 A3/H2 语义）。"""
        ids = re.findall(r'(?m)^\|\s*([A-Z]+\d+)\s*\|', self.doc)
        self.assertEqual(list(EXPECTED_IDS), ids)
        self.assertEqual(109, len(ids))

    # ---- 现行要求 --------------------------------------------------------

    def _row(self, code):
        match = re.search(r'(?m)^\|\s*' + code + r'\s*\|(.*)$', self.doc)
        self.assertIsNotNone(match, '缺少编号行：' + code)
        return match.group(0)

    def test_a3_requires_continuable_no_tool_sub_session(self):
        """A3：观察者是按专题续接的独立无工具子会话，不是每轮无状态直调。"""
        row = self._row('A3')
        for marker in REQUIRED_MARKERS:
            self.assertIn(marker, row, 'A3 缺少现行观察者标记：' + marker)
        self.assertIn('goal', row)
        self.assertIn('额度', row)

    def test_h2_requires_topic_continuation_and_cross_session_boundary(self):
        """H2：同专题跨 goal/revision 续接同一身份；换主会话按宿主归属边界处理。"""
        row = self._row('H2')
        for marker in REQUIRED_MARKERS:
            self.assertIn(marker, row, 'H2 缺少现行观察者标记：' + marker)
        self.assertIn('暂停', row)
        self.assertIn('挂起', row)
        self.assertIn('parentSession', row)

    # ---- 旧命令不得成为现行 ---------------------------------------------

    def test_superseded_commands_only_appear_with_pointer(self):
        """旧「直接调用模型 / 不建常驻子会话」若保留，必须同行带取代指向。"""
        offenders = []
        for number, line in enumerate(self.doc.splitlines(), 1):
            if any(command in line for command in SUPERSEDED_COMMANDS):
                if not any(hint in line for hint in SUPERSEDE_HINTS):
                    offenders.append((number, line[:120]))
        self.assertEqual([], offenders, '旧命令没有取代指向，仍是现行命令')
        # 现行 109 表内不许再出现这些旧句（历史只能写在带指向的说明里）。
        table = self.doc.split('## 完整编号表', 1)[1]
        for row in re.findall(r'(?m)^\|[^\n]*\|$', table):
            if any(command in row for command in SUPERSEDED_COMMANDS):
                self.fail('109 编号表内仍注入旧命令：' + row[:120])

    def test_other_selected_docs_keep_known_gap_visible(self):
        """其余 researcher/open 选中文档：旧命令注入面必须显式登记，不静默扩大或缩小。

        本路只拥有 R7（framework_expectations.md）。R6 选的 context_budget.md 仍写
        「不创建常驻观察者子会话」，属其它迁移路的范围；这里把它锁成已知缺口，
        其它路改掉它会在这里报出来，提醒同步本路范围与验收说明。
        """
        gaps = []
        for entry in self.selected:
            text = (self.framework / entry['path']).read_text(encoding='utf-8-sig')
            for line in text.splitlines():
                if any(command in line for command in SUPERSEDED_COMMANDS):
                    if not any(hint in line for hint in SUPERSEDE_HINTS):
                        gaps.append(entry['path'])
                        break
        self.assertEqual(['contracts/context_budget.md'], gaps,
                         '旧命令注入面变化：先核归属，再同步本路范围与报告')

    def test_current_rule_is_explicitly_sourced(self):
        """现行要求带可定位来源（源 A3/H2 与 2026-11/12 裁定），不靠同名函数或代码倒推。"""
        self.assertIn('2026-11-22', self.doc)
        self.assertIn('observerSession', self.doc)
        self.assertIn('无工具', self.doc)
        self.assertIn('框架行为预期', self.doc)


if __name__ == '__main__':
    unittest.main()
