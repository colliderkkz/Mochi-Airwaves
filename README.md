# 洋果子电波回收站 · Mochi Airwaves

一座深夜私人电台。台主可以发布播客、发布 X Spaces 直播入口、回复文字来信和语音投稿。访客可以浏览频道、节目资料及已采纳的来信。站内收听音频和投稿使用 X 登录。

点击昵称进入「我的投稿」，可查看审核状态、台主回复或撤回文字和语音投稿。撤回后该条投稿不能再次公开。已发布的节目、公开来信和语音支持单条链接（点击节目标题或来信日期打开）；播客频道提供 `/api/feed.xml` 节目更新订阅，收听音频需要登录。管理室可为节目上传 512 KiB 以内的 PNG 或 JPEG 封面。

首页「频道表」只展示台主挑选的已发布节目，按发布日期从新到旧排列。在管理室的「播客」列表点「选入首页」或「移出首页」即可调整。下架的节目会自动隐藏。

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
| MOCHI_D1_ID | 生产 D1 的 UUID，部署时在终端设置 |

X 应用的回调地址须与访问域名一致，路径为 `/api/auth/callback`。本地默认使用 `http://127.0.0.1:5173/api/auth/callback`。生产环境使用 HTTPS。

## 逐页查看本轮设计

运行 `npm run dev:studio` 打开独立的[本地试听站](http://127.0.0.1:5180/)。另开终端执行 `npm run preview:listener` 或 `npm run preview:admin`，以听众或台主身份查看。试听站、回归测试和日常开发分别使用独立的数据目录。

[桌面与手机视口截图](docs/screenshots/README.md)覆盖收音机、播客、电波档案、文字投递、唱片机、管理室和空状态。第二轮视觉设计在 `design/night-receiver-v2` 分支，像素素材由 `scripts/draw-art.mjs` 生成。

## 完全免费的部署指南

本轮交付到本地分支。后台只读检查发现生产 D1 已存在，音频引用为 0。账号级订阅与支付方式列表均为空。正式上线前还须核对 Workers 套餐、外部账号及真实私有桶。免费额度会随服务商条款变化，下表于 2026-12-01 核查。

| 服务 | 套餐及主要额度 | 超额及扣费边界 |
| --- | --- | --- |
| Workers、静态资产与域名 | Workers Free 每账号每天 10 万动态请求、每次 10 ms CPU；静态资源请求免费，使用 workers.dev 自带 HTTPS | 动态请求受配额限制。检查账号确为 Free，不升级。限流绑定按机房近似计数。 [Workers](https://developers.cloudflare.com/workers/platform/pricing/) |
| D1 | Free 每天读 500 万行、写 10 万行，账号共 5 GB，单库 500 MB | 达日限停止查询，UTC 午夜重置；存储满影响写入。 [D1](https://developers.cloudflare.com/d1/platform/pricing/) |
| Supabase Storage | 专属 Free 组织月费 0；1 GB 文件，普通与缓存出站各 5 GB/月，免费单文件上限 50 MB；最多两个活跃免费项目，一周不活跃可能暂停 | Free 超额可先有宽限期，随后组织服务可能受限（402）。保持 Free，无附加付费项目。私有文件预算只计普通出站。 [定价](https://supabase.com/pricing) · [上传](https://supabase.com/docs/guides/storage/uploads/file-limits) · [超额](https://supabase.com/kb/faqs/platform/exceed-egress-quota) · [免费套餐费用](https://supabase.com/docs/guides/platform/cost-control) |
| X OAuth | 两个后端端点为 POST /2/oauth2/token 和 GET /2/users/me。官方 Pay-per-use 的普通 User Read 为 $0.010/资源；洋果子应用该端点的实际待遇待核 | 积分耗尽时通常阻断，也可能短暂负余额。自动充值依赖默认支付方式。无可验证免费身份读取时保持 X_LOGIN_VERIFIED=no。 [X 定价](https://docs.x.com/x-api/getting-started/pricing) |

### 配置与预检

1. 在 Cloudflare 控制台确认当前账号显示 Workers Free、支付方式为空，使用已有 mochi-airwaves D1 的 UUID 设置终端变量 `MOCHI_D1_ID`。保留每小时清理任务，使用免费的 workers.dev 地址。
2. 在 Supabase 新建洋果子独立 **Free** 组织及项目，保持无卡。若界面要求付款，停止。创建名为 `mochi-private` 的 **Private** bucket，可设文件上限 16 MiB。Storage 策略中不给 anon 或 authenticated 任何直接读写该桶的权限。项目应只存放本电台数据。将项目 URL 和 service_role JWT 保存在仓库外的私密环境文件中，禁止使用 VITE_ 前缀。
3. 真桶验收需额外准备同项目的 anon JWT 作为 `SUPABASE_ANON_KEY`。在获得账号及验收授权后运行 `node --env-file=<私密文件> scripts/verify-private-bucket.mjs`。脚本仅写入随机命名的 4 字节测试对象，检查匿名拒绝、HEAD、Range 和删除。通过后才准备用于正式站。
4. 在洋果子专属 X 应用控制台查对应客户端、回调、身份端点价格、Credits、Payments、自动充值及消费上限。仅在满足零费用条件时启用。登录会话保存在 D1，有效期 7 天，普通请求和重复点击已有会话的登录入口均复用它。花房审计不能证明本应用的费用。保留 X 登录方式。
5. 执行 `npm run build` 和 `npx cf deploy --dry-run`，应看到 DB、API_LIMIT 和 ASSETS。新迁移 0005 添加容量、流量、封面引用记录，0006 给原有场次增加外链、预计结束、回放和公开状态，0007 增加首页选播标记；上线前检查远端已应用的迁移（含 0004），备份 D1。**等待单独批准**后按顺序应用该库待执行的迁移，再通过 cf deploy 的 --secrets-file 选项发布。服务密钥只保存在 Worker secrets。
6. 在真实环境分别验收管理员与听众、游客、未审核及已撤回内容、拖动播放、X 登录回调和外链。Supabase 休眠后可在控制台恢复同一个项目，再次执行私有桶验收。

### 电台自己的限额

语音每段 90 秒、3 MiB，浏览器约 89 秒自动停止（16 kHz 单声道 WAV 的 90 秒约 2.88 MB）。播客每集 45 分钟、16 MiB；封面 512 KiB。每用户每小时可投稿 10 次、启动点播 120 次；每机房每来源 IP 约 300 次 API 请求/分钟。

D1 在上传前原子预留总共 750 MB 的空间，包含待审、封面及写入结果不明的对象。按 UTC 自然月为 GET 提前预留实际区间字节，共 4 GB，取消或失败的传输也占预留。HEAD 不占媒体流量。播放器默认不预载。听众撤回语音后立即解除媒体引用，每小时最多回收 10 个至少一小时前创建的无引用对象；已下架但可重新编辑的节目保留原件。旧 D1 封面继续可读。

## X Spaces 与电波档案

在管理室的「直播管理」填写标题、简介和 X Space 链接，按需设置预计结束时间。发布后首页收音机亮灯，访客点「前往 X Space 收听」会打开新的标签页。已打开的首页随站内状态更新显示编辑和结束操作。外链只接受 x.com 或 twitter.com 的 HTTPS /i/spaces/ 地址；站点不向平台查询直播或回放状态。

手动结束或到期后，场次进入后台档案。勾选公开后，访客可从首页「往期直播」查看。回放需由台主确认可用并填写；失效时清空链接再保存。旧场次完整保留，初始仅台主可见。旧 /live 链接返回首页。

[架构与数据](docs/architecture.md) · [测试、预览及上线验收](docs/testing.md)
