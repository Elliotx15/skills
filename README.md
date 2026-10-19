# Skills

面向 Codex 的 skill 集合，包含自定义开发工作流和固定版本的第三方 skill。

## 本项目 Skill

- **[dw-spec](skills/dev-workflow/dw-spec/SKILL.md)**：对齐需求与方案，生成本地 spec，并按需拆分 tickets，供用户审阅。
- **[dw-impl](skills/dev-workflow/dw-impl/SKILL.md)**：基于 spec 和可选 tickets，在任务专属 worktree 中完成实现、集成、测试验收与代码提交。

## 第三方 Skill

以下链接指向本地依赖清单，其中记录了各 skill 的来源和固定版本。

- **[grilling](third-skills/skills.json)**：通过多轮追问检验想法与方案，澄清关键决策，形成共同理解。
- **[to-spec](third-skills/skills.json)**：将已有讨论整理为包含需求、实现决策和测试方案的 spec。
- **[to-tickets](third-skills/skills.json)**：将计划或 spec 拆分为可独立验证、具有明确依赖关系的 tickets。
- **[tdd](third-skills/skills.json)**：通过先写失败测试、再完成最小实现的循环，以测试驱动功能开发与缺陷修复。
- **[handoff](third-skills/skills.json)**：将当前会话整理为交接文档，供新会话或其他 agent 继续工作。
- **[using-git-worktrees](third-skills/skills.json)**：创建或复用 Git worktree，为开发任务提供隔离工作区。
