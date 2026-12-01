# 电台实现

## 页面与存储

Vite 构建浏览器端 ES 模块，站内导航只替换页面内容。一个常驻 audio 元素负责播客、语音、投稿试听和直播收听。四个频道共享导航、播放器和视觉组件。原创像素资源在 public/art，全部由 scripts/draw-art.mjs 用同一色板绘制；收音机指针、指示灯、LCD、唱片帧、唱臂和磁带轮由 player.js 按真实播放状态驱动，像素尺寸统一由 CSS 变量 --px 控制。站名、简介和公告从 D1 读取，默认值在首次迁移中设置。播客可配置 HTTPS 封面地址，未设置时使用内置磁带插画。

Workers 提供同源 API。D1 保存 users、sessions、oauth、settings、items、tickets、plays、limits、shows、messages 和 audience。items 的 kind 区分文字、语音和节目。文字与语音使用 pending、accepted、rejected、withdrawn，节目从 draft 开始。公开列表只读取 accepted，并在 SQL 中投影公开字段。删除项目会连同其计数一起删除。

会话使用随机令牌，D1 只存摘要。登录沿用 Flower Shop 的 S256 PKCE、state Cookie 和 X 用户资料读取方式，每次回调原子消费一次 state。两个项目使用独立账号表、Cookie 名和会话。修改操作检查请求来源，账号角色在每次请求中从服务端配置判断。

音频在 Supabase Free 私有桶中按随机键保存，读取时再次检查身份及内容状态，再解析单段 Range。上传时限制整个表单大小、解析文件内容并验证格式与时长。支持 WAV、MP3、FLAC 和 Ogg，最终解码能力取决于浏览器。浏览器录音在设备上转换为单声道 PCM WAV。语音上限 90 秒和 3 MiB，播客为 45 分钟和 16 MiB。每个账号每小时至多提交 10 次。文件限制与播放策略集中在 src/common.js。

## 播放计数

开始播放时领取一次性凭证，音频请求标记媒体已读取。浏览器只累计实际推进的播放时间，跳过拖动产生的跳跃。默认听满 15 秒计一次，短音频听满时长的 80% 即可。服务端同时检查经过时间、媒体请求记录和凭证所属账号。按账号和音频在滚动 30 分钟内去重，计数的条件插入在数据库内原子执行。后台独立听众统计有效点播账号数。客户端信号有伪造可能，计数适合作为个人电台的收听趋势。

## 音频直播

选用 LiveKit WebRTC。主播使用麦克风发布音轨，签名仅允许麦克风来源；听众只获得订阅权限。主播建立音轨后，Worker 通过房间服务确认音轨存在，再将场次标记为直播中。结束直播会关闭媒体房间。配置签名 webhook 后，主播离开或房间结束也会收场。每次开播使用新的房间标识。

对个人站，LiveKit Cloud 可省去媒体服务器、TURN 与网络运维。自行部署 LiveKit 也兼容同一套传输代码。费用取决于实际连接时长和下行流量。这里选择托管 WebRTC 是为了直接从浏览器开播、降低实时交流延迟，并让权限和媒体加入同步生效。Icecast 也能分发音频，但这个项目还需要浏览器推流入口与受保护的收听地址。

参考 [LiveKit 发布麦克风](https://docs.livekit.io/transport/media/publish/)、[加入与房间授权](https://docs.livekit.io/frontends/reference/tokens-grants/)、[订阅音轨](https://docs.livekit.io/transport/media/subscribe/)。

每场直播一个 Durable Object，通过可休眠 WebSocket 通知页面重新读取留言。聊天写入经 Worker 验证当前会话、开播状态和禁言状态；历史场次只读。断线客户端重新连接并拉取记录。实时听众按账号去重，收到并播放音轨后发送心跳，暂停时移出；突然断线最多滞后约 32 秒。累计人数按每场独立账号相加，峰值保存在 shows。听众数同样依赖播放器心跳。

## 维护与迭代

前台按 ui、app、player、equipment、record、chat、admin 分工。equipment 组装房间、收音机和唱片机，player 根据常驻 audio 元素与 LiveKit 连接事件驱动这些设备，直播频谱只在实际收到声音时逐帧更新。直播间与后台共用 WebSocket 人数更新，定期重新读取过期的听众心跳。访客只能查询公开节目资料、已采纳投稿与当前人数；受保护的音频、聊天、投稿及管理操作保留服务端授权。后端入口在 worker，认证、内容访问和直播分别在 auth、items、live。数据库变更应追加迁移，并先在独立测试状态目录运行。上线后可优先完善移动 Safari 真机录音验收、长列表分页和旧限流记录的定期清理。
