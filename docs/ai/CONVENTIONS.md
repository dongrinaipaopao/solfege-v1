# 开发约定（人类与 AI 都适用）

## 1. 代码风格

- TypeScript + React 函数组件；**不写分号**、单引号、2 空格缩进（与现有文件一致）
- 纯逻辑放独立模块（`scoring.ts`、`room.ts`、`report.ts`…），页面只做状态与渲染
- 类型优先复用 `theory/types.ts`；不要为了方便把 `answer` 改成字符串
- 错误处理：localStorage/sessionStorage 一律 try/catch 并静默降级（隐私模式可用）
- 不引入新依赖，除非用户同意；构建体积目前是已知问题，别加重

## 2. 命名与文案

- 代码标识英文；用户看到的文案中文，用产品的词：知识点、关、掌握度、练习点、错题本、模拟卷
- 不造新词（如“关卡等级”“熟练度”“测评报告”），避免同一概念两种叫法
- 文案里的数字必须来自代码或测试：如“5 章 · 40 个知识点”由 `groups.length`/`levels.length` 渲染，别硬编码
- 不出现“真题”“押题”“历年原题”；题目来源写“自编/授权”

## 3. 内容规范（写题 = 写产品）

每道题：

- `prompt` 是一个完整问句；需要看谱时配 `image`，图内信息足够答题
- 4 个选项，长度相近、干扰项“像真的”（常见错误认知），不能有“以上都对”
- `answer` 指向唯一正确项；`explanation` 必须说明**为什么**，而不只是重复答案
- 概念卡：`definition` 一句话 + `points` ≥ 3 条 + `example` 具体例子 + `pitfalls` ≥ 1 条
- 乐理结论不确定就查证或留 TODO；宁可少一题，不出错题

新增/修改题目后：跑 `npm test`（结构校验会检查 4 选项、答案范围、解析非空、id 唯一）。

## 4. 测试规范

- 测试名用中文描述行为（“答错收录、答对移除”），不写“test1”
- 新功能先写一个会失败的断言，再实现；修 Bug 先补复现
- 组件测试用 `mount()` + role/文本，避免 `querySelector` 深层结构
- E2E 用 `getByRole`，不要用包含匹配去点“知识点标题”（会撞知识点编号里的同名文字）
- 涉及存储的测试：`beforeEach` 清 localStorage + sessionStorage
- 不通过删断言让测试变绿；若规则确实变了，同步改 `docs/ai/DECISIONS.md`

## 5. 提交与分支

- 分支：`feat/<topic>`、`fix/<topic>`、`review/<topic>`；主控合并用 `git merge --no-ff`
- 一个提交只做一件事；信息格式 `type(scope): summary`，例如 `feat(theory): mock exam resume`
- 提交前必须：`npm test` 全绿；动过页面再加 `npm run test:e2e`
- 不 rebase 别人正在用的分支；不 force push（当前无 remote）

## 6. 并行协作的文件边界

一个文件同一时间只有一个 owner。建议切分：

| owner | 可写 | 不要动 |
|---|---|---|
| 内容 | `theory/levels.ts`、`v1/tools/theory-scores/*`、`v1/docs/competition/*` | `TheoryPage.tsx`、存储 |
| 交互 | `theory/Theory*.tsx`、`App.tsx` | `levels.ts` 的题目内容 |
| 数据/规则 | `scoring.ts`、`room.ts`、`review.ts`、`report.ts`、`storage.ts` | 页面结构 |
| 测试 | `tests/app/*`、`e2e/*` | 生产代码（发现问题写清楚再交给 owner） |

跨模块改动先改契约（类型/存储/文案），再动实现。

## 7. UI 规范

- 深色主题；只用既有 Tailwind token：`bg-card`、`bg-card-raised`、`bg-canvas`、`text-ink`、`text-muted`、`text-blue`、`border-line`、`rounded-card`、`rounded-control`
- 触控目标以 44px 为基准（`min-h-11`）。深海背景的主按钮用浅金底深字，浅色纸面主按钮用深青底白字，次按钮描边。使用同组按钮已有的键盘焦点和减少动态效果样式。
- 手机端优先单栏，关卡网格可用两列。宽屏适配见 ADR-017、018 和 029。新增页面要有空状态与返回入口。
- 可用性：答题反馈用 `aria-live="polite"`；图标按钮要有可读名字；对比度沿用现有 token

## 8. 文档与素材同步

改了这些就必须一起更新：

| 改动 | 同步 |
|---|---|
| 知识点/题量/模拟卷题数 | `README.md`、`v1/docs/competition/one-pager.md`、`v1/docs/competition/bp-outline.md`、`docs/ai/STATUS.md`、测试里写死的数字 |
| 页面视觉 | `tests/screenshots/`（`node v1/scripts/screenshots.mjs`） |
| 规则/阈值/存储结构 | `docs/ai/DECISIONS.md` 新增 ADR |
| 任务状态 | `docs/ai/TASKS.md` 的状态列 |
