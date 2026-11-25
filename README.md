# Skills

面向通用 agent 的 skill 集合，包含自定义开发工作流和固定版本的第三方 skill。

## 安装

依赖：Git、Node.js >= 22.20.0（含 npm/npx），以及本仓库的 GitHub SSH 访问权限。

全局安装全部 12 个 skill 到 `~/.agents/skills/`，可在任意目录执行：

```bash
npx skills@1.7.2 add git@github.com:Elliotx15/skills.git --skill '*' --agent universal --global --copy --yes
```

项目级安装到 `<项目>/.agents/skills/`，在目标项目根目录执行：

```bash
npx skills@1.7.2 add git@github.com:Elliotx15/skills.git --skill '*' --agent universal --copy --yes
```

使用前需确认当前 agent 支持从上述目录加载 skill。

自研 skill 和第三方副本均从本仓库安装，无需单独运行依赖安装脚本。远程安装使用已推送到默认分支的内容；重新执行对应命令可更新已安装副本。第三方版本由本仓库维护，上游发布新版本不会自动改变这里的副本。

## 本项目 Skill

- **[dw-spec](skills/dev-workflow/dw-spec/SKILL.md)**：对齐需求与方案，生成本地 spec，并按需拆分 tickets，供用户审阅。
- **[dw-impl](skills/dev-workflow/dw-impl/SKILL.md)**：基于 spec 和可选 tickets，在任务专属 worktree 中完成实现、集成、测试验收与代码提交。
- **[dw-fix](skills/dev-workflow/dw-fix/SKILL.md)**：按 repo 复用专属读取和修复 subagent，基于 spec 和代码处理 PR/MR review 评论，推送修复、回复、解决讨论并留痕。
- **[dw-swarm](skills/dev-workflow/dw-swarm/SKILL.md)**：可选的 swarm 编排层，在单个高配主会话中执行 `dw-spec`，按需拉起或复用指定模型的 worker 在独立上下文中执行 `dw-impl` 和 `dw-fix`。

四个自研 skill 使用统一版本，以 [package.json](package.json) 的 `version` 为准。

## 第三方 Skill

以下目录保存完整的指定版本 skill 目录副本。仓库地址、版本标签和上游路径统一记录在 [依赖清单](third-skills/skills.json)。

- **[grilling](skills/third-party/grilling/SKILL.md)**：通过多轮追问检验想法与方案，澄清关键决策，形成共同理解。
- **[domain-modeling](skills/third-party/domain-modeling/SKILL.md)**：澄清领域术语，以具体场景检验概念边界，并维护术语表和架构决策记录（ADR）。
- **[codebase-design](skills/third-party/codebase-design/SKILL.md)**：围绕深模块设计，统一模块与接口术语，明确接口位置，提升代码的可测试性与可维护性。
- **[to-spec](skills/third-party/to-spec/SKILL.md)**：将已有讨论整理为包含需求、实现决策和测试方案的 spec。
- **[to-tickets](skills/third-party/to-tickets/SKILL.md)**：将计划或 spec 拆分为可独立验证、具有明确依赖关系的 tickets。
- **[tdd](skills/third-party/tdd/SKILL.md)**：通过先写失败测试、再完成最小实现的循环，以测试驱动功能开发与缺陷修复。
- **[handoff](skills/third-party/handoff/SKILL.md)**：将当前会话整理为交接文档，供新会话或其他 agent 继续工作。
- **[using-git-worktrees](skills/third-party/using-git-worktrees/SKILL.md)**：创建或复用 Git worktree，为开发任务提供隔离工作区。

第三方正文和元数据保留上游原样。本仓库只收录清单中的 8 个第三方 skill；它们在特定场景下提到的其他 skill（如 `setup-matt-pocock-skills`、`code-review`）不会被递归安装。开发工作流的调用约定见 [Dev Workflow](skills/dev-workflow/README.md)。

## 本地维护

本仓库使用 Node.js 和 npm 管理维护脚本、开发依赖及自研 skill 版本。克隆后在仓库根目录安装锁定的开发依赖：

```bash
npm ci
```

常用命令：

| 命令 | 用途 |
| --- | --- |
| `npm run skills:list` | 列出本仓库可安装的 skill |
| `npm run check` | 运行回归测试，不联网 |
| `npm run sync:third -- --dry-run` | 预览第三方同步范围，不联网、不写文件 |
| `npm run sync:third` | 同步固定版本的第三方副本 |
| `npm run check:third` | 比较第三方副本与固定版本上游 |

`skills` CLI 版本锁定在 `devDependencies`，完整依赖树由 `package-lock.json` 固定。第三方 skill 的来源版本仍由 `third-skills/skills.json` 独立管理。

## 自研 Skill 版本

所有自研 skill 随本仓库统一发布，版本由 `package.json.version` 管理。

按改动类型选择一个升版命令：

| 命令 | 用途 |
| --- | --- |
| `npm run version:patch` | 修正文案、错误或兼容性问题 |
| `npm run version:minor` | 增加兼容的新能力 |
| `npm run version:major` | 引入不兼容的工作流或调用约定 |

这些命令先运行测试，再通过 npm 更新 `package.json` 和 `package-lock.json` 的版本号。需要指定确切版本时可执行 `npm version 0.2.0 --no-git-tag-version`。

升版命令均带 `--no-git-tag-version`，只修改文件；提交、创建 Git 标签和推送由维护者另行执行。当前包设为 `private`，通过 Git 仓库分发。[npm version 行为说明](https://docs.npmjs.com/cli/v10/commands/npm-version)

发布时，Git 标签使用与包版本对应的 `v<版本号>`。标签创建并推送后，可以固定安装该版本；例如发布 `v0.1.0` 后：

```bash
npx skills@1.7.2 add https://github.com/Elliotx15/skills/tree/v0.1.0 --skill '*' --agent universal --global --copy --yes
```

这里的 `skills@1.7.2` 是安装工具版本，`v0.1.0` 是本仓库版本，实际下载内容由安装源的 Git 标签或 commit 决定。

## 维护第三方副本

清单中每个来源只包含三个字段：

| 字段 | 用途 |
| --- | --- |
| `repository` | 上游 GitHub 仓库地址 |
| `version` | 要同步的版本标签，如 `v1.3.1` |
| `skills` | 上游 skill 目录路径列表 |

脚本以路径最后一级目录名作为 skill 名称，自动同步到 `skills/third-party/<名称>/`；不同来源的名称也不能重复。

维护者修改清单中的版本标签后，在本仓库根目录执行：

```bash
npm run sync:third -- --dry-run
npm run sync:third
npm run check:third
```

同步脚本读取指定版本标签所指向的源码，原样复制完整 skill 目录。所有来源和相对文件引用校验成功后才替换副本；`skills/third-party/` 完全由脚本管理，同步会覆盖本地改动并移除清单以外的文件。`--check` 比较文件内容及可执行权限，发现缺失、修改或多余文件时返回非零。

可使用已有 Git 仓库离线同步或检查；仓库需包含清单指定的版本标签及其源码。对所有来源指定 `--source-dir` 后不联网，例如：

```bash
npm run check:third -- \
  --source-dir mattpocock/skills=/path/to/mattpocock-skills \
  --source-dir obra/superpowers=/path/to/superpowers
```

同步后审阅清单和副本差异，再一起提交、推送。本脚本只维护源码，不会安装到本机的 agent 目录。

回归测试使用临时 Git 仓库，不联网、不修改已安装的 skill：

```bash
npm test
```
