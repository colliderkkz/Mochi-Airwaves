# 本地预览与测试

## 无 X 凭据时体验

`npm run dev:studio` 初始化 `.local/studio-state` 并启动 <http://127.0.0.1:5180/>。另开终端执行 `npm run preview:admin` 或 `npm run preview:listener`，会打开带一小时本地会话的浏览器。脚本直接在试听站的本地数据库中生成会话。正式服务没有模拟登录 API。

已安装 Google Chrome 的 Windows 环境默认使用 Chrome。其他环境可执行 `npx playwright install chromium`，或设置 `CHROME_CHANNEL=chrome` 使用已安装的 Chrome。录音需要允许浏览器使用麦克风。

## 运行回归测试

1. 完成 `npm ci`，运行 `npm run dev:test`，保持测试站点运行。
2. 从 [LiveKit Server 官方发行版](https://github.com/livekit/livekit/releases) 取得适合系统的可执行文件，另开终端运行 `livekit-server --dev --bind 127.0.0.1 --node-ip 127.0.0.1`。测试默认连接 7880 端口，使用该服务的公开本地开发凭据。测试配置文件由脚本在本机生成。
3. 执行 `npm test`。浏览器使用虚拟麦克风，经真实的本地 WebRTC 服务发布和接收音轨。测试会在测试数据库留下历史场次和审核记录。不要用这一实例保存重要内容。
4. 执行 `npm run build` 检查 Worker 与静态资源构建。桌面和移动端测试截图在 `.local/desktop.png`、`.local/mobile.png`。

## 本次验证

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

运行试听站与本地 LiveKit 后，执行 `node scripts/capture-studio.mjs` 可重建[截图](screenshots/README.md)。脚本仅连接 5180 的试听站，会加入试听样带与来信，开启并结束一场测试直播，保留历史记录。独立的 5179 回归站继续用于 `npm test`。

## 第二轮视觉设计

2026-12-01 在 `design/night-receiver-v2` 分支完成，基于 `main`（`eb5adb6`）。界面与素材全部重做，接口、数据库和权限没有改动。

- 像素素材由 `node scripts/draw-art.mjs` 生成到 `public/art`，共用一套色板和像素颗粒。修改素材后重新运行脚本。
- 回归测试只更新了随结构变化的选择器（频道入口、站名位置、置顶留言和唱片机类名），断言内容不变，**11/11 通过**。`npm run build` 通过。
- `node scripts/capture-studio.mjs` 增加了投递动画与三个空状态，重建了全部截图。

### 在 Intel Mac 上运行本地 LiveKit

LiveKit 官方发行版没有 macOS 可执行文件，Homebrew 也只提供 Apple Silicon 版本。可以在被 Git 忽略的 `.local/tools` 中自行编译：

```sh
mkdir -p .local/tools && cd .local/tools
curl -sLO https://go.dev/dl/$(curl -s 'https://go.dev/VERSION?m=text' | head -1).darwin-amd64.tar.gz && tar xzf go*.tar.gz
git clone --depth 1 --branch v1.13.11 https://github.com/livekit/livekit lk-src
cd lk-src && ../go/bin/go build -o ../livekit-server ./cmd/server && cd ../../..
.local/tools/livekit-server --dev --bind 127.0.0.1 --node-ip 127.0.0.1
```

Apple Silicon 可以直接 `brew install livekit`。

## 上线前待验证

尚未使用真实 X 应用和账号完成授权，尚未部署到远端 Cloudflare 或连接正式 LiveKit 项目。正式域名、OAuth 回调白名单、远端 R2 访问、LiveKit 签名 webhook 投递和跨公网 WebRTC/TURN 需要在部署后实测。桌面与移动视口均在 Chromium 检查，手机系统麦克风权限、锁屏和蓝牙音频仍需 iOS/Android 真机验收。
