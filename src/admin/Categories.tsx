import { useEffect, useState } from "react";
import {
  Plus,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
  Pencil,
  Trash2,
  GripVertical,
  FolderTree,
  RefreshCw,
  PanelLeftOpen,
  Upload,
} from "lucide-react";
import { ApiError, api, json, uploadIcon } from "../lib/api";
import type { Category } from "../lib/types";
import { CategoryIcon, iconMap, isIconifyName } from "../lib/icons";
import { Modal, FieldError } from "./Admin";
import type { PageProps } from "./Admin";

const CATEGORY_ICONIFY_EXAMPLES = [
  "lucide:rocket",
  "lucide:bot",
  "mdi:tools",
  "mdi:palette-outline",
  "solar:code-square-linear",
  "logos:python",
];

export function CategoriesPage({
  data,
  mutate,
  confirm,
  setDirty,
  refresh,
  loading,
  dirty,
  openMobileNav,
  edit,
}: PageProps & {
  edit: (category: Category | "new", parent?: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<string[]>([]),
    [pending, setPending] = useState<Category[] | null>(null),
    [busy, setBusy] = useState(false),
    [togglingId, setTogglingId] = useState(""),
    [dragged, setDragged] = useState("");

  const categories = pending || data.categories;

  useEffect(() => {
    if (pending) setDirty(true);
    return () => {
      if (pending) setDirty(false);
    };
  }, [pending, setDirty]);

  const siblings = (parent: string) =>
    categories.filter((c) => c.parentId === parent);

  const move = (id: string, offset: number) => {
    const c = categories.find((c) => c.id === id)!;
    const list = siblings(c.parentId);
    const index = list.findIndex((c) => c.id === id),
      target = index + offset;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    setPending([
      ...categories.filter((v) => v.parentId !== c.parentId),
      ...list.map((v, i) => ({ ...v, sortOrder: i })),
    ]);
  };

  const save = async () => {
    setBusy(true);
    try {
      const groups = [...new Set(categories.map((c) => c.parentId))].map(
        (parentId) => ({
          parentId,
          items: siblings(parentId).map(({ id, version }) => ({ id, version })),
        }),
      );
      if (
        await mutate(
          () => api("/admin/categories/reorder", json("POST", { groups })),
          "分类排序已保存",
        )
      )
        setPending(null);
    } finally {
      setBusy(false);
    }
  };

  const toggleEnabled = async (c: Category) => {
    if (busy || pending || togglingId) return;
    setTogglingId(c.id);
    try {
      await mutate(
        () =>
          api(
            "/admin/categories/" + c.id,
            json("PUT", { ...c, enabled: !c.enabled }),
          ),
        !c.enabled ? `已显示“${c.name}”` : `已隐藏“${c.name}”`,
      );
    } finally {
      setTogglingId("");
    }
  };

  const remove = (c: Category) => {
    const children = data.categories.filter((v) => v.parentId === c.id);
    const ids = [c.id, ...children.map((v) => v.id)];
    const count = data.sites.filter((s) => ids.includes(s.categoryId)).length;
    if (children.length || count) {
      confirm({
        title: "这个分类还不能删除",
        description: `“${c.name}”下有 ${children.length} 个子分类、${count} 个网站。请先移动网站或子分类，再删除空分类。`,
        label: "知道了",
        action: () => {},
      });
      return;
    }
    confirm({
      title: `删除“${c.name}”？`,
      description: "空分类删除后无法撤销。",
      label: "删除分类",
      danger: true,
      action: async () => {
        await mutate(
          () =>
            api(
              "/admin/categories/" + c.id,
              json("DELETE", { version: c.version }),
            ),
          "分类已删除",
        );
      },
    });
  };

  const topCount = categories.filter((c) => !c.parentId).length;
  const childCount = categories.filter((c) => !!c.parentId).length;

  const row = (c: Category, child = false) => {
    const children = siblings(c.id),
      list = siblings(c.parentId),
      index = list.findIndex((v) => v.id === c.id);
    const ownCount = data.sites.filter((s) => s.categoryId === c.id).length,
      count =
        ownCount +
        data.sites.filter((s) =>
          children.some((childCat) => childCat.id === s.categoryId),
        ).length;

    return (
      <div
        key={c.id}
        className={"admin-category-row " + (child ? "is-child" : "")}
        draggable={!busy}
        onDragStart={() => setDragged(c.id)}
        onDragOver={(e) => {
          const from = categories.find((v) => v.id === dragged);
          if (from?.parentId === c.parentId) e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          const from = list.findIndex((v) => v.id === dragged);
          if (from >= 0) move(dragged, index - from);
        }}
      >
        <GripVertical size={14} className="admin-grip" />
        <button
          type="button"
          className="admin-icon-button"
          disabled={!children.length}
          aria-label={(collapsed.includes(c.id) ? "展开 " : "收起 ") + c.name}
          aria-expanded={
            children.length ? !collapsed.includes(c.id) : undefined
          }
          onClick={() =>
            setCollapsed((v) =>
              v.includes(c.id) ? v.filter((id) => id !== c.id) : [...v, c.id],
            )
          }
        >
          {children.length ? (
            collapsed.includes(c.id) ? (
              <ChevronRight size={14} />
            ) : (
              <ChevronDown size={14} />
            )
          ) : (
            <span />
          )}
        </button>
        <span className="admin-category-icon">
          <CategoryIcon
            icon={c.icon}
            iconType={c.iconType}
            iconValue={c.iconValue}
            size={14.5}
          />
        </span>
        <div className="admin-category-name">
          <strong>{c.name}</strong>
          {!child && children.length > 0 && (
            <span className="admin-site-tag">{children.length} 子项</span>
          )}
        </div>
        <span className="admin-category-count">{count} 个网站</span>
        <div>
          <button
            type="button"
            className={"admin-status " + (c.enabled ? "published" : "draft")}
            disabled={busy || !!pending || togglingId === c.id}
            title={c.enabled ? "点击隐藏分类" : "点击在前台显示"}
            onClick={() => void toggleEnabled(c)}
          >
            <span />
            {togglingId === c.id ? "切换中…" : c.enabled ? "可见" : "已隐藏"}
          </button>
        </div>
        <div className="admin-row-actions">
          <button
            type="button"
            className="admin-icon-button"
            aria-label={"上移 " + c.name}
            title="上移"
            disabled={index === 0 || busy}
            onClick={() => move(c.id, -1)}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            className="admin-icon-button"
            aria-label={"下移 " + c.name}
            title="下移"
            disabled={index === list.length - 1 || busy}
            onClick={() => move(c.id, 1)}
          >
            <ArrowDown size={14} />
          </button>
          {!child && (
            <button
              type="button"
              className="admin-icon-button"
              aria-label={"为 " + c.name + " 添加子分类"}
              title="添加子分类"
              disabled={!!pending}
              onClick={() => edit("new", c.id)}
            >
              <Plus size={14} />
            </button>
          )}
          <button
            type="button"
            className="admin-icon-button"
            aria-label={"编辑 " + c.name}
            title="编辑"
            disabled={!!pending}
            onClick={() => edit(c)}
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            className="admin-icon-button admin-danger-text"
            aria-label={"删除 " + c.name}
            title="删除"
            disabled={!!pending}
            onClick={() => remove(c)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    );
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
            <FolderTree size={15} />
          </span>
          <h1>分类管理</h1>
          <div className="admin-kpi-pills">
            <span className="admin-kpi-pill">
              一级 <b>{topCount}</b>
            </span>
            <span className="admin-kpi-pill">
              二级 <b>{childCount}</b>
            </span>
          </div>
        </div>
        <div className="admin-ws-actions">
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
            disabled={!!pending}
            onClick={() => edit("new")}
          >
            <Plus size={15} />
            添加分类
          </button>
        </div>
      </header>

      <section className="admin-table-card">
        {pending && (
          <div className="admin-order-banner">
            <span>分类顺序已调整但尚未保存</span>
            <div>
              <button
                type="button"
                className="admin-button secondary small"
                disabled={busy}
                onClick={() => setPending(null)}
              >
                取消排序
              </button>
              <button
                type="button"
                className="admin-button small"
                disabled={busy}
                onClick={() => void save()}
              >
                {busy ? "保存中…" : "保存排序"}
              </button>
            </div>
          </div>
        )}

        <div className="admin-cat-head">
          <span />
          <span />
          <span />
          <span>分类层级（支持拖拽同级排序）</span>
          <span>站点数</span>
          <span>可见性</span>
          <span style={{ textAlign: "right" }}>操作</span>
        </div>

        <div>
          {siblings("").map((c) => (
            <div key={c.id}>
              {row(c)}
              {!collapsed.includes(c.id) &&
                siblings(c.id).map((child) => row(child, true))}
            </div>
          ))}
          {!categories.length && (
            <div className="admin-empty">
              <FolderTree size={24} />
              <strong>先给网站一个位置</strong>
              <p>添加一级分类后，可以继续细分子分类。</p>
              <button
                type="button"
                className="admin-button small"
                onClick={() => edit("new")}
              >
                添加分类
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export function CategoryEditor({
  value,
  parent,
  data,
  mutate,
  setDirty,
  issue,
  close,
  saved,
}: PageProps & {
  value: Category | "new";
  parent: string;
  close: () => void;
  saved: () => void;
}) {
  const [initial] = useState<Category>(() =>
      value === "new"
        ? {
            id: "",
            name: "",
            parentId: parent,
            icon: "Compass",
            iconType: "builtin",
            iconValue: "",
            enabled: true,
            sortOrder: 0,
            version: 0,
          }
        : {
            ...value,
            iconType: value.iconType || "builtin",
            iconValue: value.iconValue || "",
          },
    ),
    [form, setForm] = useState(initial),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false);

  useEffect(() => {
    setDirty(JSON.stringify(form) !== JSON.stringify(initial));
    return () => setDirty(false);
  }, [form, initial, setDirty]);

  const children = data.categories.some((c) => c.parentId === form.id);
  const iconType = form.iconType || "builtin";
  const isCustomIcon = iconType === "image" || iconType === "iconify";

  const setCustomIconValue = (raw: string) =>
    setForm((curr) => ({
      ...curr,
      iconType: isIconifyName(raw) ? "iconify" : "image",
      iconValue: raw,
    }));

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) close();
      }}
      title={value === "new" ? "添加分类" : "编辑分类"}
      description="清晰的名字，让网站更容易被找到。"
      drawer
    >
      <form
        className="admin-editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            if (
              await mutate(
                () =>
                  api(
                    value === "new"
                      ? "/admin/categories"
                      : "/admin/categories/" + form.id,
                    json(value === "new" ? "POST" : "PUT", form),
                  ),
                "分类已保存",
              )
            )
              saved();
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset className="admin-editor-body" disabled={busy || uploading}>
          <div className="admin-cat-preview-card">
            <span className="admin-cat-preview-icon">
              <CategoryIcon
                icon={form.icon}
                iconType={form.iconType}
                iconValue={form.iconValue}
                size={18}
              />
            </span>
            <div className="admin-cat-preview-text">
              <strong>{form.name.trim() || "分类预览"}</strong>
              <span>
                {iconType === "iconify"
                  ? `Iconify · ${form.iconValue || "未填写"}`
                  : iconType === "image"
                    ? "自定义图片图标"
                    : `内置图标 · ${form.icon || "Compass"}`}
              </span>
            </div>
          </div>

          <label>
            分类名称
            <input
              autoFocus
              required
              maxLength={30}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="例如：开发工具"
            />
            <FieldError issue={issue} name="name" />
          </label>
          <label>
            所属层级
            <select
              value={form.parentId}
              disabled={children}
              onChange={(e) => setForm({ ...form, parentId: e.target.value })}
            >
              <option value="">一级分类</option>
              {data.categories
                .filter((c) => !c.parentId && c.id !== form.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} 下的二级分类
                  </option>
                ))}
            </select>
            <FieldError issue={issue} name="parentId" />
          </label>
          {children && (
            <p className="admin-field-hint">
              此分类下有子分类，迁移子分类后才能修改层级。
            </p>
          )}

          <label>
            图标来源
            <select
              value={isCustomIcon ? "custom" : "builtin"}
              onChange={(e) => {
                const mode = e.target.value;
                if (mode === "builtin") {
                  setForm({
                    ...form,
                    iconType: "builtin",
                    iconValue: "",
                    icon: form.icon || "Compass",
                  });
                } else {
                  setForm({
                    ...form,
                    iconType: isIconifyName(form.iconValue || "")
                      ? "iconify"
                      : "image",
                  });
                }
              }}
            >
              <option value="builtin">内置图标（Lucide）</option>
              <option value="custom">上传图片 / Iconify</option>
            </select>
            <FieldError issue={issue} name="iconType" />
          </label>

          {!isCustomIcon ? (
            <div className="admin-builtin-icon-picker">
              <div className="admin-builtin-grid" role="radiogroup" aria-label="选择内置图标">
                {(Object.keys(iconMap) as Array<keyof typeof iconMap>).map(
                  (name) => {
                    const Builtin = iconMap[name];
                    const selected = (form.icon || "Compass") === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        title={name}
                        className={
                          "admin-builtin-chip " + (selected ? "is-selected" : "")
                        }
                        onClick={() =>
                          setForm({ ...form, icon: name, iconType: "builtin" })
                        }
                      >
                        <Builtin size={15} />
                      </button>
                    );
                  },
                )}
              </div>
              <FieldError issue={issue} name="icon" />
            </div>
          ) : (
            <div className="admin-custom-icon">
              <label>
                图片地址或 Iconify 名称
                <input
                  maxLength={2048}
                  value={form.iconValue || ""}
                  onChange={(e) => setCustomIconValue(e.target.value)}
                  placeholder="/api/v1/icons/…、https://… 或 lucide:rocket"
                />
                <FieldError issue={issue} name="iconValue" />
              </label>
              <div className="admin-icon-examples">
                {CATEGORY_ICONIFY_EXAMPLES.map((name) => (
                  <button
                    type="button"
                    key={name}
                    className={
                      (form.iconValue || "").toLowerCase() === name
                        ? "is-selected"
                        : ""
                    }
                    onClick={() => setCustomIconValue(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="admin-icon-tools">
                <label className="admin-icon-upload">
                  <Upload size={14} />
                  {uploading ? "正在上传…" : "上传本地图片"}
                  <input
                    aria-label="上传分类图标"
                    type="file"
                    accept="image/png,image/jpeg,image/gif,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      setUploading(true);
                      try {
                        let result: { url: string } | undefined;
                        const ok = await mutate(async () => {
                          if (file.size > 2 * 1024 * 1024)
                            throw new ApiError(
                              "图片不得超过 2 MB",
                              400,
                              "file",
                            );
                          result = await uploadIcon(file);
                        }, "分类图标已上传");
                        if (ok && result) {
                          setForm((curr) => ({
                            ...curr,
                            iconType: "image",
                            iconValue: result!.url,
                          }));
                        }
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                </label>
                <a
                  href="https://icon-sets.iconify.design/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Iconify 图标库
                  <ArrowUpRight size={13} />
                </a>
              </div>
              <p className="admin-field-hint">
                支持 PNG、JPEG、GIF、WebP（≤2 MB），或输入任意 Iconify 名称（单色图标将自动适配深浅色与高亮主题色）。
              </p>
              <FieldError issue={issue} name="file" />
            </div>
          )}
          <label className="admin-check-label">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            />
            在前台显示
          </label>
          {!form.enabled && (
            <div className="admin-warning">
              保存后，此分类{!form.parentId ? "及其子分类" : ""}
              下的网站将从前台隐藏，数据会保留。
            </div>
          )}
          {issue && (
            <p className="admin-field-error" role="alert">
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
          <button className="admin-button" disabled={busy || uploading}>
            {busy ? "保存中…" : "保存分类"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
