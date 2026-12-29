# T6 模拟卷与错题本/掌握度联动（设计先行）

- 优先级：P2 · 量级：M · 状态：阻塞（等 ADR-010 拍板产品口径）
- 现状：模考只保存最近成绩（`solfege.theory.mock.v1`），错题只在结果页可见，不进错题本、不影响掌握度。

## 需要先回答的问题

模考是“诊断”还是“练习”？

- 诊断：成绩独立，不污染日常掌握度（现状）
- 练习：错题应进错题本，答对应提升掌握度

## 方案 A（推荐，若选“练习”）

把模考作答写成 `mode: 'review'` 的 attempt：

- 每组按 `levelId` 聚合，写一条 attempt（只含本次模考抽到的该关题目）
- 规则：`stars = 0`、`points = 0`；`applyAttempt` 遇到 `mode === 'review'` **不更新 `bestStars`**
- 副作用：`wrongEntries` 自动收录/移出；`masteryFor` 计入这些作答（这正是“练习”的语义）
- 类型改动：`TheoryAttempt` 增加可选 `mode?: 'level' | 'review'`（旧数据缺省视为 `level`）
- 存储兼容：无需迁移，读时容错

## 方案 B（保守）

保持现状，只在结果页加“加入错题本”按钮，把错题以静态列表存一份（不参与掌握度）。
实现更小，但会出现“错题本有两套来源”，长期更乱。

## 涉及文件（方案 A）

- `v1/apps/web/src/theory/types.ts`（`mode` 字段）
- `v1/apps/web/src/theory/room.ts`（`applyAttempt` 跳过 bestStars）
- `v1/apps/web/src/theory/storage.ts`（记录尝试时保留 mode）
- `v1/apps/web/src/theory/TheoryMock.tsx`（交卷后写 attempts）
- `v1/apps/web/src/theory/mock.ts`（`MockResult` 附带每题的 levelId，已有）
- 测试：`mock.test.mjs`（模考后错题进入错题本、掌握度变化、星数不变）、`theory.test.mjs`（applyAttempt 规则）
- `docs/ai/DECISIONS.md`（ADR-010 落定）

## 验收标准

- [ ] 模考答错的题出现在错题本，解析正确；之后在关卡里答对能移出
- [ ] 模考后 `bestStars` 不变、`points` 不变
- [ ] 掌握度按模考作答更新，数值与“同样题在关卡里作答”一致
- [ ] 旧数据（无 `mode`）行为不变
- [ ] 结果页与报告文案说明“模考计入练习记录”

## 验证命令

```bash
cd v1
npm test
npx playwright test
```

## 风险

- 掌握度语义变化会影响“今日一练”与报告建议，先和用户确认口径
- `attempts` 上限 50：模考一次写多条会加速淘汰旧记录，考虑合并成一条带 `mode: 'mock'` 的记录（需重新设计 `masteryFor` 计数）
- 不要给模考发星或练习点，否则琴房进度会被模考刷
