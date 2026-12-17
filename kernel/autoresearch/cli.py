# GENERATED-BY: portable extraction / repository bootstrap, 2026-11-09 +08:00
# LAST-EDIT: 2026-12-17 只读切换前检查。此前：2026-12-17 独立已审事务入口。此前：2026-12-16 cli 按需导入 .profiles，无参数 maintain 不再触发研究模块加载；其余分派与参数不变。
# PURPOSE: Portable project entrypoint or verification.
# ORIGIN: kernel/autoresearch/maintenance.py 的维护命令分派；保留既有 CLI 与 profile bootstrap 行为。
# CUMULATIVE-DELTA: 默认只读的已审变更预览。此前：Independent kernel and target profile integration; 2026-11-09 init默认固定分层模板，bundle显式兼容，layout-check只读验路由。
#   2026-12-15 在 main 最前面分派 version/update/rollback 到 maintenance（不触发 profile bootstrap/数据库初始化/研究授权）；
#   顶层 help 列出三个维护命令，其余命令与参数保持不变。
#   2026-12-16 在 main 最前面分派 install 到 installation（不触发 profile bootstrap/数据库初始化/研究授权），
#   顶层 help 增列 install，其余命令与参数保持不变。
#   2026-12-16 在 main 最前面分派 maintain 到 maintenance_session（只读维护会话，不触发 profile bootstrap/
#   数据库初始化/研究授权），顶层 help 增列 maintain，其余命令与参数保持不变。
#   2026-12-16 maintain 无 --workspace 时只做纯源码维修（不要求会话/工作区/专题/计划/工作轮/插件），
#   有 --workspace 时保留目标工作区诊断；帮助文案同步，其余命令与参数保持不变。
#   2026-12-16 移除顶层 .profiles 导入，改为 doctor/profile/results/compare 分支内按需导入，
#   无参数维护等前置分派不再依赖研究模块；既有 CLI 行为与参数保持不变。
"""CLI for source validation, complete instructions and isolated local state."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PROFILE = ROOT / 'profiles/agent-harness'


def dump(value):
    print(json.dumps(value, ensure_ascii=False, indent=2, default=str))


def write_new(path, text):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open('x', encoding='utf-8', newline='\n') as stream:
        stream.write(text)


def main(argv=None, *, review_verifier=None, review_authorizer=None, installation_verifier=None):
    args = list(sys.argv[1:] if argv is None else argv)
    # 维护命令最先分派：不进入 profile bootstrap、不初始化数据库、不要求研究授权。
    if args and args[0] in ('version', 'update', 'rollback'):
        from .maintenance import main as maintenance_main
        return maintenance_main(args)
    # 安装命令同样最先分派：只做本地工作区安装/只读检查或显式隔离探针/片段生成，不进入研究主链。
    if args and args[0] == 'install':
        from .installation import main as installation_main
        return installation_main(args[1:])
    # 维护会话入口同样最先分派：只在框架源码根只读诊断目标工作区，不进入研究主链。
    if args and args[0] == 'maintain-reviewed':
        from tools.review_command import main as review_main
        return review_main(args[1:], verify=review_verifier, authorize=review_authorizer)
    if args and args[0] == 'maintain' and any(a.split('=',1)[0]=='--before-switch' for a in args[1:]):
        from tools.upgrade_workspace import maintenance_preview
        return maintenance_preview(args[1:], installation=installation_verifier)
    if args and args[0] == 'maintain':
        from .maintenance_session import main as maintain_main
        return maintain_main(args[1:])
    modules = {'workflow': '.workflow_cli', 'reporting': '.reporting_cli',
               'monitoring': '.monitoring_cli', 'decisions': '.decisions_cli',
               'progress': '.progress_cli', 'workspace': '.workspace_cli', 'budget': '.budget_cli',
               'issues': '.issues_cli', 'progress-host': '.progress_host_cli',
               'channels': '.channels_cli', 'remote': '.remote_cli', 'recovery': '.recovery_cli',
               'assurance': '.assurance_cli', 'questions': '.questions_cli',
               # 六类工作与通用工作轮次（独立模块；与既有 workflow 主链共用同一个 SQLite 库，
               # ⛔ 不替换 prepare/check/start/finish/review 的既有行为）。
               'work-round': '.work_round', 'work-types': '.work_types',
               'domain-profile': '.domain_profile'}
    if args and args[0] in modules:
        from importlib import import_module
        return import_module(modules[args[0]], __package__).main(args[1:])
    if args and args[0] == 'governance':
        from .governance_cli import main as governance_main
        return governance_main(args[1:])
    if args and args[0] == 'topics':
        from .runtime.topic_cli import main as topic_main
        return topic_main(args[1:])
    if args and args[0] == 'runtime':
        from .runtime.cli import main as runtime_main
        return runtime_main(args[1:])
    p = argparse.ArgumentParser(description='通用研究内核与 agent 比赛配置；外部部署需要显式配置。')
    sub = p.add_subparsers(dest='command', required=True)
    for name, help_text in (
        ('workflow', '事前材料、实际启动、结束与研究复盘'),
        ('reporting', '研究页完整供料、版本验收回执与只读诊断'),
        ('monitoring', '原话水位、独立意图监控与启动检查'),
        ('decisions', '审批HTML、双回执、入向回复与超时'),
        ('progress', '声明式进展采集与受管推进作业'),
        ('workspace', '专题真实代码隔离、环境和研究快照'),
        ('recovery', '当前工作树私有恢复包的导出、校验与全新目录恢复'),
        ('issues', '首错查重、负责人、修复复验和冷件索引'),
        ('progress-host', '真实宿主goal、入向与受管作业的推进适配'),
        ('channels', '通道配置诊断与认证收件监听'),
        ('remote', '受管远端运行与资源租约'),
        ('assurance', '按实验汇总当前检查、证据与未解决事项'),
        ('questions', '保存普通提问并关联已认证的用户回复'),
        ('work-types', '六类工作类型与最小工作契约（只决定成果标准，不给权限）'),
        ('work-round', '通用工作轮 begin/pause/resume/finish/status（机械证据，不判科学）'),
        ('domain-profile', '领域配置检查与只读投影'),
        ('budget', '真实用户预算授权、共享额度预留、结算和只读状态'),
        ('version', '只读显示框架本地 Git 版本；可选检查工作区与存储'),
        ('update', '预览或应用受管规则更新（默认只读；不改 Git、数据库或宿主）'),
        ('rollback', '预览或撤销最近一次受管规则同步（不改 Git、数据库或宿主）'),
        ('maintain-reviewed', '预览规则登记或台账残片修复；执行与撤销需要独立核验器和受控授权'),
        ('maintain', '在框架源码根只读维护：无 --workspace 检查源码/Git/工具入口，带 --workspace 诊断工作区，加 --before-switch 原框架目录比较安装证据及引用变化；不授权研究或部署'),
        ('install', '创建或只读检查独立工作区；按需隔离探针或生成片段（不加载宿主）')):
        sub.add_parser(name, help=help_text)
    a = sub.add_parser('doctor', help='检查代码、配置和实际部署边界')
    a.add_argument('--profile', default=str(DEFAULT_PROFILE))
    a = sub.add_parser('demo', help='在新目录运行合成离线研究生命周期')
    a.add_argument('--output', required=True)
    a = sub.add_parser('profile', help='校验配置或生成评测 argv，不执行')
    a.add_argument('--path', default=str(DEFAULT_PROFILE)); a.add_argument('--tasks'); a.add_argument('--output')
    a = sub.add_parser('instructions', help='完整合并内核和配置要求，测量预算或核对捕获文本')
    a.add_argument('--profile', default=str(DEFAULT_PROFILE)); a.add_argument('--bundle'); a.add_argument('--manifest'); a.add_argument('--captured')
    a = sub.add_parser('init', help='复制固定分层项目模板并建立空状态，不修改源码仓库')
    a.add_argument('--workspace', required=True); a.add_argument('--profile', default=str(DEFAULT_PROFILE))
    a.add_argument('--layout', choices=('layered', 'bundle'), default='layered', help='默认分层组织；bundle保留旧式全量根指令')
    a = sub.add_parser('layout-check', help='只读核对项目的本地链接与上下文路由，不证明宿主注入')
    a.add_argument('--workspace', required=True)
    a = sub.add_parser('check-plan', help='检查事前计划结构与回归集合')
    a.add_argument('path')
    a = sub.add_parser('results', help='读取中性的逐题结果')
    a.add_argument('path'); a.add_argument('--profile', default=str(DEFAULT_PROFILE))
    a = sub.add_parser('compare', help='同题集、同测量条件下比较结果')
    a.add_argument('before'); a.add_argument('after'); a.add_argument('--profile', default=str(DEFAULT_PROFILE))
    a = sub.add_parser('selftest', help='运行内核与配置的离线测试')
    a.add_argument('--plugins', action='store_true', help='同时运行插件模拟宿主测试')
    a = sub.add_parser('deps', help='检查或安装专题的评测依赖到其独立 venv，并更新就绪状态')
    a.add_argument('--workspace', default=None, help='工作区根；不给则用当前目录')
    a.add_argument('--topic', required=True, help='专题名')
    a.add_argument('--requirements', default=None, help='依赖清单文件（每行一个 pip 需求，支持 # 注释）')
    a.add_argument('--install', action='store_true', help='真的安装（默认只检查，不联网）')
    a = sub.add_parser('eval', help='按 profile 的 [evaluation].command 真实执行一次评测并读回结果')
    a.add_argument('--profile', default=str(DEFAULT_PROFILE))
    a.add_argument('--tasks', required=True, help='题单路径，替换 command 模板里的 {tasks}')
    a.add_argument('--output', required=True, help='结果目录，替换 {output} 并按 result_file 读回')
    a.add_argument('--timeout', type=float, default=None,
                   help='整次评测超时秒数。默认不传：按 profile 的 [limits].total_budget_minutes，'
                        '没声明才用 3600。显式传了但超过声明预算会被夹到声明值')
    a = p.parse_args(args)
    try:
        if a.command == 'doctor':
            from .profiles import load_profile, validate_profile, evaluation_state
            from .context import instruction_manifest, public_manifest
            profile = load_profile(a.profile)
            errors = validate_profile(profile)
            out = {'python': sys.version.split()[0], 'profile': profile['id'], 'errors': errors,
                   'evaluation': evaluation_state(profile), 'source_root': str(ROOT),
                   'plugins_bundled': [x.name for x in (ROOT/'kernel/hosts/dsh/plugins').glob('*') if x.is_dir()],
                   'host_activation': '未检查当前宿主；源码存在不表示插件已加载',
                   'cloud': '未连接；需配置凭据引用、机器范围与绑定会话',
                   'feishu': '默认关闭；通用收发账本可接可信适配器'}
            if not errors:
                out['instructions'] = public_manifest(instruction_manifest(ROOT, a.profile))
            dump(out)
            return 2 if errors else 0
        if a.command == 'demo':
            from .demo import run_demo
            dump(run_demo(a.output)); return 0
        if a.command == 'profile':
            from .profiles import load_profile, validate_profile, evaluation_state, build_command
            profile = load_profile(a.path)
            if a.tasks or a.output:
                if not a.tasks or not a.output:
                    raise ValueError('--tasks 和 --output 必须一起给出')
                dump({'argv': build_command(profile, tasks=a.tasks, output=a.output), 'executed': False})
            else:
                dump({'profile': profile['id'], 'errors': validate_profile(profile), 'evaluation': evaluation_state(profile)})
            return 2 if validate_profile(profile) else 0
        if a.command == 'instructions':
            from .context import instruction_manifest, render_bundle, public_manifest, verify_injection
            manifest = instruction_manifest(ROOT, a.profile)
            if a.bundle: write_new(a.bundle, render_bundle(manifest))
            if a.manifest: write_new(a.manifest, json.dumps(public_manifest(manifest), ensure_ascii=False, indent=2)+'\n')
            out = public_manifest(manifest)
            if a.captured:
                out['verification'] = verify_injection(manifest, Path(a.captured).read_text(encoding='utf-8-sig'))
            dump(out)
            return 2 if a.captured and not out['verification']['complete'] else 0
        if a.command == 'layout-check':
            from .project_layout import validate_layout
            result = validate_layout(a.workspace)
            dump(result)
            return 0 if result['ok'] else 2
        if a.command == 'init':
            if a.layout == 'layered':
                from .project_layout import initialize_layout
                result = initialize_layout(ROOT, a.workspace, a.profile)
                result['manifest_path'] = str(Path(a.workspace).resolve() / '.autoresearch/layout-manifest.json')
                dump({key: value for key, value in result.items()
                      if key not in {'files', 'root_measurement', 'entry_measurement'}})
                return 0
            from .context import instruction_manifest, render_bundle, public_manifest
            destination = Path(a.workspace).resolve()
            if destination == ROOT or destination.is_relative_to(ROOT) and not destination.is_relative_to(ROOT/'.local'):
                raise ValueError('工作区应独立于源码；仓库内演示请使用 .local 下的新目录')
            manifest = instruction_manifest(ROOT, a.profile)
            destination.mkdir(parents=True, exist_ok=False)
            state = destination/'.autoresearch'; state.mkdir()
            write_new(destination/'AGENTS.md', render_bundle(manifest))
            write_new(state/'instruction-manifest.json', json.dumps(public_manifest(manifest), ensure_ascii=False, indent=2)+'\n')
            write_new(destination/'.gitignore', '.autoresearch/\nprivate/\ndata/\nresults/\n.env\n')
            from .project_layout import _initialize_state
            initialized = _initialize_state(state)
            dump({'workspace':str(destination),'profile':manifest['profile'],'required_instruction_bytes':manifest['bundle_bytes'],'initialized':initialized['initialized'],
                  'suggested_host_max_bytes':manifest['suggested_max_bytes'],
                  'host_budget_hint': f"完整材料 {manifest['bundle_bytes']} B；参考宿主默认总预算 65536 B。安装前必须核对并提高总预算和单来源上限；本命令未修改宿主配置。",'external_actions':False,
                  'next':'配置真实评测与云机适配器后，核对宿主实际完整注入。'})
            return 0
        if a.command == 'check-plan':
            from .governance import validate_plan
            errors = validate_plan(json.loads(Path(a.path).read_text(encoding='utf-8-sig')))
            dump({'valid':not errors,'errors':errors,'scientific_verdict':None})
            return 2 if errors else 0
        if a.command in {'results','compare'}:
            from .profiles import load_profile
            from .adapters.agent_harness import read_results, compare_results
            profile = load_profile(a.profile)
            if a.command == 'results': out = read_results(a.path, profile)
            else: out = compare_results(read_results(a.before, profile), read_results(a.after, profile), profile=profile)
            dump(out)
            return 4 if out.get('comparable') is False else 0
        if a.command == 'selftest':
            from .validation import run_tests
            return run_tests(ROOT, include_plugins=a.plugins)
        if a.command == 'deps':
            from .deps import run_deps
            out = run_deps(a.workspace, a.topic, a.requirements, a.install)
            dump(out)
            return 0 if out.get('ok') else 2
        if a.command == 'eval':
            from .evaluation_runner import EvaluationRunError, run_evaluation
            try:
                out = run_evaluation(
                    a.profile, tasks=a.tasks, output=a.output,
                    timeout=a.timeout,
                )
            except EvaluationRunError as exc:
                dump({'ok': False, 'executed': False, 'error': str(exc)})
                return 2
            dump(out)
            return 0 if out.get('ok') else 1
    except (ValueError, OSError, RuntimeError) as exc:
        dump({'error':type(exc).__name__,'reason':str(exc)})
        return 2
    return 2
