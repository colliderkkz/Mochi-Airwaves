# 洋果子电波回收站

本仓库使用 cloudflare.config.ts，通过项目锁定的 cf CLI 操作 Cloudflare。有 Wrangler 配置的项目才使用 Wrangler。

## 零成本运营

- 仅使用 Workers Free、D1 Free、SQLite Durable Objects、静态资源和 workers.dev HTTPS。保留现有生产 D1。禁止开通 R2、Workers Paid、付费试用、绑卡、购买额度或自动充值。
- 媒体使用洋果子独立 Supabase Free 组织的私有桶。读取须经过 Worker 的会话与审核判断。禁止给浏览器服务密钥、长期签名链接或匿名桶策略。
- 仅在洋果子专属账号的计费规则、支付方式与额度核实后接入 X OAuth 和 LiveKit Build。不得复用其他项目密钥。X 无法确认零费用时保留本地会话，关闭新授权。
- 超额时停止相关操作，保留可用频道。账单为零、预算邮件、D1 计数和每用户限流均不能保证服务商免收费用。套餐或条款变化后重新核验。
- 本地回归只用回环服务和本地 D1。云验收、生产迁移和正式部署分别取得项目所有者授权。不要把密钥写入仓库、日志或笔记。
