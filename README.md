# 拾页 · Shelf

> 你的互联网，从这里开始。一个安静、顺手、可自托管的个人搜索与导航工作台。

![拾页 · Shelf 前台浅色模式](docs/images/preview-home-light.png)

| 深色模式 | 管理后台 |
| :---: | :---: |
| ![拾页 · Shelf 深色模式](docs/images/preview-home-dark.png) | ![拾页 · Shelf 管理后台](docs/images/preview-admin.png) |

## 你能用它做什么

- **聚合搜索 + 站内直达**：一键切换 Google、百度、Bing、GitHub 等搜索引擎；点右侧「站内」或按 `⌘K` / `Ctrl+K` 即可秒搜自己收藏的网站。
- **两级分类整理**：支持一级分类与二级子分类，首页按分组清晰呈现，支持卡片 / 列表视图、自定义列数与个人常用收藏。
- **柔和主题随心切换**：内置「精密靛蓝」「温润书纸」「精炼珊瑚」三套主题，均支持浅色与深色模式。
- **开箱即用的管理后台（`/admin`）**：轻松管理网站与分类、一键抓取网站高清图标、自定义站点名称与 Logo、开启搜索框上方实时天气挂件。
- **省心的数据维护**：后台一键下载备份、拖拽备份文件在线恢复，或输入密码清空重置，无需折腾命令行。

---

## 快速安装（Docker）

> 需要提前安装 Docker 与 Docker Compose。默认支持 `amd64` 与 `arm64`（树莓派、ARM NAS、普通服务器均可直接运行）。

### 方式一：使用官方镜像（推荐，2 分钟启动）

1. 新建一个文件夹，创建 `docker-compose.yml` 文件，粘贴以下内容并修改 `PASSWORD`（至少 12 位）和 `SHELF_PUBLIC_URL`：

```yaml
services:
  shelf:
    image: ghcr.io/nrjycyd/shelf:latest
    # 如需体验最新开发版，可将上方 latest 改为 edge
    container_name: shelf
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      # 浏览器实际访问的地址（不要带末尾斜杠），局域网可填 http://你的服务器IP:8080
      SHELF_PUBLIC_URL: http://localhost:8080
      # 管理员账号与密码（密码需 12–72 位，无默认密码）
      USERNAME: admin
      PASSWORD: 请替换成至少12位的密码
      TZ: Asia/Shanghai
    volumes:
      - ./data:/data
    read_only: true
    tmpfs:
      - /tmp:size=16m,mode=1777
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
    cap_add:
      - CHOWN
      - DAC_OVERRIDE
```

2. 在该文件夹下运行启动命令：

```sh
docker compose up -d
```

3. 打开浏览器访问：
   - **导航首页**：`http://localhost:8080/`（局域网访问请换成你的服务器 IP）
   - **管理后台**：`http://localhost:8080/admin`（使用上面设置的账号密码登录）

---

### 方式二：Unraid / NAS 图形界面安装

- **Unraid**：直接导入仓库中的模板文件 [deploy/unraid/my-shelf.xml](deploy/unraid/my-shelf.xml)，填入你的实际访问地址（`SHELF_PUBLIC_URL`）和管理员密码（`PASSWORD`）后应用即可。
- **群晖 / 飞牛 / 极空间 / 威联通等 NAS**：在 Docker 面板拉取镜像 `ghcr.io/nrjycyd/shelf:latest`（或 `:edge`），按以下核心参数配置即可：

| 配置项 | 填写内容 | 说明 |
| --- | --- | --- |
| 镜像 | `ghcr.io/nrjycyd/shelf:latest` | 正式稳定版；想要最新功能可用 `:edge` |
| 端口映射 | 宿主机任意端口 → 容器 `8080` | 例如 `8080:8080` 或 `6109:8080` |
| 目录挂载 | 宿主机本地目录 → 容器 `/data` | 保存所有网站、分类、设置和已上传图标（请勿挂载到 SMB/NFS 网络共享盘） |
| `USERNAME` | `admin` | 管理员登录账号 |
| `PASSWORD` | 至少 12 位密码 | 管理员登录密码，无默认密码 |
| `SHELF_PUBLIC_URL` | 实际访问地址 | 如 `http://192.168.1.10:8080` 或 `https://nav.example.com`，**不要带末尾 `/`** |

---

### 方式三：从源码构建运行

如果你想拉取代码在本地自行构建镜像：

```sh
git clone https://github.com/nrjycyd/shelf.git
cd shelf
cp .env.example .env
# 编辑 .env，填写 PASSWORD（至少 12 位）和 SHELF_PUBLIC_URL
docker compose up -d --build
```

> Windows PowerShell 请使用 `Copy-Item .env.example .env` 复制配置文件。

---

## 使用指南

### 1. 前台日常使用

- **搜索互联网与站内检索**：
  - 点击搜索框左侧图标可切换外部搜索引擎，输入关键词后回车或点击「搜索」；
  - 点击右侧「站内」即可实时筛选自己收藏的所有网站；
  - 随时按下 `⌘K`（macOS）或 `Ctrl+K`（Windows）唤出全局快捷启动面板。
- **收藏常用网站**：将鼠标悬停在任意网站卡片上，点击右上角星标即可加入首页顶部的「常用」快捷条。
- **个性化外观**：点击左下角快捷按钮，可随时切换 **浅色 / 深色模式**、**三套主题色**、**每行列数** 以及 **展开 / 收起侧边栏**。

### 2. 管理后台（`/admin`）

登录 `/admin` 后，左侧提供五个核心管理页面：

- **网站管理**
  - 点击右上角「添加网站」录入网址，支持一键自动抓取站点高清图标；图标来源支持 **网址提取 / Iconify / 本地图片 / 文字 / 内置图标** 五种方式。
  - 支持草稿与发布状态、按分类与状态筛选，以及勾选多条记录进行 **批量发布、下线、移动分类、删除** 和 **批量缓存图标**。
- **分类管理**
  - 采用「左侧一级分类 + 右侧二级分类」双栏视图，可一键新增、编辑、隐藏/显示、调整排序或批量操作。
  - 支持为每个分类自定义内置图标、Iconify 图标或本地图片。
- **插件设置**
  - 管理搜索框上方的小挂件（目前已内置免 API Key 的 **实时天气插件**），支持 **跟随 IP 自动定位** 或 **指定城市**，并可自由调整显示在左上方、正上方或右上方。
- **站点设置**
  - 自定义站点名称、站点说明、页脚文案与站点 Logo（支持上传图片或填写图片链接，并自动同步为浏览器标签页图标；留空或点「恢复默认」即使用内置动态浮光三页 Logo）。
- **系统维护**
  - **导出数据库备份**：一键下载完整 `.db` 备份文件（包含所有网站、分类、站点/插件设置与已上传/缓存的图标）。
  - **从备份文件恢复**：直接点击或拖拽 `.db` 备份文件并输入管理员密码，即可在线热恢复所有数据，无需重启容器，且保留当前登录状态。
  - **初始化全部数据**：验证管理员密码后一键清空所有业务数据并恢复为初始空白状态（保留当前管理员账号）。
  - **运行状态**：直观查看服务状态、应用版本、Docker 镜像版本与数据结构版本。

---

## 升级与维护

### 如何升级到最新版本

升级前建议先在后台 **「系统维护 → 下载备份」** 留存一份数据副本，然后执行：

```sh
docker compose pull
docker compose up -d
```

> 请勿使用 `docker compose down -v`，`-v` 会删除数据卷导致数据丢失。

---

## 常见问题

**Q：使用局域网 IP 或反向代理（HTTPS）访问时，无法登录或保存提示「请求来源不被允许」？**
- 请检查环境变量 `SHELF_PUBLIC_URL` 是否与浏览器地址栏里的协议、域名/IP 和端口**完全一致**，且末尾不要带 `/`。
- 例如通过反向代理绑定了 `https://nav.example.com`，就填写 `SHELF_PUBLIC_URL=https://nav.example.com`（使用 `https://` 时会自动启用安全 Cookie）。

**Q：忘记管理员密码怎么办？**
- **方式一**：直接修改配置里的 `PASSWORD` 环境变量（12–72 位），执行 `docker compose up -d` 重建容器即可自动更新密码。
- **方式二**：在宿主机执行命令行交互重置：
  ```sh
  docker compose exec shelf shelf admin --username admin --reset
  ```
  （若环境变量里写死了旧 `PASSWORD`，重置后请一并更新配置，以免下次重建容器时被覆盖。）

**Q：前台的「常用收藏」和「主题 / 列数」会跨设备同步吗？**
- 网站目录、分类、图标、插件和站点信息统一保存在服务端；
- 访客个人的「常用收藏」、所选主题、深浅模式和列数保存在各自浏览器本地，互不干扰。

**Q：支持外部反向代理配置吗？**
- 支持 Nginx、Caddy、Traefik、Lucky 等任意反向代理，只需将请求转发到容器的 `8080` 端口并保留 `Host` 请求头，同时将 `SHELF_PUBLIC_URL` 设为实际对外访问的完整来源地址即可。

---

> 面向开发者的架构与本地构建说明请参阅 [AGENT_HANDOFF.md](AGENT_HANDOFF.md)。
