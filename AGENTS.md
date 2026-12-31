# 无限梦境 · Agent 协作入口

本文件适用于本项目的所有开发人员及其 Codex/AI Agent。**预览仓是研发与协作规则的主入口；正式仓和微信小游戏仓不得独立发明玩法或界面。** 用当前任务授权限定修改范围，不把历史规划当作已发布内容。

## 开工必读（按顺序）

1. [README.md](README.md)：项目、入口、源码和三仓关系。
2. [协作与版本流转](docs/rules/COLLABORATION.md)：双人并行、三仓同步、人工验收及交接。
3. 通过日志脚本读取最近进展与本任务相关历史，再查看当前源码和必要的玩法说明：
   ```sh
   python tools/worklog.py --limit 10
   python tools/worklog.py 关键词 --limit 5
   python tools/worklog.py 关键词 --full --limit 3
   ```
   Mac 使用 python3（Windows 亦可用 python）。若同级正式仓也已 clone，使用 `--all` 查看两个 Web 仓；微信仓进度查其 main、README、qa 和实际上传回执。只查相关记录，不把完整 JSONL 或历史文档塞入上下文。当前实现、最新有效决策与实际测试优先于过时设计草案。
4. [开发与发布](docs/rules/WORKFLOW.md) · [UI/美术规范](docs/rules/UI_DESIGN.md) · [测试验收](docs/rules/TESTING.md) · [素材规范](docs/rules/ASSETS.md) · [日志规则](docs/rules/WORKLOG.md)。按需求继续读 [玩法现状](docs/references/GAMEPLAY.md)、[主线与养成](docs/references/MAINLINE_P0.md)、[存档系统](docs/references/SAVE_SYSTEM.md)。

## 不可跳过的规则

- 先核对目标仓、最新 main、未提交改动与同伴任务范围，再动手；不能覆盖别人的未提交工作，不 force-push，不将整仓覆盖到另一仓。
- 预览仓先完成实现、构建、回归、推送并给人工试玩。**人工验收通过并得到项目负责人明确确认**，才同步正式仓；正式版发布确认后再按明确任务适配微信小游戏。三个仓版本号独立，必须记录源提交对应关系。
- 每次 Git 提交必须在标题下附结构化正文，按玩法与数值、美术与UI、性能、存档与兼容、修复与验证、微信对齐、来源与交接记录；正式发布聚合需保留已验收来源范围和详单。见 [提交说明与跨仓交接](docs/rules/RELEASE_HANDOFF.md)。
- 每个独立问题用 `tools/worklog.py --append`（先 `--dry-run`）记录，填写实际 worker；修改与该日志同一提交。不手改整份 JSONL、不继续追加旧 WORK_LOG.md。提交后运行 `python tools/worklog.py --validate`。
- 原版像素风、组件、交互和比例是基准。不做“框套框”的 AI 化页面，不用简化演示替代真实功能。横屏适配、原生清晰度和低性能流畅度必须兼顾；微信仅作必要平台差异。
- 人物玩法帧原生 192×192（k=2），大厅/骑乘保留原生 256px；禁止放大旧 96px 冒充高清；显示尺寸、锚点、碰撞和技能逻辑不变。新增角色单独无损 WebP 图集，不能重打无关角色。参见 ASSETS.md。
- 性能验收统一 16 倍 CPU 降速（CDP rate=16，仅 CPU 模拟），不通过降低主角渲染精度来掩盖瓶颈。给真实采样、长帧、截图或录屏；真机和模拟分开。
- 所有实验、缓存、截图及中间素材放当前 checkout 的 Git 忽略目录（如 .cache/、art/ 中未跟踪内容）。不提交凭据、真实玩家存档、第三方未经许可素材或 QA 满级档。仅在用户本地指定根目录内工作，路径用相对路径，兼容 Windows/Mac。
- 不未经授权改变发布身份、AppID、云服务、付费配置、签名、更新源、审核/线上状态或新增外部付费 API。出现真实阻塞说明具体位置；可逆问题优先独立解决。

交付最少说明：改了什么、源/目标提交、实际通过了哪些测试、网页/APK/小游戏上传状态、尚未验证项、人工验收入口。仅凭 Git push 或本地构建不能声称线上成功。
