# 边境线游戏站

这是一个无构建步骤的中文静态游戏下载网站。直接用浏览器打开 `index.html` 即可预览；试玩链接指向上一级目录的游戏页面，下载链接指向当前的 Windows 安装程序和免安装压缩包。

当前正式发行版为 [v1.0.0](https://github.com/Dongyd821/borderline-game-site/releases/tag/v1.0.0)。游戏支持离线单人游玩。GitHub Pages 是静态托管，不提供账号或实时对战；公网账号与真人匹配需要部署根目录中的 Cloudflare Worker。完成部署后，使用 Cloudflare Worker 的 HTTPS 游戏网址注册、登录和对战。

## 部署 Cloudflare 账号与对战服务

仓库根目录包含 Cloudflare Worker、D1 数据库迁移和 Durable Object 对局引擎。部署后的 Worker 同时托管游戏静态文件和同源 `/api/*`、`/ws` 服务。GitHub Pages 仍可作为下载/宣传入口，但账号和联机功能必须在 Worker 网址中使用。

1. 安装 Node.js 20 或更高版本，并准备 Cloudflare 账号。登录命令为 `npx wrangler@4 login`。
2. 在仓库根目录运行 `npx wrangler@4 d1 create borderline-game`。将命令返回的数据库 ID 填入根目录 `wrangler.jsonc` 的 `d1_databases[0].database_id`，不要保留 `REPLACE_WITH_D1_DATABASE_ID`。
3. 运行 `npx wrangler@4 d1 migrations apply borderline-game --remote`，创建账号和会话表。
4. 将 `borderline.com.cn` 添加到 Cloudflare。把 Cloudflare 分配的两个名称服务器填到阿里云域名 DNS 修改页；切换前确认现有邮件或其他 DNS 记录已在 Cloudflare 配好。
5. 确认 Cloudflare 区域状态为 Active 后，运行 `npx wrangler@4 deploy`。Worker 会绑定到 `game.borderline.com.cn` 并自动配置 DNS/HTTPS。
6. 打开 `https://game.borderline.com.cn`；注册、登录和联机大厅均在此同源运行。若用户从 GitHub Pages 进入，在联机大厅展开“连接 Cloudflare 联机服务器”，粘贴此网址并打开。

用户密码使用带独立随机盐的 PBKDF2-SHA-256 哈希存储；登录态使用 30 天 HttpOnly、Secure、SameSite Cookie，写请求校验同源及 CSRF token；每个 IP 每 15 分钟最多尝试 30 次、每个 IP/账号组合最多 10 次。账号数据保存在 D1；匹配队列和对局状态保存在 Durable Object。微信/Facebook 登录未配置，不会显示为可用。

部署前可运行 `node --test worker/*.test.mjs` 验证认证路由和服务端对局逻辑。Cloudflare 账号、D1 ID 和 Worker 域名属于部署者配置，当前仓库无法代替账号持有人完成这些步骤。

## 本地预览

保持下面这些文件的相对位置不变，再打开 `边境线游戏站/index.html`：

```text
仓库根目录/
├── index.html
├── 边境线-安装程序.exe
├── 边境线-免安装版.zip
├── 边境线-安装说明.md
└── 边境线游戏站/
    ├── index.html
    ├── README.md
    └── images/
        ├── 01-borderline-frontline.png
        ├── 02-six-battlefields.png
        ├── 03-combined-arms.png
        └── 04-eight-factions.png
```

首页宣传区使用本地图片轮播，支持自动播放、手动切换、键盘方向键和触屏滑动。宣传内容与游戏一致：六种地图、五倍战区、八国阵营，以及海陆空联合编队、防空、运输与救援。

## 免费发布到 GitHub Pages

1. 将网站目录、根目录的 `index.html`、`边境线-安装程序.exe`、`边境线-免安装版.zip` 和安装说明一并放进一个公开 GitHub 仓库。安装程序和 ZIP 需要留在网站目录的上一级，且不要改名，否则下载链接会失效。
2. 在仓库 **Settings → Pages** 中选择从分支发布，并选择仓库根目录作为发布源。
3. 发布完成后访问 `https://<用户名>.github.io/<仓库名>/边境线游戏站/`。试玩入口和下载链接会从同一站点的上一级路径读取游戏文件。

Windows 安装程序适用于 Windows 10/11，需要 Microsoft Edge 或 Google Chrome，并支持 WebGL。安装程序未使用代码签名证书，Windows 可能提示“发布者未知”；免安装版请完整解压并保留 `assets` 文件夹。

## 配置共享评论区（Giscus）

评论区默认未启用，不会虚构仓库或分类配置，也不会显示虚假的提交成功状态。

1. 确认 GitHub 仓库为公开仓库，在仓库 **Settings → General → Features** 中启用 **Discussions**，并创建一个供评论使用的 Discussion 分类。
2. 打开 [giscus.app](https://giscus.app/zh-CN)，填写公开仓库和 Discussion 分类，按页面提示安装/启用 Giscus 应用，然后复制生成的 `data-repo`、`data-repo-id`、`data-category` 和 `data-category-id`。
3. 编辑 `index.html` 底部脚本中的 `config` 对象，将四个空字符串分别替换为上述值。只使用 giscus.app 为你的仓库生成的实际值。
4. 重新发布网站。评论者需要 GitHub 账号；讨论内容保存在对应仓库的 GitHub Discussions 中。

本站是静态页面，不自带服务器端评论或账号系统。未配置 Giscus 时，页面会明确提示评论区尚未启用。
