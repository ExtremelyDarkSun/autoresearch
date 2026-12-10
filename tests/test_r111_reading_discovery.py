# GENERATED-BY: DSH subagent（r111 reading-discovery lane，2026-12-12 +08:00）
# LAST-EDIT: 2026-12-12 +08:00（首版：r107 预存歧义的精确反例 + 清单发现收窄的守卫集）
# PURPOSE: 固定「schema 1 必读清单只在**当前文档面**唯一发现」这条修复：
#          temp / archive / 历史 里的同名副本按项目现行规则**不是现行契约**，
#          既不删也不改名；不按 mtime 挑、不按目录优先猜、不放宽外部/symlink 约束。
# ORIGIN: 真实 ws 只读复现 —— `ws/temp/behavior_acceptance/post-entry-20261206-round2/`
#         预存同名旧清单（fd629ff7…），使真实 `inspect_required_reading` 被
#         `reading-contract-ambiguous` 拦住（证据见 r107 lane 的 real_ws_check.json）。
# 边界：只用临时目录 + 合成清单；⛔ 不读真实 ws / DB / profile / 日志；⛔ 不联网；⛔ 不部署；
#          ⛔ 不断言与源 schema 2 的 8 条义务等价。
"""清单发现「当前文档面」收窄的离线测试（r111）。

红（改前）：本文件第一条用例在同一命令下得到
  AdmissionDenied: reading-contract-ambiguous（2 份必读清单：现行 + temp 历史副本）。
绿（改后）：同一命令得到 manifest=AutoDL实验/框架/contracts/reading_required.json、
  required=R1,R6,R7,R9。

规则依据（为什么 temp/archive/历史 不算现行文档面，⛔ 不是本轮发明）：
1. `project/temp/README.md` §1–2：`temp/` 只放「只用一次 / 随时可以删」的临时件，
   ⛔ 不放要长期保留的东西，并明写「本目录内容随时可能被清空」⇒ 其中的副本不可能是现行契约。
2. `project/DOC_DESIGN.md` §6：`archive/` 是「被谁替代就放在谁旁边」的**历史归档**；
   同文件 §4 的判红也只判专题直接层、`archive/` 历史件不追溯。
3. `project/AutoDL实验/实验记录/README.md` §2：`历史/` 是「写完不再改」的历史层，
   仍在维护的规则/台账留本层。
4. 根 `AGENTS.md`：不把历史归档当现行规则；`kernel/contracts/reading_policy.md`：
   归档 / 冷件 / 历史快照只在追溯时按编号查证 ⇒ 不在「现行必读」面。
⚠️ 因此排除的是**目录名**（相对显式 root 的路径段），⛔ 不按 root 自身或祖先目录名判断
（root 本来就可能位于系统 `Temp` 下）；⛔ 不忽略规则未点名的其它目录（未知目录里的
第二份活跃清单仍然 fail-closed）。
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import kernel.autoresearch.topic_admission as topic_admission  # noqa: E402
from kernel.autoresearch import project_layout  # noqa: E402

TOPIC = 'finetune'
ACTIVE_REL = 'AutoDL实验/框架/contracts/reading_required.json'
HISTORY_REL = 'temp/behavior_acceptance/post-entry-20261206-round2/' + ACTIVE_REL
ACTIVE_IDS = ['R1', 'R6', 'R7', 'R9']


def doc(path: Path, text='正文\n'):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8', newline='\n')
    return path


def write_manifest(path: Path, body):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(body, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return path


def schema1_entry(entry_id, path, *, role='researcher', phase='open', scope='full_document',
                  anchor=None, why='合成义务'):
    entry = {'id': entry_id, 'role': role, 'phase': phase, 'path': path,
             'scope': scope, 'why': why}
    if anchor is not None:
        entry['anchor'] = anchor
    return entry


def active_body():
    """真实 ws 现行清单的形状：schema 1 + 显式 path_base=framework，4 条 open 义务。"""
    return {
        'schema': 1,
        'path_base': 'framework',
        '_note': '合成现行清单（形状取自真实 ws 已修好的清单）',
        'entries': [
            schema1_entry('R1', 'contracts/CONTRACT.md'),
            schema1_entry('R6', 'contracts/context_budget.md'),
            schema1_entry('R7', 'contracts/framework_expectations.md'),
            schema1_entry('R9', '../实验分析/WAITING.md'),
            # 非现行义务：⛔ 不应被当成必读
            schema1_entry('R2', 'contracts/plan.md', phase='plan'),
        ],
    }


def history_body():
    """历史副本的真实形状：旧 schema 1、**缺 path_base**（fd629ff7… 那版没写基准）。

    它只用来证明「历史副本不会成为现行契约」：若被误当成唯一候选，会以
    `reading-contract-path-base-missing` 停下，而不是被静默采用。
    """
    return {'schema': 1, 'entries': [schema1_entry('R1', 'contracts/CONTRACT.md',
                                                   why='历史副本')]}


class DiscoveryCase(unittest.TestCase):
    """每个用例一份临时 workspace_root；清单自己写，⛔ 不读真实仓库与真实 ws。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='r111_reading_discovery_')
        self.addCleanup(self.tmp.cleanup)
        self.ws = Path(self.tmp.name).resolve()

    # -- 夹具 ------------------------------------------------------------
    def write_active(self, root=None, body=None):
        root = Path(root or self.ws)
        path = write_manifest(root / ACTIVE_REL, body or active_body())
        framework = root / 'AutoDL实验' / '框架'
        doc(framework / 'contracts' / 'CONTRACT.md')
        doc(framework / 'contracts' / 'context_budget.md')
        doc(framework / 'contracts' / 'framework_expectations.md')
        doc(framework / 'contracts' / 'plan.md')
        doc(root / 'AutoDL实验' / '实验分析' / 'WAITING.md')
        return path

    def write_history(self, rel=HISTORY_REL, body=None, root=None):
        return write_manifest(Path(root or self.ws) / rel, body or history_body())

    def inspect(self, root=None):
        return topic_admission.inspect_required_reading(str(root or self.ws), TOPIC)

    def assert_code(self, code, *, root=None):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.inspect(root)
        self.assertEqual(code, caught.exception.code, caught.exception.reason)
        return caught.exception


class ActivePlusHistoryTests(DiscoveryCase):
    """r107 真实 ws 的精确反例：现行清单 + temp 下预存同名旧清单。"""

    def test_real_shape_active_plus_temp_history_copy_is_green(self):
        """红（改前）= reading-contract-ambiguous；绿（改后）= 只认现行那份。"""
        self.write_active()
        self.write_history()
        out = self.inspect()
        self.assertEqual(1, out['schema'])
        self.assertEqual('framework', out['path_base'])
        # 现行清单的本体（⛔ 不是 temp 里那份历史副本）
        self.assertEqual(ACTIVE_REL, out['manifest'])
        self.assertEqual(ACTIVE_IDS, [item['id'] for item in out['required']])
        self.assertEqual(['AutoDL实验/框架/contracts/CONTRACT.md',
                          'AutoDL实验/框架/contracts/context_budget.md',
                          'AutoDL实验/框架/contracts/framework_expectations.md',
                          'AutoDL实验/实验分析/WAITING.md'],
                         [item['path'] for item in out['required']])
        # 历史副本本体一字未动（⛔ 不靠删除/改名来凑唯一）
        self.assertTrue((self.ws / HISTORY_REL).is_file())

    def test_multilayer_temp_and_nested_archive_copies_are_not_current(self):
        """temp 多层、各处 archive（含框架同级 archive）、大小写 Temp 都不算现行文档面。"""
        self.write_active()
        self.write_history('temp/a/b/c/d/e/reading_required.json', {
            'schema': 1, 'path_base': 'workspace',
            'entries': [schema1_entry('R1', 'docs/tmp.md')]})
        # 多层 temp 里再套一份同名的「安装后」副本
        self.write_history('temp/behavior_acceptance/round1/nested/deeper/'
                           'AutoDL实验/框架/contracts/reading_required.json')
        # 同级 archive（DOC_DESIGN §6：被谁替代就放在谁旁边）
        self.write_history('AutoDL实验/框架/archive/2026-12-06/contracts/reading_required.json')
        self.write_history('AutoDL实验/框架/contracts/archive/reading_required.json')
        self.write_history('archive/2026-11-30/AutoDL实验/框架/contracts/reading_required.json')
        # Windows 大小写不敏感：TEMP 与 temp 是同一个临时目录名
        self.write_history('TEMP/case/POST/reading_required.json')
        out = self.inspect()
        self.assertEqual(ACTIVE_REL, out['manifest'])
        self.assertEqual(ACTIVE_IDS, [item['id'] for item in out['required']])

    def test_history_layer_directory_is_not_current(self):
        """`历史/` 是「写完不再改」的历史层（实验记录 README §2）：不参与现行发现。"""
        self.write_active()
        self.write_history('AutoDL实验/实验记录/历史/旧登记/reading_required.json')
        out = self.inspect()
        self.assertEqual(ACTIVE_REL, out['manifest'])

    def test_newer_history_copy_does_not_win_by_mtime(self):
        """⛔ 不按 mtime 挑最新：把历史副本的 mtime 改到未来，现行那份仍被选中。"""
        self.write_active()
        history = self.write_history()
        future = 4102444800  # 2100-01-01
        os.utime(history, (future, future))
        out = self.inspect()
        self.assertEqual(ACTIVE_REL, out['manifest'])
        self.assertEqual(ACTIVE_IDS, [item['id'] for item in out['required']])


class RootAncestorTests(DiscoveryCase):
    """排除只看**相对 root** 的路径段：root 自身/祖先叫 Temp 不影响判决。"""

    def test_root_named_temp_with_history_copy_is_green(self):
        root = Path(self.tmp.name).resolve() / 'Temp' / 'ws'
        self.write_active(root)
        self.write_history(HISTORY_REL, root=root)
        out = self.inspect(root)
        self.assertEqual(ACTIVE_REL, out['manifest'])

    def test_root_under_system_temp_ancestor_is_green(self):
        # self.ws 本身就在系统 Temp 下（tempfile）——root 不是被排除的对象
        self.assertTrue(any(part.casefold() == 'temp' for part in self.ws.parts),
                        f'夹具前提：root 位于 Temp 下：{self.ws}')
        self.write_active()
        out = self.inspect()
        self.assertEqual(ACTIVE_REL, out['manifest'])


class FailClosedTests(DiscoveryCase):
    """收窄后仍必须拒的形态：两份活跃、未知目录、只剩历史副本。"""

    def test_two_active_manifests_are_ambiguous(self):
        """默认位置 + 自定义**活跃**位置的 schema 1 两份 ⇒ 仍 ambiguous（不挑一份）。"""
        self.write_active()
        write_manifest(self.ws / 'other' / 'contracts' / 'reading_required.json', {
            'schema': 1, 'path_base': 'workspace',
            'entries': [schema1_entry('R1', 'docs/A.md')]})
        doc(self.ws / 'docs' / 'A.md')
        error = self.assert_code('reading-contract-ambiguous')
        self.assertIn('2 份', error.reason)

    def test_unknown_active_directory_still_counts(self):
        """⛔ 不一刀忽略所有用户未知目录：`custom/` 里的第二份活跃清单照样算歧义。"""
        self.write_active()
        write_manifest(self.ws / 'custom' / 'reading_required.json', {
            'schema': 1, 'path_base': 'workspace',
            'entries': [schema1_entry('R1', 'docs/A.md')]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code('reading-contract-ambiguous')

    def test_only_history_copy_is_unavailable_not_fallback(self):
        """active 缺失、只剩历史副本 ⇒ unavailable；⛔ 不拿历史清单顶上。"""
        self.write_history()
        error = self.assert_code('reading-contract-unavailable')
        self.assertNotIn('ambiguous', error.code)
        # 报错不把历史副本当「已找到的契约」
        self.assertNotIn(HISTORY_REL, error.reason)

    def test_missing_active_manifest_with_archived_copy_is_unavailable(self):
        self.write_history('AutoDL实验/框架/archive/2026-12-06/contracts/reading_required.json')
        self.assert_code('reading-contract-unavailable')


class UnchangedGuardTests(DiscoveryCase):
    """收窄只是「不该发现历史副本」，⛔ 不放宽任何一条既有约束。"""

    def test_bad_json_active_manifest_is_not_replaced_by_history_copy(self):
        active = self.ws / ACTIVE_REL
        active.parent.mkdir(parents=True, exist_ok=True)
        active.write_text('{ 坏 JSON', encoding='utf-8')
        self.write_history()
        self.assert_code('reading-contract-unavailable')

    def test_missing_path_base_active_manifest_is_not_replaced_by_history_copy(self):
        self.write_active(body={'schema': 1, 'entries': [schema1_entry('R1', 'contracts/CONTRACT.md')]})
        self.write_history()
        self.assert_code(topic_admission.READING_CONTRACT_PATH_BASE_MISSING)

    def test_external_manifest_outside_root_is_never_discovered(self):
        outside = Path(self.tmp.name).resolve().parent / 'r111-outside-reading_required.json'
        outside.write_text(json.dumps({'schema': 1, 'path_base': 'workspace',
                                       'entries': [schema1_entry('R1', 'x.md')]}),
                           encoding='utf-8')
        self.addCleanup(lambda: outside.unlink(missing_ok=True))
        # 只有外部那份 ⇒ 仍 unavailable（⛔ 不引入 caller path override / 外部 manifest）
        self.assert_code('reading-contract-unavailable')
        # 有现行那份 + 外部那份 ⇒ 绿，外部不参与候选
        self.write_active()
        out = self.inspect()
        self.assertEqual(ACTIVE_REL, out['manifest'])

    def test_symlink_manifest_is_not_followed(self):
        self.write_active()
        link = self.ws / 'link' / 'reading_required.json'
        link.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.symlink(self.ws / ACTIVE_REL, link)
        except (OSError, NotImplementedError) as exc:  # 无符号链接权限
            self.skipTest(f'本机不能建符号链接：{type(exc).__name__}')
        # 符号链接不参与发现（既有 `_documents` 约束）；若被跟随就会出现 2 份 ⇒ ambiguous
        out = self.inspect()
        self.assertEqual(ACTIVE_REL, out['manifest'])

    def test_schema2_legacy_fixed_position_is_preserved(self):
        """schema 2 旧固定位置优先的行为不变（即使 temp 里有同名副本）。"""
        write_manifest(self.ws / ACTIVE_REL, {'schema': 2, 'entries': [
            {'id': 'L1', 'role': 'main', 'phase': 'open', 'path': 'docs/L.md',
             'full': True, 'why': '夹具'}]})
        doc(self.ws / 'docs' / 'L.md')
        self.write_history()
        out = self.inspect()
        self.assertEqual(2, out['schema'])
        self.assertEqual(['L1'], [item['id'] for item in out['required']])
        self.assertEqual(ACTIVE_REL, out['manifest'])


class DiscoveryScopeTests(DiscoveryCase):
    """收窄只发生在**清单发现**；通用文档枚举/链接校验口径不变。"""

    def test_generic_documents_still_see_history_copies(self):
        self.write_active()
        self.write_history()
        all_named = project_layout._named_documents(self.ws, project_layout.READING_PLAN_NAME)
        self.assertEqual(2, len(all_named), '通用枚举（安装/链接校验口径）不应被收窄')
        current = project_layout.discover_named_documents(self.ws,
                                                          project_layout.READING_PLAN_NAME)
        self.assertEqual([self.ws / ACTIVE_REL], current)

    def test_locate_contract_uses_discovery_helper(self):
        self.write_active()
        self.write_history()
        original = project_layout.discover_named_documents
        calls = []

        def spy(root, name):
            found = original(root, name)
            calls.append((str(root), name, len(found)))
            return found

        with mock.patch.object(project_layout, 'discover_named_documents', side_effect=spy):
            located = topic_admission._locate_contract(str(self.ws))
        self.assertEqual(ACTIVE_REL, Path(located['relative']).as_posix())
        self.assertEqual(1, len(calls))
        self.assertEqual(project_layout.READING_PLAN_NAME, calls[0][1])

    def test_helper_returns_relative_root_only_surface(self):
        """helper 返回的是 root 内相对路径；root 外同名文件不进入结果。"""
        self.write_active()
        outside_dir = Path(self.tmp.name).resolve() / 'outer' / 'temp'
        outside_dir.mkdir(parents=True)
        (outside_dir / 'reading_required.json').write_text('{}', encoding='utf-8')
        found = project_layout.discover_named_documents(self.ws, 'reading_required.json')
        self.assertEqual([self.ws / ACTIVE_REL], found)


if __name__ == '__main__':
    unittest.main(verbosity=2)
