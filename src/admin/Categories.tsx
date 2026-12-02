import { useEffect, useState } from "react";
import {
  Plus,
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
import { CategoryIcon, iconMap } from "../lib/icons";
import { Modal, FieldError } from "./Admin";
import type { PageProps } from "./Admin";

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
  const [pending, setPending] = useState<Category[] | null>(null),
    [busy, setBusy] = useState(false),
    [togglingId, setTogglingId] = useState(""),
    [dragged, setDragged] = useState(""),
    [activeParentId, setActiveParentId] = useState(""),
    [selectedParents, setSelectedParents] = useState<string[]>([]),
    [selectedChildren, setSelectedChildren] = useState<string[]>([]);

  const categories = pending || data.categories;
  const siblings = (parent: string) =>
    categories.filter((c) => c.parentId === parent);

  const topCategories = siblings("");
  const activeParent =
    topCategories.find((c) => c.id === activeParentId) ||
    topCategories[0] ||
    null;
  const currentParentId = activeParent?.id || "";
  const childCategories = currentParentId ? siblings(currentParentId) : [];

  useEffect(() => {
    if (pending) setDirty(true);
    return () => {
      if (pending) setDirty(false);
    };
  }, [pending, setDirty]);

  // Keep active parent and selections valid whenever data refreshes.
  useEffect(() => {
    const validIds = new Set(data.categories.map((c) => c.id));
    setSelectedParents((prev) => prev.filter((id) => validIds.has(id)));
    setSelectedChildren((prev) => prev.filter((id) => validIds.has(id)));
    if (
      activeParentId &&
      !data.categories.some((c) => !c.parentId && c.id === activeParentId)
    ) {
      setActiveParentId("");
    }
  }, [data.categories, activeParentId]);

  const selectParent = (id: string) => {
    if (id === currentParentId) return;
    setActiveParentId(id);
    setSelectedChildren([]);
  };

  const ownSitesCount = (catId: string) =>
    data.sites.filter((s) => s.categoryId === catId).length;

  const totalSitesOfParent = (parentId: string) => {
    const kids = siblings(parentId);
    const ids = new Set([parentId, ...kids.map((k) => k.id)]);
    return data.sites.filter((s) => ids.has(s.categoryId)).length;
  };

  const move = (id: string, offset: number) => {
    const c = categories.find((x) => x.id === id);
    if (!c) return;
    const list = siblings(c.parentId);
    const index = list.findIndex((v) => v.id === id),
      target = index + offset;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    setPending([
      ...categories.filter((v) => v.parentId !== c.parentId),
      ...list.map((v, i) => ({ ...v, sortOrder: i })),
    ]);
  };

  const saveOrder = async () => {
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

  const runBatch = async (
    action: "delete" | "show" | "hide" | "move",
    items: Category[],
    message: string,
    parentId = "",
  ) => {
    if (!items.length || busy || pending) return false;
    setBusy(true);
    try {
      return await mutate(
        () =>
          api(
            "/admin/categories/batch",
            json("POST", {
              action,
              parentId,
              items: items.map(({ id, version }) => ({ id, version })),
            }),
          ),
        message,
      );
    } finally {
      setBusy(false);
    }
  };

  const requestDelete = (targets: Category[], clearAfter?: () => void) => {
    if (!targets.length) return;
    const blocked: Array<{ name: string; count: number }> = [];
    let cascadeChildCount = 0;

    for (const c of targets) {
      if (!c.parentId) {
        const kids = siblings(c.id);
        const siteCount = totalSitesOfParent(c.id);
        if (siteCount > 0) blocked.push({ name: c.name, count: siteCount });
        cascadeChildCount += kids.length;
      } else {
        const siteCount = ownSitesCount(c.id);
        if (siteCount > 0) blocked.push({ name: c.name, count: siteCount });
      }
    }

    if (blocked.length > 0) {
      const detail = blocked
        .slice(0, 4)
        .map((b) => `“${b.name}”（${b.count} 站）`)
        .join("、");
      confirm({
        title: "部分分类下仍有网站，无法删除",
        description: `${detail}${blocked.length > 4 ? ` 等 ${blocked.length} 个分类` : ""}仍关联有网站。请先在「网站管理」迁移或删除对应网站，再删除空分类。`,
        label: "知道了",
        action: () => {},
      });
      return;
    }

    const isSingle = targets.length === 1;
    const single = targets[0];
    const title = isSingle
      ? `删除“${single.name}”？`
      : `批量删除选中的 ${targets.length} 个分类？`;
    const description =
      cascadeChildCount > 0
        ? `将同时删除下属的 ${cascadeChildCount} 个空二级分类，删除后无法撤销。`
        : "所选分类均为无网站空分类，删除后无法撤销。";

    confirm({
      title,
      description,
      label: isSingle ? "删除分类" : "确认批量删除",
      danger: true,
      action: async () => {
        const ok = await runBatch(
          "delete",
          targets,
          isSingle
            ? cascadeChildCount > 0
              ? `已删除“${single.name}”及 ${cascadeChildCount} 个空子分类`
              : `已删除“${single.name}”`
            : `已批量删除 ${targets.length} 个分类${cascadeChildCount > 0 ? `（含 ${cascadeChildCount} 个空子分类）` : ""}`,
        );
        if (ok) clearAfter?.();
      },
    });
  };

  const selectedParentItems = topCategories.filter((c) =>
    selectedParents.includes(c.id),
  );
  const selectedChildItems = childCategories.filter((c) =>
    selectedChildren.includes(c.id),
  );

  const allParentsSelected =
    topCategories.length > 0 &&
    topCategories.every((c) => selectedParents.includes(c.id));
  const allChildrenSelected =
    childCategories.length > 0 &&
    childCategories.every((c) => selectedChildren.includes(c.id));

  const topCount = topCategories.length;
  const childCount = categories.filter((c) => !!c.parentId).length;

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
            disabled={!!pending || busy}
            onClick={() => edit("new")}
          >
            <Plus size={15} />
            添加一级分类
          </button>
        </div>
      </header>

      {pending && (
        <div className="admin-order-banner admin-order-banner-card">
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
              onClick={() => void saveOrder()}
            >
              {busy ? "保存中…" : "保存排序"}
            </button>
          </div>
        </div>
      )}

      {!topCategories.length ? (
        <section className="admin-table-card">
          <div className="admin-empty">
            <FolderTree size={24} />
            <strong>先给网站一个位置</strong>
            <p>添加一级分类后，可以在右侧继续细分和管理它的二级分类。</p>
            <button
              type="button"
              className="admin-button small"
              onClick={() => edit("new")}
            >
              添加一级分类
            </button>
          </div>
        </section>
      ) : (
        <div className="admin-cat-split">
          {/* Left Pane: Master (Top-Level Categories) */}
          <section className="admin-cat-pane" aria-label="一级分类列表">
            <div className="admin-cat-pane-head">
              <div className="admin-cat-pane-title">
                <input
                  type="checkbox"
                  aria-label="全选一级分类"
                  checked={allParentsSelected}
                  disabled={!!pending || busy}
                  onChange={(e) =>
                    setSelectedParents(
                      e.target.checked ? topCategories.map((c) => c.id) : [],
                    )
                  }
                />
                <h2>一级分类</h2>
                <span>{topCount} 项 · 拖拽排序</span>
              </div>
              <button
                type="button"
                className="admin-button secondary small"
                disabled={!!pending || busy}
                onClick={() => edit("new")}
              >
                <Plus size={13.5} />
                一级
              </button>
            </div>

            {selectedParentItems.length > 0 && (
              <div className="admin-cat-bulk">
                <span>
                  已选 <b>{selectedParentItems.length}</b> 个一级
                </span>
                <div className="admin-cat-bulk-actions">
                  <button
                    type="button"
                    className="admin-button secondary small"
                    disabled={busy || !!pending}
                    onClick={async () => {
                      if (
                        await runBatch(
                          "show",
                          selectedParentItems,
                          `已显示 ${selectedParentItems.length} 个一级分类`,
                        )
                      )
                        setSelectedParents([]);
                    }}
                  >
                    显示
                  </button>
                  <button
                    type="button"
                    className="admin-button secondary small"
                    disabled={busy || !!pending}
                    onClick={async () => {
                      if (
                        await runBatch(
                          "hide",
                          selectedParentItems,
                          `已隐藏 ${selectedParentItems.length} 个一级分类`,
                        )
                      )
                        setSelectedParents([]);
                    }}
                  >
                    隐藏
                  </button>
                  <button
                    type="button"
                    className="admin-button danger small"
                    disabled={busy || !!pending}
                    onClick={() =>
                      requestDelete(selectedParentItems, () =>
                        setSelectedParents([]),
                      )
                    }
                  >
                    <Trash2 size={13} />
                    批量删除
                  </button>
                </div>
              </div>
            )}

            <div className="admin-cat-master-list">
              {topCategories.map((c, index) => {
                const kidCount = siblings(c.id).length;
                const siteCount = totalSitesOfParent(c.id);
                const isActive = c.id === currentParentId;
                const checked = selectedParents.includes(c.id);
                return (
                  <div
                    key={c.id}
                    className={
                      "admin-cat-master-row " + (isActive ? "is-active" : "")
                    }
                    draggable={!busy}
                    onClick={() => selectParent(c.id)}
                    onDragStart={() => setDragged(c.id)}
                    onDragOver={(e) => {
                      const from = categories.find((v) => v.id === dragged);
                      if (from && !from.parentId) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const fromIdx = topCategories.findIndex(
                        (v) => v.id === dragged,
                      );
                      if (fromIdx >= 0 && fromIdx !== index) {
                        move(dragged, index - fromIdx);
                      }
                      setDragged("");
                    }}
                  >
                    <GripVertical size={13.5} className="admin-grip" />
                    <input
                      type="checkbox"
                      aria-label={"选择 " + c.name}
                      checked={checked}
                      disabled={!!pending || busy}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setSelectedParents((prev) =>
                          e.target.checked
                            ? [...prev, c.id]
                            : prev.filter((id) => id !== c.id),
                        )
                      }
                    />
                    <span className="admin-category-icon">
                      <CategoryIcon
                        icon={c.icon}
                        iconType={c.iconType}
                        iconValue={c.iconValue}
                        size={14.5}
                      />
                    </span>
                    <div className="admin-cat-master-info">
                      <div className="admin-cat-master-name">
                        <strong>{c.name}</strong>
                        <span
                          className={
                            "admin-cat-sub-badge " +
                            (kidCount === 0 ? "is-empty" : "")
                          }
                        >
                          {kidCount} 子项
                        </span>
                      </div>
                      <div className="admin-cat-master-meta">
                        <span>{siteCount} 个网站</span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          className={
                            "admin-cat-inline-vis " +
                            (c.enabled ? "is-on" : "is-off")
                          }
                          disabled={busy || !!pending || togglingId === c.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleEnabled(c);
                          }}
                        >
                          {togglingId === c.id
                            ? "切换中…"
                            : c.enabled
                              ? "前台可见"
                              : "已隐藏"}
                        </button>
                      </div>
                    </div>
                    <div
                      className="admin-row-actions admin-cat-master-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="admin-icon-button"
                        aria-label={"上移 " + c.name}
                        title="上移"
                        disabled={index === 0 || busy}
                        onClick={() => move(c.id, -1)}
                      >
                        <ArrowUp size={13.5} />
                      </button>
                      <button
                        type="button"
                        className="admin-icon-button"
                        aria-label={"下移 " + c.name}
                        title="下移"
                        disabled={index === topCategories.length - 1 || busy}
                        onClick={() => move(c.id, 1)}
                      >
                        <ArrowDown size={13.5} />
                      </button>
                      <button
                        type="button"
                        className="admin-icon-button"
                        aria-label={"编辑 " + c.name}
                        title="编辑"
                        disabled={!!pending || busy}
                        onClick={() => edit(c)}
                      >
                        <Pencil size={13.5} />
                      </button>
                      <button
                        type="button"
                        className="admin-icon-button admin-danger-text"
                        aria-label={"删除 " + c.name}
                        title="删除"
                        disabled={!!pending || busy}
                        onClick={() =>
                          requestDelete([c], () =>
                            setSelectedParents((prev) =>
                              prev.filter((id) => id !== c.id),
                            ),
                          )
                        }
                      >
                        <Trash2 size={13.5} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Pane: Detail (Subcategories of Active Parent) */}
          <section className="admin-cat-pane" aria-label="二级分类列表">
            <div className="admin-cat-pane-head">
              <div className="admin-cat-pane-title">
                {activeParent && (
                  <span className="admin-category-icon">
                    <CategoryIcon
                      icon={activeParent.icon}
                      iconType={activeParent.iconType}
                      iconValue={activeParent.iconValue}
                      size={14.5}
                    />
                  </span>
                )}
                <h2>
                  {activeParent
                    ? `${activeParent.name} · 二级分类`
                    : "二级分类"}
                </h2>
                <span>{childCategories.length} 项</span>
              </div>
              {activeParent && (
                <button
                  type="button"
                  className="admin-button small"
                  disabled={!!pending || busy}
                  onClick={() => edit("new", activeParent.id)}
                >
                  <Plus size={14} />
                  添加二级分类
                </button>
              )}
            </div>

            {selectedChildItems.length > 0 && (
              <div className="admin-cat-bulk">
                <span>
                  已选 <b>{selectedChildItems.length}</b> 个二级分类
                </span>
                <div className="admin-cat-bulk-actions">
                  {topCategories.length > 1 && (
                    <select
                      className="admin-cat-move-select"
                      aria-label="迁移到其他一级分类"
                      defaultValue=""
                      disabled={busy || !!pending}
                      onChange={async (e) => {
                        const targetParent = e.target.value;
                        e.target.value = "";
                        if (!targetParent) return;
                        const targetName =
                          topCategories.find((p) => p.id === targetParent)
                            ?.name || "";
                        if (
                          await runBatch(
                            "move",
                            selectedChildItems,
                            `已将 ${selectedChildItems.length} 个二级分类迁移至“${targetName}”`,
                            targetParent,
                          )
                        ) {
                          setSelectedChildren([]);
                        }
                      }}
                    >
                      <option value="">迁移到其他一级…</option>
                      {topCategories
                        .filter((p) => p.id !== currentParentId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            → {p.name}
                          </option>
                        ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="admin-button secondary small"
                    disabled={busy || !!pending}
                    onClick={async () => {
                      if (
                        await runBatch(
                          "show",
                          selectedChildItems,
                          `已显示 ${selectedChildItems.length} 个二级分类`,
                        )
                      )
                        setSelectedChildren([]);
                    }}
                  >
                    显示
                  </button>
                  <button
                    type="button"
                    className="admin-button secondary small"
                    disabled={busy || !!pending}
                    onClick={async () => {
                      if (
                        await runBatch(
                          "hide",
                          selectedChildItems,
                          `已隐藏 ${selectedChildItems.length} 个二级分类`,
                        )
                      )
                        setSelectedChildren([]);
                    }}
                  >
                    隐藏
                  </button>
                  <button
                    type="button"
                    className="admin-button danger small"
                    disabled={busy || !!pending}
                    onClick={() =>
                      requestDelete(selectedChildItems, () =>
                        setSelectedChildren([]),
                      )
                    }
                  >
                    <Trash2 size={13} />
                    批量删除
                  </button>
                </div>
              </div>
            )}

            {childCategories.length > 0 ? (
              <>
                <div className="admin-cat-detail-head">
                  <span />
                  <input
                    type="checkbox"
                    aria-label="全选当前二级分类"
                    checked={allChildrenSelected}
                    disabled={!!pending || busy}
                    onChange={(e) =>
                      setSelectedChildren(
                        e.target.checked
                          ? childCategories.map((c) => c.id)
                          : [],
                      )
                    }
                  />
                  <span />
                  <span>二级分类名称（同级可拖拽排序）</span>
                  <span>站点数</span>
                  <span>可见性</span>
                  <span style={{ textAlign: "right" }}>操作</span>
                </div>

                <div>
                  {childCategories.map((c, index) => {
                    const count = ownSitesCount(c.id);
                    const checked = selectedChildren.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        className="admin-cat-detail-row"
                        draggable={!busy}
                        onDragStart={() => setDragged(c.id)}
                        onDragOver={(e) => {
                          const from = categories.find((v) => v.id === dragged);
                          if (from?.parentId === currentParentId) {
                            e.preventDefault();
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const fromIdx = childCategories.findIndex(
                            (v) => v.id === dragged,
                          );
                          if (fromIdx >= 0 && fromIdx !== index) {
                            move(dragged, index - fromIdx);
                          }
                          setDragged("");
                        }}
                      >
                        <GripVertical size={13.5} className="admin-grip" />
                        <input
                          type="checkbox"
                          aria-label={"选择 " + c.name}
                          checked={checked}
                          disabled={!!pending || busy}
                          onChange={(e) =>
                            setSelectedChildren((prev) =>
                              e.target.checked
                                ? [...prev, c.id]
                                : prev.filter((id) => id !== c.id),
                            )
                          }
                        />
                        <span className="admin-category-icon">
                          <CategoryIcon
                            icon={c.icon}
                            iconType={c.iconType}
                            iconValue={c.iconValue}
                            size={14}
                          />
                        </span>
                        <div className="admin-category-name">
                          <strong>{c.name}</strong>
                        </div>
                        <span className="admin-category-count">
                          {count} 个网站
                        </span>
                        <div>
                          <button
                            type="button"
                            className={
                              "admin-status " +
                              (c.enabled ? "published" : "draft")
                            }
                            disabled={
                              busy || !!pending || togglingId === c.id
                            }
                            title={
                              c.enabled ? "点击隐藏分类" : "点击在前台显示"
                            }
                            onClick={() => void toggleEnabled(c)}
                          >
                            <span />
                            {togglingId === c.id
                              ? "切换中…"
                              : c.enabled
                                ? "可见"
                                : "已隐藏"}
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
                            <ArrowUp size={13.5} />
                          </button>
                          <button
                            type="button"
                            className="admin-icon-button"
                            aria-label={"下移 " + c.name}
                            title="下移"
                            disabled={
                              index === childCategories.length - 1 || busy
                            }
                            onClick={() => move(c.id, 1)}
                          >
                            <ArrowDown size={13.5} />
                          </button>
                          <button
                            type="button"
                            className="admin-icon-button"
                            aria-label={"编辑 " + c.name}
                            title="编辑"
                            disabled={!!pending || busy}
                            onClick={() => edit(c)}
                          >
                            <Pencil size={13.5} />
                          </button>
                          <button
                            type="button"
                            className="admin-icon-button admin-danger-text"
                            aria-label={"删除 " + c.name}
                            title="删除"
                            disabled={!!pending || busy}
                            onClick={() =>
                              requestDelete([c], () =>
                                setSelectedChildren((prev) =>
                                  prev.filter((id) => id !== c.id),
                                ),
                              )
                            }
                          >
                            <Trash2 size={13.5} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="admin-empty">
                <FolderTree size={22} />
                <strong>
                  「{activeParent?.name || ""}」下暂无二级分类
                </strong>
                <p>网站可直接归属该一级分类，或添加二级子分类做更细划分。</p>
                {activeParent && (
                  <button
                    type="button"
                    className="admin-button secondary small"
                    disabled={!!pending || busy}
                    onClick={() => edit("new", activeParent.id)}
                  >
                    <Plus size={14} />
                    添加二级分类
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}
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
    [iconifyDraft, setIconifyDraft] = useState(
      initial.iconType === "iconify" ? initial.iconValue || "" : "",
    ),
    [imageDraft, setImageDraft] = useState(
      initial.iconType === "image" ? initial.iconValue || "" : "",
    ),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false);

  useEffect(() => {
    setDirty(JSON.stringify(form) !== JSON.stringify(initial));
    return () => setDirty(false);
  }, [form, initial, setDirty]);

  const children = data.categories.some((c) => c.parentId === form.id);
  const iconType = form.iconType || "builtin";

  const switchIconType = (next: "builtin" | "iconify" | "image") => {
    if (next === iconType) return;
    if (next === "builtin") {
      setForm((curr) => ({
        ...curr,
        iconType: "builtin",
        iconValue: "",
        icon: curr.icon || "Compass",
      }));
    } else if (next === "iconify") {
      setForm((curr) => ({
        ...curr,
        iconType: "iconify",
        iconValue: iconifyDraft,
      }));
    } else {
      setForm((curr) => ({
        ...curr,
        iconType: "image",
        iconValue: imageDraft,
      }));
    }
  };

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
        <div className="admin-editor-body">
          <fieldset className="admin-editor-fieldset" disabled={busy}>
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

          <div className="admin-icon-source-field">
            <span className="admin-field-label">图标来源</span>
            <div
              className="admin-seg-group full-width"
              role="radiogroup"
              aria-label="图标来源"
            >
              {(
                [
                  ["builtin", "内置图标"],
                  ["iconify", "Iconify"],
                  ["image", "上传图片"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={iconType === key}
                  className={
                    "admin-seg-btn " + (iconType === key ? "is-active" : "")
                  }
                  onClick={() => switchIconType(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <FieldError issue={issue} name="iconType" />
          </div>

          <div className="admin-icon-mode-panel">
            {iconType === "builtin" && (
              <div className="admin-builtin-icon-picker">
                <div
                  className="admin-builtin-grid"
                  role="radiogroup"
                  aria-label="选择内置图标"
                >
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
                            "admin-builtin-chip " +
                            (selected ? "is-selected" : "")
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
            )}

            {iconType === "iconify" && (
              <>
                <input
                  aria-label="Iconify 名称"
                  maxLength={150}
                  value={form.iconValue || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIconifyDraft(val);
                    setForm({ ...form, iconType: "iconify", iconValue: val });
                  }}
                  placeholder="输入 Iconify 名称，例如：lucide:rocket"
                />
                <div className="admin-field-foot-meta">
                  <span className="admin-field-hint">
                    单色图标自动适配深浅色与主题色
                  </span>
                  <a
                    className="admin-field-ext"
                    href="https://icon-sets.iconify.design/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    浏览图标库
                    <ArrowUpRight size={12.5} />
                  </a>
                </div>
                <FieldError issue={issue} name="iconValue" />
              </>
            )}

            {iconType === "image" && (
              <>
                <div className="admin-inline-upload-row">
                  <input
                    aria-label="图片地址"
                    maxLength={2048}
                    value={form.iconValue || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setImageDraft(val);
                      setForm({ ...form, iconType: "image", iconValue: val });
                    }}
                    placeholder="粘贴 https:// 图片链接"
                  />
                  <label className="admin-icon-upload admin-icon-upload-inline">
                    <Upload size={14} />
                    {uploading ? "上传中…" : "上传"}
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
                            setImageDraft(result.url);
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
                </div>
                <div className="admin-field-foot-meta">
                  <span className="admin-field-hint">
                    支持 PNG / JPG / WebP（≤2 MB）
                  </span>
                </div>
                <FieldError issue={issue} name="iconValue" />
                <FieldError issue={issue} name="file" />
              </>
            )}
          </div>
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
        </div>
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
