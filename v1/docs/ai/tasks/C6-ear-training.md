# C6：视唱练耳原生集成（替换 iframe）

> 前置：读 `V1_PLAN.md`、`docs/ai/FEATURE-PARITY.md`（A 组全部 9 行）。
> 分支：`feat/ear-training`
> 依赖：无 task 级依赖（`task_a9dd1471aa1c`）。C1 脚手架早已完成；教师端 C4 已按用户口径冻结，
> 不再作为前置。评分只写 `attempts`，走 C3 的结算，不依赖班级报告。

---

## 背景

v1.0 的 C1–C5 任务书**漏掉了音频迁移**，导致「视唱练耳 AI 陪练」这个名字里的
「视唱练耳」在 v1.0 里一度完全缺失。

当前用 **B 方案**兜住了能力：同源 iframe 嵌入 v0.7（`public/legacy/index.html`），
挂载在 `/ear`（独立入口）与 `/practice`（闯关选关后的练习页）。
麦克风可用，`唱—判—报` 能走通，但**分数不回报给 v1 的结算流程**，视觉与交互也不统一。

本任务把音频核心迁进 `packages/core`，让练习页成为原生页面。

---

## 目标

### 1. 算法迁移（不改行为）

把 v0.7 的四个原生模块迁成 TypeScript，**算法与常量一行不改**：

| 源文件 | 目标 | 行数 | 说明 |
|---|---|---|---|
| `src/pitch.js` | `v1/packages/core/src/pitch.ts` | 4.5K | YIN / CMNDF 音高检测 |
| `src/align.js` | `v1/packages/core/src/align.ts` | 7.6K | 旋律对齐 |
| `src/melody.js` | `v1/packages/core/src/melody.ts` | 6.9K | 旋律判定 |
| `src/rhythm.js` | `v1/packages/core/src/rhythm.ts` | 8.7K | 节奏判定 |

**要求**：
- 保持纯函数、无 DOM 依赖（除了传入的 AudioBuffer/Float32Array）
- 把 v0.7 里对应用例迁移成 `packages/core` 的单测，**必须与旧版结果一致**
- 不引入新依赖；TypeScript 严格模式通过

### 2. 练习页原生化

新增 `v1/apps/web/src/practice/`：

```
practice/
  EarPracticePage.tsx    路由 /practice（替换 LegacyRoutes 里的占位）
  useMic.ts              麦克风采集（getUserMedia + AudioWorklet/ScriptProcessor）
  PitchMeter.tsx         实时音高显示（含偏差条）
  ResultPanel.tsx        唱—判—报结果（音准/完整度/时值/薄弱音）
```

**验收**：
- 通过 `/practice` 进入后可点「开始」，浏览器请求麦克风权限
- 唱歌时实时显示检测到的音名与偏差（±cent）
- 结束后给出三项评分并写入 `attempts`（复用 `selection.attemptId`）
- 结算页能读到这次 attempt（与 C3 的结算流程打通）

### 3. 曲目数据

- v0.7 的 34 首曲目 + 12 张节奏谱，导出为 `v1/packages/core/src/content/`
- 保持 JSON 结构可被现有 `songs` 表 seed 使用
- 不要求接 Supabase，先本地常量

### 4. 保留降级

- iframe 版本保留在 `/legacy/index.html`，作为演示兜底
- 原生页出错时给出「用旧版播放」的链接

---

## 不做

- 不改 v0.7 的 `index.html` 与 `src/*.js`（保持可运行）
- 不做实时音视频陪练（v1.2）
- 不做 AI 生成曲目
- 不动 `theory/` 下任何文件

---

## 交付格式

每个 PR：
- 改了什么（对应本任务哪一节）
- 怎么测（单测 + 手动步骤 + 截图）
- 对 `docs/ai/FEATURE-PARITY.md` A 组的行做了哪些状态变更
- 风险

---

## 验收口径（硬性）

```
□ packages/core 下四个模块的 TS 单测全绿，且与 v0.7 结果一致
□ /practice 原生页可用，麦克风权限正常申请
□ 唱—判—报 三项评分能写进 attempts 并被结算页读到
□ tsc --noEmit 通过，npm test 全绿，npm run build 通过
□ feature-parity 表 A1–A5 从 🟡 改为 ✅
```

**注意**：如果只能完成一部分，优先做 `pitch.ts` + 麦克风采集 + 实时音高显示，
这是「唱—判—报」的最小闭环；对齐与节奏可以放第二个 PR。
