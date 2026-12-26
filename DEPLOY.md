# 把《忍界对决》发布到公网（异地联机）

现在的 [play.bat](play.bat) 会把服务器跑在你的电脑上，所以默认只有同一 Wi‑Fi 的设备能打开。要让外地朋友直接用浏览器访问，需要把同一个 `server.js` 部署到一台有**公网 HTTPS 地址**的机器上。

不需要修改游戏代码：服务器同时托管网页和 `/ws` WebSocket，页面在 `https://` 下会自动改用 `wss://`。部署完成后，所有人只需要打开**同一个公网网址**，不需要安装任何东西。

## 方案一：Render 免费 Web Service（最简单，无需服务器运维）

项目已经包含 [render.yaml](render.yaml) 和 [package.json](package.json)，Render 可以自动识别。

1. 把整个项目目录上传到一个自己的 GitHub 仓库（不要只上传 `index.html`，`server.js`、`js/`、`css/` 都要在仓库里）。
2. 登录 [Render](https://render.com/) → **New +** → **Blueprint** → 选择这个仓库。
3. Render 读取 `render.yaml` 后点击 **Apply**。它会创建一个 **Web Service**（不是 Static Site），启动命令是 `node server.js`，健康检查是 `/api/status`，完全不需要构建和 `npm install`。
4. 等状态变成 **Live**，记下类似下面的地址：

   ```text
   https://shinobi-clash-xxxx.onrender.com
   ```

5. 把该网址发给朋友。打开后直接点「联机对战」；一人创建房间，另一人用房号或邀请链接加入。手机用蜂窝数据、不同 Wi‑Fi、不同城市都可以。

也可以不用 Blueprint，手动点 **New + → Web Service**：连接仓库后 Runtime 选 Node，Build Command 留空，Start Command 填 `node server.js`，Instance Type 选 Free。

### 免费套餐要注意

- Render 免费 Web Service 在 **约 15 分钟没有任何入站 HTTP 请求或 WebSocket 消息**后会休眠。下一位访问者会先看到加载页，冷启动可能要等约一分钟；房间是内存数据，休眠或重启后会清空（没有活跃对局时才会休眠）。
- 正在进行的对局会持续收发 WebSocket 消息，不会在比赛中途因为空闲而休眠；但平台重启、重新部署仍会中断当前房间。
- 如果希望「随时点开都是秒开、不能休眠」，选付费常开套餐或下面的自有服务器。实际规则以 Render 当前官方套餐为准。
- 为保持输入同步，请只运行 **1 个实例**。多个实例各有独立内存，会互相找不到房间。

## 方案二：自己的 VPS / 云服务器（长期稳定常开）

需要一台有公网 IP 的 Linux 服务器，并开放安全组 / 防火墙的 TCP `80`（或 `443`）。已提供 [Dockerfile](Dockerfile)：

```bash
# 在项目目录内
docker build -t shinobi-clash .
docker run -d --name shinobi-clash --restart unless-stopped -p 80:3000 shinobi-clash
```

然后直接访问：

```text
http://你的服务器公网IP
```

在浏览器 `https://` 下游戏会自动用 `wss://`；如果先用 `http://公网IP`，则自动用 `ws://公网IP/ws`。

推荐绑定域名并启用 HTTPS，可以使用 Caddy 反向代理（自动申请证书并支持 WebSocket）：

```caddyfile
game.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

不用 Docker 也可以直接运行：服务器需要 Node.js 18+，在项目目录设置 `PORT` 后执行 `node server.js`；云平台通常会自动注入 `PORT`，无需写死。

## 方案三：临时公网体验（不购买服务器，电脑需一直开着）

如果只想先验证异地手机能否进入，可以让电脑上的服务器通过 Cloudflare Quick Tunnel 临时暴露：

1. 先在本机双击 `play-online-direct.bat`，保持服务器窗口打开。
2. 安装 Cloudflare 官方的 `cloudflared` 命令行工具，然后另开一个终端执行：

   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```

3. 命令会输出一个类似 `https://random-words.trycloudflare.com` 的临时 HTTPS 地址。把这个地址发给外地朋友即可跨网络访问。
4. 这个地址和你的电脑进程绑定：关闭窗口或重启电脑就失效，重新启动通常会得到新地址；它适合测试，不适合作为长期稳定的游戏入口。本项目不会自动下载或捆绑 `cloudflared`。

## 部署后的检查清单

1. 用部署平台提供域名访问 `/api/status`（例如 `https://你的域名/api/status`），应返回：

   ```json
   {"ok":true,"game":"shinobi-clash","rooms":0,"clients":0,"port":3000}
   ```

2. 打开游戏主菜单 →「联机对战」，大厅状态应显示「联机服务已连接，可以创建或加入房间」。
3. 两台**不在同一网络**的设备各打开公网网址：一台创建房间，把 5 位房号或邀请链接发给另一台；或者用手机蜂窝数据直接打开邀请链接验证。
4. 在浏览器控制台可查看 `__game.net.socketUrl`：HTTPS 部署时它应是 `wss://你的域名/ws`。

## 说明与限制

- **网页托管**：必须选择能运行 Node.js 进程 / 容器的服务，不能只放到普通静态网站空间（如普通 GitHub Pages），因为联机需要 WebSocket 服务器。
- **房间状态**：房间保存在该服务器进程内存中；服务器重启或休眠后房间失效。当前版本没有账号系统、公开匹配大厅、断线重连或跨实例房间同步。
- **部署账号与域名**：这些需要你本人登录并授权托管平台，或准备自己的服务器与域名。项目文件已经准备好；这一步他人无法在不使用你的账号的情况下替你完成。
- **隐私安全**：房间号是进入房间的唯一凭证；游戏不要求登录，也不收集账号、手机号或聊天内容。服务器转发的内容仅为房间控制和按键位掩码。
