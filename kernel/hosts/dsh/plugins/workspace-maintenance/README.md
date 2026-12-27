# workspace-maintenance：已审工作区插件更新

独立于被更新的 workspace-host，默认关闭。不更新 DSH。使用宿主已有 agents、profileContext、sandboxPolicy、approval、hmr 和维护会话的 tools，不需要额外请求服务。插件、维护代码与审核清单的存放位置和写入隔离方式由部署方自行安排，插件本身只检查路径、文件属性与配置内容。

## 首次接入（离线示例，不是自动安装）

由部署方通过受控安装入口安排插件，放在原 workspace-host 生成片段**之前**，保留原生成片段在末尾。整个补丁只能有一个 `# GENERATED-BY: gen-profile-patch.mjs` 标记，不能拼接第二份生成片段。下例仅为字段示意，不是可直接应用的配置：

```yaml
- insert:
    - id: workspace-maintenance
      name: 'file:///ABSOLUTE/TRUSTED/framework/kernel/hosts/dsh/plugins/workspace-maintenance/index.mjs'
      disabled: true
      config:
        enabled: false
        binding:
          workspace: '<工作区规范绝对路径>'
          frameworkRoot: '<已挂载的配置根，内嵌或并列>'
          owner: '<独立维护根会话 ID>'
          target: '<同工作区目标根会话 ID>'
        reviewFile: '<工作区和框架之外的审核文件规范绝对路径>'
```

部署方另行核定启用时才设置 `disabled: false` 和 `enabled: true`。首次安装须让维护插件与 workspace-host 基于**同一最终配置**挂载。workspace-host 在初次挂载时记录完整配置摘要；挂载后另加配置会使原观察基线失效，必须先通过宿主受控生命周期重新建立一致基线，不能事后补签。初始目标须提供可用的 releaseObservation。不要将维护入口本身指向待切换的发布树。

## 按次审核与触发

部署方复核离线候选包和原始 scope 文件字节后更新下列 JSON。审核文件位置由部署方选择，路径须在工作区和框架之外；插件按次读取该 JSON，校验文件属性、前四项逐字匹配 binding 与对应发布摘要。写入隔离由部署方按自己的部署方式安排，不作为安装或启用的前置条件。每次可只保留本次已审编号，不需为更新名单改宿主配置。

```json
{
  "workspace":"<工作区规范绝对路径>",
  "frameworkRoot":"<已挂载的配置根>",
  "owner":"<独立维护根会话 ID>",
  "target":"<目标根会话 ID>",
  "reviewed":{"release_2":"<该编号.scope.json 原始字节的 64 位小写 SHA256>"}
}
```

离线工具 `stageWorkspaceRelease` 返回的 `scopeSha256` 只用于对账，不构成审核或授权。插件按次读审核文件，并在批准后提交前复核。宿主通过 `agent.ctx.inject(['tools'], ...)` 仅在维护根注册 `workspace_host_release`；唯一参数为 `{"release":"release_2"}`。工具从原生 exec 读取实例、callId 和 signal，拒绝重复调用编号、子会话、非指定实例、额外参数及非 danger-full-access 文件策略；不请求扩权。写回调和调用票据不作为服务公开。卸载撤销工具与旧句柄。

审批策略为 ask 时仍请求宿主一次性批准；策略为 never 时不弹窗、不调用批准请求，直接按审核文件与维护会话身份执行。其他实例须空闲。事务只切换 workspace-host 的 name，备份、CAS、公开 Loader 协调和运行指纹检查沿用既有机制；失败按原字节条件回退，遇并发冲突停止。成功仅表示入口加载及指纹通过，不代表模型行为验收。

## 从源码重新出包

本包的运行模块闭包是固定的六个模块加本 README，可以用仓库自带工具重新生成，不需要人工挑文件或事后手改：

```powershell
node framework/kernel/hosts/dsh/tools/pack-maintenance-package.mjs <request.json>
```

请求是 `{"framework":"<源码根>","out":"<尚不存在的新目录>","version":"x.y.z"}`。工具逐个核对相对依赖都在包内、裸依赖只有 `node:` 内建，写出 `package.json`、`cordis.patch.yml`（默认禁用）、本 README 与 `SHA256SUMS.txt`；多余文件、硬链接、符号链接都会让它失败。生成物与源码逐字节一致，所以不要在包里单独改代码——改了源码再重新出包。

## 谁能切换、谁不能

只有 profile 里配置的 `owner` 会话能看到并调用 `workspace_host_release`，而且要求 `target` 会话同时在线、空闲。新开的会话、子会话、别的工作区会话**看不到这个工具是正常状态**：它们可以改源码、跑测试、出候选、算摘要、出包，但切换这一步必须回到配置指定的那个会话，并由部署方把该编号的摘要写进 `reviewed`。`reviewed` 为空时任何编号都会被拒（`unreviewed request`）；AI 不得自行写这个文件来给自己放行。
