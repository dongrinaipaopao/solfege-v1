# T5 学习记录导出 / 导入 + 重置入口

- 优先级：P1 · 量级：S（半天）· 状态：待验收（实现与自动化验收已完成）
- 背景：数据只在本机，试用收集、换设备、演示前清场都缺手段。

## 目标

1. 设置/报告页提供「导出学习记录」：下载一个 JSON，包含进度、导入题、模考成绩（不含草稿）。
2. 提供「导入学习记录」：选择 JSON 后校验、覆盖或合并，成功后立即可见。
3. 提供「清空本机数据」：二次确认，清掉四个存储键并回到空状态。

## 非目标

- 不做云同步；不做多用户；不上传任何数据。

## 涉及文件

- 新增 `v1/apps/web/src/theory/backup.ts`（序列化、校验、导入策略，纯函数）
- 新增 `v1/apps/web/src/theory/TheorySettings.tsx` 或挂在 `TheoryReport.tsx` 底部
- `v1/apps/web/src/App.tsx`（若新增路由 `/theory/settings`）
- `v1/tests/app/theory.test.mjs`（导入校验、合并、清空）
- `v1/docs/ai/ARCHITECTURE.md` 存储章节（补导出格式）

## 数据格式（建议）

```json
{
  "kind": "solfege.theory.backup",
  "version": 1,
  "exportedAt": "2026-12-12T08:00:00.000Z",
  "progress": { "points": 37, "upgrades": {}, "bestStars": {}, "attempts": [], "members": [] },
  "customLevels": [],
  "mock": { "correct": 15, "total": 20, "topics": [], "wrong": [] }
}
```

## 实现要点

- 导出：读现有四个键，`JSON.stringify` 下载（`Blob` + `URL.createObjectURL`），文件名带日期
- 导入：按不可信输入逐字段校验（复用 `storage.parseProgress` 的思路；`levels` 用 `customLevels.isLevel`）；
  版本不符直接拒绝并提示；两种策略：
  - **覆盖**（默认）：清空后写入
  - **合并**：进度按 `bestStars` 取较大、`points` 相加、`attempts` 合并去重后截断 50；导入题按 id 覆盖
- 清空：`localStorage.removeItem` 三个键 + `sessionStorage.removeItem` 草稿，二次确认文案要写清“不可恢复”
- 导出/清空在 UI 上要防误触：清空用两段式按钮（先“清空数据”再“确认清空”）

## 验收标准

- [x] 导出文件能被本应用导入回来，进度/最佳星/导入题/模考成绩一致
- [x] 坏 JSON、缺字段、版本不符、题号非法都被拒绝且不破坏现有数据
- [x] 合并策略有测试（最大星、点数相加、attempts 截断）
- [x] 清空后首页显示空进度、错题本空、模考无成绩
- [x] 报告页出现入口且 390px 下不挤压现有内容
- [x] 无障碍：新按钮可聚焦、有可读名字

## 验证命令

```bash
cd v1
npm test
npx playwright test        # 建议补一条：导出→清空→导入→首页恢复
npm run build
```

## 风险

- 导入是破坏性操作：先校验后写入，失败时不动原数据
- 别把 `mock draft` 导出（未交卷内容无意义，且可能很大）
