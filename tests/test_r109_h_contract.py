# GENERATED-BY: r109 h-contract retry lane (independent author)
# LAST-EDIT: 2026-12-10 23:4x +08:00（首版；改文档前必须红、改后同命令必须绿）
# PURPOSE: 锁 H 组文档契约：H8/H9 是现行要求（不是历史退役）、H10–H19 唯一且按 H1…H20 顺序、
#          H2 的「见 H19」落点存在且 H19 边界在、旧 109 编号仍是有序子序列、正文中性化
#          （无私有路径 / 旧批次测试计数 / 不把未验写成已验）。
# ORIGIN: 源 FRAMEWORK_EXPECTATIONS_2026-10-10.md §10/§10.1/§10.2（L499–L523）与
#          2026-11-30 真人裁定（当前根 AGENTS 代答节：只有平台线上提交永不代答）。
# CUMULATIVE-DELTA: 首版。只读本仓库相对路径的两份文档；⛔ 不读外部源、不跑插件、不连宿主、
#          ⛔ 不把离线夹具或文档契约读成真实飞书送达 / 真实 Host 已实现。
"""H 组（观察者 goal 与自动轮）文档契约回归。

本文件只核**文档契约**：

- H8/H9 是现行要求，不能写成「历史编号保留 / 本条不是当前有效要求」；
- H10–H19 各恰好一条，且按 H1…H20 顺序出现；
- H2 的「见 H19」落点存在，H19 写清不硬发 / 不新建 / 不造假墓碑 / 不维修 / 主 agent 继续；
- 旧 109 编号仍是保留的有序子序列；
- 正文不含私有路径、旧批次测试计数，也不把未验写成已验。

⛔ 不证明插件已加载、真实飞书通道已送达、真实 Host 已实现，也没有任何真人行为测试。
"""
from __future__ import annotations

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRAMEWORK = ROOT / 'kernel' / 'contracts' / 'framework_expectations.md'
ACCEPTANCE = ROOT / 'docs' / 'EXPECTATIONS_ACCEPTANCE.md'

#: 旧 109 个编号与相对顺序（与 tests/test_r91_observer_contract.py 同一份旧索引）。
LEGACY_IDS = (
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

H_ORDER = tuple('H%d' % index for index in range(1, 21))
NEW_IDS = tuple('H%d' % index for index in range(10, 20))

_ROW = re.compile(r'^\|\s*([A-Z]+\d+)\s*\|')
_H_REF = re.compile(r'(?<![A-Za-z0-9])H(\d+)(?!\d)')

#: 把这些编号写成「历史 / 退役」即违规（它们必须是现行要求）。
RETIRED_MARKERS = ('本条不是当前有效要求', '历史编号保留', '历史机制', '已退役')

H8_REQUIRED = (
    '沉默', '只放权推进', '不批',
    'allowed=false', 'continueWork=true', 'selectedOption=null',
    '不选第一项', '不选 hold',
    '只有平台线上提交永不代答', '沉默本身不给任何许可',
)
H8_FORBIDDEN = (
    (r'重启[^\n。；|]{0,12}(?:永不代批|永不代答|代批)', 'H8 复活了旧的重启特例'),
    (r'重启[^\n。；|]{0,16}(?:必须|须)本人确认', 'H8 复活了「重启必须本人确认」的旧说法'),
)

H9_REQUIRED = (
    'askId', '独立', 'timer', '回执', '终态',
    '新 ask 不覆盖旧 ask', '同题不重发', '不重置窗口',
    '跨普通 goal 轮', '回传一次',
)

H_GROUP_REQUIRED = {
    'H10': ('source.kind=user', '既不取消计时', '也不当批准', 'handled'),
    'H11': ('pipe', 'close', 'data.message_id', '不是批准'),
    'H12': ('delivery-unknown', '不批准', '不自动补发', '一次', '完整有序选项', 'payloadTruncated'),
    'H13': ('120', '确认送达', '起算', '重排完整窗口'),
    'H14': ('落盘失败', 'persist-failed', 'allowed=false', '不因此停掉'),
    'H15': ('作废', 'ask-voided', 'goalEpoch'),
    'H16': ('events.jsonl', 'pendingAsks', '原始'),
    'H17': ('M12', '尚未实现', '不放行', '审计', 'owner', '预算',
            'launch_preflight', 'tool_exec', '不新增门槛'),
    'H18': ('stopUnconfirmed', 'confirmed', 'pendingStops', '主 agent 照常继续'),
    'H19': ('parentSession', 'HANDOVER_HOLD', '0 次新 start', '不硬发', '不新建',
            '不造假墓碑', '不循环维修', '主 agent', '预算不重置'),
}

#: 私有历史 / 中性化禁项（文档里出现即违规；⛔ 不复制私有路径、旧批次计数）。
PRIVATE_PATTERNS = (
    (r'[A-Za-z]:\\', '私有绝对路径'),
    (r'\b(?:138/138|119/119)\b', '旧批次测试计数'),
    (r'goal_observer_verification|research-progress-live-deployment', '私有日志 / 部署回执路径'),
    (r'session-[0-9a-f]{8}', '私有会话 id'),
    (r'pid\s*\d{3,}', '私有宿主进程号'),
    (r'(?:^|[^A-Za-z0-9])temp/[A-Za-z0-9_.-]+/', '私有 temp 台账路径'),
)

#: 未验写成已验（只扫 H 行；其它组的既有实测记录不在本 lane 的断言范围）。
FALSE_CLAIM_PATTERNS = (
    (r'真实宿主[^\n。；|]{0,10}(?:已验证|已验|已加载)', '把真实宿主未验写成已验'),
    (r'真实飞书[^\n。；|]{0,10}(?:已验|已验证|已送达|已真发|已发送)',
     '把真实飞书通道未验写成已送达'),
    (r'portable[^\n。；|]{0,10}(?:已真实发送|已真发)', '把 portable 写成已真实发送'),
    (r'本次实测[^\n。；|]{0,10}(?:通过|成功)', '把非本仓库实测写成实测通过'),
)


def rows_by_code(text):
    """返回 (code -> 行文本, 行出现顺序)；同一 code 出现多次时后者覆盖前者的值。"""
    rows = {}
    order = []
    for line in text.splitlines():
        match = _ROW.match(line)
        if match is None:
            continue
        code = match.group(1)
        rows[code] = line
        order.append(code)
    return rows, order


def duplicate_codes(order):
    seen = set()
    dupes = []
    for code in order:
        if code in seen and code not in dupes:
            dupes.append(code)
        seen.add(code)
    return dupes


def legacy_subsequence_missing(order):
    """旧 109 编号的有序子序列是否保留；返回缺失 / 乱序的编号。"""
    position = 0
    missing = []
    for code in LEGACY_IDS:
        try:
            position = order.index(code, position) + 1
        except ValueError:
            missing.append(code)
    return missing


def h_order_problems(order):
    """H1…H20 必须各恰好一次且按序出现。"""
    out = []
    present = [code for code in order if code in H_ORDER]
    if present != list(H_ORDER):
        out.append('H 组顺序 / 集合不对：%r' % (present,))
    return out


def dangling_h_refs(text):
    """正文里引用到的 H 编号必须都有对应行（H2→H19 不许悬空）。"""
    defined = set(rows_by_code(text)[0])
    out = []
    for match in _H_REF.finditer(text):
        code = match.group(0)
        if code not in defined and code not in out:
            out.append(code)
    return out


def h8_problems(row):
    if row is None:
        return ['缺 H8 行']
    out = ['H8 仍被写成历史 / 退役条目：' + marker for marker in RETIRED_MARKERS if marker in row]
    out += ['H8 缺「%s」' % token for token in H8_REQUIRED if token not in row]
    out += [why for pattern, why in H8_FORBIDDEN if re.search(pattern, row)]
    return out


def h9_problems(row):
    if row is None:
        return ['缺 H9 行']
    out = ['H9 仍被写成历史 / 退役条目：' + marker for marker in RETIRED_MARKERS if marker in row]
    out += ['H9 缺「%s」' % token for token in H9_REQUIRED if token not in row]
    return out


def h_group_problems(text):
    rows = rows_by_code(text)[0]
    out = []
    for code, required in H_GROUP_REQUIRED.items():
        row = rows.get(code)
        if row is None:
            out.append('缺 ' + code + ' 行')
            continue
        out += ['%s 缺「%s」' % (code, token) for token in required if token not in row]
        out += ['%s 被写成历史 / 退役条目：%s' % (code, marker)
                for marker in RETIRED_MARKERS if marker in row]
    return out


def private_markers(text):
    return [why for pattern, why in PRIVATE_PATTERNS if re.search(pattern, text)]


def false_claims_in_h_rows(text):
    rows = rows_by_code(text)[0]
    out = []
    for code in H_ORDER:
        row = rows.get(code)
        if row is None:
            continue
        out += ['%s %s' % (code, why) for pattern, why in FALSE_CLAIM_PATTERNS
                if re.search(pattern, row)]
    return out


class FrameworkExpectationsHContractTests(unittest.TestCase):
    """kernel/contracts/framework_expectations.md 的 H 组契约。"""

    @classmethod
    def setUpClass(cls):
        cls.text = FRAMEWORK.read_text(encoding='utf-8')
        cls.rows, cls.order = rows_by_code(cls.text)

    def test_doc_exists_and_is_the_numbered_table(self):
        self.assertIn('## 完整编号表', self.text, '完整编号表不在了')
        self.assertIn('| H1 |', self.text, 'H1 行不在了')

    def test_h8_h9_are_current_requirements(self):
        """H8/H9 必须是现行要求，⛔ 不是「历史编号保留 / 本条不是当前有效要求」。"""
        self.assertEqual([], h8_problems(self.rows.get('H8')), 'H8 不是现行要求')
        self.assertEqual([], h9_problems(self.rows.get('H9')), 'H9 不是现行要求')

    def test_h10_to_h19_exist_once_and_follow_h1_to_h20_order(self):
        """H10–H19 各恰好一条，且 H1…H20 按序出现。"""
        self.assertEqual([], duplicate_codes(self.order), '编号行有重复：%r' % duplicate_codes(self.order))
        for code in NEW_IDS:
            self.assertIn(code, self.rows, '缺 ' + code + ' 行')
        self.assertEqual([], h_order_problems(self.order), 'H 组应恰好是 H1…H20 且按序')
        self.assertEqual([], h_group_problems(self.text), 'H10–H19 内容不完整或仍被写成历史条目')

    def test_h2_h19_reference_resolves_and_h19_boundary_is_present(self):
        """H2 的「见 H19」必须落到真实条目；H19 写清不硬发 / 不新建 / 不造假墓碑 / 主 agent 继续。"""
        h2 = self.rows.get('H2')
        self.assertIsNotNone(h2, '缺 H2 行')
        self.assertIn('见 H19', h2, 'H2 没有把跨主会话边界指向 H19')
        self.assertEqual([], dangling_h_refs(self.text), '正文引用了不存在的 H 编号')
        h19 = self.rows['H19']
        for token in ('parentSession', 'HANDOVER_HOLD', '不硬发', '不新建', '不造假墓碑',
                      '不循环维修', '主 agent', '预算不重置'):
            self.assertIn(token, h19, 'H19 缺边界「' + token + '」')

    def test_old_109_ids_remain_ordered_subsequence(self):
        """旧 109 编号仍是保留的有序子序列（⛔ 不锁「表内恰好 109 行」）。"""
        self.assertEqual([], legacy_subsequence_missing(self.order),
                         '旧 109 编号缺失或相对顺序被改动')
        self.assertGreaterEqual(len(self.order), len(LEGACY_IDS), '编号总数不应少于旧编号数')

    def test_old_restart_special_is_not_revived(self):
        """2026-11-30 真人裁定后，⛔ 不再写「重启永不代批 / 重启必须本人确认」的旧特例。"""
        h8 = self.rows['H8']
        self.assertNotRegex(h8, r'重启[^\n。；|]{0,12}(?:永不代批|永不代答|代批)',
                            'H8 复活了旧的重启特例')
        self.assertNotRegex(h8, r'重启[^\n。；|]{0,16}(?:必须|须)本人确认',
                            'H8 复活了旧的「重启必须本人确认」说法')
        self.assertIn('只有平台线上提交永不代答', h8, 'H8 没写「只有平台线上提交永不代答」')

    def test_top_level_notes_do_not_fix_the_table_at_109_or_retire_h8_h9(self):
        """顶层说明不得再写「全部 109 固定数量」或「H8/H9 保留为历史编号」。"""
        self.assertIn('109 是保留的旧索引数，不是当前完整总数', self.text,
                      '没说明 109 不是当前完整总数')
        self.assertNotIn('全部 109 个编号', self.text, '顶层说明仍把 109 写成固定总数')
        self.assertNotIn('全部109个编号', self.text, '顶层说明仍把 109 写成固定总数')
        self.assertNotIn('保留为历史编号', self.text, '顶层说明仍把 H8/H9 写成历史编号')
        self.assertNotIn('不恢复为观察者的现行义务', self.text,
                         '顶层说明仍写 H8/H9 不是现行义务')

    def test_no_private_history_or_unverified_claims(self):
        """中性化：正文不含私有路径 / 旧批次计数；H 行不把未验写成已验。"""
        self.assertEqual([], private_markers(self.text),
                         '正文复制了私有路径或旧批次测试计数：%r' % private_markers(self.text))
        self.assertEqual([], false_claims_in_h_rows(self.text),
                         'H 行把未验写成已验：%r' % false_claims_in_h_rows(self.text))

    def test_negative_controls(self):
        """反控制：退役 H8 / 重复 H10 / 悬空引用 / 私有路径 / 重启旧说法都必须被同一判定抓住。"""
        self.assertTrue(h8_problems('| H8 | 历史编号保留（旧索引未同步：本条不是当前有效要求）。 |'),
                        '反控制失败：退役的 H8 仍通过')
        self.assertTrue(h9_problems('| H9 | 历史机制 |'), '反控制失败：历史 H9 仍通过')
        self.assertTrue(duplicate_codes(['H1', 'H10', 'H10', 'H9']),
                        '反控制失败：重复编号仍通过')
        self.assertTrue(dangling_h_refs('| H2 | 两者都不成立 ⇒ 见 H99 |'),
                        '反控制失败：悬空的 H 引用仍通过')
        self.assertTrue(private_markers(r'见 C:\Users\someone\run.log'),
                        '反控制失败：私有路径仍通过')
        self.assertTrue(private_markers('旧批次 138/138 pass'),
                        '反控制失败：旧批次测试计数仍通过')
        self.assertTrue(h8_problems('| H8 | 重启授权，永不代批。 |'),
                        '反控制失败：旧的重启特例仍通过')
        self.assertTrue(false_claims_in_h_rows('| H11 | 真实飞书已送达。 |'),
                        '反控制失败：把未验写成已送达仍通过')


class AcceptanceDocHContractTests(unittest.TestCase):
    """docs/EXPECTATIONS_ACCEPTANCE.md 的 H 行契约（状态可写「部分」，但⛔ 不能写「历史机制」）。"""

    @classmethod
    def setUpClass(cls):
        cls.text = ACCEPTANCE.read_text(encoding='utf-8')
        cls.rows, cls.order = rows_by_code(cls.text)

    def test_h8_h9_not_retired(self):
        for code in ('H8', 'H9'):
            row = self.rows.get(code)
            self.assertIsNotNone(row, '验收表缺 ' + code + ' 行')
            for marker in RETIRED_MARKERS:
                self.assertNotIn(marker, row, '%s 仍被写成历史条目：%s' % (code, marker))

    def test_h10_to_h20_present_once_and_ordered(self):
        for code in NEW_IDS + ('H20',):
            self.assertIn(code, self.rows, '验收表缺 ' + code + ' 行')
        self.assertEqual([], duplicate_codes(self.order), '验收表编号行有重复')
        self.assertEqual([], h_order_problems(self.order), '验收表 H 组应恰好是 H1…H20 且按序')

    def test_legacy_ids_and_no_private_claims(self):
        self.assertEqual([], legacy_subsequence_missing(self.order), '验收表旧 109 编号子序列被改动')
        self.assertEqual([], private_markers(self.text), '验收表复制了私有路径或旧批次计数')
        self.assertEqual([], false_claims_in_h_rows(self.text), '验收表 H 行把未验写成已验')

    def test_negative_controls(self):
        self.assertTrue(duplicate_codes(['H8', 'H10', 'H10']), '反控制失败：重复行仍通过')
        self.assertTrue(private_markers('日志在 temp/goal_observer_verification/x.log'),
                        '反控制失败：私有日志路径仍通过')


if __name__ == '__main__':
    unittest.main(verbosity=2)
