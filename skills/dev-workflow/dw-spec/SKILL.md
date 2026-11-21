---
name: dw-spec
description: 对齐需求与方案，生成本地 spec，并按需拆分 tickets，供用户审阅。
---

# DW Spec

## 依赖与调用约定

- 按步骤使用已安装的 `grilling`、`to-spec`、`to-tickets` skill，通过当前环境支持的方式加载和执行。仅加载当前步骤需要的 skill；需要的 skill 不可用时，报告缺失项并停止依赖它的步骤。
- 调用 `to-spec` 时，明确要求按其 `<spec-template>` 的章节、顺序和内容要求生成 spec。保留模板的章节标题，正文使用需求的语言。中文需求的 User Stories 按“作为……，我想……，以便……”逐条编写。拆票判断及理由只写入第 5 步的交付摘要。
- 调用 `to-tickets` 生成本地工单时，明确要求按其 `<local-ticket-template>` 的字段、顺序和格式逐张生成工单。
- 两次调用均传入下方适用的本地路径、状态和审阅约定，仅在这些明确规定的事项上覆盖子 skill 的默认约定。
- 用户提供的 issue 引用用于读取需求、关联来源和确定 task name；本流程生成的 spec 与 tickets 保存到约定的本地路径。

## 步骤

1. 使用 `grilling` skill 对齐需求与方案。请用户确认后再调用 `to-spec` skill。
2. 使用 `to-spec` skill 生成 spec。
3. 基于 spec 判断任务能否在一个新上下文中完成实现与验证：
   - 能：跳过第 4 步，进入第 5 步。
   - 不能：进入第 4 步。
4. 使用 `to-tickets` skill 基于 spec 生成 tickets；跳过拆分方案确认，在第 5 步统一审阅。
5. 汇总说明，给出 spec 路径、拆票判断及理由；若生成 tickets，列出其路径和依赖关系。请用户审阅产物，然后结束，不自动实现。

## 产物路径约束

流程开始时，从会话上下文确定并记录会话初始工作目录的绝对路径，作为产物根目录。单 repo 和多 repo 任务均使用此根目录；后续进入 repo 或 worktree 不改变它。

以下路径均相对于产物根目录。调用 `to-spec`、`to-tickets` 时，传入解析后的绝对路径：

- spec：`.issues/<task name>/spec.md`
- tickets：`.issues/<task name>/tickets/<NN>-<short-name>.md`，每张 ticket 一个文件，按依赖顺序编号。
- ticket 状态说明：`.issues/<task name>/tickets/README.md`

`task name` 命名规则：

- Linear issue：使用完整 ID，例如 `ENG-123`。
- GitHub / GitLab issue：使用纯编号，例如 `123`，不加平台前缀。
- 无 issue ID：使用简短需求描述。
- 存在多个候选 ID 时，询问用户确定主任务。

## 状态约束

- spec 不维护状态；用户确认开始实现，即视为产物审阅通过。
- 每张 ticket 使用 `Status` 字段记录状态，初始化为 `ready`。
- 不在每张 ticket 中重复写入状态维护说明。生成 tickets 时，在其目录下创建 `README.md`，内容如下：

```markdown
# Ticket 状态

每张 ticket 通过 `Status` 记录执行进度：

- `ready`：初始化状态，尚未实现完成；实施过程中保持此状态。
- `done`：实现完成，所有相关 repo 的改动均已提交，必要的集成已完成，并按本票文档通过测试与验收。

由主 agent 核对上述完成条件后，将原始 ticket 的 `Status` 从 `ready` 改为 `done`。实现与合并 subagent 不修改 ticket 状态。

全部 tickets 为 `done` 不等于 task 验收通过；仍须依据 spec 和所有 tickets 文档完成 task 整体测试与验收。
```
