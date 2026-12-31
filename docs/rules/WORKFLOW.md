# 开发与发布规则

- 所有项目产物保存在 E:/Rouge-Game 内，子进程 TEMP/TMP/TMPDIR 与缓存指向项目 .cache。
- 修复与新功能先在预览仓验证，只改用户指定范围；正式仓同步、推送或发布必须有用户当前明确确认。
- 保留两个仓库各自身份、更新源、原生版本、签名和现有 CI/CD，不整仓覆盖。
- 玩法和设计说明放在 docs/references/，约束和维护规则放在 docs/rules/。根目录仅留必要入口、配置和 worklog.jsonl。
- 每个独立问题或需求写入根目录 worklog.jsonl，必须标明 worker。新记录使用短问题描述、短修复方案和真实验证摘要；详细过程引用文件或实际 commit。
- 日志新增使用tools/worklog.py --append，更新使用--get取得revision后--update；默认先--dry-run。Agent不直接整文件重写JSONL。写入函数只提交数据，不自动git提交或推送。
- 改动与日志同一个提交：改完先用 --append 写条目（不填 commit_ids，工具记为 source {"self":true}，提交哈希由历史反查），再把改动和 worklog.jsonl 一起提交、推送。同一轮对同一模块的微调合并为一条记录；同步正式版的记录从简。不改写已引用提交。
- 工作日志不再使用 WORK_LOG.md。旧文档在 docs/references/history/ 只读归档，不继续追加，不删除原始历史。
- 写入后运行 python tools/worklog.py --validate；按需补充专项验证。推送后即可结束，不必等待 CI/CD，也不能把已推送或构建通过写成发布成功。
- 历史条目反映当时记录，不自动表示当前仍采用。明确撤回或替代时使用 status 与 superseded_by，保留旧条目。

- 新增或调整角色范围伤害（扇形、圆形、激光、落点爆发）时，同步验证敌人、木箱、炸药桶、墙体遮挡、范围外目标与主机权威；非投射物范围技能统一优先走 Game.hitTilesIn / damageTile，不能只遍历敌人。单次命中、连锁爆炸及能量归属必须回归。

## 性能验收

- 预览版性能验收使用 Chrome DevTools Protocol 的 `Emulation.setCPUThrottlingRate`，基线为 `rate=16`，即模拟约 1/16 的 CPU 性能。此设置不模拟 GPU 或特定手机。可另测原速作为对照，记录历史结果时保留当时的倍率。
- 使用隔离测试档，记录视口、DPR、各场景采样时长、帧间隔 P50/P95、最慢帧及超过 50 毫秒的长帧数。连续动效覆盖完整循环，单独测量打开、领取和收起。录屏与性能采样分开执行。检查后台、遮罩及不可见时的动画与计时，恢复后按实际经过时间结算。
- 梦境宝箱在本地 web/ 服务启动后，运行 `PREVIEW_URL=http://127.0.0.1:8918/ python3 test/chest-perf.py`。原速实录加 `RECORD=1`。验收倍率只用于测试，保持运行时帧率策略和原生素材分辨率。
