# 拾页 · Shelf

收好网站，随手可达。

React + Vite + TypeScript 前台与管理端，Go + SQLite 后端。一个 Docker 容器提供页面和 API，网站、分类、管理员与站点设置保存在持久化目录中。

## 已实现

- 前台：两级分类、站内过滤与外部搜索、收藏、卡片/列表视图、深浅主题、列数设置。
- 管理端 `/admin`：登录、网站编辑抽屉、卡片预览、草稿/发布、搜索筛选与分页、批量发布/移动/删除、分类管理与排序、站点设置、备份下载。
- 旧数据：原有示例网站 ID 保留；管理员可手动导入当前浏览器的旧网站数据，导入为草稿且保留原数据。
- 后端：数据库迁移、首次初始化、权限校验、服务端会话、CSRF 防护、登录限流、修改版本检查、原子批量操作、健康检查与优雅退出。

访客收藏、主题与列数仍保存在各自浏览器中，不提供普通用户注册和跨设备收藏同步。管理端自定义实现，沿用 Shelf 视觉，不依赖整套 Shadcn Admin。

## Docker 安装

需要 Docker Engine / Docker Desktop（Linux containers）及 Docker Compose v2。默认从源码构建；使用预构建镜像见下方“GitHub Actions Docker 构建”。

在项目根目录执行：

```sh
cp .env.example .env
docker compose up -d --build
docker compose exec shelf shelf admin --username admin
```

在 `.env` 中配置管理员账号与密码（密码 12–72 字节，无内置默认密码）：

```dotenv
USERNAME=admin
PASSWORD='请替换成自己的长密码'
```

Compose 将变量传给容器；请在项目 `.env` 中明确填写 `USERNAME`，避免继承宿主机的同名变量。Unraid 可直接添加同名环境变量。首次启动自动创建账号；修改密码后执行 `docker compose up -d` 重建容器，会更新该账号密码并撤销旧会话。配置不变时重启保留会话。修改用户名会新建另一个管理员，原账号保留。两项都留空时跳过自动配置，可继续使用 `docker compose exec shelf shelf admin --username admin` 交互创建。只填写其中一项或密码长度不符时启动报错。`.env.example` 中的空密码需要填写后再启动。

请勿将实际密码提交到 Git 或写入镜像。Docker 管理权限可以查看环境变量。若使用命令行重置密码，也应同步更新 Docker 配置，否则下次启动会恢复为配置中的密码。

默认前台：<http://localhost:8080/>，管理端：<http://localhost:8080/admin>。请使用与 `.env` 中 `SHELF_PUBLIC_URL` 完全一致的地址访问。

PowerShell 复制配置使用 `Copy-Item .env.example .env`，其余 Docker 命令相同。

### 局域网与反向代理

默认端口只绑定 `127.0.0.1`。局域网访问示例：

```dotenv
SHELF_BIND_ADDRESS=0.0.0.0
SHELF_PORT=8080
SHELF_PUBLIC_URL=http://192.168.1.10:8080
```

将地址换成服务器实际地址，运行 `docker compose up -d` 应用配置。外网部署建议由现有 Nginx、Caddy 或 NAS 反向代理提供 HTTPS：

```dotenv
SHELF_PUBLIC_URL=https://shelf.example.com
```

`SHELF_PUBLIC_URL` 只填浏览器访问的源（协议、主机及可选端口），不含路径。HTTPS 地址会自动启用 Secure 会话 Cookie。代理保留 Host，转发到应用的 8080 端口；应用不盲目信任 `X-Forwarded-*`。登录限流按直接连接 IP 计算，反向代理部署时同一代理的访问共享额度（10 次 / 15 分钟），可在代理层补充按客户端 IP 的限制。

### 数据与文件权限

Compose 使用命名卷 `shelf-data` 挂载 `/data`，实际卷名通常含 Compose 项目前缀。数据库为 `/data/shelf.db`，WAL 辅助文件也在同一目录。数据卷应使用主机本地磁盘；不要将多个应用实例指向同一个 SQLite 数据库，也不要放在 SMB/NFS 网络共享中。

容器默认以 root（UID/GID `0:0`）运行，通常无需手动修改数据目录属主。根文件系统只读，`/data` 可写。Compose 在 `cap_drop: ALL` 后添加 `CHOWN` 和 `DAC_OVERRIDE`。启动时自动将数据目录和现有 shelf.db/WAL/SHM/journal 文件的属主设为 root，并补齐属主读写权限；不递归处理其他文件，不更改 group/other 权限。拒绝数据库符号链接，并实际测试目录写入。只读挂载或存储端限制仍需由宿主机处理。

Unraid 需要拉取包含本次修改的新镜像并重建容器。若 Extra Parameters 含 `--cap-drop ALL`，同时添加 `--cap-add CHOWN --cap-add DAC_OVERRIDE`；移除旧的 `--user 10001:10001` 覆盖（如有）。固定的旧 SHA 镜像不会自动获得此修改。

`docker compose down` 保留命名卷；`docker compose down -v` 会删除数据卷，日常升级不要使用 `-v`。

## 备份与恢复

后台“系统维护”可直接下载一致性数据库备份。命令行也支持在线备份：

```sh
docker compose exec shelf shelf backup --output /data/backup-before-upgrade.db
docker compose cp shelf:/data/backup-before-upgrade.db ./backup-before-upgrade.db
```

目标文件必须不存在；每次使用新的备份文件名。备份通过 SQLite `VACUUM INTO` 生成一致性快照；不要在服务运行时只复制 `shelf.db`。备份含管理员密码哈希和会话，妥善保存。

恢复步骤（会替换当前数据，先保留当前数据副本）：

```sh
# 1. 停止服务，再复制完整的数据目录作回退副本。
docker compose stop shelf
docker compose cp shelf:/data ./shelf-before-restore
# 2. 把需要恢复的 Shelf 数据库备份放入卷。
docker compose cp ./backup-before-upgrade.db shelf:/data/restore.db
# 3. 使用维护容器替换数据库，清理旧 WAL 并恢复权限。
docker compose run --rm --no-deps --user 0 --entrypoint sh shelf -c 'set -eu; test -f /data/restore.db; cp /data/restore.db /data/shelf.db; rm -f /data/shelf.db-wal /data/shelf.db-shm; chown 0:0 /data/shelf.db; chmod 600 /data/shelf.db'
# 4. 重置管理员密码并撤销恢复出来的会话，再启动服务。
docker compose run --rm --no-deps shelf admin --username admin --reset
docker compose up -d
```

维护容器与正常服务均默认以 root 运行。重置时使用实际管理员账号。如果有多个管理员，需要分别重置以撤销其恢复出的会话。确认恢复正常后，自行移走卷中的 `restore.db` 和过期备份。

忘记密码时也可运行：

```sh
docker compose exec shelf shelf admin --username admin --reset
```

## 升级

1. 备份数据库，并保留当前应用版本或旧镜像。
2. 更新源码至目标版本。
3. 运行 `docker compose up -d --build`。
4. 检查 `docker compose ps`、`docker compose logs --tail=100 shelf` 和 `/api/healthz`。

启动时自动执行版本化 SQL 迁移，失败则停止启动；示例数据仅首次初始化导入，不覆盖管理内容。旧程序遇到不认识的迁移版本会拒绝启动。回退旧程序时，可能需要同时恢复升级前数据库，不能只更换旧镜像。

当前版本 `0.2.1`。Dockerfile 支持 BuildKit 目标架构，发布镜像前分别验证 amd64 和 arm64：

```sh
docker buildx build --platform linux/amd64,linux/arm64 -t YOUR_REGISTRY/shelf:0.2.1 --push .
```

上面是发布命令示例，不是已经发布的镜像地址。

## 本地开发

需要 Node.js、npm 和 Go 1.26 或以上。前后端依赖版本分别由 `package-lock.json`、`backend/go.mod` 和 `backend/go.sum` 锁定。

先在项目根目录构建前端：

```sh
npm ci
npm run build
```

启动后端：

```sh
cd backend
go run ./cmd/shelf admin --username admin
go run ./cmd/shelf serve
```

新终端在项目根目录启动前端：

```sh
npm run dev
```

开发地址 <http://127.0.0.1:5173/>，Vite 将 `/api` 代理到 `127.0.0.1:8080`。后端默认读取 `../dist`，也可直接访问 <http://127.0.0.1:8080/> 查看构建结果。本地开发无需设置 `SHELF_PUBLIC_URL`；如果设置，请匹配实际开发源。

| 环境变量              | 默认值    | 用途                                                |
| --------------------- | --------- | --------------------------------------------------- |
| `SHELF_ADDR`          | `:8080`   | Go 服务监听地址，Docker 内保持默认                  |
| `SHELF_DATA_DIR`      | `./data`  | 数据目录，相对后端工作目录；Docker 为 `/data`       |
| `SHELF_WEB_DIR`       | `../dist` | 前端构建目录；Docker 为 `/app/web`                  |
| `SHELF_PUBLIC_URL`    | 空        | 允许的写请求来源；空时与请求 Host 比较              |
| `SHELF_COOKIE_SECURE` | `false`   | 强制使用 Secure 会话 Cookie；HTTPS 外部地址自动开启 |

登录有效期为 12 小时，退出或重置密码会在服务端撤销相应会话。

## 验证

```sh
npm run build
cd backend
go test ./...
go vet ./...
```

后端测试覆盖数据初始化与重启、备份恢复、公开目录过滤、校验、并发修改冲突、批量事务、排序、登录、会话过期、退出、CSRF、来源检查与登录限流。浏览器交互和 Docker 容器运行仍需分别验收，构建通过不等于容器部署通过。

代码与接手说明见 [AGENT_HANDOFF.md](AGENT_HANDOFF.md)。

## 网站图标

网站编辑中的“图标来源”支持文字标识、内置图标、图片 / Iconify 和网站 favicon。图片 / Iconify 输入框支持 `https://example.com/logo.png`、`simple-icons:github`、`logos:google-gmail`、`mdi:home`，也可上传本地 PNG、JPEG、GIF 或 WebP。

上传限制 2 MB、2048×2048，由管理员登录及 CSRF 校验保护；服务端检查真实图片格式与解码结果，不接受 SVG 文件上传。图片以内容摘要去重，保存在 SQLite 的 `icon_assets` 表中，与网站、分类一起备份，无需额外挂载 uploads 目录。已上传但未用于网站的图片仍会保留。

外部图片和 Iconify 由浏览器加载，不经过服务器抓取。Iconify 使用 `api.iconify.design`；favicon 直接尝试目标网站的 `/favicon.ico`。外部服务不可达、图片损坏或 HTTPS 页面遇到不兼容的 HTTP 图片时回退到备用文字标识。远程图片内容不会被数据库备份。

交互参考 [WebStack 图标字段](https://github.com/nrjycyd/WebStack/blob/6869f4b45121b770ffc3e74afa05b2f64ee0a18e/inc/frame/config/metabox.config.php)，在 Shelf 中独立实现，保留既有 Lucide 与文字图标。升级通过 `002_site_icons.sql` 增加字段和图片表，旧网站图标不变。

## GitHub Actions Docker 构建

工作流 `.github/workflows/docker.yml` 在 PR 中运行 Go 测试、静态检查、Compose 校验，以及 amd64 / arm64 原生构建和容器冒烟测试；PR 不登录镜像仓库，也不发布镜像。

冒烟测试使用临时命名卷和随机端口，以 root、只读根文件系统和受限能力启动真实容器，覆盖旧 UID 10001 数据权限兼容性，验证前台与管理端路由、管理员登录、图标上传、容器重建后数据持久化及数据库备份。完成或失败时清理本次创建的容器和卷。

两种架构都通过后，`main` 的 push 或版本标签 `v*.*.*` 会发布到 `ghcr.io/nrjycyd/shelf`。使用 Actions 自带的 `GITHUB_TOKEN`，不需要配置 Docker Hub 密钥：

| 触发方式                    | 镜像标签                                   |
| --------------------------- | ------------------------------------------ |
| push 到 main                | `edge`、`sha-<提交短号>`                   |
| 正式版本标签，例如 v0.2.1   | `0.2.1`、`0.2`、`latest`、`sha-<提交短号>` |
| 手动运行，publish=false     | 只构建验证                                 |
| 手动运行 main，publish=true | 发布 `edge` 和提交标签                     |

版本标签必须与 `package.json` 的版本一致。`latest` 仅在正式版本标签构建通过后更新；main 的日常改动只更新 `edge`。第三方 Actions 固定到完整提交 SHA，发布权限仅授予发布任务。

首次运行前确认仓库启用了 Actions。首次发布后在 GitHub Packages 检查镜像可见性：公开镜像可匿名拉取；私有镜像需要先登录 GHCR。工作流文件合并和构建成功之前，下面的远程镜像不会自动存在。

镜像发布后，可用以下覆盖文件安装（保存为 `compose.ghcr.yaml`，与现有 Compose 共享同一个数据卷）：

```yaml
services:
  shelf:
    image: ghcr.io/nrjycyd/shelf:latest
```

```sh
docker compose -f compose.yaml -f compose.ghcr.yaml pull
docker compose -f compose.yaml -f compose.ghcr.yaml up -d --no-build
```

本地验证同一套冒烟脚本：

```sh
docker build -t shelf:ci .
python3 scripts/docker_smoke.py --image shelf:ci
```

首次真实 Actions 运行前，本地静态检查不代表云端构建或容器验证已通过。

### Unraid 模板

仓库提供 `deploy/unraid/my-shelf.xml`，默认使用 `edge` 镜像和端口 6109，包含自动初始化所需能力及 USERNAME/PASSWORD 配置。导入后填写实际 Public URL 与自己的密码再应用。已有容器需一次性更新模板参数并重建，之后每次启动自动检查和修复目录，无需手动 stop/chown/chmod/start。只读挂载、网络文件系统的属主限制仍需在宿主机解决。健康检查和管理员/备份命令不执行目录初始化。
