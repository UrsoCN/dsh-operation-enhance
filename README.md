# Operation enhance

增强 DSH Web 的提示词编辑、回复辅助和 `/btw` 旁支问答：

- 输入区左侧的 **编辑提示词** 打开 Composer 浮层中的选择面板，列出当前 Session 活动 surface 上的人类用户提示词。
- 输入区左侧的 **回复助手** 打开一个面板：可以基于紧凑会话视图生成下一条用户消息草稿，或把当前 Composer 草稿改写成更清晰的提示词。结果只进入面板内的可编辑文本框，不会自动发送，也不会静默替换 Composer 草稿；只有用户点击 **应用到输入框** 才会调用 `inputActions.setDraft` 并关闭面板。
- 选择提示词后可修改文本并点击 **重新发送**。只有包含图片或文件附件时才允许清空文本；提交仍通过 `/rewind` 的 JSON 编辑协议完成。
- 编辑会在同一个 Session 的追加式日志中写入一条 replacement `user/message`，替换目标提示词到当前 surface 末尾。旧事件仍保留，旧分支消息不会在界面中被隐藏。
- 编辑后的提示词以插件自有的 edited prompt 行呈现，显示修订徽标和 **编辑提示词** 操作；不覆盖原生 user/steering 行，也没有版本箭头或行内编辑切换。
- `/btw [--effort <id>] <question>` 发起一次直连模型请求，不向请求传递 tools 或 toolHistory，因此从请求结构上不具备工具调用能力。它不会写入主任务模型上下文，也不会唤醒主 Agent。

## 使用

1. 在输入区左侧点击 **编辑提示词**，或点击 edited prompt 行上的编辑操作打开选择面板。面板只列出当前活动 surface 中的人类用户提示词；选择一项即可编辑并重新发送。
2. 在输入区左侧点击 **回复助手**。**生成回复** 会在不读取完整 Session 的前提下生成一条可编辑的下一条用户消息草稿；**润色提示词** 会读取当前 Composer 草稿并在空草稿时本地报错，不会调用 Host。生成或润色完成后可继续编辑文本框，只有点击 **应用到输入框** 才会替换 Composer 草稿；关闭、重新打开或切换会话后，过期的异步结果不会覆盖当前面板。
3. 在输入区发送 `/btw 这里为什么这样设计？`。需要覆盖默认思考强度时使用 `/btw --effort high 解释这个方案的风险`。
4. BTW 问题、回答、截断状态和模型路由保留为 log-only 的 command 记录，并显示在右侧栏的 **BTW 侧问** 页面；右侧栏也可以直接发送新问题。

## 配置

```yaml
- id: operation-enhance
  name: '@local/dsh-operation-enhance'
  config:
    btwReasoningEffort: low
    btwMaxOutputTokens: 4096
    btwMaxContinuations: 2
    btwHistoryMaxTurns: 8
    btwHistoryMaxChars: 12000
    replyGenerationProvider: provider-id
    replyGenerationModel: model-id
    replyEnhancementProvider: provider-id
    replyEnhancementModel: model-id
    replyReasoningEffort: low
    replyMaxOutputTokens: 2048
    replyContextMaxChars: 8000
    replyContextMaxItems: 12
    replyContextMaxItemChars: 1200
    replyContextMaxAssistantChars: 800
    replyEnhancementRules:
      - Preserve the user intent, facts, constraints, and requested output format.
      - Make the request direct, specific, and actionable.
      - Remove filler and ambiguity; do not invent missing facts or requirements.
```

- `btwReasoningEffort`：非空字符串或 `null`，默认 `low`。设为 `null` 时完全沿用模型默认思考设置。
- `btwMaxOutputTokens`：可选的单个 BTW 请求输出上限，必须是正安全整数。
- `btwMaxContinuations`：`max-tokens` 截断后的续写次数，范围 `0..8`，默认 `2`。
- `btwHistoryMaxTurns`：最多重放的 BTW 问答轮数，范围 `0..64`，默认 `8`。设为 `0` 可关闭历史。
- `btwHistoryMaxChars`：BTW 历史最多保留的问题与回答字符数，范围 `0..200000`，默认 `12000`。超出预算时从最新完整问答向前裁剪。
- `replyGenerationProvider` / `replyGenerationModel`：回复生成的独立 provider/model pair，必须同时设置或同时省略；省略时继承当前 Agent 的模型选择。
- `replyEnhancementProvider` / `replyEnhancementModel`：回复增强的独立 provider/model pair，同样必须成对设置或省略；省略时继承当前 Agent 的模型选择。
- `replyReasoningEffort`：非空字符串或 `null`，默认 `low`。设为 `null` 时沿用模型默认思考设置；模型不支持可调思考强度时会自动省略该请求字段。
- `replyMaxOutputTokens`：两个回复命令共享的可选输出上限，必须是正安全整数。
- `replyContextMaxChars`：紧凑上下文总字符预算，范围 `0..200000`，默认 `8000`。
- `replyContextMaxItems`：紧凑上下文最多保留的条目数，范围 `0..100`，默认 `12`。
- `replyContextMaxItemChars`：单条用户提示词或 compaction 摘要的字符上限，范围 `1..20000`，默认 `1200`。
- `replyContextMaxAssistantChars`：单条助手可见文本摘要的字符上限，范围 `0..20000`，默认 `800`。
- `replyEnhancementRules`：1 到 20 条非空规则，每条最多 500 字符。默认规则要求保留意图、事实、约束和输出格式，并让请求更直接、具体、可执行。
- 未知配置键会被 Loader schema 和运行时配置校验拒绝。

## 编辑语义

- 选择面板的数据来自 Host Session projection `operationEnhance`。projection 按顺序折叠 `surfaceOp: 'append'` 和 `surfaceOp: 'replace'`，只暴露当前活动 surface 中带 `source.kind === 'user'` 的提示词。
- 提示词列表包含完整文本、附件标记、时间，以及已有的修订版本和根消息 ID。Session replay/inherited log 会按完整日志重新折叠。
- 编辑仍使用同一个 Session，不创建 fork。replacement 的 `source.operationEnhance` 记录修订元数据和 `schemaVersion`；`surfaceOp: { op: 'replace' }` 只改变模型可见 surface，不删除旧日志。
- 旧分支消息仍显示在追加式对话历史中，但不在活动 surface 上，不能作为编辑目标。编辑不会回滚已经发生的文件修改或命令副作用。
- 编辑先在 Agent 的 maintenance 阶段完成 cancellation/idle 收敛，再清空待处理 inbox、追加唯一一条 replacement、flush，并在 maintenance 返回前把插件唤醒消息放入 inbox。该唤醒消息只用于唤醒 Agent，由 `agent/pre-step` 在提交前移除，永不写入 Session，也不会产生空的用户消息或空模型上下文消息。
- 正在运行的 Agent 被取消时使用 DSH 默认 inbox 清理行为；连接、工具副作用和队列竞争仍受 Agent 生命周期约束。

## 回复生成与增强

- **回复助手** 面板通过受支持的 Composer overlay 呈现。**生成回复** 调用无输入的 `/reply-generate`；**润色提示词** 使用当前 Composer 草稿作为 `/reply-enhance` 的原始输入。两个操作都不会发送消息，也不会自动修改 Composer；只有用户点击 **应用到输入框** 才会替换草稿。
- 两个 Host 命令均使用 `recordInput: false`，并在 Chat 中以隐藏 command view 呈现。结果作为 log-only 的 `command/run` / `command/done` 记录保存在 Session 日志中，但不进入主 Agent 的模型可见 surface 或后续模型上下文；它们不是“不落 Session 日志”的临时数据。
- 两个命令都从活动 surface 构造紧凑文本上下文，且仅包含以下三类内容：
  - 活动 surface 上的人类用户提示词；
  - 活动 surface 上的助手可见文本，经裁剪后明确标记为摘要；
  - 活动 surface 上的 compaction checkpoint 摘要。
- 紧凑上下文不注入完整 Session、system prompt、reasoning block、工具定义、toolHistory、工具调用或工具结果；只读取 text block，其他 block 被排除。助手摘要和 compaction 摘要也遵循各自的字符预算。
- 每次请求只向 `ctx.llm.stream()` 发送一条 user 文本消息，不传 `tools` 或 `toolHistory`，返回的最终可见文本才进入面板的可编辑文本框。两条回复路由分别解析 provider/model；省略 pair 时继承当前 Agent 模型。
- 请求使用 `replyReasoningEffort`（默认 `low`）和可选的 `replyMaxOutputTokens`。模型没有可调 reasoning efforts 时，请求省略 `reasoningEffort`，由模型默认值处理。
- 面板会显示加载、命令错误和网络错误状态。关闭、重新打开面板或切换 Session 后，旧的异步完成结果会被丢弃，不会回写或应用；应用动作只通过 `inputActions.setDraft` 显式执行。

## BTW 语义

- 每次 `/btw` 都使用当前 Session 的派生历史和当前分支上的 BTW command 记录构造一次独立请求，不调用 subagent、fork 或任何工具。
- 请求不包含 `tools` 或 `toolHistory`；模型只能返回文本。问题上下文、主任务历史和 BTW 历史仍可能受 provider 的上下文窗口和费用约束。
- 连续 BTW 的问答来自 log-only 的 `command/run` / `command/done` 记录，不进入主 Agent 的 Session surface。历史会跳过旧版 `[btw-session:...]` 子会话占位符。
- 发生过 replacement 的区间内、已被当前 surface 分支淘汰的 BTW 记录不会重放。历史同时受轮次和字符预算限制，并保留按时间顺序的最新完整问答。
- 回答因 `max-tokens` 截断时，默认自动续写最多 `btwMaxContinuations` 次；续写保留各段原始空白。续写返回空文本时立即停止，不追加空的 assistant 消息，也不继续循环。最终仍有截断时会在 sidebar 中显示截断提示。
- BTW 不创建主 Agent step，也不会出现在主任务的 assistant/token usage 统计中；它是额外模型请求，供应商账单可能高于主任务统计。

## 与原生 DSH 的关系

- 原生 user/steering 消息继续使用 DSH 自带渲染器，插件只注册自己的 edited prompt Chat 节点、输入区操作和 Composer overlay。
- 编辑后的模型上下文来自 Session surface 的派生结果；旧事件仍计入 Session 的累计 token/usage 统计，因为旧请求确实发生过。
- replacement 可能使主任务的 provider cache 前缀失效；插件不承诺 provider 会命中或复用特定缓存。
- `/btw` 的命令记录保留在 Session 日志中，但不会追加到主任务后续请求的模型历史。
