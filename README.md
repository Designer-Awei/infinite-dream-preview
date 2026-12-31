# 无限梦境 · 预览版

《无限梦境》是一款俯视角像素地牢肉鸽，以角色技能构筑、七区主线和局外养成为核心，包含梦境大陆、矿场搜打撤、宠物、扭蛋、每日梦境等玩法。微信小游戏发布名为《大肥鱼冒险》。不同仓库的功能和版本进展可能不同；当前预览先行内容不代表正式版都已上线。

[预览网页版](https://designer-awei.github.io/infinite-dream-preview/) · [预览 Android APK](https://github.com/Designer-Awei/infinite-dream-preview/releases/latest)

## 两人 / Codex 协作入口

**新开发会话先读 [AGENTS.md](AGENTS.md)。** 每次开工通过日志脚本读取最近进展和相关模块，不要整份读历史日志；按当前仓真实源码、最新有效决策与用户确认判断。规则集中在本预览仓，其他两个仓库也参照这一入口：

- [协作与三仓版本流转](docs/rules/COLLABORATION.md)：双人任务分工、基线、提交、人工验收、正式和微信同步、交接。
- [UI / 美术 / 交互规范](docs/rules/UI_DESIGN.md)：既有视觉语言、审美偏好、组件、自适应、文字描边、动画节奏。
- [测试及性能验收](docs/rules/TESTING.md)：实际操作、边界、16 倍 CPU 降速、真机及发布验证。
- [开发与发布规则](docs/rules/WORKFLOW.md) · [日志字段及查询](docs/rules/WORKLOG.md) · [素材入库规则](docs/rules/ASSETS.md)。

三仓按 **预览 → 人工测试确认 → 正式 → 微信小游戏适配** 顺序更新，非无条件追平。

- [预览仓](https://github.com/Designer-Awei/infinite-dream-preview)：新功能和修复先行，先推送到这里。
- [正式仓](https://github.com/Designer-Awei/infinite-dream)：只同步已人工认可并授权的变更。
- [微信小游戏仓](https://github.com/Designer-Awei/infinite-dream-wechat)：以已确认正式版为上游，保留必要的平台适配、原 UI 和玩法，不把预览中的未验收内容直接带入。

## 项目现状及资料

- [工作日志](worklog.jsonl)：唯一持续维护的变更记录；实际使用下列读取脚本，不整篇载入。
  ```sh
  python3 tools/worklog.py --limit 10
  python3 tools/worklog.py 关键词 --limit 5
  python3 tools/worklog.py 关键词 --full --limit 3
  ```
  Windows 也可用 `python`；两 Web 仓同级可用 `--all`；微信仓进度查看本仓 README、git 历史、当期 qa/ 与真实发布回执。
- [玩法与项目说明](docs/references/GAMEPLAY.md) · [主线与养成](docs/references/MAINLINE_P0.md) · [存档系统](docs/references/SAVE_SYSTEM.md)。
- [早期设计参考](docs/references/DESIGN.md)（历史创意、框架与初版数值，非全部当前规范） · [宠物动画制作流程](docs/references/PIXELLAB_PET_WORKFLOW.md)。

## 本地运行 / 构建

源码在 `web/`；在正确 checkout 中运行 `npm install`、`npm run build` 构建到 `dist/` 并更新 `docs/` 网站文件，保留 `docs/references/` 和 `docs/rules/`。用本地静态服务器实际操作（见测试规范），不要编辑生成的游戏 bundle 当唯一源代码。中间材料只放本地 Git 忽略目录。

首次开工、协作约定、验收清单和发布权限以 [AGENTS.md](AGENTS.md) 及其链接为准。

- [提交说明与跨仓版本交接](docs/rules/RELEASE_HANDOFF.md)（每次提交结构化正文规范）。
