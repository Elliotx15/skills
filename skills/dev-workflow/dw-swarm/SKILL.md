---
name: dw-swarm
description: 在单个高配主会话中通过 swarm 编排 dev-workflow 全流程：主会话执行 dw-spec，按需在独立上下文中用指定模型拉起或复用 worker 执行 dw-impl 和 dw-fix。
---

# DW Swarm

## 定位与依赖

- 本 skill 是 `dw-spec`、`dw-impl`、`dw-fix` 的可选 swarm 编排层，不改变三个底层 skill 的路径、状态、worktree、验收与留痕约定。
- 按阶段使用已安装的 `dw-spec`、`dw-impl`、`dw-fix` skill，仅加载当前阶段所需 skill；所需 skill 不可用时，报告缺失项并停止对应阶段。
- 本流程依赖当前环境提供 `swarm` 工具。若环境无 `swarm` 能力，报告阻塞并请用户决定是否改为在当前会话直接执行，不擅自跳过隔离直接修改代码。
- 首次通过 `swarm` 添加 worker 前，若当前环境提供 `swarm_pane` skill，先加载它以维护 Swarm Overview。

## 角色与模型约定

| 角色 | 默认模型 | 上下文与工作区 | 职责 |
| --- | --- | --- | --- |
| Coordinator（当前主会话） | 保持当前会话的高配模型（如 `Gemini 4 Neon (High)`） | 保留完整需求讨论上下文 | 执行 `dw-spec`、需求澄清、把关阻塞与决策、调度和收尾 worker；不直接执行 `dw-impl` 或 `dw-fix` 的代码修改与评论处理 |
| `impl` worker | `gemini-4-neon-medium` | `workspace: "inherit"`，不传 `fork`（全新空白上下文） | 加载并完整执行 `dw-impl`（含工单子代理编排、集成与整体验收） |
| `fix` worker | `gemini-4-neon-medium` | `workspace: "inherit"`，不传 `fork`（全新空白上下文） | 加载并完整执行 `dw-fix`（按 repo 复用读取/修复 subagent、推送、回复并解决讨论） |

- 用户明确指定 `impl` 或 `fix` 使用其他模型时，以用户指定为准。
- 首次创建 worker 前如无法确认默认模型可用，先调用 `swarm(action="models", all=true)` 核对；指定模型不可用时，列出可用候选并请用户选择，不擅自回退到其他模型。
- 禁止为 `impl` 或 `fix` 使用 `workspace: "share"` 或 `"branch"`：`dw-impl` 与 `dw-fix` 均基于主工作区的 `.issues/<task name>/` 自行管理 `worktrees/`、`tickets/` 和 `reviews/review-log.md`，必须使用 `workspace: "inherit"` 共享任务目录，避免副本冲突或在 `kill` 时丢失本地产物。
- 阶段推进均由用户显式触发：不自动从 `dw-spec` 进入 `dw-impl`，不自动触发 `dw-fix`，不自动 `kill` worker。

## 任务目录固定

- 在主会话首次确定产物根目录及 `.issues/<task name>/` 任务目录后，将其解析为绝对路径并在整个任务周期内固定；后续创建或唤醒 worker 时均传递绝对路径。
- 支持从已有 `spec.md` 直接进入实现阶段，或从已有 PR/MR 直接进入修复阶段；开始前先核对或请用户确认任务目录与 `spec.md` 绝对路径。
- 同一主会话中的 `impl` 与 `fix` 仅服务当前 task。若用户切换到另一项无关任务，先请用户确认是否清理旧 worker 或另开新会话，不混用旧上下文。

## 阶段编排

### 1. 需求与 Spec（Coordinator 亲自执行）

1. 在当前主会话加载并执行 `dw-spec`。
2. 汇总 spec（及可选 tickets）的绝对路径，请用户审阅并等待确认；不自动创建 `impl` worker。

### 2. 实现与验收（用户确认开始实现后触发）

1. 调用 `swarm(action="status")` 检查 `impl` 状态：
   - 不存在或已 `killed`：调用 `swarm(action="add", name="impl", model="<实现模型>", workspace="inherit", brief=...)`（不传 `fork`），使用下方“`impl` worker 首次派发模板”。
   - 已存在且处于 `waiting` 或 `stopped`（续跑、spec 修订后继续或补验）：直接通过消息板 `@impl` 唤醒并补充本轮指令及最新绝对路径，不重复创建。
   - 处于 `working`：不重复派发，等待其回报。
2. 当 `impl` 上报 spec 歧义、缺项、冲突或需用户决策时，由 Coordinator 结合需求上下文与用户确认；若因此修订 spec 或 tickets，落盘后再 `@impl` 续跑。
3. 收到 `impl` 的完成汇报后，向用户汇总各 repo 的任务分支、worktree、提交、验收证据与临时 worktree 清理结果。**不 `kill` `impl`**，使其保持 `waiting`（休眠不耗费资源）以备后续续跑或核查。

### 3. MR Review 修复（用户提供 PR/MR 或触发修复时执行）

1. 核对 PR/MR 链接或编号，以及任务目录、`spec.md` 和任务主 worktree 的绝对路径；缺失或不明确时先向用户确认。
2. 调用 `swarm(action="status")` 检查 `fix` 状态：
   - 不存在或已 `killed`：调用 `swarm(action="add", name="fix", model="<修复模型>", workspace="inherit", brief=...)`（不传 `fork`），使用下方“`fix` worker 首次派发模板”。
   - 已存在且处于 `waiting` 或 `stopped`（新一轮 review 或续跑）：直接通过消息板 `@fix` 唤醒，明确本轮 PR/MR、待处理评论范围及相关绝对路径，复用原会话及按 repo 创建的读取/修复 subagent。
   - 处于 `working`：不重复派发，等待其回报。
3. 当 `fix` 上报待确认项（需求取舍、spec 冲突、测试入口确认等）或阻塞项时，由 Coordinator 与用户确认后再 `@fix` 继续。
4. 每轮完成后向用户汇总各 repo 的处理结论、提交与推送结果、验证结果、已解决讨论、未完成项及 `reviews/review-log.md` 绝对路径。**不 `kill` `fix`**，保持 `waiting` 供后续 review 轮次持续复用。

### 4. 任务收尾（用户明确表示合并完成或要求清理时执行）

1. 调用 `swarm(action="status")` 确认无正在运行的 worker。
2. 调用 `swarm(action="kill", name=...)` 清理已创建的 `impl`、`fix` worker。
3. 清理 worker 仅结束其会话，不删除 `dw-impl` 保留的任务分支、任务主 worktree 或 `.issues/<task name>/` 产物，除非用户明确要求。

## 派发模板

首次创建 worker 时使用以下模板并替换占位符；唤醒已有 worker 时直接说明本轮目标、变更与必要绝对路径指针。

### `impl` worker 首次派发模板

```text
请加载并严格按 `dw-impl` skill 完成以下任务的实现、集成与整体验收：

- task name：<task name>
- 任务目录：<任务目录绝对路径>
- spec：<spec.md 绝对路径>
- tickets：<tickets 目录绝对路径，无则填“无”>

执行要求：
- 严格遵循 `dw-impl` 的路径、worktree 分配、TDD、子代理编排、验收证据与复验规则。
- 遇到 spec 歧义、缺项、冲突或需要用户决策的阻塞项时，保留已有成果并立即向 coordinator 汇报，不自行推定。
- 完成后向 coordinator 汇报各 repo 的任务分支、worktree 路径、最终提交 SHA、测试验收证据、临时 worktree 清理结果以及任何阻塞项，然后进入等待状态。
```

### `fix` worker 首次派发模板

```text
请加载并严格按 `dw-fix` skill 处理以下 PR/MR 的 review 评论：

- task name：<task name>
- PR/MR：<PR/MR 链接或编号>
- 任务目录：<任务目录绝对路径>
- spec：<spec.md 绝对路径>
- worktree：<各 repo 任务主 worktree 绝对路径，未提供则填“按上下文/分支核对”>
- 待处理范围：<默认未解决及新增/变更评论，或用户指定范围>

执行要求：
- 严格遵循 `dw-fix` 的角色分配（按 repo 复用读取与修复 subagent）、TDD 边界、推送、回复、解决讨论及 `reviews/review-log.md` 留痕规则。
- 遇到需要用户决定的待确认项（需求取舍、spec 冲突、未确认的测试入口等）或阻塞项时，保留已有成果并立即向 coordinator 汇报，待确认后继续。
- 本轮完成后向 coordinator 汇报各 repo 的处理结论、提交与推送结果、验证结果、已回复并解决的讨论、未完成项及 `reviews/review-log.md` 绝对路径，然后进入等待状态，以便后续 review 轮次续跑。
```
