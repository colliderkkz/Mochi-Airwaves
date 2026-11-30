# 本地预览与测试

## 无 X 凭据时体验

`npm run dev:test` 初始化 `.local/test-state` 并启动 <http://127.0.0.1:5179/>。另开终端执行 `npm run preview:admin` 或 `npm run preview:listener`，会打开带一小时本地会话的浏览器。脚本直接在测试数据库中生成会话。正式服务没有模拟登录 API。

已安装 Google Chrome 的 Windows 环境默认使用 Chrome。其他环境可执行 `npx playwright install chromium`，或设置 `CHROME_CHANNEL=chrome` 使用已安装的 Chrome。录音需要允许浏览器使用麦克风。

## 运行回归测试

1. 完成 `npm ci`，运行 `npm run dev:test`，保持测试站点运行。
2. 从 [LiveKit Server 官方发行版](https://github.com/livekit/livekit/releases) 取得适合系统的可执行文件，另开终端运行 `livekit-server --dev --bind 127.0.0.1 --node-ip 127.0.0.1`。测试默认连接 7880 端口，使用该服务的公开本地开发凭据。测试配置文件由脚本在本机生成。
3. 执行 `npm test`。浏览器使用虚拟麦克风，经真实的本地 WebRTC 服务发布和接收音轨。测试会在测试数据库留下历史场次和审核记录。不要用这一实例保存重要内容。
4. 执行 `npm run build` 检查 Worker 与静态资源构建。桌面和移动端测试截图在 `.local/desktop.png`、`.local/mobile.png`。

## 本次验证

七组自动测试均已在 Windows、Chromium、Cloudflare 本地模拟器和 LiveKit Server 1.13.11 上通过。

| 范围 | 实际检查 |
| --- | --- |
| OAuth | 模拟 X 的换码与用户资料响应，校验 PKCE、一次性 state、管理员数字 ID、Cookie 和注销 |
| 访客 | 首页登录提示、375px 无横向溢出、未登录 API 返回 401、非管理员返回 403、跨来源写入被拒绝 |
| 文字来信 | 匿名投递、采纳前回复隐藏、公开字段排除账号、采纳及撤回 |
| 语音 | 浏览器录制、试听、上传、审核前资源拒绝访问、Range 206、跨频道持续播放、短音频计数和撤回 |
| 播客 | 创建草稿、管理员预览、发布、编辑、并发播放去重、下架及删除 |
| 直播 | 主播发布麦克风，听众接收音轨；只打开页面不计听众；留言同步、置顶、指定回复、禁言、限制投稿、强制断开聊天连接后重连、结束和历史只读 |
| 会话 | 真实本地 API 登出后旧 Cookie 无法继续访问受保护内容 |

## 上线前待验证

尚未使用真实 X 应用和账号完成授权，尚未部署到远端 Cloudflare 或连接正式 LiveKit 项目。正式域名、OAuth 回调白名单、远端 R2 访问、LiveKit 签名 webhook 投递和跨公网 WebRTC/TURN 需要在部署后实测。桌面与移动视口均在 Chromium 检查，手机系统麦克风权限、锁屏和蓝牙音频仍需 iOS/Android 真机验收。
