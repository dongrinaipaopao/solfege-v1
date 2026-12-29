# 编排任务索引（C / M / T 系列）

> 本文件登记 **run `run_3929f5ec3b4a` 里的编排任务**：任务 id、执行 agent、工作树、是否需要 Codex 额度、
> 前置依赖与验收口径。产品功能任务的规格文档在 `docs/ai/tasks/T*.md`，排期以
> **`v1/docs/ai/SPRINT-19D.md`（19 天冲刺）** 为准，本文件只负责「谁做、依赖谁、怎么算过」。
>
> 依据：**ADR-012**（产品线 = 小三门：乐理 + 视唱 + 练耳；视唱练耳**保留 iframe、不迁移、不新开发**）
> 更新：2026-12-12 · **状态：全部未启动 worker**

---

## 本轮分工（按 SPRINT-19D 顺位）

| # | 任务 id | 工作 | 执行 agent | 工作树 / 分支 | 需要 Codex 额度 | 前置 | 验收口径 |
|---|---|---|---|---|---|---|---|
| M1 ✅ | `task_3db0b09c9503` | 合并 `codex-lead` → `main`（64 提交） | dsh worker | 直接操作 `main` | 否 | 无（**第一顺位**） | 239 单测/集成 + 15 E2E + build + check-offline；**`/ear`、`/practice` 在新构建里可访问且能渲染 iframe**；**`dist/legacy/index.html` 必须存在**（随包发布）；合入后 `main` 与 `codex-lead` 零差异 |
| E1 ✅ | `task_db02d154836d` | 视唱练耳入口验收（不改代码）——已出报告，含 2 条真实缺口 | dsh worker | `main` 后的构建产物 | 否 | M1 | 390×844 下 `/ear`、`/practice` 不白屏不溢出；麦克风权限可申请；能走通一次选曲→录→判定；断网重载仍可开；视觉偏差列清单不自行改 |
| T5 ✅ | `task_8665f7de27ee` | 学习记录导出 / 导入 / 清空（`bc14813`，版本 1 JSON + 合并恢复 + 两步清空） | codex worker | `feat/data-export` → 已并入 main | **是** | M1 | 导出 JSON 带版本号；导入拒绝坏数据且不破坏现有进度；清空二次确认；E2E 走「导出→清空→导入→恢复」 |
| T2 | `task_8774e87ba779` | 谱例题面补齐（MuseScore 流水线） | dsh worker（+ 美术出图） | 新 worktree `feat/score-images` | 否 | T5 | 所有引谱例题都能渲染、无破图 404；产物进 `public/theory/` 并入 SW 预缓存；单图 < 40KB |
| T1b | `task_8c140ae47901` | 内容扩容 20 → 40 知识点（100 → 200 题） | **codex worker** | 从 `main` 拉 `feat/content-40` | **是** | T2 | 40 关 / 200 题，结构校验全过；**`MOCK_TOTAL` 固定 40**（改用每知识点抽 1 题，不允许变 80 题）；文档与比赛材料数字同步；新增内容标「待教师复核」 |
| C5 | `task_bac4147dc76b` | 提交前全量回归与发布判定（D18） | dsh worker 跑回归 + Claude 只读复核 | 集成分支（`main`） | 否 | T1b | 全量门槛 + 手动走查 + 视唱练耳入口 + 比赛材料数字一致；复核结论落盘，worker 不得自行改数 |

### 冻结 / 作废

| 任务 | id | 结论 |
|---|---|---|
| F1 ✅ | `task_7879273e7600` | legacy verovio 随包 + SW 预缓存（`21faa80`） | dsh worker | `main` | 否 | E1 | 谱面 t+4s 出 SVG、console error 0；冷启动断网不验 |
| F2 | `task_8426de32ddc5` | `/practice` 深链 + 演示身份持久化 + 懒加载 chunk 首访 504 | **codex worker** | 从 `main` 拉 | **是** | E1 | 无云配置时深链不再落 `/login`；刷新保身份；损坏标记降级不报错 |
| T2 ✅ | `task_f1acf3694d54` | 谱例题面：用现成 SVG 补齐六类谱例（`7ace257`，12 张可离线解码） | dsh | `main` | 否 | E1 | 不装 MuseScore 的替代方案，已合入 |
| C4 教师端 | `task_027c5be3c78c` | `blocked` **冻结（不取消）**：用户口径「先不加教师端」。解冻需 ADR-011 拍板 + 用户明确要做；不在 v1.0 范围 |
| C6 视唱练耳算法迁移 | `task_a9dd1471aa1c` | `failed` **作废**：ADR-012 决定保留 iframe、不做迁移。入口可用性改由 E1 验收 |
| 旧记录 | `task_5cc1eb889211`(M1 旧)、`task_6f4945562f9a` / `task_6dfb8fe381e9` / `task_6feb467e6205`(C5 旧 ×3)、`task_1c3be1bb51f8`(C6 旧) | 全部 `failed / superseded`：`task-update` 不支持改 spec/deps，口径变化只能重建记录 |

### 不进 Orca 的外部依赖（用户推进）

| 事项 | 谁做 | 为什么不进任务表 |
|---|---|---|
| 找 10–20 名艺考生 + 前后测施测 | 用户/团队 | 外部周期，AI 替代不了；Orca 任务只能排代码 |
| 音乐老师复核 40 个知识点 | 用户 | 内容准确性需外部权威签字 |
| 比赛材料替换真实数字、答辩口径 | 用户 + AI 核对 | 依赖试用数据先到手 |

---

## DAG

```
M1 task_3db0b09c9503 (ready)
 ├──> E1 task_db02d154836d  入口验收（不改代码）
 └──> T5 task_8665f7de27ee  导出/导入
        └──> T2 task_8774e87ba779  谱例题面
              └──> T1b task_8c140ae47901  内容 20→40（codex，需额度）
                    └──> C5 task_bac4147dc76b  全量回归 / 发布判定

C4 教师端 task_027c5be3c78c：blocked（冻结）
C6 算法迁移 task_a9dd1471aa1c：failed（ADR-012 作废）
```

## 启动纪律

1. **现在一律不 `worker-start`**：Codex 无额度，启动只会留下 failed 记录、污染 DAG。
2. 额度恢复后由用户主动通知开工；在此之前本文件是唯一分工事实来源。
3. 顺序：`M1 → (E1 ∥ T5) → T2 → T1b → C5`；一个任务只起一个 worker。
4. 每个任务完成后回填三处：run 里 task 状态、本表、`docs/ai/STATUS.md`。

## 额度与成本

| agent | 消耗 Codex 额度 | 承担任务 |
|---|---|---|
| dsh worker | 否 | M1、E1、T5、T2、C5 |
| codex worker | **是** | 仅 T1b（内容扩容到 40 知识点） |
| Claude（只读复核） | 否 | C5 的独立验证 |

> 结论：**19 天冲刺里只有内容是硬卡 Codex 额度的**；地基、导出、谱例、回归全都可以在无额度期间推进。
