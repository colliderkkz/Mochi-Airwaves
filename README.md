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

打开 <http://127.0.0.1:5173/>。管理员登录后从右上角昵称进入管理室，也可以打开 <http://127.0.0.1:5173/admin>。本地数据库保存在被 Git 忽略的 `.local/state`。离线测试媒体使用下文的试听站或回归站。

复制 `.dev.vars.example` 为 `.dev.vars`，填写下表后重新启动。浏览公开内容时可暂时留空。想先体验主播和听众的完整界面，可使用独立的[本地预览环境](docs/testing.md)。

| 配置 | 用途 |
| --- | --- |
| X_CLIENT_ID、X_CLIENT_SECRET | X OAuth 2.0 Web 应用凭据 |
| ADMIN_X_ID | 台主账号的数字 X ID |
| LIVEKIT_URL | LiveKit 的 WebSocket 地址，生产使用 wss |
| LIVEKIT_API_KEY、LIVEKIT_API_SECRET | 服务端签发音频房间凭证及验证回调 |
| SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY | 专属项目的 HTTPS 根地址和服务端 service_role JWT，仅由 Worker 使用 |
| X_LOGIN_VERIFIED、LIVEKIT_BUILD_VERIFIED | 各自完成计费核验后填 `yes`。未核验填 `no` |
| MOCHI_D1_ID | 生产 D1 的 UUID，部署时在终端设置 |

X 应用的回调地址须与访问域名一致，路径为 `/api/auth/callback`。本地默认使用 `http://127.0.0.1:5173/api/auth/callback`。生产环境使用 HTTPS。

## 逐页查看本轮设计

运行 `npm run dev:studio` 打开独立的[本地试听站](http://127.0.0.1:5180/)。另开终端执行 `npm run preview:listener` 或 `npm run preview:admin`，以听众或台主身份查看。试听站、回归测试和日常开发分别使用独立的数据目录。直播还需启动本地 LiveKit，步骤见测试记录。

[桌面与手机视口截图](docs/screenshots/README.md)覆盖收音机、播客、直播、文字投递、唱片机、管理室和空状态。第二轮视觉设计在 `design/night-receiver-v2` 分支，像素素材由 `scripts/draw-art.mjs` 生成。

## 完全免费的部署指南

本轮交付到本地分支。后台只读检查发现生产 D1 已存在，音频引用为 0。账号级订阅与支付方式列表均为空。正式上线前还须核对 Workers 套餐、外部账号及真实私有桶。免费额度会随服务商条款变化，下表于 2026-12-01 核查。

| 服务 | 套餐及主要额度 | 超额及扣费边界 |
| --- | --- | --- |
| Workers、静态资产与域名 | Workers Free 每账号每天 10 万动态请求、每次 10 ms CPU；静态资源请求免费，使用 workers.dev 自带 HTTPS | 动态请求受配额限制。检查账号确为 Free，不升级。限流绑定按机房近似计数。 [Workers](https://developers.cloudflare.com/workers/platform/pricing/) |
| D1 | Free 每天读 500 万行、写 10 万行，账号共 5 GB，单库 500 MB | 达日限停止查询，UTC 午夜重置；存储满影响写入。 [D1](https://developers.cloudflare.com/d1/platform/pricing/) |
| Studio SQLite Durable Object | Workers Free 每天 10 万请求、13,000 GB·s；存储每日读 500 万行、写 10 万行，账号共 5 GB | 达限相应操作失败。留言 WebSocket 使用休眠 API。 [DO](https://developers.cloudflare.com/durable-objects/platform/pricing/) |
| Supabase Storage | 专属 Free 组织月费 0；1 GB 文件，普通与缓存出站各 5 GB/月，免费单文件上限 50 MB；最多两个活跃免费项目，一周不活跃可能暂停 | Free 超额可先有宽限期，随后组织服务可能受限（402）。保持 Free，无附加付费项目。私有文件预算只计普通出站。 [定价](https://supabase.com/pricing) · [上传](https://supabase.com/docs/guides/storage/uploads/file-limits) · [超额](https://supabase.com/kb/faqs/platform/exceed-egress-quota) · [免费套餐费用](https://supabase.com/docs/guides/platform/cost-control) |
| LiveKit Cloud | Build 免费，每月 5,000 WebRTC 参与者分钟、50 GB 下行，默认并发 100；同一用户的免费项目共享额度 | 达免费额度后新请求失败。房间占用包含主播，须核对实际套餐、其他项目已用量、付款方式和账单。 [LiveKit](https://docs.livekit.io/deploy/admin/quotas-and-limits/) |
| X OAuth | 两个后端端点为 POST /2/oauth2/token 和 GET /2/users/me。官方 Pay-per-use 的普通 User Read 为 $0.010/资源；洋果子应用该端点的实际待遇待核 | 积分耗尽时通常阻断，也可能短暂负余额。自动充值依赖默认支付方式。无可验证免费身份读取时保持 X_LOGIN_VERIFIED=no。 [X 定价](https://docs.x.com/x-api/getting-started/pricing) |

### 配置与预检

1. 在 Cloudflare 控制台确认当前账号显示 Workers Free、支付方式为空，使用已有 mochi-airwaves D1 的 UUID 设置终端变量 `MOCHI_D1_ID`。保留每小时清理任务，使用免费的 workers.dev 地址。
2. 在 Supabase 新建洋果子独立 **Free** 组织及项目，保持无卡。若界面要求付款，停止。创建名为 `mochi-private` 的 **Private** bucket，可设文件上限 16 MiB。Storage 策略中不给 anon 或 authenticated 任何直接读写该桶的权限。项目应只存放本电台数据。将项目 URL 和 service_role JWT 保存在仓库外的私密环境文件中，禁止使用 VITE_ 前缀。
3. 真桶验收需额外准备同项目的 anon JWT 作为 `SUPABASE_ANON_KEY`。在获得账号及验收授权后运行 `node --env-file=<私密文件> scripts/verify-private-bucket.mjs`。脚本仅写入随机命名的 4 字节测试对象，检查匿名拒绝、HEAD、Range 和删除。通过后才准备用于正式站。
4. 在洋果子专属 X 应用控制台查对应客户端、回调、身份端点价格、Credits、Payments、自动充值及消费上限。仅在满足零费用条件时启用。登录会话保存在 D1，有效期 7 天，普通请求和重复点击已有会话的登录入口均复用它。花房审计不能证明本应用的费用。保留 X 登录方式。
5. 在 LiveKit 的洋果子项目核对 Build、Usage & limits、剩余分钟/下行及无卡状态，随后填写该项目的 WSS 地址与密钥。将 webhook 指向正式域名的 `/api/webhook/livekit`，X 回调为同域 `/api/auth/callback`。配置开关用于记录人工核验，服务商控制费用边界。
6. 执行 `npm run build` 和 `npx cf deploy --dry-run`，应看到 DB、STUDIO、API_LIMIT 和 ASSETS。新迁移 0005 添加容量、流量、封面引用和直播记录；上线前检查远端已应用的迁移（含 0004），备份 D1。**等待单独批准**后按顺序应用该库待执行的迁移，再通过 cf deploy 的 --secrets-file 选项发布。服务密钥只保存在 Worker secrets。
7. 在真实环境分别验收管理员与听众、游客、未审核及已撤回内容、拖动播放和 LiveKit webhook。Supabase 休眠后可在控制台恢复同一个项目，再次执行私有桶验收。

### 电台自己的限额

语音每段 90 秒、3 MiB，浏览器约 89 秒自动停止（16 kHz 单声道 WAV 的 90 秒约 2.88 MB）。播客每集 45 分钟、16 MiB；封面 512 KiB。每用户每小时可投稿 10 次、启动点播 120 次，每 30 秒可留言 12 条；每机房每来源 IP 约 300 次 API 请求/分钟。

D1 在上传前原子预留总共 750 MB 的空间，包含待审、封面及写入结果不明的对象。按 UTC 自然月为 GET 提前预留实际区间字节，共 4 GB，取消或失败的传输也占预留。HEAD 不占媒体流量。播放器默认不预载。听众撤回语音后立即解除媒体引用，每小时最多回收 10 个至少一小时前创建的无引用对象；已下架但可重新编辑的节目保留原件。旧 D1 封面继续可读。

每场直播从准备开播起最多 45 分钟，最多 1 位主播和 9 位听众。LiveKit 房间约束人数，Studio 闹钟到时关闭房间。每月按满房估算，预留预算 4,500 参与者分钟，结束时按房间实际时长重新记账。短连接、重复连接、服务商计费周期及其他项目用量会产生差异。达到站内限额暂停开播，仍可看节目单；最终硬上限以 Build 控制台为准。

[架构与数据](docs/architecture.md) · [测试、预览及上线验收](docs/testing.md)
