# DSH 宿主源码快照（只读源，不是已部署插件）

本目录由 `tools/export_dsh_source.py` 从本地工作区按白名单筛选导出。
它**不是已部署插件，也不是可安装/可移植实现**；没有注册到宿主，
也没有在目标机器上加载或运行过。参数化占位与未决项见下。

- 快照 id：`d0c0ebe58b63cb5c7ab96f33bd2c46108a90acbd72915c0235c09a1d8a41ace8`
- 组件：9；白名单 110；导出 110；阻断 0；缺失 0
- 状态：`source-only`；deployable=false；portable=false

> **原 `MANIFEST.json` 记录的是导出那一刻，不等于当前构建。**
> 导出之后本目录里的 adapter 被本地修改过（另有新增文件），这些文件已不再等于
> 原 `export_sha256`。当前构建的派生清单是同目录的 `LOCAL_OVERLAYS.json`：逐条
> 列出相对 `export_path`、原 export hash/bytes（新增记 null）、当前 sha/bytes，
> 以及所依据原 MANIFEST 的内容 sha256。两份清单都不取消本快照的 `source-only`、
> deployable=false、portable=false 状态，也不表示已部署。
>
> ```text
> python -X utf8 -B tools/check_dsh_overlay_manifest.py
> python -X utf8 -B tools/check_dsh_overlay_manifest.py --generate --output <路径>
> ```
>
> 第一条只读核对字节/hash、路径安全与未登记的变更；第二条才写派生清单，且永不
> 覆盖 `MANIFEST.json`。核对绿只说明字节一致，不证明功能或可加载。

## 参数化占位

| 占位 | 含义 |
| --- | --- |
| `<WORKSPACE_ROOT>` | 原工作区根路径 |
| `<LOCAL_ROOT>` | 原机器上的工具/用户/Program Files/Python 解释器根路径 |
| `<LOCAL_USER_ROOT>` | 原机器上的其他用户目录 |
| `<WORKSPACE_NAME>` | 原工作区目录名 |
| `<PRIVATE_CHANNEL_ID>` | 已按显式转换替换的个人通道 id |
| `<UUID>` | 所有完整 UUID（会话/子会话/回执中出现的统一占位） |
| `om_<redacted>` | 飞书 message_id 回执 |

这些占位没有还原成新项目路径，部分导入、项目匹配和断言因此改变语义；
不要把本目录当成可直接运行或可直接部署的插件。

导出 payload 统一 LF 行尾；`source_sha256` 保留源文件真实字节（可能 CRLF），
`export_sha256` 与写入磁盘的 LF 字节一致，避免 clone 按 `.gitattributes` 归一后 hash 漂移。

## 阻断文件（未导出）

本轮没有阻断文件。

## 未决

- 源快照未部署、未加载、未移植；不声称能在本机或新项目复现运行结果。
- 路径与身份占位未还原，依赖里可能有指向原工作区的未解析项。
- 本目录不是正式适配层；正式插件在 `kernel/hosts/dsh/plugins/`。

## 重新生成

目标必须是**新的空目录**；已有内容时工具会拒绝，不会自动清理或覆盖。

```text
python -X utf8 -B tools/export_dsh_source.py --src <本地工作区> --dest <新空目录> --apply --convert-channel-id --strict
```

`MANIFEST.json` 是逐文件 sha、来源版本、转换和依赖的权威记录。
