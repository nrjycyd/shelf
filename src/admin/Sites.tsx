import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Pencil,
  Trash2,
  Check,
  Copy,
  Download,
} from "lucide-react";
import { api, json } from "../lib/api";
import type { Site } from "../lib/types";
import { categoryPath } from "../lib/types";
import { iconMap, SiteMark } from "../lib/icons";
import { Modal, FieldError } from "./Admin";
import type { PageProps } from "./Admin";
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
  edit,
}: PageProps & { edit: (site: Site | "new") => void }) {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [status, setStatus] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [page, setPage] = useState(1),
    [busy, setBusy] = useState(false),
    [moveOpen, setMoveOpen] = useState(false),
    [moveTarget, setMoveTarget] = useState(""),
    [order, setOrder] = useState<Site[] | null>(null),
    [dragged, setDragged] = useState(""),
    [importOpen, setImportOpen] = useState(false);
  const filtered = useMemo(
    () =>
      data.sites.filter(
        (s) =>
          (!query ||
            `${s.name} ${s.url} ${s.description}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (!category || s.categoryId === category) &&
          (!status || s.status === status),
      ),
    [data.sites, query, category, status],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 20)),
    current = Math.min(page, pages),
    shown = order || filtered.slice((current - 1) * 20, current * 20);
  useEffect(() => {
    setPage(1);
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
  const legacy = legacyCandidates(data);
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
  return (
    <>
      <div className="admin-toolbar">
        <div className="admin-search">
          <Search size={17} />
          <input
            aria-label="搜索网站"
            placeholder="搜索名称、网址或简介"
            value={query}
            disabled={!!order}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          aria-label="筛选分类"
          value={category}
          disabled={!!order}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">全部分类</option>
          <CategoryOptions data={data} />
        </select>
        <select
          aria-label="筛选发布状态"
          value={status}
          disabled={!!order}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">全部状态</option>
          <option value="published">已发布</option>
          <option value="draft">草稿</option>
        </select>
        <button
          className="admin-button admin-add"
          disabled={!!order}
          onClick={() => edit("new")}
        >
          <Plus size={17} />
          添加网站
        </button>
      </div>
      <div className="admin-list-meta">
        <span>
          共 {filtered.length} 个网站
          {selected.length > 0 && `，已选 ${selected.length} 个`}
        </span>
        {order ? (
          <div>
            <button
              className="admin-button secondary small"
              disabled={busy}
              onClick={() => setOrder(null)}
            >
              取消排序
            </button>
            <button
              className="admin-button small"
              disabled={busy}
              onClick={() => void batch("reorder", order, category)}
            >
              {busy ? "保存中…" : "保存排序"}
            </button>
          </div>
        ) : (
          <div>
            {legacy.length > 0 && (
              <button
                className="admin-text-button"
                onClick={() => setImportOpen(true)}
              >
                <Download size={14} />
                导入本机旧网站（{legacy.length}）
              </button>
            )}
            <button
              className="admin-text-button"
              disabled={!category || !!query || !!status || filtered.length < 2}
              onClick={() => {
                setSelected([]);
                setOrder([...filtered]);
              }}
            >
              调整分类内顺序
            </button>
          </div>
        )}
      </div>
      {order && (
        <div className="admin-info">
          拖动网站或使用上下箭头调整顺序，完成后保存。
        </div>
      )}
      {selected.length > 0 && !order && (
        <div className="admin-bulk">
          <span>{selected.length} 项已选</span>
          <button
            disabled={busy}
            onClick={() => void batch("published", chosen)}
          >
            发布
          </button>
          <button disabled={busy} onClick={() => void batch("draft", chosen)}>
            转为草稿
          </button>
          <button
            disabled={busy}
            onClick={() => {
              setMoveTarget("");
              setMoveOpen(true);
            }}
          >
            移动分类
          </button>
          <button
            disabled={busy}
            className="admin-danger-text"
            onClick={() => remove(chosen)}
          >
            删除
          </button>
          <button disabled={busy} onClick={() => setSelected([])}>
            取消选择
          </button>
        </div>
      )}
      <div className="admin-table-wrap">
        <table className="admin-sites-table">
          <thead>
            <tr>
              <th className="admin-checkbox-cell">
                {!order && (
                  <input
                    type="checkbox"
                    aria-label="选择当前页全部网站"
                    checked={
                      shown.length > 0 &&
                      shown.every((s) => selected.includes(s.id))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? shown.map((s) => s.id) : [],
                      )
                    }
                  />
                )}
              </th>
              <th>网站</th>
              <th>分类</th>
              <th>状态</th>
              <th className="admin-row-actions-heading">操作</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((site, index) => (
              <tr
                key={site.id}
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
                      index,
                    );
                }}
              >
                <td className="admin-checkbox-cell">
                  {order ? (
                    <GripVertical size={16} />
                  ) : (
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
                  )}
                </td>
                <td>
                  <div className="admin-site-summary">
                    <SiteMark site={site} />
                    <div>
                      <strong>
                        {site.name}
                        <a
                          href={site.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={"打开 " + site.name}
                        >
                          <ArrowUpRight size={13} />
                        </a>
                      </strong>
                      <span title={site.description}>{site.description}</span>
                      <small>{site.url}</small>
                    </div>
                  </div>
                </td>
                <td className="admin-category-cell">
                  {categoryPath(data.categories, site.categoryId)}
                </td>
                <td>
                  <span className={"admin-status " + site.status}>
                    <span />
                    {site.status === "published" ? "已发布" : "草稿"}
                  </span>
                </td>
                <td>
                  <div className="admin-row-actions">
                    {order ? (
                      <>
                        <button
                          className="admin-icon-button"
                          disabled={index === 0 || busy}
                          aria-label={"上移 " + site.name}
                          onClick={() => moveOrder(index, index - 1)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          className="admin-icon-button"
                          disabled={index === shown.length - 1 || busy}
                          aria-label={"下移 " + site.name}
                          onClick={() => moveOrder(index, index + 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="admin-icon-button"
                          aria-label={"编辑 " + site.name}
                          onClick={() => edit(site)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          className="admin-icon-button admin-danger-text"
                          disabled={busy}
                          aria-label={"删除 " + site.name}
                          onClick={() => remove([site])}
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <div className="admin-empty">
            <GlobeEmpty />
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
              className="admin-button secondary"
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
        <div className="admin-pagination">
          <span>每页 20 条</span>
          <div>
            <button
              className="admin-icon-button"
              aria-label="上一页"
              disabled={current === 1}
              onClick={() => {
                setPage(current - 1);
                setSelected([]);
              }}
            >
              <ChevronLeft size={17} />
            </button>
            <span>
              {current} / {pages}
            </span>
            <button
              className="admin-icon-button"
              aria-label="下一页"
              disabled={current === pages}
              onClick={() => {
                setPage(current + 1);
                setSelected([]);
              }}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      )}
      {importOpen && (
        <LegacyImport
          data={data}
          mutate={mutate}
          confirm={confirm}
          setDirty={setDirty}
          issue={null}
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
            className="admin-button secondary"
            disabled={busy}
            onClick={() => setMoveOpen(false)}
          >
            取消
          </button>
          <button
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
function GlobeEmpty() {
  return <Search size={27} strokeWidth={1.4} />;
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
    [busy, setBusy] = useState(false);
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
        if (!busy) close();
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
        <fieldset className="admin-editor-body" disabled={busy}>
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
            一句话介绍
            <textarea
              required
              maxLength={200}
              rows={3}
              value={form.description}
              onChange={(e) => change("description", e.target.value)}
              placeholder="告诉访客，这个网站能做什么"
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
          <div className="admin-form-grid">
            <label>
              图标
              <select
                value={form.icon}
                onChange={(e) => change("icon", e.target.value)}
              >
                <option value="">文字标识</option>
                {Object.keys(iconMap).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
              <FieldError issue={issue} name="icon" />
            </label>
            <label>
              图标颜色
              <input
                type="color"
                value={form.color}
                onChange={(e) => change("color", e.target.value)}
              />
              <FieldError issue={issue} name="color" />
            </label>
          </div>
          {!form.icon && (
            <label>
              文字标识
              <input
                maxLength={2}
                value={form.symbol}
                onChange={(e) => change("symbol", e.target.value)}
                placeholder="默认使用名称首字"
              />
              <FieldError issue={issue} name="symbol" />
            </label>
          )}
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
              <SiteMark site={{ ...form, name: form.name || "网站名称" }} />
              <div>
                <strong>
                  {form.name || "网站名称"}
                  <ArrowUpRight size={13} />
                </strong>
                <p>{form.description || "一句话介绍这个网站"}</p>
              </div>
            </div>
          </div>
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
        <div className="admin-editor-footer">
          <button
            type="button"
            className="admin-button secondary"
            disabled={busy}
            onClick={close}
          >
            取消
          </button>
          <div>
            {value === "new" && (
              <button
                type="submit"
                className="admin-button secondary"
                disabled={busy || !!duplicate}
                data-status="draft"
              >
                <Check size={15} />
                保存草稿
              </button>
            )}
            <button
              type="submit"
              className="admin-button"
              data-status={value === "new" ? "published" : form.status}
              disabled={busy || !!duplicate}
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
        <fieldset className="admin-editor-body" disabled={busy}>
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
                        i === index ? { ...s, categoryId: e.target.value } : s,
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
