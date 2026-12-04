# GENERATED-BY: agent implementation, 2026-12-04 +08:00
# LAST-EDIT: 2026-12-04 +08:00
# PURPOSE: 从本地工作区按白名单导出 DSH 宿主插件直接层源码/测试/配置补丁的安全快照。
# ORIGIN: tools/publish_from_kaggle.py 的 find_secrets 与 tools/check_repository.py 的 PRIVATE 扫描口径。
# CUMULATIVE-DELTA: 首版。默认 dry-run；显式 --apply 才写 kernel/adapters/dsh-source；不自动清理目标。
"""白名单导出 DSH 宿主源码快照（只做筛选，不做部署）。

这个工具解决的问题不是「复制目录」，而是三件容易做错的事：

1. **只导出直接层源码/测试/配置补丁**，不把 `releases/`、`archive/`、`verification/`、
   `temp/`、`node_modules/`、`acceptance`、`loaded`、`profile` 和运行产物带出去。
2. **发布前按现有隐私口径扫描**：复用 `tools/publish_from_kaggle.find_secrets`
   与 `tools/check_repository.PRIVATE`。凭证/私钥/未授权身份命中就拒该文件（不打印命中值）。
3. **确定性去身份**：真实个人 channel id（`oc_`/`ou_`/`on_` + 32 hex）只在显式
   `--convert-channel-id` 时转成 `<PRIVATE_CHANNEL_ID>`；已知本机 root 转成
   `<WORKSPACE_ROOT>` / `<LOCAL_ROOT>`，裸工作区名转成 `<WORKSPACE_NAME>`，
   所有完整 UUID 转成 `<UUID>`、回执 message_id（`om_…`）转成 `om_<redacted>`，
   并逐条写转换记录。

导出的目录是**源码快照**，不是已部署插件，也不是可安装/可移植实现。参数化占位
没有还原，部分测试语义因此改变；工具不会声称这些源码能在新项目直接运行。

用法：

    python -X utf8 -B tools/export_dsh_source.py --src <本地工作区>
    python -X utf8 -B tools/export_dsh_source.py --src <本地工作区> --apply

默认 dry-run：只打印计划与阻断原因，不创建目标目录。`--apply` 只在目标为空时写入；
目标已有任何文件就拒绝，**不自动清理**。`MANIFEST.json` 记录每个文件的来源 sha、
导出 sha、状态、转换和依赖；`README.md` 明示快照不可部署。
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import stat
import sys
from datetime import datetime, timezone
from pathlib import Path

# 允许 `python tools/export_dsh_source.py` 直接执行时还找得到仓库根。
if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tools.check_repository import PRIVATE  # noqa: E402
from tools.publish_from_kaggle import find_secrets  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DEST = REPO_ROOT / "kernel" / "adapters" / "dsh-source"

#: 直接层白名单：只允许这些相对路径。每一份都是人工盘点过的源码/测试/配置/说明。
PLUGIN_WHITELIST = {
    "dsh-communication": (
        "README.md",
        "client.js",
        "client.test.mjs",
        "cordis.patch.yml",
        "core.mjs",
        "core.test.mjs",
        "entry-0.2.0.mjs",
        "entry-0.3.0.mjs",
        "host.test.mjs",
        "index.js",
        "package.json",
        "package.json.README.md",
        "prompt.mjs",
        "question-bridge.mjs",
        "question-bridge.test.mjs",
        "test-fixtures.mjs",
        "topic-binding.mjs",
        "topic-binding.test.mjs",
        "usage-view.mjs",
        "usage-view.test.mjs",
    ),
    "dsh-goal-observer": (
        "README.md",
        "apply-framework-input.mjs",
        "continuable-observer.mjs",
        "continuable-observer.test.mjs",
        "continuable-pool.test.mjs",
        "continuable.mjs",
        "framework-input.mjs",
        "framework-input.test.mjs",
        "install-continuable.mjs",
        "install-continuable.test.mjs",
    ),
    "dsh-plan-author": (
        "README.md",
        "index.mjs",
        "index.test.mjs",
        "install.mjs",
        "install.test.mjs",
        "prompt.mjs",
        "prompt.test.mjs",
        "result.mjs",
        "result.test.mjs",
        "testing-fixture.mjs",
    ),
    "dsh-framework-repair": (
        "README.md",
        "core.mjs",
        "core.test.mjs",
        "index.mjs",
        "index.test.mjs",
        "install.mjs",
        "install.test.mjs",
        "integration.test.mjs",
    ),
    "dsh-self-repair": (
        "README.md",
        "adapters.mjs",
        "chain.test.mjs",
        "core.mjs",
        "core.test.mjs",
        "host.mjs",
        "index.mjs",
        "install.mjs",
        "installer.test.mjs",
    ),
    "dsh-status-review": (
        "README.md",
        "binding.mjs",
        "binding.test.mjs",
        "continuable.mjs",
        "continuable.test.mjs",
        "core.mjs",
        "core.test.mjs",
        "focus-events.mjs",
        "focus-events.test.mjs",
        "focus-hook.mjs",
        "focus-hook.test.mjs",
        "focus.mjs",
        "focus.test.mjs",
        "host.mjs",
        "host.test.mjs",
        "index.mjs",
        "index.test.mjs",
        "install.mjs",
        "operation-guard.mjs",
        "operation-guard.test.mjs",
        "stream.mjs",
        "stream.test.mjs",
    ),
    "dsh-tool-catalog": (
        "README.md",
        "DESIGN.md",
        "adopt.mjs",
        "adopt.test.mjs",
        "catalog-core.mjs",
        "catalog-core.test.mjs",
        "index.js",
        "index.tools.test.mjs",
        "index.wiring.test.mjs",
        "install-lib.mjs",
        "install.mjs",
        "install.test.mjs",
    ),
    "dsh-topic-admission": (
        "README.md",
        "cordis.patch.yml",
        "index.js",
        "package.json",
        "selftest.mjs",
    ),
    "dsh-work-round": (
        "README.md",
        "cordis-load.test.mjs",
        "core.mjs",
        "core.test.mjs",
        "index.mjs",
        "index.test.mjs",
        "install.mjs",
        "install.test.mjs",
        "interop.test.mjs",
        "probe.mjs",
        "runner.mjs",
        "runner.test.mjs",
    ),
}

#: 唯一带 `patches/` 的组件。patch 是宿主增量压缩补丁与清单，属于必要配置补丁。
PLUGIN_PATCHES = {
    "dsh-work-round": (
        "patches/dsh-incremental-compaction.patch",
        "patches/manifest.json",
    ),
}

#: 出现即整棵子树不导出的目录名。
EXCLUDED_DIR_NAMES = {
    ".git", "__pycache__", "archive", "releases", "verification", "temp",
    "node_modules", "acceptance", "loaded", "profiles", "profile", "dist",
    "build", "runtime", "state", "logs", "cache", ".local",
}

ARTIFACT_SUFFIXES = {".tgz", ".zip", ".log", ".tmp", ".pyc", ".pyo"}
ARTIFACT_NAMES = {
    "acceptance.json": "runtime-acceptance",
    "integration-test-results.json": "runtime-output",
    "loaded.json": "runtime-output",
}

#: 已知测试哨兵：不是秘密，但会撞 find_secrets 的宽规则。定点中性替换并记录。
SENTINEL_SECRET = re.compile(r"secret\s*:\s*'must-not-be-recorded'")
SENTINEL_SECRET_REPLACEMENT = "secret: '<redacted>'"

#: 已知原机名测试夹具：定点映射成互不相同的示例名，保留测试里的区分关系。
#: 数字分片拼接，避免本文件自己带出原机名字面量。
MACHINE_NAME_MAP = tuple(
    (digits + "机", f"M{index}机")
    for index, digits in enumerate(
        ("0" + "0" + "8", "0" + "1" + "0", "1" + "7" + "6", "1" + "8" + "0"), 1
    )
)

#: 所有完整 UUID 都按同一种中性占位替换；不区分是否带 session- 前缀。
UUID_RE = re.compile(
    r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b",
    re.I,
)
#: 飞书回执 message_id：om_ 前缀 + 至少 10 位字母数字，统一压成 om_<redacted>。
MESSAGE_ID_RE = re.compile(r"\bom_[A-Za-z0-9]{10,}\b")
CHANNEL_ID_RE = re.compile(r"\b(?:oc_|ou_|on_)[0-9a-f]{32}\b", re.I)

_IMPORT_RE = re.compile(
    r"""(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)['"]([^'"]+)['"]"""
)
_ENV_RE = re.compile(r"\bprocess\.env\.([A-Za-z_][A-Za-z0-9_]*)")
_BUILTINS = {
    "assert", "buffer", "child_process", "crypto", "events", "fs", "http",
    "https", "net", "os", "path", "process", "stream", "url", "util", "zlib",
}


class ExportError(RuntimeError):
    """输入/目标不满足安全导出条件。"""


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _within(path: Path, base: Path) -> bool:
    """解析后的路径是否仍在 base 内（base 也应是已解析的绝对路径）。"""
    try:
        path.relative_to(base)
    except ValueError:
        return False
    return True


def _is_link_like(path: Path) -> bool:
    """symlink / Windows junction 都算链接，不能作为写入落点。"""
    try:
        if path.is_symlink():
            return True
        info = path.lstat()
    except OSError:
        return False
    reparse = getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0)
    return bool(getattr(info, "st_file_attributes", 0) & reparse)


def _write_verified(destination: Path, rel: str, data: bytes,
                    dest_resolved: Path) -> Path:
    """只在解析后仍位于目标内的路径写文件；链接/junction 一律拒绝。"""
    target = destination / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    if _is_link_like(target.parent):
        raise ExportError(f"目标子目录是 symlink/junction，拒绝写入：{rel}")
    if not _within(target.parent.resolve(), dest_resolved):
        raise ExportError(f"目标子目录解析到目标外，拒绝写入：{rel}")
    if _is_link_like(target):
        raise ExportError(f"目标文件是 symlink/junction，拒绝覆盖：{rel}")
    target.write_bytes(data)
    if _is_link_like(target) or not _within(target.resolve(), dest_resolved):
        raise ExportError(f"写后解析目标越界，拒绝继续：{rel}")
    return target


def _file_url(path: Path) -> str:
    return "file:///" + path.as_posix().replace(" ", "%20")


def _variant_patterns(path: Path):
    """同一路径的 Windows 反斜杠 / 正斜杠 / file URL 写法。"""
    text = str(path)
    forward = path.as_posix()
    return (
        re.compile(re.escape(_file_url(path)), re.I),
        re.compile(re.escape("file:///" + forward), re.I),
        re.compile(re.escape(text), re.I),
        re.compile(re.escape(forward), re.I),
    )


def _parameterize(text: str, workspace: Path) -> tuple[str, list]:
    """把已知本机 root 与裸工作区名替换成中性占位，返回转换记录。"""
    conversions = []

    def replace(pattern, replacement, kind):
        nonlocal text
        text, count = pattern.subn(replacement, text)
        if count:
            conversions.append({"kind": kind, "count": count, "replacement": replacement})

    workspace = workspace.resolve()
    home = Path.home().resolve()
    parent = workspace.parent

    for pattern in _variant_patterns(workspace):
        replace(pattern, "<WORKSPACE_ROOT>", "workspace-root")
    for root in (parent, home):
        for pattern in _variant_patterns(root):
            replace(pattern, "<LOCAL_ROOT>", "local-root")

    replace(
        re.compile(r"[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s'\"]+", re.I),
        "<LOCAL_USER_ROOT>", "local-user-root",
    )
    # 硬编码 Python313 fallback：保留尾部可执行文件名，去掉本机根。
    replace(
        re.compile(r"[A-Za-z]:[\\/]+Python313(?![A-Za-z0-9_.-])", re.I),
        "<LOCAL_ROOT>", "local-python-root",
    )
    # Program Files 下的任意工具目录（含 dsh docs 路径）统一参数化。
    replace(
        re.compile(
            r"[A-Za-z]:[\\/]+(?:Program Files|Program%20Files)"
            r"(?: \(x86\))?[\\/]+[^\\/\s'\"]+",
            re.I,
        ),
        "<LOCAL_ROOT>", "local-program-root",
    )
    replace(
        re.compile(r"(?<![\w.-])" + re.escape(workspace.name) + r"(?![\w.-])", re.I),
        "<WORKSPACE_NAME>", "workspace-name",
    )
    return text, conversions


def _artifact_reason(rel: Path) -> str:
    name = rel.name.lower()
    if rel.suffix.lower() in ARTIFACT_SUFFIXES:
        return "artifact"
    if name in ARTIFACT_NAMES:
        return ARTIFACT_NAMES[name]
    if name.startswith("live-probe") and rel.suffix.lower() == ".json":
        return "runtime-output"
    if name == ".gitignore":
        return "not-source"
    if name.startswith("_dbg"):
        return "debug-helper"
    return "not-whitelisted"


def _secret_pattern_indexes(text: str) -> list:
    """只返回 find_secrets 命中的模式序号，不返回命中的内容。"""
    from tools.publish_from_kaggle import SECRET_PATTERNS

    hits = []
    for pattern in find_secrets(text):
        try:
            hits.append(SECRET_PATTERNS.index(pattern))
        except ValueError:  # pragma: no cover - 防御未来新增模式
            hits.append("unnamed")
    return hits


def _private_hits(text: str) -> list:
    """按 check_repository 的口径返回命中标签与计数，不返回值。"""
    hits = []
    for label, pattern in PRIVATE:
        count = len(pattern.findall(text))
        if count:
            hits.append({"label": label, "count": count})
    return hits


def _inventory(component: str, root: Path, whitelist) -> tuple[list, list]:
    """返回 (excluded, missing)。目录按子树汇总，直接层文件逐个列。"""
    excluded = []
    if not root.is_dir():
        return excluded, [
            {"path": f"install/{component}/{rel}", "reason": "component-not-found"}
            for rel in whitelist
        ]

    directory_counts: dict[str, int] = {}
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(root)
        parts = rel.parts
        excluded_at = next(
            (index for index, part in enumerate(parts[:-1]) if part in EXCLUDED_DIR_NAMES),
            None,
        )
        if excluded_at is not None:
            directory = Path(*parts[: excluded_at + 1]).as_posix() + "/"
            directory_counts[directory] = directory_counts.get(directory, 0) + 1
            continue
        if rel.as_posix() in whitelist:
            continue
        excluded.append(
            {"path": f"install/{component}/{rel.as_posix()}",
             "reason": _artifact_reason(rel)}
        )

    for directory, count in sorted(directory_counts.items()):
        excluded.append(
            {"path": f"install/{component}/{directory}",
             "reason": "excluded-directory", "files": count}
        )
    excluded.sort(key=lambda item: (item["path"], item["reason"]))

    missing = [
        {"path": f"install/{component}/{rel}", "reason": "whitelist-entry-not-found"}
        for rel in whitelist
        if not (root / rel).is_file()
    ]
    return excluded, missing


def _collect_dependencies(text: str, rel: str, included: set, whitelist) -> dict:
    dependencies = {"local": set(), "host": set(), "builtin": set(),
                    "package": set(), "file_url": set(), "parameterized": set(),
                    "env": set()}
    for spec in _IMPORT_RE.findall(text):
        if spec.startswith("file:"):
            dependencies["file_url"].add(spec)
        elif spec.startswith("<"):
            dependencies["parameterized"].add(spec)
        elif spec.startswith("."):
            target = os.path.normpath((Path(rel).parent / spec).as_posix())
            if target in included:
                dependencies["local"].add(target)
            elif target in whitelist:
                dependencies["local"].add(target)
            else:
                dependencies.setdefault("unresolved_local", set()).add(target)
        elif spec.startswith("@deepseek-ai/") or spec.startswith("@deepseek-ai"):
            dependencies["host"].add(spec)
        elif spec.startswith("node:") or spec in _BUILTINS:
            dependencies["builtin"].add(spec)
        else:
            dependencies["package"].add(spec)
    dependencies["env"].update(_ENV_RE.findall(text))
    return dependencies


def _merge_dependencies(target: dict, incoming: dict) -> None:
    for key, values in incoming.items():
        target.setdefault(key, set()).update(values)


def _finalize_dependencies(dependencies: dict) -> dict:
    finalized = {}
    for key in ("local", "host", "builtin", "package", "file_url",
                "parameterized", "env", "unresolved_local"):
        values = dependencies.get(key, set())
        finalized[key] = sorted(values)
    return finalized


def _version_of(root: Path) -> str | None:
    package = root / "package.json"
    if not package.is_file():
        return None
    try:
        data = json.loads(package.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return None
    version = data.get("version")
    return version if isinstance(version, str) and version else None


def _source_revision(root: Path, whitelist, hashes: dict) -> str:
    digest = hashlib.sha256()
    for rel in sorted(whitelist):
        if rel in hashes:
            digest.update(rel.encode("utf-8"))
            digest.update(b"\0")
            digest.update(hashes[rel].encode("ascii"))
            digest.update(b"\n")
    return digest.hexdigest()


def _snapshot_id(files: list) -> str:
    entries = sorted(
        (item["path"], item["source_sha256"], item["export_sha256"])
        for item in files if item["status"] == "included"
    )
    blob = json.dumps(entries, ensure_ascii=False, separators=(",", ":"))
    return _sha256(blob.encode("utf-8"))


def _readme(manifest: dict) -> str:
    summary = manifest["summary"]
    lines = [
        "# DSH 宿主源码快照（只读源，不是已部署插件）",
        "",
        "本目录由 `tools/export_dsh_source.py` 从本地工作区按白名单筛选导出。",
        "它**不是已部署插件，也不是可安装/可移植实现**；没有注册到宿主，",
        "也没有在目标机器上加载或运行过。参数化占位与未决项见下。",
        "",
        f"- 快照 id：`{manifest['snapshot_id']}`",
        f"- 组件：{len(manifest['components'])}；白名单 {summary['whitelisted']}；"
        f"导出 {summary['included']}；阻断 {summary['blocked']}；缺失 {summary['missing']}",
        f"- 状态：`{manifest['status']}`；deployable={str(manifest['deployable']).lower()}；"
        f"portable={str(manifest['portable']).lower()}",
        "",
        "## 参数化占位",
        "",
        "| 占位 | 含义 |",
        "| --- | --- |",
        "| `<WORKSPACE_ROOT>` | 原工作区根路径 |",
        "| `<LOCAL_ROOT>` | 原机器上的工具/用户/Program Files/Python 解释器根路径 |",
        "| `<LOCAL_USER_ROOT>` | 原机器上的其他用户目录 |",
        "| `<WORKSPACE_NAME>` | 原工作区目录名 |",
        "| `<PRIVATE_CHANNEL_ID>` | 已按显式转换替换的个人通道 id |",
        "| `<UUID>` | 所有完整 UUID（会话/子会话/回执中出现的统一占位） |",
        "| `om_<redacted>` | 飞书 message_id 回执 |",
        "",
        "这些占位没有还原成新项目路径，部分导入、项目匹配和断言因此改变语义；",
        "不要把本目录当成可直接运行或可直接部署的插件。",
        "",
        "导出 payload 统一 LF 行尾；`source_sha256` 保留源文件真实字节（可能 CRLF），",
        "`export_sha256` 与写入磁盘的 LF 字节一致，避免 clone 按 `.gitattributes` 归一后 hash 漂移。",
        "",
        "## 阻断文件（未导出）",
        "",
    ]
    blocked = [item for item in manifest["files"] if item["status"] == "blocked"]
    if blocked:
        for item in blocked:
            detail = item.get("detail", {})
            lines.append(
                f"- `{item['path']}`：{item.get('reason', 'blocked')} "
                f"（{json.dumps(detail, ensure_ascii=False)}）"
            )
    else:
        lines.append("本轮没有阻断文件。")
    flags = ""
    if any(item["kind"] == "channel-id" for item in manifest["conversions"]):
        flags += " --convert-channel-id"
    if manifest["summary"]["complete"]:
        flags += " --strict"
    lines += [
        "",
        "## 未决",
        "",
        "- 源快照未部署、未加载、未移植；不声称能在本机或新项目复现运行结果。",
        "- 路径与身份占位未还原，依赖里可能有指向原工作区的未解析项。",
        "- 本目录不是正式适配层；正式插件在 `kernel/hosts/dsh/plugins/`。",
        "",
        "## 重新生成",
        "",
        "目标必须是**新的空目录**；已有内容时工具会拒绝，不会自动清理或覆盖。",
        "",
        "```text",
        f"python -X utf8 -B tools/export_dsh_source.py --src <本地工作区> "
        f"--dest <新空目录> --apply{flags}",
        "```",
        "",
        "`MANIFEST.json` 是逐文件 sha、来源版本、转换和依赖的权威记录。",
        "",
    ]
    return "\n".join(lines)


def _build(src: Path, components: list, convert_channel_id: bool) -> tuple[dict, list]:
    src = src.resolve()
    if not (src / "install").is_dir():
        raise ExportError("源目录里没有 install/，拒绝猜测路径")
    install_root = (src / "install").resolve()
    if not _within(install_root, src):
        raise ExportError("install/ 解析到源工作区外，拒绝导出")

    manifest = {
        "format": 1,
        "kind": "dsh-host-source-snapshot",
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "deployable": False,
        "portable": False,
        "status": "source-only",
        "note": "源快照，未部署、未安装、未移植；参数化占位未还原。",
        "components": [],
        "files": [],
        "conversions": [],
    }
    payload = []
    all_included_paths = set()

    for component in components:
        root = src / "install" / component
        if root.exists():
            resolved_root = root.resolve()
            if not _within(resolved_root, install_root) or not _within(resolved_root, src):
                raise ExportError(
                    f"组件路径解析到工作区外，拒绝导出：install/{component}"
                )
        whitelist = tuple(PLUGIN_WHITELIST[component]) + tuple(
            PLUGIN_PATCHES.get(component, ())
        )
        excluded, missing = _inventory(component, root, set(whitelist))
        hashes = {}
        dependencies: dict = {}
        component_files = []

        for rel in whitelist:
            path = root / rel
            display = f"install/{component}/{rel}"
            if not path.is_file():
                continue
            resolved_file = path.resolve()
            if not _within(resolved_file, src) or (
                root.exists() and not _within(resolved_file, root.resolve())
            ):
                raise ExportError(
                    f"白名单文件解析到组件外，拒绝导出：{display}"
                )
            raw = path.read_bytes()
            source_sha = _sha256(raw)
            hashes[rel] = source_sha
            text: str
            try:
                text = raw.decode("utf-8-sig")
            except UnicodeDecodeError:
                item = {
                    "path": display, "status": "blocked",
                    "source_sha256": source_sha, "bytes": len(raw),
                    "reason": "not-utf8", "detail": {},
                }
                component_files.append(item)
                continue

            transformations = []
            if raw.startswith(b"\xef\xbb\xbf"):
                transformations.append({"kind": "utf8-bom-stripped", "count": 1})

            text, uuid_count = UUID_RE.subn("<UUID>", text)
            if uuid_count:
                transformations.append(
                    {"kind": "uuid", "count": uuid_count,
                     "replacement": "<UUID>"}
                )

            text, message_count = MESSAGE_ID_RE.subn("om_<redacted>", text)
            if message_count:
                transformations.append(
                    {"kind": "message-id", "count": message_count,
                     "replacement": "om_<redacted>"}
                )

            channel_lines = []
            for match in CHANNEL_ID_RE.finditer(text):
                channel_lines.append(text.count("\n", 0, match.start()) + 1)
            if channel_lines:
                if convert_channel_id:
                    text, channel_count = CHANNEL_ID_RE.subn(
                        "<PRIVATE_CHANNEL_ID>", text
                    )
                    transformations.append(
                        {"kind": "channel-id", "count": channel_count,
                         "replacement": "<PRIVATE_CHANNEL_ID>",
                         "lines": channel_lines}
                    )
                else:
                    item = {
                        "path": display, "status": "blocked",
                        "source_sha256": source_sha, "bytes": len(raw),
                        "reason": "private-channel-identity",
                        "detail": {
                            "label": "private channel identity",
                            "hint": "需显式 --convert-channel-id 才做确定性占位",
                        },
                        "transformations": transformations,
                    }
                    component_files.append(item)
                    continue

            text, sentinel_count = SENTINEL_SECRET.subn(
                SENTINEL_SECRET_REPLACEMENT, text
            )
            if sentinel_count:
                transformations.append(
                    {"kind": "test-sentinel-secret", "count": sentinel_count,
                     "replacement": SENTINEL_SECRET_REPLACEMENT}
                )

            for original, replacement in MACHINE_NAME_MAP:
                count = text.count(original)
                if count:
                    text = text.replace(original, replacement)
                    transformations.append(
                        {"kind": "machine-name-fixture", "count": count,
                         "replacement": replacement}
                    )

            text, parameterizations = _parameterize(text, src)
            transformations.extend(parameterizations)

            crlf_count = text.count("\r\n")
            if crlf_count:
                text = text.replace("\r\n", "\n")
                transformations.append(
                    {"kind": "line-ending-normalization", "count": crlf_count,
                     "replacement": "LF"}
                )

            _merge_dependencies(
                dependencies,
                _collect_dependencies(text, rel, all_included_paths, set(whitelist)),
            )

            secret_hits = _secret_pattern_indexes(text)
            private_hits = _private_hits(text)
            if secret_hits or private_hits:
                detail = {}
                if secret_hits:
                    detail["secret_patterns"] = secret_hits
                if private_hits:
                    detail["private_labels"] = private_hits
                item = {
                    "path": display, "status": "blocked",
                    "source_sha256": source_sha, "bytes": len(raw),
                    "reason": "secret-pattern" if secret_hits else "private-content",
                    "detail": detail,
                    "transformations": transformations,
                }
                component_files.append(item)
                continue

            encoded = text.encode("utf-8")
            export_sha = _sha256(encoded)
            item = {
                "path": display,
                "export_path": f"{component}/{rel}",
                "status": "included",
                "source_sha256": source_sha,
                "export_sha256": export_sha,
                "bytes": len(encoded),
                "transformations": transformations,
                "scan": {"secret_patterns": [], "private_labels": []},
            }
            component_files.append(item)
            payload.append({"export_path": item["export_path"], "bytes": encoded,
                            "sha256": export_sha})
            all_included_paths.add(rel)

        dependencies = _finalize_dependencies(dependencies)
        component_entry = {
            "component": component,
            "source_component": f"install/{component}",
            "source_revision": _source_revision(root, set(whitelist), hashes),
            "version": _version_of(root),
            "files": component_files,
            "blocked": [item for item in component_files if item["status"] == "blocked"],
            "missing": missing,
            "excluded": excluded,
            "dependencies": dependencies,
        }
        manifest["components"].append(component_entry)

    manifest["files"] = [
        item for component in manifest["components"] for item in component["files"]
    ]
    manifest["conversions"] = [
        {"path": item["path"], **conversion}
        for item in manifest["files"]
        for conversion in item.get("transformations", [])
        if conversion["kind"] in {"channel-id", "workspace-root", "local-root",
                                  "local-user-root", "local-program-root",
                                  "local-python-root", "workspace-name",
                                  "uuid", "message-id",
                                  "line-ending-normalization",
                                  "test-sentinel-secret", "machine-name-fixture"}
    ]

    included = [item for item in manifest["files"] if item["status"] == "included"]
    blocked = [item for item in manifest["files"] if item["status"] == "blocked"]
    missing = [item for component in manifest["components"] for item in component["missing"]]
    excluded_files = sum(
        item.get("files", 1) for component in manifest["components"]
        for item in component["excluded"]
    )
    manifest["summary"] = {
        "whitelisted": sum(len(PLUGIN_WHITELIST[c]) + len(PLUGIN_PATCHES.get(c, ()))
                           for c in components),
        "included": len(included),
        "blocked": len(blocked),
        "missing": len(missing),
        "excluded_files": excluded_files,
        "components_with_blockers": sorted({
            item["path"].split("/")[1] for item in blocked
        }),
        "complete": not blocked and not missing,
    }
    manifest["snapshot_id"] = _snapshot_id(manifest["files"])
    return manifest, payload


def export_snapshot(src, dest=None, apply=False, convert_channel_id=False,
                    strict=False, only=None) -> dict:
    """构建（并按需写入）源码快照。

    `apply=False` 时绝不创建/写入目标；`apply=True` 且目标已有任何文件时拒绝，
    不删除、不覆盖、不清理。
    """
    src = Path(src)
    components = sorted(PLUGIN_WHITELIST)
    if only:
        components = [name for name in components if name in set(only)]
        unknown = sorted(set(only) - set(PLUGIN_WHITELIST))
        if unknown:
            raise ExportError(f"未知组件：{', '.join(unknown)}")

    manifest, payload = _build(src, components, convert_channel_id)
    result = {"manifest": manifest, "applied": False, "written": []}
    if not apply:
        return result

    if strict and not manifest["summary"]["complete"]:
        raise ExportError("strict 模式拒绝不完整快照：仍有 blocked/missing")
    destination = Path(dest).absolute() if dest is not None else DEFAULT_DEST
    if _is_link_like(destination):
        raise ExportError("目标是 symlink/junction，拒绝写入；请换普通空目录。")
    for parent in destination.parents:
        if parent.exists() and _is_link_like(parent):
            raise ExportError(
                f"目标祖先含 symlink/junction，拒绝写入：{parent.name}"
            )
    if destination.exists():
        if not destination.is_dir():
            raise ExportError(f"目标不是目录：{destination}")
        if any(destination.iterdir()):
            raise ExportError(
                f"目标已有内容，不自动清理：{destination}。请先人工确认或换空目录。"
            )

    destination.mkdir(parents=True, exist_ok=True)
    dest_resolved = destination.resolve()
    for item in payload:
        _write_verified(destination, item["export_path"], item["bytes"],
                        dest_resolved)
        actual = _sha256((destination / item["export_path"]).read_bytes())
        if actual != item["sha256"]:
            raise ExportError(f"写后 sha 不一致：{item['export_path']}")
        result["written"].append(item["export_path"])

    readme = _readme(manifest).encode("utf-8")
    _write_verified(destination, "README.md", readme, dest_resolved)
    manifest["generated"] = [
        {"path": "README.md", "sha256": _sha256(readme), "bytes": len(readme)},
    ]
    manifest_bytes = (
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
    ).encode("utf-8")
    _write_verified(destination, "MANIFEST.json", manifest_bytes, dest_resolved)
    result["applied"] = True
    result["written"].extend(["README.md", "MANIFEST.json"])
    return result


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--src", required=True, help="本地工作区根（含 install/）")
    parser.add_argument("--dest", default=str(DEFAULT_DEST))
    parser.add_argument("--apply", action="store_true",
                        help="显式写入目标；默认只 dry-run")
    parser.add_argument("--convert-channel-id", action="store_true",
                        help="把真实个人通道 id 确定性替换为 <PRIVATE_CHANNEL_ID>")
    parser.add_argument("--strict", action="store_true",
                        help="有任何 blocked/missing 就拒绝 apply")
    parser.add_argument("--only", default=None, help="逗号分隔的组件名")
    parser.add_argument("--report", default=None, help="把 manifest 另存为 JSON")
    args = parser.parse_args(argv)

    only = [part.strip() for part in args.only.split(",") if part.strip()] \
        if args.only else None
    try:
        result = export_snapshot(
            Path(args.src), dest=Path(args.dest), apply=args.apply,
            convert_channel_id=args.convert_channel_id, strict=args.strict,
            only=only,
        )
    except ExportError as exc:
        print(f"拒绝导出：{exc}", file=sys.stderr)
        return 1

    manifest = result["manifest"]
    summary = manifest["summary"]
    verb = "已导出" if result["applied"] else "将导出"
    print(f"{verb} {summary['included']}/{summary['whitelisted']} 个文件 → {args.dest}")
    for component in manifest["components"]:
        included = sum(1 for item in component["files"] if item["status"] == "included")
        blocked = len(component["blocked"])
        print(f"  {component['component']}: 导出 {included}，阻断 {blocked}")
        for item in component["blocked"]:
            print(f"    阻断 {item['path']}：{item.get('reason')}")
    if summary["blocked"] or summary["missing"]:
        print(f"快照不完整：blocked={summary['blocked']} missing={summary['missing']}")
    conversion_counts: dict[str, int] = {}
    for conversion in manifest["conversions"]:
        conversion_counts[conversion["kind"]] = (
            conversion_counts.get(conversion["kind"], 0) + conversion["count"]
        )
    if conversion_counts:
        detail = "，".join(f"{kind}={count}" for kind, count in sorted(
            conversion_counts.items()))
        print(f"  转换汇总：{detail}（逐条记录见 MANIFEST.json）")

    if args.report:
        report = Path(args.report)
        report.parent.mkdir(parents=True, exist_ok=True)
        report.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                          encoding="utf-8")
    return 0 if summary["complete"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
