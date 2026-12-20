import { IconField } from "./IconField";
import { useEffect, useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  Plus,
  Search,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  GripVertical,
  Pencil,
  Trash2,
  Check,
  Copy,
  Download,
  Sparkles,
  RefreshCw,
  PanelLeftOpen,
  Globe,
} from "lucide-react";
import { api, fetchSiteIcon, json } from "../lib/api";
import { hasCuratedIconForURL } from "../lib/curatedIcons";
import type { Site } from "../lib/types";
import { categoryPath } from "../lib/types";
import { SiteMark } from "../lib/icons";
import { Modal, FieldError } from "./Admin";
import type { PageProps } from "./Admin";

type Density = "compact" | "standard";

function readDensity(): Density {
  try {
    return localStorage.getItem("shiyepages-admin-density") === "standard"
      ? "standard"
      : "compact";
  } catch {
    return "compact";
  }
}

function siteHostname(rawUrl: string) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return rawUrl;
  }
}

function iconSourceMeta(site: Site): {
  label: string;
  tone: "cached" | "auto" | "neutral";
  rank: number;
} {
  const type = site.iconType || (site.icon ? "builtin" : "favicon");
  if (type === "image") {
    if ((site.iconValue || "").startsWith("/api/")) {
      return { label: "本地缓存", tone: "cached", rank: 1 };
    }
    return { label: "图片链接", tone: "cached", rank: 2 };
  }
  if (type === "favicon") {
    return { label: "自动回退", tone: "auto", rank: 3 };
  }
  if (type === "iconify") {
    return { label: "图标库", tone: "neutral", rank: 4 };
  }
  if (type === "builtin") {
    return { label: "内置图标", tone: "neutral", rank: 5 };
  }
  return { label: "文字徽章", tone: "neutral", rank: 6 };
}

export function CategoryOptions({ data }: { data: PageProps["data"] }) {
  return (
    <>
      {data.categories
        .filter((c) => !c.parentId)
        .map((c) => (
          <optgroup key={c.id} label={c.name}>
            <option value={c.id}>{c.name}（未细分）</option>
            {data.categories
              .filter((child) => child.parentId === c.id)
              .map((child) => (
                <option key={child.id} value={child.id}>
                  {c.name} / {child.name}
                </option>
              ))}
          </optgroup>
        ))}
    </>
  );
}

export function SitesPage({
  data,
  mutate,
  confirm,
  setDirty,
  refresh,
  loading,
  dirty,
  notify,
  openMobileNav,
  edit,
}: PageProps & { edit: (site: Site | "new") => void }) {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [status, setStatus] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [sorting, setSorting] = useState<SortingState>([]),
    [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 50 }),
    [density, setDensity] = useState<Density>(readDensity),
    [busy, setBusy] = useState(false),
    [togglingId, setTogglingId] = useState(""),
    [copiedId, setCopiedId] = useState(""),
    [moveOpen, setMoveOpen] = useState(false),
    [moveTarget, setMoveTarget] = useState(""),
    [order, setOrder] = useState<Site[] | null>(null),
    [dragged, setDragged] = useState(""),
    [importOpen, setImportOpen] = useState(false),
    [cachingProgress, setCachingProgress] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("shiyepages-admin-density", density);
    } catch {
      /* ignore */
    }
  }, [density]);

  const filtered = useMemo(
    () =>
      data.sites.filter(
        (s) =>
          (!query ||
            `${s.name} ${s.url} ${s.description} ${s.tag || ""}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (!category || s.categoryId === category) &&
          (!status || s.status === status),
      ),
    [data.sites, query, category, status],
  );

  const tableData = order || filtered;

  useEffect(() => {
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
    setSelected([]);
  }, [query, category, status]);

  useEffect(() => {
    setSelected((v) => v.filter((id) => data.sites.some((s) => s.id === id)));
  }, [data.sites]);

  useEffect(() => {
    if (order) setDirty(true);
    return () => {
      if (order) setDirty(false);
    };
  }, [order, setDirty]);

  const batch = async (action: string, items: Site[], target = "") => {
    setBusy(true);
    try {
      const ok = await mutate(
        () =>
          api(
            "/admin/sites/batch",
            json("POST", {
              action,
              items: items.map(({ id, version }) => ({ id, version })),
              categoryId: target,
            }),
          ),
        action === "delete"
          ? "网站已删除"
          : action === "move"
            ? "网站已移动"
            : action === "reorder"
              ? "排序已保存"
              : action === "draft"
                ? "已转为草稿"
                : "网站已发布",
      );
      if (ok) {
        setSelected([]);
        setOrder(null);
        setMoveOpen(false);
      }
      return ok;
    } finally {
      setBusy(false);
    }
  };

  const toggleInlineStatus = async (site: Site) => {
    if (busy || order || togglingId) return;
    const nextStatus: Site["status"] =
      site.status === "published" ? "draft" : "published";
    setTogglingId(site.id);
    try {
      await mutate(
        () =>
          api(
            "/admin/sites/" + site.id,
            json("PUT", { ...site, status: nextStatus }),
          ),
        nextStatus === "published"
          ? `“${site.name}”已发布`
          : `“${site.name}”已转为草稿`,
      );
    } finally {
      setTogglingId("");
    }
  };

  const copySiteUrl = (site: Site) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(site.url);
    }
    setCopiedId(site.id);
    notify(`已复制 ${siteHostname(site.url)}`);
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === site.id ? "" : curr));
    }, 1500);
  };

  const legacy = legacyCandidates(data);
  const uncachedIcons = useMemo(
    () =>
      data.sites.filter(
        (s) =>
          (s.iconType || "favicon") === "favicon" &&
          !hasCuratedIconForURL(s.url),
      ),
    [data.sites],
  );
  const upgradableCuratedIcons = useMemo(
    () =>
      data.sites.filter(
        (s) => s.iconType === "image" && hasCuratedIconForURL(s.url),
      ),
    [data.sites],
  );
  const publishedCount = useMemo(
    () => data.sites.filter((s) => s.status === "published").length,
    [data.sites],
  );
  const draftCount = data.sites.length - publishedCount;

  const batchUpgradeCuratedIcons = async () => {
    const queue = [...upgradableCuratedIcons];
    if (!queue.length) return;
    setBusy(true);
    let done = 0;
    let upgraded = 0;
    let failed = 0;
    setCachingProgress(`切换 0/${queue.length}…`);
    try {
      const worker = async () => {
        while (queue.length) {
          const site = queue.shift();
          if (!site) break;
          try {
            await api(
              "/admin/sites/" + site.id,
              json("PUT", {
                ...site,
                iconType: "favicon",
                iconValue: "",
                icon: "",
              }),
            );
            upgraded++;
          } catch {
            failed++;
          } finally {
            done++;
            setCachingProgress(`切换 ${done}/${upgradableCuratedIcons.length}…`);
          }
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      await mutate(
        async () => {},
        failed > 0
          ? `已切换 ${upgraded} 个站点为高清策展图标，${failed} 个失败`
          : `已成功将 ${upgraded} 个站点切换为高清策展图标`,
      );
    } finally {
      setCachingProgress("");
      setBusy(false);
    }
  };

  const batchCacheIcons = async () => {
    const queue = [...uncachedIcons];
    if (!queue.length) return;
    setBusy(true);
    let done = 0;
    let cached = 0;
    let skipped = 0;
    setCachingProgress(`抓取 0/${queue.length}…`);
    try {
      const worker = async () => {
        while (queue.length) {
          const site = queue.shift();
          if (!site) break;
          try {
            const fetched = await fetchSiteIcon(site.url);
            await api(
              "/admin/sites/" + site.id,
              json("PUT", {
                ...site,
                iconType: "image",
                iconValue: fetched.url,
              }),
            );
            cached++;
          } catch {
            skipped++;
          } finally {
            done++;
            setCachingProgress(`抓取 ${done}/${uncachedIcons.length}…`);
          }
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      await mutate(
        async () => {},
        skipped > 0
          ? `已缓存 ${cached} 个高清图标，${skipped} 个保留自动回退`
          : `已成功缓存全部 ${cached} 个高清图标`,
      );
    } finally {
      setCachingProgress("");
      setBusy(false);
    }
  };

  const chosen = data.sites.filter((s) => selected.includes(s.id));
  const remove = (items: Site[]) =>
    confirm({
      title:
        items.length === 1
          ? `删除“${items[0].name}”？`
          : `删除选中的 ${items.length} 个网站？`,
      description: "删除后将从网站目录移除，此操作无法撤销。",
      label: "删除网站",
      danger: true,
      action: async () => {
        await batch("delete", items);
      },
    });

  const moveOrder = (from: number, to: number) => {
    if (!order || to < 0 || to >= order.length) return;
    const next = [...order];
    next.splice(to, 0, next.splice(from, 1)[0]);
    setOrder(next);
  };

  const columns = useMemo<ColumnDef<Site>[]>(
    () => [
      {
        id: "select",
        enableSorting: false,
        header: ({ table }) => {
          if (order) return null;
          const pageRows = table.getRowModel().rows;
          const allChecked =
            pageRows.length > 0 &&
            pageRows.every((r) => selected.includes(r.original.id));
          return (
            <input
              type="checkbox"
              aria-label="选择当前页全部网站"
              checked={allChecked}
              onChange={(e) =>
                setSelected(
                  e.target.checked ? pageRows.map((r) => r.original.id) : [],
                )
              }
            />
          );
        },
        cell: ({ row }) => {
          const site = row.original;
          if (order) {
            return <GripVertical size={15} className="admin-grip" />;
          }
          return (
            <input
              type="checkbox"
              aria-label={"选择 " + site.name}
              checked={selected.includes(site.id)}
              onChange={(e) =>
                setSelected((v) =>
                  e.target.checked
                    ? [...v, site.id]
                    : v.filter((id) => id !== site.id),
                )
              }
            />
          );
        },
      },
      {
        id: "name",
        accessorKey: "name",
        header: "网站",
        cell: ({ row }) => {
          const site = row.original;
          return (
            <div className="admin-site-cell">
              <SiteMark site={site} />
              <div className="admin-site-text">
                <div className="admin-site-title">
                  <strong title={site.name}>{site.name}</strong>
                  {site.tag && (
                    <span className="admin-site-tag">{site.tag}</span>
                  )}
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noreferrer"
                    className="admin-site-ext"
                    aria-label={"打开 " + site.name}
                    title={site.url}
                  >
                    <ArrowUpRight size={12.5} />
                  </a>
                </div>
                {site.description && (
                  <span className="admin-site-desc" title={site.description}>
                    {site.description}
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: "domain",
        accessorFn: (site) => siteHostname(site.url),
        header: "域名",
        cell: ({ row }) => {
          const site = row.original;
          const host = siteHostname(site.url);
          const isCopied = copiedId === site.id;
          return (
            <span className="admin-domain-cell">
              <span title={site.url}>{host}</span>
              <button
                type="button"
                className={"admin-copy-inline " + (isCopied ? "copied" : "")}
                aria-label={"复制 " + site.name + " 网址"}
                title="复制网址"
                onClick={() => copySiteUrl(site)}
              >
                {isCopied ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </span>
          );
        },
      },
      {
        id: "category",
        accessorFn: (site) => categoryPath(data.categories, site.categoryId),
        header: "分类",
        cell: ({ row }) => {
          const path = categoryPath(data.categories, row.original.categoryId);
          const parts = path.split(" / ");
          return (
            <span className="admin-cat-pill" title={path}>
              {parts[0]}
              {parts[1] && <span>/ {parts[1]}</span>}
            </span>
          );
        },
      },
      {
        id: "iconSource",
        accessorFn: (site) => iconSourceMeta(site).rank,
        header: "图标",
        cell: ({ row }) => {
          const meta = iconSourceMeta(row.original);
          return (
            <span className={"admin-src-badge " + meta.tone}>{meta.label}</span>
          );
        },
      },
      {
        id: "status",
        accessorKey: "status",
        header: "状态",
        cell: ({ row }) => {
          const site = row.original;
          const isPublished = site.status === "published";
          return (
            <button
              type="button"
              className={"admin-status " + site.status}
              disabled={busy || !!order || togglingId === site.id}
              title={isPublished ? "点击转为草稿" : "点击发布到前台"}
              onClick={() => void toggleInlineStatus(site)}
            >
              <span />
              {togglingId === site.id
                ? "切换中…"
                : isPublished
                  ? "已发布"
                  : "草稿"}
            </button>
          );
        },
      },
      {
        id: "actions",
        enableSorting: false,
        header: "操作",
        cell: ({ row }) => {
          const site = row.original;
          const idx = row.index;
          return (
            <div className="admin-row-actions">
              {order ? (
                <>
                  <button
                    type="button"
                    className="admin-icon-button"
                    disabled={idx === 0 || busy}
                    aria-label={"上移 " + site.name}
                    onClick={() => moveOrder(idx, idx - 1)}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    className="admin-icon-button"
                    disabled={idx === order.length - 1 || busy}
                    aria-label={"下移 " + site.name}
                    onClick={() => moveOrder(idx, idx + 1)}
                  >
                    <ArrowDown size={15} />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="admin-icon-button"
                    aria-label={"编辑 " + site.name}
                    title="编辑"
                    onClick={() => edit(site)}
                  >
                    <Pencil size={14.5} />
                  </button>
                  <button
                    type="button"
                    className="admin-icon-button admin-danger-text"
                    disabled={busy}
                    aria-label={"删除 " + site.name}
                    title="删除"
                    onClick={() => remove([site])}
                  >
                    <Trash2 size={14.5} />
                  </button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [data.categories, selected, order, busy, togglingId, copiedId],
  );

  const table = useReactTable({
    data: tableData,
    columns,
    state: {
      sorting: order ? [] : sorting,
      pagination: order
        ? { pageIndex: 0, pageSize: Math.max(tableData.length, 1) }
        : pagination,
    },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    enableSorting: !order,
  });

  const rows = table.getRowModel().rows;
  const totalFiltered = tableData.length;
  const startRow =
    totalFiltered === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const endRow = Math.min(
    (pagination.pageIndex + 1) * pagination.pageSize,
    totalFiltered,
  );
  const pageCount = Math.max(1, table.getPageCount());

  const colClass: Record<string, string> = {
    select: "admin-col-check",
    name: "admin-col-site",
    domain: "admin-col-domain",
    category: "admin-col-cat",
    iconSource: "admin-col-icon",
    status: "admin-col-status",
    actions: "admin-col-actions",
  };

  return (
    <>
      <header className="admin-ws-header">
        <div className="admin-ws-title">
          <button
            type="button"
            className="admin-icon-button admin-mobile-trigger"
            aria-label="打开导航"
            onClick={openMobileNav}
          >
            <PanelLeftOpen size={17} />
          </button>
          <span className="admin-ws-icon" aria-hidden="true">
            <Globe size={15} />
          </span>
          <h1>网站管理</h1>
          <div className="admin-kpi-pills">
            <span className="admin-kpi-pill">
              共 <b>{data.sites.length}</b>
            </span>
            <span className="admin-kpi-pill ok">
              已发布 <b>{publishedCount}</b>
            </span>
            <span className="admin-kpi-pill">
              草稿 <b>{draftCount}</b>
            </span>
            {uncachedIcons.length > 0 && (
              <span className="admin-kpi-pill warn">
                待缓存图标 <b>{uncachedIcons.length}</b>
              </span>
            )}
          </div>
        </div>

        <div className="admin-ws-actions">
          {upgradableCuratedIcons.length > 0 && !order && (
            <button
              type="button"
              className="admin-button secondary"
              disabled={busy || !!cachingProgress}
              onClick={() =>
                confirm({
                  title: `将 ${upgradableCuratedIcons.length} 个站点切换为高清策展图标？`,
                  description:
                    "这些站点目前使用旧的本地图片或外链图片，且已收录于高清策展矢量库；切换后将呈无框高清图标并自动适配浅/暗色模式。",
                  label: "立即切换",
                  action: batchUpgradeCuratedIcons,
                })
              }
            >
              <Sparkles size={14} />
              {cachingProgress ||
                `升级策展图标 (${upgradableCuratedIcons.length})`}
            </button>
          )}
          {uncachedIcons.length > 0 && !order && (
            <button
              type="button"
              className="admin-button secondary"
              disabled={busy || !!cachingProgress}
              onClick={() =>
                confirm({
                  title: `批量缓存 ${uncachedIcons.length} 个未命中策展库的网站图标？`,
                  description:
                    "已命中高清策展库的站点将自动跳过；服务端仅抓取其余小众站点的高清图标存入本地 SQLite，失败时保留浏览器回退。",
                  label: "开始抓取",
                  action: batchCacheIcons,
                })
              }
            >
              <Download size={14} />
              {cachingProgress || `批量缓存图标 (${uncachedIcons.length})`}
            </button>
          )}
          {legacy.length > 0 && !order && (
            <button
              type="button"
              className="admin-button secondary"
              onClick={() => setImportOpen(true)}
            >
              <Download size={14} />
              导入旧网站 ({legacy.length})
            </button>
          )}
          <button
            type="button"
            className="admin-icon-button outlined"
            disabled={loading || dirty}
            aria-label="刷新数据"
            title="刷新数据"
            onClick={refresh}
          >
            <RefreshCw size={14.5} className={loading ? "admin-spin" : ""} />
          </button>
          <button
            type="button"
            className="admin-button"
            disabled={!!order}
            onClick={() => edit("new")}
          >
            <Plus size={15} />
            添加网站
          </button>
        </div>
      </header>

      <section
        className={
          "admin-table-card " +
          (density === "standard" ? "admin-density-standard" : "")
        }
      >
        <div className="admin-table-toolbar">
          <div className="admin-search">
            <Search size={14.5} />
            <input
              aria-label="搜索网站"
              placeholder="搜索名称、域名、标签或简介…"
              value={query}
              disabled={!!order}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="admin-select-compact"
            aria-label="筛选分类"
            value={category}
            disabled={!!order}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">全部分类</option>
            <CategoryOptions data={data} />
          </select>

          <div
            className="admin-seg-filter"
            role="group"
            aria-label="筛选发布状态"
          >
            {[
              { value: "", label: "全部" },
              { value: "published", label: "已发布" },
              { value: "draft", label: "草稿" },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={!!order}
                className={status === opt.value ? "active" : ""}
                onClick={() => setStatus(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="admin-toolbar-right">
            <div className="admin-seg-filter" role="group" aria-label="行密度">
              <button
                type="button"
                className={density === "compact" ? "active" : ""}
                onClick={() => setDensity("compact")}
              >
                紧凑
              </button>
              <button
                type="button"
                className={density === "standard" ? "active" : ""}
                onClick={() => setDensity("standard")}
              >
                标准
              </button>
            </div>

            {!order && (
              <button
                type="button"
                className="admin-button ghost small"
                disabled={
                  !category || !!query || !!status || filtered.length < 2
                }
                title={
                  category
                    ? "拖拽调整当前分类下的网站排序"
                    : "请先在左侧选择单一分类后再排序"
                }
                onClick={() => {
                  setSelected([]);
                  setSorting([]);
                  setOrder([...filtered]);
                }}
              >
                <ArrowUpDown size={13.5} />
                分类排序
              </button>
            )}
          </div>
        </div>

        {order && (
          <div className="admin-order-banner">
            <span>拖动行或点击上下箭头调整分类内顺序，完成后点击保存。</span>
            <div>
              <button
                type="button"
                className="admin-button secondary small"
                disabled={busy}
                onClick={() => setOrder(null)}
              >
                取消排序
              </button>
              <button
                type="button"
                className="admin-button small"
                disabled={busy}
                onClick={() => void batch("reorder", order, category)}
              >
                {busy ? "保存中…" : "保存排序"}
              </button>
            </div>
          </div>
        )}

        {selected.length > 0 && !order && (
          <div className="admin-bulk-bar">
            <strong>已选 {selected.length} 项</strong>
            <button
              type="button"
              className="admin-bulk-btn"
              disabled={busy}
              onClick={() => void batch("published", chosen)}
            >
              批量发布
            </button>
            <button
              type="button"
              className="admin-bulk-btn"
              disabled={busy}
              onClick={() => void batch("draft", chosen)}
            >
              转为草稿
            </button>
            <button
              type="button"
              className="admin-bulk-btn"
              disabled={busy}
              onClick={() => {
                setMoveTarget("");
                setMoveOpen(true);
              }}
            >
              移动分类
            </button>
            <button
              type="button"
              className="admin-bulk-btn admin-danger-text"
              disabled={busy}
              onClick={() => remove(chosen)}
            >
              批量删除
            </button>
            <button
              type="button"
              className="admin-button ghost small admin-bulk-cancel"
              disabled={busy}
              onClick={() => setSelected([])}
            >
              取消选择
            </button>
          </div>
        )}

        <div className="admin-table-scroll">
          <table className="admin-data-table">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sortDir = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        className={colClass[header.column.id] || ""}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            className="admin-th-sort"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                            {sortDir === "asc" ? (
                              <ArrowUp
                                size={12}
                                className="admin-sort-icon active"
                              />
                            ) : sortDir === "desc" ? (
                              <ArrowDown
                                size={12}
                                className="admin-sort-icon active"
                              />
                            ) : (
                              <ArrowUpDown
                                size={12}
                                className="admin-sort-icon"
                              />
                            )}
                          </button>
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.map((row) => {
                const site = row.original;
                const isSelected = selected.includes(site.id);
                return (
                  <tr
                    key={site.id}
                    className={isSelected ? "is-selected" : ""}
                    draggable={!!order && !busy}
                    onDragStart={() => setDragged(site.id)}
                    onDragOver={(e) => {
                      if (order) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (order)
                        moveOrder(
                          order.findIndex((s) => s.id === dragged),
                          row.index,
                        );
                    }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className={colClass[cell.column.id] || ""}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>

          {rows.length === 0 && (
            <div className="admin-empty">
              <Search size={24} strokeWidth={1.5} />
              <strong>
                {query || category || status
                  ? "没有匹配的网站"
                  : "目录还没有网站"}
              </strong>
              <p>
                {query || category || status
                  ? "试试其他关键词或清除筛选条件。"
                  : "添加第一个网站，开始整理你的导航。"}
              </p>
              <button
                type="button"
                className="admin-button secondary small"
                onClick={() => {
                  if (query || category || status) {
                    setQuery("");
                    setCategory("");
                    setStatus("");
                  } else edit("new");
                }}
              >
                {query || category || status ? "清除筛选" : "添加网站"}
              </button>
            </div>
          )}
        </div>

        {!order && (
          <div className="admin-table-footer">
            <span>
              显示第 {startRow}–{endRow} 条，共 {totalFiltered} 条记录
            </span>
            <div className="admin-pager">
              <span>每页</span>
              <select
                aria-label="每页显示条数"
                value={pagination.pageSize}
                onChange={(e) => {
                  table.setPageSize(Number(e.target.value));
                  setSelected([]);
                }}
              >
                <option value={20}>20 条</option>
                <option value={50}>50 条</option>
                <option value={100}>100 条</option>
              </select>
              <button
                type="button"
                className="admin-pager-btn"
                aria-label="上一页"
                disabled={!table.getCanPreviousPage()}
                onClick={() => {
                  table.previousPage();
                  setSelected([]);
                }}
              >
                <ChevronLeft size={14} />
                上一页
              </button>
              <span>
                {pagination.pageIndex + 1} / {pageCount}
              </span>
              <button
                type="button"
                className="admin-pager-btn"
                aria-label="下一页"
                disabled={!table.getCanNextPage()}
                onClick={() => {
                  table.nextPage();
                  setSelected([]);
                }}
              >
                下一页
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>

      {importOpen && (
        <LegacyImport
          data={data}
          mutate={mutate}
          confirm={confirm}
          setDirty={setDirty}
          issue={null}
          refresh={refresh}
          loading={loading}
          dirty={dirty}
          notify={notify}
          openMobileNav={openMobileNav}
          sites={legacy}
          close={() => setImportOpen(false)}
        />
      )}

      <Modal
        open={moveOpen}
        onClose={() => {
          if (!busy) setMoveOpen(false);
        }}
        title="移动网站"
        description={`为选中的 ${chosen.length} 个网站选择新的分类。`}
      >
        <div className="admin-modal-body">
          <label>
            目标分类
            <select
              value={moveTarget}
              onChange={(e) => setMoveTarget(e.target.value)}
            >
              <option value="">请选择</option>
              <CategoryOptions data={data} />
            </select>
          </label>
        </div>
        <div className="admin-modal-actions">
          <button
            type="button"
            className="admin-button secondary"
            disabled={busy}
            onClick={() => setMoveOpen(false)}
          >
            取消
          </button>
          <button
            type="button"
            className="admin-button"
            disabled={!moveTarget || busy}
            onClick={() => void batch("move", chosen, moveTarget)}
          >
            {busy ? "移动中…" : "移动网站"}
          </button>
        </div>
      </Modal>
    </>
  );
}

const blank = (data: PageProps["data"]): Site => ({
  id: "",
  name: "",
  description: "",
  url: "",
  categoryId: data.categories[0]?.id || "",
  color: "#5776cf",
  symbol: "",
  icon: "",
  iconType: "favicon",
  iconValue: "",
  tag: "",
  sortOrder: 0,
  status: "draft",
  version: 0,
});

export function SiteEditor({
  value,
  data,
  mutate,
  setDirty,
  issue,
  close,
  saved,
  editExisting,
}: PageProps & {
  value: Site | "new";
  close: () => void;
  saved: () => void;
  editExisting: (site: Site) => void;
}) {
  const [initial] = useState(() => (value === "new" ? blank(data) : value)),
    [form, setForm] = useState<Site>(initial),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [iconFailed, setIconFailed] = useState(false);

  useEffect(
    () => setIconFailed(false),
    [form.iconType, form.iconValue, form.url],
  );
  useEffect(() => {
    setDirty(JSON.stringify(form) !== JSON.stringify(initial));
    return () => setDirty(false);
  }, [form, initial, setDirty]);

  const change = <K extends keyof Site>(key: K, v: Site[K]) =>
    setForm({ ...form, [key]: v });
  const duplicate = data.sites.find(
    (s) =>
      s.id !== form.id &&
      s.url.replace(/\/$/, "") === form.url.trim().replace(/\/$/, ""),
  );

  const save = async (status: Site["status"]) => {
    setBusy(true);
    try {
      if (
        await mutate(
          () =>
            api(
              value === "new" ? "/admin/sites" : "/admin/sites/" + form.id,
              json(value === "new" ? "POST" : "PUT", {
                ...form,
                status,
                symbol: form.symbol || form.name.slice(0, 1),
              }),
            ),
          status === "published" ? "网站已发布" : "草稿已保存",
        )
      )
        saved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!busy && !uploading) close();
      }}
      title={value === "new" ? "添加网站" : "编辑网站"}
      description={
        value === "new"
          ? "把值得留下的网址，放进合适的位置。"
          : "修改将在保存后生效。"
      }
      drawer
    >
      <form
        className="admin-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void save(
            (((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)
              ?.dataset.status || form.status) as Site["status"],
          );
        }}
      >
        <div className="admin-editor-body">
          <fieldset className="admin-editor-fieldset" disabled={busy}>
            <h3>基本信息</h3>
          <label>
            网站名称
            <input
              autoFocus
              required
              maxLength={60}
              value={form.name}
              onChange={(e) => change("name", e.target.value)}
              placeholder="例如：MDN Web Docs"
            />
            <FieldError issue={issue} name="name" />
          </label>
          <label>
            网址
            <input
              type="url"
              required
              maxLength={2048}
              value={form.url}
              onChange={(e) => change("url", e.target.value)}
              placeholder="https://example.com"
            />
            <FieldError issue={issue} name="url" />
          </label>
          {duplicate && (
            <div className="admin-warning">
              <Copy size={15} />
              <span>此网址已收录为“{duplicate.name}”</span>
              <button type="button" onClick={() => editExisting(duplicate)}>
                查看记录
              </button>
            </div>
          )}
          <label>
            一句话介绍（选填）
            <textarea
              maxLength={200}
              rows={3}
              value={form.description}
              onChange={(e) => change("description", e.target.value)}
              placeholder="告诉访客，这个网站能做什么（可留空）"
            />
            <span className="admin-field-hint">
              {form.description.length} / 200
            </span>
            <FieldError issue={issue} name="description" />
          </label>
          <label>
            所属分类
            <select
              required
              value={form.categoryId}
              onChange={(e) => change("categoryId", e.target.value)}
            >
              <option value="">请选择分类</option>
              <CategoryOptions data={data} />
            </select>
            <FieldError issue={issue} name="categoryId" />
          </label>
          <h3>展示样式</h3>
          <IconField
            form={form}
            onChange={setForm}
            uploading={uploading}
            setUploading={setUploading}
            mutate={mutate}
            issue={issue}
          />
          <label>
            标签（选填）
            <input
              maxLength={12}
              value={form.tag}
              onChange={(e) => change("tag", e.target.value)}
              placeholder="例如：常用"
            />
            <FieldError issue={issue} name="tag" />
          </label>
          <div className="admin-preview">
            <span>卡片预览</span>
            <div>
              <SiteMark
                site={{ ...form, name: form.name || "网站名称" }}
                onImageState={(loaded) => setIconFailed(!loaded)}
              />
              <div>
                <strong>
                  {form.name || "网站名称"}
                  <ArrowUpRight size={13} />
                </strong>
                {form.description && <p>{form.description}</p>}
              </div>
            </div>
          </div>
          {iconFailed && (
            <p className="admin-field-hint" role="status">
              图标加载失败，当前显示备用文字标识。请检查链接或上传图片。
            </p>
          )}
          {value !== "new" && (
            <label className="admin-check-label">
              <input
                type="checkbox"
                checked={form.status === "published"}
                onChange={(e) =>
                  change("status", e.target.checked ? "published" : "draft")
                }
              />
              发布到前台
            </label>
          )}
          <p className="admin-field-hint">
            草稿仅管理员可见。分类隐藏时，已发布的网站也不会显示。
          </p>
          {issue && (
            <p role="alert" className="admin-field-error">
              {issue.message}
            </p>
          )}
          </fieldset>
        </div>
        <div className="admin-editor-footer">
          <button
            type="button"
            className="admin-button secondary"
            disabled={busy || uploading}
            onClick={close}
          >
            取消
          </button>
          <div>
            {value === "new" && (
              <button
                type="submit"
                className="admin-button secondary"
                disabled={busy || uploading || !!duplicate}
                data-status="draft"
              >
                <Check size={14} />
                保存草稿
              </button>
            )}
            <button
              type="submit"
              className="admin-button"
              data-status={value === "new" ? "published" : form.status}
              disabled={busy || uploading || !!duplicate}
            >
              {busy
                ? "保存中…"
                : value === "new"
                  ? "发布网站"
                  : form.status === "published"
                    ? "保存并发布"
                    : "保存修改"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function canonical(raw: string) {
  try {
    return new URL(raw).href;
  } catch {
    return raw.trim();
  }
}

function legacyCandidates(data: PageProps["data"]): Site[] {
  try {
    const raw: unknown = JSON.parse(
      localStorage.getItem("shiyepages-custom") || "[]",
    );
    if (!Array.isArray(raw)) return [];
    const seen = new Set(data.sites.map((s) => canonical(s.url)));
    return raw.flatMap((v: Record<string, unknown>) => {
      if (
        !v ||
        typeof v.name !== "string" ||
        typeof v.url !== "string" ||
        typeof v.description !== "string" ||
        seen.has(canonical(v.url))
      )
        return [];
      seen.add(canonical(v.url));
      const root = data.categories.find(
        (c) => !c.parentId && c.name === v.category,
      );
      const child = data.categories.find(
        (c) => c.parentId === root?.id && c.name === v.subcategory,
      );
      return [
        {
          id: typeof v.id === "string" ? v.id : "",
          name: v.name,
          url: v.url,
          description: v.description,
          categoryId: child?.id || root?.id || "",
          color:
            typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color)
              ? v.color
              : "#5776cf",
          symbol: typeof v.symbol === "string" ? v.symbol : "",
          icon: "",
          tag: "",
          sortOrder: 0,
          status: "draft" as const,
          version: 0,
        },
      ];
    });
  } catch {
    return [];
  }
}

function LegacyImport({
  sites,
  data,
  mutate,
  confirm,
  setDirty,
  close,
}: PageProps & { sites: Site[]; close: () => void }) {
  const [initial] = useState(() => sites.slice(0, 200)),
    [rows, setRows] = useState(initial),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const changed = JSON.stringify(rows) !== JSON.stringify(initial);
  useEffect(() => {
    setDirty(changed);
    return () => setDirty(false);
  }, [changed, setDirty]);
  const dismiss = () => {
    if (busy) return;
    if (changed)
      confirm({
        title: "放弃导入中的修改？",
        description: "本机原始数据会保留。",
        label: "放弃修改",
        action: close,
      });
    else close();
  };
  return (
    <Modal
      open
      onClose={dismiss}
      title="导入本机旧网站"
      description="检查分类后导入为草稿。原始浏览器数据会保留，不会自动发布。"
      drawer
    >
      <form
        className="admin-editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMessage("");
          try {
            if (
              await mutate(
                () => api("/admin/sites/import", json("POST", { sites: rows })),
                "旧网站已导入为草稿",
              )
            ) {
              setDirty(false);
              close();
            } else
              setMessage(
                "导入未完成，所有记录均未写入。请检查名称、网址和分类后重试。",
              );
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="admin-editor-body">
          <fieldset className="admin-editor-fieldset" disabled={busy}>
            <div className="admin-info">
              本次导入 {rows.length} 条
              {sites.length > 200 ? "，剩余记录可在完成后继续导入" : ""}
              。收藏会通过原网站 ID 保持关联。
            </div>
            {rows.map((site, index) => (
              <div className="admin-import-item" key={site.id || index}>
                <strong>{site.name}</strong>
                <p>{site.url}</p>
                <label>
                  所属分类
                  <select
                    required
                    value={site.categoryId}
                    onChange={(e) =>
                      setRows((v) =>
                        v.map((s, i) =>
                          i === index
                            ? { ...s, categoryId: e.target.value }
                            : s,
                        ),
                      )
                    }
                  >
                    <option value="">请选择分类</option>
                    <CategoryOptions data={data} />
                  </select>
                </label>
              </div>
            ))}
            {message && (
              <p className="admin-field-error" role="alert">
                {message}
              </p>
            )}
          </fieldset>
        </div>
        <div className="admin-editor-footer">
          <button
            type="button"
            className="admin-button secondary"
            disabled={busy}
            onClick={dismiss}
          >
            取消
          </button>
          <button className="admin-button" disabled={busy || !rows.length}>
            {busy ? "导入中…" : "导入为草稿"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
