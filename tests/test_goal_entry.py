# LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本使用可移植路径或合成标识。
# MIGRATED-R88: 2026-12-10 22:2x +08:00（r88 admission lane，本地，不推送）
#         从源参考仓 `D:\example-framework\tests\test_goal_entry.py` 按字节复制：
#         源 sha256 = 7EC9CC95ABEB964EDD2A1FAE43DDE1E3B2C43939F4B38A752E16DF125866DE11；⛔ 未删改任何判据。
#         ⚠️ 本 lane 实测状态（如实记录，⛔ 不是已通过）：12 passed / 26 failed。全部失败断言都指向
#         **不归本 lane 的文件**——入口模板与主会话指令（`project/AGENTS.md`、
#         `kernel/instructions/main_session.md`，属 workspace lane）、完整行为预期与观察者文档
#         （`kernel/contracts/framework_expectations.md`、`docs/dsh-goal-observer.md`，属 observer lane）、
#         以及观察者 Node 模块的 canonical marker 修复（`kernel/adapters/dsh-source/dsh-goal-observer/
#         continuable-observer.mjs`，属 observer lane）。这些文件在本 lane 内仍是旧版（H1/H2/H20 未同步、
#         `topicOf()` 仍接受半角冒号）。按文件所有权本 lane ⛔ 不改它们，所以本组必须在上述 lane 整合后
#         联合复试；在此之前它的红是**跨 lane 缺口证据**，不是本 lane 的通过项。
# GENERATED-BY: agent implementation, 2026-12-06 +08:00
# LAST-EDIT: 2026-12-07 15:05 +08:00（契约同步：三处过期断言按已实现的分层状态更新 —— 入口分层校验 +
#            真实 API 白名单、H1 分层状态、观察者正文的独立无工具 child；每处加正/反控制。
#            只改本测试文件，未改文档/产品/要求正文，未增删测试方法）
# PURPOSE: 守住「持续任务先核目标」这条最小读取路径：真实安装出来的 ws 根 AGENTS 必须带义务，且直链现存完整预期。
# ORIGIN: none（新文件）。诱因：公开入口 project/AGENTS.md 只用表格深链 docs/dsh-goal-observer.md，
#         没有 0 跳说明目标初始化；生成的真实 ws 根 AGENTS.md 里 `get_goal` / `create_goal` 一次都不出现。
#         ws 行为基线（同 ws 3 根会话）显示 S1 真人说「绑定专题并继续推进」后 get_goal 为 null 却没有 create。
# CUMULATIVE-DELTA: 2026-12-07 15:05 契约同步（只改本测试文件，文档/产品/要求正文未动）：
#         ① 入口测试不再把真实存在的 `topic_admission.prepare_admission()` 与不存在的 CLI 一起禁：
#            先 import 核实模块与 API 可调用，再只拒 `ensure-goal` / `topic-admission` 这类 CLI 与假 API；
#            「native 只强校 marker」与「准入层 DB 全文 + 当前事务内重算」分开断言（不再写总体「不机械校验」）。
#         ② H1 状态断言改为分层：native 只 marker / goal-change；准入层 prepare_admission / build_objective /
#            完整 objective 逐字 / check_decision(conn=) 事务内重算；objective_json 入 _proof_digest()；
#            定向 325 是冻结组的定向结果，⛔ 非全仓 / ⛔ 非全真宿主 / 未部署（真实宿主未验必须保留）。
#         ③ 观察者文档断言只认正文（去掉 <!-- --> 头注）：独立、无工具续接 child / identity / park /
#            native↔准入分层 / 真实宿主未验用语义等价的小集合；⛔ 不靠历史头注里的旧短语假通过。
#         每处都带正/反控制：把已实现的准入写回「未实现」、把 native 层说成已核 DB 全文、把真实宿主未验
#         写成已验，都必须失败。
#         此前 2026-12-07 12:20 事实同步：①本地 `topic_cli` 的 claim/recover/handoff(next) 已经接**真实准入**
#         （写事务外 prepare + 事务内复核，20 例入口测试 + 2 条临时 Node E2E），所以「claim 只做协调」不再是事实；
#         但**公开 schema1 契约已本地适配** researcher/open R1/R6/R7/R9（真实全文覆盖，`path_base=workspace`；
#         未部署、现有测试工作区未升级），且 `research.py topics` 仍不是 H20 的原生 goal 步骤 ⇒ 入口只写「有准入能力时的顺序」。
#         ② 公开 `kernel/contracts/framework_expectations.md` 的 A3/H1/H2 已按原 oracle L291/L492/L493 修正、新增 H20（L523），
#         并标明 109 是保留旧索引数、H8/H9 等旧索引未同步；③ `docs/dsh-goal-observer.md` 同步为独立无工具续接子会话、
#         同专题身份复用、park/冷恢复、预算溢出/失效重建、跨主会话 parentSession 边界，并注明真实宿主未验证。
#         ④ 新增真实行为反例：Node `topicOf` 拒半角冒号/句号、`observerKey` 同专题跨 goal/revision 同一身份、
#         无 marker 回落 goal id；Python `build_objective` 逐字全角。⛔ 仍不是真人行为测试。
# 首版：两类断言分开：①真实 initialize_layout 生成物的链接/义务检查；②入口文本的
#         契约检查（同任务 / 停止 / 无 goal / 缺 observer），明确不是真人行为测试。
"""持续任务入口的最小读取路径。

三类断言，别混为一谈：

1. **生成物检查**（``GeneratedWorkspaceGoalEntryTests``）：真的跑 ``initialize_layout`` 装一份分层工作区，
   只看装出来的根 ``AGENTS.md`` 是否①写了先 ``get_goal`` 的义务、②直链现存**完整**行为预期。
   这是这条路径唯一能机械核的部分。
2. **契约检查**（``GoalEntryContractTests`` / ``PublicExpectationsOracleSyncTests``）：核入口/预期/观察者
   文档对同任务复用、真人停止、无目标、缺 observer、H1/H2/H20 等写了什么。
3. **真实行为反例**（``ObserverIdentityBehaviorTests``）：跑真实的 Node 观察者模块与 Python 目标文本
   builder，锁「半角 marker 不算」「同专题跨 goal 同一身份」「无工具续接 / 重建边界」。

⛔ 这里**没有**真人行为测试：文本正确不等于主会话真的先 ``get_goal``，也不等于真实宿主上的跨重载 /
跨主会话交接已验证。真人行为要另在隔离根会话里跑合成 goal 验，本文件不代替它，也不把绿色测试当行为已修好。
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

#: 入口模板（安装成 ws 根 AGENTS.md 的来源）。
ENTRY_TEMPLATE = ROOT / 'project' / 'AGENTS.md'
#: 主会话入口指令（随 kernel/instructions 注入与安装）。
MAIN_SESSION = ROOT / 'kernel' / 'instructions' / 'main_session.md'
#: 完整行为预期正文（109 编号来源）。
EXPECTATIONS = ROOT / 'kernel' / 'contracts' / 'framework_expectations.md'
#: 观察者操作正文本（不是唯一入口，入口还须直链完整预期）。
OBSERVER_DOC = ROOT / 'docs' / 'dsh-goal-observer.md'

_LINK = re.compile(
    r'!?\[(?P<label>[^\[\]\n]*)\]\(\s*(?:<(?P<angle>[^<>\n]*)>|(?P<plain>[^()\s]*))'
    r'\s*(?:"[^"\n]*")?\s*\)'
)
_SCHEME = re.compile(r'^[A-Za-z][A-Za-z0-9+.\-]*:')


def markdown_links(text: str) -> list[tuple[str, str]]:
    """返回 [(链接文字, 目标)]，按出现顺序。"""
    out = []
    for match in _LINK.finditer(text):
        target = match.group('angle') if match.group('angle') is not None else match.group('plain')
        out.append((match.group('label'), (target or '').strip()))
    return out


def local_links(text: str) -> list[tuple[str, str]]:
    """只留本地链接（去掉带 scheme 的、纯锚点的）。"""
    return [(label, target) for label, target in markdown_links(text)
            if target and not target.startswith('#') and not _SCHEME.match(target)]


def markdown_body(text: str) -> str:
    """去掉 HTML 注释（头注 / 历史注）后的正文：⛔ 不让历史头注冒充当前要求正文。"""
    return re.sub(r'<!--[\s\S]*?-->', '', text)


def topic_admission_module():
    """真实存在的准入模块：入口可以引用它的 API；不存在 / 不可调用就直接失败，⛔ 不按文档文字放行。"""
    from kernel.autoresearch import topic_admission

    for name in ('prepare_admission', 'check_decision', 'build_objective'):
        if not callable(getattr(topic_admission, name, None)):
            raise AssertionError(f'kernel/autoresearch/topic_admission.py 缺可调用 API：{name}')
    return topic_admission


#: 不存在的 CLI / 假命令：文档里⛔ 不许写成可执行命令。
_FAKE_ENTRY_COMMANDS = re.compile(r'`[^`\n]*(?:ensure-goal|topic-admission)[^`\n]*`')
#: 模块的 API 引用形态（`topic_admission.prepare_admission()`），与 CLI 形态区分开。
_TOPIC_ADMISSION_API = re.compile(r'topic_admission\.([A-Za-z_][A-Za-z0-9_]*)\(\)')


def entry_command_violations(text: str, module) -> list[str]:
    """入口里的命令 / API 引用：只许真实模块文件或真实可调用 API；⛔ CLI 与假 API 都算违规。"""
    out = [f'把不存在的命令写成可执行命令：{item}'
           for item in _FAKE_ENTRY_COMMANDS.findall(text)]
    for snippet in re.findall(r'`([^`\n]+)`', text):
        if 'topic_admission' not in snippet:
            continue
        bare = snippet.strip()
        if bare.endswith('topic_admission.py'):
            continue
        match = _TOPIC_ADMISSION_API.fullmatch(bare)
        if match and callable(getattr(module, match.group(1), None)):
            continue
        out.append(f'把 topic_admission 写成不存在的 CLI / 假 API：`{snippet}`')
    return out


#: 入口模板的分层校验：native 只 marker，准入层 DB 全文 + 当前事务重算（⛔ 不合成一句「不机械校验」）。
_TOPIC_LAYER_PATTERNS = (
    (r'native[^\n]{0,40}(?:只强校|强校)', '没写 native 层只强校 marker'),
    (r'准入层[^\n]{0,6}(?:已|另做)', '没写准入层已另行做 DB 全文复核'),
    (r'(?:逐字|全文)', '没写全文 / 逐字比较'),
    (r'(?:当前事务|事务内)', '没写当前写事务内重算'),
)
_TOPIC_LAYER_FORBIDDEN = (
    (r'准入[^\n]{0,10}(?:未实现|尚未实现)', '把已实现的准入层写回「未实现」'),
    (r'native[^\n]{0,40}(?:已|会|能)[^\n]{0,8}(?:核|校验|比较)[^\n]{0,12}(?:DB 全文|专题库生成)',
     '把 native 层写成已核 DB 全文'),
)


def topic_entry_layer_violations(text: str) -> list[str]:
    """入口模板的专题目标规范 + 分层校验；返回违规列表（空列表=通过），正/反控制复用同一函数。"""
    out = []
    for token in ('`[观察者] 专题：<topic>。`', '专题数据库生成的 objective', '不可用半角替换',
                  '专题未知或未登记时不猜', '不伪造数据库目标', '不自动绑定', 'topic_objective',
                  '能力缺口', '普通（非专题）持续任务仍只要求', '不冒造专题'):
        if token not in text:
            out.append(f'缺「{token}」')
    for pattern, why in _TOPIC_LAYER_PATTERNS:
        if not re.search(pattern, text):
            out.append(why)
    for pattern, why in _TOPIC_LAYER_FORBIDDEN:
        if re.search(pattern, text):
            out.append(why)
    return out


#: H1 行的分层状态（native 只 marker / 准入层 DB 全文 + 当前事务重算 / proof 摘要 / 冻结定向边界）。
_H1_REQUIRED = (
    '专题数据库生成', '`[观察者] 专题：<topic>。`', '全角冒号', '半角', 'get_goal', '不重建',
    'native verifier', '只强校', 'marker', 'goal/change',
    'prepare_admission()', 'build_objective()', '完整', '逐字', 'check_decision',
    'conn=', '当前写事务连接', '事务内', '重算复比', 'objective_json', '_proof_digest()',
    '定向 325 通过', '非全仓', '非全真宿主', '未部署',
)
_H1_FORBIDDEN = (
    (r'native[^\n。；]{0,40}(?:已|会|能)[^\n。；]{0,8}(?:核|校验|比较)[^\n。；]{0,12}(?:DB 全文|专题库生成)',
     '把 native 层写成已核 DB 全文'),
    (r'准入[^\n。；]{0,12}(?:未机械校验|尚未机械校验|未实现|尚未实现|只带字段|只传字段)',
     '把准入层说成未实现 / 未机械校验 / 只带字段'),
    (r'全真宿主[^\n。；]{0,6}(?:已验证|已验|通过)', '把真实宿主未验写成已验'),
    (r'真实宿主[^\n。；]{0,8}(?:已验证|已验)', '把真实宿主未验写成已验'),
    (r'已部署', '把「未部署」写成「已部署」'),
)


def h1_layer_violations(row: str) -> list[str]:
    """H1 行状态断言；返回违规列表（空列表=通过），正/反控制复用同一函数。"""
    out = [f'H1 缺「{token}」' for token in _H1_REQUIRED if token not in row]
    out += [why for pattern, why in _H1_FORBIDDEN if re.search(pattern, row)]
    return out


#: 真实宿主未验的语义等价写法（必须在正文里；⛔ 不认历史头注）。
_VERIFIED_HOST_ABSENCE = re.compile(
    r'(?:未在真实宿主(?:验证|验收)|真实宿主[^\n。；]{0,80}?未验|仍未验|尚未验证)')
_OBSERVER_FORBIDDEN = (
    (r'真实宿主[^\n。；]{0,10}(?:已验证|已验)', '把真实宿主未验写成已验'),
    (r'准入[^\n。；]{0,10}(?:未机械校验|尚未机械校验|未实现|尚未实现)',
     '把已实现的准入层写回未实现 / 未机械校验'),
    (r'native[^\n。；]{0,24}(?:已|会|能)[^\n。；]{0,8}(?:核|校验|比较)[^\n。；]{0,12}(?:DB 全文|专题库生成)',
     '把 native 层写成已核 DB 全文'),
)


def observer_doc_body_violations(body: str) -> list[str]:
    """观察者文档正文断言（不含 HTML 头注）；返回违规列表（空列表=通过）。"""
    out = [f'观察者文档正文缺「{token}」' for token in
           ('同一真人回合', 'get_goal', 'create_goal', 'claim', '不建 goal', '不 resume',
            'identity.json', '预算真溢出', 'parentSession') if token not in body]
    for pattern, why in (
        (r'独立[^\n。；]{0,16}(?:续接|child|子会话)', '没写「独立的续接子会话（child）」'),
        (r'无工具[^\n。；]{0,12}(?:续接|child|子会话)', '没写续接 child 无工具'),
        (r'(?:续接同一|复用同一)[^\n。；]{0,16}(?:child|子会话)', '没写按专题复用同一 child / 子会话'),
        (r'(?:parkFor|park|挂起)', '没写暂停 / 解除只挂起（park）'),
        (r'只强校', '没写 native 层只强校 marker'),
        (r'prepare_admission|准入正文', '没写准入层正文'),
        (r'check_decision', '没写事务内复核 check_decision()'),
        (r'conn=', '没写 check_decision 必填当前写事务连接'),
        (r'逐字', '没写完整 objective 逐字比较'),
    ):
        if not re.search(pattern, body):
            out.append(why)
    if not _VERIFIED_HOST_ABSENCE.search(body):
        out.append('没写真实宿主未验（⛔ 不许删掉或写成已验）')
    out += [why for pattern, why in _OBSERVER_FORBIDDEN if re.search(pattern, body)]
    return out


class GeneratedWorkspaceGoalEntryTests(unittest.TestCase):
    """真的装一份分层工作区，核装出来的根 AGENTS.md。"""

    @classmethod
    def setUpClass(cls):
        from kernel.autoresearch.project_layout import initialize_layout

        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.workspace = Path(cls.tmp.name) / 'workspace'
        initialize_layout(ROOT, cls.workspace)
        cls.text = (cls.workspace / 'AGENTS.md').read_text(encoding='utf-8')

    def test_generated_root_agents_requires_get_goal_before_acting(self):
        """必须在动手前先 get_goal；无目标才 create，且 create 之后要再 get 核对。"""
        self.assertIn('get_goal', self.text, '生成的 ws 根 AGENTS.md 没写先 get_goal 的义务')
        self.assertIn('create_goal', self.text, '生成的 ws 根 AGENTS.md 没写无目标时 create_goal')
        self.assertLess(self.text.index('get_goal'), self.text.index('create_goal'),
                        '生成的根入口先提 create_goal 再提 get_goal，顺序反了')
        self.assertGreaterEqual(self.text.count('get_goal'), 2,
                               '生成后只有一次 get_goal：缺「create 之后再 get 核对」这一步')
        self.assertRegex(self.text, r'create_goal[\s\S]{0,60}(随后|之后|再)[\s\S]{0,24}get_goal',
                         '没写「create_goal 之后用 get_goal 核对」')
        for token in ('前缀', 'disarmed', 'resume', '沿用'):
            self.assertIn(token, self.text, f'生成的根入口缺 `{token}` 语义')

    def test_generated_root_agents_states_topic_objective_prefix_and_gap_branch(self):
        """真实生成物也要带专题 objective 的逐字格式与「未知专题不伪造 / 缺能力报缺口」。

        ⛔ 这里只核**文字**：入口写对不等于数据库真生成了 objective，也不等于 parser 已按
        `[观察者] 专题：<topic>。` 精确识别（parser 接受 `[:：]` 与 `[。．\\s]` 终止符，见 Node 组件测试）。
        """
        self.assertIn('`[观察者] 专题：<topic>。`', self.text,
                      '生成的根入口没给专题目标的逐字规范前缀')
        self.assertIn('专题数据库生成的 objective', self.text,
                      '生成的根入口没写 objective 来自专题数据库')
        self.assertIn('不可用半角替换', self.text,
                      '生成的根入口没说清全角冒号 / 中文句号不可用半角替换')
        self.assertIn('专题未知或未登记时不猜', self.text,
                      '生成的根入口没写未知/未登记专题不许猜 id')
        self.assertIn('不伪造数据库目标', self.text,
                      '生成的根入口没写不许伪造数据库目标')
        self.assertIn('不自动绑定', self.text,
                      '生成的根入口没写不自动绑定专题')
        self.assertIn('能力缺口', self.text,
                      '生成的根入口没给「工具集给不出数据库生成 objective」的如实报告分支')
        self.assertIn('普通（非专题）持续任务仍只要求', self.text,
                      '生成的根入口没给普通非专题任务留边界')
        self.assertNotRegex(self.text, r'`[^`\n]*(?:ensure-goal|topic_admission|topic-admission)[^`\n]*`',
                            '生成的根入口把不存在 / 未安装的生成或准入命令写成可执行命令')

    def test_generated_root_agents_links_existing_complete_expectations(self):
        """直链必须是现存、随工作区安装的完整预期正文，不是只深链 observer 文档。"""
        targets = [target for _, target in markdown_links(self.text)
                   if target.endswith('framework_expectations.md')]
        self.assertTrue(targets, '生成的根入口没有链接完整行为预期（framework_expectations.md）')
        for target in targets:
            path = self.workspace / target
            self.assertTrue(path.is_file(), f'完整预期链接指向不存在的文件：{target}')
            body = path.read_text(encoding='utf-8')
            for anchor in ('## 完整编号表', '| A1 |', '| A5 |', '| H1 |'):
                self.assertIn(anchor, body, f'链到的 {target} 不是完整预期正文（缺 {anchor}）')
            self.assertIn('resume 只在真人要求继续时执行', body, '链到的预期正文缺 A5 的 resume 边界')
            self.assertIn('前缀本身不证明插件已加载', body, '链到的预期正文缺 A2 的「前缀不证明已加载」')

    def test_generated_root_agents_local_links_resolve(self):
        """读取范围要可执行：装出来以后本地链接不能断。"""
        broken = [(label, target) for label, target in local_links(self.text)
                  if not (self.workspace / target).exists()]
        self.assertEqual(broken, [], '生成的根入口有断链（读者按入口走会走进空处）：' + repr(broken))
        self.assertTrue(OBSERVER_DOC.is_file(), '观察者操作文档不见了')

    def test_generated_root_agents_navigates_expectations_without_copying_table(self):
        """入口直接导航完整预期，但⛔ 不把完整编号表搬进来（搬了就必然漂）。"""
        self.assertIn('## 接到持续任务', self.text, '生成的根入口没有目标初始化那段')
        block = self.text.split('## 接到持续任务', 1)[1].split('\n## ', 1)[0]
        self.assertTrue(any(target.endswith('framework_expectations.md')
                            for _, target in markdown_links(block)),
                        '目标初始化那段没有直接导航到完整行为预期')
        for marker in ('## 完整编号表', '| A1 |', '| A5 |', '| H1 |'):
            self.assertNotIn(marker, self.text, f'生成的根入口把完整预期正文抄进来了（{marker}）')

    def test_entries_put_goal_before_claim_and_never_auto_create_or_resume(self):
        """事实同步（2026-12-07）：claim/recover 已接真实准入，但在 H20 里**不是第一步**。

        本地 `topic_cli` 的 claim/recover/handoff(next) 现在是真实准入入口（写事务外 prepare +
        事务内复核；20 例入口测试 + 2 条临时 Node E2E），所以入口可以写它们；但顺序必须是
        `get_goal` →（缺则 `create_goal`）→ `get_goal` → 紧接 `claim`/`recover`，且绑定入口
        ⛔ 不建 goal、⛔ 不 resume。这里只核文字顺序与边界，⛔ 不证明真实会话能挂上观察者。
        """
        for name, text in (('project/AGENTS.md', ENTRY_TEMPLATE.read_text(encoding='utf-8')),
                           ('kernel/instructions/main_session.md', MAIN_SESSION.read_text(encoding='utf-8')),
                           ('生成的 ws 根 AGENTS.md', self.text)):
            with self.subTest(doc=name):
                self.assertIn('claim', text, f'{name} 没写 H20 的 claim 步骤（现在它是真实入口）')
                self.assertLess(text.index('get_goal'), text.index('claim'),
                                f'{name} 把 claim 写在 get_goal 之前（H20 顺序反了）')
                self.assertNotRegex(text, r'(第一件事|第一步|首先)[\s\S]{0,12}`claim`',
                                    f'{name} 把 claim 当成了第一步')
                self.assertRegex(text, r'(绑定入口|入口)[\s\S]{0,12}不建 goal',
                                 f'{name} 没写「绑定入口不建 goal」')
                self.assertRegex(text, r'(绑定入口|入口)[\s\S]{0,12}不 resume',
                                 f'{name} 没写「绑定入口不 resume」')
                self.assertIn('schema1', text, f'{name} 没写公开 schema1 契约能力状态')
                self.assertIn('未部署', text, f'{name} 没写「未部署/工作区未升级」的现状')


class GoalEntryContractTests(unittest.TestCase):
    """入口文本契约（⛔ 不是真人行为测试；真人行为要另跑隔离会话）。"""

    DOCS = (('project/AGENTS.md', ENTRY_TEMPLATE), ('kernel/instructions/main_session.md', MAIN_SESSION))

    def _texts(self):
        return {name: path.read_text(encoding='utf-8') for name, path in self.DOCS}

    def test_contract_same_task_reuses_existing_goal(self):
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertIn('沿用', text, f'{name} 没写同任务沿用现有目标')
                self.assertRegex(text, r'不重复[\s\S]{0,20}create_goal', f'{name} 没写不重复 create_goal')

    def test_contract_human_stop_wins(self):
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertRegex(text, r'(真人叫停|用户叫停|停止优先)', f'{name} 没写真人停止优先')
                self.assertIn('暂停', text, f'{name} 没写停止时暂停目标')

    def test_contract_no_goal_creates_then_verifies(self):
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertIn('get_goal', text, f'{name} 没写先 get_goal')
                self.assertLess(text.index('get_goal'), text.index('create_goal'),
                                f'{name} 的 get_goal / create_goal 顺序反了')
                self.assertRegex(text, r'create_goal[\s\S]{0,60}(随后|之后|再)[\s\S]{0,24}get_goal',
                                 f'{name} 没写 create 之后 get 核对')
                self.assertIn('前缀', text, f'{name} 没写 create 要带前缀')

    def test_contract_disarmed_or_paused_needs_human_resume_without_resetting(self):
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertIn('disarmed', text, f'{name} 没写 disarmed')
                self.assertIn('paused', text, f'{name} 没把 paused 一并纳入「只真人 resume」')
                self.assertRegex(text, r'(真人明确要求继续|真人要求续接|真人续接)', f'{name} 没写只有真人要求才 resume')
                self.assertRegex(text, r'(不清零|不清额度)', f'{name} 没写 resume 不清零轮数')

    def test_contract_missing_observer_reports_unknown_and_keeps_working(self):
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertRegex(text, r'(unknown|未知)', f'{name} 没写观察者缺失时明确写 unknown / 未知')
                self.assertRegex(text, r'继续已授权的本地工作', f'{name} 没写缺观察者时继续已授权本地工作')
                self.assertRegex(text, r'不强制安装插件', f'{name} 没写不强制安装插件')
                self.assertRegex(text, r'不改 profile', f'{name} 没写不改 profile')

    def test_contract_prefix_or_goal_state_is_not_observer_loaded(self):
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertRegex(text, r'(前缀[\s\S]{0,20}目标状态[\s\S]{0,30}不证明观察者已加载|'
                                       r'前缀本身不证明插件已加载)',
                                 f'{name} 把前缀或目标状态当成了观察者已加载的证据')

    def test_contract_topic_objective_prefix_and_capability_gap(self):
        """源模板须写清：已知专题用专题数据库生成的 objective + 逐字前缀；未知专题不伪造；缺运行能力报缺口。

        依据：D:\\example-workspace\\AutoDL实验\\框架\\FRAMEWORK_EXPECTATIONS_2026-10-10.md
        L492 H1（逐字前缀 + 当前回合真实返回）、L493 H2（同专题身份复用）、L523 H20（四步顺序、不代建不 resume）。
        公开 `kernel/contracts/framework_expectations.md` 已于 2026-12-07 按上述修正并新增 H20。
        校验是**分层**的（2026-12-07 实现状态）：native 层只强校 marker 与 native 返回是否一致，
        ⛔ 不代表 DB 全文校验；准入层（`kernel/autoresearch/topic_admission.py`）另做 DB 全文与当前专题行
        逐字比对 + 当前写事务内重算复核。⇒ 这里拆成「native 只管 marker」与「准入层管 DB 全文」两组断言，
        ⛔ 不再把「不机械校验」写成总体结论（旧版那句已过期）。
        入口可以引用**真实存在**的模块与 API（本测试先 import 核 `prepare_admission` / `check_decision` /
        `build_objective` 可调用），但仍⛔ 不许把不存在的 CLI（`ensure-goal` / `topic-admission`）或假 API
        写成可执行命令。
        """
        module = topic_admission_module()
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertEqual([], topic_entry_layer_violations(text),
                                 f'{name} 的专题目标规范 / 分层校验未过')
                self.assertEqual([], entry_command_violations(text, module),
                                 f'{name} 把不存在 / 未安装的命令或假 API 写成可执行命令')
        # 正 / 反控制：同一判定函数对合成反例必须报违规，否则上面的「通过」没有区分力。
        sample = self._texts()['project/AGENTS.md']
        self.assertEqual([], topic_entry_layer_violations(sample),
                         '正控制：当前入口模板本身应通过分层校验')
        self.assertTrue(
            topic_entry_layer_violations(sample + '\n准入尚未实现。'),
            '反控制失败：已实现的准入层被写回「未实现」仍通过')
        self.assertTrue(
            topic_entry_layer_violations(
                sample + '\nnative 校验已核 DB 全文并与完整 objective 逐字比较。'),
            '反控制失败：native 层被写成已核 DB 全文仍通过')
        self.assertEqual([], entry_command_violations(sample, module),
                         '正控制：真实存在的 API 引用应被接受')
        self.assertEqual([], entry_command_violations(
            sample + ' `topic_admission.prepare_admission()`', module),
            '正控制：真实存在的 module API 应被接受')
        self.assertTrue(entry_command_violations(sample + ' `ensure-goal`', module),
                        '反控制失败：不存在的 CLI ensure-goal 仍被接受')
        self.assertTrue(entry_command_violations(sample + ' `topic-admission claim`', module),
                        '反控制失败：不存在的 CLI topic-admission 仍被接受')
        self.assertTrue(entry_command_violations(sample + ' `python -m topic_admission claim`', module),
                        '反控制失败：把模块写成 shell 命令仍被接受')

    def test_entries_link_complete_expectations_not_only_observer_doc(self):
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                targets = [target for _, target in markdown_links(text)]
                self.assertTrue(any(target.endswith('framework_expectations.md') for target in targets),
                                f'{name} 只指向操作文档，没直链完整行为预期')
        self.assertTrue(EXPECTATIONS.is_file(), '完整行为预期正文不见了')
        self.assertTrue(OBSERVER_DOC.is_file(), '观察者操作文档不见了')


class PublicExpectationsOracleSyncTests(unittest.TestCase):
    """公开预期/观察者文档是否按原 oracle H1/H2/H20 同步（⛔ 文本同步 ≠ 行为验收）。"""

    @staticmethod
    def _row(text: str, marker: str) -> str:
        for line in text.splitlines():
            if line.startswith('| ' + marker + ' |'):
                return line
        raise AssertionError(f'预期表缺 {marker} 行')

    def test_H1_requires_db_marker_and_states_mechanical_gap(self):
        row = self._row(EXPECTATIONS.read_text(encoding='utf-8'), 'H1')
        self.assertEqual([], h1_layer_violations(row), 'H1 的正文与分层状态断言未过')
        # 正 / 反控制：把 native 层说成已核 DB 全文、把已实现的准入层写回未实现、把真实宿主未验
        # 删掉 / 写成已验，都必须被同一判定函数抓住。
        self.assertTrue(
            h1_layer_violations(
                row + '\nnative verifier 已核 DB 全文并与完整 objective 逐字比较。'),
            '反控制失败：native 层被写成已核 DB 全文仍通过')
        self.assertTrue(h1_layer_violations(row + '\n准入层尚未实现。'),
                        '反控制失败：把已实现的准入层写回「尚未实现」仍通过')
        self.assertTrue(h1_layer_violations(row.replace('非全真宿主', '全真宿主已验证')),
                        '反控制失败：把真实宿主未验改写成已验仍通过')
        self.assertTrue(h1_layer_violations(row.replace('未部署', '已部署')),
                        '反控制失败：把「未部署」改写成「已部署」仍通过')

    def test_H2_reuses_identity_and_states_unverified_host(self):
        row = self._row(EXPECTATIONS.read_text(encoding='utf-8'), 'H2')
        for token in ('独立、无工具的续接子会话', 'mode=continuable', '跨 goal', 'revision',
                      'park', 'identity.json', '预算真溢出', 'parentSession'):
            self.assertIn(token, row, f'H2 缺「{token}」')
        self.assertIn('尚未在真实宿主验证', row, 'H2 没写真实宿主未验证')
        self.assertNotIn('不建常驻子会话。推进器只叫醒', row, 'H2 仍是旧架构写法')

    def test_H20_added_and_old_index_marked(self):
        text = EXPECTATIONS.read_text(encoding='utf-8')
        row = self._row(text, 'H20')
        for token in ('同一真人回合', 'get_goal', 'create_goal', 'claim', 'recover',
                      '不建 goal', '不 resume', 'how_to_attach_observer'):
            self.assertIn(token, row, f'H20 缺「{token}」')
        self.assertIn('旧索引未同步', self._row(text, 'H8'), 'H8 没标旧索引未同步')
        self.assertIn('旧索引未同步', self._row(text, 'H9'), 'H9 没标旧索引未同步')
        self.assertIn('109 是保留的旧索引数', text, '没说明 109 不是当前完整总数')

    def test_observer_doc_states_attach_order_identity_and_boundary(self):
        raw = OBSERVER_DOC.read_text(encoding='utf-8')
        body = markdown_body(raw)
        self.assertNotIn('<!--', body, '正文里仍留有 HTML 注释：头注不能当成要求正文')
        self.assertEqual([], observer_doc_body_violations(body),
                         '观察者文档正文断言未过（⛔ 不许靠历史头注里的旧短语）')
        # 正 / 反控制：旧短语只写在 <!-- --> 头注里不能通过；删掉 / 改写「真实宿主未验」不能通过；
        # 把已实现的准入层写回「未实现」不能通过。
        self.assertTrue(observer_doc_body_violations(
            markdown_body('<!-- 独立、无工具的续接子会话；尚未验证；不机械校验 -->\n')),
            '反控制失败：历史头注里的旧短语被当成了正文要求')
        self.assertTrue(observer_doc_body_violations(
            _VERIFIED_HOST_ABSENCE.sub('真实宿主已验证', body)),
            '反控制失败：删掉 / 改写「真实宿主未验」仍通过')
        self.assertTrue(observer_doc_body_violations(body + '\n准入尚未实现。'),
                        '反控制失败：把已实现的准入层写回「未实现」仍通过')


class ObserverIdentityBehaviorTests(unittest.TestCase):
    """真实行为反例：跑真实 Node 观察者模块与 Python 目标文本 builder（⛔ 不是宿主行为验收）。"""

    MODULE = ROOT / 'kernel' / 'adapters' / 'dsh-source' / 'dsh-goal-observer' / 'continuable-observer.mjs'

    def _node(self) -> str:
        candidates = [shutil.which('node'), r'C:\Program Files\nodejs\node.exe']
        node = next((item for item in candidates if item and Path(item).is_file()), None)
        if not node:
            self.skipTest('本机没有 Node.js，跳过观察者身份行为反例')
        return node

    def _keys(self, goals: list[dict]) -> dict:
        self.assertTrue(self.MODULE.is_file(), f'观察者模块不见了：{self.MODULE}')
        code = (
            "const {pathToFileURL} = await import('node:url');\n"
            "const m = await import(pathToFileURL(process.env.OBSERVER_MODULE).href);\n"
            "const goals = JSON.parse(process.env.OBSERVER_GOALS);\n"
            "const out = {\n"
            "  keys: goals.map((g) => m.observerKey(g, '[观察者]')),\n"
            "  topicFull: m.topicOf(goals[0].objective, '[观察者]'),\n"
            "  topicHalfPeriod: m.topicOf('[观察者] 专题: demo-topic. 目标：半角句点', '[观察者]'),\n"
            "  topicHalfColon: m.topicOf('[观察者] 专题: demo-topic。目标：半角冒号', '[观察者]'),\n"
            "  topicFullwidthDot: m.topicOf('[观察者] 专题：demo-topic．目标：全角点', '[观察者]'),\n"
            "  topicNoSpace: m.topicOf('[观察者]专题：demo-topic。目标：缺空格', '[观察者]'),\n"
            "  topicNoPeriod: m.topicOf('[观察者] 专题：demo-topic目标：缺句号', '[观察者]'),\n"
            "  topicNoPrefix: m.topicOf('专题：demo-topic。目标：无 prefix', '[观察者]'),\n"
            "};\n"
            "console.log(JSON.stringify(out));\n"
        )
        done = subprocess.run(
            [self._node(), '--input-type=module', '-e', code],
            capture_output=True, text=True, encoding='utf-8', errors='replace',
            env=dict(os.environ, OBSERVER_MODULE=str(self.MODULE),
                     OBSERVER_GOALS=json.dumps(goals, ensure_ascii=False)))
        if done.returncode != 0:
            self.fail(f'Node 观察者模块调用失败：{done.stderr[-800:]}')
        return json.loads(done.stdout)

    def test_same_topic_reuses_identity_across_goal_and_revision(self):
        out = self._keys([
            {'id': 'goal-1', 'objective': '[观察者] 专题：demo-topic。目标：甲'},
            {'id': 'goal-2', 'objective': '[观察者] 专题：demo-topic。目标：乙（改了 revision）'},
            {'id': 'goal-3', 'objective': '[观察者] 专题：other-topic。目标：丙'},
            {'id': 'goal-4', 'objective': '[观察者] 普通任务（无专题标记）'},
        ])
        keys = out['keys']
        self.assertEqual(keys[0], keys[1], '同专题跨 goal/revision 换了观察者身份')
        self.assertNotEqual(keys[0], keys[2], '不同专题却共用了观察者身份')
        self.assertIn('goal-observer-goal', keys[3], '无 marker 时应按 goal id 回落')
        self.assertIn('goal-4', keys[3])

    def test_non_canonical_marker_is_rejected_and_falls_back(self):
        """非规范专题 marker 一律拒绝；回落 goal id、⛔ 不关观察者。

        2026-12-07 修复后 `topicOf()` 只认 canonical `[观察者] 专题：<topic>。`
        （prefix 后一个 ASCII 空格 + 全角冒号 + 中文句号）；ASCII 冒号 / ASCII 句点 /
        全角点 `．` / 缺空格 / 缺句号 / 无 prefix 都返回 null，`observerKey` 回落 goal id。
        """
        out = self._keys([{'id': 'g', 'objective': '[观察者] 专题：demo-topic。目标：全角'}])
        self.assertEqual('demo-topic', out['topicFull'], '全角 marker 没被识别')
        for key in ('topicHalfPeriod', 'topicHalfColon', 'topicFullwidthDot',
                    'topicNoSpace', 'topicNoPeriod', 'topicNoPrefix'):
            self.assertIsNone(out[key], f'{key} 不应被当成规范专题 marker')

    def test_python_builder_emits_exact_fullwidth_marker(self):
        from kernel.autoresearch.topic_objective import build_objective, marker_for

        self.assertEqual('[观察者] 专题：demo-topic。', marker_for('demo-topic'))
        text = build_objective('demo-topic', '目标', '验收')
        self.assertTrue(text.startswith('[观察者] 专题：demo-topic。'), text)
        self.assertFalse('[观察者] 专题: demo-topic. 目标'.startswith(marker_for('demo-topic')),
                         '半角写法不能冒充规范 marker')


if __name__ == '__main__':
    unittest.main(verbosity=2)
