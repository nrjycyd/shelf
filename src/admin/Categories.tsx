import { useEffect, useState } from "react";
import {
  Plus,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Pencil,
  Trash2,
  GripVertical,
  FolderTree,
} from "lucide-react";
import { api, json } from "../lib/api";
import type { Category } from "../lib/types";
import { getIcon, iconMap } from "../lib/icons";
import { Modal, FieldError } from "./Admin";
import type { PageProps } from "./Admin";
export function CategoriesPage({
  data,
  mutate,
  confirm,
  setDirty,
  edit,
}: PageProps & {
  edit: (category: Category | "new", parent?: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<string[]>([]),
    [pending, setPending] = useState<Category[] | null>(null),
    [busy, setBusy] = useState(false),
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
  const row = (c: Category, child = false) => {
    const children = siblings(c.id),
      list = siblings(c.parentId),
      index = list.findIndex((v) => v.id === c.id),
      Icon = getIcon(c.icon);
    const ownCount = data.sites.filter((s) => s.categoryId === c.id).length,
      count =
        ownCount +
        data.sites.filter((s) =>
          children.some((child) => child.id === s.categoryId),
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
        <GripVertical size={15} className="admin-grip" />
        <button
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
              <ChevronRight size={16} />
            ) : (
              <ChevronDown size={16} />
            )
          ) : (
            <span />
          )}
        </button>
        <span className="admin-category-icon">
          <Icon size={18} />
        </span>
        <div className="admin-category-name">
          <strong>{c.name}</strong>
          <span>
            {child ? "二级分类" : `${children.length} 个子分类`} · {count}{" "}
            个网站
          </span>
        </div>
        <span className={"admin-status " + (c.enabled ? "published" : "draft")}>
          <span />
          {c.enabled ? "可见" : "已隐藏"}
        </span>
        <div className="admin-row-actions">
          <button
            className="admin-icon-button"
            aria-label={"上移 " + c.name}
            disabled={index === 0 || busy}
            onClick={() => move(c.id, -1)}
          >
            <ArrowUp size={16} />
          </button>
          <button
            className="admin-icon-button"
            aria-label={"下移 " + c.name}
            disabled={index === list.length - 1 || busy}
            onClick={() => move(c.id, 1)}
          >
            <ArrowDown size={16} />
          </button>
          {!child && (
            <button
              className="admin-icon-button"
              aria-label={"为 " + c.name + " 添加子分类"}
              disabled={!!pending}
              onClick={() => edit("new", c.id)}
            >
              <Plus size={16} />
            </button>
          )}
          <button
            className="admin-icon-button"
            aria-label={"编辑 " + c.name}
            disabled={!!pending}
            onClick={() => edit(c)}
          >
            <Pencil size={16} />
          </button>
          <button
            className="admin-icon-button admin-danger-text"
            aria-label={"删除 " + c.name}
            disabled={!!pending}
            onClick={() => remove(c)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    );
  };
  return (
    <>
      <div className="admin-section-toolbar">
        <p>
          共 {categories.filter((c) => !c.parentId).length} 个一级分类，
          {categories.filter((c) => c.parentId).length} 个二级分类
        </p>
        <button
          className="admin-button"
          disabled={!!pending}
          onClick={() => edit("new")}
        >
          <Plus size={17} />
          添加分类
        </button>
      </div>
      <div className="admin-info">
        <FolderTree size={17} />
        <span>
          拖动或使用上下箭头调整同级顺序。隐藏一级分类会同时隐藏其下的网站。
        </span>
      </div>
      {pending && (
        <div className="admin-sort-banner">
          <span>排序尚未保存</span>
          <div>
            <button
              className="admin-button secondary small"
              disabled={busy}
              onClick={() => setPending(null)}
            >
              取消排序
            </button>
            <button
              className="admin-button small"
              disabled={busy}
              onClick={() => void save()}
            >
              {busy ? "保存中…" : "保存排序"}
            </button>
          </div>
        </div>
      )}
      <div className="admin-category-tree">
        {siblings("").map((c) => (
          <section key={c.id}>
            {row(c)}
            {!collapsed.includes(c.id) &&
              siblings(c.id).map((child) => row(child, true))}
          </section>
        ))}
        {!categories.length && (
          <div className="admin-empty">
            <FolderTree size={28} />
            <strong>先给网站一个位置</strong>
            <p>添加一级分类后，可以继续细分子分类。</p>
            <button className="admin-button" onClick={() => edit("new")}>
              添加分类
            </button>
          </div>
        )}
      </div>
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
            enabled: true,
            sortOrder: 0,
            version: 0,
          }
        : value,
    ),
    [form, setForm] = useState(initial),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setDirty(JSON.stringify(form) !== JSON.stringify(initial));
    return () => setDirty(false);
  }, [form, initial, setDirty]);
  const children = data.categories.some((c) => c.parentId === form.id);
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
        <fieldset className="admin-editor-body" disabled={busy}>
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
            分类图标
            <select
              value={form.icon}
              onChange={(e) => setForm({ ...form, icon: e.target.value })}
            >
              {Object.keys(iconMap).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <FieldError issue={issue} name="icon" />
          </label>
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
          <button className="admin-button" disabled={busy}>
            {busy ? "保存中…" : "保存分类"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
