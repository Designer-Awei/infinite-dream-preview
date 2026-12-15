# 立体角色技术预览

## 试玩

从仓库根目录运行 `python3 -m http.server 8760 --bind 127.0.0.1 --directory docs`，浏览器打开 <http://127.0.0.1:8760/>。不要直接双击 HTML，ES 模块需要 HTTP。也可用 `--directory web` 测试未打包源码。

1. 在大厅选择已解锁角色，点「3D」。左右拖动转身，轻点角色触发挥手、雀跃或施法。点「2D」恢复原画。
2. 点旁边的展开按钮。上下拖动调整视角，滚轮缩放；左右方向键每次转 15°，0 复位，Esc 返回。底部可循环播放待机、跑步、挥手、雀跃和施法。
3. 「原画」开启同屏对照。左边是仓库原图，右边是可操作模型；九次右方向键可看 135° 尾部和背饰。未解锁卡只显示暗影，不可展开。

这不是逐帧贴片，也不是已验收的逐像素重建。形状、发丝和织物均由网格组成；尾、发、裙用骨骼曲线驱动，非动力学布料模拟。部分姿态仍有发梢、衣饰与道具相交。游戏保留原有像素入口、玩法和存档；不支持 WebGL 2 或加载异常时可使用 2D。

## 资源和维护

- 美术依据：本仓 `web/assets/hero_{id}.png` 及 `art/references/characters/sheets/ai-girls-{front,side-right,back}-3x2-v1.png`，没有引入外部角色模型。多视图排列从左到右：上行大肥鱼、格洛克、克劳德，下行吉普缇、奶糖包、吉拉姆。仅正视图用于切换对照；没有用三视图拼成面片。
- 源码：`web/js/dream/` 下 `surface.js` 负责曲面采样、蒙皮、分色与勾边，`portrait.js`、`hair.js`、`regalia.js`、`tailoring.js` 分管五官、发型、配饰和服装。雕塑坐标以 440 高立绘为参考，X 相对身体轴，Y 向下，Z 向前；组装时转换到右手 Y 向上。变换、双关节求解与步态见 `model.js`，展示和回退见 `portrait-view.js`。
- 本地引擎为 [Three.js r180](https://github.com/mrdoob/three.js/tree/r180/build) 发布包的 `three.module.min.js` 和 `three.core.min.js`；作者和 MIT 许可保留在 [THREE-LICENSE.txt](../../web/vendor/THREE-LICENSE.txt)。开启 3D 时从站点自身加载，不依赖外部 CDN。
- 运行 `node test/dream-actors.mjs` 检查六人顶点属性、权重、姿态有限性和每个步态周期 120 个样本，并要求所有未持书的手臂和同侧脚反向摆动。再运行 `npm run build`、`python3 -B test/update-integrity.py`、`python3 -B test/asset-policy.py` 和 `node test/save-system.mjs`。构建同步 `docs/`，不要手改其中的运行产物。
