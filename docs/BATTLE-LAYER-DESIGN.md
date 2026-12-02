# 同层战场与 HUD 对接说明

> 本文只描述当前仓库能从代码确认的接口和边界。统一功能需求见 [`BATTLE-REQUIREMENTS.md`](BATTLE-REQUIREMENTS.md)。

## 1. 当前状态

战场原型位于 `battle-prototype/`，战斗引擎位于 `battle-engine/`。它当前是独立的离线 HTML 页面：

- `npm run battle:dev` 启动本地页面；
- 页面使用内置 `@pkmn/sim` fork 结算；
- `battle-prototype/host-adapter.js` 只负责把战斗状态转换成 HUD 可读的 `stat_data.战场` 数据；
- 原型当前**不读取真实 MVU、不写回 MVU、不监听酒馆事件、不自动发送聊天消息**。

因此，下面的“HUD 对接接口”分为两类：

1. **当前弦九 HUD 已有、可被独立战场适配器调用的宿主能力**；
2. **战场尚未实现的适配器职责**。

不能把第二类描述成已经存在的接口。

## 2. HUD 对战场的真实数据接口

剑盾 HUD 读取的稳定数据根是：

```js
stat_data
```

HUD 战场展示读取：

```js
stat_data.战场
```

当前 HUD 对这些字段的使用逻辑在：

```text
src/swsh/upstream/pkm-hud.js
src/swsh/宝可梦HUD-美化版.js
```

### 2.1 兼容字段

```js
stat_data.战场 = {
  规则: string,
  场景: string,
  场上: Record<string, string>,
  各方: Record<string, string>,
  同层战场?: BattleSummary
}
```

`规则`、`场景`、`场上`、`各方` 是现有 HUD 已经认识的字段。它们必须保持可读字符串格式，不能改成引擎对象。

示例：

```js
stat_data.战场 = {
  规则: 'Gen 9 Custom Game',
  场景: '同层战场',
  场上: {
    '玩家·喷火龙（我方）':
      'Lv.50｜153/306｜特性：猛火｜携带物：喷火龙进化石Ｘ｜招式：喷射火焰、空气斩'
  },
  各方: {
    玩家: '队列 1. 喷火龙（Fire/Flying） Lv.50｜特性：猛火｜携带物：喷火龙进化石Ｘ｜招式：喷射火焰、空气斩',
    对手: '队列 1. 水箭龟（Water） Lv.50｜特性：激流｜招式：冲浪、冰冻光束'
  }
};
```

键名中的“我方/敌方”是展示标记，不是引擎 side ID。引擎内部仍使用 `p1`、`p2`。

### 2.2 同层战场摘要

`同层战场` 是本仓库增加的可选扩展字段，只保存摘要，不保存完整模拟器对象：

```js
stat_data.战场.同层战场 = {
  schemaVersion: 1,
  sessionId: string,
  recordId: string,
  turn: number,
  status: 'running' | 'awaiting-player' | 'finished' | 'error',
  summary: string,
  lastTruth: string,
  engine: '@pkmn/sim',
  engineVersion: string,
  policyVersion: string
}
```

完整协议、初始队伍、固定 seed、命令历史、逐事件 HP 和完整战斗记录必须留在战场会话存储中，不写入 `stat_data.战场`。

当前转换实现：

```text
battle-prototype/host-adapter.js
```

## 3. 读取 MVU：当前 HUD 的真实行为

当前 HUD 使用全局对象：

```js
const mv = window.Mvu || window.parent?.Mvu;
```

读取接口：

```js
mv.getMvuData({
  type: 'message',
  message_id: number | 'latest'
})
```

返回对象的有效数据位于：

```js
result.stat_data
```

### 3.1 当前 HUD 的定位顺序

`loadFromMvu()` 的实际行为：

1. 读取当前 iframe 所在 `.mes` 元素的 `mesid`；
2. 用该 `mesid` 调用 `getMvuData({type:'message', message_id:id})`；
3. 如果读不到带 `stat_data.训练家` 的数据，则从文档中的 `.mes` 由后向前扫描；
4. 返回最近一个有效 `stat_data`。

这套逻辑是 HUD 的显示回退逻辑，**不能直接作为战场会话身份策略**。战场会话必须保存自己创建时的 `originMessageId`，不能用角色名、HUD 名称或“最后一条消息”作为唯一键。

### 3.2 战场适配器的读取接口

正式接入时只能通过适配器封装 MVU：

```ts
readMvuSnapshot(input?: {
  messageId?: number | 'latest'
}): Promise<{
  statData: Record<string, unknown>,
  messageId: number | 'latest'
}>
```

适配器读取后再解析：

```js
statData.队伍
statData.训练家
statData.战场
```

解析队伍时，展示字段与引擎字段必须分开：

- `名字`、`中文名`、`图标`：展示信息；
- 物种、招式、道具、特性：转换为引擎英文 ID；
- 当前 HP、等级、形态、性别、闪光和机制标记：转换为引擎 Set；
- 解析失败必须阻止开战，不能静默替换招式或道具。

## 4. 写回 MVU：当前 HUD 的真实行为

当前 HUD 的目标定位函数是：

```js
pkmHudMvuTarget()
```

实际选择顺序：

1. 先尝试 `getMvuData({type:'message', message_id:'latest'})`；
2. 如果该数据有 `stat_data.队伍`，以 `latest` 为目标；
3. 否则从 `.mes` 末尾向前扫描有效 `mesid`；
4. 返回：

```js
{
  mv,
  data,
  opt: {type:'message', message_id: number | 'latest'}
}
```

写回使用：

```js
mv.replaceMvuData(nextData, opt)
```

当前 HUD 会复制原数据，只替换：

```js
nextData.stat_data = nextStatData
```

战场正式写回接口必须只允许写入摘要：

```ts
writeBattleSummary(input: {
  messageId: number | 'latest',
  expectedFingerprint: string,
  summary: BattleSummary
}): Promise<{
  ok: boolean,
  conflict?: boolean,
  error?: string
}>
```

写回流程必须是：

1. 重新读取目标消息；
2. 验证消息身份和 `expectedFingerprint`；
3. 复制完整 MVU 数据；
4. 只替换 `stat_data.战场`；
5. 调用 `replaceMvuData(nextData, sameOpt)`；
6. 再读一次确认摘要已落盘。

战场适配器不得调用 HUD 内部的 `pkmHudPersistStatData()`，也不得直接改全局 `stat_data`。HUD 自己的写回队列只属于 HUD。

## 5. 酒馆事件接口

当前 HUD 通过：

```js
const context = SillyTavern.getContext();
context.eventSource.on(eventName, handler);
```

监听的事件来自：

```js
context.eventTypes.MESSAGE_RECEIVED
context.eventTypes.MESSAGE_SENT
context.eventTypes.CHAT_CHANGED
context.eventTypes.MESSAGE_SWIPED
```

HUD 会在事件触发后延迟刷新并重新读取 MVU。它的事件刷新机制不等于战斗会话同步机制。

战场扩展正式接入时可以监听同一 `eventSource`，但必须：

- 为每个监听器保存取消函数；
- 只注册一次，防止重复刷新；
- `CHAT_CHANGED` 或 `MESSAGE_SWIPED` 后销毁旧引擎实例；
- 重新读取当前消息身份后再恢复或放弃会话；
- 不因 HUD 的普通刷新事件重置战斗。

建议适配器接口：

```ts
onHostEvent(
  event: 'message-received' | 'message-sent' | 'chat-changed' | 'message-swiped',
  listener: () => void
): () => void
```

## 6. 发送消息接口

当前 HUD 的发送函数是 `sendMessage(text)`，行为为：

1. 查找 `#send_textarea`；
2. 写入文本；
3. 派发 `input` 和 `change`；
4. 点击发送按钮；
5. 失败时向父窗口发送：

```js
window.parent.postMessage({
  type: 'send_message',
  message: text
}, '*')
```

战场正式接入必须封装成用户主动调用的适配器函数：

```ts
sendMessage(text: string): Promise<{
  ok: boolean,
  messageId?: number,
  error?: string
}>
```

只允许以下两个用户主动动作调用它：

- “发送战斗记录给 AI”；
- “发送 AI 润色请求”。

点击招式、换人、机制按钮都不得自动发送聊天消息。

## 7. HUD 入口接口：当前没有现成 Bridge

当前仓库中没有已实现的：

```js
window.KojiHudBattleBridge
window.PokemonHudBattleBridge
```

也没有 HUD 已登记的“打开战场”回调。因此正式接入前必须新增一个小型、可选的入口协议，而不是假设它已经存在：

```js
window.KojiHudBattleBridge = {
  version: 1,
  openBattle(input) {},
  getSummary() {}
}
```

入口的最小输入只能是：

```ts
{
  source: 'swsh-hud',
  messageId: number | 'latest',
  theme: 'day' | 'night',
  teamSnapshot?: unknown,
  battleSummary?: BattleSummary
}
```

HUD 入口只负责打开战场和传递摘要，不能把战斗引擎对象、UI DOM 或内部状态暴露给 HUD。

在这个 Bridge 真正实现前，战场必须保持独立打开，不得在文档或代码中声称已经完成 HUD 入口接入。

## 8. HUD 已暴露的 `__pkmHudApi`

当前 HUD 在宿主窗口暴露：

```js
window.__pkmHudApi
```

已核对的只读能力包括：

```js
__pkmHudApi.version
__pkmHudApi.capabilities
__pkmHudApi.getStatData()
__pkmHudApi.getTeam()
__pkmHudApi.getBoxes()
__pkmHudApi.getPokemon(id)
__pkmHudApi.findPokemonLocations(id)
__pkmHudApi.getPokemonIdentity(pokemon)
__pkmHudApi.getStateRevision()
__pkmHudApi.refreshFromMvuSilent()
__pkmHudApi.refreshFromMvu()
__pkmHudApi.refreshView()
```

这些函数来自 `src/swsh/upstream/pkm-hud.js` 的 `api` 对象，并在 `WIN.__pkmHudApi` 和 iframe 的 `window.__pkmHudApi` 上暴露。

战场适配器的读取优先级：

1. `__pkmHudApi.getStatData()`；
2. 没有 API 时再调用 `Mvu.getMvuData({type:'message', message_id})`；
3. 两者都不可用时拒绝“从 HUD 读取队伍”，只允许手动 JSON 队伍输入。

以下 API 不属于战场读取接口：

```js
__pkmHudApi.setTeamSlot(slot, pokemon)
__pkmHudApi.persist()
__pkmHudApi.flushPendingWrites()
```

它们会修改 HUD 当前队伍或触发 HUD 自己的 MVU 写回。战场不得用它们保存战斗 HP、机制次数、胜负或完整战斗记录。战场结果只能通过第 2 节定义的 `stat_data.战场` 摘要写回器处理。

## 9. 会话身份与冲突保护

会话身份至少由以下字段组成：

```ts
{
  chatId: string,
  originMessageId: number | null,
  messageFingerprint: string,
  sessionId: string
}
```

当前宿主没有本仓库可直接读取的独立 `branchId` 接口，因此不能声称有官方 branch token。第一阶段只能把当前消息身份和内容指纹作为冲突检测依据。

写回前重新读取并验证：

- chat 未切换；
- origin message 未切换；
- message fingerprint 未改变。

不一致时返回冲突，停止写回，不覆盖新的 MVU 数据。

## 10. 当前实现与未实现清单

### 已实现

- `@pkmn/sim` fork 结算；
- 固定 seed 和命令记录；
- 中文物种、招式、道具显示；
- Mega、Z、极巨化、超极巨化、太晶化规则；
- `stat_data.战场` 兼容数据转换；
- 离线浏览器演示和重置；
- 招式映射表和机制回归测试。

### 未实现

- 真实 MVU 读取适配器；
- 真实 MVU 摘要写回适配器；
- 酒馆事件监听；
- HUD 打开战场 Bridge；
- 真实聊天发送；
- IndexedDB 会话恢复。

这些功能完成前，不能把离线演示描述成已经接入剑盾 HUD。

## 11. 验证范围

本分支战场只运行：

```bash
npm run battle:build
npm run battle:test
```

黑白2和剑盾 HUD 的构建、发布、样式、角色卡写回测试属于其他工作流，不是本分支战场的验收项。
