# 拾页 · Shelf：组件、工具与 Agent 接手清单

核对日期：2026-12-01。实际依赖版本以 `package-lock.json` 为准。

## 项目状态与位置

- 本地工作区：`D:\文档\Codex\public\shelf`，后续开发以此为源。
- 本地 Git 仓库：`D:\文档\github_code\nrjycyd\shelf`，验证后同步代码并提交。
- GitHub：https://github.com/nrjycyd/shelf
- 功能分支：`feat/shelf-frontend`；基础分支：`main`。接手时重新检查远程状态，不假设 PR 已创建或合并。
- 当前是纯前端原型，前端设计阶段定稿，尚未接入 Go 后端。
- 网站添加入口已从首页移除，相关表单和本地保存逻辑仍留在代码里，后续供后台管理接入。
- 不依赖 WordPress，不是 webstack-go 的直接修改版，也未整套采用 shadcn-admin 模板。

## 已使用的组件与依赖

| 包 | 当前锁定版本 | 用途 |
|---|---|---|
| `react` | 19.3.1 | 界面组件与状态 |
| `react-dom` | 19.3.1 | 浏览器渲染 |
| `lucide-react` | 0.468.0 | SVG 图标 |
| `@radix-ui/react-dialog` | 1.3.1 | 弹窗、焦点管理与键盘行为 |
| `@radix-ui/react-slot` | 1.5.0 | Button 的 asChild 组合 |
| `class-variance-authority` | 0.7.1 | 按钮变体 |
| `clsx` | 2.1.1 | 条件类名 |
| `tailwind-merge` | 3.7.2 | Tailwind 类名合并 |
| `vite` | 6.4.6 | 开发服务器与打包 |
| `@vitejs/plugin-react` | 4.7.0 | React / JSX 构建与热更新 |
| `typescript` | 5.7.3 | 静态类型检查 |
| `@types/react` | 19.3.3 | React 类型 |
| `@types/react-dom` | 19.3.0 | React DOM 类型 |
| `tailwindcss` | 4.3.5 | 工具类与主题 |
| `@tailwindcss/vite` | 4.0.17 | Tailwind 的 Vite 集成 |

### 自有组件

| 组件 | 位置 | 职责 |
|---|---|---|
| Button | `src/components/ui/button.tsx` | shadcn/ui 风格的本地按钮实现，使用 Radix Slot、CVA、clsx、tailwind-merge |
| Dialog | `src/components/ui/dialog.tsx` | 基于 Radix Dialog 的弹窗封装 |
| CategoryTabs | `src/main.tsx` | 两级分类标签；测量宽度，超出显示“更多”，展开换行，收起保留选中项 |
| SiteGrid | `src/main.tsx` | 根据内容区宽度与所选最大列数排布卡片 |
| SiteIcon | `src/main.tsx` | Lucide 图标或文字图标与底板 |
| App | `src/main.tsx` | 侧栏、搜索、收藏、分类、卡片、外观设置及新增网站表单 |

说明：shadcn/ui 是组件代码的组织与实现参考，不是本项目安装的一个运行时包。目前没有 `components.json`，不能假设执行 shadcn CLI 后可以直接无差异替换现有组件。

## 外部工具与资源

| 工具或资源 | 使用情况 |
|---|---|
| Node.js / npm | 本地安装依赖、开发、构建；本次验证环境 Node 20.10.0、npm 10.2.3。更换版本先检查锁文件及依赖 engines |
| Git | 本地版本控制与远程推送 |
| Windows OpenSSH | 当前账号的 SSH 推送；使用 SSH Host `github_one`。Git 自带 SSH 曾认证失败，Windows OpenSSH 已成功 |
| GitHub PR | 代码审查；仓库有初始 main 与功能分支。创建 PR 需要 GitHub 登录；推送权限不等于 API/浏览器登录权限 |
| GitHub CLI | 本次环境未安装；不是项目依赖 |
| Noto Sans SC | 本地完整字体文件 `public/fonts/noto-sans-sc-medium.ttf`，约 10.5 MB，标题统一使用 500 字重；许可见同目录 `OFL.txt` |
| 系统字体 | 侧栏等区域使用 Helvetica Neue / Helvetica / Arial / sans-serif 等回退；不同系统观感可能变化 |
| Google / 百度 / Bing | 仅用户提交外部搜索时打开搜索结果；不是后端搜索 API，无需密钥 |
| nav.iowen.cn | 分类及排版参考；项目运行不会请求或嵌入该站 |
| 官方 shadcn Blocks、Shadcn Admin | 布局与组件参考，不是运行时服务 |

开发过程中使用过 Codex 的 Sites 本地预览流程、frontend-design、UI/UX Pro Max、computer-use 等辅助技能；它们不是网站运行依赖。网站无需 Codex、Sites 账号或 API Key 即可独立运行。

## 入口与样式关系

```text
index.html                    页面入口与标题
src/main.tsx                  数据、主界面和交互，目前集中在单文件
src/components/ui/            Button、Dialog
src/styles.css                基础布局、原始响应式与主题变量
src/polish.css                视觉精修、紧凑搜索、二级分类溢出等
src/typography.css            字体与最终文字调整，后导入，优先级较高
public/fonts/                 字体及许可
vite.config.ts                React + Tailwind 插件、127.0.0.1:5173、strictPort
package.json                  脚本及依赖范围
package-lock.json             可复现依赖版本
```

CSS 的导入顺序为 styles → polish → typography，存在多轮追加覆盖。后续修改先查最终生效规则，避免继续盲目追加。计划性重构时可合并重复规则，但应保留定稿视觉与响应式行为。

## 已实现行为与浏览器存储

- 分类与示例网站来自 main.tsx 中的内置数据，不从服务器获取。
- 站内搜索按名称、简介与分类进行前端字符串过滤；不具备服务端全文索引。
- 外部搜索通过 URL 编码关键词后打开新标签页。
- 收藏、主题、列数和新增网站写入 localStorage，仅当前浏览器有效。
- 存储键：`shiyepages-custom`、`shiyepages-favorites`、`shiyepages-dark`、`shiyepages-columns`。保留旧前缀是为了兼容已有预览数据，不要无迁移直接改名。
- 列数设置为上限（2–6），桌面根据实际容器宽度自动减少，目标最小卡片宽度约 220 px；手机端有双列覆盖。
- 分类页与首页使用一致的二级标签组件；侧栏为一级分类。
- 主题、外观设置在侧栏；首页不显示添加网站入口，不显示重复顶栏面包屑。
- 桌面卡片保持紧凑，手机仍保留名称与一行简介，超长内容省略。

尚未引入：Go 服务、数据库、认证授权、真正后台路由、插件执行框架、API 数据层、React Router/TanStack Router、状态库、分析统计、第三方图标 API、天气或汇率服务、自动部署。

## 启动与验证

在工作区执行：

```powershell
npm ci
npm run dev
```

默认预览地址：http://127.0.0.1:5173/ 。端口被占用时 strictPort 会退出，不会自动改端口。原会话的预览服务可能仍从旧目录运行；后续修改请确认进程工作目录，不要把旧预览当成新工作区。

```powershell
npm run build
```

构建命令运行 TypeScript 检查并输出 Vite 生产文件至 dist/。当前未配置测试套件、lint 命令或 CI；构建通过不代表已覆盖全部交互或浏览器兼容性。

UI 变更建议检查：宽屏与窄屏、折叠侧栏、两级筛选、“更多”展开与收起、搜索、收藏、深浅主题、列数自动减少、长中英混合标题、横向溢出。

## 本地提交与推送约定

必须先读取工作区上级 `D:\文档\Codex\public\AGENTS.md`，并遵守其中的本地记录、快照、验证、同步及提交规则；不要把父级本地规则文件复制进仓库。

- 每批变更建立新的编号时间戳记录目录，包含 before/after、差异、验证与提交信息。
- 记录目录、node_modules、dist、日志、构建缓存不应同步到 Git 仓库。
- 同步前核对目标仓库现有修改、分支与账号，仅暂存本批文件。
- 提交邮箱使用 `77444933+nrjycyd@users.noreply.github.com`，避免触发 GitHub 邮箱隐私保护；不要改变全局 Git 设置。
- SSH 推送可以使用单次配置：`git -c core.sshCommand=C:/Windows/System32/OpenSSH/ssh.exe push ...`。
- GitHub 推送与本地提交分开；只推送用户明确授权的批次，不自动合并 PR。

## 后续接手优先事项

1. 保留已定稿前端，先拆分 main.tsx 的数据、组件和业务逻辑。
2. 建立 Go API 和后台管理，再接入数据库、网站及分类管理、认证授权。
3. 为字体做 WOFF2 压缩或合理分包，避免完整 TTF 首次下载过大；保留授权文件并检查中文字形覆盖。
4. 不把 localStorage 数据当成持久化服务器数据；接入后端前明确迁移和错误处理。
5. 首页新增网站入口虽然移除，但表单代码尚存，接手时不要误认为后台已实现。


## 模板参考与设计指导：接手时如何使用

以下内容是技术选型与设计参考清单，不等于已安装依赖。不要根据参考清单推断代码里已经有对应页面、路由或完整组件。

| 项目 | 链接 | 在 Shelf 中的定位 | 当前集成状态 |
|---|---|---|---|
| shadcn 官方 Blocks | https://ui.shadcn.com/blocks | 前台布局与基础组件参考 | 未整套导入；目前 Button/Dialog 是本地实现 |
| sidebar-07 | https://ui.shadcn.com/blocks | 可折叠侧栏的设计方向 | 当前侧栏为自定义实现，不是原样复制的官方 Sidebar |
| dashboard-01 | https://ui.shadcn.com/blocks | 工作台区域组织参考 | 未引入统计图表或官方 Dashboard 代码 |
| Login Blocks | https://ui.shadcn.com/blocks | 后续管理端登录页参考 | 尚未实现登录页、认证或相关路由 |
| Shadcn Admin | https://github.com/satnaing/shadcn-admin | 后续后台的网站管理、分类、搜索源、外观、插件管理页面参考 | 尚未接入；不能假设项目已有 TanStack Router 或整套后台 |
| Shadcn Admin 在线预览 | https://shadcn-admin.netlify.app/ | 观察后台布局和交互 | 仅外部参考 |
| ShadcnStore Chronicle | https://github.com/shadcnstore/shadcn-dashboard-landing-template | 主题定制、设置中心、快捷键、复杂列表的视觉参考 | 未接入；不要把其 Next.js 主版本直接并入当前 Vite 项目 |
| Chronicle 在线预览 | https://demo.shadcnstore.com/ | 观察主题与交互细节 | 仅外部参考 |
| 一为导航 | https://nav.iowen.cn/ | 两级分类、信息密度、卡片与侧栏排版参考 | 已按本项目需要重做，没有运行时调用或整站拷贝 |

外部项目可能更新技术栈或许可；复用代码之前重新核对对应版本和许可证，并保留必要声明。以上不要求安装 Next.js、WordPress 或额外模板包。

### 开发辅助技能与工具

| 名称 | 本次用途 | 接手要求 |
|---|---|---|
| Sites | 使用其本地预览工作流程 | 本项目尚未注册或部署到 Sites；仍是可独立运行的 Vite 项目 |
| frontend-design | 视觉方向、排版、颜色与细节一致性指导 | 已定稿部分以用户后续确认优先，避免借技能名重新大改视觉 |
| UI/UX Pro Max | 布局、响应式、可访问性与交互设计参考 | 辅助开发，不是 npm 包或站点运行服务 |
| computer-use / CUA | 实际浏览器观察、页面交互与预览检查 | 没有对应工具时如实说明验证范围，不把构建通过写成浏览器验证通过 |

原始选型方向：前台参考官方 Blocks 自定义实现，后台参考 Shadcn Admin，前后共享颜色、字体及基础组件。当前只完成前台预览阶段；后端与后台属于后续工作，不应在接手文档里写成已交付。
