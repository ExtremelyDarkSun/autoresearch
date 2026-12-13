# GENERATED-BY: DSH subagent（objective-round7 离线接缝，2026-12-07）
# LAST-EDIT: 首版（2026-12-07）。只读「专题库 → 规范 goal objective 文本」生成入口；仅生成文本。
# PURPOSE: 给上层一个**只读**的专题目标文本来源：按显式绝对库路径 + 精确 topic id，从专题库读
#          `objective` / `completion_criteria` / `status` / `version`，再按原 `topic_admission.py`
#          的纯文本算法拼出 `[观察者] 专题：<topic>。` 开头的 goal objective。
#          ⛔ 不建库、⛔ 不迁移 schema、⛔ 不写库、⛔ 不创建 -wal/-shm、⛔ 不建/改真实 goal、
#          ⛔ 不绑定专题、⛔ 不 resume、⛔ 不联网、⛔ 不调 SDK、⛔ 不读 profile、⛔ 不推 cwd。
# ORIGIN: 原仓库 `AutoDL实验/框架/code/runtime/topic_admission.py`
#          L163-164 `marker_for()` + L167-184 `build_objective()`（本轮只窄搬这个**纯文本**算法，
#          逐字保留 marker / `.strip()` / 空 objective 占位正文 / 末句号 / 20000 上限 / 控制字符判据）；
#          L566-595 `admit()` 的准入阶段（active-only、worktree/branch 绑定、必读闸、
#          verify_native_goal、issue_proof）**一个都不搬** —— 本模块不产生任何 native API 执行证明。
#          topic id 支持面 = 原准入 `TOPIC_RE`（L48，`[A-Za-z0-9][A-Za-z0-9._-]{0,63}`，64 字符含点）
#          ∩ 观察者 objective 解析正则（`kernel/adapters/dsh-source/dsh-goal-observer/
#          continuable-observer.mjs` L517：`/^\s*专题[:：]\s*([A-Za-z0-9_-]{1,96})[。．\s]/`，
#          1-96 字符不含点）⇒ 本模块用 `[A-Za-z0-9][A-Za-z0-9_-]{0,63}` 整串匹配
#          （含点 / 更长 / 含空白换行 ⇒ 结构化拒绝，⛔ 不扩大观察者解析的接受面、⛔ 不改写调用方 ID）。
#          注：`kernel/autoresearch/topic_binding.py` 的 `TOPIC_ID_RE`（`{0,95}`）是 **binding 侧
#          安全过滤器**，形状恰好也是「96 字符不含点」，但它不是 H1/H20 的 objective 解析器；
#          本模块按上一条观察者正则描述来源，不复述成「冻结 parser」。
#          路径/包含/文件头/WAL 校验复用 `kernel/autoresearch/topic_binding.py` 的现 private helper
#          （`_require_absolute` / `_require_inside` / `_sqlite_header_or_raise` / `_wal_ambiguity` /
#          `_read_schema` / `_map_store_error`），⛔ 不复制另一套、⛔ 不改冻结 binding 产品。
#          只读连接复用 `kernel/autoresearch/runtime/store.py` 的 `ReadonlyStore.connect()`
#          （WAL 库按 sidecar 实况选 mode=ro / immutable=1，读不创建文件）。
# CUMULATIVE-DELTA: 首版。接口 `read_topic_objective(workspace_root, database_path, topic_id)`；
#          CLI：`python -X utf8 -B -m kernel.autoresearch.topic_objective \
#                --workspace-root ABS --database ABS --topic-id ID`
#          成功 stdout 只输出 `{"ok":true, ...生成的 objective 等字段}`（rc 0）；
#          **查询/生成失败**输出 `{"ok":false,"code":...,"error":...}`（rc 2）：缺库/坏库/缺表列/
#          WAL 歧义/未知专题/坏类型/超长/控制字符一律结构化失败，⛔ 不返回成功空目标。
#          ⚠️ 参数用法错误（缺参 / 未知参数，如试图从 CLI 传 `--objective` 覆盖 DB 值或
#          `--session-id` 自述身份）走 argparse 既有行为：usage 打到 stderr、rc 2，**不是**
#          `{ok:false}` JSON —— 这也是本入口拒绝「用户覆盖正文 / 自述身份」的方式（参数根本不存在）。
#          只接受数据库里**已存在**且 `status ∈ {active, paused}` 的专题；其他状态是
#          `topic-status-unusable`。paused 也只是**可读文本**：不是「准入通过」、不 resume。
#          同一次只读 BEGIN 快照里读 schema + 那一个专题行（必要列 id/status/version/objective/
#          completion_criteria，参数化 `WHERE id=? COLLATE BINARY LIMIT 2`），取到多行判
#          `topic-ambiguous`（malformed 无主键表不许任意挑一行当权威；LIMIT 2 只看到前 2 行，
#          所以文案说「至少 2 行」，不报精确总数），行 id 与请求 id 逐字相等
#          才算命中（⛔ 不 normalize 大小写/strip），输出 topic_id 取实际 DB 值。
#          返回 `not_admission: true` / `does_not_create_goal: true`，⛔ 不含任何伪造的 native
#          工具执行或 goal 状态证明。边界：本轮**验证**只用本地合成库；入口本身只读调用方给定的
#          本地库文件（同样不碰真实 ws / 真实库 / 真实 goal）。
"""只读「专题库 → 规范 goal objective 文本」生成入口（仅文本，不是准入，不建 goal）。

接口（父已定）：

* `read_topic_objective(workspace_root, database_path, topic_id)` → dict，至少含
  `topic_id` / `status` / `version` / `db_objective` / `db_completion_criteria` / `objective`
  （`db_*` 是数据库原文，`objective` 是按原纯文本算法生成的目标），另有 `marker` /
  `used_fallback` / `not_admission` / `does_not_create_goal`。
* `workspace_root` / `database_path` 必须**显式绝对**；canonical 化后库必须位于 root 之内
  （拒绝 `..` 越界、junction/symlink 逃逸；⛔ 不推 cwd、⛔ 不 fallback 旧默认库位置）。
* 只读一次 `BEGIN` 快照；`finally` 回滚（如仍开事务）并关连接；读不创建 -wal/-shm。
* 失败抛 `TopicObjectiveError`（带 `.code`）；CLI 把**查询/生成失败**转成 `{ok:false, code, error}`
  （rc 2）。⚠️ 参数用法错误（缺参 / 未知参数）走 argparse 原有 usage + rc 2，不是 JSON：
  所以 `--objective` / `--session-id` 这类「覆盖正文 / 自述身份」的参数根本不存在。

读不到的就说读不到：缺库 / 坏库 / 缺表 / 缺列 / WAL 歧义 / 未知专题 / 坏类型都抛错，
⛔ 不返回伪装成「专题没有目标」的成功空结果。
"""
from __future__ import annotations

import argparse
import json
import re
import sqlite3
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from kernel.autoresearch.runtime.store import (  # noqa: E402
    ReadonlyStore,
    StoreError,
)
from kernel.autoresearch.topic_binding import (  # noqa: E402
    TopicBindingError,
    _map_store_error,
    _read_schema,
    _require_absolute,
    _require_inside,
    _sqlite_header_or_raise,
    _wal_ambiguity,
)

# ── 原纯文本算法的常量（窄搬：原 topic_admission.py L48-54） ────────────────────
#: 原 `MARKER_PREFIX` / `MARKER_TOPIC` / `MARKER_SUFFIX`（⛔ 半角替换会破坏 H1 的逐字前缀）。
MARKER_PREFIX = '[观察者] '
MARKER_TOPIC = '专题：'
MARKER_SUFFIX = '。'
#: 原 `build_objective` 里 objective 为空时的**固定占位正文**（不是数据库内容，不假称来自 DB）。
FALLBACK_BODY = '（专题 objective 未填写；按该专题 TOPIC.md 的目标推进）'
#: 宿主 goal objective 上限（原算法同一常量）。
MAX_OBJECTIVE_CHARS = 20000
#: 原算法的控制字符判据（允许 \t / \n / \r，拒绝其余 C0 控制字符）。
CONTROL_CHARS_RE = re.compile(r'[\u0000-\u0008\u000b\u000c\u000e-\u001f]')

#: 本入口支持的 topic id：原准入 64 字符含点格式 ∩ 观察者 objective 解析 96 字符不含点格式
#: ⇒ 不含点、≤64。⛔ 不扩大观察者解析的接受面，也不把调用方的 ID 改写/截断后接受。
#: （`topic_binding.TOPIC_ID_RE` 是 binding 侧安全过滤器，形状类似但不是本 entry 的来源。）
TOPIC_ID_RE = re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}')

#: 生成目标需要的 topics 必要列（缺一个 ⇒ 不可判；⛔ 不按新 schema 补列、⛔ 不迁移）。
REQUIRED_TOPIC_COLUMNS = ('id', 'status', 'version', 'objective', 'completion_criteria')

#: 允许生成文本的专题状态。paused 只是工程可读性：它与原准入的 active-only **不同义**，
#: 所以结果固定带 `not_admission: true`，且 ⛔ 不 resume、⛔ 不绑定。
USABLE_STATUSES = frozenset(('active', 'paused'))

#: 参数化精确读取；`COLLATE BINARY` 防列默认 collation（如 NOCASE）把不同 id 误命中。
#: `LIMIT 2` 用来发现 malformed 表里的同 id 多行（⇒ `topic-ambiguous`，⛔ 不随便挑一行；
#: 只看到前 2 行，所以文案说「至少 2 行」，不报精确总数）。
TOPIC_SQL = (
    'SELECT id,status,version,objective,completion_criteria FROM topics '
    'WHERE id=? COLLATE BINARY LIMIT 2'
)


class TopicObjectiveError(RuntimeError):
    """结构化只读目标生成失败；`code` 供上层映射，`message` 是给人看的原因。"""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = str(code)
        self.message = str(message)


def _as_objective_error(exc: TopicBindingError) -> TopicObjectiveError:
    """把复用 helper 抛的 binding 错误换成本模块的错误类型，**code/message 原样保留**。"""
    return TopicObjectiveError(exc.code, exc.message)


def _call_binding(function, /, *args):
    """调用 `topic_binding` 的现 private helper，并把它的错误类型翻译成本模块的。"""
    try:
        return function(*args)
    except TopicBindingError as exc:
        raise _as_objective_error(exc) from exc


def _require_topic_id(value: Any) -> str:
    """topic id 必须整串匹配 `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`（⛔ 不改写、⛔ 不 strip 后接受）。"""
    if not isinstance(value, str):
        raise TopicObjectiveError(
            'invalid-argument', f'topic_id 必须是字符串（收到 {type(value).__name__}）')
    if not value:
        raise TopicObjectiveError('invalid-argument', 'topic_id 必须是非空字符串')
    if not TOPIC_ID_RE.fullmatch(value):
        raise TopicObjectiveError(
            'topic-id-unsupported',
            f'topic_id {value!r} 不在本入口支持的 ID 形状内：只整串接受'
            ' `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`（原准入 64 字符含点格式 ∩ 观察者 objective 解析'
            ' 96 字符不含点格式的交集）。含点 / 超过 64 字符 / 含空白或换行的 ID **本入口不支持**'
            '（这些形状都会被结构化拒绝）：⛔ 不扩大观察者解析的接受面、⛔ 不改写或截断 ID 后接受、'
            '⛔ 不替换现有 topic ID',
        )
    return value


def _require_topic_schema(schema: dict) -> None:
    """快照里核 topics 必要列；缺表/缺列都失败关闭（⛔ 不补、不迁移）。"""
    if 'topics' not in schema:
        raise TopicObjectiveError(
            'schema-missing-table',
            '专题库缺少 topics 表（⛔ 不按新 schema 建表、⛔ 不迁移、⛔ 不把缺表当空目标）',
        )
    missing = [column for column in REQUIRED_TOPIC_COLUMNS if column not in schema['topics']]
    if missing:
        raise TopicObjectiveError(
            'schema-missing-column',
            f'topics 表缺少必需列：{",".join(missing)}（⛔ 不补列、⛔ 不迁移、⛔ 不把缺列当空值）',
        )


def marker_for(topic_id: str) -> str:
    """窄搬自原 `topic_admission.py` L163-164 `marker_for()`（逐字同算法）。

    H1 要求 goal objective 逐字以 `[观察者] 专题：<topic>。` 开头 —— 这里的 marker 就是那一段。
    """
    return f'{MARKER_PREFIX}{MARKER_TOPIC}{topic_id}{MARKER_SUFFIX}'


def build_objective(topic_id: str, objective: str = '', completion_criteria: str = '') -> str:
    """窄搬自原 `topic_admission.py` L167-184 `build_objective()`（只搬纯文本算法）。

    行为逐字保留：`body = objective.strip()`（空 ⇒ 固定占位正文）、`目标：<body>。`、
    `验收标准：<criteria>` + 缺句号则补 `。`、不足 marker 结尾则补、>20000 字符报
    `objective-too-long`、含控制字符报 `objective-invalid`。

    ⛔ 不是「覆盖 DB 值」的入口：公开入口 `read_topic_objective()` 只传数据库里读出来的值，
    CLI 也**没有** body / criteria 参数。
    """
    marker = marker_for(topic_id)
    body = (objective or '').strip()
    criteria = (completion_criteria or '').strip()
    if not body:
        body = FALLBACK_BODY
    text = f'{marker}目标：{body}。'
    if criteria:
        text += f'验收标准：{criteria}' + ('' if criteria.endswith(MARKER_SUFFIX) else MARKER_SUFFIX)
    if not text.endswith(MARKER_SUFFIX):
        text += MARKER_SUFFIX
    if len(text) > MAX_OBJECTIVE_CHARS:
        raise TopicObjectiveError(
            'objective-too-long',
            f'goal objective 有 {len(text)} 字符（宿主上限 {MAX_OBJECTIVE_CHARS}）：先缩短专题 objective',
        )
    if CONTROL_CHARS_RE.search(text):
        raise TopicObjectiveError('objective-invalid', 'goal objective 含控制字符')
    return text


def _connect_readonce(database: Path) -> sqlite3.Connection:
    """只读连接（复用 `ReadonlyStore`：缺 sidecar 的 WAL 库不创建文件、歧义态失败关闭）。"""
    try:
        return ReadonlyStore(database).connect()
    except StoreError as exc:
        raise _as_objective_error(_map_store_error(exc, database)) from exc


def read_topic_objective(workspace_root: Any, database_path: Any, topic_id: Any) -> dict:
    """只读生成该专题的 goal objective 文本（仅文本：不是准入、不建 goal、不绑定）。

    * root / database 必须显式绝对；canonical 化后 database 必须在 root 内。
    * 一次只读 `BEGIN` 快照：核 schema → 参数化精确读那一个专题行 → 取正文/条件/版本；
      `finally` 回滚（如仍开事务）并关连接。
    * 只接受 `status ∈ {active, paused}`；未知专题 / 坏类型 / 缺库坏库 / 缺表列 / WAL 歧义
      一律结构化失败，⛔ 不返回成功空目标。
    """
    topic_key = _require_topic_id(topic_id)
    root = _call_binding(_require_absolute, 'workspace_root', workspace_root)
    database = _call_binding(_require_absolute, 'database_path', database_path)
    if not root.is_dir():
        raise TopicObjectiveError(
            'workspace-root-invalid', f'工作区根不是已存在目录：{root}（⛔ 不创建）')
    _call_binding(_require_inside, root, database)
    if not database.is_file():
        raise TopicObjectiveError('database-missing', f'专题库不存在（只读不建库）：{database}')
    header = _call_binding(_sqlite_header_or_raise, database)
    _call_binding(_wal_ambiguity, database, header)

    conn = _connect_readonce(database)
    try:
        conn.execute('BEGIN')
        schema = _call_binding(_read_schema, conn)
        _require_topic_schema(schema)
        try:
            rows = conn.execute(TOPIC_SQL, (topic_key,)).fetchall()
        except sqlite3.Error as exc:
            raise TopicObjectiveError(
                'query-failed', f'读专题目标失败：{type(exc).__name__}: {exc}') from exc
        if not rows:
            raise TopicObjectiveError(
                'topic-not-found',
                f'专题库里没有 id 与 {topic_key!r} 逐字相等的专题（⛔ 不模糊匹配、⛔ 不返回成功空目标）',
            )
        if len(rows) > 1:
            raise TopicObjectiveError(
                'topic-ambiguous',
                f'专题库里 id={topic_key!r} **至少 2 行**（表结构可能是 malformed 无主键；'
                '本入口按 LIMIT 2 只看前 2 行，所以不报精确总数）：⛔ 不随便挑一行当权威，先修库',
            )
        row = rows[0]
        db_topic_id = row['id']
        # 双保险：即使列默认 collation 让 SQL 命中别的拼写，也算不可判（⛔ 不 normalize 后接受）。
        if not isinstance(db_topic_id, str) or db_topic_id != topic_key:
            raise TopicObjectiveError(
                'topic-id-mismatch',
                f'读到的行 id（{db_topic_id!r}）与请求 {topic_key!r} 不是逐字相等：'
                '⛔ 不按大小写 / 空白归一后接受',
            )
        status = row['status']
        if status not in USABLE_STATUSES:
            raise TopicObjectiveError(
                'topic-status-unusable',
                f'专题 {db_topic_id!r} 的 status 是 {status!r}，不是 active/paused ⇒ 本入口不生成'
                '（completed/archived 等终态不可读作目标；paused 也只生成文本，⛔ 不是准入、⛔ 不 resume）',
            )
        version = row['version']
        if type(version) is not int or version < 0:
            raise TopicObjectiveError(
                'topic-version-invalid',
                f'专题 {db_topic_id!r} 的 version 必须是非负整数（收到 {version!r}）：'
                '⛔ 不猜、⛔ 不按 0 处理',
            )
        db_objective = row['objective']
        db_completion_criteria = row['completion_criteria']
        if not isinstance(db_objective, str):
            raise TopicObjectiveError(
                'topic-row-invalid',
                f'专题 {db_topic_id!r} 的 objective 不是文本（收到 {type(db_objective).__name__}）：'
                '⛔ 不把 NULL/坏类型当空 objective（空 objective 只认数据库里的空字符串）',
            )
        if not isinstance(db_completion_criteria, str):
            raise TopicObjectiveError(
                'topic-row-invalid',
                f'专题 {db_topic_id!r} 的 completion_criteria 不是文本'
                f'（收到 {type(db_completion_criteria).__name__}）：⛔ 不把 NULL/坏类型当空条件',
            )
        used_fallback = not db_objective.strip()
        generated = build_objective(db_topic_id, db_objective, db_completion_criteria)
        return {
            'topic_id': db_topic_id,
            'status': status,
            'version': version,
            'db_objective': db_objective,
            'db_completion_criteria': db_completion_criteria,
            'marker': marker_for(db_topic_id),
            'objective': generated,
            'used_fallback': used_fallback,
            # 明确的边界声明：这是文本生成，不是准入、不建 goal、不绑定、不 resume。
            'not_admission': True,
            'does_not_create_goal': True,
        }
    except sqlite3.Error as exc:
        raise TopicObjectiveError(
            'query-failed', f'读专题目标失败：{type(exc).__name__}: {exc}') from exc
    finally:
        try:
            if conn.in_transaction:
                conn.execute('ROLLBACK')
        finally:
            conn.close()


def _emit(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False, sort_keys=True) + '\n')
    sys.stdout.flush()


def main(argv: list[str] | None = None) -> int:
    # 三种参数之外的输入一律没有入口：⛔ 不提供 `--objective` / `--completion-criteria`（覆盖 DB 值）、
    # ⛔ 不提供 `--session-id` / `--activation`（自述身份或准入）。多传这些参数 ⇒ argparse 的
    # usage 错误（stderr + rc 2），**不是** `{ok:false}` JSON；下面只把查询/生成失败包成 JSON。
    parser = argparse.ArgumentParser(
        prog='python -m kernel.autoresearch.topic_objective',
        description='只读生成专题的 goal objective **文本**（不是准入、不建 goal、不绑定）；'
                    '库路径必须显式且绝对。',
    )
    parser.add_argument('--workspace-root', required=True, help='显式绝对工作区根（canonical 必须包含库）')
    parser.add_argument('--database', required=True, help='显式绝对专题库路径（⛔ 不 fallback 旧默认位置）')
    parser.add_argument('--topic-id', required=True, help='精确 topic id（⛔ 不改写、⛔ 不模糊匹配）')
    args = parser.parse_args(argv)
    try:
        result = read_topic_objective(args.workspace_root, args.database, args.topic_id)
    except TopicObjectiveError as exc:
        _emit({'ok': False, 'code': exc.code, 'error': exc.message})
        return 2
    except Exception as exc:  # noqa: BLE001 - CLI 必须把任何未预期失败说成失败，⛔ 不静默成功
        _emit({'ok': False, 'code': 'objective-read-failed', 'error': f'{type(exc).__name__}: {exc}'})
        return 2
    _emit({'ok': True, **result})
    return 0


if __name__ == '__main__':
    sys.exit(main())
