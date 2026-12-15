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

## Agent 工程优化项

### 1. 上下文与状态一致性
- [ ] **评估 `/btw` 双路径的工具约束与上下文对齐（兼顾 KV 缓存复用）**：`index.js` 中 `subagents.startActivation` 为复用主会话 KV 缓存前缀而保留了父 Agent 的 tools 定义，仅靠 prompt 软约束 `"Do not call tools"`；若需更强约束，应避免修改请求前缀中的 `tools` 定义（防止 KV 缓存失效），改为在运行时/执行层拦截工具调用，并评估是否需要与直连 LLM 路径的 `btwHistory` 语义对齐。
- [ ] **过滤 `/btw` 历史中的 Subagent 会话占位符**：`host-logic.js` 的 `btwHistoryMessages()` 应跳过包含 `[btw-session:...]` 的记录，避免回退到直连 LLM 时将子会话引用文本误当作助手回答注入上下文。
- [ ] **Rewind 后隔离失效的 BTW 历史**：主会话执行 `/rewind` 后，发生在被替换分支上的旧 `/btw` 问答仍会被 `btwHistoryMessages()` 重放，污染新分支上下文；应按 `seq` 或 rewind 边界过滤过期 BTW 记录。
- [ ] **为 BTW 历史增加上下文预算控制**：`btwHistoryMessages()` 目前无上限重放全部历史 BTW 问答，长会话中易触发上下文窗口溢出；应增加轮次上限或 token 预算裁剪策略。

### 2. 模型调用与生成鲁棒性
- [ ] **修复 `/btw` 续写拼接与空续写循环**：`collectBtwAnswer()` 对每次输出调用 `.trim()`，可能导致续写拼接丢失空格或换行；且当续写返回空文本（如 token 全耗在 reasoning）时仍会继续推进空 assistant 消息并空转，应增加空输出提前终止逻辑。
- [ ] **避免静默吞掉 Subagent 启动异常**：`index.js` 中 `startActivation` 失败后直接静默回退到直连 LLM，缺少错误日志与可观测记录，不利于排查 subagent 故障。
- [ ] **Rewind 取消等待增加超时与中断保护**：`rewindPrompt()` 中 `await agent.whenIdle()` 无超时或取消保护，若 Agent 卡在工具执行或状态转换中可能导致 `activeRewinds` 锁长时间不释放。
- [ ] **Rewind 涉及工具调用时的副作用提示**：`/rewind` 仅回退会话 surface 而不回滚已执行的文件修改/命令副作用，当被替换区间包含工具调用时，应在 UI 中给出明确提示。

### 3. 可观测性与交互体验
- [ ] **支持直连 `/btw` 的流式增量输出**：当前 `collectBtwAnswer()` 等待全部流与续写结束后才一次性返回结果，长回答期间缺少增量反馈；可考虑在侧边栏支持流式展示。
- [ ] **展示 `/btw` 元信息与成本可见性**：在 BTW 侧边栏展示实际使用的模型/reasoning effort、是否触发续写以及 token 消耗（直连 `/btw` 不计入原生 `tokenUsage`），提升 Agent 成本透明度。

### 4. 工程化与测试覆盖
- [ ] **补充 `index.js` 集成测试**：当前仅测试了 `host-logic.js` 纯函数，`rewindPrompt` 并发锁、`askBtw` 的 subagent fork / fallback 切换、max-token 续写循环与 abort 取消均缺少自动化测试覆盖。
- [ ] **消除 `host-logic.js` 与 `client.js` 的解析逻辑重复**：`editMetadataOf`、`parseBtwSubagentChildId`、`parseBtwInput`/`btwQuestion` 等逻辑在两端重复实现且存在细节漂移（如 `schemaVersion` 校验与提示文本剥离不一致），建议抽离共享校验/解析契约或增加一致性测试。
