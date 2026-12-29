# 闯关模块（C3）

只消费 `@solfege/core/practice` 的类型、`starsForScore` 和 `challengeProgress`，不复制评分规则；模块内没有任何演示用户、演示成绩或默认 `DataProvider`。

## 入口

- `ChallengePage`：单路由组合。有成绩交接时先显示结算，否则显示地图；结算的保存生命周期由页面持有，因此「保存中返回地图」不会丢掉这次写入。
- `ChallengeMapPage`：地图容器（自读数据），`ChallengeMapView` 接收已读好的 `ChallengeData`。
- `ChallengeSettlementPage`：独立结算路由容器，`ChallengeSettlementView` 为视图。
- `ChallengeMap` / `SettlementPanel`：纯展示组件。

## 会话契约（主控必须接）

每个容器都要求 `session: ChallengeSession`：

```ts
interface ChallengeSession {
  key: string              // 数据源 + 学习者 + 会话代次
  learnerId: string | null // 当前学习者；未登录为 null
}
```

`key` 必须在**数据源（云端/本机）、学习者、登录会话代次**任一变化时改变。模块用它做三件事：

1. `useChallengeData` 按 `key` 归属读取结果：换会话立刻回到 `loading`，上一会话的晚到响应被丢弃；不会残留上一个学习的姓名和关卡。
2. 结算条目按 `key + learnerId` 归属：旧会话的条目不再渲染、不能重试；在途保存完成时若会话已变，只标记作废，不回调 `onAttemptSaved`。
3. 交接的旧成绩按 `sessionKey + learnerId` 校验：不匹配直接作废，不会写进新身份。

宿主还应在身份变化时卸载/重挂页面（或至少更换 `key`），并用 C2 的会话对象生成 key。

## 成绩交接契约

练习结束时由练习模块生成一次性 id，再交给结算：

```ts
const session = createChallengeSession(`${source}:${learnerId}:${generation}`, learnerId)
const handoff = createSettlementHandoff(session, attemptInput, level) // 非法报告立即抛 AttemptInputError
navigate('/challenge', { state: handoff })
```

- `createSettlementHandoff` 运行期校验报告（百分值 0–100、时值/音分可空、`id` 必须是 UUID、曲目与关卡一致）。
- 结算侧用 `readSettlementHandoff(navigationState)` 重新解析同一份数据；缺失字段、错类型、越界、缺关卡都会变成明确错误。
- 结构性非法（无法解析）→ 地图提示 + `onHandoffRejected`，保存调用为零。
- 可解析但与关卡不一致 → 结算显示「成绩数据不合法」，只有「返回关卡地图」，保存调用为零。
- 会话不匹配 → 地图提示「已作废」，绝不重试到新会话。

宿主在 `onHandoffConsumed` 里清空导航交接（保存成功后模块也会回调一次），避免刷新后重复结算。

## 结算生命周期

`useSettlementController({ provider, session })` 拥有保存状态，`ChallengePage` 在页面层持有它：

- 每份成绩一个 token（`sessionKey + attemptId`），保存、失败、刷新、`onAttemptSaved` 都绑定到该 token；被新报告替换的旧报告完成后不会覆盖当前界面。
- 重试使用交接时保存的**完整输入快照**（同一 UUID、同一指标），不是当次 props。
- 星数取自 provider 返回的规范化成绩（本地 provider 会落库两位小数，74.999 → 75），与地图调用同一个 core 规则；历史读取失败时 `previousBest / bestStars` 为 `null`，面板只说「本次」，不再宣称「本关最高」。
- 保存中按「返回关卡地图」：保存继续在页面层运行，地图显示「正在后台保存」，完成后自动刷新进度并解锁下一关；失败则显示可重试/可丢弃的横幅。
- 同一份报告重复 `begin`（effect 重放、同步重挂）只产生一条记录和一次保存。

## 选关与重练守卫

地图点击、深链 `focusLevelId`、结算页「重练本关」都走 `planLevelEntry` / `planLevelStart`：

- 锁定/未知关卡只给提示，绝不调用练习回调；
- 练习模块未注入 → `practice-unavailable`（页面显示「练习模块尚未接入」），不伪造成绩；
- 可进入 → `onStartPractice({ level, songId, mode, attemptId })`，`attemptId` 是本次新建的 UUID，练习模块必须沿用到交回的报告；
- 重练在当前会话下用最新进度重新判断解锁，再加新 UUID；进度未就绪、读失败、登录失效分别给出提示。

## 接入示例

```tsx
<Route
  path="/challenge"
  element={
    <ChallengePage
      provider={provider}                 // C2：同一会话内稳定的 DataProvider
      session={session}                   // 见上方会话契约
      onStartPractice={({ level, songId, mode, attemptId }) =>
        navigate('/practice', { state: { level, songId, mode, attemptId } })
      }
      handoff={location.state}            // 导航恢复的交接数据
      onHandoffConsumed={() => navigate('.', { replace: true, state: null })}
      onHandoffRejected={rejection => report(rejection)}
      onReplay={({ level, songId, mode, attemptId }) =>
        navigate('/practice', { state: { level, songId, mode, attemptId } })
      }
    />
  }
/>
```

## 明确保留的接线缺口（主控负责）

- C1 `packages/core/package.json` 增加 `"./practice": "./src/practice.ts"`；本分支不修改 C1 包。
- 正式 App 路由、首页「闯关」入口和练习模块接线由主控完成；练习尚未接入时页面只显示待接入状态。
- 云端/IndexedDB `DataProvider`、登录与演示身份由 C2 提供，模块只用注入的 provider，并依赖它把读写限定在当前学习者。
- 云端写入、RLS 与真实断网未在本分支验证（测试使用符合 C2 契约的本地替身）。
