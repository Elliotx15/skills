# Dev Workflow

面向 Codex CLI 和桌面 App 的软件开发工作流 skills：

- [dw-spec](dw-spec/SKILL.md)：对齐需求与方案，生成本地 spec，并按需拆分 tickets，交给用户审阅。
- [dw-impl](dw-impl/SKILL.md)：基于 spec 和可选 tickets，在任务专属 worktree 中实现、验收并提交代码；有 tickets 时，通过 Codex 内置 subagent 按依赖图编排与集成。

## 安装

先通过 [安装脚本](../../scripts/install-codex-skills.sh) 安装同一范围的第三方依赖，再单独安装两个工作流 skill。

以下命令使用本仓库的 SSH remote，仅安装 `dw-spec` 和 `dw-impl`。安装前需配置 GitHub SSH 访问权限，并确保两个 skill 已推送到远程默认分支。

全局安装，可在任意目录执行：

```bash
npx skills@1.7.2 add git@github.com:Elliotx15/skills.git --skill dw-spec dw-impl --agent codex --global --copy --yes
```

项目级安装，在目标项目根目录执行：

```bash
npx skills@1.7.2 add git@github.com:Elliotx15/skills.git --skill dw-spec dw-impl --agent codex --copy --yes
```

修改仓库中的 skill 并推送到远程默认分支后，重新执行对应命令更新已安装副本。

执行有 tickets 的 `dw-impl` 流程需要当前 Codex 环境提供内置 subagent 能力。

## 第三方依赖

- `dw-spec`：`grilling`、`to-spec`、`to-tickets`。
- `dw-impl`：`tdd`、`using-git-worktrees`。

依赖来源、固定版本和 commit 统一以 [third-skills/skills.json](../../third-skills/skills.json) 为准；依赖副本不随本目录维护。
