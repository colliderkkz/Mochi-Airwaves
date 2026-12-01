# 洋果子电波回收站 · Mochi Airwaves

一座深夜私人电台。台主可以发布播客、打开麦克风直播、回复文字来信和语音投稿。访客可以浏览频道、节目资料及已采纳的来信。收听音频、投稿和参与直播留言使用 X 登录。

点击昵称进入「我的投稿」，可查看审核状态、台主回复或撤回文字和语音投稿。撤回后该条投稿不能再次公开。已发布的节目、公开来信和语音支持单条链接；播客频道提供 `/api/feed.xml` 节目更新订阅，收听音频需要登录。管理室可为节目上传 512 KiB 以内的 PNG 或 JPEG 封面。

## 本地启动

建议使用 Node.js 24.22 或更高的 24.x 版本。进入项目目录后运行：

```sh
npm ci
npm run db:local
npm run dev
```

打开 <http://127.0.0.1:5173/>。管理员登录后从右上角昵称进入管理室，也可以打开 <http://127.0.0.1:5173/admin>。本地数据库和媒体保存在被 Git 忽略的 `.local/state`。

复制 `.dev.vars.example` 为 `.dev.vars`，填写下表后重新启动。浏览公开内容时可暂时留空。想先体验主播和听众的完整界面，可使用独立的[本地预览环境](docs/testing.md)。

| 配置 | 用途 |
| --- | --- |
| X_CLIENT_ID、X_CLIENT_SECRET | X OAuth 2.0 Web 应用凭据 |
| ADMIN_X_ID | 台主账号的数字 X ID |
| LIVEKIT_URL | LiveKit 的 WebSocket 地址，生产使用 wss |
| LIVEKIT_API_KEY、LIVEKIT_API_SECRET | 服务端签发音频房间凭证及验证回调 |
| MOCHI_D1_ID | 生产 D1 的 UUID，部署时在终端设置 |

X 应用的回调地址须与访问域名一致，路径为 `/api/auth/callback`。本地默认使用 `http://127.0.0.1:5173/api/auth/callback`。生产环境使用 HTTPS。

## 逐页查看本轮设计

运行 `npm run dev:studio` 打开独立的[本地试听站](http://127.0.0.1:5180/)。另开终端执行 `npm run preview:listener` 或 `npm run preview:admin`，以听众或台主身份查看。试听站、回归测试和日常开发分别使用独立的数据目录。直播还需启动本地 LiveKit，步骤见测试记录。

[桌面与手机视口截图](docs/screenshots/README.md)覆盖收音机、播客、直播、文字投递、唱片机、管理室和空状态。第二轮视觉设计在 `design/night-receiver-v2` 分支，像素素材由 `scripts/draw-art.mjs` 生成。

## 部署

1. 在 Cloudflare 账号开通 Workers、D1、R2，经 `npx cf auth login` 登录并确认目标账号。
2. 运行 `npx cf d1 create --name mochi-airwaves`、`npx cf r2 buckets create --name mochi-airwaves-private`。保持桶私有。
3. 将 D1 UUID 放入环境变量 `MOCHI_D1_ID`。PowerShell 使用 `$env:MOCHI_D1_ID="实际的 UUID"`，然后执行 `npx cf d1 migrations apply $env:MOCHI_D1_ID`（macOS/Linux 使用 `$MOCHI_D1_ID`）。
4. 准备 X 应用与 LiveKit 项目，将上表的六项运行时配置保存到仓库外的 dotenv 文件。运行 `npm run build`，再运行 `npx cf deploy --secrets-file <文件路径>`。项目配置会绑定 D1、R2 和直播留言的 Durable Object。
5. 在 X 登记正式回调地址，在 LiveKit 设置 webhook 为 `https://你的电台域名/api/webhook/livekit`，使用同一项目的签名密钥。用台主与听众账号各走一次登录、投稿和直播。

[架构与数据](docs/architecture.md) · [测试、预览及上线验收](docs/testing.md)
