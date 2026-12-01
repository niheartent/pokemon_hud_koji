# 同层战场系统设计

## 1. 文档目标

本文定义一个运行在酒馆当前对话层中的 HTML 同层战场系统。用户在当前楼层打开战场，输入玩家行动，系统根据固定规则完成回合结算，输出结构化战斗记录，再由用户选择把记录发送给 AI 生成正文。

本文只做架构、接口和版本边界设计，不实现战斗引擎，不修改剑盾 HUD，不修改黑白2 HUD，不写入真实角色卡。

设计依据有三部分。

- 调研文档 `D:/workspace/ps/ps.md`
- 当前生产主线 `main` 的剑盾 v1.7.6 源码与测试
- 已发布的剑盾 v1.7.7 适配分支，其中包含弦九核心 v6.0.30 的接入结果

当前设计工作在独立分支 `work/battle-layer-design`。后续实现应从该分支继续，或从合并后的 `main` 新建 `work/battle-layer-*` 分支。

## 2. 结论先行

### 2.1 模块形态

推荐做成**独立导入和更新的酒馆助手脚本，在当前页面挂载自己的 HTML 战场层；剑盾 HUD 只提供入口和摘要桥接**。这里的“独立脚本”指从酒馆助手脚本管理中单独导入的模块，不把战斗引擎塞入剑盾角色卡 HUD，也不要求首期建立 SillyTavern 官方扩展包。

表现上可以像 HUD 的一个页面，代码上和版本上都独立。

剑盾 HUD 只负责以下工作。

- 显示“打开同层战场”入口
- 提供当前队伍、训练家和战场摘要
- 把剑盾主题信息传给战场层
- 接收战斗结束后的摘要
- 在已有 `stat_data.战场` 中保留兼容旧 HUD 的可读摘要

独立战场扩展负责以下工作。

- 读取酒馆当前消息和 MVU 状态
- 管理战斗会话和楼层分支
- 调用战斗引擎
- 解析引擎协议
- 生成战斗记录和 AI 事实块
- 保存、重放、回滚和恢复会话
- 根据用户操作发送一条新的酒馆消息

### 2.2 不把战斗引擎内嵌进 HUD 的原因

剑盾 HUD 的正式产物由核心脚本、展示模板、主题 CSS 和更新器合成。把 `@pkmn/sim`、协议解析器、中文资料和战斗状态直接塞进 HUD，会产生四个问题。

1. 战斗引擎升级会强制触发剑盾主题和页面包升级。
2. 战斗状态生命周期会和 HUD 的悬浮窗、内嵌模式、切页刷新绑定，容易出现旧状态残留。
3. 黑白2若以后需要接入，会被迫复制剑盾的引擎包和状态逻辑。
4. HUD 更新器和角色卡写回路径会承担不属于展示层的状态迁移风险。

独立战场脚本可以单独发布 `battle-v0.x`。剑盾 HUD 只通过能力检测提供入口；没有 HUD 入口时，战场脚本仍提供自己的打开按钮。

## 3. 当前实际接口审计

### 3.1 剑盾版本边界

| 项目 | 当前生产主线 | 已发布适配分支 |
| --- | --- | --- |
| 剑盾 UI | v1.7.6 | v1.7.7 |
| 弦九核心 | v5.9.2 | v6.0.30 |
| 设计分支基线 | `main` | `release/swsh-v1.7.7` |
| 战场模块状态 | 未实现 | 未实现 |

战场模块的宿主适配器要以接口行为为准，同时兼容 v1.7.6 和 v1.7.7。v6.0.30 的形态资料和招式表可以作为资料标准化能力使用，但不把它的原版 HTML、CSS 或主题变量带入剑盾战场页面。

### 3.2 MVU 读取

当前弦九核心的 `loadFromMvu()` 读取顺序如下。

1. 找到当前 iframe 所在的 `.mes`，读取其 `mesid`。
2. 调用 `Mvu.getMvuData({type:'message', message_id:id})`。
3. 当前消息没有有效 `stat_data` 时，从聊天中的 `.mes` 从后往前查找最近可用消息。
4. 读取失败后使用本地备份或状态文本回退。

因此战场模块必须把消息定位作为一等信息，不能只用角色名、脚本名称或“最后一条消息”作为状态键。

当前实际可读取的数据入口是：

```js
Mvu.getMvuData({
  type: 'message',
  message_id: messageId
});
```

返回值中使用 `stat_data`。剑盾当前队伍数据的字段来自中文状态结构，常见字段包括：

```js
stat_data.队伍['1'] = {
  名字,
  英文名,
  昵称,
  等级,
  性别,
  是否闪光,
  图标,
  HP,
  经验,
  属性1,
  属性2,
  技能,
  性格,
  特性,
  携带道具,
  携带道具英文,
  亲密度,
  个体值,
  精灵球,
  精灵球英文,
  孵化剩余
};
```

这些字段适合做战斗初始化输入，但 `技能`、`HP`、`个体值` 和 `携带道具` 仍需要桥接层解析，不能把展示字符串直接交给引擎。

### 3.3 MVU 写回

当前核心使用 `pkmHudMvuTarget()` 找到可写目标，并调用：

```js
Mvu.replaceMvuData(nextData, {
  type: 'message',
  message_id: messageId
});
```

写回前会复制当前数据，只替换 `stat_data`，并通过 Promise 串行化写入。

战场模块应复用这一能力，但通过自己的 `BattleHostAdapter` 暴露，禁止在战斗 UI 中直接调用 `Mvu.replaceMvuData`。

战斗状态写回采用命名空间，不覆盖旧字段：

```js
stat_data.战场 = {
  场景: '兼容旧 HUD 的场景文字',
  规则: '兼容旧 HUD 的规则文字',
  场上: {},
  各方: {},
  同层战场: {
    schemaVersion: 1,
    sessionId: 'battle-session-id',
    recordId: 'turn-record-id',
    turn: 3,
    status: 'awaiting-player',
    summary: '可读摘要',
    lastTruth: '最近一回合事实块'
  }
};
```

`同层战场` 只保存摘要和索引，不保存完整引擎对象、随机数状态或全部协议日志。

### 3.4 当前消息事件

剑盾适配层当前从 `SillyTavern.getContext()` 取得 `eventSource` 和 `eventTypes`，监听：

- `MESSAGE_RECEIVED`
- `MESSAGE_SENT`
- `CHAT_CHANGED`
- `MESSAGE_SWIPED`

实际代码会将这些事件合并到一个短刷新窗口，再调用 `pkRefreshData()`。这套刷新机制适合 HUD 视图刷新，不足以直接承担战斗会话提交。

战场扩展应单独监听同一事件源，并为每个会话实现版本检查：

```js
const context = SillyTavern.getContext();
context.eventSource.on(context.eventTypes.MESSAGE_SWIPED, onHostChanged);
```

事件到来时，战场层必须重新读取当前消息身份和会话记录，再决定是否重建页面。不能继续使用旧页面内存中的引擎对象。

### 3.5 发送消息

当前核心的 `sendMessage(text)` 有两级回退：

1. 写入 `#send_textarea`，派发 `input` 和 `change`，点击发送按钮。
2. 发送 `postMessage({type:'send_message', message:text}, '*')`。

战场模块可以复用这项宿主能力，但发送必须是用户主动点击“发送给 AI 润色”后发生。战斗引擎结算不能因为玩家点击招式就自动创建新的聊天楼层。

推荐接口：

```ts
sendMessage(text: string, options?: {
  silent?: boolean;
  reason?: 'battle-record' | 'ai-polish';
}): Promise<{ok: boolean; messageId?: number; error?: string}>;
```

## 4. 宿主适配器设计

战场扩展只通过一个宿主适配器访问酒馆和 HUD。

```ts
type BattleHostAdapter = {
  getHostInfo(): {
    channel: 'swsh';
    hudVersion: string;
    coreVersion: string;
    capabilities: {
      mvuRead: boolean;
      mvuWrite: boolean;
      sendMessage: boolean;
      eventSource: boolean;
      messageScopedMvu: boolean;
    };
  };

  getContext(): Promise<{
    chatId: string;
    messageId: number | null;
    messageIndex: number | null;
    messageFingerprint: string;
    branchToken: string;
  }>;

  readSnapshot(input?: {messageId?: number}): Promise<BattleInputSnapshot>;
  writeBattleSummary(input: {
    expectedBranchToken: string;
    summary: BattleSummary;
  }): Promise<{ok: boolean; conflict?: boolean; error?: string}>;

  sendMessage(text: string, options?: {
    reason: 'battle-record' | 'ai-polish';
  }): Promise<{ok: boolean; messageId?: number; error?: string}>;

  on(event: 'message-received' | 'message-sent' | 'chat-changed' | 'message-swiped',
     listener: () => void): () => void;
};
```

### 4.1 branchToken 的实际方案

当前弦九接口没有提供一个独立、稳定的 `branchId` 字段。设计上不能假设它存在。

第一阶段使用以下字段生成分支令牌：

```text
chatId + currentMessageId + messageIndex + currentMessageFingerprint
```

`currentMessageFingerprint` 由当前消息的角色、发送方向、文本长度和文本内容哈希组成。收到 `MESSAGE_SWIPED`、`CHAT_CHANGED` 或消息索引变化时重新计算。

如果后续酒馆宿主提供官方分支 ID，适配器可以把官方 ID 作为更高优先级字段，但不改变 `BattleSession` 的数据结构。

### 4.2 写回冲突规则

写回战斗摘要前必须重新读取当前上下文。如果 `expectedBranchToken` 与当前令牌不同，返回冲突并停止写入。

这能防止以下情况：

- 用户在战斗面板打开后 Swipe 了上一条回复
- 用户切换了聊天
- AI 在另一个页面生成了新回复
- 两个战场窗口同时操作同一会话

发生冲突时，页面显示“当前楼层已变化，请重新载入战场”，不自动覆盖新分支。

## 5. BattleSession 数据契约

完整会话不放入 `stat_data.战场`，而放入战场扩展自己的存储。存储可以是 IndexedDB，也可以是扩展自己的受控 MVU 隐藏块。第一阶段建议 IndexedDB，理由是不会把长指令历史塞进聊天状态。

```ts
type BattleSession = {
  schemaVersion: 1;
  sessionId: string;
  chatId: string;
  originMessageId: number | null;
  branchToken: string;
  formatId: string;
  rulesetId: string;
  seed: [number, number, number, number];
  initialTeams: {
    p1: EngineTeam;
    p2: EngineTeam;
  };
  commandHistory: BattleCommand[];
  turnRecords: BattleRecord[];
  turn: number;
  status: 'setup' | 'awaiting-player' | 'awaiting-switch' | 'finished' | 'conflict' | 'error';
  createdAt: string;
  updatedAt: string;
  lastRecordId: string | null;
};
```

每一场战斗以 `chatId + originMessageId + branchToken + sessionId` 定位。`sessionId` 不能由角色名或 HUD 脚本名生成。

### 5.1 为什么采用固定种子和指令重放

不保存 `Battle` 对象快照，保存：

- 初始队伍
- 规则集
- 固定随机种子
- 已确认的双方指令序列
- 每回合结构化记录

恢复时重新创建引擎并重放指令。这样可以：

- 刷新页面后恢复
- Swipe 后回到旧指令序列
- 删除楼层后回退
- 避免引擎升级后旧对象快照无法反序列化
- 检测记录与当前引擎结果是否一致

单场战斗较短时，重放成本可接受。若以后出现长战斗，再增加分段检查点，但检查点也必须带引擎版本、规则集和输入哈希。

## 6. 战斗引擎边界

### 6.1 引擎组件

调研文档建议使用 `@pkmn` 模块化生态。接入层按以下职责拆分：

| 组件 | 责任 | 首期是否需要 |
| --- | --- | --- |
| `@pkmn/sim` | 回合规则、伤害、命中、状态和场地结算 | 必须 |
| `@pkmn/protocol` | 解析引擎输出协议 | 必须 |
| `@pkmn/sets` | 队伍 Set 转换和标准化 | 建议 |
| `@pkmn/client` | 可选的状态跟踪 | 首期不依赖 |
| `@pkmn/img` | 精灵图地址辅助 | 不作为战斗核心依赖 |

第一阶段先验证浏览器 bundle 能运行 `BattleStream`，再接宿主。不能先把完整引擎内嵌进 HUD 后再调试。

### 6.2 规则格式

不要把 `gen9customgame` 写死成唯一规则。战场会话必须保存 `formatId` 和 `rulesetId`。

默认值可以是 `gen9customgame`，但必须在开战前显示当前规则：

- 世代
- 等级上限
- 队伍人数
- 招式合法性
- 同种宝可梦限制
- Mega、太晶、极巨化等机制
- 自定义特性、招式、道具和场地

同人规则通过独立 Mod 数据层注入，不修改剑盾 HUD，也不修改弦九核心源码。

### 6.3 指令接口

引擎适配器只接收标准化指令：

```ts
type BattleCommand = {
  side: 'p1' | 'p2';
  kind: 'move' | 'switch' | 'pass';
  slot?: number;
  target?: number;
  mechanic?: 'mega' | 'tera' | 'dynamax' | 'zmove';
  source: 'player' | 'enemy-ai';
};
```

引擎底层的字符串指令在适配器内部生成。UI 和酒馆数据不直接拼接 `>p1 move 1`。

## 7. 酒馆数据到引擎的桥接

### 7.1 队伍字段

桥接层把 `stat_data.队伍` 转换为 `EngineTeam`。转换过程分三步：

1. 中文字段解析
2. 标准 ID 解析
3. 进入引擎前校验

```ts
type EnginePokemon = {
  speciesId: string;
  nickname?: string;
  level: number;
  gender?: 'M' | 'F' | 'N';
  shiny: boolean;
  types: string[];
  moves: string[];
  ability?: string;
  item?: string;
  nature?: string;
  ivs: Record<string, number>;
  evs: Record<string, number>;
  currentHp?: number;
  maxHp?: number;
  ball?: string;
  metadata: {
    sourceSlot: string;
    displayName: string;
    formText?: string;
    partnerTrend?: string;
    mechanicFlags?: string[];
  };
};
```

### 7.2 解析失败处理

以下情况阻止开战并显示可修复字段：

- 宝可梦、招式、特性或道具无法映射
- HP 格式无法解析
- 等级不是有效数字
- 两个属性都无法识别
- 招式数量超过规则允许范围
- 当前形态与招式表不匹配

不要把未识别招式静默替换成“撞击”。这会让战斗记录与角色卡设定不一致。可以提供“回退为无招式并由用户修正”的预览模式，但不能无提示开战。

### 7.3 v6.0.30 形态数据

弦九 v6.0.30 的关键变化集中在资料层：

- 地区形态和特殊形态拥有独立图鉴招式表
- 洛托姆不同形态使用不同专属招式表
- 形态解析和进化链名称支持更完整

战斗桥接必须以**当前形态 ID** 查询资料，不能只用基础种族名。图鉴可学习招式不等于当前战斗可用招式，战斗可用招式仍以 `stat_data.队伍` 的当前招式列表为准。

## 8. 敌方行动策略

敌方行动由本地战斗系统决定，不读 LLM 回复、不接受 LLM 意图。战斗引擎给出当前状态与合法行动请求，敌方控制器只在这些合法选项中选招或换人，再把命令交给引擎结算。

### 8.1 原型阶段的临时随机策略

离线雏形使用 `@pkmn/sim` 导出的 `RandomPlayerAI`。它读取引擎的合法行动请求并随机提交选项；它不是 Pokémon Showdown 的竞技战术 AI，不评估伤害、克制、换人价值或胜率。这只是验证规则结算、事件记录和整场闭环的临时测试策略。它使用固定 seed 以便复现。

不能把这个临时策略描述成有战术能力的对手；正式对战前必须替换并评估敌方策略。原型会把策略版本、seed 和实际命令写入战斗记录。

### 8.2 正式对手策略的要求

正式版本需要一个独立、版本化且经对战测试的本地策略实现。策略只能读取引擎状态和合法 request，输出引擎接受的命令；策略不碰 HP、伤害、命中、PP、状态或胜负字段。

每个策略候选命令和选择原因都写入记录，seed 控制其平手随机数。策略升级时提高 policyVersion，以便复现旧战斗。

### 8.3 LLM 的唯一职责

LLM 只接收已经结束的完整战斗记录和事实块，把事实转换成正文。LLM 不负责：

- 选择己方或敌方招式、换人和目标
- 决定先后手、命中、要害或伤害
- 修改 HP、PP、异常、能力变化、场地或胜负
- 预先提供会被执行的战斗意图

AI 润色结果作为独立聊天正文保存，不写回引擎状态，也不反向改变战斗记录。

## 9. 同层回合流程

玩家可以在同一 HTML 战场中连续完成多个回合，直至引擎判定一方胜负。每次确认行动只提交当前回合到战斗引擎，不立即把中间记录发送给 LLM。

1. 打开战场，读取当前消息对应的 `BattleSession`。
2. 没有会话时，读取双方配置，显示标准化预览，用户确认后以固定 seed 开战。
3. 用初始队伍、固定 seed 和历史命令重放到当前状态。
4. 读取引擎 request，显示玩家当前合法招式、换人和机制。
5. 玩家选择行动。
6. 临时原型由 `RandomPlayerAI` 从敌方合法 request 中随机选择；正式策略尚未确定。
7. 将双方合法命令送入引擎，收集协议日志并构建本回合记录。
8. 如果引擎返回 `forceSwitch`，临时原型由 `RandomPlayerAI` 从 forceSwitch request 中随机选择合法替补并完成换人；正式策略需比较换入收益。
9. 保存本回合 `BattleSession`，更新 UI。战斗未结束时继续下一回合，不发送聊天消息。
10. 引擎判定胜负后，冻结完整记录，生成最终 `battle_engine_truth` 和可读摘要。
11. 用户检查并点击“发送给 AI 润色”后，调用宿主 `sendMessage` 一次性发送完整记录、玩家宣言和正文要求。
12. 收到新消息、Swipe 或聊天切换后，销毁旧实例，按当前消息和分支令牌重新加载会话。

## 10. 输出契约

### 10.1 BattleRecord

```ts
type BattleRecord = {
  recordId: string;
  sessionId: string;
  turn: number;
  seedHash: string;
  commands: BattleCommand[];
  order: string[];
  events: Array<{
    type: string;
    actor?: string;
    target?: string;
    move?: string;
    amount?: number;
    hpBefore?: number;
    hpAfter?: number;
    effectiveness?: 'immune' | 'resisted' | 'neutral' | 'super';
    status?: string;
    ability?: string;
    item?: string;
  }>;
  result: 'continue' | 'win' | 'loss' | 'draw';
  engineVersion: string;
  rulesetId: string;
};
```

### 10.2 AI 事实块

发送给 AI 的内容固定分成三个区块：

```text
<player_battle_action>
玩家本回合的宣言和选择
</player_battle_action>

<battle_engine_truth>
引擎已经确认的行动顺序、命中、伤害、HP、状态、特性、道具、场地和胜负
</battle_engine_truth>

<prose_request>
请在事实块基础上写正文。可以描写动作、神态、对话和环境。不得修改事实块中的数值、命中、状态或胜负。
</prose_request>
```

事实块必须可复制、可审计、可重新生成。文学正文不写回战斗引擎状态。

## 11. HUD 桥接接口

剑盾 HUD 提供可选桥接对象，不暴露内部函数名：

```ts
window.KojiHudBattleBridge = {
  version: 1,
  channel: 'swsh',
  capabilities(): {
    open: boolean;
    summary: boolean;
    theme: boolean;
    snapshot: boolean;
  };
  getSnapshot(): Promise<BattleInputSnapshot>;
  open(options?: {sessionId?: string; mode?: 'summary' | 'full'}): Promise<void>;
  onSummary(listener: (summary: BattleSummary) => void): () => void;
};
```

第一阶段不要求 v1.7.6 或 v1.7.7 立即提供这个对象。扩展可以先用宿主适配器直接读取 MVU，等接口稳定后再由剑盾加入入口。

HUD 的 `battleHTML()` 继续只渲染兼容旧结构的摘要。不要把它改造成引擎控制器。

## 12. 版本和分支策略

战场模块和 HUD 分开编号。

| 组件 | 分支前缀 | 版本示例 | 发布内容 |
| --- | --- | --- | --- |
| 同层战场脚本 | `work/battle-layer-*`、`release/battle-v*` | `battle-v0.1.0` | 酒馆助手可单独导入的脚本、引擎 bundle、协议解析、战场 HTML、宿主适配器 |
| 剑盾 HUD | `work/swsh-*`、`release/swsh-v*` | `swsh-v1.7.8` | 剑盾主题、入口、摘要桥接 |
| 黑白2 HUD | `work/bw2-*`、`release/bw2-v*` | `bw2-v0.4.33` | 黑白2双屏入口和摘要桥接 |
| 讨论 demo | `demo/*` | 无 | 静态预览，不进入更新清单 |

同层战场首期只做独立扩展分支，不同时改剑盾和黑白2。剑盾入口确认后，再开单独的 `work/swsh-battle-entry-*` 分支。

## 13. 第一阶段实现顺序

### Phase 0：规则与接口固定

- 离线原型以 RandomPlayerAI 验证单人对战闭环；正式对战策略需先选定和评估
- 固定 LLM 只在战斗结束后润色，不参与行动选择
- 固定战斗记录写入扩展会话，MVU 只写摘要和索引
- 固定默认规则集、可用机制和不支持机制时的提示

### Phase 1：离线引擎原型

- 在独立分支建立浏览器 bundle
- 用固定 seed 启动一场双方各一只宝可梦的战斗
- 连续完成完整战斗至胜负判定
- 记录玩家行动、临时随机策略行动和引擎结果，再重放同一指令序列
- 验证刷新后 HP、PP、异常、能力变化和场地一致

### Phase 2：Host Adapter 隔离测试

- 模拟 `Mvu.getMvuData`
- 模拟 `Mvu.replaceMvuData`
- 模拟 `SillyTavern.getContext()` 和四类事件
- 模拟 `sendMessage`
- 验证消息切换、Swipe、写回冲突和重复监听

### Phase 3：独立 HTML 战场层

- UI 只消费 `uiState` 和 `BattleRequest`
- 支持招式、换人、机制和强制换人
- 展示结构化战报、事实块和复制按钮
- 不连接真实角色卡

### Phase 4：接入酒馆

- 接入当前消息级 MVU 读取
- 保存 `BattleSession`
- 写入 `stat_data.战场.同层战场` 摘要
- 用户确认后发送 AI 润色请求

### Phase 5：剑盾入口

- 单独在剑盾工作分支加入入口按钮
- `window.KojiHudBattleBridge` 只传递摘要和主题
- 回归白天、暗色、悬浮窗、内嵌、窄屏和刷新

## 14. 第一阶段验收标准

在写正式 UI 之前必须通过以下条件：

- 设计分支基于稳定 `main`，不包含 demo 和黑白2未提交改动。
- 浏览器 bundle 可以启动 `BattleStream`，固定 seed 和指令重放结果一致。
- 未识别队伍字段会阻止开战并显示具体错误。
- `MESSAGE_SWIPED` 和 `CHAT_CHANGED` 会销毁旧会话视图并重读当前分支。
- 写回前检测 branchToken，冲突时不覆盖新的 MVU 数据。
- 战斗记录、事实块和文学正文可以分开复制。
- 点击战斗行动不会自动发送聊天消息。
- 剑盾 HUD 没有加载战斗引擎时仍能正常启动。
- 没有改动黑白2 HUD，也没有复用弦九原版 HTML/CSS/主题。

## 15. 当前明确不做的事

- 不把完整战斗引擎复制进剑盾或黑白2 HUD。
- 不把 LLM 生成的伤害和 HP 当成事实。
- 不用角色卡名称、脚本名称或固定消息位置定位战斗状态。
- 不在未验证数据映射前自动修正未知招式或特性。
- 不在设计阶段创建正式 Release，不写真实角色卡。

## 16. 离线雏形

本分支当前包含 `battle-prototype/` 离线 HTML 雏形。使用 `@pkmn/sim` 0.11.0 的 `RandomPlayerAI` 作为临时随机合法行动器（无战术评估），`@pkmn/protocol` 0.7.4 解析战斗事件。玩家用示例或 JSON 编辑队伍，逐回合选择行动，敌方读取引擎合法请求自动行动。胜负结束后才生成完整 JSON 记录和 `battle_engine_truth`。

运行方法：

```sh
npm run battle:dev
```

打开终端显示的本地地址即可。这个雏形不连接 SillyTavern、不读写 MVU、不自动发送消息。完整比赛测试使用真实浏览器、固定 seed 连打至结束，并检查敌方行动记录和 AI 润色输出契约。


## 17. 弦九战场兼容与对战意图

弦九 HUD 的现有展示接口读取 `stat_data.战场`：

- `规则`：规则文字；
- `场景`：场景文字；
- `场上`：以“角色·宝可梦（我方/敌方）”为键，值使用 `｜` 分隔的可读字段；
- `各方`：以角色或阵营为键，值使用 `｜` 分隔，包含 `战术：...`、`队列 1. ...`、招式、特性和道具。

同层战场输出通过 `stat_data.战场.同层战场` 扩展，不改变上述四个字段。完整协议、命令历史和引擎对象仍由战场会话存储。原型的兼容转换位于 `battle-prototype/host-adapter.js`。

完整配队输入可以包含 `battleIntent`、`intent`、`strategy` 或 `tactic` 字段。战场层会把这些字段标准化成计划标签，例如“天气”“空间”“撒钉”，并把标签写入记录。也会从队伍备注中识别明确的天气、戏法空间和撒钉提示。

`@pkmn/sim` 不会理解自然语言战术意图；它只根据规则状态和合法命令结算。天气队、空间队、受队等体系需要由独立的本地策略层把计划标签映射为可验证的策略目标，例如天气建立优先级、空间剩余回合、速度收益、换人价值和场地维护。策略层仍然只能输出引擎接受的命令，不能直接修改结算状态。当前离线原型只展示和记录计划标签，敌方决策仍是临时 `RandomPlayerAI`，不会声称已经实现体系战术。


## 18. Koji Cross-Gen 机制规则验证

新增 `battle-engine/koji-crossgen-rules.mjs`，规则 ID 为 `koji-crossgen-v1`。它定义并验证：

- 战场可以通过 `enabledMechanics` 开放 Mega、Z 招式、极巨化、太晶化的任意组合；
- 同一方可以在一场战斗中携带多种机制；
- 每只宝可梦独立维护 `mechanicUsed`，使用一种机制后不能再使用第二种；
- 机制可用性必须同时满足战场开放、玩家权限、宝可梦携带条件和自身未使用机制；
- 行动请求可以由 `mechanicRequest()` 统一生成。

当前分支已内置一份 Koji simulator fork，基于 `@pkmn/sim@0.11.0` 的 ESM simulator 文件进行修改：取消 Mega、Z、极巨化、太晶化的世代互斥，把机制使用锁改为宝可梦级，并保留原有协议事件和伤害结算。`BattleStream` 现在可以在同一场战斗中执行四种机制；每只宝可梦使用一种机制后，后续请求会移除其它机制。


## 19. 6v6 全机制演示

`demo/crossgen-6v6` 分支的离线演示双方各 6 只，示例阵容包含 Mega 石、专属 Z 晶体和太晶属性；极巨化对可极巨化的个体开放。战斗中的“重置对战”按钮会结束当前 stream 并回到队伍与战场配置页，保留输入以便直接重开。
