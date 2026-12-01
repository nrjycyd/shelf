# 拾页 · Shelf

收好网站，随手可达。

React + Vite + TypeScript + Tailwind CSS，包含采用 shadcn/ui 组件模式的 Button、Radix Dialog，以及自定义工作台布局。

## 本地开发

```powershell
npm install
npm run dev
```

默认地址：http://127.0.0.1:5173/

## 构建

```powershell
npm run build
```

构建产物位于 dist/。当前为独立前端，未连接 Go API；新增网站、收藏、主题、列数保存在浏览器 localStorage 中。示例图标为本地 Lucide 图标及文字标识，不请求第三方图标服务。

## 开发接手清单

组件、外部工具、资源与当前限制见 [AGENT_HANDOFF.md](AGENT_HANDOFF.md)。
