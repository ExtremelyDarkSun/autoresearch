# GENERATED-BY: project layout installation, 2026-11-09 +08:00
# LAST-EDIT: 2026-12-24 registered embedded repository; previously: 2026-12-17 六组件模式单列未核验的实例索引引用，保留全量检查。此前：2026-12-16 六组件按固定模板校核实例台账。此前： 2026-12-16 六组件预检隔离专题。此前： 2026-12-16 +08:00（运行时校验按工作区相对位置跳过非受管、非现行必读/路由依赖的
#            temp/archive/历史快照 Markdown，完全不打开旧副本也不访问其外链目标，统计
#            skipped_history_documents 并摘要提示；现行受管/路由/必读依赖必须存在且严格；
#            完整 validate_layout/layout-check 与新建口径未改）
# PURPOSE: 从仓库内 project 模板确定性地安装项目目录、重写 Markdown 链接、返回回执并只读校验结果。
# ORIGIN: 用户要求（模板安装、@FRAMEWORK@ 替换、manifest 回执、只读 validate_layout）
# CUMULATIVE-DELTA: separate source templates from workspace documents. Previously: 六组件模式单列未核验的实例索引引用，保留全量检查。此前：可变表格与正文区分离，规则变更汇总拒绝。此前： 仅保留观察者的已有工作区片段使用受管范围。此前： 2026-12-16 运行时历史副本整篇跳过：`_scan_markdown_links` 增加可选
#   `skip`/`skipped`，在读取正文前按工作区相对路径跳过非受管、非现行必读/路由依赖的
#   temp/archive/历史快照 Markdown，`validate_runtime_layout` 返回 skipped_history_documents
#   数并写入摘要 warning；同时校验布局清单登记的受管文件存在且为常规文件；现行路由/必读
#   依赖即使位于 temp 也纳入检查；完整 validate_layout 与新建仍全量。此前同日：新增
#   `validate_runtime_layout`：复用同一套 Markdown 扫描与
#   清单/阅读校验，只对已有工作区放宽「用户实验专题证据/历史副本中的普通缺失引用」为独立
#   诊断与摘要警告；现行清单按现行面各须恰好一份，布局/归属/根入口/框架与受管文档缺失、
#   越界、符号链接、无法解析路径、歧义仍报错，返回值明确 full_document_validation=False；
#   新建仍走完整 validate_layout。此前同日：为内存数据库试迁预览增可选 `current_only`：默认 False 继续
#   `_named_documents` 全树口径，完整 layout-check / 安装 / `_measure_entries` 不变；仅 True 时
#   改用现有 `discover_named_documents`（排除工作区相对 `temp/` `archive/` `历史/`，不按绝对
#   root 自身路径段过滤），原有字段与路径校验（含 `require_local`）全部照旧。
#   2026-12-12 链接提取先遮掉围栏代码块与行内代码：代码样例里的
#   `[&](int)`（C++ lambda）一类不再当成 Markdown 链接（与 tools/check_repository.py 的
#   `markdown_link_text` 同一判据，运行时侧独立实现、不 import 工具脚本）；遮罩保持原长度
#   与换行位置，按 match 偏移算行号不错位。围栏外同样的字面仍按链接校验，全树与 `temp/`
#   范围、错误上限、契约正文均未改。
#   2026-12-12 新增 `DISCOVERY_HISTORY_DIR_NAMES` 与 `discover_named_documents()`：
#   给「必读清单发现」用的当前文档面（排除相对 root 的 `temp/` `archive/` `历史/`，依据
#   `project/temp/README.md`、`project/DOC_DESIGN.md` §6、实验记录 README §2、根 `AGENTS.md`）；
#   仍委托 `_named_documents()`，所以安装复制 / Markdown 链接校验 / `_validate_reading_plans`
#   这些「全集」口径一字未变。⛔ 未部署、未动真实工作区。
#   2026-12-10 从源仓 `autoresearch/kernel/autoresearch/project_layout.py` 逐字合并
#   path_base 支持（READING_PATH_BASES / READING_INSTALLED_PATH_BASE；安装副本显式写
#   `path_base='framework'`；`_validate_reading_plans()` 按清单声明选 workspace/framework 基准，
#   缺字段按 workspace 兼容；坏值结构化报错）。代码正文与源仓逐字相同，仅本头注释记录迁移来源；
#   改前副本：`temp/backup-before-path-base-merge-20261209/project_layout.py.bak`。
#   2026-11-13 安装时将project跨专题必读资料改写为工作区内相对路径，仅映射安装清单已有文件。 2026-11-09 新分层工作区写入固定中文布局标记，旧无标记工作区保持旧路径；安装templates文档骨架并纳入来源回执；机器可读清单契约是模板的 context_routes.json。
"""项目目录模板的确定性安装与只读校验。

四条边界（改本模块前先读）：

1. **只安装到全新目录。** 目标必须不存在；本模块不覆盖、不合并、不删除任何现有文件，
   也不把目标放在框架仓库内部（仓库内演示只允许 ``.local`` 下的新目录）。所有校验与
   内容渲染都在建目录之前完成，校验失败时目标不会被创建。
2. **模板、kernel、profile 只读。** ``@FRAMEWORK@`` 只在目标目录内的副本里替换，从不
   写回模板；本模块不联网、不启动评测、不碰宿主，也不创建任何监控启用文件。生成的
   SQLite 是真正的空 Store/Governance/Topics/Runtime，与 ``init`` 一致。
3. **回执用相对标签。** 清单里的 ``path`` 相对目标根，``source`` 相对框架仓库根；
   私有绝对源路径不进公共源码。能映射进工作区的链接一律写成工作区相对路径；只有
   无法映射的框架资料（例如 ``kernel`` 源码或 ``docs``）才用框架仓库绝对路径，且校验时
   单独记为“外部引用”，不计入工作区本地链接。``framework_root`` 是运行时测量值，只落在
   私有工作区的 ``.autoresearch/layout-manifest.json`` 里，不写进模块常量或测试。
4. **``validate_layout`` 只读。** 只读文件，不写、不改、不建 sidecar；只检查 Markdown
   本地链接、绝对路径、组织路由清单与阅读登记。跨到框架仓库（含 ``kernel`` 目录的祖先）
   的链接允许存在，但必须真的能打开且只记外部引用；工作区内部的链接必须落在工作区里。

机器可读清单的契约就是模板里的 ``context_routes.json``，字段见 ``validate_layout``。
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re

from .profiles import load_profile, validate_profile

#: 目标内运行时状态目录（与 ``init`` 一致）。
STATE_DIRNAME = '.autoresearch'
#: 安装回执文件名（相对 ``STATE_DIRNAME``）。
MANIFEST_NAME = 'layout-manifest.json'
#: 模板目录候选（相对框架仓库根）；第一个存在的胜出。
TEMPLATE_CANDIDATES = ('project', 'repo/project')
#: 框架文档落点（AutoDL 实验目录下的框架子目录）。
FRAMEWORK_TOP = 'AutoDL实验'
FRAMEWORK_DOC_DIR = '框架'
#: 从 ``kernel/`` 复制到框架落点的子树。
FRAMEWORK_TREES = ('contracts', 'instructions', 'roles', 'templates')
#: 平台配置落点。
PLATFORM_TOP = 'Kaggle平台'
PLATFORM_PROFILE_DIR = 'config/agent-harness'
#: 模板里的框架路径占位符。
FRAMEWORK_PLACEHOLDER = '@FRAMEWORK@'
#: 组织路由清单：``routes[].entry`` / ``routes[].required`` 相对所在项目根，安装后改写为
#: 工作区相对路径；``full_document`` 必须为 true，``history_is_current_instruction`` 必须为 false。
CONTEXT_ROUTES_NAME = 'context_routes.json'
#: 阅读登记清单：``entries[].path`` 原为 ``kernel/...``，安装后改写为框架目录内的实际相对路径。
READING_PLAN_NAME = 'reading_required.json'
#: 必读清单的路径基准（清单顶层显式字段，读的人不必猜）：
#: ``workspace`` = 相对工作区根（源清单）；``framework`` = 相对安装后的框架目录
#: （安装器在改写 path 后写入，基准 = ``manifest.parent.parent``）。
READING_PATH_BASES = ('workspace', 'framework')
#: 安装器给安装副本写入的基准。
READING_INSTALLED_PATH_BASE = 'framework'
#: 模板没有自带 .gitignore 时使用的默认内容（与 ``init`` 一致）。
DEFAULT_GITIGNORE = '.autoresearch/\nprivate/\ndata/\nresults/\n.env\n'
#: 不复制：版本库、缓存与运行时状态目录。
EXCLUDED_DIR_NAMES = frozenset({
    '.git', '.hg', '.svn', '__pycache__', '.pytest_cache', '.mypy_cache',
    '.ruff_cache', '.ipynb_checkpoints', 'node_modules', '.venv', 'venv',
    STATE_DIRNAME,
})
#: 不复制：系统垃圾文件。
EXCLUDED_FILE_NAMES = frozenset({'.DS_Store', 'Thumbs.db'})
#: 不复制：字节码、数据库与 SQLite sidecar。
EXCLUDED_FILE_SUFFIXES = ('.pyc', '.pyo', '.sqlite', '.sqlite3', '.db', '.sqlite-wal', '.sqlite-shm')
#: 按 Markdown 处理链接的扩展名。
MARKDOWN_SUFFIXES = ('.md', '.markdown')
#: 生成项目必须有这些根入口文件；空目录或残缺项目不能算通过。
GENERATED_ROOT_DOCUMENTS = ('AGENTS.md', 'RULES.md', 'DOC_MAINTENANCE.md')
#: 错误条数上限：报告要能被人读完，同时明确标出被截断。
MAX_LINK_ERRORS = 100

#: 行内 Markdown 链接；``!`` 前缀（图片）同样按本地链接处理。
_LINK = re.compile(
    r'(?P<prefix>!?\[)(?P<label>[^\[\]\n]*)(?P<middle>\]\(\s*)'
    r'(?P<target><[^<>\n]*>|[^()\s]*)'
    r'(?P<tail>\s*(?:"[^"\n]*")?\s*\))'
)
#: 带 scheme 的目标不是本地链接（``https:`` / ``mailto:`` / Windows ``C:``）。
_SCHEME = re.compile(r'^[A-Za-z][A-Za-z0-9+.\-]*:')


# ---------------------------------------------------------------------------
# 安装
# ---------------------------------------------------------------------------


def initialize_layout(repo_root, destination, profile_path=None, *, template=None):
    """把 ``project`` 模板安装到全新目录 ``destination``，返回回执清单。

    参数
    ----
    repo_root : 框架仓库根（提供 ``kernel/``、``profiles/`` 与模板目录）。
    destination : 必须不存在的目标目录；仓库内只允许 ``.local`` 下的新目录。
    profile_path : ``profile.toml`` 或其目录；缺省用 ``profiles/agent-harness``。
    template : 可选，模板目录（绝对路径，或相对框架仓库根）；缺省按
        ``TEMPLATE_CANDIDATES`` 探测。

    复制与改写：

    * 复制模板里的全部常规文件，保留模板自带的 ``.gitignore``；跳过符号链接、缓存与状态
      （``.git``、``__pycache__``、SQLite 等）。模板没有 ``.gitignore`` 时才写默认内容。
    * ``kernel/contracts``、``kernel/instructions``、``kernel/roles``、``kernel/templates`` 复制到
      ``AutoDL实验/框架/`` 下的同名目录；所选 profile 复制到
      ``Kaggle平台/config/agent-harness``；profile 里的符号链接必须留在 profile 目录内。
    * Markdown 本地链接按目标位置重写：模板指向 ``../kernel/<tree>/...`` 的链接落到框架副本，
      指向 ``../profiles/<所选 profile>/...`` 的落到本地 config profile，跨 ``kernel`` 子目录的
      也落到对应本地目录；其余仍在框架仓库里的资料改用框架仓库绝对路径（工作区不自称拥有）。
    * ``context_routes.json`` 的 ``entry``/``required`` 改写为工作区相对路径；
      ``reading_required.json`` 的 ``kernel/<tree>/...`` 改写为框架目录内的实际相对路径。
    * ``@FRAMEWORK@`` 只在副本里替换为框架仓库绝对路径（POSIX 形式，避免混用分隔符），
      从不写回模板。
    * 建立与 ``init`` 一致的空 Store/Governance/Topics/Runtime；不创建监控启用文件。

    返回的 dict 同时写入 ``<destination>/.autoresearch/layout-manifest.json``：
    ``files`` 是逐文件回执（目标相对路径 + sha256 + bytes），``root_measurement`` 与
    ``entry_measurement`` 是根入口与各 route entry/required 的实测字节，``host_activation``
    明确说明宿主加载未被检查。实测字节不等于首轮注入，也不构成加载证明。
    """
    root = Path(repo_root).resolve()
    if not root.is_dir():
        raise ValueError('框架仓库根目录不存在：' + str(root))
    dest = _free_destination(root, destination)
    template_dir = template_directory(root, template)
    profile = load_profile(profile_path if profile_path is not None else root / 'profiles' / 'agent-harness')
    problems = validate_profile(profile)
    if problems:
        raise ValueError('profile 不可用：' + '；'.join(problems))
    profile_dir = Path(profile['_profile_dir']).resolve()
    profile_rel = _relative_posix(profile_dir, root)
    names = {'framework': _pick_top_level(template_dir, 'AutoDL', FRAMEWORK_TOP),
             'platform': _pick_top_level(template_dir, 'Kaggle', PLATFORM_TOP)}

    plan = _plan(root, template_dir, profile_dir, profile_rel, names, dest)
    # 先读完、渲染完所有内容，再建目录：源侧任何问题都不会留下半个工作区。
    rendered = [(item, _render(item, dest, plan['planned'])) for item in plan['files']]
    references = reference_snapshot(root, ((data, info['framework_references'])
                                            for _, (data, _, info) in rendered))
    dest.mkdir(parents=True, exist_ok=False)
    state = dest / STATE_DIRNAME
    state.mkdir()
    files = []
    for item, (data, source_sha, info) in rendered:
        _write_new(dest / Path(item['target']), data)
        digest = hashlib.sha256(data).hexdigest()
        entry = {'path': item['target'], 'origin': item['origin'], 'source': item['source_label'],
                 'sha256': digest, 'bytes': len(data), 'source_sha256': source_sha,
                 'rewritten': source_sha is not None and digest != source_sha,
                 'links_rewritten': info['links'], 'framework_references': info['framework_references'],
                 'json_paths_rewritten': info['json_paths']}
        if info['placeholder']:
            entry['framework_placeholder_replaced'] = info['placeholder']
        files.append(entry)
    from .workspace_layout import write_layout_marker
    workspace_layout = write_layout_marker(dest)
    store_state = _initialize_state(state)
    measurement = _measure_root(dest)
    entries = _measure_entries(dest)
    manifest = {
        'format': 1,
        'profile': profile['id'],
        'template': _relative_posix(template_dir, root) or str(template_dir),
        'framework_root': str(root),
        'reference_sha256': references,
        'files': files,
        'skipped': plan['skipped'],
        'state': store_state,
        'workspace_layout': workspace_layout,
        'root_measurement': measurement,
        'entry_measurement': entries,
        'measurement': {
            'files': len(files),
            'bytes': sum(entry['bytes'] for entry in files),
            'rewritten': sum(1 for entry in files if entry['rewritten']),
            'links_rewritten': sum(entry['links_rewritten'] for entry in files),
            'framework_references': sum(entry['framework_references'] for entry in files),
            'json_paths_rewritten': sum(entry['json_paths_rewritten'] for entry in files),
            'entry_bytes': entries['entry_bytes'],
            'required_bytes': entries['required_bytes'],
            'note': '逐文件回执与入口实测字节；不把整包材料称首轮注入。',
        },
        'host_activation': '未检查当前宿主；生成文件存在不等于宿主已加载，也不表示规则已注入。',
        'external_actions': False,
        'note': '回执只描述本模块实际写下的字节；模板、kernel 与 profile 未被修改。',
    }
    _write_new(state / MANIFEST_NAME,
               (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
    return manifest


def template_directory(repo_root, template=None):
    """返回模板目录；``template`` 为空时按 ``TEMPLATE_CANDIDATES`` 探测。"""
    root = Path(repo_root).resolve()
    if template is not None:
        path = Path(template)
        if not path.is_absolute():
            path = root / path
        path = path.resolve()
        if not path.is_dir():
            raise ValueError('模板目录不存在：' + str(path))
        return path
    for candidate in TEMPLATE_CANDIDATES:
        path = root / candidate
        if path.is_dir():
            return path.resolve()
    raise ValueError('缺少项目模板目录；需要以下之一：' + '、'.join(TEMPLATE_CANDIDATES))


def _free_destination(root, destination):
    """校验目标：全新、不覆盖、不在源码内部（``.local`` 例外）。"""
    if destination is None or not str(destination).strip():
        raise ValueError('必须明确给出目标目录')
    requested = Path(destination).absolute()
    if requested.exists() or requested.is_symlink():
        raise ValueError('目标已存在；本模块只建立全新目录，不覆盖、不合并：' + str(requested))
    dest = requested.resolve()
    if dest.exists() or dest.is_symlink():
        raise ValueError('目标已存在；本模块只建立全新目录，不覆盖、不合并：' + str(dest))
    if dest == root:
        raise ValueError('目标不能是框架仓库根目录本身')
    if (dest / 'kernel').is_dir() and (dest / 'profiles').is_dir():
        raise ValueError('目标看起来是框架仓库；请换一个全新目录')
    if dest.is_relative_to(root) and not dest.is_relative_to(root / '.local'):
        raise ValueError('目标不能位于框架仓库内部；仓库内演示请使用 .local 下的新目录')
    return dest


def _pick_top_level(template_dir, keyword, default):
    """模板里存在同名关键字目录时沿用它的名字，避免生成第二套同级目录。"""
    if template_dir is not None and template_dir.is_dir():
        for entry in sorted(template_dir.iterdir(), key=lambda path: path.name):
            if entry.is_dir() and not entry.is_symlink() and keyword.lower() in entry.name.lower():
                return entry.name
    return default


def _plan(root, template_dir, profile_dir, profile_rel, names, dest):
    """列出全部待写文件；重复目标直接报错，而不是后写覆盖先写。"""
    context = {'repo_root': root, 'profile_rel': profile_rel, 'layout': names,
               'framework_root': root.as_posix()}
    template_prefix = _relative_posix(template_dir, root) or ''
    files, skipped, labels, planned = [], [], {}, set()

    def add(item):
        target = item['target']
        if target in labels:
            raise ValueError('目标路径冲突：' + target + '（来源：' + labels[target]
                             + ' 与 ' + item['source_label'] + '）；本模块不覆盖')
        labels[target] = item['source_label']
        planned.add(target)
        files.append(item)

    def make(target, source, source_label, origin, origin_root, target_root, placeholder=False):
        return {'target': target, 'source': source, 'source_label': source_label, 'origin': origin,
                'origin_root': origin_root, 'target_root': target_root, 'placeholder': placeholder,
                'context': context}

    template_files, template_skips = _walk(template_dir)
    for relative, path in template_files:
        add(make(relative, path, _join(template_prefix, relative), 'template',
                 template_dir, dest, placeholder=True))
    for relative, reason in template_skips:
        skipped.append({'source': _join(template_prefix, relative), 'reason': reason})

    for tree in FRAMEWORK_TREES:
        source_root = root / 'kernel' / tree
        if not source_root.is_dir():
            raise ValueError('缺少框架目录：kernel/' + tree)
        target_root = dest / names['framework'] / FRAMEWORK_DOC_DIR / tree
        tree_files, tree_skips = _walk(source_root)
        for relative, path in tree_files:
            add(make(f'{names["framework"]}/{FRAMEWORK_DOC_DIR}/{tree}/{relative}',
                     path, f'kernel/{tree}/{relative}', 'framework', source_root, target_root))
        for relative, reason in tree_skips:
            skipped.append({'source': f'kernel/{tree}/{relative}', 'reason': reason})

    profile_target = f'{names["platform"]}/{PLATFORM_PROFILE_DIR}'
    profile_files, profile_skips = _profile_files(profile_dir)
    profile_prefix = profile_rel or ('external-profile/' + profile_dir.name)
    for relative, path in profile_files:
        add(make(f'{profile_target}/{relative}', path, _join(profile_prefix, relative),
                 'profile', profile_dir, dest / profile_target))
    for relative, reason in profile_skips:
        skipped.append({'source': _join(profile_prefix, relative), 'reason': reason})

    if '.gitignore' not in planned:
        add({'target': '.gitignore', 'source': None, 'source_label': 'generated',
             'origin': 'generated', 'origin_root': None, 'target_root': None,
             'placeholder': False, 'context': context})
    return {'files': files, 'skipped': skipped, 'planned': planned}


def _walk(source_root):
    """列出常规文件（跳过符号链接、缓存与状态），返回 ``(files, skipped)``。"""
    if source_root is None:
        return [], []
    source_root = Path(source_root)
    found, skipped = [], []
    for current, dirnames, filenames in os.walk(source_root, topdown=True, followlinks=False):
        base = Path(current)
        keep = []
        for name in sorted(dirnames):
            path = base / name
            relative = path.relative_to(source_root).as_posix()
            if path.is_symlink():
                skipped.append((relative, 'symlink-directory'))
            elif name in EXCLUDED_DIR_NAMES:
                skipped.append((relative, 'excluded-directory'))
            else:
                keep.append(name)
        dirnames[:] = keep
        for name in sorted(filenames):
            path = base / name
            relative = path.relative_to(source_root).as_posix()
            if path.is_symlink():
                skipped.append((relative, 'symlink'))
            elif name in EXCLUDED_FILE_NAMES or name.lower().endswith(EXCLUDED_FILE_SUFFIXES):
                skipped.append((relative, 'cache-or-state'))
            elif not path.is_file():
                skipped.append((relative, 'not-a-regular-file'))
            else:
                found.append((relative, path))
    found.sort(key=lambda item: item[0])
    skipped.sort(key=lambda item: item[0])
    return found, skipped


def _profile_files(profile_dir):
    """列举 profile 文件；符号链接必须留在 profile 目录内，否则报错。"""
    found, skipped = _walk(profile_dir)
    for relative, _ in skipped:
        path = profile_dir / relative
        if not path.is_symlink():
            continue
        resolved = path.resolve()
        if not resolved.is_relative_to(profile_dir):
            raise ValueError('profile 符号链接越出目录：' + relative + ' -> ' + str(resolved))
        if resolved.is_dir():
            raise ValueError('profile 符号链接指向目录，未展开：' + relative)
    # 保留在目录内的符号链接按解引用后的正文复制。
    return [(relative, path) for relative, path in found], skipped


def reference_snapshot(root, documents):
    """Fingerprint only registered framework Markdown targets, never workspace topics."""
    prefix = root.as_posix() + '/'
    result = {}
    for raw, count in documents:
        if not count:
            continue
        targets = [link.removeprefix('<').removesuffix('>') for link in _link_targets(raw.decode('utf8'))]
        names = [link[len(prefix):].partition('#')[0] for link in targets if link.startswith(prefix)]
        if len(names) != count:
            raise ValueError('框架链接计数与登记不一致')
        result.update(dict.fromkeys(names))
    return reference_digests(root, result)


def reference_digests(root, names):
    result = {}
    for name in names:
        if (not name.startswith(('docs/', 'kernel/', 'profiles/')) or ':' in name or chr(92) in name
                or any(part in ('', '.', '..') for part in name.split('/'))):
            raise ValueError('无效的框架引用路径')
        path = root / name
        if path.resolve(strict=True) != path or not path.is_file():
            raise ValueError('框架引用不是普通文件')
        result[name] = hashlib.sha256(path.read_bytes()).hexdigest()
    return result


def _render(item, dest, planned):
    """把一个源文件渲染成目标字节；返回 ``(bytes, source_sha256, info)``。"""
    origin = item['origin']
    info = {'links': 0, 'framework_references': 0, 'placeholder': 0, 'json_paths': 0}
    if origin == 'generated':
        data = DEFAULT_GITIGNORE.encode('utf-8')
        return data, None, info
    source = Path(item['source'])
    raw = source.read_bytes()
    source_sha = hashlib.sha256(raw).hexdigest()
    try:
        text = raw.decode('utf-8')
    except UnicodeDecodeError:
        return raw, source_sha, info
    changed = False
    if item['placeholder']:
        count = text.count(FRAMEWORK_PLACEHOLDER)
        if count:
            text = text.replace(FRAMEWORK_PLACEHOLDER, item['context']['framework_root'])
            info['placeholder'] = count
            changed = True
    if source.name == CONTEXT_ROUTES_NAME:
        text, count = _rewrite_routes(text, item, dest, planned)
        info['json_paths'] = count
        changed = changed or bool(count)
    elif source.name == READING_PLAN_NAME:
        text, count = _rewrite_reading_plan(text, item, dest, planned)
        info['json_paths'] = count
        changed = changed or bool(count)
    if source.suffix.lower() in MARKDOWN_SUFFIXES:
        text, links, references = _rewrite_links(text, item, dest, planned)
        info['links'], info['framework_references'] = links, references
        changed = changed or bool(links)
    return (text.encode('utf-8') if changed else raw), source_sha, info


def _rewrite_routes(text, item, dest, planned):
    """把 ``routes[].entry`` / ``routes[].required`` 改写成工作区相对本地路径。"""
    data = _load_json(text)
    if data is None:
        return text, 0
    count = 0
    for route in data.get('routes') or []:
        if not isinstance(route, dict):
            continue
        entry = _route_value(route.get('entry'), item, dest, planned)
        if entry is not None and entry != route.get('entry'):
            route['entry'] = entry
            count += 1
        required = route.get('required')
        if isinstance(required, list):
            rewritten = []
            for value in required:
                mapped = _route_value(value, item, dest, planned)
                if mapped is not None and mapped != value:
                    count += 1
                rewritten.append(mapped if mapped is not None else value)
            route['required'] = rewritten
    if not count:
        return text, 0
    return json.dumps(data, ensure_ascii=False, indent=2) + '\n', count


def _route_value(value, item, dest, planned):
    """单个路由路径（相对项目根）-> 工作区相对路径；无法映射返回 None。"""
    if not isinstance(value, str) or not value.strip():
        return None
    if _SCHEME.match(value) or value.startswith('/') or value.startswith('#'):
        return None
    path_part, separator, fragment = value.partition('#')
    path_part = path_part.split('?', 1)[0]
    if not path_part:
        return None
    origin_root = item['origin_root']
    try:
        resolved = (origin_root / path_part).resolve()
    except (OSError, ValueError):
        return None
    if resolved.is_relative_to(origin_root):
        return resolved.relative_to(origin_root).as_posix() + separator + fragment
    context = item['context']
    repo_rel = _relative_posix(resolved, context['repo_root'])
    if repo_rel is None:
        return None
    mapped = _map_repo_relative(repo_rel, context['profile_rel'], context['layout'])
    if mapped is not None:
        return mapped + separator + fragment
    if '/' not in repo_rel and repo_rel in planned:
        return repo_rel + separator + fragment
    return None


def _rewrite_reading_plan(text, item, dest, planned):
    """把内核及 project 模板必读来源改写为相对安装后框架目录的路径，并写上 ``path_base``。

    安装副本的 ``entries[].path`` 一律相对**框架目录**（``<dest>/<framework>``），所以清单顶层
    显式写 ``path_base='framework'``；⛔ 不靠 layout-manifest 的 ``framework_root``（那是源仓库根）、
    也⛔ 不靠 cwd 或中文目录名反推。
    """
    data = _load_json(text)
    if data is None:
        return text, 0
    entries = data.get('entries')
    if not isinstance(entries, list):
        return text, 0
    count = 0
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        value = entry.get('path')
        mapped = _reading_local_path(value)
        if mapped is None and isinstance(value, str) and value.startswith('project/'):
            parts = value.split('/')[1:]
            if parts and '..' not in parts and '.' not in parts and all(parts):
                names = item['context']['layout']
                parts[0] = {FRAMEWORK_TOP: names['framework'], PLATFORM_TOP: names['platform']}.get(parts[0], parts[0])
                target = '/'.join(parts)
                # 专题占位路径（`{topic}`）在安装时**没有**对应的字面文件，但同样要按
                # 安装后的框架基准改写；否则副本里的 `project/...` 前缀在框架目录下解析错。
                if target in planned or r'{topic}' in value:
                    framework = (dest / item['target']).parent.parent
                    mapped = _relative_link(dest / target, framework)
        if mapped is not None and mapped != value:
            entry['path'] = mapped
            count += 1
    base_added = False
    if data.get('path_base') != READING_INSTALLED_PATH_BASE:
        data['path_base'] = READING_INSTALLED_PATH_BASE
        base_added = True
    if not count and not base_added:
        return text, 0
    # ``count`` 只统计被改写的**路径条数**（回执里的 json_paths_rewritten 语义不变）；
    # path_base 是基准声明，不计入路径计数。
    return json.dumps(data, ensure_ascii=False, indent=2) + '\n', count


def _reading_local_path(value):
    """``kernel/<tree>/rest`` -> ``<tree>/rest``（相对框架目录）；其余原样不动。"""
    if not isinstance(value, str):
        return None
    parts = value.replace('\\', '/').split('/')
    if len(parts) >= 3 and parts[0] == 'kernel' and parts[1] in FRAMEWORK_TREES:
        return '/'.join(parts[1:])
    return None


def _load_json(text):
    """解析 JSON；不合法返回 None（不猜、不半改写）。"""
    try:
        return json.loads(text)
    except (ValueError, TypeError):
        return None


def _rewrite_links(text, item, dest, planned):
    """把 Markdown 本地链接改写到目标位置；返回 ``(text, rewrites, references)``。"""
    source_file = Path(item['source'])
    target_dir = (dest / Path(item['target'])).parent
    counter = {'rewritten': 0, 'references': 0}

    def replace(match):
        raw_target = match.group('target')
        wrapped = len(raw_target) > 1 and raw_target.startswith('<') and raw_target.endswith('>')
        inner = raw_target[1:-1] if wrapped else raw_target
        if not _is_local_target(inner):
            return match.group(0)
        path_part, separator, fragment = inner.partition('#')
        path_part = path_part.split('?', 1)[0]
        if not path_part:
            return match.group(0)
        try:
            resolved = (source_file.parent / path_part).resolve()
        except (OSError, ValueError):
            return match.group(0)
        counterpart = _counterpart(resolved, item, dest, planned)
        if counterpart is None:
            return match.group(0)
        path, reference = counterpart
        if reference:
            # 无法映射进工作区的框架资料用框架仓库绝对路径，工作区不自称拥有它。
            relative = path.as_posix()
        else:
            relative = _relative_link(path, target_dir)
        if relative is None:
            return match.group(0)
        new_inner = relative + separator + fragment
        if new_inner == inner:
            return match.group(0)
        counter['rewritten'] += 1
        counter['references'] += int(reference)
        rendered = '<' + new_inner + '>' if _needs_brackets(new_inner) else new_inner
        return match.group('prefix') + match.group('label') + match.group('middle') + rendered + match.group('tail')

    return _LINK.sub(replace, text), counter['rewritten'], counter['references']


def _counterpart(resolved, item, dest, planned):
    """把源侧解析结果映射成目标侧绝对路径；返回 ``(path, is_framework_reference)``。"""
    origin_root, target_root = item['origin_root'], item['target_root']
    if target_root is not None and resolved.is_relative_to(origin_root):
        return target_root / resolved.relative_to(origin_root), False
    context = item['context']
    repo_rel = _relative_posix(resolved, context['repo_root'])
    if repo_rel is None:
        return None
    mapped = _map_repo_relative(repo_rel, context['profile_rel'], context['layout'])
    if mapped is not None:
        return dest / mapped, False
    if '/' not in repo_rel and repo_rel in planned:
        # 模板自带同名根文件时，指向框架根入口文件的链接落到目标入口文件。
        return dest / repo_rel, False
    # 其余仍留在框架仓库内的引用（例如 kernel 源码、docs）改用框架仓库绝对路径：
    # 链接能打开，但工作区不自称拥有该文件，校验时单独记为外部引用。
    return resolved, True


def _map_repo_relative(repo_rel, profile_rel, layout):
    """框架仓库相对路径 -> 目标相对路径；无法映射返回 None。"""
    parts = repo_rel.split('/')
    if len(parts) >= 3 and parts[0] == 'kernel' and parts[1] in FRAMEWORK_TREES:
        return '/'.join([layout['framework'], FRAMEWORK_DOC_DIR, *parts[1:]])
    if profile_rel and (repo_rel == profile_rel or repo_rel.startswith(profile_rel + '/')):
        rest = repo_rel[len(profile_rel):].lstrip('/')
        base = layout['platform'] + '/' + PLATFORM_PROFILE_DIR
        return base + ('/' + rest if rest else '')
    return None


def _is_local_target(target):
    """只接受本地相对链接：锚点、外部 scheme、协议相对与绝对路径都不改写。"""
    return bool(target) and not target.startswith('#') and not target.startswith('//') \
        and not _is_absolute_target(target) and not _SCHEME.match(target)


def _needs_brackets(target):
    """目标含空格时用尖括号包起来；含尖括号的路径原样保留，避免嵌套。"""
    return ' ' in target and '<' not in target and '>' not in target


def _relative_link(path, base):
    """目标侧相对链接（``/`` 分隔）；跨盘符等无法表达时返回 None。"""
    try:
        relative = os.path.relpath(str(path), str(base))
    except ValueError:
        return None
    relative = relative.replace(os.sep, '/')
    return None if Path(relative).is_absolute() else relative


def _relative_posix(path, base):
    """``path`` 相对 ``base`` 的 posix 形式；不在 ``base`` 内返回 None。"""
    try:
        relative = Path(path).relative_to(Path(base))
    except ValueError:
        return None
    return relative.as_posix()


def _join(prefix, relative):
    """拼接回执标签，避免空段与重复斜杠。"""
    if not prefix:
        return relative
    if not relative:
        return prefix
    return prefix + '/' + relative


def _write_new(path, data):
    """新建文件（``xb``）：目标已存在就失败，绝不覆盖。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('xb') as stream:
        stream.write(data)


def _initialize_state(state):
    """建立与 ``init`` 一致的空 Store/Governance/Topics/Runtime。"""
    from .governance import Governance
    from .runtime.service import Runtime
    from .runtime.store import Store
    from .runtime.topics import Topics
    database = state / 'runtime.sqlite3'
    store = Store(database)
    Governance(store)
    Topics(store)
    Runtime(store)
    from .work_round import WorkRounds
    WorkRounds(state.parent, db=database)
    return {'database': STATE_DIRNAME + '/runtime.sqlite3',
            'initialized': ['governance', 'topics', 'runtime', 'work_round'],
            'empty': True,
            'note': '新建空服务；没有任何专题、审批或运行记录。'}


def _measure_root(dest):
    """测量目标根入口材料：逐文件 sha256/bytes，Markdown 另给 UTF-16 字符数。"""
    files = []
    for entry in sorted(dest.iterdir(), key=lambda path: path.name):
        if entry.is_symlink() or not entry.is_file():
            continue
        raw = entry.read_bytes()
        markdown = entry.suffix.lower() in MARKDOWN_SUFFIXES
        record = {'path': entry.name, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest(),
                  'markdown': markdown}
        if markdown:
            record['utf16_chars'] = len(raw.decode('utf-8', errors='replace').encode('utf-16-le')) // 2
        files.append(record)
    entry_documents = [record for record in files if record['markdown']]
    return {'path': '.', 'files': files, 'file_count': len(files),
            'bytes': sum(record['bytes'] for record in files),
            'entry_documents': [record['path'] for record in entry_documents],
            'entry_document_bytes': sum(record['bytes'] for record in entry_documents),
            'entry_document_utf16_chars': sum(record['utf16_chars'] for record in entry_documents),
            'scope': '只测量目标根的直接文件；子目录内容见 files 回执。'}


def _measure_entries(dest):
    """测量根路由的每个 entry 与 required 的真实字节。

    这些是生成文件的实测大小，不是宿主首轮注入，也不能据此声称规则已加载。
    """
    routes, entry_bytes, required_bytes = [], 0, 0
    for document in _named_documents(dest, CONTEXT_ROUTES_NAME):
        data = _load_json(document.read_text(encoding='utf-8', errors='replace'))
        if not isinstance(data, dict) or not isinstance(data.get('routes'), list):
            continue
        for route in data['routes']:
            if not isinstance(route, dict):
                continue
            entry = _measure_file(dest, route.get('entry'))
            required = [_measure_file(dest, value)
                        for value in route.get('required') or [] if isinstance(value, str)]
            routes.append({'manifest': document.relative_to(dest).as_posix(),
                           'id': route.get('id'), 'entry': entry,
                           'required': [item for item in required if item]})
            entry_bytes += (entry['bytes'] or 0) if entry else 0
            required_bytes += sum(item['bytes'] or 0 for item in required if item)
    return {'routes': routes, 'entry_bytes': entry_bytes, 'required_bytes': required_bytes,
            'note': '实测生成文件的字节；不是宿主首轮注入，也不证明宿主已加载。'}


def _measure_file(dest, value):
    """测量清单里的一个路径；绝对路径与工作区外文件标出 ``workspace_local``。"""
    if not isinstance(value, str) or not value.strip():
        return None
    path_part = value.partition('#')[0].split('?', 1)[0]
    if not path_part:
        return None
    path = Path(path_part) if _is_absolute_target(path_part) else (dest / path_part)
    record = {'path': value, 'present': path.is_file() and not path.is_symlink(),
              'workspace_local': None, 'bytes': None, 'sha256': None}
    try:
        resolved = path.resolve()
    except (OSError, ValueError):
        return record
    record['workspace_local'] = resolved.is_relative_to(dest)
    if not record['present']:
        return record
    raw = resolved.read_bytes()
    record['bytes'] = len(raw)
    record['sha256'] = hashlib.sha256(raw).hexdigest()
    if resolved.suffix.lower() in MARKDOWN_SUFFIXES:
        record['utf16_chars'] = len(raw.decode('utf-8', errors='replace').encode('utf-16-le')) // 2
    return record


# ---------------------------------------------------------------------------
# 只读校验
# ---------------------------------------------------------------------------


def validate_layout(root):
    """只读校验一个模板目录或已生成工作区的 Markdown 本地链接与机器可读清单。

    规则（精确边界）：

    * 只看 ``*.md`` 里的行内链接；围栏代码块与行内代码里的样例不算链接（Markdown 语义）；
      ``#锚点``、带 scheme 的目标与协议相对链接跳过。
    * 相对链接解析后落在 ``root`` 内：必须存在，否则报错。
    * 相对链接词法上在 ``root`` 内、解析后越界：符号链接逃逸，报错。
    * 相对链接解析后越出 ``root``：目标必须存在且位于某个含 ``kernel`` 目录的祖先仓库内
      （跨模板到框架仓库的引用），否则报错；能打开也只记为“外部引用”。
    * 绝对路径（含框架仓库绝对路径）：必须存在，且只能在框架仓库祖先内；即使打开也
      记为外部引用，**不计入工作区本地链接**——不把“指向框架仓库”当成工作区自足。
    * ``context_routes.json``：模板与生成项目都必须有且只有一份；``full_document`` 必须为
      true，``history_is_current_instruction`` 必须为 false；每条 route 的 ``entry`` 与
      ``required`` 都相对 ``root`` 解析并必须能打开（模板里指向框架 ``kernel``/``profiles``
      的路径按上面的跨仓库规则放行）。
    * 生成项目（``.autoresearch/layout-manifest.json`` 存在）：根必须还有 ``AGENTS.md``、
      ``RULES.md``、``DOC_MAINTENANCE.md``，至少一份 ``reading_required.json``，且路由里的
      路径必须是工作区本地路径——不能用框架外部路径充当本项目的入口。
    * ``reading_required.json``：``entries[].path`` 相对其所在框架目录解析并必须能打开。
    * 不写文件、不改文件、不建 sidecar；不检查宿主是否加载。

    返回 ``{'ok', 'errors', 'errors_truncated', 'documents', 'links_checked', 'external_links',
    'framework_references', 'unresolved', 'patterns', 'routes_manifests', 'route_paths_checked',
    'reading_manifests', 'reading_paths_checked', 'read_only', 'scope'}``。
    """
    base = Path(root)
    if not base.is_dir():
        return {'ok': False, 'errors': ['根目录不存在：' + str(base)], 'errors_truncated': False,
                'documents': 0, 'links_checked': 0, 'external_links': [], 'framework_references': 0,
                'unresolved': [], 'patterns': [], 'routes_manifests': 0, 'route_paths_checked': 0,
                'reading_manifests': 0, 'reading_paths_checked': 0, 'read_only': True}
    root_path = base.resolve()
    generated = (root_path / STATE_DIRNAME / MANIFEST_NAME).is_file()
    errors = []
    from .workspace_layout import resolve_layout
    try:
        resolve_layout(root_path)
    except (ValueError, OSError) as exc:
        errors.append('工作区布局标记无效：' + str(exc))
    documents, checked, references, external, patterns, unresolved, link_errors, _, _ = (
        _scan_markdown_links(root_path))
    errors.extend(link_errors)
    routes = _validate_context_routes(root_path, require_local=generated)
    reading = _validate_reading_plans(root_path)
    errors.extend(routes['errors'])
    errors.extend(reading['errors'])
    errors.extend(_structure_errors(root_path, generated, routes, reading))
    truncated = len(errors) > MAX_LINK_ERRORS
    return {'ok': not errors, 'errors': errors[:MAX_LINK_ERRORS], 'errors_truncated': truncated,
            'documents': documents, 'links_checked': checked, 'external_links': external,
            'framework_references': references, 'unresolved': unresolved, 'patterns': patterns,
            'routes_manifests': routes['manifests'], 'route_paths_checked': routes['paths_checked'],
            'reading_manifests': reading['manifests'], 'reading_paths_checked': reading['paths_checked'],
            'read_only': True,
            'scope': '只检查 Markdown 本地链接、绝对路径、context_routes.json 的布尔与路径、'
                     'reading_required.json 的路径；不计入工作区本地链接的外部引用单独列出；'
                     '含尖括号的命名模式（如 <热件>_cold）只登记不判错；未检查宿主是否加载。'}


_ANALYSIS_INDEX = 'AutoDL实验/实验分析/_INDEX.md'


def _index_topic_reference(target):
    # Only the fixed directory, a single ordinary topic ID and one Markdown basename.
    if not re.fullmatch(r'topics/[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}/[\w-]{1,200}\.md', target):
        return False
    return not any(re.fullmatch(r'(?i:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])', part.split('.')[0])
                   for part in target.split('/')[1:])


def _scan_markdown_links(root_path, tolerate=None, *, skip=None, skipped=None, selected=None, verified_index=None, unchecked=None):
    """扫描 Markdown 本地链接；``tolerate`` 只决定**普通缺失引用**是否单列。

    返回 ``(documents, checked, references, external, patterns, unresolved, errors,
    tolerated, warnings)``。``tolerate`` 为 None 时与 ``validate_layout`` 原循环完全一致；
    非 None 时由回调按结构化结果（来源文档、目标词法路径）判断是否放行，绝不按错误
    字符串过滤。越界、无法解析、符号链接逃逸与非缺失状态永远进入 ``errors``。
    ``skip`` 仅用于运行时在**读取正文前**按工作区相对位置跳过历史快照文档，被跳过的路径
    收集到 ``skipped``（若提供），``documents`` 只统计实际扫描的文档；完整校验不传 ``skip``。
    """
    errors, unresolved, external, patterns = [], [], [], []
    tolerated, warnings = [], []
    documents = checked = references = 0
    for document in (_markdown_documents(root_path) if selected is None else selected):
        label = document.relative_to(root_path).as_posix()
        if skip is not None and skip(document, label):
            if skipped is not None:
                skipped.append(label)
            continue
        documents += 1
        index_scope = verified_index is not None and label == _ANALYSIS_INDEX
        if index_scope:
            if document.read_bytes() != verified_index:
                errors.append(label + '：索引在验证后变化')
                continue
            text = verified_index.decode('utf8')
            # Only table rows following the exact immutable separator qualify, not header comments.
            links = []
            in_table = False
            for line in text.splitlines():
                row = in_table and line.strip().startswith('|')
                links.extend((token, row) for token in _link_targets(line))
                if line == '|---|---|---|---|---|':
                    in_table = True
        else:
            text = document.read_text(encoding='utf-8', errors='replace')
            links = ((token, False) for token in _link_targets(text))
        for raw_target, row in links:
            target = raw_target[1:-1] if len(raw_target) > 1 and raw_target.startswith('<') and raw_target.endswith('>') else raw_target
            if index_scope and target != 'topics/AGENTS.md':
                if row and _index_topic_reference(target):
                    unchecked.append(label)
                    continue
                if target not in ('WAITING.md','MECHANISMS.md'):
                    errors.append(label + '：索引引用路径异常或不在允许范围')
                    continue
            if _skip_target(target):
                continue
            path_part = target.partition('#')[0].split('?', 1)[0]
            if not path_part:
                continue
            if _is_pattern_target(path_part):
                patterns.append({'document': label, 'target': path_part})
                continue
            outcome = _classify_path(root_path, document.parent, path_part, label)
            if outcome['status'] == 'ok_local':
                checked += 1
            elif outcome['status'] == 'ok_external':
                external.append(outcome['record'])
                references += 1
            elif outcome['status'] == 'unresolved':
                unresolved.append(outcome['record'])
                errors.append(outcome['message'])
            elif outcome['status'] == 'missing' and tolerate is not None:
                category = tolerate(document, path_part, label)
                if category:
                    tolerated.append({'document': label, 'target': path_part,
                                      'raw_target': raw_target, 'category': category,
                                      'reason': '用户实验专题证据/历史副本中的普通缺失引用；'
                                                '仅运行时布局放行，完整文档校验仍会失败'})
                    warnings.append(outcome['message'] + '（' + category
                                    + '；仅运行时布局放行，完整文档校验仍失败）')
                else:
                    errors.append(outcome['message'])
            else:
                errors.append(outcome['message'])
    return (documents, checked, references, external, patterns, unresolved, errors,
            tolerated, warnings)


# 只适用于以下逐字核过的模板。行号为模板一基行号，区间左闭右开；
# 新版模板必须重新核定写面。未列入的段落（含嵌入台账的规则）保持原文。
_LEDGER_SLOTS = {
    'AutoDL实验/实验分析/WAITING.md': (
        '6cd26782b5ff7bd45fca3e5f6b316aefd9180583bd14dafe84b5c65ebdfd49fc',
        [(52, 54, 'waiting')]),
    'AutoDL实验/实验分析/_INDEX.md': (
        '12fd96cb1f411b37710ab131ef553471ef1eb3dc98d06d85eaeb65f5a5ec2da8',
        [(11, 12, 'intro'), (17, 18, 5)]),
    'AutoDL实验/实验记录/EXPERIMENT_LOG.md': (
        '666efb4dad591a9593fbae56484f489a6239c62bedb1a927c75d1d2844d63828',
        [(108, 109, 3), (116, 117, 5), (123, 123, 'sessions')]),
    'AutoDL实验/实验记录/EXPERIMENT_STATUS.md': (
        '9eed6c74ffd88e5b67be75274cccff0be3a55ff518dce83244316da48fba5b82',
        [(63, 64, 10), (103, 103, 'runs')]),
    'AutoDL实验/框架/REQUESTS.md': (
        'aefecb64235a086caef10ddf8cb22296a56ce66a50976ce0ca41d8d6ae6844b3',
        [(38, 40, 'summary'), (47, 49, 5), (66, 67, 'issues'), (86, 86, 'issues')]),
}


def _ledger_update(item, raw):
    rel = item['path']
    if rel not in _LEDGER_SLOTS:
        return False
    digest, slots = _LEDGER_SLOTS[rel]
    if (item.get('origin') != 'template' or item.get('source') != 'project/' + rel
            or item.get('sha256') != digest or item.get('source_sha256') != digest
            or item.get('rewritten') is not False):
        return False
    source = Path(__file__).resolve().parents[2] / 'project' / rel
    if source.resolve() != source or source.stat().st_nlink != 1:
        return False
    template = source.read_bytes()
    if hashlib.sha256(template).hexdigest() != digest or len(template) != item.get('bytes'):
        return False
    if b'\0' in raw or b'\xef\xbf\xbd' in raw:
        return False
    base = template.decode('utf8').splitlines()
    lines = raw.decode('utf8').rstrip('\r\n').splitlines()
    def row(line, width):
        cells = re.split(r'(?<!\\)\|', line)
        return len(cells) == width + 2 and not cells[0] and not cells[-1] and any(c.strip() for c in cells)
    def valid(kind, block):
        values = [line.strip() for line in block if line.strip()]
        if not values:
            return kind not in ('LAST-EDIT:', 'CUMULATIVE-DELTA:', 'intro')
        if kind in ('LAST-EDIT:', 'CUMULATIVE-DELTA:'):
            return (block[0].startswith(kind) and block[0][len(kind):].strip()
                    and all(x.startswith(' ') for x in block[1:]) and '-->' not in ''.join(block))
        if kind == 'intro':
            return values == [base[10].removeprefix('当前没有研究结论。')]
        if kind == 'waiting':
            return (values[0].startswith('### W') and all(x.startswith(('### W', '- ')) for x in values)
                    and all('登记：' in x and '状态：' in x and i+1 < len(values) and values[i+1].startswith('- ')
                            for i,x in enumerate(values) if x.startswith('### W')))
        if kind == 'sessions':
            return values[0].startswith('## 会话 ') and not any(x.startswith('# ') for x in values)
        if kind == 'issues':
            return bool(re.match(r'## \d+', values[0])) and not any(x.startswith('# ') for x in values)
        if kind == 'summary':
            return all(row(x, 4) or x.startswith('>') for x in values)
        if kind == 'runs':
            return all(row(x, 10) for x in values)
        return all(row(x, kind) for x in values)

    pos = cursor = 0
    for start, stop, kind in [(3, 4, 'LAST-EDIT:'), (6, 8, 'CUMULATIVE-DELTA:')
                              if base[6].startswith(' ') else (6, 7, 'CUMULATIVE-DELTA:'), *slots]:
        fixed = base[cursor:start-1]
        if lines[pos:pos+len(fixed)] != fixed:
            return False
        pos += len(fixed)
        cursor = stop - 1
        try:
            end = lines.index(base[cursor], pos) if cursor < len(base) else len(lines)
        except ValueError:
            return False
        block = lines[pos:end]
        if block != base[start-1:cursor] and not valid(kind, block):
            return False
        pos = end
    return lines[pos:] == base[cursor:]


def _companion_inputs(root, layout, managed):
    """不能据目录名判定哪个专题已解封；不进入任何具体专题。"""
    boundaries = {root / layout.topics, root / 'topics', root / 'AutoDL实验/实验分析/topics'}
    def checked(path):
        path = Path(os.path.normpath(path))
        if not path.is_relative_to(root):
            raise ValueError('受管路径越界：' + str(path))
        for folder in boundaries:
            if path.is_relative_to(folder) and path not in (folder, folder / 'AGENTS.md'):
                raise ValueError('受管材料或必需依赖涉及隔离专题，拒绝读取：' + str(path))
        cursor = root
        for part in path.relative_to(root).parts:
            cursor /= part
            if _is_symlink(cursor):
                raise ValueError('受管材料或依赖含链接：' + str(cursor))
        if path.resolve() != path or (path.is_file() and path.stat().st_nlink != 1):
            raise ValueError('受管材料或依赖路径不唯一：' + str(path))
        return path

    # 仅发现现行机器清单的重名冲突，不进入专题树、不打开未知清单。
    names = {CONTEXT_ROUTES_NAME: [], READING_PLAN_NAME: []}
    def fail(error):
        raise error
    embedded = _embedded_source(root)
    for current, dirs, files in os.walk(root, onerror=fail):
        if Path(current) == Path(root) and embedded and 'framework' in dirs:
            dirs.remove('framework')
        base = Path(current)
        dirs[:] = [d for d in dirs if d not in EXCLUDED_DIR_NAMES
                   and d.casefold() not in DISCOVERY_HISTORY_DIR_NAMES
                   and base / d not in boundaries and not _is_symlink(base / d)]
        for name in names.keys() & set(files):
            doc = checked(base / name)
            if doc.relative_to(root).as_posix() not in managed:
                raise ValueError('非受管的现行清单，拒绝读取：' + str(doc))
            names[name].append(doc)
    if any(len(paths) != 1 for paths in names.values()):
        raise ValueError('现行路由与必读清单必须各有且仅有一份')
    if not managed:
        raise ValueError('缺少受管文件清单')
    paths = {checked(root / name) for name in managed | set(GENERATED_ROOT_DOCUMENTS)}
    def dependency(base, value):
        if not isinstance(value, str) or not value.strip():
            return
        target = value.partition('#')[0].split('?', 1)[0]
        if '{topic}' in target:
            checked(base / target.split('{topic}', 1)[0])
            return
        paths.add(checked(base / target))
    for name, (doc,) in names.items():
        data = json.loads(doc.read_text(encoding='utf-8'))
        if not isinstance(data, dict):
            raise ValueError('现行清单不是对象')
        if name == CONTEXT_ROUTES_NAME:
            for route in data.get('routes') or []:
                if isinstance(route, dict):
                    dependency(root, route.get('entry'))
                    for value in route.get('required') or []:
                        dependency(root, value)
        else:
            base = doc.parent.parent if data.get('path_base') == 'framework' else root
            for entry in data.get('entries') or []:
                if isinstance(entry, dict):
                    dependency(base, entry.get('path'))
    manifest = json.loads((root / STATE_DIRNAME / MANIFEST_NAME).read_bytes())
    verified_index = None
    mismatches = []
    for item in manifest['files']:
        path = checked(root / item['path'])
        raw = path.read_bytes()
        if path == root / _ANALYSIS_INDEX:
            if verified_index is not None or not _ledger_update(item, raw):
                raise ValueError('索引结构或来源不符')
            verified_index = raw
            continue
        if hashlib.sha256(raw).hexdigest() != item.get('sha256') and not _ledger_update(item, raw):
            mismatches.append(item['path'] + ('（台账来源或结构不符）' if item['path'] in _LEDGER_SLOTS else ''))
    if mismatches:
        raise ValueError('受管文件与安装清单摘要不一致，需先核对：' + '、'.join(mismatches))
    return names, sorted(p for p in paths if p.suffix.lower() in MARKDOWN_SUFFIXES), verified_index


def validate_runtime_layout(root, *, companion=False):
    """只读的**运行时**布局校验：用于安装已有工作区与 kaggle_host 预检，不是完整文档校验。

    与 ``validate_layout`` 共用同一套链接/清单/阅读校验实现，但面向已有研究区的现实：

    * 现行清单唯一：``context_routes.json`` 与 ``reading_required.json`` 都按
      ``discover_named_documents`` 的现行面（排除相对 root 的 ``temp/`` ``archive/``
      ``历史/``）发现，各必须恰好一份；缺失、重复或路径基准/字段损坏一律阻断。
    * 保留全部框架必需与受管文档的链接校验：根入口、框架文档、profile、现行清单与
      阅读登记、以及 manifest 登记的受管文件里的缺失/越界/无法解析链接照旧报错；受管文件本身也必须存在。
    * 布局标记与清单归属必须通过：布局标记按 ``resolve_layout`` 校验；布局清单必须
      存在、可解析、format=1/profile=agent-harness，``framework_root`` 指向结构上可用的
      框架仓库且与当前框架仓库同根（不跨根）；清单 ``files`` 路径必须为不重复的非空
      相对标签，且登记的受管文件必须存在。
    * 按工作区相对位置跳过**非受管、非现行必读或路由依赖**的 ``temp/`` ``archive/``
      ``历史/`` 下 Markdown 快照：在读取正文前跳过，不打开旧副本、不解析或访问其外部
      目标，只统计 ``skipped_history_documents`` 并写入摘要警告；正式 ``validate_layout``
      / ``layout-check`` 与新建仍完整检查这些目录。
    * **仅**当普通缺失引用同时满足下列条件时，才不计入 ``errors``，改列入独立的
      ``tolerated_missing`` 与 ``warnings``：来源文档是用户的实验专题证据（布局
      ``topics`` 目录下具体专题内的文档，不含 ``topics/AGENTS.md`` 一类受管入口）或
      用户研究历史副本（历史/临时目录或布局 ``worktrees`` 下的非受管文档）；目标是
      工作区内相对路径的普通缺失，不是绝对路径、不是越界/词法越出、不是符号链接，
      且缺失目标不是根入口/框架/profile/受管文件。越界、无法解析、歧义、必要文档或
      核心配置损坏仍阻断。
    * 返回 ``validation_mode='runtime'``、``full_document_validation=False``、
      ``documents_validated=False`` 与摘要警告，明确不把完整文档校验说成通过；
      完整 ``validate_layout`` / ``layout-check`` 语义不变。
    """
    base = Path(root)
    if not base.is_dir():
        return {'ok': False, 'errors': ['根目录不存在：' + str(base)], 'errors_truncated': False,
                'documents': 0, 'links_checked': 0, 'external_links': [], 'framework_references': 0,
                'unresolved': [], 'patterns': [], 'routes_manifests': 0, 'route_paths_checked': 0,
                'reading_manifests': 0, 'reading_paths_checked': 0, 'read_only': True,
                'validation_mode': 'runtime', 'full_document_validation': False,
                'documents_validated': False, 'warnings': [], 'warnings_truncated': False,
                'warning_count': 0, 'tolerated_missing': [], 'tolerated_missing_count': 0,
                'history_manifests': {}, 'skipped_history_documents': 0,
                'scope': '运行时布局校验（已有工作区）；不计为完整文档校验通过。'}
    root_path = base.resolve()
    errors = _runtime_manifest_errors(root_path)
    from .workspace_layout import resolve_layout
    try:
        layout = resolve_layout(root_path)
    except (ValueError, OSError) as exc:
        layout = None
        errors.append('工作区布局标记无效：' + str(exc))
    managed = _manifest_managed_paths(root_path)
    names = selected = verified_index = None
    unchecked = []
    if companion:
        if not errors:
            try:
                names, selected, verified_index = _companion_inputs(root_path, layout, managed)
            except (ValueError, OSError, TypeError, KeyError) as exc:
                errors.append('六组件预检拒绝：' + str(exc))
        if errors:
            return {'ok': False, 'errors': errors[:MAX_LINK_ERRORS], 'read_only': True,
                    'validation_mode': 'companion', 'full_document_validation': False,
                    'documents_validated': False}
    protected = set() if companion else _runtime_current_dependencies(root_path, managed)
    skipped_history = []
    if companion or layout is None:
        tolerate = None
    else:
        def tolerate(document, path_part, label):
            return _runtime_tolerated_missing_category(root_path, document, path_part, layout,
                                                       managed, protected)
    (documents, checked, references, external, patterns, unresolved, link_errors,
     tolerated, link_warnings) = _scan_markdown_links(
        root_path, tolerate=tolerate, skip=None if companion else _runtime_history_skip(root_path, protected),
        skipped=skipped_history, selected=selected, verified_index=verified_index, unchecked=unchecked)
    errors.extend(link_errors)
    warnings = list(link_warnings)
    if unchecked:
        warnings.append(f'实例索引有 {len(unchecked)} 个专题引用仅核对词法边界，不访问专题，目标存在性和内容未核验。')
    if skipped_history:
        warnings.append('已跳过 ' + str(len(skipped_history))
                        + ' 份非受管、非现行必读/路由依赖的 temp/archive/历史快照 Markdown'
                        '（未打开、未解析其链接；正式 layout-check 与新建仍完整校验）：'
                        + '、'.join(skipped_history[:20])
                        + (' 等' if len(skipped_history) > 20 else ''))
    history_manifests = {} if companion else _runtime_history_manifests(root_path)
    for name, paths in history_manifests.items():
        warnings.append('已忽略 ' + str(len(paths)) + ' 份历史/临时目录中的 ' + name
                        + ' 副本（不参与现行清单唯一性，也不作为现行必读契约）：'
                        + '、'.join(paths))
    routes = _validate_context_routes(root_path, require_local=True, current_only=True, scoped=names)
    reading = _validate_reading_plans(root_path, current_only=True, scoped=names)
    errors.extend(routes['errors'])
    errors.extend(reading['errors'])
    errors.extend(_runtime_structure_errors(root_path, routes, reading))
    truncated = len(errors) > MAX_LINK_ERRORS
    return {'ok': not errors, 'errors': errors[:MAX_LINK_ERRORS], 'errors_truncated': truncated,
            'documents': documents, 'links_checked': checked, 'external_links': external,
            'framework_references': references, 'unresolved': unresolved, 'patterns': patterns,
            'routes_manifests': routes['manifests'], 'route_paths_checked': routes['paths_checked'],
            'reading_manifests': reading['manifests'], 'reading_paths_checked': reading['paths_checked'],
            'read_only': True, 'validation_mode': 'companion' if companion else 'runtime',
            'full_document_validation': False, 'documents_validated': False,
            'warnings': warnings[:MAX_LINK_ERRORS],
            'warnings_truncated': len(warnings) > MAX_LINK_ERRORS,
            'warning_count': len(warnings),
            'tolerated_missing': tolerated[:MAX_LINK_ERRORS],
            'unverified_topic_references': len(unchecked),
            'tolerated_missing_count': len(tolerated),
            'history_manifests': history_manifests,
            'skipped_history_documents': len(skipped_history),
            'scope': '六组件只核受管材料与必需依赖，不读取具体专题。' if companion else '运行时布局校验（已有工作区）：检查现行 context_routes/reading_required '
                     '各恰好一份、全部必读材料与占位前缀、布局标记、清单归属、根入口及框架/'
                     '受管文档链接与存在性；按相对位置跳过非受管、非现行必读/路由依赖的'
                     ' temp/archive/历史快照 Markdown（不打开旧副本）；仅将用户实验专题证据/'
                     '历史副本中的普通缺失引用单列为 tolerated_missing 与 warnings，不代表'
                     '完整文档校验通过（validate_layout/layout-check 仍为全量口径）；'
                     '未检查宿主是否加载。'}


def _runtime_manifest_errors(root):
    """运行时校验：布局清单是现成工作区的归属来源，缺失/损坏/跨结构一律阻断。"""
    path = root / STATE_DIRNAME / MANIFEST_NAME
    if _is_symlink(path) or not path.is_file():
        return ['缺少布局清单 .autoresearch/layout-manifest.json：运行时校验只接受已安装的现有工作区']
    data = _load_json(path.read_text(encoding='utf-8', errors='replace'))
    if not isinstance(data, dict):
        return ['布局清单不是合法 JSON 对象：.autoresearch/layout-manifest.json']
    errors = []
    if data.get('format') != 1 or data.get('profile') != 'agent-harness':
        errors.append('布局清单格式不受支持：只接受 format=1 的 agent-harness 工作区')
    declared = data.get('framework_root')
    if not isinstance(declared, str) or not declared.strip():
        errors.append('布局清单缺少 framework_root，无法确认归属')
    else:
        try:
            framework = Path(declared).resolve()
        except (OSError, ValueError):
            errors.append('布局清单归属无法解析：framework_root')
        else:
            if not framework.is_dir() or not _looks_like_framework(framework):
                errors.append('布局清单归属无效：framework_root 不是可用的框架仓库目录')
            else:
                current = Path(__file__).resolve().parents[2]
                if (os.path.normcase(os.path.realpath(str(framework)))
                        != os.path.normcase(os.path.realpath(str(current)))):
                    errors.append('布局清单归属不一致：framework_root 与当前框架仓库不同根（跨根）：'
                                  + str(framework))
    files = data.get('files')
    if not isinstance(files, list):
        errors.append('布局清单 files 必须是数组')
    else:
        seen = set()
        for entry in files:
            relative = entry.get('path') if isinstance(entry, dict) else None
            if not isinstance(relative, str) or not relative or relative in seen:
                errors.append('布局清单 files 路径无效或重复')
                break
            try:
                rel_path = Path(relative)
                if rel_path.is_absolute() or '..' in rel_path.parts:
                    errors.append('布局清单 files 路径必须是工作区内相对路径')
                    break
            except (OSError, ValueError):
                errors.append('布局清单 files 路径无效或重复')
                break
            seen.add(relative)
            try:
                present = (root / rel_path).is_file() and not _is_symlink(root / rel_path)
            except OSError:
                present = False
            if not present:
                errors.append('布局清单登记的受管文件缺失或不是常规文件：' + relative)
    return errors


def _manifest_managed_paths(root):
    """清单登记的受管文件相对路径集合（只读；清单损坏时返回空集，不吞掉清单错误）。"""
    path = root / STATE_DIRNAME / MANIFEST_NAME
    if _is_symlink(path) or not path.is_file():
        return set()
    try:
        data = json.loads(path.read_text(encoding='utf-8', errors='replace'))
    except (OSError, ValueError):
        return set()
    if not isinstance(data, dict) or not isinstance(data.get('files'), list):
        return set()
    return {entry['path'] for entry in data['files']
            if isinstance(entry, dict) and isinstance(entry.get('path'), str)}


def _runtime_history_manifests(root):
    """列出被现行面排除的历史/临时清单副本（只登记，不读取/不判错）。"""
    result = {}
    for name in (CONTEXT_ROUTES_NAME, READING_PLAN_NAME):
        current = set(discover_named_documents(root, name))
        skipped = [path.relative_to(root).as_posix() for path in _named_documents(root, name)
                   if path not in current]
        if skipped:
            result[name] = skipped
    return result


def _is_symlink(path):
    """路径自身是否为符号链接/junction（只读判断）。"""
    return path.is_symlink() or bool(getattr(path, 'is_junction', lambda: False)())


def _runtime_path_key(relative):
    """工作区相对路径的比较键（统一斜杠并忽略大小写）。"""
    return relative.replace('\\', '/').casefold()


def _runtime_dependency_path(root, base, value):
    """把现行清单路径按词法转为工作区相对键；不解析符号链接、不访问目标。"""
    if not isinstance(value, str) or not value.strip():
        return None
    if _SCHEME.match(value) and not _is_absolute_target(value):
        return None
    path_part = value.partition('#')[0].split('?', 1)[0]
    if not path_part or _is_pattern_target(path_part):
        return None
    try:
        candidate = Path(path_part) if _is_absolute_target(path_part) else Path(base) / path_part
        relative = Path(os.path.normpath(str(candidate))).relative_to(root)
    except (OSError, ValueError):
        return None
    return _runtime_path_key(relative.as_posix())


def _runtime_current_dependencies(root, managed):
    """现行受管文件与现行路由/必读依赖的工作区相对键（只读现行清单，不碰历史副本）。"""
    protected = {_runtime_path_key(path) for path in managed}
    protected.update(_runtime_path_key(name) for name in GENERATED_ROOT_DOCUMENTS)
    for document in discover_named_documents(root, CONTEXT_ROUTES_NAME):
        data = _load_json(document.read_text(encoding='utf-8', errors='replace'))
        if not isinstance(data, dict) or not isinstance(data.get('routes'), list):
            continue
        for route in data['routes']:
            if not isinstance(route, dict):
                continue
            values = [route.get('entry')]
            if isinstance(route.get('required'), list):
                values.extend(route['required'])
            for value in values:
                key = _runtime_dependency_path(root, root, value)
                if key:
                    protected.add(key)
    for document in discover_named_documents(root, READING_PLAN_NAME):
        data = _load_json(document.read_text(encoding='utf-8', errors='replace'))
        if not isinstance(data, dict) or not isinstance(data.get('entries'), list):
            continue
        base_kind = data.get('path_base', 'workspace')
        if base_kind not in READING_PATH_BASES:
            continue
        base = document.parent.parent if base_kind == 'framework' else root
        for entry in data['entries']:
            if not isinstance(entry, dict):
                continue
            value = entry.get('path')
            if isinstance(value, str) and r'{topic}' in value:
                continue
            key = _runtime_dependency_path(root, base, value)
            if key:
                protected.add(key)
    return protected


def _runtime_history_skip(root, protected):
    """运行时按工作区相对位置跳过非受管、非现行必读/路由依赖的历史快照 Markdown。"""
    def skip(document, label):
        relative = document.relative_to(root)
        if not any(part.casefold() in DISCOVERY_HISTORY_DIR_NAMES
                   for part in relative.parts[:-1]):
            return False
        return _runtime_path_key(relative.as_posix()) not in protected
    return skip


def _runtime_protected_target(target_rel):
    """缺失目标若属于根入口/框架/平台受管区域，不允许按普通用户研究引用放行。"""
    parts = [part.casefold() for part in target_rel.split('/')]
    if len(parts) == 1 and parts[0] in {name.casefold() for name in GENERATED_ROOT_DOCUMENTS}:
        return True
    if len(parts) >= 2 and parts[0] == FRAMEWORK_TOP.casefold() and parts[1] == FRAMEWORK_DOC_DIR.casefold():
        return True
    profile_parts = PLATFORM_PROFILE_DIR.casefold().split('/')
    if (len(parts) > len(profile_parts) and parts[0] == PLATFORM_TOP.casefold()
            and parts[1:1 + len(profile_parts)] == profile_parts):
        return True
    return False


def _runtime_tolerated_missing_category(root, document, path_part, layout, managed,
                                        protected=()):
    """判断一个普通缺失引用是否属于用户专题证据/历史副本；返回类别或 None（阻断）。

    只接受结构化条件：来源文档类别 + 目标为工作区内普通相对路径（非绝对、非越界、
    非符号链接）+ 缺失目标不是受管/现行路由/必读依赖。绝不按错误字符串过滤。
    """
    try:
        relative = document.relative_to(root)
    except ValueError:
        return None
    if (relative.as_posix() in managed
            or _runtime_path_key(relative.as_posix()) in protected):
        return None
    if _is_absolute_target(path_part):
        return None
    try:
        candidate = Path(os.path.normpath(str(document.parent / path_part)))
        resolved = (document.parent / path_part).resolve()
    except (OSError, ValueError, RuntimeError):
        return None
    if not candidate.is_relative_to(root) or not resolved.is_relative_to(root):
        return None
    if candidate.is_symlink() or _is_symlink(candidate):
        return None
    try:
        target_rel = candidate.relative_to(root).as_posix()
    except ValueError:
        return None
    if (target_rel in managed or _runtime_path_key(target_rel) in protected
            or _runtime_protected_target(target_rel)):
        return None
    history_dirs = {name.casefold() for name in DISCOVERY_HISTORY_DIR_NAMES}
    if any(part.casefold() in history_dirs for part in relative.parts[:-1]):
        return 'history-copy'
    try:
        under_topics = relative.relative_to(Path(layout.topics))
    except ValueError:
        under_topics = None
    if under_topics is not None and len(under_topics.parts) >= 2:
        return 'user-topic-evidence'
    try:
        relative.relative_to(Path(layout.worktrees))
    except ValueError:
        return None
    return 'user-worktree-copy'


def _runtime_structure_errors(root, routes, reading):
    """运行时结构：现行路由与必读清单各恰好一份、根入口齐全。"""
    errors = []
    if routes['manifests'] == 0:
        errors.append('缺少现行 context_routes.json：运行时校验要求现行面恰好一份机器可读路由清单')
    elif routes['manifests'] > 1:
        errors.append('发现多份现行 context_routes.json（' + str(routes['manifests'])
                      + ' 份）：缺少唯一现行入口')
    if reading['manifests'] == 0:
        errors.append('缺少现行 reading_required.json：运行时校验要求现行面恰好一份必读清单')
    elif reading['manifests'] > 1:
        errors.append('发现多份现行 reading_required.json（' + str(reading['manifests'])
                      + ' 份）：必读契约歧义，不挑选一份')
    for name in GENERATED_ROOT_DOCUMENTS:
        path = root / name
        if _is_symlink(path) or not path.is_file():
            errors.append('生成项目缺少根入口文件：' + name)
    return errors


def _classify_path(root, containing_directory, path_text, label):
    """把一个链接/清单路径分类：本地可打开、仅外部引用、缺失、越界或无法解析。"""
    absolute = _is_absolute_target(path_text)
    try:
        candidate = Path(path_text) if absolute else (Path(containing_directory) / path_text)
        resolved = candidate.resolve()
    except (OSError, ValueError):
        return {'status': 'unresolved',
                'record': {'document': label, 'target': path_text, 'reason': '路径在当前平台无法解析'},
                'message': label + '：路径无法解析 ' + path_text}
    if not resolved.exists():
        return {'status': 'missing', 'message': label + '：链接打不开 ' + path_text + '（目标不存在）'}
    if resolved.is_relative_to(root):
        return {'status': 'ok_local'}
    framework = _framework_root_for(root, resolved)
    if absolute:
        if framework is None:
            return {'status': 'escape',
                    'message': label + '：绝对路径不属于已声明的框架仓库 ' + path_text
                              + '（解析到 ' + str(resolved) + '）'}
        return {'status': 'ok_external', 'record': {'document': label, 'target': path_text,
                                                    'resolved': str(resolved),
                                                    'framework': str(framework)}}
    lexical = Path(os.path.normpath(str(Path(containing_directory) / path_text)))
    if lexical.is_relative_to(root):
        return {'status': 'escape',
                'message': label + '：链接经符号链接越出工作区 ' + path_text + '（解析到 ' + str(resolved) + '）'}
    if framework is None:
        return {'status': 'escape',
                'message': label + '：链接越出工作区且不属于框架仓库 ' + path_text + '（解析到 ' + str(resolved) + '）'}
    return {'status': 'ok_external', 'record': {'document': label, 'target': path_text,
                                                'resolved': str(resolved), 'framework': str(framework)}}


def _structure_errors(root, generated, routes, reading):
    """模板与生成项目都必须有且只有一份路由清单；生成项目还要有根入口与阅读登记。"""
    errors = []
    if routes['manifests'] == 0:
        errors.append('缺少 context_routes.json：模板与生成项目都必须各有一份机器可读路由清单')
    elif routes['manifests'] > 1:
        errors.append('发现多份 context_routes.json（' + str(routes['manifests'])
                      + ' 份）：只允许一份，多份时无法确定现行入口')
    if not generated:
        return errors
    for name in GENERATED_ROOT_DOCUMENTS:
        if not (root / name).is_file():
            errors.append('生成项目缺少根入口文件：' + name)
    if reading['manifests'] < 1:
        errors.append('生成项目缺少 reading_required.json：阅读登记没有落地')
    return errors


def _validate_context_routes(root, require_local=False, *, current_only=False, scoped=None):
    """校验组织路由清单：布尔边界与每条 entry/required 都能打开。

    ``current_only=True`` 时改用 ``discover_named_documents`` 的现行文档面（排除相对 root 的
    ``temp/``、``archive/``、``历史/``）；默认 False 仍用 ``_named_documents`` 查全树。
    """
    errors, manifests, checked = [], 0, 0
    documents = (scoped[CONTEXT_ROUTES_NAME] if scoped is not None else discover_named_documents(root, CONTEXT_ROUTES_NAME) if current_only
                 else _named_documents(root, CONTEXT_ROUTES_NAME))
    for document in documents:
        manifests += 1
        label = document.relative_to(root).as_posix()
        data = _load_json(document.read_text(encoding='utf-8', errors='replace'))
        if not isinstance(data, dict):
            errors.append(label + '：不是合法 JSON 对象')
            continue
        if data.get('full_document') is not True:
            errors.append(label + '：full_document 必须是 true（登记只接受整篇读取）')
        if data.get('history_is_current_instruction') is not False:
            errors.append(label + '：history_is_current_instruction 必须是 false（历史不是现行指令）')
        routes = data.get('routes')
        if not isinstance(routes, list) or not routes:
            errors.append(label + '：routes 必须是非空数组')
            continue
        for index, route in enumerate(routes):
            if not isinstance(route, dict):
                errors.append(label + '：routes[' + str(index) + '] 必须是对象')
                continue
            route_label = label + ' routes[' + str(route.get('id') or index) + ']'
            if route.get('full_document') is not None and route.get('full_document') is not True:
                errors.append(route_label + '：full_document 必须是 true')
            checked += _manifest_path(root, root, route.get('entry'), route_label + ' entry',
                                      errors, require_local)
            required = route.get('required')
            if not isinstance(required, list):
                errors.append(route_label + '：required 必须是字符串数组')
                continue
            for position, value in enumerate(required):
                checked += _manifest_path(root, root, value,
                                          route_label + ' required[' + str(position) + ']',
                                          errors, require_local)
    return {'errors': errors, 'manifests': manifests, 'paths_checked': checked}


def _validate_reading_plans(root, *, current_only=False, scoped=None):
    """校验阅读登记：``entries[].path`` 按清单声明的 ``path_base`` 解析后必须存在。

    ``current_only=True`` 时改用 ``discover_named_documents`` 的现行文档面（排除相对 root 的
    ``temp/``、``archive/``、``历史/``）；默认 False 仍用 ``_named_documents`` 查全树。

    基准规则（⛔ 不猜 cwd、⛔ 不读 layout-manifest 的 ``framework_root``）：
    ``path_base='workspace'`` ⇒ 相对工作区根；``path_base='framework'`` ⇒ 相对清单文件自己的
    框架目录（``document.parent.parent``），允许 ``../`` 但真实路径必须仍在工作区内。
    缺 ``path_base`` 的旧清单按 ``workspace`` 兼容（源清单行为），安装器新写的副本总是显式声明。

    专题占位路径（``{topic}``）：安装/新建时**还没有**任何专题实例，字面文件必然不存在；这里
    只校验占位符**前面的目录前缀**真实存在且在工作区内（"专题落点已就位"），⛔ 不把
    "还没有专题" 判成断链，也⛔ 不因此跳过前缀检查。实际文件是否存在由接手准入按当前
    **具体专题 id** 解析后判定（``topic_admission`` 的 ``{topic}`` 替换）。
    """
    errors, manifests, checked = [], 0, 0
    documents = (scoped[READING_PLAN_NAME] if scoped is not None else discover_named_documents(root, READING_PLAN_NAME) if current_only
                 else _named_documents(root, READING_PLAN_NAME))
    for document in documents:
        manifests += 1
        label = document.relative_to(root).as_posix()
        data = _load_json(document.read_text(encoding='utf-8', errors='replace'))
        if not isinstance(data, dict):
            errors.append(label + '：不是合法 JSON 对象')
            continue
        base_kind = data.get('path_base', 'workspace')
        if base_kind not in READING_PATH_BASES:
            errors.append(label + '：path_base 必须是 ' + '/'.join(READING_PATH_BASES)
                          + '，实际 ' + repr(base_kind))
            continue
        base = document.parent.parent if base_kind == 'framework' else root
        entries = data.get('entries')
        if not isinstance(entries, list):
            errors.append(label + '：entries 必须是数组')
            continue
        for index, entry in enumerate(entries):
            if not isinstance(entry, dict):
                errors.append(label + '：entries[' + str(index) + '] 必须是对象')
                continue
            value = entry.get('path')
            entry_label = label + ' entries[' + str(entry.get('id') or index) + '].path'
            if isinstance(value, str) and r'{topic}' in value:
                checked += _topic_placeholder_prefix(root, base, value, entry_label, errors)
                continue
            checked += _manifest_path(root, base, value, entry_label, errors)
    return {'errors': errors, 'manifests': manifests, 'paths_checked': checked}


def _topic_placeholder_prefix(root, base, value, label, errors):
    """校验 ``{topic}`` 路径的**前缀目录**：必须真实存在且仍在工作区内，返回 1/0（计数）。"""
    prefix = value.split(r'{topic}', 1)[0]
    try:
        candidate = (Path(base) / prefix).resolve() if prefix else Path(base).resolve()
    except (OSError, ValueError):
        errors.append(label + '：专题占位路径前缀无法解析 ' + value)
        return 0
    if not candidate.is_relative_to(Path(root).resolve()):
        errors.append(label + '：专题占位路径前缀越出工作区 ' + value)
        return 0
    if not candidate.is_dir():
        errors.append(label + '：专题占位路径前缀目录不存在 ' + value + '（解析到 ' + str(candidate) + '）')
        return 0
    return 1


def _manifest_path(root, base, value, label, errors, require_local=False):
    """校验清单里的一个路径；返回是否真的打开（用于计数）。"""
    if not isinstance(value, str) or not value.strip():
        errors.append(label + '：必须是非空字符串')
        return 0
    if _SCHEME.match(value) and not _is_absolute_target(value):
        errors.append(label + '：必须是本地相对路径，不能带 scheme：' + value)
        return 0
    path_part = value.partition('#')[0].split('?', 1)[0]
    outcome = _classify_path(root, base, path_part, label)
    if outcome['status'] == 'ok_local':
        return 1
    if outcome['status'] == 'ok_external':
        if require_local:
            errors.append(label + '：生成项目的路径必须是工作区本地路径，不能用框架外部路径：' + value)
            return 0
        return 1
    errors.append(outcome.get('message', label + '：路径不可用 ' + value))
    return 0


def _embedded_source(root):
    # Never mistake a registered source template for a research manifest.
    from .maintenance import embedded_framework
    return embedded_framework(Path(root), Path(__file__).resolve().parents[2])


def _documents(root):
    """列出参与校验的常规文件（跳过符号链接、缓存与状态目录），按相对路径排序。"""
    documents = []
    embedded = _embedded_source(root)
    for current, dirnames, filenames in os.walk(root, topdown=True, followlinks=False):
        if Path(current) == Path(root) and embedded and 'framework' in dirnames:
            dirnames.remove('framework')
        base = Path(current)
        dirnames[:] = sorted(name for name in dirnames
                             if name not in EXCLUDED_DIR_NAMES and not (base / name).is_symlink())
        for name in sorted(filenames):
            path = base / name
            if path.is_symlink() or not path.is_file():
                continue
            documents.append(path)
    documents.sort(key=lambda path: path.relative_to(root).as_posix())
    return documents


def _markdown_documents(root):
    """参与链接校验的 Markdown 文件。"""
    return [path for path in _documents(root) if path.suffix.lower() in MARKDOWN_SUFFIXES]


def _named_documents(root, name):
    """按文件名找机器可读清单（``context_routes.json`` / ``reading_required.json``）。"""
    return [path for path in _documents(root) if path.name == name]


#: **清单发现专用**：不在「当前文档面」的目录名（比较前 casefold；Windows 大小写不敏感）。
#: ⛔ 只用于 `discover_named_documents()`，不改 `_documents` / `_named_documents` 的通用口径
#: （安装复制、Markdown 链接校验、`_validate_reading_plans` 仍用全集，免得把历史件从校验里
#: 顺手放掉）。规则依据见 `discover_named_documents()` 的 docstring。
DISCOVERY_HISTORY_DIR_NAMES = frozenset({'temp', 'archive', '历史'})


def discover_named_documents(root, name):
    """清单发现专用：在显式 root 的**当前文档面**里找同名清单（0 / 1 / 多份交给调用方判）。

    为什么把 ``temp`` / ``archive`` / ``历史`` 排除在「当前契约」之外（依据现行项目规则，
    ⛔ 不是本轮新定的判据，也⛔ 不是「挑一份」）：

    1. ``project/temp/README.md`` §1–§2：``temp/`` 只放「只用一次 / 随时可以删」的临时件，
       ⛔ 不放要长期保留的东西，并明写「本目录内容随时可能被清空」 ⇒ 其中的同名副本
       **不可能是现行契约**。
    2. ``project/DOC_DESIGN.md`` §6：``archive/`` 是「被谁替代，就放在谁的旁边」的**历史
       归档**；同文件 §4 的判红也只判专题直接层、``archive/`` 历史件不追溯。
    3. ``project/AutoDL实验/实验记录/README.md`` §2：``历史/`` 是「写完不再改」的历史层，
       仍在维护的规则 / 台账留本层。
    4. 根 ``AGENTS.md``：不把历史归档当现行规则；``kernel/contracts/reading_policy.md``：
       归档 / 冷件 / 历史快照只在追溯时按编号查证 ⇒ 不在「现行必读」面。

    因此这里排除的是**相对显式 root 的目录名**：⛔ 不看 root 自身或祖先目录名
    （root 本来就可能位于系统 ``Temp`` 下），⛔ 不忽略规则未点名的其它目录
    （未知目录里的第二份活跃清单照样让调用方判歧义），⛔ 不按 mtime 挑、
    ⛔ 不为凑唯一去删改真实历史证据。

    通用枚举仍是 ``_named_documents``（本函数委托它，再按相对路径段过滤），所以
    「清单发现」与「链接校验 / 安装复制」两套口径各自独立。
    """
    root_path = Path(root)
    current = []
    for path in _named_documents(root_path, name):
        try:
            parts = path.relative_to(root_path).parts[:-1]
        except ValueError:  # 不在 root 内（正常不会发生）：不静默收下
            continue
        if any(part.casefold() in DISCOVERY_HISTORY_DIR_NAMES for part in parts):
            continue
        current.append(path)
    return current


#: 围栏代码块的开启标记：行首（允许缩进）连续 3 个以上反引号或波浪号。
_FENCE_OPEN = re.compile(r'(`{3,}|~{3,})')
#: 行内代码：同一行内成对的等长反引号串（`` `样例` ``）。
_INLINE_CODE = re.compile(r'(`+)([^\n]*?)\1')


def _blank(chunk):
    """把一段文本的非换行字符换成空格：长度与换行位置都不变。"""
    return re.sub(r'[^\n]', ' ', chunk)


def mask_markdown_code(text):
    """把围栏代码块与行内代码遮成空白，避免代码样例被当成 Markdown 链接。

    只遮「链接提取」用的那份文本，⛔ 不改原文件、⛔ 不改集合范围（仍全树、仍扫
    ``temp/`` / ``archive/``）、⛔ 不改错误上限：

    * 围栏：行首（允许缩进）3 个以上反引号或波浪号开启，遇到同字符且不短于开启串的
      行关闭；围栏内（含两条围栏行）整行遮成空白。
    * 行内：同一行内成对反引号包住的片段遮成空白。

    **遮罩保持原长度、保留所有换行**（非换行字符逐字换成空格），所以按 ``match`` 偏移
    用 ``masked.count('\\n', 0, match.start())`` 算出的行号与原文一致 —— 不把
    ``tools/check_repository.py::markdown_link_text`` 那种「围栏内只留 newline」的做法
    照搬，免得将来按偏移定位时行号映射错位。判据（哪些算围栏 / 行内）与该公开检查器一致，
    但运行时侧独立实现，**不动态 import 工具脚本**。
    """
    pieces = []
    fence = None
    for line in text.splitlines(keepends=True):
        stripped = line.lstrip(' \t')
        if fence is None:
            opening = _FENCE_OPEN.match(stripped)
            if opening:
                fence = opening.group(1)
                pieces.append(_blank(line))
                continue
            pieces.append(_INLINE_CODE.sub(lambda match: _blank(match.group(0)), line))
        else:
            if stripped.startswith(fence):
                fence = None
            pieces.append(_blank(line))
    return ''.join(pieces)


def _link_targets(text):
    """按出现顺序给出 Markdown 行内链接的原始目标文本。

    围栏代码块与行内代码里的样例不是链接，先由 ``mask_markdown_code`` 遮掉再提取；
    围栏外同样的字面（例如 ``[&](int)``）仍按链接校验，不做按字符串的豁免。
    """
    return [match.group('target') for match in _LINK.finditer(mask_markdown_code(text))]


def _skip_target(target):
    """锚点、协议相对链接与网络 scheme 不是本地路径；绝对路径要单独校验，不能跳过。"""
    if not target or target.startswith('#') or target.startswith('//'):
        return True
    if _is_absolute_target(target):
        return False
    return bool(_SCHEME.match(target))


def _is_absolute_target(value):
    """绝对路径：POSIX 根、Windows 盘符路径或 UNC 路径。"""
    return value.startswith('/') or value.startswith('\\') or bool(re.match(r'^[A-Za-z]:[\\/]', value))


def _is_pattern_target(value):
    """含尖括号的命名模式（如 ``<热件>_cold/INDEX.md``）是写法示例，不是真实路径。"""
    return '<' in value or '>' in value


def _looks_like_framework(path):
    """结构上像框架仓库：有 ``kernel/contracts`` 与 ``profiles``；只是名字像不算。"""
    try:
        return (Path(path) / 'kernel' / 'contracts').is_dir() and (Path(path) / 'profiles').is_dir()
    except OSError:
        return False


def _framework_roots(root):
    """已声明的框架仓库根。

    回执里的 ``framework_root`` 只有在结构上确实像框架仓库时才计入，避免用一条清单
    字段无限授权任意外部路径；含 ``kernel/contracts`` 与 ``profiles`` 的祖先始终计入。
    """
    roots = []
    manifest = Path(root) / STATE_DIRNAME / MANIFEST_NAME
    if manifest.is_file():
        data = _load_json(manifest.read_text(encoding='utf-8', errors='replace'))
        if isinstance(data, dict) and isinstance(data.get('framework_root'), str):
            declared = Path(data['framework_root'])
            if declared.is_dir() and _looks_like_framework(declared):
                roots.append(declared.resolve())
    for ancestor in (Path(root), *Path(root).parents):
        if _looks_like_framework(ancestor) and ancestor not in roots:
            roots.append(ancestor)
    return roots


def _framework_root_for(root, target):
    """``target`` 落在哪个已声明框架仓库内；都不在返回 None。"""
    for candidate in _framework_roots(root):
        try:
            if target.is_relative_to(candidate):
                return candidate
        except (OSError, ValueError):
            continue
    return None
