# Operation enhance

- [x] Add in-place user-message editing and resend through a surface replacement.
- [x] Add `/btw` queries with independent reasoning effort and current-session context.
- [x] Add Web edit controls, localized copy, tests, metadata, and icon.
- [x] Revise the edit flow to inline bubble editing with native icon and clock treatment.
- [x] Render replacement prompts as visible versioned bubbles and collapse superseded replies.
- [x] Verify multi-edit model context and native Session replay compatibility.
- [x] Audit native speed, token, cache-hit, and context-usage accounting under editing and `/btw`.
- [x] Add persistent consecutive-BTW history, max-token continuation, and right-sidebar presentation.
- [x] Verify the refreshed Web Client revision switching, inline rendering, and `/btw` sidebar in a browser.
- [x] Install in the running DSH Web profile and exercise real Session surface replacement.
- [x] Run required post-implementation code review.

> 以上早期条目中涉及行内编辑、版本切换、隐藏旧回复和 Subagent 侧栏的描述已被 2026-12-30 重构取代；当前行为以本文件和 README 为准。

## 2026-12-30 严格审查结论

结论：请求变更。功能已经完整，但编辑重发、`/btw` 无工具保证和 Chat 界面实现违反了 DSH 的运行时与扩展契约。本阶段按以下顺序重构，完成前不继续增加新功能。

### P0：上下文与权限正确性
- [x] **禁止编辑重发写入空用户回合**：`rewindPrompt()` 当前在 replacement 后调用 `agent.followup({ content: [] })`。DSH 会把空 `user/message` 纳入 Session 和 `deriveMessages()`。改为宿主级维护事务加不会落盘的专用唤醒路径，并用真实 Session 断言派生上下文只包含编辑后的消息。
- [x] **从结构上保证 `/btw` 零工具**：取消以 fork 子 Agent 作为默认路径；直连 `llm.stream()` 明确不传 `tools` 与 `toolHistory`。若继续支持子会话，必须在首个输入进入前通过工具策略硬限制为空，不能只依赖提示词，并给 UI 明确显示失败原因。
- [x] **把 Rewind 纳入 Agent 生命周期串行化**：通过 `agent.runMaintenance()` 在真实空闲阶段执行变更，增加 AbortSignal 和超时保护，避免与压缩或维护任务并发，也避免卸载后继续修改 Session。
- [x] **清理 `rewind` 的 UI/文档契约**：明确编辑不会回滚已执行工具副作用；仅在确实清空队列和 steering 时显示对应提示，并补充测试。

### P0：单一、分支感知的 BTW 线程
- [x] **只保留一种 BTW 持久化语义**：删除 Subagent 占位符与直连答案的混合历史；不再把 `[btw-session:...]` 当作 assistant 回答。优先用 Session projection 从 log-only 命令记录派生线程，或引入单一插件存储。
- [x] **按主会话 surface 分支过滤历史**：主会话执行 replacement/rewind 后，旧分支上的 BTW 不再进入新线程上下文；记录并校验 surface generation 或等价的分支标识。
- [x] **限制 BTW 历史预算**：增加轮次上限和/或 token 预算裁剪，避免长会话无限把历史 BTW 问答重放进模型请求。
- [x] **修正续写与失败语义**：保留续写之间的原始空白；空续写立即终止；子路径不再静默吞掉启动或执行异常。

### P1：移除不稳定的 Chat UI 侵入
- [x] **停止覆盖内置 `user`/`steering` 渲染器**：移除 `priority: -1` 覆盖，改用受支持的 `conversation.chat.user.before` 操作入口或其他会话操作扩展点；replacement 节点只匹配带命名空间和版本号的插件元数据。
- [x] **停止用全局 CSS 隐藏对话节点**：删除依赖 `data-chat-flow-key`、兄弟选择器和 `:has()` 的版本切换实现。版本可见性改由 Conversation 分组、Session projection 或宿主提供的分支可见性契约表达。
- [x] **使用稳定的资源契约**：避免依赖产品内部 SVG sprite id 和宿主 DOM 属性；沿用主题 token，并保证按钮、tooltip、键盘和嵌套交互的语义正确。
- [x] **保留原功能但调整交互**：原生消息继续由宿主渲染；插件只贡献编辑入口、编辑状态与插件自有的 replacement 呈现，不能覆盖整条宿主消息。

### P1：契约、可观测性与测试
- [x] **导出正式 Config schema**：校验未知字段，声明默认值和范围；不要在 Host 中静默接受拼写错误的配置。
- [x] **统一 Host/Client 解析契约**：为编辑元数据、BTW 参数、命令结果和 schemaVersion 提供单一来源，避免两端漂移。
- [x] **增加真实运行时集成测试**：已用真实 Session 覆盖 replacement、`deriveMessages()`、projection、replay 和 checkpoint；用命令级 Agent fake 覆盖 maintenance、wake 过滤、并发、取消和 BTW 零工具。
- [ ] **增加浏览器验证**：验证原生 user/steering 渲染未被覆盖、picker/侧栏交互、移动端布局、键盘及无障碍交互；当前页面未在当前 profile 安装该插件。
- [x] **记录最终结果**：完成实现后运行检查、更新本 TODO、提交并执行最终 code review；本次最终审查未发现新的阻塞缺陷。

## 2026-12-30 回复生成与回复增强

目标：增加“回复生成”和“回复增强”，只向辅助模型注入紧凑历史摘要，不注入完整 Session、工具调用/结果或工具定义。

- [x] **定义紧凑上下文**：只提取活动 surface 中的人类历史提示词、assistant 可见最终文本（截断为摘要）和 compaction summary；跳过 system/developer/tool/reasoning/tool-call/tool-result，并按总字符、条数、单条长度裁剪。
- [x] **实现回复生成**：新增 `/reply-generate` Host 入口，使用紧凑上下文生成可直接编辑的用户回复草稿；不自动发送、不唤醒主 Agent、不写主模型上下文。
- [x] **实现回复增强**：新增 `/reply-enhance` Host 入口，结合可配置规则、紧凑上下文和当前 Composer 草稿，只返回增强后的提示词文本。
- [x] **独立模型配置**：为两个功能分别增加 provider/model 配置；缺省继承当前会话模型；成对校验；默认 `replyReasoningEffort: low`，允许 `null`，并支持共享输出上限。
- [x] **Composer UI**：增加“生成回复”和“增强提示词”入口及结果预览面板；由用户确认后通过 `inputActions.setDraft()` 应用到 Composer，不静默覆盖现有草稿。
- [x] **命令与日志边界**：两个新入口使用隐藏 command view 和 `recordInput:false`；确认生成结果不进入主 Agent surface 或后续完整上下文。
- [x] **配置与测试**：扩展 Config schema、contract、配置测试、纯逻辑测试、真实 Session 紧凑上下文测试和 Client slot 注册测试。
- [x] **文档与默认规则**：补充默认增强规则、配置示例、provider/model 路由、上下文注入边界和隐私/日志语义；更新 README、locale 元数据。
- [x] **最终验收**：运行检查、更新本 TODO、提交并执行最终 code review；最终审查未发现新的阻塞缺陷。

## 2026-12-30 `/btw` 侧栏打开回归

- [x] **补齐快速完成时的侧栏兜底**：pending `command/run` 行出现时立即打开 BTW 侧栏；若命令在行首次渲染前已完成，则通过本浏览器提交的 `command/executed` 事件再打开一次，禁止历史行回放时自动打开。
- [x] **验证安装后的浏览器加载**：用无头 Chromium 打开当前 DSH Web，确认 Composer 的编辑/BTW/回复助手入口和插件 slot 已注册。

## 2026-12-31 用户提示词渲染回归

- [x] **移除重复子 slot 声明**：自定义 `operation-enhance-prompt` Chat 节点不再重复声明宿主已占用的 `conversation.chat.user.before`，避免 Client 激活抛错和宿主 `user` 渲染器缺失。
- [x] **真实浏览器验证**：无头 Chromium 加载页面无 Console 异常；打开 `Hi` 会话后用户消息正常显示为气泡，未出现 `Unknown surface event: user`，Composer 三个入口正常显示。
