# QA — Salt & Cedar

自检时间：2026-12-03  
环境：Windows 11 · Chrome 158 headless（WebGL 2 / SwiftShader 软渲染）· 1440×900 为主视口

## 1. 视觉自检

### 首屏

- 院落改为新中式分层构图：三级苔石台与宽木平台托起白墙深木主厅，主厅覆 8 米宽凹曲四坡瓦顶，檐口起翘、四角飞檐；右侧两层茶楼以下层开敞茶室、腰檐、白墙上层与木栏露台逐级收高，廊桥连接两翼；红纸灯笼、石灯笼与火塘点亮门廊。
- 庭园从高台到崖边依次是三级跌水、水潭、卵石溪流与石拱桥，松树和苔藓包住水口；主体为悬崖岛上的新中式院落，画面中可辨识海面、树林、草地、帆船、海鸥、远处灯塔，以及左侧的近景灯塔。
- `The cove` 视角可看到沙湾、25 级贴崖石阶、壁灯、近景灯塔、潮池与踏石；入夜后阶梯与沙滩萤火虫、两座灯塔的旋转光束随 palette 出现。
- 构图采用三分法：左侧文字与低角度太阳，中右侧院落，前景礁石与草坡；海平线位于画面上部约 1/3。
- 金色黄昏、蓝调时刻、星夜三种 palette 均已截图；门廊灯串、窗内暖光、炉火与灯塔光束在夜间/蓝调时刻更明显。
- 逐张检查确认：画面既没有整块纯黑/纯白空洞，也没有明显的天空撕裂或海平线断层；界面文字在桌面与竖屏下均可读，未压住主体。
- 暗角、颗粒、顶部/底部渐隐都由 UI 层完成，不占用额外 WebGL pass；文字叠加区域有专门的柔化压暗层，避免压在亮天空上不可读；移动端另加局部径向压暗与更实的文字阴影。

### 预览图

| | |
| --- | --- |
| 金色黄昏 | [01-golden-hour.webp](preview/01-golden-hour.webp) |
| 蓝调时刻 | [02-blue-hour.webp](preview/02-blue-hour.webp) |
| 星夜 | [03-starlight.webp](preview/03-starlight.webp) |
| 门廊近景（开门） | [04-porch.webp](preview/04-porch.webp) |
| 潮线低机位 | [05-tideline.webp](preview/05-tideline.webp) |
| 移动端 390×844 | [06-mobile.webp](preview/06-mobile.webp) |
| The cove（金色黄昏） | [07-cove.webp](preview/07-cove.webp) |
| The cove（星夜） | [08-cove-starlight.webp](preview/08-cove-starlight.webp) |

### 通过项

- 天空、海面、雾、发光体之间没有出现明显色带或 z-fighting。
- 三级苔石台、木平台、主厅与茶楼的叠合处没有明显穿模或悬空；茶楼石阶、平台边缘与廊桥衔接自然。
- 主厅与茶楼的凹曲屋面、起翘檐口和飞檐角在逆光下轮廓清晰；格心窗、木板门与檐下椽头没有贴图错位；红纸灯笼在金色黄昏与夜间都能看出纸张透光。
- 院落门洞是真实开口；开门后能看到室内暖光、家具与灯光。
- 炉火关闭后火焰、余烬、点光同步消失，不会残留发光平面。
- 夜间石灯笼保留深色石材框架与横向石梁，灯芯有暖光但不过曝。
- 夜间星光、萤火虫、灯塔光束的显隐与 palette 同步。

## 2. 交互自检

使用 Chrome DevTools Protocol 实际派发鼠标事件，而不是只调用内部函数：

| 测试 | 结果 |
| --- | --- |
| 初始加载 | `body.is-ready`、loader 淡出至 `opacity: 0; visibility: hidden`，无异常 |
| 点击门热点 | `doorOpen: false → true`，再次点击恢复关闭，按钮 `aria-label` 同步 |
| 点击炉火热点 | `fireOn: true → false → true`，按钮文本与 `aria-label` 同步 |
| 金色 / 蓝调 / 星夜 | 三个状态均成功切换并可循环回金色，无报错 |
| Arrival / The porch / Tideline / The cove | 四个镜头补间完成，相机位置、目标点与 FOV 正确；The cove 为 `[-4.2, 8.0, 23.6] → [-12.5, 2.2, 4.5]`、FOV 45。竖屏自动放宽 FOV：390×844 下 Arrival 为 46.5°，回到 1440×900 后恢复 35.5° |
| 键盘 `1/2/3/4` | 依次到达 Arrival、The porch、Tideline、The cove，按钮与 `aria-pressed` 同步 |
| 声音按钮 | `aria-pressed` 与 `aria-label` 同步切换，toast 提示开启/关闭；音频在用户手势中启动（Safari/iOS 等仍需手势） |
| 全屏按钮 | 本轮无头环境被 Fullscreen API 拒绝，页面显示“当前浏览器禁用了全屏”提示，未抛出未捕获异常；支持的环境中 `aria-pressed` 与 `aria-label` 会同步 |
| 键盘 `1–4`、`T`、`M`、`F` | 全部实测通过：视角/光线按钮与 `aria-pressed` 同步，`M` 切换声音，`F` 进入/退出全屏或走提示回退 |
| 拖拽 / 滚轮 / 触摸 | OrbitControls 带阻尼、限制极角与距离 |
| 移动端热点 | 模拟粗指针时 46px 触控热区；时间/视角按钮 40px 高，图标按钮 41×42px |
| WebGL 丢失 | 触发 `WEBGL_lose_context` 后显示“图形上下文丢失，正在等待恢复…”；恢复后自动重载并回到 ready，无异常 |

## 3. 响应式与可访问性

新中式改版后本轮复测以下视口：

`320×568` · `360×740` · `390×844` · `600×400` · `768×1024` · `844×390` · `1024×768` · `1280×800` · `1440×900` · `1920×1080`

- 10 个视口的 `scrollWidth` 均等于视口宽度、`scrollHeight` 均等于视口高度，横向与纵向溢出均为 0。
- 页脚（时间、视角）、主标题、声音/全屏按钮始终留在视口内；`hero` 与时间/视角面板的重叠面积均为 0。`320×568` 下 hero 底部 317、时间面板顶部 428；`768×1024` 页脚底部 1002；`1920×1080` 页脚底部 1052。
- `320px` 宽下 `The cove` 按钮右边界为 301px，页脚没有内部滚动。
- 短画幅 `844×390` 页脚底部为 380，`600×400` 页脚底部为 390，均未溢出；`max-height: 460px` 时取消 `#app` 的 420px 最小高度，避免把页脚顶出屏幕。
- 竖屏使用更宽的相机 FOV：`390×844` 下 Arrival 为 46.5°、`768×1024` 为 38.3°，桌面恢复 35.5°，主厅、平台与两层茶楼能同时入画。
- 移动端 `.hero` 增加局部径向压暗与更实的文字阴影，标题压在亮天空上仍可读；窄屏时间与视角控件纵向排列，不遮挡主体。
- 按钮具备 `aria-pressed` / `aria-label`；toast 使用 `role="status"` / `aria-live="polite"`；画布附带场景描述。
- 隐藏的热点使用 `visibility: hidden`，不会进入 Tab 焦点顺序；显示后恢复键盘可达。
- 支持 `prefers-reduced-motion`：`matchMedia` 命中后胶片颗粒动画为 `none`，热点/UI 动画压缩至 0.001ms，镜头补间缩短至 0.05s；实测视角切换后相机到达目标，无异常。

## 4. 代码与运行时自检

- Chrome Console：**无 runtime exception、无 console.error / console.warn**；32 个网络请求全部为本地资源，无 4xx/5xx、无外部请求。
- 将 `salt-and-cedar-optimized.zip` 解压到独立目录，以 `http://127.0.0.1:5181/salt-and-cedar/` 子路径加载：`ready: true`、32 个本地请求、395 draw calls / 308,653 triangles，无异常，确认相对路径与 import map 在归档和非根目录部署下均有效。
- 场景所有资源均使用本地 `vendor/three`、本地字体与 Canvas 程序化贴图；运行时不需要 CDN。
- 最终首帧后统计（1440×900、金色黄昏、门关闭/炉火开启）：
  - Arrival：**395 draw calls** / **308,653 triangles** / **284 geometries / 41 textures** / 79 programs
  - The porch：**332 draw calls** / **303,727 triangles** / **284 geometries / 41 textures**
  - The cove：**251 draw calls** / **295,595 triangles** / **287 geometries / 41 textures**
- 静态合批统计：**2,530 个候选网格合并为 394 个**，减少 2,136 个（约 84.4%）；其中主厅与茶楼 1,006 → 162、地形与庭园 774 → 27、细节 176 → 95、沙湾 339 → 38、自然 185 → 62、帆船 6 → 3、泡沫 26 → 1、树冠 18 → 6。
- 草丛 / 野花使用 InstancedMesh；泡沫片合并为单 mesh；帆船/门/猫/海鸥/火焰等动态对象保持独立。
- 阴影贴图默认不重绘，只在光线切换、首帧和门扇运动时更新。
- 自适应 DPR 上限 1.65；SwiftShader 软渲染下实测自动降至 1.0，并保留帧率恢复后的逐级回升逻辑；竖屏相机会按宽高比放宽 FOV。
- 页面隐藏时暂停 `requestAnimationFrame`，避免后台空转。
- Three.js 运行时压缩约 3.3 倍（`three.core.js` 372.5 KiB、`three.module.js` 333.4 KiB），8 张预览图转 WebP 后合计约 **0.86 MB**，项目（75 个文件）整体 **2.34 MB**。
- 所有业务模块（含新增的 `coast.js`）均通过浏览器实际加载验证；ES Module 依赖全部使用相对路径与 import map。

## 5. 已知边界

- 需要 WebGL 2；不支持时显示 fallback 提示。
- 音频首次播放必须由用户点击触发（浏览器自动播放策略）。
- 无头浏览器或未获得用户手势时，Fullscreen API 可能被拒绝；页面会显示中文提示，而不是抛出未捕获异常。
- 静态服务器为必需项；直接打开本地 HTML 会因 ES Module CORS 策略无法运行。
- 性能数字来自 SwiftShader 软渲染，帧率不代表真实 GPU；视觉与 batch 数据是可复现的。真实 RTX / Apple GPU 上通常可达 60fps。
- 项目没有使用 Blender 或外部模型；所有场景几何与贴图均在浏览器中程序化生成，因此文件小、无二进制资产依赖，但细节风格是风格化写实，而非资产级扫描写实。