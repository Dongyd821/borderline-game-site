# 边境线游戏站

这是一个无构建步骤的中文静态游戏下载网站。直接用浏览器打开 `index.html` 即可预览；试玩链接指向上一级目录的游戏页面，下载链接指向当前的 Windows 安装程序和免安装压缩包。

当前正式发行版为 [v1.0.0](https://github.com/Dongyd821/borderline-game-site/releases/tag/v1.0.0)。游戏支持离线单人游玩；公网注册和真人匹配需要运营者另行部署 Node.js 后端。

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
