# 拾页 · Shelf 接手说明

本次阶段：Go + SQLite 后端、React 管理端及 Docker 安装源码已实现。当前版本 0.2.1。

## 工作目录与提交约定

- 工作区：`D:\文档\Codex\public\shelf`。
- Git 仓库：`D:\文档\github_code\nrjycyd\shelf`，远程 `git@github_one:nrjycyd/shelf.git`。
- 开发前读取上级 `D:\文档\Codex\public\AGENTS.md`。
- 本地编号记录、预览数据库、node_modules、dist、构建缓存和工具链不得同步进 Git。
- 本地同步提交与远程推送分开；推送需要本批明确授权。不要假设已有 PR 或已经部署。

## 结构与边界

| 位置                               | 职责                                                              |
| ---------------------------------- | ----------------------------------------------------------------- |
| `src/main.tsx`                     | 前台导航、浏览器收藏与外观偏好；从公共目录 API 加载网站和分类     |
| `src/admin/Admin.tsx`              | 登录、后台布局、会话、通知、确认弹窗、页面切换、未保存修改保护    |
| `src/admin/Sites.tsx`              | 网站表格/手机卡片、筛选分页、批量操作、排序、编辑抽屉、旧网站导入 |
| `src/admin/Categories.tsx`         | 两级分类管理、同级排序与分类编辑                                  |
| `src/admin/Settings.tsx`           | 站点设置、运行状态、数据库备份下载                                |
| `src/admin/admin.css`              | 管理端作用域样式，沿用 Shelf 灰蓝视觉；不重做前台样式             |
| `src/lib/`                         | API 封装、可序列化数据类型、Lucide 图标白名单                     |
| `backend/cmd/shelf/`               | 服务、管理员创建/重置、备份、健康检查命令                         |
| `backend/internal/app/`            | 配置、数据访问、业务校验、会话与 HTTP 路由                        |
| `backend/internal/app/migrations/` | 按文件名排序的 SQL 迁移；已发布迁移不修改，升级新增文件           |
| `backend/internal/app/seed.json`   | 仅首次初始化的 32 个网站及 31 个分类，保留旧网站 ID               |
| `backend/internal/app/app_test.go` | 后端集成测试（真实临时 SQLite 数据库与 HTTP handler）             |
| `Dockerfile` / `compose.yaml`      | 多阶段构建、单容器、root、命名数据卷                           |

前台 CSS 仍按 styles → polish → typography 导入；管理端选择器加 admin 前缀。Button、Dialog 使用本地 shadcn/ui 风格封装，后台弹层直接复用已安装的 Radix Dialog。未安装整套 Shadcn Admin、React Router 或状态库。

## 数据与 API

- 网站通过 `categoryId` 关联分类，分类通过 `parentId` 实现最多两级。顶层分类名及同父级子分类名不能重复。
- 图标支持 Lucide 白名单、文字、图片、Iconify、favicon；服务端不抓取任意网站；配置的外部图片与 Iconify 由浏览器加载。
- 网站有 draft / published 状态，分类可隐藏；隐藏父分类会隐藏其子分类和相关网站。
- 网站、分类、设置有整数 version，修改携带读取时的版本，冲突返回 409；批量操作和分类整体排序采用事务。
- 数据库迁移带事务和版本记录，不自动覆盖管理员内容；不接受未知的更高版本迁移。
- 公共 API：`GET /api/v1/catalog`；健康检查：`GET /api/healthz`。
- 管理 API：`/api/v1/admin/catalog`、`sites`、`sites/batch`、`sites/import`、`categories`、`categories/reorder`、`settings`、`system`、`backup`。
- 身份 API：`/api/v1/auth/login`、`me`、`logout`。
- POST/PUT/DELETE 使用 JSON，管理写请求携带 `X-CSRF-Token`；错误返回 `message` 和可选 `field`。
- 登录会话在 SQLite 中保存 token 的 SHA-256 摘要，Cookie 为 HttpOnly / SameSite=Strict；HTTPS 外部源自动 Secure；密码用 bcrypt。
- 登录限流按直连 IP，暂不信任代理转发头；反向代理下同一连接源共享额度，详见 README。

## 浏览器兼容数据

存储键继续使用 `shiyepages-favorites`、`shiyepages-dark`、`shiyepages-columns`。游客数据不自动上传服务器。

旧 `shiyepages-custom` 数据不自动清理；同源浏览器的管理员在网站管理中可主动预览和导入为草稿。有效 UUID 会保留以兼容已有收藏；重复网址过滤，整个导入以事务提交，失败不部分写入。浏览器源发生改变时，原 localStorage 不会自动转移，需在原源访问后台导入或手动迁移。

## 部署与恢复

完整命令见 README。默认 Compose 从源码构建 `shelf:0.2.1`，远程镜像以 GHCR 工作流发布结果为准。单个 Go 进程提供 React 静态资源与 API；无需 Node 运行时或独立 Nginx 容器。

SQLite 使用 WAL，整个 `/data` 必须持久化到本地磁盘。容器默认用户 0:0；Compose 在 cap_drop ALL 后添加 CHOWN、DAC_OVERRIDE；docker/entrypoint.sh 在 serve 启动前修复目录和 SQLite 文件属主及 owner 权限并测试写入，不递归 chown。Unraid 模板位于 deploy/unraid/my-shelf.xml，已有容器须同步能力参数。

备份用 `VACUUM INTO` 生成一致性快照；恢复需停服务并保留当前数据目录，清理旧 WAL/SHM，修正文件权限。备份包含会话，恢复后通过管理员重置命令撤销恢复出的会话。

## 后续可选工作

普通用户与跨设备收藏、分类迁移向导、后端分页/全文搜索、可信代理客户端 IP、公开镜像发布及真实 Docker 多架构运行验证。前台数据与渲染仍集中在 main.tsx，后续可继续拆分，保留已定稿视觉。

参考模板保持为设计参考，未直接导入其代码：官方 shadcn Blocks、Shadcn Admin、Chronicle、一为导航。复用外部代码前单独核对版本和许可。

## 保留的资源与设计参考

- 本地中文字体 `public/fonts/noto-sans-sc-medium.ttf` 约 10.5 MB，许可在同目录 `OFL.txt`。后续可压缩为 WOFF2 或分包，保留授权并检查中文字形覆盖。
- [shadcn 官方 Blocks](https://ui.shadcn.com/blocks)：基础布局与组件参考。
- [Shadcn Admin](https://github.com/satnaing/shadcn-admin) / [预览](https://shadcn-admin.netlify.app/)：管理端信息架构参考，本项目为自定义实现。
- [Chronicle](https://github.com/shadcnstore/shadcn-dashboard-landing-template) / [预览](https://demo.shadcnstore.com/)：设置与复杂列表交互参考，未引入其 Next.js 代码。
- [一为导航](https://nav.iowen.cn/)：前台分类与信息密度参考，无运行时请求或嵌入。
- 开发辅助技能与 Codex 工具不是站点运行依赖，本项目尚未注册或部署到 Sites。

## 图标支持（0.2.1）

`iconType` / `iconValue` 区分来源，旧 `icon` 字段保留为内置 Lucide 名称；迁移 002 保留原样式。`src/admin/IconField.tsx` 管理上传与来源输入，`src/lib/icons.tsx` 负责前后台统一渲染及加载失败回退。

管理员上传：`POST /api/v1/admin/icons`（multipart `file`，会话+CSRF）；公开读取：`GET /api/v1/icons/{sha256}`。图片 BLOB 存在 `icon_assets`，限制真实图片格式、尺寸和体积，备份自动包含。无自动清理未使用图片，不要直接删除可能仍被网站引用的图标。

参照 WebStack 6869f4b 的本地图片 / 图片链接 / Iconify 输入方式，独立实现；没有复制 PHP 或 WordPress 媒体库。Iconify 和 favicon 请求发生在浏览器端，数据库只备份远程引用。

## Docker CI 与镜像发布

`.github/workflows/docker.yml`：PR 只验证；main / v*._._ 标签通过测试后发布 GHCR；手动运行默认不发布。使用原生 amd64、arm64 runner 执行构建和 `scripts/docker_smoke.py`，随后独立发布任务生成双架构镜像。main 使用 edge，正式版本使用版本号、主次版本和 latest；标签版本必须匹配 package.json。

PR 任务仅有 contents:read，发布任务额外授予 packages:write。Actions 使用完整 SHA 固定版本。容器冒烟脚本创建专属随机容器/卷，验证 UID、只读根文件系统下启动、路由、登录、上传、容器重建、持久化和备份，最终清理测试资源。

仓库 Actions 需要启用；首次 GHCR 发布需检查包可见性。工作流新增与实际执行通过是两件事，不把 actionlint、本地 Go 测试或交叉编译描述为真实云端容器验证。

管理员可通过 USERNAME / PASSWORD 配置；仅 serve 启动同步，密码改变时撤销会话，相同密码保持会话。用户名变更新建账号，旧账号保留。两项同时留空跳过，部分配置报错。
