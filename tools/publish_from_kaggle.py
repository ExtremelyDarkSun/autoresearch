# LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本使用可移植路径或合成标识。
# GENERATED-BY: 本地 Kaggle 工作区配置文档发布器（首版，沿用既有实现）
# LAST-EDIT: 2026-12-12（r321）修 JSON 发布坏件：`.json` 目标**不再**前置 HTML 来源头（改为源字节原样写入），
#            并在任何写之前用标准库 `json.loads` 预检白名单里的每个 JSON（不合格 ⇒ 整批零写）；
#            Markdown / 其它文本的来源头与 `MANIFEST.json` 的 source sha256/bytes 记录保持原样。
# PURPOSE: 把白名单配置文档发布到本仓库并做凭证扫描；疑似凭证或坏 JSON ⇒ 整批拒绝，一个文件都不写。
# ORIGIN: 既有 tools/publish_from_kaggle.py；⛔ 不含任何真实凭证或私有 root 正文。
# LAST-EDIT: 2026-12-12 r490：输出名比较去掉尾部空格/句点，防 Windows 别名冲突；仅候选本地测试。
# CUMULATIVE-DELTA: r489-r490：输出名在任何写之前建立一一对应（大小写/尾部空格句点/保留名）；写入复用预检名；默认白名单与历史快照未改。
# PREVIOUS-CUMULATIVE-DELTA: 首版只有「无差别加 HTML 头 + 全扫完再写」。本版只改两处：JSON 不加头（字节保真）、
#            JSON 有效性预检（在任何 mkdir/write 之前）；⛔ 不改默认白名单、⛔ 不拷私有材料、⛔ 不连平台。
"""把本地 Kaggle 工作区里的**配置文档**发布到本仓库，并在发布前做一次凭证扫描。

## 为什么要有这个工具

「把本地某个工作区的配置提交上来」这句话里藏着一个很容易犯的错：
**把凭证一起提交上去。** 手工 copy 时你不会逐个文件看有没有 `KGAT_` 开头的密钥。

所以发布动作必须是**可重复、会拒绝**的：

1. 只复制白名单里列出的文件（不是整个目录）；
2. **文本**文件加一段来源头（写清来源路径、sha256、原修改时间）；`.json` 目标**不加**任何前置内容，
   按源字节原样写入（来源头会挡住 `json.loads`，让发布的 JSON 变成坏件）；
3. 每个 JSON 在任何写之前先按**标准 JSON** 试解析（`NaN` / `Infinity` / `-Infinity` 属 Python 扩展，
   一律拒）；坏 JSON ⇒ 与凭证命中一样整批放弃；
4. **扫到疑似凭证就整体放弃**，一个文件都不写；
5. 产出一份 `MANIFEST.json`，记 source sha256/bytes，下次发布可以比对「源文件变没变」。

## 用法

    python tools/publish_from_kaggle.py --src "D:\\example-workspace" \
        --dest docs/from-kaggle

默认白名单见 `DEFAULT_FILES`。想加文件就显式加 —— **不加整个目录**。
"""

from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re
import sys

#: 只发布这些（相对 Kaggle 工作区根）。每一份都人工确认过不含凭证。
DEFAULT_FILES = (
    "profiles/README.md",
    "INSTALL.md",
    "Kaggle平台/AGENTS.md",
    "Kaggle平台/实验/loop_2026-11-23_local_swe_probe/agent_attempts/bench-3tasks-summary.md",
    "Kaggle平台/实验/loop_2026-11-23_local_swe_probe/agent_attempts/bench-3tasks-summary.json",
)

#: 疑似凭证的特征。**命中任何一个就整体放弃**（宁可少发，不可错发）。
SECRET_PATTERNS = (
    r"KGAT_[A-Za-z0-9]{10,}",              # Kaggle API token
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----",  # 私钥
    r"\bghp_[A-Za-z0-9]{20,}",             # GitHub token
    r"\bsk-[A-Za-z0-9]{20,}",              # 常见 OpenAI 风格 key
    r"(?i)(api[_-]?key|secret|password)\s*[:=]\s*['\"][^'\"\s]{16,}['\"]",
    r"(?i)authorization\s*:\s*bearer\s+[A-Za-z0-9._\-]{20,}",
)


def find_secrets(text: str) -> list:
    """返回命中的模式（不返回命中的内容 —— 免得把密钥打到日志里）。"""
    hits = []
    for pat in SECRET_PATTERNS:
        if re.search(pat, text):
            hits.append(pat)
    return hits


def is_json(rel) -> bool:
    """目标是否 `.json`：这类文件**保持可解析数据**，⛔ 不加任何来源头。"""
    return pathlib.PurePosixPath(str(rel).replace("\\", "/")).suffix.lower() == ".json"


def _reject_json_constant(value):
    """`json.loads` 默认接受 NaN / Infinity / -Infinity（Python 扩展），它们**不是标准 JSON**。

    发布的 `.json` 必须是标准格式、对非 Python 读者也可解析 ⇒ 这里直接拒（⛔ 不回显正文）。
    """
    raise ValueError(f"non-standard constant: {value}")


def json_problem(raw: bytes):
    """JSON 预检：合格返回 `None`，否则返回说明（**⛔ 不回显正文**，只给解析器位置）。

    口径：**标准 JSON**（`parse_constant` 拒绝 NaN / Infinity / -Infinity），不是「Python 能 loads」。
    在任何 `mkdir` / `write` 之前调用，所以坏 JSON 和凭证命中一样是「整批零写」。
    """
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return "不是 UTF-8 文本（无法按 JSON 解析）"
    try:
        json.loads(text, parse_constant=_reject_json_constant)
    except json.JSONDecodeError as exc:
        # 只回错误类型与行列：⛔ 不打印正文片段（可能是敏感字段或私有路径）
        return f"JSON 解析失败：{exc.msg}（line {exc.lineno} column {exc.colno}）"
    except ValueError:
        return "不是标准 JSON（含 NaN / Infinity / -Infinity 这类非标准常量）"
    return None


def publish(src: pathlib.Path, dest: pathlib.Path, files=DEFAULT_FILES,
            dry_run: bool = False) -> dict:
    src = pathlib.Path(src)
    dest = pathlib.Path(dest)

    # 第一遍：全部读进来并扫描。**扫完再写** —— 不能写了一半才发现有毒。
    payload = []
    for rel in files:
        p = src / rel
        if not p.is_file():
            raise SystemExit(f"白名单里的文件不存在：{p}")
        raw = p.read_bytes()
        text = raw.decode("utf-8", "replace")
        hits = find_secrets(text)
        if hits:
            raise SystemExit(
                f"拒绝发布：{rel} 命中疑似凭证模式 {hits}\n"
                f"（工具不会把命中的内容打出来。请先清理源文件，或把它从白名单里去掉）")
        payload.append({
            "rel": rel,
            "text": text,
            "raw": raw,
            "json": is_json(rel),
            "sha256": hashlib.sha256(raw).hexdigest(),
            "bytes": len(raw),
            "mtime": p.stat().st_mtime,
        })

    # 第二遍预检（仍在任何写之前）：JSON 必须是可解析数据，否则整批放弃。
    # 顺序在凭证扫描之后：真凭证先按 fail-closed 拒，且不回显正文。
    for item in payload:
        if not item["json"]:
            continue
        problem = json_problem(item["raw"])
        if problem:
            raise SystemExit(
                f"拒绝发布：{item['rel']} {problem}\n"
                f"（JSON 目标必须保持可解析数据；工具不会把文件内容打出来。"
                f"请修好源文件，或把它从白名单里去掉）")

    # Inspect both serialized text and decoded JSON strings before writing any file.
    if __package__:
        from .check_repository import PRIVATE
    else:
        from check_repository import PRIVATE
    for item in payload:
        values = [str(item['rel']), item['text']]
        if item['json']:
            values.append(str(json.loads(item['raw'].decode('utf-8-sig'))))
        if any(pattern.search(value) for _, pattern in PRIVATE for value in values):
            raise SystemExit('拒绝发布：文件名或内容包含私人标识。请先脱敏。')

    # 扁平化必须保持一一对应；大小写碰撞按可移植 Windows 目标保守拒绝。
    # MANIFEST.json 是生成物，不能同时作为源文件的输出名。
    names = {'manifest.json': 'MANIFEST.json（生成的清单）'}
    for item in payload:
        name = item['rel'].replace('\\', '/').replace('/', '__')
        key = name.rstrip(' .').casefold()
        if key in names:
            raise SystemExit(f"拒绝发布：目标文件名冲突：{item['rel']} 与 {names[key]}")
        names[key] = item['rel']
        item['target_name'] = name

    manifest = {"source_root": "<source-workspace>", "files": []}
    if dry_run:
        for item in payload:
            manifest["files"].append({"from": item["rel"], "sha256": item["sha256"],
                                      "bytes": item["bytes"]})
        return manifest

    dest.mkdir(parents=True, exist_ok=True)
    for item in payload:
        # 扁平化到 dest 下，但保留可读的名字
        name = item['target_name']
        if item["json"]:
            # JSON：⛔ 不加来源头、⛔ 不改换行 —— 目标字节等于源字节，`json.loads` 必须成功。
            (dest / name).write_bytes(item["raw"])
        else:
            header = (
                f"<!-- 来源：Kaggle 工作区 `{item['rel']}`\n"
                f"     sha256={item['sha256'][:16]}…  {item['bytes']} 字节\n"
                f"     由 tools/publish_from_kaggle.py 发布；凭证扫描已通过 -->\n\n"
            )
            # 文本（含 Markdown）：来源头行为与首版一致（统一 LF，保持既有兼容）。
            (dest / name).write_text(header + item["text"], encoding="utf-8", newline="\n")
        manifest["files"].append({"from": item["rel"], "to": name,
                                  "sha256": item["sha256"], "bytes": item["bytes"]})

    (dest / "MANIFEST.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--dest", default="docs/from-kaggle")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    m = publish(pathlib.Path(args.src), pathlib.Path(args.dest), dry_run=args.dry_run)
    verb = "将发布" if args.dry_run else "已发布"
    print(f"{verb} {len(m['files'])} 个文件 → {args.dest}")
    for f in m["files"]:
        print(f"  {f['bytes']:>8} B  sha256={f['sha256'][:12]}…  {f['from']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
