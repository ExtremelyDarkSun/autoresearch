# LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本使用可移植路径或合成标识。
# GENERATED-BY: DSH subagent（native-engine-round9 有界本地移植，2026-12-07 01:48 +08:00；本轮 Get-Date 实测）
# LAST-EDIT: 2026-12-07 01:59 +08:00（**只改文件头时间戳，判据一行未动**；时间取自 `Get-Date` 实测）。
#            首版 01:48 +08:00。从原仓库 `AutoDL实验/框架/code/runtime/native_goal_evidence.py`
#            （923 行）窄搬**判据本体**到公开内核：纯事件函数、常量、`_verify_events`、
#            `NativeGoalEvidence` / `verify_native_goal` / `recheck_native_goal` 逐字同构；
#            只换掉「日志从哪来」（原 `_load_gate` 动态加载原仓库 gate_reading.py ⇒ 本仓库
#            `kernel/autoresearch/host_evidence.py` 的 `DSHHost._decode`）与「证据根从哪来」
#            （原 `DSH_HOME` ⇒ `DSHHost()` 默认可信根），并补「匹配路径 resolve 后必须在
#            sessions 根内」这一条。判据一处未放宽。
# PURPOSE: 从当前会话的宿主持久日志里核验「刚完成的原生 get_goal 返回」——精确唯一日志、
#          当前 open turn、最新 goal call 的完整 call/result 配对、goal/change 快照与返回瞬间
#          active+armed；同时核验当前同步 shell 调用边界，防止旧 witness 被重复使用。
#          ⛔ 只读日志；⛔ 不调 SDK/HTTP/goal API；⛔ 不 claim；⛔ 不造 AdmissionProof；
#          ⛔ 不写 SQLite；⛔ 不部署/安装/改 profile。**本轮测试不读真实 `~/.dsh`**（只用临时
#          可信根替身）；生产核验会**只读**默认可信根下的会话日志，且本模块**尚未接线**
#          （没有入口/profile/安装模板调用它，也没有 `__main__`/CLI）。
# ORIGIN: 原仓库（`example-workspace` 工作树的 `AutoDL实验`）里的
#          `框架/code/runtime/native_goal_evidence.py`，923 行 / 41694 bytes /
#          sha256 `9D7FE1D5C6C9F516CA4308C0D8793BC777473DBCFD0D157770FE699164E50251`
#          （本轮 `read_bytes` 实测，与 round8 mapping 记录一致，无源漂移）
#          = 全部判据来源；其测试 `test_native_goal_evidence.py` 388 行 /
#          sha256 `05012C04C9D0710C26E6FB974BE1142939F1C87A334E65E6C7FECBADA4D266CA`
#          = fixture 形状来源。语义验收来自 `框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md`
#          H1（L492）与 H20（L523）。解码/可信根复用本仓库既有
#          `kernel/autoresearch/host_evidence.py` 的 `DSHHost._decode` 与 `DSHHost()`
#          默认可信根（`~/.dsh`），⛔ 不动态加载原仓库脚本。
# CUMULATIVE-DELTA: 首版移植。逐字复用（AST 同构）的部分：全部模块常量、`NativeGoalError`、
#          `_canonical`/`_now_ms`/`_now_iso`/`_session_key`/`_normalize_session`/`_marker_for`/
#          `_fail`、全部纯事件函数（`_data`…`_check_reloads`）、`_verify_events`、
#          `load_events`、`NativeGoalEvidence`、`_EVIDENCE_SENTINEL`、`verify_native_goal`、
#          `recheck_native_goal`。**改变的只有 4 个函数 + 1 个新增私有工厂**：
#          ①`_sessions_root`：根从「`DSH_HOME` 或 `~/.dsh`」改为 `_host().root`（不采信
#          `DSH_HOME`；沿用 host_evidence 的既有公共 adapter 政策：工作区记录不能自选证据根）；
#          ②`resolve_unique_log`：唯一性判据不变，**新增**「匹配文件 `resolve()` 后必须仍在
#          可信 `sessions` 根内」，越界 ⇒ `native-goal-unavailable`，⛔ 不静默跳过、不改挑；
#          ③`_load_gate` **删除**（原实现按调用方 `repo_root` 动态 exec 原仓库
#          `框架/code/gates/gate_reading.py` 再调其 `decode_log()` —— 公开内核拒绝「从调用方给的
#          仓库路径取解码器」这种信任放大）；④`_decode_log`：改为 `_host()._decode(path)` 返回
#          **raw rows**（`repo_root` 参数保留只为调用形状/记录字段，解码不再用它）；
#          ⑤`_load_events_once`：只把「逐行 `json.loads(text)`」换成「遍历 raw rows」，其余
#          header 唯一 / 整数 seq / 同 seq 副本必须逐字一致 / 排序 / 非空 / header 作 seq=-1
#          的判据**逐字不变**；⑥新增 `_host()` 私有工厂（生产 `DSHHost()`；测试替身注入点）。
#          AST 逐函数对比与理由见 `.local/ws-behavior-acceptance/native-engine-round9/mapping.json`。
#          ⛔ 本模块仍未接线；真实宿主日志上的行为**未验收**。

"""原生 goal 观察证据（公开内核移植版）。

来源与能力
==========
判据本体逐字来自原仓库 runtime 的 `native_goal_evidence.py`（923 行）：常量、纯事件函数、
`_verify_events`、`NativeGoalEvidence`、`verify_native_goal`、`recheck_native_goal` 全部保持
AST 同构。它判的是：

✅ 目标 session 的**唯一**日志文件（完整 uuid v4 归一后**恰好一份** `session.v4.jsonl.zstd`，
    ⛔ 不按 mtime / 最高版本 / 首个匹配挑选）；当前 open turn；当前 turn 内**最新** goal call
    必须是 `get_goal`，且存在配对成功完整 result；调用/结果按 `callId`、`turn`、`step`、
    `source.kind='tool'` 精确配对；结果文本是单个 JSON；`goal` 与 `activation` 字段合法；
    与最新 `goal/change` 的 id/revision/phase 一致；returned activation=armed、phase=active、
    剩余轮次 >0、objective 以 `[观察者] 专题：<topic>。` 开头；witness 之后只有**当前这一条
    未完成的同步 shell tool/call**（且其参数里带当前 Python 入口）；result time 在 120s TTL 内。

❌ 不判
======
宿主内存当前是否仍 armed；`agent/created` / `disarm` 这类只改内存、不落 `goal/change` 的事件；
同回合 get→create→get→claim 四步是否真的按序做完（本模块**不代创建 goal、不 resume、不签发
admission proof**、不核 DB 成员资格、不核 objective 正文是否真来自 DB）；也⛔ 不防本机同权限者
主动篡改环境、日志、源码或数据库（nonce/argv 不是凭据）。

信任边界与与原实现的三处差异
============================
1. **证据根**：原实现 `_sessions_root()` 在 `DSH_HOME` 非空时采信它，等于让**环境变量**选择
   证据根。本移植改用 `DSHHost().root`（`~/.dsh`，管理员可在构造时换根），**完全不看
   `DSH_HOME`**；这是 `host_evidence.py` 既有的公共 adapter 政策（工作区记录不能自选证据根）。
   代价：本模块不再支持「把证据放在 `$DSH_HOME` 指到别处」的用法；`DSH_SESSION_ID` 环境变量
   仍是身份自锚（照原实现校验），只是它不再能把证据根搬走。
2. **解码器**：原实现 `_load_gate(repo_root)` 按调用方传的 `repo_root` 去 exec 原仓库
   `gate_reading.py` 再调它的 `decode_log()`。移植版删除该函数，改用本仓库既有的
   `DSHHost._decode(path)`（Node 解压真实 zstd 日志，或用注入 decoder 的测试替身），它返回
   **raw rows**；raw rows 再交回原 `_load_events_once` 的同一套 normalizer 校验，判据不减。
3. **路径逃逸**：`resolve_unique_log()` 在原有「完整 uuid 恰好一份」之上，新增「匹配到的
   文件 `resolve()` 后必须仍在可信 `sessions` 根内」；越出根 ⇒
   `native-goal-unavailable` 直接拒，⛔ 不放宽歧义。完整 uuid 唯一性判据本身未改。

信任根不是「已经证明安全」：它只说明证据读自管理员给的那个本机目录。本模块**未**接进任何
入口 / profile / 安装模板 / Node adapter（没有 `__main__`，没有 CLI 参数），真实宿主日志上的
行为**未验收**；本轮验收只有合成事件 + 临时可信根。

为什么 witness 必须是「当前这条未完成的同步 shell、且参数含当前程序入口」
======================================================================
`get_goal` 的返回是**过去某刻**的观察。只有把「我现在这条同步 shell 调用」钉成 witness 之后的
**唯一**未完成边界，才能证明「拿这份观察去做下一步动作」发生在同一条未被打断的调用链上：
旧 witness 被复用、中间插了别的 tool result、中间发生 turn 结束 / resume reload / goal/change /
新的真人输入，都必须拒绝。而 shell 参数里必须出现当前 Python 入口（`__main__.__file__` /
`sys.argv[0]`），是为了排除「别人（后台任务、并发子会话、另一支脚本）拿着我的观察去用」：
参数对不上就不是本程序这一条调用。⛔ 这**不**证明调用者诚实，也⛔ 不阻止将来超时/异步完成。

为什么必须先 `get_goal`、缺则「人类回合 create → 再 get」
=======================================================
判据只接受**返回瞬间** `activation=armed` 且 `phase=active` 的观察，并且要求当前 turn 里
**最新**一条 goal call 就是 `get_goal`（先 update/create 再拿旧 get 成功一律
`native-goal-changed`）。所以顺序只能是：`get_goal` →（若返回 `{"goal":null}`）由**真人回合**
里 `create_goal`（objective 由 DB 生成 marker）→ **再次** `get_goal` → 紧接同步 `claim`。
本模块**不代创建 goal**（那等于伪造真人来源）、**不 resume**（`disarmed` 只判
`goal-disarmed`），也**不证明**这四步完整做成 —— 它只证明「这一次同步调用前面有一次合法的
原生 get_goal 返回」。真人创建限制由宿主 `create_goal` 执行，不在本模块内。
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from .host_evidence import DSHHost

SESSION_RE = re.compile(
    r'^(?:session-)?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-'
    r'[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$')
TOPIC_RE = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$')
MARKER_PREFIX = '[观察者] '
MARKER_TOPIC = '专题：'
MARKER_SUFFIX = '。'
TTL_SECONDS = 120.0
TTL_MS = int(TTL_SECONDS * 1000)
MAX_CALL_RESULT_MS = 60_000
#: host event time 实测可比本机 now 快 14s；允许 30s 未来偏差，但 TTL 仍按 wall clock。
FUTURE_SKEW_MS = 30_000
#: reload 事件这些 reason 使旧 witness 失效（series/initial 不失效）。
RESUME_REASONS = frozenset(('resume', 'turnend', 'turn-end', 'turn_end'))
GOAL_NAMES = frozenset(('get_goal', 'create_goal', 'update_goal'))
#: DSH 的同步 shell 工具名（不解析 command 内容；未知工具名 ⇒ 没有边界）。
SHELL_TOOLS = frozenset(('pwsh', 'powershell', 'bash', 'sh', 'zsh', 'cmd', 'shell'))
GOAL_FIELDS = ('id', 'revision', 'objective', 'phase', 'roundsStarted',
               'maxGoalRounds', 'blockedReason')


class NativeGoalError(RuntimeError):
    """原生证据拒绝；topic_admission 会转成 AdmissionDenied。"""

    def __init__(self, code, reason, *, detail=None):
        super().__init__(f'{code}: {reason}')
        self.code = code
        self.reason = reason
        self.detail = detail

    def as_dict(self):
        out = {'ok': False, 'code': self.code, 'reason': self.reason}
        if self.detail is not None:
            out['detail'] = self.detail
        return out


def _canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True,
                      separators=(',', ':'), allow_nan=False)


def _now_ms():
    return int(time.time() * 1000)


def _now_iso(ms=None):
    stamp = _now_ms() if ms is None else int(ms)
    return datetime.fromtimestamp(stamp / 1000.0, tz=timezone.utc).isoformat(
        timespec='milliseconds')


def _session_key(value):
    if not isinstance(value, str):
        return ''
    text = value.strip()
    if text[:8].lower() == 'session-':
        text = text[8:]
    return text.lower()


def _normalize_session(value, *, field='session'):
    if not isinstance(value, str) or not value.strip():
        raise NativeGoalError('session-missing', f'{field} 必须是非空完整 uuid')
    match = SESSION_RE.match(value.strip())
    if match is None:
        raise NativeGoalError(
            'session-invalid', f'{field} 不是完整 uuid（可带 session- 前缀）：{value!r}')
    return match.group(1)


def _marker_for(topic):
    return f'{MARKER_PREFIX}{MARKER_TOPIC}{topic}{MARKER_SUFFIX}'


def _fail(code, reason, *, detail=None):
    raise NativeGoalError(code, reason, detail=detail)


# --------------------------------------------------------------------------- 日志定位


def _host():
    """私有 host 工厂：生产 = `DSHHost()`（默认可信根 `~/.dsh`）；测试可注入临时根替身。

    ⛔ 生产路径不接受调用方传 root / decoder / log_path：证据根与解码器都不由「要证明自己的
    那一方」选择（同 `host_evidence.py` 的既有政策）。这里**不读** `DSH_HOME`。
    """
    return DSHHost()


def _sessions_root():
    """可信证据根下的 `sessions`：`DSHHost()` 的默认 root，⛔ 不看 `DSH_HOME`。

    原实现 `_sessions_root()` 在 `DSH_HOME` 非空时采信它 ⇒ 环境变量能搬走整个证据根。
    本移植沿用 `host_evidence.DSHHost` 的默认根（`~/.dsh`，管理员可在构造时换根），
    并把「解不了/根不存在」保持为原实现的失败码。
    """
    return (_host().root / 'sessions').resolve()


def resolve_unique_log(session):
    """完整 uuid 归一后必须恰好一份 `session.v4.jsonl.zstd`；⛔ 不接受首个/mtime。"""
    target = _session_key(_normalize_session(session))
    root = _sessions_root()
    if not root.is_dir():
        _fail('native-goal-unavailable', f'DSH 会话根不存在：{root}')
    matches = []
    for path in root.rglob('session.v4.jsonl.zstd'):
        try:
            name = path.parent.name
        except OSError:
            continue
        if _session_key(name) == target:
            resolved = path.resolve()
            # 移植新增：匹配到的文件 resolve 后必须仍在可信 sessions 根内。
            # ⛔ 符号链接/junction 指向根外即拒，不静默跳过、不改挑另一份。
            if not resolved.is_relative_to(root):
                _fail('native-goal-unavailable',
                      f'匹配到的会话日志越出可信 sessions 根：{resolved}（根：{root}）')
            matches.append(resolved)
    # 去重同一路径；两个目录（裸 uuid / session-<uuid>）仍算两份。
    matches = sorted(set(matches), key=lambda p: str(p))
    if not matches:
        _fail('native-goal-unavailable',
              f'没有与完整会话 {target} 匹配的日志目录（根：{root}）')
    if len(matches) > 1:
        _fail(
            'native-goal-session-ambiguous',
            f'完整会话 {target} 归一后有 {len(matches)} 份日志：'
            + ' · '.join(str(p) for p in matches)
            + '（⛔ 不按 mtime 选最新，也不拿首个匹配）')
    return matches[0]


def _decode_log(path, repo_root=None):
    """解码适配：`DSHHost._decode` 返回 **raw rows**，交回本模块原 normalizer。

    原实现按 `repo_root` 动态 exec 原仓库 `gate_reading.py` 并调其 `decode_log()` 拿文本；
    移植版删掉那条对原仓库的依赖（调用方给的仓库路径不该决定解码器），改用本仓库既有的
    `DSHHost._decode`（真实日志走 Node 解压；测试用注入 decoder）。它给的是 rows 列表，
    所以 `_load_events_once` 直接遍历 rows，header 唯一/整数 seq/同 seq 副本必须一致/
    排序/非空这些判据一条不减。`repo_root` 仅为保持调用形状与记录字段，解码不再用它。
    """
    try:
        return _host()._decode(Path(path))
    except NativeGoalError:
        raise
    except BaseException as exc:  # noqa: BLE001
        _fail('native-goal-unavailable', f'会话日志解不开：{path}（{type(exc).__name__}: {exc}）')


def _load_events_once(log_path, repo_root):
    rows = _decode_log(log_path, repo_root)
    if not isinstance(rows, list):
        _fail('native-goal-unavailable',
              f'解码结果不是事件列表（{log_path}）：{type(rows).__name__}')
    events = []
    by_seq = {}
    header = None
    for obj in rows:
        if not isinstance(obj, dict):
            _fail('native-goal-unavailable', '会话日志事件不是对象')
        if obj.get('type') == 'session':
            # 真实日志首行是 session header（无 seq）；只允许一份。
            if header is not None:
                _fail('native-goal-unavailable', '会话日志有多个 session header')
            header = obj
            continue
        seq = obj.get('seq')
        if type(seq) is not int:
            _fail('native-goal-unavailable', f'事件缺整数 seq：{obj!r:.200}')
        encoded = _canonical(obj)
        if seq in by_seq:
            if by_seq[seq] != encoded:
                _fail(
                    'native-goal-ambiguous-result',
                    f'同一 seq={seq} 出现不同事件副本：⛔ 不挑一个')
            continue
        by_seq[seq] = encoded
        events.append(obj)
    if header is None:
        _fail('native-goal-unavailable', '会话日志缺 session header')
    events.sort(key=lambda e: e.get('seq') or 0)
    if not events:
        _fail('native-goal-unavailable', '会话日志没有事件')
    # 把 header 作为 seq=-1 的只读事件保留在列表头，便于统一核 header.id。
    return [{'type': 'session', 'seq': -1, 'data': header}] + events


def load_events(log_path, repo_root):
    """read-only，有限重试（异步 flush 的尾半行/暂不可读）；⛔ 不循环挂住。"""
    last = None
    for attempt in range(3):
        try:
            return _load_events_once(log_path, repo_root)
        except NativeGoalError as exc:
            last = exc
            if exc.code != 'native-goal-unavailable':
                raise
            if attempt < 2:
                time.sleep(0.08)
    raise last


# --------------------------------------------------------------------------- 事件工具


def _data(event):
    value = event.get('data')
    return value if isinstance(value, dict) else {}


def _session_header(events):
    for event in events:
        if event.get('type') == 'session' and isinstance(event.get('data'), dict):
            return event['data']
    _fail('native-goal-unavailable', '会话日志缺 session header')



def _event_name(event):
    name = _data(event).get('name')
    return name if isinstance(name, str) else ''


def _call_id(event):
    data = _data(event)
    value = data.get('callId')
    if isinstance(value, str) and value:
        return value
    return ''


def _result_call_ids(event):
    data = _data(event)
    message = data.get('message') or {}
    if not isinstance(message, dict):
        return set()
    source = message.get('source') or {}
    values = [message.get('toolCallId'), data.get('toolCallId')]
    if isinstance(source, dict):
        values.append(source.get('callId'))
    return {value for value in values if isinstance(value, str) and value}


def _result_call_id(event):
    ids = _result_call_ids(event)
    return next(iter(ids)) if len(ids) == 1 else ''


def _result_is_error(event):
    data = _data(event)
    if data.get('error') is not None:
        return True
    message = data.get('message') or {}
    return not (isinstance(message, dict) and message.get('isError') is False)


def _result_texts(event):
    message = _data(event).get('message') or {}
    if not isinstance(message, dict):
        return []
    content = message.get('content')
    if not isinstance(content, list):
        return []
    return [item for item in content if isinstance(item, dict)]


def _current_turn(events):
    starts = [e for e in events if e.get('type') == 'turn/start']
    if not starts:
        _fail('native-goal-verification-required', '日志里没有 turn/start（没有当前回合）')
    last = max(starts, key=lambda e: e.get('seq') or 0)
    data = _data(last)
    turn = data.get('turn')
    if type(turn) is not int:
        _fail('native-goal-verification-required', 'turn/start 缺整数 turn')
    later_end = [
        e for e in events
        if e.get('type') == 'turn/end'
        and (_data(e).get('turn') == turn)
        and (e.get('seq') or 0) > (last.get('seq') or 0)
    ]
    if later_end:
        _fail('native-goal-verification-required',
              f'turn {turn} 已经结束，没有当前 open turn')
    return turn, last.get('seq') or 0


def _goal_events(events, current_turn, open_seq):
    goal_calls = {
        _call_id(e): e for e in events
        if e.get('type') == 'tool/call'
        and _event_name(e) in GOAL_NAMES
        and (_data(e).get('turn') == current_turn)
        and (e.get('seq') or 0) > open_seq
        and _call_id(e)
    }
    results = [
        e for e in events
        if e.get('type') == 'tool/result'
        and bool(_result_call_ids(e) & set(goal_calls))
        and (e.get('seq') or 0) > open_seq
    ]
    changes = [
        e for e in events
        if e.get('type') == 'goal/change' and (e.get('seq') or 0) > open_seq
    ]
    all_events = list(goal_calls.values()) + results + changes
    return goal_calls, results, changes, all_events


def _result_state(event, call, current_turn):
    """返回 ('complete', payload, text) / ('error', reason) / ('invalid', reason)。"""
    if event.get('type') != 'tool/result':
        return 'invalid', '不是 tool/result'
    call_id = _call_id(call)
    if _result_call_id(event) != call_id:
        return 'error', 'result 的 callId 与 call 不一致'
    data = _data(event)
    message = data.get('message') or {}
    if not isinstance(message, dict):
        return 'error', 'result 缺 message 对象'
    if message.get('isError') is not False or data.get('error') is not None:
        return 'error', 'result 是 error'
    source = message.get('source') or {}
    if not isinstance(source, dict) or source.get('kind') != 'tool' or source.get('callId') != call_id:
        return 'error', 'result 的 source 不是该 tool call'
    if _data(event).get('turn') != current_turn or _data(call).get('turn') != current_turn:
        return 'error', 'result/call 不在当前 turn'
    if _data(event).get('step') != _data(call).get('step'):
        return 'error', 'result step 与 call 不一致'
    content = _result_texts(event)
    if len(content) != 1 or content[0].get('type') != 'text' or not isinstance(content[0].get('text'), str):
        return 'invalid', 'result content 不是单个 text part'
    text = content[0]['text']
    if not text.strip():
        return 'invalid', 'result 文本为空'
    try:
        payload = json.loads(text)
    except ValueError:
        return 'invalid', 'result 文本不是完整 JSON（可能被截断/摘要）'
    if not isinstance(payload, dict):
        return 'invalid', 'result JSON 不是对象'
    call_time = call.get('time')
    result_time = event.get('time')
    if type(call_time) is not int or type(result_time) is not int:
        return 'invalid', 'call/result 缺整数 time'
    if (event.get('seq') or 0) <= (call.get('seq') or 0):
        return 'invalid', 'result seq 不晚于 call seq'
    if result_time < call_time or result_time - call_time > MAX_CALL_RESULT_MS:
        return 'invalid', 'result 时间与 call 不连续'
    return 'complete', payload, text


def _validate_goal_payload(payload, topic):
    """校验 `{"goal":{...},"activation":"..."}`；返回 (goal|None, activation)。"""
    if not isinstance(payload, dict):
        raise NativeGoalError('native-goal-schema-invalid', 'get_goal JSON 不是对象')
    unknown = set(payload) - {'goal', 'activation'}
    if unknown:
        raise NativeGoalError('native-goal-schema-invalid',
                              f'get_goal JSON 有未知顶层字段：{sorted(unknown)}')
    if 'goal' not in payload:
        raise NativeGoalError('native-goal-schema-invalid', 'get_goal JSON 缺 goal')
    goal = payload.get('goal')
    if goal is None:
        return None, payload.get('activation')
    if not isinstance(goal, dict):
        raise NativeGoalError('native-goal-schema-invalid', 'goal 不是对象')
    unknown = set(goal) - set(GOAL_FIELDS)
    if unknown:
        raise NativeGoalError('native-goal-schema-invalid',
                              f'goal 有未知字段：{sorted(unknown)}')
    goal_id = goal.get('id')
    revision = goal.get('revision')
    objective = goal.get('objective')
    phase = goal.get('phase')
    started = goal.get('roundsStarted')
    limit = goal.get('maxGoalRounds')
    if not isinstance(goal_id, str) or not goal_id.strip():
        raise NativeGoalError('native-goal-schema-invalid', 'goal.id 必须非空字符串')
    if type(revision) is not int or revision < 1:
        raise NativeGoalError('native-goal-schema-invalid', 'goal.revision 必须是正整数')
    if not isinstance(objective, str):
        raise NativeGoalError('native-goal-schema-invalid', 'goal.objective 必须是字符串')
    if not isinstance(phase, str):
        raise NativeGoalError('native-goal-schema-invalid', 'goal.phase 必须是字符串')
    if type(started) is not int or started < 0:
        raise NativeGoalError('native-goal-schema-invalid', 'goal.roundsStarted 必须非负整数')
    if type(limit) is not int or limit <= 0:
        raise NativeGoalError('native-goal-schema-invalid', 'goal.maxGoalRounds 必须正整数')
    activation = payload.get('activation')
    if not isinstance(activation, str):
        raise NativeGoalError('native-goal-schema-invalid', 'activation 必须是字符串')
    return goal, activation


def _select_latest_result(call, results, current_turn):
    complete = []
    errors = []
    for event in results:
        if _result_call_id(event) != _call_id(call):
            continue
        state, *rest = _result_state(event, call, current_turn)
        if state == 'complete':
            complete.append((event, rest[0], rest[1]))
        elif state == 'error':
            errors.append((event, rest[0]))
    if complete:
        if errors:
            raise NativeGoalError(
                'native-goal-ambiguous-result',
                '同一 get_goal callId 同时有完整 success 和 error result：⛔ 冲突拒绝')
        # 同 callId 的多份压缩副本：只用于一致性校验；observation 用**最早**完整原件，
        # ⛔ 不让后复制刷新 TTL/边界。
        digests = {hashlib.sha256(t.encode('utf-8')).hexdigest() for _e, _p, t in complete}
        if len(digests) > 1:
            raise NativeGoalError(
                'native-goal-ambiguous-result',
                '同一 get_goal callId 有内容不同的完整 result 副本：⛔ 不挑')
        return min(complete, key=lambda item: item[0].get('seq') or 0)
    if errors:
        raise NativeGoalError(
            'native-goal-verification-required',
            'get_goal result 是失败/错误；⛔ 不回退到更早成功')
    raise NativeGoalError(
        'native-goal-verification-required',
        '当前 turn 的 get_goal call 没有完整 result')


def _check_goal_snapshot(events, result_seq, goal):
    changes = [
        e for e in events
        if e.get('type') == 'goal/change' and (e.get('seq') or 0) <= result_seq
    ]
    if not changes:
        return
    latest = max(changes, key=lambda e: e.get('seq') or 0)
    snapshot = _data(latest).get('goal')
    if not isinstance(snapshot, dict):
        raise NativeGoalError('native-goal-changed', '最新 goal/change 缺 goal 快照')
    if snapshot.get('id') != goal.get('id'):
        raise NativeGoalError('native-goal-changed',
                              'get_goal 结果与最新 goal/change 的 id 不一致')
    if snapshot.get('revision') != goal.get('revision'):
        raise NativeGoalError('native-goal-changed',
                              'get_goal 结果与最新 goal/change 的 revision 不一致')
    if snapshot.get('phase') != goal.get('phase'):
        raise NativeGoalError('native-goal-changed',
                              'get_goal 结果与最新 goal/change 的 phase 不一致')
    if isinstance(snapshot.get('objective'), str) and \
            snapshot.get('objective') != goal.get('objective'):
        raise NativeGoalError('native-goal-changed',
                              'get_goal 结果与最新 goal/change 的 objective 不一致')
    if type(snapshot.get('maxGoalRounds')) is int and \
            snapshot.get('maxGoalRounds') != goal.get('maxGoalRounds'):
        raise NativeGoalError('native-goal-changed',
                              'get_goal 结果与最新 goal/change 的 maxGoalRounds 不一致')


def _check_goal_round(events, open_seq, goal):
    rounds = [
        e for e in events
        if e.get('type') == 'user/message'
        and (e.get('seq') or 0) > open_seq
        and isinstance(_data(e).get('source'), dict)
        and _data(e)['source'].get('kind') == 'goal'
    ]
    if not rounds:
        return
    source = _data(max(rounds, key=lambda e: e.get('seq') or 0))['source']
    if source.get('goalId') != goal.get('id'):
        raise NativeGoalError('native-goal-changed', '当前 goal 回合的 goalId 与结果不一致')
    if source.get('revision') != goal.get('revision'):
        raise NativeGoalError('native-goal-changed', '当前 goal 回合的 revision 与结果不一致')
    if source.get('round') != goal.get('roundsStarted'):
        raise NativeGoalError('native-goal-changed', '当前 goal 回合的 round 与结果不一致')


def _shell_command(shell):
    args = _data(shell).get('arguments')
    try:
        parsed = json.loads(args) if isinstance(args, str) else args
    except ValueError:
        return ''
    if not isinstance(parsed, dict):
        return ''
    command = parsed.get('command')
    return command if isinstance(command, str) else ''


def _current_entry_tokens():
    tokens = set()
    main = sys.modules.get('__main__')
    if main is not None:
        file = getattr(main, '__file__', None)
        if isinstance(file, str) and file:
            tokens.add(file)
            tokens.add(Path(file).name)
    if sys.argv and isinstance(sys.argv[0], str) and sys.argv[0]:
        tokens.add(sys.argv[0])
        tokens.add(Path(sys.argv[0]).name)
    return {t for t in tokens if t and t not in ('-c', '<stdin>', 'python', 'python.exe')}


def _shell_matches_current_program(shell):
    command = _shell_command(shell).lower()
    if not command:
        return False
    tokens = _current_entry_tokens()
    if not tokens:
        return False
    return any(token.lower() in command for token in tokens)


def _shell_run_in_background(shell):
    args = _data(shell).get('arguments')
    try:
        parsed = json.loads(args) if isinstance(args, str) else args
    except ValueError:
        return False
    return isinstance(parsed, dict) and parsed.get('run_in_background') is True


def _current_shell(events, result_seq, current_turn, *, witness_call_id, witness_step):
    """witness 之后只允许当前这一条未完成同步 shell tool/call。"""
    later = [e for e in events if (e.get('seq') or 0) > result_seq]
    shell_calls = []
    for event in later:
        etype = event.get('type')
        data = _data(event)
        if etype == 'tool/call':
            if _event_name(event) in GOAL_NAMES:
                raise NativeGoalError('native-goal-changed',
                                      'witness 之后出现 goal tool call')
            call_id = _call_id(event)
            if not call_id:
                raise NativeGoalError('native-goal-verification-required',
                                      'witness 后 shell call 缺 callId')
            if any(_result_call_id(x) == call_id for x in events):
                raise NativeGoalError('native-goal-verification-required',
                                      'witness 后的 shell call 已经完成，没有当前未完成边界')
            if (_event_name(event) not in SHELL_TOOLS
                    or data.get('turn') != current_turn
                    or data.get('step', -1) <= witness_step):
                raise NativeGoalError(
                    'native-goal-replay-without-native-call',
                    'witness 之后出现非当前同步 shell（或 step 不晚于 witness）的 tool/call')
            if not _shell_matches_current_program(event):
                raise NativeGoalError(
                    'native-goal-replay-without-native-call',
                    '当前 shell 的 args 不含当前 Python entry：'
                    '⛔ 拒绝 background/workflow/subagent 的当前调用')
            if _shell_run_in_background(event):
                raise NativeGoalError(
                    'native-goal-verification-required',
                    '显式 run_in_background=True 的 shell 不能作为当前同步边界；'
                    '不声称能阻止将来超时/异步完成')
            shell_calls.append(event)
        elif etype == 'tool/result':
            cid = _result_call_id(event)
            if cid != witness_call_id:
                raise NativeGoalError(
                    'native-goal-replay-without-native-call',
                    'witness 之后出现其他 tool/result：当前边界只能是未完成的同步 shell')
            if _result_is_error(event):
                raise NativeGoalError('native-goal-changed',
                                      'witness 之后同一 get_goal 出现 error result')
            # 同一 callId 的压缩/截断副本不贡献新证据，也不阻断边界。
            continue
        elif etype == 'turn/start' or etype == 'turn/end':
            raise NativeGoalError('native-goal-changed',
                                  f'witness 之后出现 {etype}：旧 witness 失效')
        elif etype == 'goal/change':
            raise NativeGoalError('native-goal-changed',
                                  'witness 之后出现 goal/change：旧 witness 失效')
        elif etype == 'user/message':
            source = data.get('source') if isinstance(data.get('source'), dict) else {}
            if source.get('kind') == 'user':
                raise NativeGoalError('native-goal-changed',
                                      'witness 之后出现新的直接人类 user 输入：旧 witness 失效')
            # agent/subagent 通知不是新的人类输入，不使 witness 过期。
            continue
        elif etype == 'agent/inbox/spliced':
            inserted = data.get('inserted')
            if any(isinstance(item, dict)
                   and isinstance(item.get('source'), dict)
                   and item['source'].get('kind') == 'user'
                   for item in (inserted or [])):
                raise NativeGoalError('native-goal-changed',
                                      'witness 之后出现注入的人类 user 输入')
            continue
        elif etype == 'request/header':
            if data.get('reason') in RESUME_REASONS:
                raise NativeGoalError('native-goal-changed',
                                      'witness 之后发生 resume/turnend reload：旧 witness 失效')
            continue
        elif etype == 'session/end-seed':
            raise NativeGoalError('native-goal-changed',
                                  'witness 之后出现 session/end-seed：旧 witness 失效')
        elif etype == 'assistant/message':
            continue
        elif etype in ('step/start', 'step/end', 'assistant/attempt',
                       'llm/retry', 'llm/retry-started', 'request/context',
                       'todo/write', 'session/title', 'compaction/start',
                       'compaction/end', 'compaction/prune', 'compaction/summary',
                       'permission/preset', 'sandbox/mode'):
            continue
        else:
            # 与 goal 生命周期无关的通知/记账不影响 witness。
            continue
    if len(shell_calls) > 1:
        raise NativeGoalError(
            'native-goal-replay-without-native-call',
            'witness 之后有不止一条同步 shell call：⛔ 旧 witness 不可复用')
    if not shell_calls:
        raise NativeGoalError(
            'native-goal-verification-required',
            '找不到唯一未完成的当前同步 shell call（invocation boundary）；'
            '后台/异步/GUI/并发调用不接受',
            detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    shell = shell_calls[0]
    all_calls = [e for e in events if e.get('type') == 'tool/call']
    if max(all_calls, key=lambda e: e.get('seq') or 0).get('seq') != shell.get('seq'):
        raise NativeGoalError('native-goal-replay-without-native-call',
                              '当前 shell call 不是最后一条 tool/call')
    return shell


def _check_header_and_fork(events, session, result_seq, *, witness_seq):
    header = _session_header(events)
    header_id = header.get('id')
    if not isinstance(header_id, str):
        _fail('native-goal-unavailable', 'session header 缺 id')
    try:
        header_norm = _normalize_session(header_id, field='session.header.id')
    except NativeGoalError as exc:
        _fail('native-goal-session-mismatch', f'session header id 不合法：{header_id!r}',
              detail={'error': exc.reason})
    if _session_key(header_norm) != _session_key(session):
        _fail('native-goal-session-mismatch',
              f'session header id（{header_norm}）不是目标 session（{session}）')
    cuts = [
        e.get('seq') for e in events
        if e.get('type') == 'session/end-seed'
        and isinstance(e.get('data'), dict)
        and e['data'].get('inherited') is True
    ]
    if header.get('isSeeded') is True or cuts:
        if not cuts:
            _fail('native-goal-unavailable',
                  'fork/seed session 缺 session/end-seed(inherited:true) cut，无法证明 witness 在 seed 之后')
        cut = max(cuts)
        if witness_seq <= cut:
            _fail('native-goal-stale',
                  f'witness seq={witness_seq} 不晚于 fork seed cut={cut}；⛔ 继承历史里的 goal 不算',
                  detail={'fork_cut_seq': cut,
                          'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
        return cut
    return None


def _check_reloads(events, open_seq, result_seq):
    for event in events:
        if event.get('type') != 'request/header' or (event.get('seq') or 0) <= open_seq:
            continue
        reason = _data(event).get('reason')
        if reason not in RESUME_REASONS:
            continue
        if (event.get('seq') or 0) > result_seq:
            _fail('native-goal-changed',
                  'witness 之后发生 resume/turnend 的 request/header reload：旧 witness 失效',
                  detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})


def _verify_events(events, *, topic, session, repo_root, log_path, now_ms,
                   expected=None):
    if not TOPIC_RE.match(topic):
        raise NativeGoalError('topic-invalid', f'topic 非法：{topic!r}')
    header = _session_header(events)
    if not isinstance(header.get('id'), str):
        raise NativeGoalError('native-goal-unavailable', 'session header 缺 id')
    if header.get('origin') == 'subagent' or (
            type(header.get('delegationDepth')) is int
            and header.get('delegationDepth') > 0):
        raise NativeGoalError(
            'native-goal-verification-required',
            'subagent session 的当前调用不接受原生 goal 证据；'
            '请由顶层主 agent 在直接回合执行',
            detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    current_turn, open_seq = _current_turn(events)
    goal_calls, goal_results, goal_changes, goal_events = _goal_events(
        events, current_turn, open_seq)
    if not goal_calls:
        raise NativeGoalError(
            'native-goal-verification-required',
            '当前 open turn 没有 get_goal 原生调用；先调用原生 get_goal',
            detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}],
                    'turn': current_turn, 'step': None,
                    'returns': 'get_goal'})
    # 先按**最新 goal call seq** 选 call；旧 call 的 result 副本不能改变选择。
    latest_call = max(goal_calls.values(), key=lambda e: e.get('seq') or 0)
    call_id = _call_id(latest_call)
    if _event_name(latest_call) != 'get_goal':
        raise NativeGoalError(
            'native-goal-changed',
            '当前 turn 最新 goal call 不是 get_goal（update/create）；'
            '⛔ 不回退旧 get_goal 成功',
            detail={'call_seq': latest_call.get('seq'),
                    'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    later_changes = [
        e for e in goal_changes
        if (e.get('seq') or 0) > (latest_call.get('seq') or 0)
    ]
    if later_changes:
        raise NativeGoalError(
            'native-goal-changed',
            '当前 get_goal call 之后出现 goal/change；旧 witness 失效',
            detail={'change_seq': later_changes[-1].get('seq'),
                    'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    try:
        call_args = json.loads(_data(latest_call).get('arguments') or '{}')
    except (TypeError, ValueError):
        call_args = None
    if call_args != {}:
        raise NativeGoalError(
            'native-goal-schema-invalid',
            f'get_goal arguments 必须是空对象（得到 {_data(latest_call).get("arguments")!r}）',
            detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    selected = _select_latest_result(latest_call, goal_results, current_turn)
    selected_event, payload, text = selected
    goal, activation = _validate_goal_payload(payload, topic)
    result_time = selected_event.get('time')
    result_seq = selected_event.get('seq')
    if goal is None:
        raise NativeGoalError(
            'native-goal-verification-required',
            '当前会话没有 goal（get_goal 返回 {"goal":null}）；'
            '先原生 get_goal，再在原生允许时 create_goal + get_goal',
            detail={'goal_null': True, 'turn': current_turn,
                    'step': _data(selected_event).get('step'), 'result_seq': result_seq,
                    'result_time_ms': result_time,
                    'next_native_tools': [
                        {'name': 'get_goal', 'arguments': {}},
                        {'name': 'create_goal', 'arguments': {}},
                        {'name': 'get_goal', 'arguments': {}},
                    ]})
    marker = _marker_for(topic)
    objective = goal.get('objective')
    if not isinstance(objective, str) or not objective.startswith(marker):
        raise NativeGoalError(
            'goal-topic-mismatch',
            f'get_goal 返回的 goal objective 不以 {marker!r} 开头：'
            '⛔ 不是本专题的观察者 goal，不能借用/覆盖',
            detail={'goal': goal, 'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    if goal.get('phase') != 'active':
        raise NativeGoalError(
            'goal-unusable',
            f"get_goal 返回 phase={goal.get('phase')!r}，不是 active；不自动 resume",
            detail={'goal': goal, 'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    if activation != 'armed':
        raise NativeGoalError(
            'goal-disarmed',
            f'get_goal 返回 activation={activation!r}，不是 armed；需真人处理，不自动 resume',
            detail={'goal': goal, 'returned_activation': activation,
                    'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    if goal.get('roundsStarted') >= goal.get('maxGoalRounds'):
        raise NativeGoalError(
            'goal-budget-exhausted',
            'get_goal 返回的 goal 没有剩余轮次；需真人提高额度',
            detail={'goal': goal, 'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    _check_goal_snapshot(events, result_seq, goal)
    _check_goal_round(events, open_seq, goal)
    _check_reloads(events, open_seq, result_seq)
    fork_cut = _check_header_and_fork(events, session, result_seq,
                                      witness_seq=latest_call.get('seq'))
    witness_step = _data(latest_call).get('step')
    if type(witness_step) is not int or witness_step <= 0:
        raise NativeGoalError(
            'native-goal-schema-invalid',
            f'get_goal call.step 必须是正整数（得到 {witness_step!r}）',
            detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    shell = _current_shell(
        events, result_seq, current_turn,
        witness_call_id=call_id,
        witness_step=witness_step)
    if now_ms - result_time > TTL_MS:
        raise NativeGoalError(
            'native-goal-stale',
            f'get_goal result 已超过 {TTL_SECONDS:.0f}s TTL；重新调用 get_goal',
            detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    if result_time > now_ms + FUTURE_SKEW_MS:
        raise NativeGoalError(
            'native-goal-stale', 'get_goal result 时间在未来超过 30s，时钟异常',
            detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    record = {
        'kind': 'native-goal-observation',
        'session': session,
        'topic': topic,
        'repo_root': str(Path(repo_root).resolve()),
        'log_path': str(Path(log_path).resolve()),
        'header_id': header.get('id'),
        'fork_cut_seq': fork_cut,
        'turn': current_turn,
        'step': witness_step,
        'call_id': call_id,
        'call_seq': latest_call.get('seq'),
        'result_seq': result_seq,
        'result_time_ms': result_time,
        'observed_at_ms': result_time,
        'ttl_seconds': TTL_SECONDS,
        'goal_id': goal.get('id'),
        'revision': goal.get('revision'),
        'phase': goal.get('phase'),
        'returned_activation': activation,
        'rounds_started': goal.get('roundsStarted'),
        'max_goal_rounds': goal.get('maxGoalRounds'),
        'objective': objective,
        'objective_sha256': hashlib.sha256(objective.encode('utf-8')).hexdigest(),
        'result_sha256': hashlib.sha256(text.encode('utf-8')).hexdigest(),
        'invocation_boundary': 'current-shell',
        'shell_call_seq': shell.get('seq'),
        'shell_call_id': _call_id(shell),
        'shell_tool': _event_name(shell),
        'state': 'observed_armed_at_return',
    }
    if expected is not None:
        expected_record = expected.as_record() if hasattr(expected, 'as_record') else dict(expected)
        if _canonical(record) != _canonical(expected_record):
            raise NativeGoalError(
                'native-goal-changed',
                '源日志的 goal 观察已经变化（TTL/结果/边界不再一致）',
                detail={'next_native_tools': [{'name': 'get_goal', 'arguments': {}}]})
    return record


class NativeGoalEvidence:
    """不可变的原生观察记录；生产只由 verify_native_goal 返回。"""

    __slots__ = ('_record',)

    def __init__(self, record, *, _sentinel):
        if _sentinel is not _EVIDENCE_SENTINEL:
            raise TypeError('NativeGoalEvidence 只能由本模块签发')
        object.__setattr__(self, '_record', _canonical(record))

    def __setattr__(self, name, value):
        raise TypeError('NativeGoalEvidence 是只读的')

    def as_record(self):
        return json.loads(self._record)

    @property
    def record_json(self):
        return self._record


_EVIDENCE_SENTINEL = object()


def verify_native_goal(*, topic, session, repo_root):
    """生产入口：无 env/log_path/time/goal 覆盖参数。"""
    target = _normalize_session(session)
    current = os.environ.get('DSH_SESSION_ID')
    if not isinstance(current, str) or not current.strip():
        raise NativeGoalError('session-context-missing',
                              '环境变量 DSH_SESSION_ID 为空，不能证明当前会话')
    if _session_key(_normalize_session(current)) != _session_key(target):
        raise NativeGoalError('session-mismatch',
                              'DSH_SESSION_ID 与要绑定的 session 不是同一个')
    log_path = resolve_unique_log(target)
    events = load_events(log_path, repo_root)
    record = _verify_events(
        events, topic=topic, session=target, repo_root=repo_root,
        log_path=log_path, now_ms=_now_ms())
    return NativeGoalEvidence(record, _sentinel=_EVIDENCE_SENTINEL)


def recheck_native_goal(evidence, *, repo_root):
    """写事务内复核：日志出现 goal/change、goal tool、新 user/turn 或 TTL/边界变化即拒。"""
    record = evidence.as_record() if hasattr(evidence, 'as_record') else dict(evidence)
    session = _normalize_session(record.get('session'))
    log_path = resolve_unique_log(session)
    if Path(log_path) != Path(record.get('log_path')):
        raise NativeGoalError('native-goal-changed', '源日志路径已变化')
    events = load_events(log_path, repo_root)
    _verify_events(
        events, topic=record.get('topic'), session=session, repo_root=repo_root,
        log_path=log_path, now_ms=_now_ms(), expected=record)
    return None
