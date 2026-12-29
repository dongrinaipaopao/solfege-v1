# C2/C3 接口契约

`packages/core/src/practice.ts` 定义练习报告、DataProvider 和闯关进度的接口。Web 工作区通过 `@solfege/core/practice` 导入这些类型和函数。

## 账号与数据

C2 提供 Supabase 与 IndexedDB 两种实现、会话建立与退出、登录和角色守卫。云端角色来自受控的 profile，普通注册只建学生，教师由可信服务端配置。离线入口显式进入本机演示身份，云端登出清除该会话的数据视图。界面应区分演示与云端。

数据库使用 snake_case，provider 映射为 TS 属性。报告保存时从会话确定 user_id，从数据库确定 created_at；attempts.level_id 可空，非空时必须与 song_id 匹配。attempt UUID 在一次练习内固定，重复提交同一内容返回原记录，冲突数据报错。聚合只使用当前学习者的记录。百分值限 0–100，没有时值或音分结果时传 null。

学生只能读写本人报告；带班教师只读所带学生获准共享的报告。班级成员、教师角色与作业归属在可信端授权。曲目与关卡公开只读。20 关按唯一 index 从 1 排到 20，seed 和离线目录共用稳定 ID、顺序与授权来源。

## 练习与闯关

C3 页面注入 DataProvider 和开始练习回调。选关传出 level 与 songId，由练习模块开始录唱；完成后交付带固定 id 的 AttemptInput 给结算页。独立练习传 levelId=null。练习模块尚未接入时提供真实的待接入状态；自动化测试可注入报告。保存失败保留同一输入以便重试，成功后重新读取进度。

主控暂定 60、75、90 分对应一、二、三星。首关开放，之后每关须前关历史最高星达到其 targetStars，初始种子每关目标一星。页面直接调用 starsForScore 和 challengeProgress，音频评分沿用原练习引擎。
