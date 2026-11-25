# Dev Workflow

面向通用 agent 的软件开发工作流 skills：

- [dw-spec](dw-spec/SKILL.md)：对齐需求与方案，生成本地 spec，并按需拆分 tickets，交给用户审阅。
- [dw-impl](dw-impl/SKILL.md)：基于 spec 和可选 tickets，在任务专属 worktree 中实现、验收并提交代码；有 tickets 时，使用当前环境提供的 subagent 能力按依赖图编排与集成。
- [dw-fix](dw-fix/SKILL.md)：按 repo 复用专属读取和修复 subagent，基于 spec 和代码处理 PR/MR review 评论，推送修复、回复、解决讨论并留痕。
- [dw-swarm](dw-swarm/SKILL.md)：可选的 swarm 编排层（适用于提供 `swarm` 工具的环境，如 Antigravity）。在单个高配主会话中执行 `dw-spec`，按需用独立上下文和指定模型拉起或复用 `impl` / `fix` worker 执行 `dw-impl` 与 `dw-fix`。

四个 skill 统一使用 [package.json](../../package.json) 的 `version`。升级方式见 [自研 Skill 版本](../../README.md#自研-skill-版本)。

## 安装

自研工作流和第三方依赖已包含在同一仓库中，使用下面的命令一次安装全部 12 个 skill。

依赖：Git、Node.js >= 22.20.0（含 npm/npx），以及本仓库的 GitHub SSH 访问权限。远程安装使用已推送到默认分支的内容。

全局安装到 `~/.agents/skills/`，可在任意目录执行：

```bash
npx skills@1.7.2 add git@github.com:Elliotx15/skills.git --skill '*' --agent universal --global --copy --yes
```

项目级安装到 `<项目>/.agents/skills/`，在目标项目根目录执行：

```bash
npx skills@1.7.2 add git@github.com:Elliotx15/skills.git --skill '*' --agent universal --copy --yes
```

使用前需确认当前 agent 支持从上述目录加载 skill。

修改仓库中的 skill 并推送到远程默认分支后，重新执行对应命令更新已安装副本。

执行有工单的 `dw-impl` 流程或 `dw-fix` 需要当前环境提供 subagent 及续接能力；使用 `dw-swarm` 需要当前环境提供 `swarm` 能力。

## 第三方依赖

- `dw-spec`：`grilling`、`to-spec`、`to-tickets`。
- `dw-impl`：`tdd`、`using-git-worktrees`。
- `dw-fix` 仅在修复 subagent 开始为已确认需要修复的 review 问题修改代码时使用 `tdd`。
- `dw-swarm`：编排调用 `dw-spec`、`dw-impl`、`dw-fix`，不新增第三方依赖。

依赖来源、版本标签和上游路径统一以 [third-skills/skills.json](../../third-skills/skills.json) 为准；完整副本保存在 [skills/third-party](../third-party/)。维护和升级方式见 [仓库 README](../../README.md#维护第三方副本)。

第三方正文保留上游原样。`dw-spec` 调用 `to-spec`、`to-tickets` 时会传入本地文件存储、状态和审阅约定；单独使用第三方 skill 时，应按其正文提供相应上下文。
