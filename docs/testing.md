# 本地预览与测试

## 听众功能验收 · 2026-12-12

执行 `npm run dev:test` 和 `npm test`，28 项通过。保持回环站运行，在安装 Python Playwright 和 Google Chrome 的环境执行 `python scripts/check-listener.py`。脚本在本地测试库创建独立听众和临时节目，引用回归录音，结束后清理新增记录，截图输出至 `.local/listener`。

Chrome 验证了通知跳转和已读、登录账号的续播与静音、试听后恢复播放或暂停、系统媒体标题、切换节目、收藏与取消、稍后再听、听完归档、清除进度、退出登录、模拟媒体 503 与频道失败重试。正常流程没有控制台报错，截图时检查任务栏和主要内容横向溢出。使用浏览器视口模拟手机、平板，未在实体锁屏或生产账号上测试。

[桌面](screenshots/listener/desktop.png) · [最小窗口](screenshots/listener/small.png) · [最大化](screenshots/listener/wide.png) · [设置](screenshots/listener/dark.png) · [磁带柜](screenshots/listener/tapes.png) · [平板](screenshots/listener/tablet.png) · [手机](screenshots/listener/mobile.png) · [手机磁带](screenshots/listener/cabinet.png) · [节目档案](screenshots/listener/archive.png) · [通知](screenshots/listener/notifications.png)


## 桌面 UI 修复验收 · 2026-12-11

在本地 D1 和回环测试站上使用真实 Chrome 验收。桌面视口为 1280×720，手机视口为 390×844。

| 修改 | 实际操作与结果 | 验收截图 |
| --- | --- | --- |
| 收音机主体与底部电波状态分行布局，封面随主体缩放 | 拖动右下角至 280×200，再单独拉宽窗口，并测试最大化与还原。封面、播放键和底栏各自可见，底栏完整显示。 | [默认桌面](screenshots/ui-radio-desktop.png) · [最小收音机](screenshots/ui-radio-small.png) |
| 标题栏三个按钮采用凸起、悬停和按压下沉三种反馈 | 逐个悬停、按住、释放，检查颜色和图标位移。最小化后从任务栏恢复，最大化后还原，关闭后从桌面重开。 | [按住关闭按钮](screenshots/ui-caption-pressed.png) |
| 任务栏新增音量面板，滑块与系统设置共用播放器音量 | 鼠标和方向键调节音量，核对音频元素的实际值。静音后恢复原值，切至节目档案仍保留音量。最大化时可操作面板，点击外部或按 Escape 可关闭。 | [最大化时调整音量](screenshots/ui-volume-maximized.png) · [手机音量面板](screenshots/ui-radio-mobile-volume.png) |

项目原有回归测试 25 项全部通过。项目锁定的 cf CLI 已完成生产构建和部署预检（`--dry-run --no-provision`）。

正式域名上的真实登录、会话持久化与两次身份请求的计费结果见[生产验收记录](production.md)。下文按版本保留本地测试和历史验收结果。

## 无 X 凭据时体验

`npm run dev:studio` 初始化 `.local/studio-state` 并启动 <http://127.0.0.1:5180/>。另开终端执行 `npm run preview:admin` 或 `npm run preview:listener`，会打开带一小时本地会话的浏览器。脚本直接在试听站的本地数据库中生成会话。正式服务没有模拟登录 API。

已安装 Google Chrome 的 Windows 环境默认使用 Chrome。其他环境可执行 `npx playwright install chromium`，或设置 `CHROME_CHANNEL=chrome` 使用已安装的 Chrome。录音需要允许浏览器使用麦克风。

## 运行回归测试

1. 完成 `npm ci`，运行 `npm run dev:test`，保持测试站点运行。
2. 执行 npm test。回归站使用独立本地数据库、私有存储 HTTP 模拟和 Chromium 虚拟麦克风；外链测试只检查地址，不连接 X。
3. 执行 npm run build 和 npx cf deploy --dry-run 检查打包与绑定。云端私有桶验收与上线审批见 README。

## X Spaces 验收 · 2026-12-02

在 Windows 和 Chromium 上运行完整本地回归。20 项通过，覆盖后台发布、编辑、重复开播冲突、结束、非管理员拒绝、更换可见性、添加和撤去回放、非法地址、自动过期、旧 /live 跳转，以及超过 100 场的档案分页。限制投稿原来在直播测试中验证，现为独立用例。录音、上传、匿名审核、撤回、Supabase 协议与额度模拟、跨页播放、X 模拟授权及注销继续通过。

已检查桌面 1280×850 与手机 390×844 的待机、开播两种状态。四张完整页面截图见[截图索引](screenshots/README.md)。设置环境变量 MOCHI_CAPTURE_HOME=1 后运行完整回归可更新截图。默认保存到 .local。

生产构建与 cf deploy --dry-run 均通过。预检列出 DB、API_LIMIT、ASSETS，压缩后 Worker 131.12 KiB。本轮仅在本地应用 0006_spaces.sql。测试使用示例 Space 链接，不访问第三方或验证某场实际回放的可用性。

## 历史验收 · 第一轮优化前

第一轮优化前，原有七组自动测试均已在 Windows、Chromium、Cloudflare 本地模拟器和 LiveKit Server 1.13.11 上通过。

| 范围 | 实际检查 |
| --- | --- |
| OAuth | 模拟 X 的换码与用户资料响应，校验 PKCE、一次性 state、管理员数字 ID、Cookie 和注销 |
| 访客 | 首页登录提示、375px 无横向溢出、未登录 API 返回 401、非管理员返回 403、跨来源写入被拒绝 |
| 文字来信 | 匿名投递、采纳前回复隐藏、公开字段排除账号、采纳及撤回 |
| 语音 | 浏览器录制、试听、上传、审核前资源拒绝访问、Range 206、跨频道持续播放、短音频计数和撤回 |
| 播客 | 创建草稿、管理员预览、发布、编辑、并发播放去重、下架及删除 |
| 直播 | 主播发布麦克风，听众接收音轨；只打开页面不计听众；留言同步、置顶、指定回复、禁言、限制投稿、强制断开聊天连接后重连、结束和历史只读 |
| 会话 | 真实本地 API 登出后旧 Cookie 无法继续访问受保护内容 |

## 第一轮界面与功能验收

2026-12-01 在独立开发分支完成本地验收。更新访客访问断言后重新运行原有七组回归，另增加四组，合计 **11/11 通过**。

- 台主在管理室保存站名后，另一浏览器里已经打开的登录弹窗、导航、首页和页签同步更新。
- 访客可以查看已采纳的内容。匿名来信对访客和普通听众返回相同的公开字段。点播、私有音频和投稿继续检查登录。
- 真实本地直播测试增加第二个后台页面。听众收听、暂停、恢复时，后台人数依次变为 1、0、1，页面保持打开。聊天断线后重新连接。
- 唱片机随实际播放落针与抬针，跨页恢复后保持播放；浏览器离线时显示状态，恢复后重新读取失败的页面。
- 人为延迟第一首的播放凭证，随后切换频道播放另一个音频。迟到的响应不会替换当前音源。
- `npm run build` 和 `npx cf deploy --dry-run` 已通过。产物绑定 D1、R2、Durable Object 和静态资源，本轮没有执行正式部署。

**截图验收**沿用 Chromium 和本地 LiveKit。以独立的台主、听众会话分别操作，检查 1280×850 和 390×844 两种视口。测试还检查了 375px 宽度。每张截图前检查页面无横向溢出；手机播放器在页面底部占用独立空间。录音采用浏览器测试麦克风，直播频谱从经过 WebRTC 的音轨读取。

运行试听站后，执行 `node scripts/capture-studio.mjs` 可重建[截图](screenshots/README.md)。脚本仅连接 5180 的试听站，会加入试听样带与来信，发布并结束一场本地测试电波，保留历史记录。独立的 5179 回归站继续用于 `npm test`。

## 第二轮视觉设计

2026-12-01 在 `design/night-receiver-v2` 分支完成，基于 `main`（`eb5adb6`）。界面与素材全部重做，接口、数据库和权限没有改动。

- 像素素材由 `node scripts/draw-art.mjs` 生成到 `public/art`，共用一套色板和像素颗粒。修改素材后重新运行脚本。
- 回归测试只更新了随结构变化的选择器（频道入口、站名位置、置顶留言和唱片机类名），断言内容不变，**11/11 通过**。`npm run build` 通过。
- `node scripts/capture-studio.mjs` 增加了投递动画与三个空状态，重建了全部截图。

## 历史记录 · 免费架构验收 · 2026-12-01

检查点 `checkpoint/mochi-before-free`（2fe7aa1），改造分支 `codex/free-architecture`。Windows、Chrome、cf 本地模拟器与 LiveKit Server 1.13.11 执行 `npm test`，原 13 项和新增 6 项合计 **19/19 通过**。生产构建及 `cf deploy --dry-run` 成功，产物绑定仅有 STUDIO、DB、API_LIMIT 和 ASSETS。LiveKit 客户端仍有大于 500 kB 的分块提示。

| 验收 | 结果 |
| --- | --- |
| 私有媒体 | 回环 HTTP 模拟 Supabase Storage，浏览器实际录音、文件投稿、封面上传、管理员试听、匿名公开字段、游客与未审核音频拒绝、HEAD、部分与后缀 Range、416、跨页播放、听众撤回后旧地址对管理员也返回 404 |
| 额度降级 | 用真实 SQLite 迁移测并发容量预留、4 GB 流量耗尽、上游 402、拒绝错误的 200 Range、重试回收与公开桶拒绝上传；直播分钟用尽后开播返回 429，节目单仍可读 |
| 直播和身份 | 本地 WebRTC 验证真实音轨及聊天；X 换码与资料读取使用模拟响应，已有会话再次点登录不增加上游请求 |
| 旧数据 | 生产 D1 只读统计音频引用为 0。已有本地试听站 3 段 WAV 通过 cf 的本地读取复制，保留原文件。历史测试或试听资料可在应用本地迁移后运行 `node scripts/import-preview-media.mjs test` 或 `studio` |
| 云端待验 | Supabase 和 LiveKit 控制台显示登录页；X 当前可见账号为 Bloom Cottage。需要洋果子对应的凭据及实际套餐确认。真桶脚本见 README；云端 OAuth、真实休眠/额度、45 分钟断房、满员拒绝、公网 WebRTC 及真实 webhook 尚未端到端验收。还需在实际 Workers Free CPU 限额下验收较大文件。 |

只有本地数据库执行了迁移。生产库只读，正式 Worker 尚未部署。
