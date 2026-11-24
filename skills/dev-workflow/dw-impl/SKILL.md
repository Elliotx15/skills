---
name: dw-impl
description: 基于 spec 和可选 tickets 实现、集成并验收任务。按依赖派发工单，无工单时直接使用 TDD 实现。
---

# DW Impl

## 依赖与调用约定

- 按步骤使用已安装的 `tdd`、`using-git-worktrees` skill，通过当前环境支持的方式加载和执行。仅加载当前步骤需要的 skill；需要的 skill 不可用时，报告缺失项并停止依赖它的步骤。
- 有 tickets 时使用当前环境的 subagent 及续接能力。所需能力不可用时，报告受影响的步骤。
- 子代理的并发数量遵循当前运行环境的限制，不写死并发数。

## 步骤

1. 接受 spec 文件路径或 task name。提供 spec 路径时按该路径定位；提供 task name 时，从会话初始工作目录的 `.issues/<task name>/` 定位；无法确定时让用户决定。
2. 检查 spec、tickets 是否符合下方路径约束且属于同一 task，不符合则说明理由并结束。tickets 目录可以不存在。读取 spec、tickets 及状态说明，确认涉及 repo、依赖与验收要求。
3. 根据 tickets 情况执行：
   - 有未完成 tickets：执行下方“tickets 编排与集成”。
   - 全部 tickets 为 `done`：执行下方“task 整体验收”。
   - 没有 tickets：基于 spec，使用 `using-git-worktrees` skill 创建或复用各相关 repo 的任务分支和任务主 worktree；全部就绪后，再使用 `tdd` skill 实现。测试 seam 已预先批准。实现后执行下方“task 整体验收”。说明文件不计为 ticket。

## 测试与验收依据

- 工单阶段执行本工单和仓库明确要求的检查，覆盖本工单行为和受影响的共享入口。仅在整体验收时要求的全仓检查留到任务收尾。
- 任务整体验收覆盖 spec、所有工单及仓库要求的检查。没有工单时，按 spec 及仓库要求验收。
- 具体测试用例仅用于验证文档已约定的要求，不自行增加、删减或改变测试要求与验收标准。
- 文档仍有待确认项，或缺项、歧义、冲突导致无法确定验收标准时，报告阻塞，请用户确认，不自行推定。

### 验收证据与复验

- 逐项记录被测提交 SHA、worktree 及其干净状态、实际命令、退出码、覆盖范围、关键环境（包括配置、依赖、临时 overlay 或夹具替换），以及清理 worktree 后仍可访问的日志位置。标出跳过或未覆盖的检查。跨仓验收记录所有参与仓库的 SHA。
- 任务分支快进到已验证的同一 SHA 时，若验证时和当前工作区都干净，所需范围已覆盖，配置、依赖和其他运行条件一致，且无影响该项验收的 overlay 或夹具替换，可直接复用成功结果。工单或仓库指定实跑位置或阶段时，证据须来自该位置和阶段，否则按要求实跑。
- 合流改变待交付代码时，在实际集成提交上复跑受影响的验收和共享入口。影响范围不明时，跑完整的相关套件。对缺少有效证据的检查逐项补跑。临时 overlay 或夹具替换只证明实际跑过的路径，验收默认接线时须移除替换再跑。

## worktree 分配

每个 repo 使用一个任务分支和一个任务主 worktree。主 agent 根据依赖关系、改动重叠和实际并发情况分配 worktree，不按整个 task 中修改该 repo 的 ticket 总数预先固定模式。

- 同 repo 串行执行：各 ticket 可以共用任务分支和任务主 worktree，不另建 ticket 分支和 worktree。
- 同 repo 并行执行：各并行 ticket 使用独立分支和 worktree，基于对应任务分支创建；任务主 worktree 用于接收合流。
- 一个 worktree 同一时刻只能交给一个执行方使用。任务主 worktree 中的实现、合并和验证同样互斥。
- 同一张 ticket 涉及的不同 repo，可以分别使用任务主 worktree 或独立并行 worktree。
- 一张 ticket 涉及的所有 repo 均完成隔离和归属确认后，才开始修改代码。
- 已派发的 ticket 沿用其分配，不因其他工单完成而中途切换 worktree。后续尚未派发的工单按当时的并发情况分配。
- 续跑先核对现有分支、worktree、执行方占用及集成状态，保留已有成果，不重复创建或派发。

## tickets 编排与集成

subagent 仅在同一 task 内复用，续接原会话上下文；无法续接时让用户决定。

1. 主 agent 使用 `using-git-worktrees` skill 创建或复用各 repo 的任务分支和任务主 worktree。
2. 全部前置工单为 `done` 后，主会话直接为每张就绪工单委派实现 subagent，续跑或修复时直接续接对应的原实现 subagent。无依赖的工单可以并行，包括同 repo 的工单。
3. 派发时逐仓指定分支和 worktree：
   - 使用任务主 worktree 的 repo：由实现 subagent 直接复用。
   - 使用独立并行 worktree 的 repo：主 agent 分配 ticket 分支名和 worktree 路径，由实现 subagent 创建或复用。
   - 执行中、待集成或已阻塞的工单不重复派发。
4. 实现方交付已提交的改动及验收证据。对使用独立并行 worktree 的 repo，主会话派发合并 subagent，并交付待集成提交与证据。同一 repo 的各工单合并复用同一个合并 subagent，串行执行。合并 subagent 独占任务主 worktree 后读取最新任务 HEAD，在其中完成必要的合并、冲突处理与复验，并返回实际集成 SHA 和证据。直接使用任务主 worktree 的 repo 由主会话核对提交和证据。
5. 主 agent 按本工单文档核对各 repo 的结果：
   - 使用任务主 worktree 的 repo：改动已提交，并通过测试与验收。
   - 使用独立并行 worktree 的 repo：改动已提交、合入任务分支，集成结果已有符合“验收证据与复验”的有效证据。
   - 涉及跨仓检查时，固定参与验收的各仓集成版本，核对证据对应这一组提交，缺项由主会话协调补跑。
   - 所有相关 repo 均满足条件后，将原始 ticket 的 `Status` 改为 `done`，立即派发新解锁且满足 worktree 独占条件的工单。
6. 失败或需用户决策时，该工单保持 `ready`，保留成果并汇报阻塞原因。依赖该工单的后续工单等待，其他可安全推进的工单继续；无可推进任务且无运行中的 subagent 时，汇总阻塞项，等待用户处理。
7. 全部 tickets 完成后，执行“task 整体验收”。

## 临时 worktree 清理

合流验收通过后先回写状态并派发已解锁的工单。主 agent 在调度空档或任务收尾时集中清理已合流并通过验收的临时 worktree，移除前逐一确认：

- 对应执行方已结束对该 worktree 的操作。
- 需要保留的代码成果均已提交并合入任务分支。
- worktree 中没有遗留改动或其他需要保留的文件。

满足条件后，通过 Git worktree 的移除机制删除该临时 worktree，保留对应分支和提交。

不能确认满足条件或移除失败时，保留 worktree 并报告原因，不强制删除。清理结果单独报告，不回退已经满足验收条件的 ticket 状态。

任务主 worktree 和任务分支在完成后保留。

## task 整体验收

1. 主会话在各仓任务主 worktree 固定最终 HEAD，按“测试与验收依据”逐项核对整体要求。没有工单时，先在各相关任务主 worktree 仅提交本次实现改动，再验收该提交。
2. 按“验收证据与复验”逐项核对已有结果。最后一张工单已在任务主 worktree 用这组最终提交、按相同条件跑完全部要求时，可直接复用整套证据。还有缺项或版本、条件发生变化时，在任务主 worktree 补跑缺少证据或受影响的检查，影响范围不明时跑完整的相关套件。确认最终交付的各仓 HEAD 与整体验收结果对应后才报告通过。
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
基于 spec（<文件绝对路径>）、tickets（<目录绝对路径>）和 dw-impl（<SKILL.md 绝对路径>），
使用 `tdd` skill 实现并验收 ticket <编号>。测试 seam 已预先批准。
按“测试与验收依据”执行本工单和仓库要求的检查，覆盖本工单及受影响的共享入口。
文档仍有待确认项，或缺项、歧义、冲突导致无法确定标准时，报告阻塞，不自行推定。

使用任务主 worktree 的 repo：
<repo 来源绝对路径 → 任务主 worktree 绝对路径；任务分支：<分支名>>

复用主 agent 已准备的任务分支与 worktree，在其中实现、测试与验收，
仅提交本工单改动并验证待交付提交，直接交付任务分支上的结果。

使用独立并行 worktree 的 repo：
<repo 来源绝对路径 → ticket worktree 绝对路径；ticket 分支：<分支名>；任务分支：<分支名>>

使用 `using-git-worktrees` skill 创建或复用指定的 ticket worktree。
首次创建 ticket 分支与 worktree，分支基于对应任务分支。
仅提交本工单改动并验证待交付提交。将最新任务 HEAD 的核对、必要合并、冲突处理及集成复验交给合并 subagent。

本工单涉及的所有 repo 均确认隔离、归属和分配后，才开始修改代码。
仅使用分配给本工单的分支与 worktree；续跑保留已有成果。
归属不明或 worktree 正被其他执行方使用时，报告阻塞。
不自行切换、清理 worktree 或删除分支。

返回各 repo 的分支、worktree、已提交改动和“验收证据与复验”要求的证据。
遇到阻塞或需用户决策时，保留成果并报告。
不修改 ticket 状态，不将任务分支合入 repo 原来的分支。
```

### 合并 subagent

```text
读取当前 ticket（<文件绝对路径>）及 dw-impl（<SKILL.md 绝对路径>），查阅 spec（<文件绝对路径>）中的相关需求与约束。
其他 tickets（<目录绝对路径>）仅在处理冲突或确认关联行为时按需读取。
按“测试与验收依据”和“验收证据与复验”决定复用与复验范围。
文档仍有待确认项，或缺项、歧义、冲突导致无法确定标准时，报告阻塞，不自行推定。

将 ticket <编号> 在以下 repo 中的成果集成到任务分支：
<repo 来源绝对路径；ticket 分支：<分支名>；待集成提交：<提交标识> → 任务分支：<分支名>；任务主 worktree：<绝对路径>>
实现方验收证据：<按“验收证据与复验”记录的逐项结果或其可访问位置>

确认指定任务主 worktree 已独占且干净后读取最新任务 HEAD。在该 worktree 中合并交付提交，
仓库允许且可快进时优先快进。依据 spec 和本工单要求处理冲突，仅提交本次集成改动。
按规则复用证据或复跑所需验收。
任务主 worktree 正被其他执行方使用或有遗留改动时，报告阻塞。

返回该 repo 的集成 SHA、复用或实跑的验收证据及尚未覆盖的检查。
遇到阻塞或需用户决策时，保留成果并报告。
不修改 ticket 状态，不清理 worktree 或删除分支，
不将任务分支合入 repo 原来的分支。
```
