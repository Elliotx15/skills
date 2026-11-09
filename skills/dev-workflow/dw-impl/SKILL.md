---
name: dw-impl
description: 基于 spec 和可选 tickets 实现任务，按依赖图委派 subagent 并按需集成成果，或直接使用 TDD 完成实现。
---

# DW Impl

## 依赖与调用约定

- 按步骤使用已安装的 `tdd`、`using-git-worktrees` skill，通过当前环境支持的方式加载和执行。仅加载当前步骤需要的 skill；需要的 skill 不可用时，报告缺失项并停止依赖它的步骤。
- 有 tickets 时，由主 agent 使用当前环境提供的 subagent 能力进行派发、续接、等待和结果汇总。所需能力不可用时，报告阻塞。
- 子代理的并发数量遵循当前运行环境的限制，不写死并发数。

## 步骤

1. 接受 spec 文件路径或 task name。提供 spec 路径时按该路径定位；提供 task name 时，从会话初始工作目录的 `.issues/<task name>/` 定位；无法确定时让用户决定。
2. 检查 spec、tickets 是否符合下方路径约束且属于同一 task，不符合则说明理由并结束。tickets 目录可以不存在。读取 spec、tickets 及状态说明，确认涉及 repo、依赖与验收要求。
3. 根据 tickets 情况执行：
   - 有未完成 tickets：执行下方“tickets 编排与集成”。
   - 全部 tickets 为 `done`：执行下方“task 整体验收”。
   - 没有 tickets：基于 spec，使用 `using-git-worktrees` skill 创建或复用各相关 repo 的任务分支和任务主 worktree；全部就绪后，再使用 `tdd` skill 实现。测试 seam 已预先批准。实现后执行下方“task 整体验收”。说明文件不计为 ticket。

## 测试与验收依据

- 单个 ticket 的测试与验收以本票文档为准，包括实现后、同步任务分支后及合并后的验证。
- 整个 task 的测试与验收以 spec 和所有 tickets 文档为准；没有 tickets 时，以 spec 为准。
- 具体测试用例仅用于验证文档已约定的要求，不自行增加、删减或改变测试要求与验收标准。
- 文档仍有待确认项，或缺项、歧义、冲突导致无法确定验收标准时，报告阻塞，请用户确认，不自行推定。

## worktree 分配

每个 repo 使用一个任务分支和一个任务主 worktree。主 agent 根据依赖关系、改动重叠和实际并发情况分配 worktree，不按整个 task 中修改该 repo 的 ticket 总数预先固定模式。

- 同 repo 串行执行：各 ticket 可以共用任务分支和任务主 worktree，不另建 ticket 分支和 worktree。
- 同 repo 并行执行：各并行 ticket 使用独立分支和 worktree，基于对应任务分支创建；任务主 worktree 用于接收合流。
- 一个 worktree 同一时刻只能交给一个执行方使用。任务主 worktree 中的实现、合并和验证同样互斥。
- 同一张 ticket 涉及的不同 repo，可以分别使用任务主 worktree 或独立并行 worktree。
- 一张 ticket 涉及的所有 repo 均完成隔离和归属确认后，才开始修改代码。
- 已派发的 ticket 沿用其分配，不因其他票完成而中途切换 worktree。后续尚未派发的票按当时的并发情况分配。
- 续跑先核对现有分支、worktree、执行方占用及集成状态，保留已有成果，不重复创建或派发。

## tickets 编排与集成

subagent 仅在同一 task 内复用，续接原会话上下文；无法续接时让用户决定。

1. 主 agent 使用 `using-git-worktrees` skill 创建或复用各 repo 的任务分支和任务主 worktree。
2. 按依赖图派发：全部前置票为 `done` 后，每张 ticket 使用一个实现 subagent，续跑或修复时复用原 subagent。无依赖的 tickets 可以并行，包括同 repo 的 tickets。
3. 派发时逐仓指定分支和 worktree：
   - 使用任务主 worktree 的 repo：由实现 subagent 直接复用。
   - 使用独立并行 worktree 的 repo：主 agent 分配 ticket 分支名和 worktree 路径，由实现 subagent 创建或复用。
   - 执行中、待集成或已阻塞的票不重复派发。
4. 实现成功后，仅对使用独立并行 worktree 的 repo 派发合并 subagent。同一 repo 的各票合并复用同一个合并 subagent，串行执行；合并 subagent 负责处理冲突及合并后的测试验收。
5. 主 agent 按本票文档核对各 repo 的结果：
   - 使用任务主 worktree 的 repo：改动已提交，并通过测试与验收。
   - 使用独立并行 worktree 的 repo：改动已提交、合入任务分支，并通过合并后的测试与验收。
   - 所有相关 repo 均满足条件后，将原始 ticket 的 `Status` 改为 `done`，立即派发新解锁且满足 worktree 独占条件的票。
6. 按下方“临时 worktree 清理”清理已完成合流的并行 worktree。
7. 失败或需用户决策时，该票保持 `ready`，保留成果并汇报阻塞原因。其依赖票等待，其他可安全推进的票继续；无可推进任务且无运行中的 subagent 时，汇总阻塞项，等待用户处理。
8. 全部 tickets 完成后，执行“task 整体验收”。

## 临时 worktree 清理

并行 ticket 在某 repo 的成果合流并通过验收后，主 agent 确认以下条件：

- 对应执行方已结束对该 worktree 的操作。
- 需要保留的代码成果均已提交并合入任务分支。
- worktree 中没有遗留改动或其他需要保留的文件。

满足条件后，通过 Git worktree 的移除机制删除该临时 worktree，保留对应分支和提交。

不能确认满足条件或移除失败时，保留 worktree 并报告原因，不强制删除。清理结果单独报告，不回退已经满足验收条件的 ticket 状态。

任务主 worktree 和任务分支在完成后保留。

## task 整体验收

1. 主 agent 在各 repo 的任务主 worktree 中，依据 spec 和所有 tickets 文档执行整体测试与验收；没有 tickets 时，以 spec 为准。全部 tickets 为 `done` 不等于 task 验收通过。
2. 没有 tickets 时，通过验收后，在各相关任务主 worktree 中仅提交本次实现改动。
3. 通过后汇总各 repo 的任务分支、worktree、提交、测试验收及临时 worktree 清理结果，明确 task 整体验收结果。未通过或需用户决策时，保留成果并汇报阻塞原因，不报告 task 完成。

## 路径与 worktree 约束

- spec：`.issues/<task name>/<spec 文件>`，默认 `spec.md`。
- tickets：`.issues/<task name>/tickets/`。
- worktrees：`.issues/<task name>/worktrees/`。

定位 spec 后，将其所在的 `.issues/<task name>/` 解析为绝对路径并固定为任务目录。tickets 和 worktrees 均位于此目录下，不因进入 repo、切换 worktree 或委派 subagent 而重新定位。

在已确定的任务目录下：

- 每个 repo 的任务主 worktree 命名为 `wt-<repo name>`。
- 并行 ticket 的独立 worktree 命名为 `wt-<repo name>-<NN>`，`NN` 使用 ticket 编号。
- 无 tickets 时，直接使用任务主 worktree 实现。
- 创建分支前，按项目的 Git 约定确认 base branch 与分支命名，不假设默认分支名。
- 任务分支从已确认的 base branch 创建；并行 ticket 分支从对应任务分支创建。
- 任务主 worktree 可供本任务同一 repo 的不同 tickets 串行复用。
- 并行 worktree 仅供本任务、同一 repo、同一张 ticket 续跑或修复时复用。
- 创建或复用前确认任务归属，不接管其他任务的分支或 worktree，不覆盖已有成果。
- 无法确定归属或按规定路径创建、复用时，让用户决定，不改到其他位置实现。
- 仅在已分配的任务 worktree 中实现与合并，不夹带其他任务或用户的改动。
- 完成后不自动将任务分支合入 repo 原来的分支。

## 派发提示词

首次派发使用以下固定模板，仅替换占位符；续接时补充本轮任务和必要指针。路径使用绝对路径。

实现模板按 repo 分别列出分配方式，没有对应 repo 的列表填“无”。合并模板仅用于独立并行 worktree 的成果，每次只填写对应 repo。

### 实现 subagent

```text
基于 spec（<文件绝对路径>）和 tickets（<目录绝对路径>），
使用 `tdd` skill 实现并验收 ticket <编号>。测试 seam 已预先批准。
本票所有测试与验收以本票文档为准，具体用例仅验证已约定要求，不自行增减或改变测试要求与验收标准。
文档仍有待确认项，或缺项、歧义、冲突导致无法确定标准时，报告阻塞，不自行推定。

使用任务主 worktree 的 repo：
<repo 来源绝对路径 → 任务主 worktree 绝对路径；任务分支：<分支名>>

复用主 agent 已准备的任务分支与 worktree，在其中实现、测试与验收，
仅提交本票改动，不另建 ticket 分支或 worktree。

使用独立并行 worktree 的 repo：
<repo 来源绝对路径 → ticket worktree 绝对路径；ticket 分支：<分支名>；任务分支：<分支名>>

使用 `using-git-worktrees` skill 创建或复用指定的 ticket worktree。
首次创建 ticket 分支与 worktree，分支基于对应任务分支。
验收后仅提交本票改动，再将最新任务分支合入 ticket 分支，
重新测试与验收，并提交必要修复。
不将 ticket 分支合入任务分支。

本票涉及的所有 repo 均确认隔离、归属和分配后，才开始修改代码。
仅使用分配给本票的分支与 worktree；续跑保留已有成果。
归属不明或 worktree 正被其他执行方使用时，报告阻塞。
不自行切换、清理 worktree 或删除分支。

返回各 repo 使用的分支、worktree、提交及测试验收结果。
遇到阻塞或需用户决策时，保留成果并报告。
不修改 ticket 状态，不将任务分支合入 repo 原来的分支。
```

### 合并 subagent

```text
读取当前 ticket（<文件绝对路径>），并查阅 spec（<文件绝对路径>）中的相关需求与约束。
其他 tickets（<目录绝对路径>）仅在处理冲突或确认关联行为时按需读取。
本票所有测试与验收以本票文档为准，具体用例仅验证已约定要求，不自行增减或改变测试要求与验收标准。
文档仍有待确认项，或缺项、歧义、冲突导致无法确定标准时，报告阻塞，不自行推定。

将 ticket <编号> 在以下 repo 中的成果集成到任务分支：
<repo 来源绝对路径；ticket 分支：<分支名>；待集成提交：<提交标识> → 任务分支：<分支名>；任务主 worktree：<绝对路径>>

在指定任务主 worktree 中合并，依据 spec 和本票要求处理冲突，
按本票文档执行该 repo 相关的测试与验收，仅提交本次集成改动。
任务主 worktree 正被其他执行方使用时，报告阻塞。

返回该 repo 的集成提交及测试验收结果。
遇到阻塞或需用户决策时，保留成果并报告。
不修改 ticket 状态，不清理 worktree 或删除分支，
不将任务分支合入 repo 原来的分支。
```
