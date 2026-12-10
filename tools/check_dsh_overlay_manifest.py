# GENERATED-BY: agent implementation, 2026-12-04 +08:00
# LAST-EDIT: 2026-12-04 +08:00
# PURPOSE: 为已本地修改的 DSH 源快照生成派生清单（原 MANIFEST=导出时历史证据），并只读复核字节/hash 漂移。
# ORIGIN: tools/export_dsh_source.py 的 format1 快照语义（export_path / export_sha256 / bytes / excluded 规则）；Git 内容标识口径。
# CUMULATIVE-DELTA: 首版。默认只读；只有 --generate 且显式 --output 才写派生清单，且永不覆盖 MANIFEST.json。
"""派生清单：把「导出时的原 MANIFEST」和「当前构建」分开记录。

`kernel/adapters/dsh-source/MANIFEST.json` 是**导出当时的**历史证据：它记录的
`export_sha256` 是导出那一刻的字节，`status=source-only`、`deployable=false`、
`portable=false` 是当时的结论。快照目录里的文件后来被本地修改过（adapter 修复、
新增文件），**这些文件已经不等于原 `export_sha256`**。因此：

* 原 `MANIFEST.json` 逐字不改，也不把 `source-only` 改写成别的状态；
* 另外生成派生清单 `LOCAL_OVERLAYS.json`，逐条记录
  `相对 export_path`、原 export hash/bytes（新增记 null）、当前 sha/bytes、
  以及它基于哪一份原 MANIFEST（内容 sha256 + snapshot kind + snapshot_id）；
* 一条条目摘要（`entries_sha256`）把「当前构建全量状态」固定下来，所以
  **任何后续字节变化、新增或删除都必须重新生成**，不能只改清单里列的少数条目。

两个模式：

    python -X utf8 -B tools/check_dsh_overlay_manifest.py
    python -X utf8 -B tools/check_dsh_overlay_manifest.py --generate --output <路径>

默认（无 `--generate`）是**只读**校验：只读磁盘，不写任何文件，核对派生清单
自身摘要、所依据的原 MANIFEST sha256、每个条目的当前字节、路径安全，以及
「磁盘上出现了清单没登记的新变更」。红/绿只表示字节与 hash 的一致性，
**不证明功能、不证明 Host 能加载、也不证明已部署**。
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

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SNAPSHOT = REPO_ROOT / "kernel" / "adapters" / "dsh-source"

FORMAT = 1
BASE_KIND = "dsh-host-source-snapshot"
OVERLAY_KIND = "dsh-host-source-overlay"
BASE_MANIFEST_NAME = "MANIFEST.json"
DEFAULT_OVERLAY_NAME = "LOCAL_OVERLAYS.json"

STATE_UNCHANGED = "unchanged"
STATE_MODIFIED = "modified"
STATE_ADDED = "added"
STATE_DELETED = "deleted"
STATES = (STATE_UNCHANGED, STATE_MODIFIED, STATE_ADDED, STATE_DELETED)

#: 只把常规源码/文档算作「新增候选」，其余后缀一律不登记（temp/日志/构建产物）。
SOURCE_DOC_SUFFIXES = (
    ".mjs", ".js", ".cjs", ".jsx", ".ts", ".tsx", ".md", ".json",
    ".yml", ".yaml", ".patch",
)

#: 沿用 tools/export_dsh_source.py 的整棵子树排除语义，避免把运行态目录当源码。
EXCLUDED_DIR_NAMES = {
    ".git", "__pycache__", "archive", "releases", "verification", "temp",
    "node_modules", "acceptance", "loaded", "profiles", "profile", "dist",
    "build", "runtime", "state", "logs", "cache", ".local",
}

#: 凭据类文件即使出现在组件目录里也不读、不登记。
CREDENTIAL_NAME_RE = re.compile(
    r"(?:^\.env(?:\.|$)|\.(?:pem|key|p12|pfx)$|^id_(?:rsa|ed25519)$|^credentials?)",
    re.I,
)

SHA_RE = re.compile(r"^[0-9a-f]{64}$")
DRIVE_RE = re.compile(r"^[A-Za-z]:")


class OverlayError(RuntimeError):
    """输入/输出不满足安全条件（拒绝执行，退出码 2）。"""


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _reparse_bit() -> int:
    return getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0)


def _is_link_stat(info) -> bool:
    return bool(getattr(info, "st_file_attributes", 0) & _reparse_bit())


def _is_link_like(path: Path) -> bool:
    try:
        info = path.lstat()
    except OSError:
        return False
    return path.is_symlink() or _is_link_stat(info)


def _within(path: Path, base: Path) -> bool:
    try:
        path.relative_to(base)
    except ValueError:
        return False
    return True


def _display(path: Path, root: Path) -> str:
    """root 内的路径写成 posix 相对路径，否则写绝对路径。"""
    resolved = path.resolve()
    try:
        return resolved.relative_to(root.resolve()).as_posix()
    except ValueError:
        return resolved.as_posix()


def _read_regular(path: Path) -> bytes:
    """只读普通文件；链接/非普通文件直接拒绝（读取面也要安全）。"""
    try:
        info = path.lstat()
    except OSError as exc:
        raise OverlayError(f"读不到文件：{path.name}（{exc.__class__.__name__}）")
    if _is_link_stat(info) or path.is_symlink():
        raise OverlayError(f"拒绝读取 symlink/junction：{path.name}")
    if not stat.S_ISREG(info.st_mode):
        raise OverlayError(f"拒绝读取非普通文件：{path.name}")
    return path.read_bytes()


def _walk_files(root: Path) -> tuple[list, list]:
    """只在该目录树内走；不跟随链接；返回 (普通文件, 链接/异常文件)。"""
    files: list = []
    links: list = []
    stack = [root]
    while stack:
        current = stack.pop()
        try:
            with os.scandir(current) as listing:
                entries = sorted(listing, key=lambda e: e.name)
        except OSError as exc:
            raise OverlayError(f"读不到目录：{current.name}（{exc.__class__.__name__}）")
        for entry in entries:
            path = Path(entry.path)
            try:
                info = entry.stat(follow_symlinks=False)
            except OSError as exc:
                raise OverlayError(
                    f"读不到路径属性：{entry.name}（{exc.__class__.__name__}）")
            if entry.is_symlink() or _is_link_stat(info):
                links.append(path)
            elif stat.S_ISDIR(info.st_mode):
                stack.append(path)
            elif stat.S_ISREG(info.st_mode):
                files.append(path)
            else:
                links.append(path)
    return files, links


# ---------------------------------------------------------------------------
# 原 MANIFEST（导出时历史证据）


def _load_base(base_path: Path) -> tuple[bytes, dict]:
    raw = _read_regular(base_path)
    try:
        manifest = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeError, ValueError) as exc:
        raise OverlayError(f"原 MANIFEST 不是合法 JSON：{exc}")
    if not isinstance(manifest, dict):
        raise OverlayError("原 MANIFEST 顶层不是对象")
    if manifest.get("format") != FORMAT:
        raise OverlayError(f"原 MANIFEST format 不是 {FORMAT}")
    if manifest.get("kind") != BASE_KIND:
        raise OverlayError(f"原 MANIFEST kind 不是 {BASE_KIND}")
    return raw, manifest


def _base_entries(manifest: dict) -> dict:
    """原 MANIFEST 里 status=included 的条目，按 export_path 建索引。"""
    entries: dict = {}
    files = manifest.get("files")
    if not isinstance(files, list):
        raise OverlayError("原 MANIFEST 缺少 files 列表")
    for item in files:
        if not isinstance(item, dict) or item.get("status") != "included":
            continue
        path = item.get("export_path")
        if not isinstance(path, str) or not path:
            raise OverlayError("原 MANIFEST 有条目缺少 export_path")
        if path in entries:
            raise OverlayError(f"原 MANIFEST 有重复 export_path：{path}")
        entries[path] = {
            "export_sha256": item.get("export_sha256"),
            "bytes": item.get("bytes"),
        }
    return entries


def _components(manifest: dict) -> list:
    components = manifest.get("components")
    if not isinstance(components, list) or not components:
        raise OverlayError("原 MANIFEST 缺少 components")
    names = []
    for item in components:
        if not isinstance(item, dict) or not isinstance(item.get("component"), str):
            raise OverlayError("原 MANIFEST 的 components 条目缺 component 名")
        names.append(item["component"])
    return names


def _exclusions(manifest: dict) -> tuple[set, set]:
    """把原 excluded 记录翻译成快照目录内的相对路径。

    `excluded-directory` 是目录（不要求存在）；其余是具体不导出文件。
    """
    directories: set = set()
    files: set = set()
    for component in manifest.get("components") or []:
        if not isinstance(component, dict):
            continue
        for item in component.get("excluded") or []:
            if not isinstance(item, dict):
                continue
            path = item.get("path")
            if not isinstance(path, str) or not path:
                continue
            relative = path[7:] if path.startswith("install/") else path
            relative = relative.strip("/")
            if not relative:
                continue
            if item.get("reason") == "excluded-directory":
                directories.add(relative)
            else:
                files.add(relative)
    return directories, files


# ---------------------------------------------------------------------------
# 路径安全


def _validate_rel(value, components) -> str:
    """校验一条 export_path 的写法；返回原值，不合法就抛错。"""
    if not isinstance(value, str) or not value:
        raise OverlayError("export_path 必须是非空字符串")
    if "\\" in value:
        raise OverlayError(f"export_path 不允许反斜杠：{value}")
    if value.startswith("/") or DRIVE_RE.match(value):
        raise OverlayError(f"export_path 不允许绝对路径：{value}")
    parts = value.split("/")
    if any(part in ("", ".", "..") for part in parts):
        raise OverlayError(f"export_path 含空段或 ..：{value}")
    if parts[0] not in components:
        raise OverlayError(f"export_path 不在已声明组件内：{value}")
    return value


def _resolve_inside(snapshot: Path, snapshot_resolved: Path, rel: str) -> Path:
    """逐段检查：不允许任何链接，且解析后必须仍在快照目录内。"""
    current = snapshot
    for part in rel.split("/"):
        current = current / part
        if _is_link_like(current):
            raise OverlayError(f"路径上出现 symlink/junction：{rel}")
    resolved = current.resolve()
    if not _within(resolved, snapshot_resolved):
        raise OverlayError(f"路径解析到快照目录外：{rel}")
    return current


# ---------------------------------------------------------------------------
# 扫描当前构建


def _skip_reason(rel: str, excluded_dirs: set, excluded_files: set) -> str | None:
    parts = rel.split("/")
    for index in range(1, len(parts)):
        if parts[index - 1] in EXCLUDED_DIR_NAMES:
            return "excluded-directory"
        if "/".join(parts[:index]) in excluded_dirs:
            return "excluded-directory"
    if rel in excluded_files:
        return "excluded-file"
    name = parts[-1]
    if CREDENTIAL_NAME_RE.search(name):
        return "credential"
    if Path(name).suffix.lower() not in SOURCE_DOC_SUFFIXES:
        return "not-source-doc"
    return None


def _scan(snapshot: Path, manifest: dict) -> dict:
    """返回当前构建里「应登记的源/文档文件」→ {sha256, bytes}。"""
    components = _components(manifest)
    excluded_dirs, excluded_files = _exclusions(manifest)
    snapshot_resolved = snapshot.resolve()
    actual: dict = {}
    for component in components:
        root = snapshot / component
        if not root.is_dir():
            raise OverlayError(f"组件目录不存在：{component}")
        if _is_link_like(root):
            raise OverlayError(f"组件目录是 symlink/junction：{component}")
        files, links = _walk_files(root)
        if links:
            names = ", ".join(sorted(p.name for p in links)[:3])
            raise OverlayError(f"组件目录里有链接/非普通文件，拒绝继续：{component} ({names})")
        for path in sorted(files):
            rel = path.relative_to(snapshot).as_posix()
            if _skip_reason(rel, excluded_dirs, excluded_files) is not None:
                continue
            _resolve_inside(snapshot, snapshot_resolved, rel)
            data = _read_regular(path)
            actual[rel] = {"sha256": _sha256(data), "bytes": len(data)}
    return actual


# ---------------------------------------------------------------------------
# 派生清单内容


def _entry(export_path: str, state: str, base: dict | None, current: dict | None) -> dict:
    return {
        "export_path": export_path,
        "state": state,
        "base": base,
        "current": current,
    }


def _entries_digest(entries: list) -> str:
    if any(not isinstance(item, dict) for item in entries):
        raise OverlayError("派生清单 entries 里有非对象条目")
    ordered = sorted(entries, key=lambda item: item.get("export_path", ""))
    blob = json.dumps(ordered, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"))
    return _sha256(blob.encode("utf-8"))


def _summarize(entries: list, base_included: int) -> dict:
    counts = {state: 0 for state in STATES}
    for item in entries:
        state = item.get("state")
        if state not in counts:
            raise OverlayError(f"未知 state：{state!r}")
        counts[state] += 1
    return {
        "total": len(entries),
        "unchanged": counts[STATE_UNCHANGED],
        "modified": counts[STATE_MODIFIED],
        "added": counts[STATE_ADDED],
        "deleted": counts[STATE_DELETED],
        "base_included": base_included,
        "changed_total": counts[STATE_MODIFIED] + counts[STATE_ADDED]
        + counts[STATE_DELETED],
    }


def _build_overlay(snapshot: Path, base_path: Path, base_raw: bytes,
                   manifest: dict, actual: dict) -> dict:
    base_points = _base_entries(manifest)
    components = _components(manifest)
    for rel in list(base_points) + list(actual):
        _validate_rel(rel, components)

    entries = []
    for rel in sorted(set(base_points) | set(actual)):
        declared = base_points.get(rel)
        current = actual.get(rel)
        base_view = None
        if declared is not None:
            base_view = {
                "export_sha256": declared["export_sha256"],
                "bytes": declared["bytes"],
            }
        if declared is None:
            state = STATE_ADDED
        elif current is None:
            state = STATE_DELETED
        elif current["sha256"] == declared["export_sha256"]:
            state = STATE_UNCHANGED
        else:
            state = STATE_MODIFIED
        entries.append(_entry(rel, state, base_view, current))

    excluded_dirs, excluded_files = _exclusions(manifest)
    overlay = {
        "format": FORMAT,
        "kind": OVERLAY_KIND,
        "purpose": "当前构建的派生清单；原 MANIFEST.json 是导出时的历史证据，"
                   "不用本文件改写它，也不表示已部署。",
        "note": "base 字段只固定内容标识（内容 sha256 + snapshot kind），"
                "不是执行许可：未部署、未加载、未移植。",
        "generated_at_utc": _utc_now(),
        "base": {
            "manifest_path": _display(base_path, snapshot),
            "manifest_sha256": _sha256(base_raw),
            "format": manifest.get("format"),
            "kind": manifest.get("kind"),
            "snapshot_id": manifest.get("snapshot_id"),
            "generated_at_utc": manifest.get("generated_at_utc"),
            "status": manifest.get("status"),
            "deployable": manifest.get("deployable"),
            "portable": manifest.get("portable"),
            "included": len(base_points),
        },
        "snapshot": {
            "dir": _display(snapshot, REPO_ROOT),
            "components": components,
        },
        "scope": {
            "source_doc_suffixes": list(SOURCE_DOC_SUFFIXES),
            "excluded_dir_names": sorted(EXCLUDED_DIR_NAMES),
            "excluded_directories": sorted(excluded_dirs),
            "excluded_files": sorted(excluded_files),
            "rule": "只登记组件目录内的常规源码/文档；原 excluded 语义保留，"
                    "excluded 路径不要求存在；凭据类与产物后缀不读不登记。",
            "notes": [
                "entries 只覆盖 <component>/ 目录内的文件；快照根的 README.md 与"
                "本派生清单自身不在 entries 内。",
                "原 MANIFEST 的 generated（含导出时 README sha）、conversions、"
                "summary、excluded 是导出历史记录，本清单不改写，也不要求那些字节"
                "仍与磁盘一致。",
            ],
        },
        "entries_sha256": _entries_digest(entries),
        "entries": entries,
        "summary": _summarize(entries, len(base_points)),
    }
    return overlay


def generate(snapshot=None, base_manifest=None, output=None) -> dict:
    """生成派生清单并写到显式 output；永不写 MANIFEST.json / README.md。"""
    snapshot = Path(snapshot).resolve() if snapshot else DEFAULT_SNAPSHOT
    base_path = Path(base_manifest).resolve() if base_manifest \
        else snapshot / BASE_MANIFEST_NAME
    if not snapshot.is_dir():
        raise OverlayError(f"快照目录不存在：{snapshot}")
    if output is None:
        raise OverlayError("生成模式必须显式 --output（默认不写任何文件）")
    target = Path(output)
    if not target.is_absolute():
        target = (Path.cwd() / target).resolve()
    else:
        target = target.resolve()

    if target == base_path:
        raise OverlayError("拒绝写原 MANIFEST.json（导出历史证据不可覆盖）")
    if target == (snapshot / "README.md").resolve():
        raise OverlayError("拒绝写快照 README.md")
    if not _within(target, snapshot):
        raise OverlayError("派生清单必须写在快照目录内")
    if not target.parent.is_dir():
        raise OverlayError(f"目标父目录不存在：{target.parent.name}")
    if target.exists():
        if _is_link_like(target):
            raise OverlayError("目标是 symlink/junction，拒绝写入")
        existing_raw = _read_regular(target)
        try:
            existing = json.loads(existing_raw.decode("utf-8-sig"))
        except (UnicodeError, ValueError):
            raise OverlayError("目标已存在且不是派生清单，拒绝覆盖")
        if not isinstance(existing, dict) or existing.get("kind") != OVERLAY_KIND:
            raise OverlayError("目标已存在且 kind 不是派生清单，拒绝覆盖")

    base_raw, manifest = _load_base(base_path)
    actual = _scan(snapshot, manifest)
    overlay = _build_overlay(snapshot, base_path, base_raw, manifest, actual)

    payload = (json.dumps(overlay, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    target.write_bytes(payload)
    written = _read_regular(target)
    if _sha256(written) != _sha256(payload):
        raise OverlayError("写入后字节不一致，拒绝继续")
    return {
        "ok": True,
        "output": str(target),
        "overlay": overlay,
        "overlay_sha256": _sha256(payload),
        "summary": overlay["summary"],
    }


# ---------------------------------------------------------------------------
# 只读校验


def _load_overlay(path: Path) -> tuple[bytes, dict]:
    raw = _read_regular(path)
    try:
        overlay = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeError, ValueError) as exc:
        raise OverlayError(f"派生清单不是合法 JSON：{exc}")
    if not isinstance(overlay, dict):
        raise OverlayError("派生清单顶层不是对象")
    if overlay.get("format") != FORMAT:
        raise OverlayError(f"派生清单 format 不是 {FORMAT}")
    if overlay.get("kind") != OVERLAY_KIND:
        raise OverlayError(f"派生清单 kind 不是 {OVERLAY_KIND}")
    return raw, overlay


def _sha_of_view(view, label: str, key: str = "sha256") -> str:
    if not isinstance(view, dict):
        raise OverlayError(f"{label} 不是对象")
    sha = view.get(key)
    size = view.get("bytes")
    if not isinstance(sha, str) or not SHA_RE.match(sha):
        raise OverlayError(f"{label}.{key} 不是 64 位小写十六进制")
    if not isinstance(size, int) or isinstance(size, bool) or size < 0:
        raise OverlayError(f"{label}.bytes 不是非负整数")
    return sha


def check(snapshot=None, base_manifest=None, overlay_path=None) -> dict:
    """只读核对：派生清单 ↔ 磁盘 ↔ 原 MANIFEST。返回结构化结果，不写文件。"""
    snapshot = Path(snapshot).resolve() if snapshot else DEFAULT_SNAPSHOT
    base_path = Path(base_manifest).resolve() if base_manifest \
        else snapshot / BASE_MANIFEST_NAME
    overlay_file = Path(overlay_path).resolve() if overlay_path \
        else snapshot / DEFAULT_OVERLAY_NAME

    result = {"ok": False, "errors": [], "counts": {}, "changes": [], "added": [],
              "overlay": str(overlay_file), "base": str(base_path),
              "snapshot": str(snapshot)}
    errors = result["errors"]
    try:
        if not snapshot.is_dir():
            raise OverlayError(f"快照目录不存在：{snapshot}")
        _, overlay = _load_overlay(overlay_file)
        base_raw, manifest = _load_base(base_path)
        components = _components(manifest)

        # 1) 派生清单与它的来源绑定。
        base_view = overlay.get("base")
        if not isinstance(base_view, dict):
            raise OverlayError("派生清单缺少 base 对象")
        if base_view.get("manifest_sha256") != _sha256(base_raw):
            errors.append("原 MANIFEST 内容已变（manifest_sha256 不符）："
                          "必须重新生成派生清单")
        if base_view.get("manifest_path") != _display(base_path, snapshot):
            errors.append("派生清单 base.manifest_path 与实际原 MANIFEST 位置不符")
        for field in ("format", "kind", "snapshot_id", "generated_at_utc",
                      "status", "deployable", "portable"):
            if base_view.get(field) != manifest.get(field):
                errors.append(f"派生清单 base.{field} 与原 MANIFEST 不一致")
        if manifest.get("status") != "source-only" \
                or manifest.get("deployable") is not False \
                or manifest.get("portable") is not False:
            errors.append("原快照的 source-only / deployable=false / portable=false "
                          "被改动（不能把历史状态改成已部署）")
        snapshot_view = overlay.get("snapshot")
        if not isinstance(snapshot_view, dict) \
                or snapshot_view.get("dir") != _display(snapshot, REPO_ROOT):
            errors.append("派生清单 snapshot.dir 与本次校验的快照目录不符")
        elif sorted(snapshot_view.get("components") or []) != sorted(components):
            errors.append("派生清单 snapshot.components 与原 MANIFEST 组件不一致")

        # 2) 条目自身一致性（手改清单会破坏摘要）。
        entries = overlay.get("entries")
        if not isinstance(entries, list):
            raise OverlayError("派生清单缺少 entries 列表")
        if overlay.get("entries_sha256") != _entries_digest(entries):
            errors.append("派生清单 entries_sha256 与 entries 不符："
                          "条目被手改，必须重新生成")

        # 3) 逐条核对路径安全 + 当前字节 + 与原 export 的关系。
        declared: dict = {}
        for item in entries:
            if not isinstance(item, dict):
                raise OverlayError("派生清单 entries 里有非对象条目")
            rel = _validate_rel(item.get("export_path"), components)
            if rel in declared:
                errors.append(f"派生清单有重复 export_path：{rel}")
                continue
            declared[rel] = item
        snapshot_resolved = snapshot.resolve()
        base_points = _base_entries(manifest)
        if base_view.get("included") != len(base_points):
            errors.append("派生清单 base.included 与原 MANIFEST 的 included 条目数不符")
        checked_actual: dict = {}
        for rel, item in sorted(declared.items()):
            state = item.get("state")
            if state not in STATES:
                errors.append(f"{rel}: 未知 state {state!r}")
                continue
            base_part = item.get("base")
            current_part = item.get("current")
            path = _resolve_inside(snapshot, snapshot_resolved, rel)
            present = path.is_file()
            actual_sha = actual_size = None
            if present:
                data = _read_regular(path)
                actual_sha = _sha256(data)
                actual_size = len(data)
                checked_actual[rel] = {"sha256": actual_sha, "bytes": actual_size}

            if base_part is not None:
                try:
                    base_sha = _sha_of_view(base_part, f"{rel}.base",
                                            key="export_sha256")
                except OverlayError as exc:
                    errors.append(f"{rel}: {exc}")
                    continue
                if not isinstance(base_part.get("bytes"), int):
                    errors.append(f"{rel}: base.bytes 不是整数")
                    continue
                source = base_points.get(rel)
                if source is None:
                    errors.append(f"{rel}: 声明有原 export 记录，但原 MANIFEST 里没有")
                else:
                    if source["export_sha256"] != base_sha:
                        errors.append(f"{rel}: base.export_sha256 被改写，"
                                      "与原 MANIFEST 不一致（源 hash 不能捏造）")
                    if source["bytes"] != base_part.get("bytes"):
                        errors.append(f"{rel}: base.bytes 与原 MANIFEST 不一致")
            elif rel in base_points:
                errors.append(f"{rel}: 原 MANIFEST 有此条目，但派生清单把 base 写成 null")

            if state == STATE_DELETED:
                if rel not in base_points:
                    errors.append(f"{rel}: state=deleted 但原 MANIFEST 没有这个条目")
                if current_part is not None:
                    errors.append(f"{rel}: state=deleted 时 current 必须为 null")
                if present:
                    errors.append(f"{rel}: 标记为已删除，磁盘上却又存在")
                continue

            try:
                current_sha = _sha_of_view(current_part, f"{rel}.current")
            except OverlayError as exc:
                errors.append(f"{rel}: {exc}")
                continue
            if not isinstance(current_part.get("bytes"), int):
                errors.append(f"{rel}: current.bytes 不是整数")
                continue
            if not present:
                errors.append(f"{rel}: 清单声明存在（state={state}），磁盘上却没有")
                continue
            if actual_sha != current_sha:
                errors.append(f"{rel}: 当前字节与清单声明不符（磁盘被改，需重新生成）")
            elif actual_size != current_part.get("bytes"):
                errors.append(f"{rel}: 当前字节数 ({actual_size}) 与清单声明不符")
            if state == STATE_UNCHANGED:
                if rel not in base_points:
                    errors.append(f"{rel}: state=unchanged 但原 MANIFEST 没有这个条目")
                elif current_sha != (base_part or {}).get("export_sha256"):
                    errors.append(f"{rel}: state=unchanged 但当前 sha 不等于原 export")
            elif state == STATE_MODIFIED:
                if rel not in base_points:
                    errors.append(f"{rel}: state=modified 但原 MANIFEST 没有这个条目")
                elif current_sha == (base_part or {}).get("export_sha256"):
                    errors.append(f"{rel}: state=modified 但当前 sha 仍等于原 export")
            elif state == STATE_ADDED:
                if base_part is not None or rel in base_points:
                    errors.append(f"{rel}: state=added 但存在原 export 记录")
                result["added"].append(rel)
            if state == STATE_MODIFIED:
                result["changes"].append(rel)

        # 4) 覆盖完整性：原条目必须全部登记；磁盘上不能有没登记的新变更。
        for rel in sorted(base_points):
            if rel not in declared:
                errors.append(f"{rel}: 原 MANIFEST 条目未登记（覆盖不全）")
        try:
            actual = _scan(snapshot, manifest)
        except OverlayError as exc:
            errors.append(f"扫描当前构建失败：{exc}")
            actual = checked_actual
        for rel in sorted(actual):
            if rel not in declared:
                errors.append(f"{rel}: 磁盘上有未登记的源/文档变更（需重新生成）")

        # 5) 计数自洽。
        expected = _summarize(entries, len(base_points))
        summary = overlay.get("summary")
        if not isinstance(summary, dict) or summary != expected:
            errors.append("派生清单 summary 与条目重算结果不符")
        result["counts"] = expected
    except OverlayError as exc:
        errors.append(str(exc))
    result["ok"] = not errors
    return result


def _print_report(result: dict) -> None:
    counts = result.get("counts") or {}
    if counts:
        print(f"派生清单：{result['overlay']}")
        print(f"原 MANIFEST：{result['base']}")
        print(f"条目 {counts.get('total')}（原导出 {counts.get('base_included')}）："
              f"unchanged={counts.get('unchanged')} "
              f"modified={counts.get('modified')} "
              f"added={counts.get('added')} "
              f"deleted={counts.get('deleted')}")
    if result["changes"]:
        print("与导出时不同的条目（modified）：")
        for rel in result["changes"]:
            print(f"  ~ {rel}")
    if result["added"]:
        print("原 MANIFEST 没有的新增（added）：")
        for rel in result["added"]:
            print(f"  + {rel}")
    if result["ok"]:
        print("结论：绿（当前字节/路径与派生清单一致）")
    else:
        print(f"结论：红（{len(result['errors'])} 项）")
        for line in result["errors"]:
            print(f"  ! {line}")
    print("说明：绿只表示字节与 hash 一致性；不证明功能、Host 可加载或已部署。")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", default=str(DEFAULT_SNAPSHOT),
                        help="快照目录（默认 kernel/adapters/dsh-source）")
    parser.add_argument("--base-manifest", default=None,
                        help="原 MANIFEST 路径（默认 <snapshot>/MANIFEST.json）")
    parser.add_argument("--overlay", default=None,
                        help="派生清单路径（默认 <snapshot>/LOCAL_OVERLAYS.json）")
    parser.add_argument("--generate", action="store_true",
                        help="生成派生清单；必须同时给 --output")
    parser.add_argument("--output", default=None,
                        help="生成模式写入路径（只写这一处，永不写 MANIFEST.json）")
    args = parser.parse_args(argv)

    try:
        if args.generate:
            outcome = generate(snapshot=args.snapshot,
                               base_manifest=args.base_manifest,
                               output=args.output)
        else:
            if args.output:
                raise OverlayError("--output 只用于 --generate；校验模式不写文件")
            outcome = check(snapshot=args.snapshot,
                            base_manifest=args.base_manifest,
                            overlay_path=args.overlay)
    except OverlayError as exc:
        print(f"拒绝执行：{exc}", file=sys.stderr)
        return 2

    if args.generate:
        summary = outcome["summary"]
        print(f"已生成派生清单 → {outcome['output']}（sha256 {outcome['overlay_sha256']}）")
        print(f"  条目 {summary['total']}：unchanged={summary['unchanged']} "
              f"modified={summary['modified']} added={summary['added']} "
              f"deleted={summary['deleted']}（原导出 {summary['base_included']}）")
        print("说明：这只固定当前字节，不代表功能验证或部署。")
        return 0

    _print_report(outcome)
    return 0 if outcome["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
