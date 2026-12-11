# 正式站部署与 X 登录

生产地址为 <https://airwaves.ocha.im>。2026-12-11 已完成真实 X 登录验收，认证实现冻结于 `579a3c0`。以下时间除标注 UTC 外均为北京时间。

## 已验收的生产配置

| 项目 | 配置 |
| --- | --- |
| 域名与 HTTPS | Cloudflare 的 `ocha.im` 区域将自定义域名 `airwaves.ocha.im` 绑定到 Worker `mochi-airwaves`。Universal SSL 证书生效，浏览器已通过 TLS 1.3 访问。 |
| 计算与数据 | Workers Free 提供前端静态资源与 API。`DB` 绑定现有生产 D1 `mochi-airwaves`，`API_LIMIT` 配置为每 60 秒 300 次。已关闭 workers.dev 和预览地址。 |
| X 应用 | Bloom Cottage 开发者账户下独立的 **Mochi Airwaves** App。花圃使用自己的 App 和凭据。洋果子创建时选择 Pay Per Use，未绑卡或充值。 |
| X 用户认证设置 | 在 Mochi Airwaves 的 User authentication settings 中选择 Web App（Confidential Client）。Website URL 填 `https://airwaves.ocha.im`，Callback URL 填 `https://airwaves.ocha.im/api/auth/callback`，末尾无斜杠。 |
| 授权范围 | `tweet.read users.read`。生产使用 OAuth 2.0 Client ID 与 Client Secret。 |

### 环境变量与绑定

| 名称 | 设置位置与用途 |
| --- | --- |
| `X_CLIENT_ID`、`X_CLIENT_SECRET` | Worker Secrets。取自 Mochi Airwaves 的 OAuth 2.0 客户端。 |
| `X_LOGIN_VERIFIED` | Worker Secret。已验证配置为 `yes`；设为 `no` 后停止新授权，已有电台会话可继续使用至退出或过期。 |
| `ADMIN_X_ID` | 可选 Worker Secret。按数字 X 用户 ID 授予台主权限。 |
| `MOCHI_D1_ID` | 可选部署环境变量。默认绑定配置中已有的生产库。 |
| `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY` | 私有媒体使用的 Worker Secrets，独立于 X 登录。服务端密钥仅交给 Worker。 |

在 Cloudflare 控制台打开 **Workers & Pages → mochi-airwaves → Settings → Variables and Secrets** 管理凭据。交接和排障只记录名称、状态和时间。完整回调请求、Cookie、授权码、令牌及密钥值均须保密。

## 发布流程

1. 从已审核提交的干净检出发布。核对 `cloudflare.config.ts` 的 Worker 名、自定义域名、静态资源和 D1 绑定。安装锁文件中的依赖并运行认证与存储回归。
2. 使用项目锁定的 cf CLI 预检构建。检查输出中的 Worker、域名及已有资源，再按项目所有者授权执行生产部署。

   ```sh
   npm ci
   node --test tests/auth.test.js tests/storage.test.js
   npm run deploy -- --dry-run --no-provision
   ```

3. 正式发布命令为 `npm run deploy -- --no-provision`。数据库迁移单独审批。2026-12-10 在备份现有 D1 并核对恢复点后，生产已执行 0005–0007。后续发布先检查待执行迁移。
4. 打开正式站，检查证书、页面引用的静态资源及 `GET /api/station`。游客应能读取公开频道。X Spaces 使用管理员维护的外链，无需部署 WebSocket 房间。私有媒体另做真桶验收。

## 一次真实登录经过哪些接口

1. 浏览器访问 `/api/auth/login`。Worker 根据当前请求的 origin 构造回调地址，生成随机 state 和 PKCE verifier，在 D1 保存 10 分钟，并设置 `mochi_state` Cookie。浏览器携带 S256 challenge 前往 `https://x.com/i/oauth2/authorize`。
2. X 回调正式站后，Worker 比对 Cookie 中的 state，并一次性取出未过期的 verifier。在服务端以客户端 Basic 认证向 `POST https://api.x.com/2/oauth2/token` 换码，用用户令牌调用一次 `GET https://api.x.com/2/users/me?user.fields=profile_image_url`。
3. Worker 将数字 ID、用户名、显示名和头像地址写入 D1，保存电台会话令牌的 SHA-256 摘要，返回 `/#x-login=ok`。`mochi_sid` 有效期七天，两个 Cookie 都使用 `HttpOnly; Secure; SameSite=Lax`。刷新和重开从电台会话恢复身份，无需再次读取 X。
4. 同源 `POST /api/auth/logout` 删除 D1 会话并清除 Cookie。此后 `/api/station` 返回的 `user` 应为 `null`。

## 真实登录与费用记录 · 2026-12-11

| 检查 | 生产结果 |
| --- | --- |
| 身份与会话 | 两次真实登录获得一致的数字 ID、用户名和头像，已与 X 个人资料交叉核对。刷新、关闭站点标签再打开均保持登录。退出后站点返回游客状态，再次授权成功。 |
| 洋果子 App 的 Analytics | 筛选 **Mochi Airwaves**、`GET /2/users/me`。两次请求均为 HTTP 200，北京时间 00:28:07 与 00:34:18（12 月 10 日 UTC 16:28:07 与 16:34:18）。待汇总从 1 次更新为 2 次后，**Billable 为 0**。 |
| 验收时账户状态 | 余额为零、无支付方式，自动充值不可用。费用结论依据上行已入统计的请求，适用范围为当次 App、端点和授权方式。 |

复核时进入 [X Developer Console](https://console.x.com/) 的 Analytics，选择洋果子 App、覆盖登录时刻的 UTC 日期和对应端点。等请求数追上实际登录次数，再读取 Billable。若出现计费，或套餐、条款变化导致零费用条件无法确认，立即将洋果子 Worker 的 `X_LOGIN_VERIFIED` 设为 `no`，通过游客访问 `/api/station` 核对 `loginReady` 为 `false`。保留公开频道、有效会话和用户数据。

## 按现象排障

| 现象 | 检查方式 |
| --- | --- |
| 站点不可达或证书错误 | 检查 Worker 的自定义域名绑定、对应 DNS 记录和证书状态。恢复正式 HTTPS 后再发起授权。 |
| 登录入口关闭或返回 `unavailable` | 核对洋果子 Worker 的三个 X Secret 名称及费用核验状态。只有核验仍有效时才开启新授权。 |
| X 拒绝回调地址 | 对照上表逐字检查协议、主机、路径及末尾斜杠。入口与回调应在同一个正式域名；回调由 Worker 按请求生成。 |
| `expired` 或 `cancelled` | 前者检查同一浏览器是否保留 `mochi_state`、是否超出十分钟、是否重复使用回调或并行发起登录。后者表示用户取消授权。需要重试时从正式站重新发起。 |
| `failed` | 核对机密客户端类型、Scopes、客户端凭据所属 App 及回调地址。按登录时间对照 App 的请求状态，并检查 D1 写入是否成功。避免记录请求头或回调参数。 |
| 已授权但刷新后成为游客 | 在正式域名核对会话 Cookie 的属性及有效期、`/api/station` 的用户状态、生产 D1 会话绑定。退出后再核对旧会话已失效。 |

后续 UI/UX 调整独立提交。生产媒体使用洋果子专属 Supabase Free 项目的 `mochi-private` 私有桶；上线前用 `scripts/verify-private-bucket.mjs` 检查匿名读取被拒、服务端 HEAD、Range 和测试对象删除，再验证站内会话和审核权限。脚本另需仅供验收的 `SUPABASE_ANON_KEY`。本次 X 验收不包含真桶结果。
