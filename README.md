# 洋果子电波回收站 · Mochi Airwaves

一座深夜私人电台。台主可以发布播客、发布 X Spaces 直播入口、回复文字来信和语音投稿。访客可以浏览频道、节目资料及已采纳的来信。站内收听音频和投稿使用 X 登录。

点击昵称进入「我的投稿」，可查看审核状态、台主回复或撤回文字和语音投稿。撤回后该条投稿不能再次公开。已发布的节目、公开来信和语音支持单条链接（点击节目标题或来信日期打开）；播客频道提供 `/api/feed.xml` 节目更新订阅，收听音频需要登录。管理室可为节目上传 512 KiB 以内的 PNG 或 JPEG 封面。

首页「频道表」只展示台主挑选的已发布节目，按发布日期从新到旧排列。在管理室的「播客」列表点「选入首页」或「移出首页」即可调整。下架的节目会自动隐藏。

正式站的域名、Worker Secrets、发布步骤和 X 计费实测见[生产部署与 X 登录](docs/production.md)。

## 本地启动

建议使用 Node.js 24.22 或更高的 24.x 版本。进入项目目录后运行：

```sh
npm ci
npm run db:local
npm run dev
```

打开 <http://127.0.0.1:5173/>。管理员登录后点击右上角「管理室」进入，也可以打开 <http://127.0.0.1:5173/admin>。本地数据库保存在被 Git 忽略的 `.local/state`。离线测试媒体使用下文的试听站或回归站。

复制 `.dev.vars.example` 为 `.dev.vars`，填写下表后重新启动。浏览公开内容时可暂时留空。想先体验主播和听众的完整界面，可使用独立的[本地预览环境](docs/testing.md)。

| 配置 | 用途 |
| --- | --- |
| X_CLIENT_ID、X_CLIENT_SECRET | X OAuth 2.0 Web 应用凭据 |
| ADMIN_X_ID | 台主账号的数字 X ID |
| SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY | 专属项目的 HTTPS 根地址和服务端 service_role JWT，仅由 Worker 使用 |
| X_LOGIN_VERIFIED | 洋果子 X 应用完成计费核验后填 `yes`。未核验填 `no` |
| MOCHI_D1_ID | 默认绑定现有生产 D1。如需指定数据库，可在部署终端设置 UUID |

洋果子专属 X 应用完成零费用核验后，启用 OAuth 2.0，选择 Web App。Website URL 填 `https://airwaves.ocha.im`，Callback URL 填 `https://airwaves.ocha.im/api/auth/callback`。凭据只填写在服务端。

生产部署使用 `npm run deploy -- --no-provision`，绑定现有 D1。OAuth 依赖 `X_CLIENT_ID`、`X_CLIENT_SECRET` 和 `X_LOGIN_VERIFIED` 三项 Worker Secrets。管理员和私有媒体功能各自使用上表对应的 Worker Secrets。发现 X 身份读取计费时，将 `X_LOGIN_VERIFIED` 改为 `no` 即可关闭新授权。

开放授权后，游客可以在听众档案或 START 菜单选择「用 X 登录」。从写信、录音或我的投稿发起授权，成功后会回到对应页面。点击已登录的头像或昵称可查看 X 主页、投稿记录及退出登录。关闭新授权时，桌面隐藏登录入口，访客仍可浏览公开频道，已有电台会话在有效期内继续可用。

## 逐页查看本轮设计

运行 `npm run dev:studio` 打开独立的[本地试听站](http://127.0.0.1:5180/)。另开终端执行 `npm run preview:listener` 或 `npm run preview:admin`，以听众或台主身份查看。试听站、回归测试和日常开发分别使用独立的数据目录。

[桌面与手机视口截图](docs/screenshots/README.md)覆盖收音机、播客、电波档案、文字投递、唱片机、管理室和空状态。第二轮视觉设计在 `design/night-receiver-v2` 分支，像素素材由 `scripts/draw-art.mjs` 生成。


## X Spaces 与电波档案

在管理室的「直播管理」填写标题、简介和 X Space 链接，按需设置预计结束时间。发布后首页收音机亮灯，访客点「前往 X Space 收听」会打开新的标签页。已打开的首页随站内状态更新显示编辑和结束操作。外链只接受 x.com 或 twitter.com 的 HTTPS /i/spaces/ 地址；站点不向平台查询直播或回放状态。

手动结束或到期后，场次进入后台档案。勾选公开后，访客可从首页「往期直播」查看。回放需由台主确认可用并填写；失效时清空链接再保存。旧场次完整保留，初始仅台主可见。旧 /live 链接返回首页。

[架构与数据](docs/architecture.md) · [测试、预览及上线验收](docs/testing.md)
