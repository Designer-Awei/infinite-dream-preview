# 双人协作与三仓版本流转

## 1. 仓库职责

| 仓库 | 角色 | 发布门槛 |
|---|---|---|
| [infinite-dream-preview](https://github.com/Designer-Awei/infinite-dream-preview) | 最高频、唯一新功能/设计实验及规范入口 | Agent 本地验收、完整候选推送 main，校验线上预览供人工测试 |
| [infinite-dream](https://github.com/Designer-Awei/infinite-dream) | 正式 Web/Android，主产品稳定版本 | 预览对应提交人工试玩通过，项目负责人明确同意本次同步；正式版回归后发布 |
| [infinite-dream-wechat](https://github.com/Designer-Awei/infinite-dream-wechat) | 《大肥鱼冒险》微信小游戏平台适配 | 以已经确认的正式版为唯一上游，保留微信必要差异；开发者工具与真机验收后按授权上传/审核 |

顺序不可倒置：**预览 → 人工验收 → 正式 → 正式确认 → 微信适配**。不是三个仓每天无条件追平。预览可领先多个功能，微信可以合理滞后，暂未确认的主线、玩法和数值不带入正式或微信。

三个仓的 GitHub main 是各自有效主线。开发时可在本地短期分支或 worktree 隔离，未经同意不建立额外长期远程分支。仓库权限由项目负责人管理，协作者是共同开发者，不默认拥有提交审核、正式发布或更换账号的权限。

## 2. 第一次接手

在自己电脑的一处工作根目录内放三个同级 checkout，目录名保持一致（Mac/Windows 均可，Windows 可放已有 E:/Rouge-Game）。已存在的仓不要重复 clone，更不能覆盖。使用各自的 GitHub 授权访问，不共享账户密码或令牌。

```sh
git clone https://github.com/Designer-Awei/infinite-dream-preview.git
git clone https://github.com/Designer-Awei/infinite-dream.git
git clone https://github.com/Designer-Awei/infinite-dream-wechat.git
```

先从预览仓打开 Codex 会话，读取 AGENTS.md 和 README，按需查日志。即使任务发生在另外两仓，也先读取预览仓这套最新规范，再阅读目标仓自身 README、AGENTS（如果存在）、构建规则和当前源码；遵循目标仓更严格的平台约束。不要复制旧的规则文件取代预览规范。三个仓均在各自 checkout 操作。

开工时确认：

```sh
git remote -v
git status --short --branch
git fetch origin main
git rev-parse HEAD origin/main
git log -3 --oneline
python tools/worklog.py --limit 10
python tools/worklog.py 模块关键词 --limit 5
```

Mac 若无 python 命令，使用 python3。

在无其他人未提交改动、无本地独立提交的情况下，使用 `git pull --ff-only origin main` 对齐。仅当需要比较正式历史且同级正式仓可用时，`python tools/worklog.py --all --limit 10`；该脚本目前只索引两个 Web 仓，不包含微信。微信独立查 `git log`、README 与 qa/ 中匹配本次发布的记录。不要把版本号当作跨仓对应关系。

## 3. 两人、两个 Codex 的并行方式

启动任务前，在双方约定的沟通渠道中用一行声明：任务人/Agent、目标仓、基线 SHA、修改模块及预计涉及文件。避免两人同时改同一个渲染器、公共 UI CSS、经济配置、存档结构或同一个图集。同模块必须先分工或串行；不同模块可并行。

- 每次任务保持可独立验证的最小提交，避免无关整理。任何已有未提交改动都视为他人的工作，先确认，不 discard/reset/clean。
- 在测试前和推送前重新核对 `origin/main`。如果远端领先：先查新增提交与工作日志，保留自己的改动；在干净隔离的工作区安全合并或 rebase 自己的**本地未发布**提交，解决冲突后重跑受影响测试和构建，禁止强推、重写已发布历史。
- 日志也会冲突。提交前才追加日志；若冲突，保留双方完整记录，通过最新 journal 的写入接口重新追加尚未提交的条目，再校验。不要把对方记录删除、复制为重复 ID 或用旧完整文件覆盖新日志；已有 commit 的 self 条目必须保持关联。
- 只把此次范围涉及的源文件、必要的发布副本及日志 stage。不要用盲目的 `git add -A` 纳入机器配置、中间资产或他人变更。合并后再次检查 diff、工作日志、测试输出和最终主线 SHA。
- 遇到跨模块需求、不可安全合并或发布冲突，先停相关部分协调，同时独立推进不冲突工作。不要为了“完成”跳过报价、账号、权限等实际边界。

## 4. 预览版交付和人工验收

1. 基于最新 main 工作，按 [测试规范](TESTING.md) 检查当前功能、边界、相关回归及 UI。
2. `web/` 是源码；运行 `npm run build` 生成 `dist/` 和 `docs/` 发布副本，保留 `docs/references` 和 `docs/rules`。如仅规则文档更新，不需要重构建游戏资源。
3. 用日志写入接口追加条目并与修改同一提交，一起推送预览 main。记录 commit；核实 Actions/Pages/APK 发布状态，确有可用候选才交人工试玩。
4. 交付 [网页版](https://designer-awei.github.io/infinite-dream-preview/) 与 [安卓 APK](https://github.com/Designer-Awei/infinite-dream-preview/releases/latest)，注明版本、测试范围、局限。人工重点从实际入口、真实手机或 APK 游玩，反馈截图/视频、设备、步骤。不通过则只继续改预览。
5. 待项目负责人明确本次通过，记录被批准的 commit（候选号），不能拿此确认自动批准后续新提交。

## 5. 正式仓同步

- 先核对当前正式 main，与已获批准的预览 SHA 比较，列清变更范围、依赖和差异。正式版的独有 bugfix、配置和云端/签名策略不得丢失。
- 采用精准移植/经审查的 cherry-pick 或按模块合并，不整仓覆盖。验证修复项、正式原本的已有玩法、旧存档与更新兼容；保持正式自己的应用包名、显示名称、原生版本、签名、更新源及 CI。正式构建按其自身 workflow 执行。
- 正式发布通常聚合一次已获批准的预览范围；提交正文必须按 [结构化提交规范](RELEASE_HANDOFF.md) 记录最终玩法、美术/UI、性能、存档兼容、测试和微信对齐，保留完整来源区间与发布详单。
- 同步日志记录源预览提交（related_commits）、目标正式提交及实际验收状态。核对真正线上网页、APK 或正式发行渠道；预览号与正式 APK 版本号独立，不能把预览测试直接当正式测试。

## 6. 微信小游戏适配

- 以上述**已确认正式版**的明确 Git SHA 为基准。微信项目历史可能使用固定上游加 overlay 逐轮适配，不要仅凭 README 标题或旧 `tools/upstream.cjs` 固定 SHA 判定最新；查看最新构建配方、qa 文档和上传回执，保留会话前已有平台修复。
- 微信适配的业务规则、画面视觉、图标、字体/描边、尺寸比例、事件触发、动画节奏、触控反馈、存档均以正式 Web/APK 为准。用正式 DOM/CSS 实测与微信 Canvas 的计算几何和截图对比，不做简化演示。仅为微信系统胶囊及手柄避让、安全区、Canvas/WebGL 兼容、资源分包、隐私授权等做必要差异，且不能改变其他布局。
- 查微信仓最新 README、`package.json` 和 qa/。当前已存在官方构建/验证流程（Node 22、`npm ci`、`npm run build`、`npm test`、`npm run build:release` 等），按当期候选版本的校验脚本操作，不把历史 RC 测试冒充当前。核对分包、资源哈希、生产候选及真实开发者工具启动，禁止上传 QA 测试档。
- 不用新 AppID/测试号代替团队正式项目，不动合作方云环境、备案及付费。当前云存档相关授权/备案由项目负责人及合伙人处理，除已授权专项外不改变配置。首版线上联机、广告变更等另需明确授权。保存玩家本机进度，按 OpenID/已批准的云机制做授权测试，不接触他人真实数据。
- 明确区分「本地编译」「开发版上传成功」「切换体验版（提供实际二维码）」「提交审核」「审核通过」「线上发布」，各自需要证据及相应人工授权。不能把上传开发版说成上线。真机未做就注明。

## 7. 一份简短的交接单

```text
任务：
执行人/Agent：
目标仓 / 起始 main SHA：
改动模块、文件、依赖：
完成提交 SHA / 预览候选号：
本地/低性能/回归测试与证据：
网页、APK、开发/体验/审核/线上状态：
人工验收：未确认 / 已确认（对应 SHA、确认人）
正式对应 SHA（如有）：
微信上游正式 SHA、适配提交/上传号（如有）：
尚未验证 / 阻塞 / 下一步：
```

历史快照（2026-12-31，本文件起草前从三仓远端 main 核对）：预览 `ba7fdb5`（1.3.295，七区主线/宝箱/新描边已在预览发布），正式 `0747977`，微信 `1b0ade8`（0.10.62 开发版上传记录，未据此确认体验/线上；参考正式 0747977）。这不是永远固定的版本表，也不构成授权同步新的 P0 功能；后续以实时 Git、工作日志及发布回执为准。
