# GENERATED-BY: portable extraction / repository bootstrap, 2026-11-09 +08:00
# LAST-EDIT: 2026-12-07 12:09 +08:00（topic-entry-round14：claim/recover/handoff 新增显式 `--workspace-root`
#            与结构化准入失败输出；写库前不猜 root、不因缺根偷偷建库；planning/show 不触发准入）。
# PURPOSE: 显式专题所有权 CLI；**开任期**的三个动作带显式工作区根并过真实准入（必读整份 + 原生 goal 观察）；
#          只读查询不初始化缺失的数据库。
# ORIGIN: 原仓库 `AutoDL实验/框架/code/runtime/topic_cli.py`（`--db` + `--commit` + claim/recover/handoff 子命令）；
#          准入本体 `kernel/autoresearch/topic_admission.py`；根由调用方显式给出（⛔ 不从 cwd 猜）。
# CUMULATIVE-DELTA: 2026-12-07（topic-entry-round14）新增 `--workspace-root`（claim/recover/handoff 必需）；
#          这三个动作在任何 DB 打开之前先校验根，失败输出结构化 JSON（`workspace-root-required` /
#          `AdmissionDenied` 的 code/detail/reading/goal/next_native_tools），退出码 2；
#          `board`/`show`/planning 分支⛔不触发准入、⛔不创建库。
# PORT-NOTE: 2026-12-10 迁入 final 副本；目标与源改前基线逐字一致，改前件 temp/admission-round88/topic_cli.py。
"""Explicit topic ownership CLI; reads never initialize a missing database."""
import argparse
import json
import sqlite3
from pathlib import Path
from .store import Store
from .topics import (
    AdmissionDenied,
    Topics,
    WorkspaceRootRequired,
    readonly_board,
    readonly_topic,
)


#: 会**开一个新任期**的动作 —— 必须显式根 + 真实准入。
ADMISSION_ACTIONS = frozenset(('claim', 'recover', 'handoff'))


def _fail(error, reason, *, code=None, detail=None, reading=None, goal=None):
    payload = {'error': error, 'reason': reason}
    if code is not None:
        payload['code'] = code
    if detail is not None:
        payload['detail'] = detail
        tools = detail.get('next_native_tools') if isinstance(detail, dict) else None
        if tools is not None:
            payload['next_native_tools'] = tools
    if reading is not None:
        payload['reading'] = reading
    if goal is not None:
        payload['goal'] = goal
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 2


def main(argv=None):
    p = argparse.ArgumentParser(description='长期专题、工作区绑定和可接续交接；会话名只是本地协调字段。')
    p.add_argument('--db', required=True)
    p.add_argument('--commit', action='store_true', help='写本地状态，不授予远端操作权限')
    p.add_argument('--workspace-root',
                   help='本题工作区的**显式绝对根**（claim/recover/handoff 必需；用于必读闸与 goal 观察，'
                        '⛔ 不从 cwd 或 db 位置猜）')
    sub = p.add_subparsers(dest='action', required=True)
    sub.add_parser('board')
    a = sub.add_parser('show'); a.add_argument('--topic', required=True)
    a = sub.add_parser('create'); a.add_argument('--topic', required=True); a.add_argument('--title', required=True); a.add_argument('--objective', required=True); a.add_argument('--workspace', required=True); a.add_argument('--branch', required=True)
    a = sub.add_parser('claim'); a.add_argument('--topic', required=True); a.add_argument('--session', required=True); a.add_argument('--generation', type=int, required=True)
    for action in ('checkpoint', 'handoff', 'recover', 'complete'):
        a = sub.add_parser(action); a.add_argument('--topic', required=True); a.add_argument('--session', required=True); a.add_argument('--generation', type=int, required=True)
        a.add_argument('--file', required=True, help='完整checkpoint JSON；保留completed/pending/inflight/evidence/next_action')
        if action == 'handoff': a.add_argument('--next-session', required=True)
        if action == 'recover': a.add_argument('--reason', required=True)
    args = p.parse_args(argv)

    # 写事务 / 建库之前先校验：会开任期的动作没有显式根 ⇒ 结构化拒绝，⛔ 不碰 DB。
    if args.commit and args.action in ADMISSION_ACTIONS and not (args.workspace_root or '').strip():
        return _fail('WorkspaceRootRequired',
                     '开任期需要 --workspace-root <显式绝对工作区根>；'
                     '⛔ 不从 cwd / db 位置猜，⛔ 没有 bypass 开关',
                     code=WorkspaceRootRequired.code,
                     detail={'action': args.action})
    if args.commit and args.action in ADMISSION_ACTIONS:
        root = Path(args.workspace_root)
        if not root.is_absolute():
            return _fail('WorkspaceRootRequired',
                         f'--workspace-root 必须是绝对路径：{args.workspace_root}',
                         code=WorkspaceRootRequired.code,
                         detail={'action': args.action})
        if not root.is_dir():
            return _fail('WorkspaceRootRequired',
                         f'--workspace-root 不是已存在目录：{args.workspace_root}',
                         code=WorkspaceRootRequired.code,
                         detail={'action': args.action})
    try:
        if args.action == 'board':
            out = readonly_board(args.db)
        elif args.action == 'show':
            out = readonly_topic(args.db, args.topic)
        elif not args.commit:
            out = {'mode': 'plan', 'action': args.action, 'writes': False}
        else:
            path = Path(args.db)
            if args.action != 'create' and not path.is_file():
                raise ValueError('数据库不存在；先create')
            path.parent.mkdir(parents=True, exist_ok=True)
            options = {}
            if args.workspace_root:
                options['workspace_root'] = args.workspace_root
            topics = Topics(Store(path), **options)
            if args.action == 'create':
                topic = topics.create_topic(args.topic, title=args.title, objective=args.objective)
                out = topics.configure_workspace(args.topic, topic['version'], absolute_path=str(Path(args.workspace).resolve()), branch=args.branch)
            elif args.action == 'claim':
                out = topics.open_session(args.topic, args.session, expected_generation=args.generation)
            else:
                cp = json.loads(Path(args.file).read_text(encoding='utf-8-sig'))
                if args.action == 'checkpoint':
                    out = topics.write_checkpoint(args.topic, args.session, args.generation, **cp)
                elif args.action == 'handoff':
                    out = topics.handoff(args.topic, args.session, args.generation, next_session_id=args.next_session, checkpoint=cp)
                elif args.action == 'complete':
                    out = topics.complete_topic(args.topic, args.session, args.generation, checkpoint=cp)
                else:
                    out = topics.recover(args.topic, args.session, expected_generation=args.generation, reason=args.reason, inflight=cp.get('inflight', []))
        print(json.dumps(out, ensure_ascii=False, indent=2, default=str))
        return 0
    except AdmissionDenied as exc:
        return _fail('AdmissionDenied', exc.reason, code=exc.code, detail=exc.detail,
                     reading=exc.reading, goal=exc.goal)
    except WorkspaceRootRequired as exc:
        return _fail('WorkspaceRootRequired', str(exc), code=exc.code, detail=exc.detail)
    except (ValueError, RuntimeError, OSError, sqlite3.Error) as exc:
        return _fail(type(exc).__name__, str(exc))


if __name__ == '__main__':
    raise SystemExit(main())
