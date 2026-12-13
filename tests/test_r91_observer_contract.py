# GENERATED-BY: r91 observer contract regression (fifth independent lane)
# LAST-EDIT: 2026-12-10 22:5x +08:00（r95 reading-consistency：由「记录已知缺口」提升为
#            「所有安装选中文档都不得再命令相反口径」；旧编号按子序列判保留与顺序，不再锁死 109）
# PURPOSE: 用真实安装器生成工作区，验证安装后的 reading_required 选中文档携带现行观察者要求
#          （按专题续接独立无工具子会话、同一 observerSession），并确认旧的「直接调用模型 /
#          不创建常驻子会话」在整个选中集合里都不再作为现行命令注入。
# ORIGIN: 源 FRAMEWORK_EXPECTATIONS_2026-10-10 A3/H2（2026-11-22 单一观察者身份、2026-11-23
#         park/identity 冷续接裁定）与本仓库 2026-11-13 中性化文本（直接调用模型、不建常驻子会话）冲突。
# CUMULATIVE-DELTA: 2026-12-10 删除已知缺口锁（原 assertEqual(['contracts/context_budget.md'], gaps)），
#         改为全选中集合零相反命令；编号断言改为旧编号子序列 + 顺序；补 R6 现行载体与边界保留断言。
#         只读安装副本与正文，不启动宿主、不调用模型。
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

#: 109 个旧编号及其相对顺序。它只保证「这些编号还在、相对次序不变」，
#: ⛔ 不再表示「必须恰好 109 个、不许新增」：后续现行要求可按完整原文新增编号。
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
        # 专题占位条目（R10/R11）指向具体专题实例，安装时**还没有**实例：本路只读不依赖实例的
        # 选中文档；占位条目按「声明了 {topic}」单独断言（⛔ 不伪装成已读）。
        cls.readable = [entry for entry in cls.selected if '{topic}' not in entry['path']]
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
        self.assertEqual(['R1', 'R2', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12'],
                         [entry['id'] for entry in self.selected])
        # 专题占位条目（R10/R11）声明 `{topic}`；没有专题实例时本路不读它们（⛔ 不伪装成已读）。
        by_id = {entry['id']: entry for entry in self.selected}
        self.assertIn('{topic}', by_id['R10']['path'])
        self.assertIn('{topic}', by_id['R11']['path'])
        self.assertEqual('tail_lines', by_id['R11']['scope'])
        self.assertEqual(200, by_id['R11']['tail_lines'])
        self.assertEqual('contracts/framework_expectations.md', self.entry['path'])
        self.assertEqual('full_document', self.entry['scope'])
        self.assertEqual((self.framework / self.entry['path']).resolve(),
                         (self.dest / EXPECTATIONS_REL).resolve())
        self.assertIn('## 完整编号表', self.doc)
        # 安装副本确实是被复制/改写过的安装件，不是仓库模板原文（证明读的是安装件）。
        template = (ROOT / 'kernel/contracts/framework_expectations.md').read_text(encoding='utf-8')
        self.assertNotEqual(template, self.doc)

    def test_numbering_and_order_are_preserved(self):
        """109 个旧编号全部保留且相对顺序不变。

        ⛔ 不把「恰好 109 且不准新增」当权威：本路不新增预期条目，也不阻止以后按完整原文
        新增编号；只保证旧编号还在、次序没被改动。
        """
        ids = re.findall(r'(?m)^\|\s*([A-Z]+\d+)\s*\|', self.doc)
        legacy = list(EXPECTED_IDS)
        missing = []
        position = 0
        for code in legacy:
            try:
                position = ids.index(code, position) + 1
            except ValueError:
                missing.append(code)
        self.assertEqual([], missing, '旧编号缺失或相对顺序被改动')
        self.assertGreaterEqual(len(ids), len(legacy), '编号总数不应少于旧编号数')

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

    def _current_opposite_lines(self, text):
        """找出没有取代指向的旧口径行（行号, 片段）。"""
        offenders = []
        for number, line in enumerate(text.splitlines(), 1):
            if any(command in line for command in SUPERSEDED_COMMANDS):
                if not any(hint in line for hint in SUPERSEDE_HINTS):
                    offenders.append((number, line.strip()[:140]))
        return offenders

    def test_all_selected_docs_have_no_current_opposite_observer_command(self):
        """researcher/open 全部选中文档：不得再有「每轮直调、不用常驻子会话」这类现行命令。

        R7 已命令按专题续接同一无工具 `observerSession`；只要另一份选中文档仍命令每轮
        无状态直调、不建常驻子会话，安装后的必读集合就自相矛盾。旧句若要留作历史，
        必须与取代指向写在同一行。
        """
        offenders = []
        for entry in self.readable:
            text = (self.framework / entry['path']).read_text(encoding='utf-8-sig')
            for number, line in self._current_opposite_lines(text):
                offenders.append('%s:%d %s' % (entry['path'], number, line))
        self.assertEqual([], offenders, '安装后的必读集合里仍有现行相反命令')

    def test_observer_bearing_selected_docs_state_the_current_carrier(self):
        """谈观察者载体的选中文档必须写现行要求，不能删掉旧命令后留下空白或旧口径。"""
        for entry_id in ('R6', 'R7'):
            entry = next(item for item in self.selected if item['id'] == entry_id)
            text = (self.framework / entry['path']).read_text(encoding='utf-8-sig')
            for marker in REQUIRED_MARKERS:
                self.assertIn(marker, text, entry['path'] + ' 缺少现行观察者标记：' + marker)
            self.assertIn('观察者', text, entry['path'] + ' 不再说明观察者载体')

    def test_r6_keeps_stop_authorization_and_evidence_boundaries(self):
        """纠正载体不得削弱：用户停止优先、授权边界、阶段证据与未部署边界都要留住。

        2026-12-11：代答边界按现行裁定收窄为只剩平台线上提交；这里把该口径钉在安装件上，
        防止有人再把「付款 / 注册 / 支付 / 验证码 / 重启一律真人确认」写回成额外门槛。
        """
        text = (self.framework / 'contracts/context_budget.md').read_text(encoding='utf-8-sig')
        for marker in ('用户停止', '授权边界', '部署验收', '不能证明'):
            self.assertIn(marker, text, 'context_budget.md 丢失既有边界：' + marker)
        # 现行：代答不作数的只剩平台线上提交；重启 2026-11-30 移出、四类 2026-11-28 移出。
        for marker in ('只剩平台线上提交', '2026-11-30', '2026-11-28', '超时不等于【代答】'):
            self.assertIn(marker, text, 'context_budget.md 缺少现行代答边界：' + marker)
        # 旧全称门槛不得回潮（它会把已获明确委托的重启/付款类又收回去）。
        for forbidden in ('始终由真人确认', '手机验证码和重启授权'):
            self.assertNotIn(forbidden, text, 'context_budget.md 又写回旧额外门槛：' + forbidden)
        # 条件式授权与默认边界必须同时在场。
        for marker in ('当前用户明确的委托', '未明确委托时', '公开模板不继承'):
            self.assertIn(marker, text, 'context_budget.md 缺少条件式授权边界：' + marker)

    def test_public_sync_doc_has_no_current_opposite_observer_command(self):
        """公开同步说明里的「当前公开行为」不得仍命令每轮直调、不建常驻子会话。

        它不是 `reading_required` 选中文档，故按仓库公开文档读；本路只覆盖自己拥有的
        这一份，⛔ 不把断言扩到其它 lane 的文档。
        """
        text = (ROOT / 'docs/FRAMEWORK_SYNC.md').read_text(encoding='utf-8')
        offenders = ['docs/FRAMEWORK_SYNC.md:%d %s' % item
                     for item in self._current_opposite_lines(text)]
        self.assertEqual([], offenders, '公开同步说明仍有现行相反命令')

    def test_current_rule_is_explicitly_sourced(self):
        """现行要求带可定位来源（源 A3/H2 与 2026-11/12 裁定），不靠同名函数或代码倒推。"""
        self.assertIn('2026-11-22', self.doc)
        self.assertIn('observerSession', self.doc)
        self.assertIn('无工具', self.doc)
        self.assertIn('框架行为预期', self.doc)


if __name__ == '__main__':
    unittest.main()
