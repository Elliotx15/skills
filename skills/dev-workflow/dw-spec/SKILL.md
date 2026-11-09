---
name: dw-spec
description: 对齐需求与方案，生成本地 spec，并按需拆分 tickets，供用户审阅。
---

# DW Spec

## 依赖与调用约定

- 按步骤使用已安装的 `grilling`、`to-spec`、`to-tickets` skill，通过当前环境支持的方式加载和执行。仅加载当前步骤需要的 skill；需要的 skill 不可用时，报告缺失项并停止依赖它的步骤。
- 调用 `to-spec`、`to-tickets` skill 时，明确本流程使用本地文件存储产物，并传入下方的路径、状态和审阅约定。
- 用户提供的 issue 引用用于读取需求、关联来源和确定 task name；本流程生成的 spec 与 tickets 保存到约定的本地路径。

## 步骤

1. 使用 `grilling` skill 对齐需求与方案。收尾时总结测试方案与 Acceptance criteria 设计，包括整体验收目标、关键场景、范围边界、测试边界（seams）及验证方式；只给出设计摘要，不逐条展开具体规则。请用户确认后再调用 `to-spec` skill。
2. 使用 `to-spec` skill 生成 spec，将已确认的设计落实为整体需求的测试要求与 Acceptance criteria，不重复确认测试方案与验收设计。
3. 基于 spec 判断任务能否在一个新上下文中完成实现与验证：
   - 能：跳过第 4 步，进入第 5 步。
   - 不能：进入第 4 步。
4. 使用 `to-tickets` skill 基于 spec 生成 tickets，为拆分后的需求细化本票测试要求与 Acceptance criteria；跳过拆分方案确认，在第 5 步统一审阅。
5. 汇总说明，给出 spec 路径、拆票判断及理由；若生成 tickets，列出其路径和依赖关系。请用户审阅产物中的具体测试要求、验收规则及待确认项，然后结束，不自动实现。

## 测试与验收内容约束

- spec 使用 `Testing Decisions` 记录整体测试方案、测试边界（seams）与验证方式，增加 `Acceptance criteria` 章节，记录整体需求的可验证完成条件。
- 每张 ticket 包含 `Acceptance criteria` 章节，记录拆分后需求的本票验收标准，并写明本票测试要求、测试边界与验证方式；承接并细化 spec，不自行新增需求。
- 设计摘要的确认不等于批准生成后的所有细节，具体测试要求与验收标准以用户审阅后的文档为准。生成时若需新增业务决策，明确标为待确认并在审阅时指出，不视为已批准。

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

- spec 不维护状态；待确认项解决后，用户确认开始实现，即视为产物中的具体规则审阅通过。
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
