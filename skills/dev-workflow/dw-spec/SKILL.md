---
name: dw-spec
description: 对齐需求与方案，生成本地 spec，并按需拆分 tickets，供用户审阅。
---

# DW Spec

## 依赖与调用约定

- 按当前步骤加载 `grilling`、`to-spec` 或 `to-tickets`。需要维护领域知识时加载 `domain-modeling`。若依赖缺失，报告缺失项并停止依赖它的步骤。
- 调用 `to-spec` 时，明确要求按其 `<spec-template>` 的章节、顺序和内容要求生成 spec。保留模板的章节标题，正文使用需求的语言。中文需求的 User Stories 按“作为……，我想……，以便……”逐条编写。拆票判断及理由只写入第 5 步的交付摘要。
- 调用 `to-tickets` 生成本地工单时，明确要求按其 `<local-ticket-template>` 的字段、顺序和格式逐张生成工单。
- 两次调用均传入下方适用的本地路径、状态和审阅约定，仅在这些明确规定的事项上覆盖子 skill 的默认约定。
- 用户提供的 issue 引用用于读取需求、关联来源和确定 task name；本流程生成的 spec 与 tickets 保存到约定的本地路径。

## 步骤

1. 使用 `grilling` 对齐需求与方案，请用户确认后再调用 `to-spec`。
   - 查阅各参与仓已有的领域文档，优先遵循 `docs/agents/domain.md`。单一领域读取根目录 `GLOSSARY.md` 和相关 `docs/adr/`；有 `GLOSSARY-MAP.md` 时，沿地图读取相关领域的词表、ADR 及适用的系统级 ADR。
   - 术语确认后用 `domain-modeling` 更新所属领域词表；符合该 skill 的决策记录标准时提议 ADR。跨仓共同决策优先存于共享文档仓；没有共享文档仓时放在契约归属仓的 `docs/adr/`，其他仓引用同一份。
2. 使用 `to-spec` skill 生成 spec。
3. 基于 spec 判断任务能否在一个新上下文中完成实现与验证：
   - 能：跳过第 4 步，进入第 5 步。
   - 不能：进入第 4 步。
4. 使用 `to-tickets` skill 基于 spec 生成 tickets；跳过拆分方案确认，在第 5 步统一审阅。
5. 汇总说明，给出 spec 路径、拆票判断及理由；若生成 tickets，列出其路径和依赖关系。请用户审阅产物，然后结束，不自动实现。

## 产物路径约束

需求范围确定后，单 repo 取该仓主检出根目录，多 repo 取项目约定的 workspace 根目录。优先从项目说明或用户提供的路径确定 workspace；归属有歧义时再确认。将 `.scratch/<task name>/` 解析为绝对路径，各参与仓和 worktree 共用这一个任务目录。

调用 `to-spec`、`to-tickets` 时指定本地 Markdown tracker，并传入任务目录下的绝对路径：

- spec：`spec.md`
- tickets：`issues/<NN>-<slug>.md`，每张 ticket 一个文件，从 `01` 起按依赖顺序编号。

`task name` 命名规则：

- Linear issue：使用完整 ID，例如 `ENG-123`。
- GitHub / GitLab issue：使用纯编号，例如 `123`，不加平台前缀。
- 无 issue ID：使用简短需求描述。
- 存在多个候选 ID 时，询问用户确定主任务。

## 状态约束

- spec 不维护状态；用户确认开始实现，即视为产物审阅通过。
- 每张 ticket 使用 `Status` 字段记录状态，初始化为 `ready`。
