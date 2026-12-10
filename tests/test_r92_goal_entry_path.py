# GENERATED-BY: agent implementation, 2026-12-10 +08:00
# LAST-EDIT: 2026-12-10 22:40 +08:00（首版；同一轮红→绿：本文件在改文档前必须失败、改后必须通过）
# PURPOSE: 守住 r92「持续任务入口」的最小读取路径：真实 initialize_layout 装出来的根 AGENTS.md
#          必须 0 跳写目标初始化义务，直链的完整预期必须按**安装副本的实际字节**成立；三份入口文档
#          写清同任务复用 / 真人停止优先 / 缺观察者不假称推进 / 观察者续接与身份边界。
# ORIGIN: none（新文件）。诱因：公开入口 project/AGENTS.md 只用表格深链 docs/dsh-goal-observer.md，
#          没有 0 跳说明目标初始化；未改前真实安装出来的根 AGENTS.md 里 `get_goal` / `create_goal`
#          一次都不出现（开工只能靠自己猜）。
# CUMULATIVE-DELTA: 首版。三类断言分开：①生成物（真装一份 ws）；②入口文本契约；③模块边界
#          （文档引用的模块真实存在、未把「未部署 / 真实宿主未验」写成已验）。
"""r92 目标入口：生成物 + 契约 + 观察者正文的最小回归。

⛔ 这里**没有**真人行为测试：
- 文本写对不等于主会话真的先 `get_goal`；
- 源码与本地测试也不等于观察者已在真实宿主加载、身份已冷恢复或跨主会话已交接；
- 生成物检查只说明「新装的 ws 根入口里那句话在」，不说明任何 agent 按它执行过。
"""
from __future__ import annotations

import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

#: 安装成 ws 根 AGENTS.md 的模板（0 跳义务在这里）。
ENTRY_TEMPLATE = ROOT / 'project' / 'AGENTS.md'
#: 主会话入口指令（随 kernel/instructions 注入 / 安装）。
MAIN_SESSION = ROOT / 'kernel' / 'instructions' / 'main_session.md'
#: 观察者操作正文（入口直链它，但它不能替代完整预期）。
OBSERVER_DOC = ROOT / 'docs' / 'dsh-goal-observer.md'
#: 完整行为预期正文（入口必须直链它）。
EXPECTATIONS = ROOT / 'kernel' / 'contracts' / 'framework_expectations.md'

_LINK = re.compile(
    r'!?\[(?P<label>[^\[\]\n]*)\]\(\s*(?:<(?P<angle>[^<>\n]*)>|(?P<plain>[^()\s]*))'
    r'\s*(?:"[^"\n]*")?\s*\)'
)
_SCHEME = re.compile(r'^[A-Za-z][A-Za-z0-9+.\-]*:')
_COMMENT = re.compile(r'<!--[\s\S]*?-->')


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
    """去掉 HTML 注释（头注 / 历史注）：⛔ 不让历史头注冒充当前要求正文。"""
    return _COMMENT.sub('', text)


def resolve_link(base: Path, target: str) -> Path:
    """按 markdown 目标的写法解析：绝对路径直接用，其余相对 ``base``。"""
    path = Path(target)
    return path if path.is_absolute() else (base / path)


def numbered_rows(text: str) -> list[str]:
    """完整编号表里的编号行（按出现顺序）：用来核对安装副本不是缺行的节选。"""
    return re.findall(r'^\| ([A-Z]\d+) \|', text, re.M)


# ---------------------------------------------------------------------------
# 入口文本契约（⛔ 不是真人行为测试）
# ---------------------------------------------------------------------------

#: 「同一真人回合」四步顺序与边界：入口可以写 claim/recover，但它们不是第一步。
_CLAIM_ORDER_FORBIDDEN = re.compile(r'(第一件事|第一步|首先)[\s\S]{0,12}`?claim')

#: 不存在的命令 / 伪 CLI：入口里⛔ 不许写成可执行命令。
_FAKE_ENTRY_COMMANDS = re.compile(r'`[^`\n]*(?:ensure-goal|topic-admission)[^`\n]*`')
#: 真实模块 API 的引用形态（与 CLI 形态区分开）。
_TOPIC_ADMISSION_API = re.compile(r'topic_admission\.([A-Za-z_][A-Za-z0-9_]*)\(\)')

#: 专题目标行必须写清的逐字格式与缺口分支。
_TOPIC_ENTRY_REQUIRED = (
    '`[观察者] 专题：<topic>。`',
    '专题数据库生成的 objective',
    '不可用半角替换',
    '专题未知或未登记时不猜',
    '不伪造数据库目标',
    '不自动绑定',
    'topic_objective',
    '能力缺口',
    '普通（非专题）持续任务仍只要求',
    '不冒造专题',
)

#: 分层校验：native 只强校 marker，准入层另做 DB 全文 + 当前事务内重算（⛔ 不合成一句「不机械校验」）。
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


def topic_admission_module():
    """真实存在的准入模块：入口可以引用它的 API；不存在 / 不可调用就直接失败。"""
    from kernel.autoresearch import topic_admission

    for name in ('prepare_admission', 'check_decision', 'build_objective'):
        if not callable(getattr(topic_admission, name, None)):
            raise AssertionError(f'kernel/autoresearch/topic_admission.py 缺可调用 API：{name}')
    return topic_admission


def entry_command_violations(text: str, module) -> list[str]:
    """只许真实模块文件或真实可调用 API；⛔ 伪 CLI 与假 API 都算违规。"""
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


def topic_entry_violations(text: str) -> list[str]:
    """专题目标行 + 分层校验；返回违规列表（空列表=通过）。"""
    out = [f'缺「{token}」' for token in _TOPIC_ENTRY_REQUIRED if token not in text]
    for pattern, why in _TOPIC_LAYER_PATTERNS:
        if not re.search(pattern, text):
            out.append(why)
    for pattern, why in _TOPIC_LAYER_FORBIDDEN:
        if re.search(pattern, text):
            out.append(why)
    return out


# ---------------------------------------------------------------------------
# 观察者正文契约（⛔ 不认历史头注里的旧短语）
# ---------------------------------------------------------------------------

_VERIFIED_HOST_ABSENCE = re.compile(
    r'(?:未在真实宿主(?:验证|验收)|真实宿主[^\n。；]{0,80}?未验|仍未验|尚未验证)')

_OBSERVER_REQUIRED = (
    '同一真人回合', 'get_goal', 'create_goal', 'claim', 'recover',
    '不建 goal', '不 resume', 'identity.json', '预算真溢出', 'parentSession',
    '冷恢复', 'observerSession', 'source.kind=goal-observer',
)
_OBSERVER_PATTERNS = (
    (r'独立[^\n。；]{0,16}(?:续接|child|子会话)', '没写「独立的续接 child」'),
    (r'无工具[^\n。；]{0,12}(?:续接|child|子会话)', '没写续接 child 无工具'),
    (r'(?:续接同一|复用同一)[^\n。；]{0,16}(?:child|子会话)', '没写按专题复用同一 child / 子会话'),
    (r'(?:parkFor|park|挂起)', '没写暂停 / 解除只挂起（park）'),
    (r'只强校', '没写 native 层只强校 marker'),
    (r'prepare_admission', '没写准入层 prepare_admission()'),
    (r'check_decision', '没写事务内复核 check_decision()'),
    (r'conn=', '没写 check_decision 必填当前写事务连接'),
    (r'逐字', '没写完整 objective 逐字比较'),
)
_OBSERVER_FORBIDDEN = (
    (r'真实宿主[^\n。；]{0,10}(?:已验证|已验)', '把真实宿主未验写成已验'),
    (r'准入[^\n。；]{0,10}(?:未机械校验|尚未机械校验|未实现|尚未实现)',
     '把已实现的准入层写回未实现 / 未机械校验'),
    (r'native[^\n。；]{0,24}(?:已|会|能)[^\n。；]{0,8}(?:核|校验|比较)[^\n。；]{0,12}(?:DB 全文|专题库生成)',
     '把 native 层写成已核 DB 全文'),
)


def observer_body_violations(text: str) -> list[str]:
    """观察者文档正文断言（不含 HTML 头注）；返回违规列表（空列表=通过）。"""
    out = [f'观察者正文缺「{token}」' for token in _OBSERVER_REQUIRED if token not in text]
    for pattern, why in _OBSERVER_PATTERNS:
        if not re.search(pattern, text):
            out.append(why)
    for pattern, why in _OBSERVER_FORBIDDEN:
        if re.search(pattern, text):
            out.append(why)
    if not _VERIFIED_HOST_ABSENCE.search(text):
        out.append('没写真实宿主未验（⛔ 不许删掉或写成已验）')
    return out


# ---------------------------------------------------------------------------
# ① 生成物：真装一份分层工作区，只看装出来的根 AGENTS.md 与安装副本
# ---------------------------------------------------------------------------

class GeneratedWorkspaceGoalEntryTests(unittest.TestCase):
    """真的装一份分层工作区，核装出来的根 AGENTS.md。"""

    @classmethod
    def setUpClass(cls):
        from kernel.autoresearch.project_layout import initialize_layout

        cls.tmp = tempfile.TemporaryDirectory(prefix='r92_goal_entry_')
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.workspace = Path(cls.tmp.name) / 'workspace'
        initialize_layout(ROOT, cls.workspace)
        cls.text = (cls.workspace / 'AGENTS.md').read_text(encoding='utf-8')

    def test_installed_root_requires_get_goal_before_acting(self):
        """0 跳义务：动手前先 get_goal；无目标才 create，create 之后必须再 get 核对。"""
        self.assertIn('get_goal', self.text, '新装的 ws 根 AGENTS.md 没写先 get_goal 的义务')
        self.assertIn('create_goal', self.text, '新装的 ws 根 AGENTS.md 没写无目标时 create_goal')
        self.assertLess(self.text.index('get_goal'), self.text.index('create_goal'),
                        '新装的根入口先提 create_goal 再提 get_goal，顺序反了')
        self.assertGreaterEqual(self.text.count('get_goal'), 2,
                                '新装的根入口只有一次 get_goal：缺「create 之后再 get 核对」')
        self.assertRegex(self.text, r'create_goal[\s\S]{0,60}(随后|之后|再)[\s\S]{0,24}get_goal',
                         '新装的根入口没写「create_goal 之后用 get_goal 核对」')
        for token in ('沿用', '不重复', '前缀', 'disarmed', 'paused', 'resume'):
            self.assertIn(token, self.text, f'新装的根入口缺 `{token}` 语义')

    def test_installed_root_links_installed_complete_expectations(self):
        """直链必须落到**安装副本**的完整预期上；判据读安装副本的实际字节。"""
        targets = [target for _, target in markdown_links(self.text)
                   if target.endswith('framework_expectations.md')]
        self.assertTrue(targets, '新装的根入口没有链接完整行为预期（framework_expectations.md）')
        source_rows = numbered_rows(EXPECTATIONS.read_text(encoding='utf-8'))
        for target in targets:
            path = resolve_link(self.workspace, target)
            self.assertTrue(path.is_file(), f'完整预期链接指向不存在的文件：{target}')
            self.assertTrue(path.is_relative_to(self.workspace),
                            f'完整预期链接没落到安装副本（装出来是 {path}）：{target}')
            body = path.read_text(encoding='utf-8')
            for anchor in ('## 完整编号表', '| A1 |', '| A5 |', '| H1 |'):
                self.assertIn(anchor, body, f'链到的 {target} 不是完整预期正文（缺 {anchor}）')
            self.assertIn('resume 只在真人要求继续时执行', body, '链到的预期正文缺 A5 的 resume 边界')
            self.assertIn('前缀本身不证明插件已加载', body, '链到的预期正文缺 A2 的「前缀不证明已加载」')
            self.assertEqual(numbered_rows(body), source_rows,
                             f'安装副本的编号行与源模板不一致（不是完整预期正文）：{target}')

    def test_installed_root_does_not_copy_the_numbered_table(self):
        """入口直链完整预期，但⛔ 不把编号表搬进来（搬了就必然漂）。"""
        self.assertIn('## 接到持续任务', self.text, '新装的根入口没有目标初始化那段')
        block = self.text.split('## 接到持续任务', 1)[1].split('\n## ', 1)[0]
        self.assertTrue(any(target.endswith('framework_expectations.md')
                            for _, target in markdown_links(block)),
                        '目标初始化那段没有直接导航到完整行为预期')
        for marker in ('## 完整编号表', '| A1 |', '| A5 |', '| H1 |'):
            self.assertNotIn(marker, self.text, f'新装的根入口把完整预期正文抄了进来（{marker}）')

    def test_installed_root_local_links_resolve(self):
        """读取范围要可执行：装出来以后根入口的本地链接不能断。"""
        broken = [(label, target) for label, target in local_links(self.text)
                  if not resolve_link(self.workspace, target).exists()]
        self.assertEqual(broken, [], '新装的根入口有断链（读者按入口走会走进空处）：' + repr(broken))

    def test_installed_root_reports_unknown_observer_without_claiming_progress(self):
        """缺观察者 / 状态未知：写 unknown，继续已授权本地工作，不假称正在推进。"""
        for pattern, why in (
            (r'(?:unknown|未知)', '没写观察者缺失时明确写 unknown / 未知'),
            (r'继续已授权的本地工作', '没写缺观察者时继续已授权本地工作'),
            (r'不强制安装插件', '没写不强制安装插件'),
            (r'不改 profile', '没写不改 profile'),
            (r'前缀[\s\S]{0,20}目标状态[\s\S]{0,30}不证明观察者已加载',
             '把前缀或目标状态当成了观察者已加载的证据'),
        ):
            self.assertRegex(self.text, pattern, f'新装的根入口{why}')


# ---------------------------------------------------------------------------
# ② 入口文本契约（project/AGENTS.md 与 main_session.md）
# ---------------------------------------------------------------------------

class GoalEntryContractTests(unittest.TestCase):
    """入口文本契约（⛔ 不是真人行为测试；真人行为要另跑隔离根会话）。"""

    DOCS = (('project/AGENTS.md', ENTRY_TEMPLATE),
            ('kernel/instructions/main_session.md', MAIN_SESSION))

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
                self.assertIn('paused', text, f'{name} 没写 paused')
                self.assertRegex(text, r'(真人明确要求继续|真人要求续接|真人续接)',
                                 f'{name} 没写只有真人要求才 resume')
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
                self.assertRegex(
                    text,
                    r'(前缀[\s\S]{0,20}目标状态[\s\S]{0,30}不证明观察者已加载|前缀本身不证明插件已加载)',
                    f'{name} 把前缀或目标状态当成了观察者已加载的证据')

    def test_contract_topic_objective_prefix_and_capability_gap(self):
        """普通持续任务初始化 vs 专题接手：已知专题用 DB 生成的 objective + 逐字全角 marker。"""
        module = topic_admission_module()
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertEqual([], topic_entry_violations(text),
                                 f'{name} 的专题目标规范 / 分层校验未过')
                self.assertEqual([], entry_command_violations(text, module),
                                 f'{name} 把不存在 / 未安装的命令或假 API 写成可执行命令')

    def test_contract_h20_order_and_binding_entry_boundaries(self):
        """claim/recover 是真实入口，但⛔ 不是第一步；绑定入口⛔ 不建 goal、⛔ 不 resume。"""
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                self.assertIn('claim', text, f'{name} 没写 H20 的 claim 步骤')
                self.assertLess(text.index('get_goal'), text.index('claim'),
                                f'{name} 把 claim 写在 get_goal 之前（H20 顺序反了）')
                self.assertNotRegex(text, _CLAIM_ORDER_FORBIDDEN, f'{name} 把 claim 当成了第一步')
                self.assertRegex(text, r'(绑定入口|入口)[\s\S]{0,12}不建 goal',
                                 f'{name} 没写「绑定入口不建 goal」')
                self.assertRegex(text, r'(绑定入口|入口)[\s\S]{0,12}不 resume',
                                 f'{name} 没写「绑定入口不 resume」')
                self.assertIn('同一真人回合', text, f'{name} 没写四步同一真人回合')
                self.assertIn('schema1', text, f'{name} 没写公开 schema1 契约能力状态')
                self.assertIn('未部署', text, f'{name} 没写「未部署 / 工作区未升级」的现状')

    def test_contract_links_complete_expectations_not_only_observer_doc(self):
        for name, text in self._texts().items():
            with self.subTest(doc=name):
                targets = [target for _, target in markdown_links(text)]
                self.assertTrue(any(target.endswith('framework_expectations.md') for target in targets),
                                f'{name} 只指向操作文档，没直链完整行为预期')
        self.assertTrue(EXPECTATIONS.is_file(), '完整行为预期正文不见了')
        self.assertTrue(OBSERVER_DOC.is_file(), '观察者操作文档不见了')

    def test_contract_negative_controls(self):
        """反控制：把义务删掉 / 把顺序反转，同一判定必须报违规（否则上面的绿没有区分力）。"""
        text = ENTRY_TEMPLATE.read_text(encoding='utf-8')
        self.assertEqual([], topic_entry_violations(text), '正控制：入口模板本身应通过分层校验')
        self.assertTrue(topic_entry_violations(text + '\n准入尚未实现。'),
                        '反控制失败：把已实现的准入层写回「尚未实现」仍通过')
        self.assertTrue(topic_entry_violations(
            text + '\nnative 校验已核 DB 全文并与完整 objective 逐字比较。'),
            '反控制失败：把 native 层写成已核 DB 全文仍通过')
        self.assertTrue(observer_body_violations(
            markdown_body('<!-- 独立、无工具的续接 child；尚未验证 -->\n')),
            '反控制失败：历史头注里的旧短语被当成了正文要求')


# ---------------------------------------------------------------------------
# ③ 观察者正文与模块边界（⛔ NOT 真实宿主验收）
# ---------------------------------------------------------------------------

class ObserverDocBoundaryTests(unittest.TestCase):
    """docs/dsh-goal-observer.md 的正文是否写清续接边界，且没把未验写成已验。"""

    @classmethod
    def setUpClass(cls):
        cls.raw = OBSERVER_DOC.read_text(encoding='utf-8')
        cls.body = markdown_body(cls.raw)

    def test_body_has_no_html_comment_left(self):
        self.assertNotIn('<!--', self.body, '正文里仍留有 HTML 注释：头注不能当成要求正文')

    def test_body_states_no_tool_child_identity_park_and_parent_boundary(self):
        self.assertEqual([], observer_body_violations(self.body),
                         '观察者文档正文断言未过（⛔ 不许靠历史头注里的旧短语）')

    def test_negative_controls(self):
        """反控制：删掉 / 改写关键边界，同一判定必须报违规。"""
        self.assertTrue(observer_body_violations(markdown_body(
            '<!-- 独立、无工具的续接 child；identity.json；尚未验证；真实宿主未验 -->\n')),
            '反控制失败：历史头注里的旧短语被当成了正文要求')
        self.assertTrue(observer_body_violations(
            _VERIFIED_HOST_ABSENCE.sub('真实宿主已验证', self.body)),
            '反控制失败：删掉 / 改写「真实宿主未验」仍通过')
        self.assertTrue(observer_body_violations(self.body.replace('无工具', '')),
                        '反控制失败：删掉「无工具」仍通过')
        self.assertTrue(observer_body_violations(self.body + '\n准入尚未实现。'),
                        '反控制失败：把已实现的准入层写回「未实现」仍通过')

    def test_referenced_modules_exist(self):
        """文档提到的实现文件必须真实存在（⛔ 不许引用不存在的产品）。"""
        for relative in ('kernel/hosts/dsh/plugins/goal-observer/index.mjs',
                         'kernel/adapters/dsh-source/dsh-goal-observer/continuable-observer.mjs',
                         'kernel/autoresearch/topic_objective.py',
                         'kernel/autoresearch/topic_admission.py'):
            path = ROOT / relative
            self.assertTrue(path.is_file(), f'观察者文档引用的模块不存在：{relative}')
            self.assertIn(Path(relative).name, self.raw,
                          f'观察者文档没写出真实文件名 {Path(relative).name}')


if __name__ == '__main__':
    unittest.main(verbosity=2)
