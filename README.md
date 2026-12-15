# Operation enhance

增强 DSH Web 的会话操作：

- 每条历史用户消息下方显示 **编辑并重发**。保存后，当前会话会从该消息开始替换模型可见上下文，并立即重新生成；原始事件仍保留在追加式日志中。
- 同一提示词的多次编辑会形成可切换的版本，行内左右按钮可对比各版本提示词及其对应回复。
- `/btw [--effort <id>] <question>` 使用当前会话历史提出旁支问题。它直接发起一次独立模型请求，不打断、不唤醒也不写入主任务的模型上下文。默认使用 `low` 思考强度；模型不支持可调思考强度时会自动使用默认值并在回答前注明。
- 连续 `/btw` 共用独立的 BTW 线程，后续问题可以引用前一个 BTW 的问答；BTW 问答仍不会进入主 Agent 上下文。
- BTW 问题和答案展示在右侧栏的 **BTW 侧问** 页面，并可从输入框左侧的问答按钮随时打开。
- 右侧栏 BTW 页面拥有独立可滚动线程和固定输入框，可直接发送新问题；历史问题可回填到输入框继续修改后再发送。

## 使用

1. 悬停任意历史用户消息（包括已进入当前回合的 steering 消息），点击原生样式的编辑图标。提示词气泡会直接在原位切换为编辑框，修改后点击 **重新发送**。重发会停止当前回复、清空待发送和 steering 消息，并从修改点重新开始。
2. 在输入框发送 `/btw 这里为什么这样设计？`。需要覆盖默认思考强度时使用 `/btw --effort high 解释这个方案的风险`。问题和答案会进入右侧栏的 BTW 页面，连续 BTW 构成独立线程。
3. BTW 只读取当前会话已有上下文，不调用工具，不修改主任务；它的问题和回答以 command 记录持久化，但不进入主任务的模型上下文。输出到达 token 上限时默认自动续写最多 2 次。

## 配置

```yaml
- id: operation-enhance
  name: '@local/dsh-operation-enhance'
  config:
    btwReasoningEffort: low
    btwMaxOutputTokens: 4096
    btwMaxContinuations: 2
```

`btwReasoningEffort` 默认为 `low`，设为 `null` 可完全沿用模型的默认思考设置。`btwMaxOutputTokens` 可选，仅限制 BTW 回答长度。`btwMaxContinuations` 默认为 `2`；回答因 `max-tokens` 截断时会自动请求续写，最多续写该次数。

## 存储与会话语义

- 编辑仍在同一个 Session 的追加式 Session log 中完成，不创建新 Session。插件追加一条标准 `user/message`，并通过标准 `surfaceOp: { op: 'replace' }` 指向目标消息到当前 surface 末尾。
- 旧消息和旧回复没有删除，只是不再进入 `Session.deriveMessages()`；模型上下文因此与界面选中的最新编辑版本一致。
- 版本关系保存在用户消息标准 `source` JSON 的 `operationEnhance` 字段中。DSH 的消息来源允许附加元数据；禁用插件后，原生 DSH 仍可解析、恢复并继续使用最新 surface 作为上下文。
- 禁用插件后，原生 Chat 不会显示 replacement 用户气泡和版本切换控件，因为原生 Chat 只把 append 的 `user/message` 建成用户行；模型上下文本身不会回退。
- 多次编辑始终替换当前活动版本，并递增 `version`。旧版本仅用于界面比较；从旧版本再次点击编辑时，会以该旧文本创建新的最新版本。普通新消息始终基于当前最新版本继续。
- BTW 线程由 Session log 中 log-only 的 `command/run` / `command/done` 记录重建，不引入主模型可见消息。后续 BTW 请求复用“主会话前缀 + 之前 BTW 问答”的精确消息顺序，因此可以命中 provider 的前缀缓存；是否真正命中仍由 provider 的缓存策略决定。

## 与 DSH 原生统计的关系

- **输出速度**：来自 `sessionStats`，只统计 Session log 中带 `step/start` 和 `assistant/message` 的主 Agent 步骤。编辑重发产生的新步骤会照常计入；`/btw` 不创建 step，因此不会改变速度。
- **总 token 与缓存命中率**：来自 `tokenUsage`，按整份 Session log 累计所有主 Agent 的 `assistant/message` / `assistant/attempt` usage。被 surface replacement 隐藏的旧回复仍然计入，因为它确实产生过费用；这不是“当前分支 token 数”。`/btw` 是未写入 Session 的额外模型请求，因此不会出现在这两个数字中，实际供应商账单可能高于原生总额。
- **Context usage**：来自最近一次主 Agent 请求的 provider usage 和 surface 变化。编辑 replacement 没有 DSH compaction 使用的 shadow-price claim，所以刚重发时可能短暂保留编辑前的占用值；新回复完成并报告 usage 后会重新校准。`/btw` 不写 Session，也不会改变 Context usage。
- **缓存命中变化**：编辑会改变请求前缀并使后续 provider KV cache 失效，因此重发后的缓存命中率可能下降；这是真实缓存行为，不是统计错误。

## 边界

- 只能编辑本会话中仍处于活动 surface 的人类用户消息；编辑目标会被重新写入为一条新消息，文本块会被替换，图片和文件附件会保留。
- 编辑较旧消息会隐藏其后的全部对话，使其不再进入模型上下文；这不是 fork，也不会创建新会话。
- `/btw` 会产生一次额外模型请求，并会出现在命令记录中，但不会追加到主任务后续请求的会话历史。
