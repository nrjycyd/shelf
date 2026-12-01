import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  LayoutGrid,
  List,
  Star,
  Compass,
  Sparkles,
  Code2,
  Palette,
  BookOpen,
  Coffee,
  Settings2,
  ChevronRight,
  ArrowUpRight,
  Command,
  MoreHorizontal,
  SlidersHorizontal,
  Check,
  Globe,
  Github,
  Figma,
  Layers,
  Aperture,
  Box,
  Play,
  FileText,
  Zap,
  Bookmark,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "./components/ui/button";
import { Dialog } from "./components/ui/dialog";
import { api } from "./lib/api";
import { emptyCatalog } from "./lib/types";
import type { Catalog } from "./lib/types";
import { getIcon } from "./lib/icons";
import { Admin } from "./admin/Admin";
import "./styles.css";
import "./polish.css";
import "./typography.css";

type Site = {
  id: string;
  name: string;
  description: string;
  url: string;
  category: string;
  subcategory?: string;
  color: string;
  symbol: string;
  icon?: LucideIcon;
  tag?: string;
};
function childCategory(site: Site) {
  return site.subcategory || "其他";
}
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function SiteIcon({ site, small = false }: { site: Site; small?: boolean }) {
  const Icon = site.icon;
  return (
    <span
      className={"site-icon " + (small ? "small" : "")}
      style={{ color: site.color, background: site.color + "12" }}
    >
      {Icon ? (
        <Icon size={small ? 20 : 25} strokeWidth={1.8} />
      ) : (
        <span>{site.symbol}</span>
      )}
    </span>
  );
}
function CategoryTabs({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [visible, setVisible] = useState<string[]>(options);
  const [overflow, setOverflow] = useState(false);
  const optionKey = options.join("|");
  useEffect(() => {
    const node = root.current,
      ruler = measure.current;
    if (!node || !ruler) return;
    const update = () => {
      const width = node.clientWidth;
      const sizes = Array.from(
        ruler.querySelectorAll<HTMLElement>("[data-tab-size]"),
      ).map((item) => Math.ceil(item.getBoundingClientRect().width));
      const gap = 5;
      if (
        sizes.reduce((sum, w) => sum + w, 0) +
          Math.max(0, sizes.length - 1) * gap <=
        width
      ) {
        setVisible(options);
        setOverflow(false);
        return;
      }
      const moreWidth =
        Math.ceil(
          ruler
            .querySelector<HTMLElement>("[data-more-size]")!
            .getBoundingClientRect().width,
        ) + gap;
      const budget = Math.max(0, width - moreWidth);
      const indices: number[] = [];
      let used = 0;
      for (let i = 0; i < sizes.length; i++) {
        const next = sizes[i] + (indices.length ? gap : 0);
        if (used + next > budget) break;
        indices.push(i);
        used += next;
      }
      const selected = options.indexOf(value);
      if (selected >= 0 && !indices.includes(selected)) {
        while (indices.length && used + gap + sizes[selected] > budget) {
          const removed = indices.pop()!;
          used -= sizes[removed] + (indices.length ? gap : 0);
        }
        indices.push(selected);
      }
      setVisible(indices.map((index) => options[index]));
      setOverflow(true);
    };
    const observer = new ResizeObserver(update);
    observer.observe(node);
    observer.observe(ruler);
    update();
    return () => observer.disconnect();
  }, [optionKey, value]);
  useEffect(() => setExpanded(false), [label]);
  return (
    <div
      ref={root}
      className={"category-pills group-tabs adaptive-tabs " + className}
      aria-label={label}
    >
      <div className="tabs-options">
        {(expanded ? options : visible).map((name) => (
          <button
            key={name}
            aria-pressed={value === name}
            className={value === name ? "selected" : ""}
            onClick={() => onChange(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {overflow && (
        <button
          className="tabs-more"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起" : "更多"}
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      )}
      <div ref={measure} className="tabs-measure" aria-hidden="true">
        {options.map((name) => (
          <span data-tab-size key={name}>
            {name}
          </span>
        ))}
        <span data-more-size className="measure-more">
          更多
          <ChevronDown size={13} />
        </span>
      </div>
    </div>
  );
}
function SiteGrid({
  columns,
  view,
  children,
}: {
  columns: string;
  view: "grid" | "list";
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(1);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0].contentRect.width;
      setCapacity(Math.max(1, Math.floor((width + 13) / (220 + 13))));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const requested = columns === "auto" ? 4 : Number(columns);
  const count = view === "list" ? 1 : Math.min(requested, capacity);
  return (
    <div
      ref={ref}
      className={"site-grid " + (view === "list" ? "list-view" : "")}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {children}
    </div>
  );
}
function App() {
  const [catalog, setCatalog] = useState<Catalog>(emptyCatalog);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    api<Catalog>("/catalog", { signal: controller.signal })
      .then((data) => {
        setCatalog(data);
        document.title = data.settings.name + " · Shelf";
      })
      .catch((error) => {
        if (error.name !== "AbortError")
          setLoadError("目录加载失败，请检查连接后重试。");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);
  const categories = [
    { name: "全部网站", icon: Compass },
    ...catalog.categories
      .filter((c) => !c.parentId)
      .map((c) => ({ name: c.name, icon: getIcon(c.icon) })),
  ];
  const subcategories: Record<string, string[]> = Object.fromEntries(
    catalog.categories
      .filter((c) => !c.parentId)
      .map((c) => [
        c.name,
        catalog.categories
          .filter((child) => child.parentId === c.id)
          .map((child) => child.name),
      ]),
  );
  const sites: Site[] = catalog.sites.map((site) => {
    const category = catalog.categories.find((c) => c.id === site.categoryId);
    const parent = catalog.categories.find((c) => c.id === category?.parentId);
    return {
      ...site,
      category: parent?.name || category?.name || "",
      subcategory: parent ? category?.name : undefined,
      icon: site.icon ? getIcon(site.icon) : undefined,
    };
  });
  const [favorites, setFavorites] = useState<string[]>(() => {
    const value = read<unknown>("shiyepages-favorites", [
      "chatgpt",
      "github",
      "figma",
      "notion",
    ]);
    return Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string")
      : [];
  });
  const [groupTabs, setGroupTabs] = useState<Record<string, string>>({});
  const [category, setCategoryState] = useState("全部网站");
  const [subcategory, setSubcategory] = useState("全部");
  function setCategory(value: string) {
    setCategoryState(value);
    setSubcategory("全部");
  }
  const [query, setQuery] = useState("");
  const [engine, setEngine] = useState("站内");
  const [collapsed, setCollapsed] = useState(false);
  const [dark, setDark] = useState(() => read("shiyepages-dark", false));
  const [view, setView] = useState<"grid" | "list">("grid");
  const [columns, setColumns] = useState(() =>
    read("shiyepages-columns", "auto"),
  );
  const [settings, setSettings] = useState(false);
  const [toast, setToast] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("shiyepages-dark", JSON.stringify(dark));
  }, [dark]);
  useEffect(
    () =>
      localStorage.setItem("shiyepages-favorites", JSON.stringify(favorites)),
    [favorites],
  );
  useEffect(
    () => localStorage.setItem("shiyepages-columns", JSON.stringify(columns)),
    [columns],
  );
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "Escape") {
        setQuery("");
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 2500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const toggleFavorite = (id: string) =>
    setFavorites((v) =>
      v.includes(id) ? v.filter((x) => x !== id) : [...v, id],
    );
  const results = sites.filter(
    (s) =>
      (category === "全部网站" ||
        (category === "我的收藏"
          ? favorites.includes(s.id)
          : s.category === category)) &&
      (subcategory === "全部" || childCategory(s) === subcategory) &&
      (!query ||
        engine !== "站内" ||
        `${s.name} ${s.description} ${s.category} ${childCategory(s)}`
          .toLowerCase()
          .includes(query.toLowerCase())),
  );
  const isParentCategory = (subcategories[category]?.length ?? 0) > 0;
  const availableChildren = isParentCategory
    ? [
        ...subcategories[category],
        ...(sites.some(
          (s) => s.category === category && childCategory(s) === "其他",
        )
          ? ["其他"]
          : []),
      ]
    : [];
  const isHome = category === "全部网站" && !query;
  const viewSwitch = (
    <div className="view-toggle">
      <button
        aria-label="卡片视图"
        aria-pressed={view === "grid"}
        className={view === "grid" ? "selected" : ""}
        onClick={() => setView("grid")}
      >
        <LayoutGrid size={16} />
      </button>
      <button
        aria-label="列表视图"
        aria-pressed={view === "list"}
        className={view === "list" ? "selected" : ""}
        onClick={() => setView("list")}
      >
        <List size={17} />
      </button>
    </div>
  );
  const groups =
    query && engine === "站内"
      ? [{ name: "搜索结果", items: results }]
      : category === "全部网站"
        ? categories
            .slice(1)
            .map((c) => ({
              name: c.name,
              items: results.filter((s) => s.category === c.name),
            }))
        : [{ name: category, items: results }];

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) {
      input.current?.focus();
      return;
    }
    if (engine !== "站内") {
      const urls: Record<string, string> = {
        Google: "https://www.google.com/search?q=",
        百度: "https://www.baidu.com/s?wd=",
        Bing: "https://www.bing.com/search?q=",
      };
      window.open(
        urls[engine] + encodeURIComponent(query),
        "_blank",
        "noopener,noreferrer",
      );
    }
  }
  return (
    <div className={"app " + (collapsed ? "is-collapsed" : "")}>
      <aside className="sidebar">
        <div className="sidebar-brand-row">
          <a
            className="brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setCategory("全部网站");
              setQuery("");
            }}
            aria-label="拾页首页"
          >
            <span className="brand-mark">
              <Layers size={23} />
            </span>
            <span className="brand-name">
              {catalog.settings.name}
              <span>{catalog.settings.description}</span>
            </span>
          </a>
          <Button
            className="sidebar-toggle"
            variant="ghost"
            size="icon"
            aria-label={collapsed ? "展开侧栏" : "折叠侧栏"}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </Button>
        </div>
        <div className="workspace-label">我的空间</div>
        <nav aria-label="网站分类">
          <button
            className={"nav-item " + (category === "全部网站" ? "active" : "")}
            onClick={() => {
              setCategory("全部网站");
              setQuery("");
            }}
            title="全部网站"
          >
            <Compass size={19} />
            <span>全部网站</span>
            <em>{sites.length}</em>
          </button>
          <button
            className={"nav-item " + (category === "我的收藏" ? "active" : "")}
            onClick={() => {
              setCategory("我的收藏");
              setQuery("");
            }}
            title="我的收藏"
          >
            <Star size={19} />
            <span>我的收藏</span>
            <em>
              {sites.filter((site) => favorites.includes(site.id)).length}
            </em>
          </button>
          <div className="nav-divider" />
          <div className="workspace-label">分类浏览</div>
          {categories.slice(1).map((c) => (
            <button
              key={c.name}
              title={c.name}
              className={"nav-item " + (category === c.name ? "active" : "")}
              onClick={() => {
                setCategory(c.name);
                setQuery("");
              }}
            >
              <c.icon size={19} />
              <span>{c.name}</span>
              <em>{sites.filter((s) => s.category === c.name).length}</em>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="space-note">
            <Bookmark size={19} />
            <strong>把好网站，留在手边。</strong>
            <p>少一点寻找，多一点专注。</p>
          </div>
          <button
            className="nav-item"
            onClick={() => setDark(!dark)}
            title={dark ? "切换浅色主题" : "切换深色主题"}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
            <span>{dark ? "浅色主题" : "深色主题"}</span>
          </button>
          <button
            className="nav-item"
            onClick={() => setSettings(true)}
            title="外观设置"
          >
            <Settings2 size={19} />
            <span>外观设置</span>
          </button>
          <div className="profile">
            <span className="avatar">Y</span>
            <div>
              <strong>我的工作台</strong>
              <span>只属于你的互联网</span>
            </div>
            <button
              aria-label="打开工作台设置"
              onClick={() => setSettings(true)}
            >
              <MoreHorizontal size={18} />
            </button>
          </div>
          <a className="admin-entry" href="/admin">
            管理后台 <ArrowUpRight size={13} />
          </a>
        </div>
      </aside>
      <div className="main-shell">
        <header className="mobile-topbar">
          <Button
            variant="ghost"
            size="icon"
            aria-label={collapsed ? "关闭分类菜单" : "打开分类菜单"}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <X size={19} /> : <PanelLeftOpen size={19} />}
          </Button>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setCategory("全部网站");
              setQuery("");
            }}
          >
            <Layers size={19} />
            <span>{catalog.settings.name}</span>
          </a>
        </header>
        <main>
          {loading ? (
            <div className="catalog-notice" role="status">
              正在加载网站目录…
            </div>
          ) : loadError ? (
            <div className="catalog-notice" role="alert">
              {loadError}
              <Button variant="outline" onClick={() => setRetry((v) => v + 1)}>
                重新加载
              </Button>
            </div>
          ) : null}
          <section
            className={
              "search-hero compact-search " +
              (category === "全部网站" ? "home-search" : "category-search")
            }
            aria-label="搜索网站"
          >
            <div className="search-engines">
              {["站内", "Google", "百度", "Bing"].map((e) => (
                <button
                  key={e}
                  className={engine === e ? "selected" : ""}
                  onClick={() => setEngine(e)}
                >
                  {engine === e && <span className="engine-dot" />}
                  {e}
                </button>
              ))}
            </div>
            <form className="search-box" onSubmit={submitSearch}>
              <Search size={22} />
              <input
                ref={input}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  engine === "站内"
                    ? "搜索网站、工具或灵感…"
                    : `使用 ${engine} 搜索互联网…`
                }
                aria-label="搜索网站"
              />
              {query ? (
                <button
                  type="button"
                  className="clear-search"
                  aria-label="清除搜索"
                  onClick={() => setQuery("")}
                >
                  <X size={16} />
                </button>
              ) : (
                <kbd>
                  <Command size={12} /> K
                </kbd>
              )}
              <Button type="submit" className="search-submit">
                搜索
              </Button>
            </form>
          </section>
          {!query && category === "全部网站" && (
            <section className="favorites-section">
              <div className="section-heading">
                <h2>
                  <Star size={17} /> 我的常用
                </h2>
                <button
                  className="text-action"
                  onClick={() => setCategory("我的收藏")}
                >
                  管理收藏 <ChevronRight size={14} />
                </button>
              </div>
              <div className="quick-links">
                {sites
                  .filter((s) => favorites.includes(s.id))
                  .slice(0, 6)
                  .map((site) => (
                    <a
                      href={site.url}
                      key={site.id}
                      target="_blank"
                      rel="noreferrer"
                      className="quick-link"
                    >
                      <SiteIcon site={site} small />
                      <span>{site.name}</span>
                      <ArrowUpRight size={13} />
                    </a>
                  ))}
              </div>
            </section>
          )}
          <section className={"directory " + (isHome ? "home-directory" : "")}>
            {!isHome && (
              <div className="directory-toolbar">
                <div className="directory-title">
                  <h2>
                    {query && engine === "站内"
                      ? "搜索结果"
                      : category === "全部网站"
                        ? "发现好网站"
                        : category}
                  </h2>
                  <span>{results.length} 个网站</span>
                </div>
                <div className="view-actions">{viewSwitch}</div>
              </div>
            )}
            {isParentCategory && (
              <CategoryTabs
                label={category + "的二级分类"}
                options={["全部", ...availableChildren]}
                value={subcategory}
                onChange={setSubcategory}
                className="category-page-tabs"
              />
            )}
            {!loading && !loadError && results.length === 0 ? (
              <div className="empty">
                <Search size={30} />
                <h3>
                  {category === "我的收藏"
                    ? "还没有收藏的网站"
                    : "没有找到相关网站"}
                </h3>
                <p>
                  {category === "我的收藏"
                    ? "点击网站卡片上的星标，即可加入收藏。"
                    : "试试其他关键词或分类。"}
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setCategory("全部网站");
                  }}
                >
                  查看全部网站
                </Button>
              </div>
            ) : (
              groups
                .filter((g) => g.items.length)
                .map((group, index) => (
                  <section className="site-group" key={group.name}>
                    <div className="group-header-row">
                      <div className="group-heading" hidden={isParentCategory}>
                        <span className="group-icon">
                          {(() => {
                            const I =
                              categories.find(
                                (c) =>
                                  c.name ===
                                  (isParentCategory ? category : group.name),
                              )?.icon || Compass;
                            return <I size={16} />;
                          })()}
                        </span>
                        <h3>{group.name}</h3>
                        <span>{group.items.length}</span>
                        <div />
                      </div>
                      {category === "全部网站" &&
                        !query &&
                        (subcategories[group.name]?.length ?? 0) > 0 && (
                          <CategoryTabs
                            label={group.name + "的二级分类"}
                            options={[
                              "全部",
                              ...subcategories[group.name],
                              ...(group.items.some(
                                (site) => childCategory(site) === "其他",
                              )
                                ? ["其他"]
                                : []),
                            ]}
                            value={groupTabs[group.name] || "全部"}
                            onChange={(name) =>
                              setGroupTabs({ ...groupTabs, [group.name]: name })
                            }
                          />
                        )}
                      {isHome && index === 0 && (
                        <div className="inline-view-switch">{viewSwitch}</div>
                      )}
                    </div>
                    <SiteGrid columns={columns} view={view}>
                      {group.items
                        .filter(
                          (site) =>
                            category !== "全部网站" ||
                            Boolean(query) ||
                            !groupTabs[group.name] ||
                            groupTabs[group.name] === "全部" ||
                            childCategory(site) === groupTabs[group.name],
                        )
                        .map((site) => (
                          <article className="site-card" key={site.id}>
                            <a
                              href={site.url}
                              target="_blank"
                              rel="noreferrer"
                              className="site-main"
                            >
                              <SiteIcon site={site} />
                              <div className="site-info">
                                <div className="site-name" title={site.name}>
                                  <span>{site.name}</span>
                                  <ArrowUpRight size={13} />
                                </div>
                                <p title={site.description}>
                                  {site.description}
                                </p>
                              </div>
                            </a>
                            <button
                              className={
                                "favorite-button " +
                                (favorites.includes(site.id)
                                  ? "is-favorite"
                                  : "")
                              }
                              aria-label={
                                (favorites.includes(site.id)
                                  ? "取消收藏 "
                                  : "收藏 ") + site.name
                              }
                              title={
                                favorites.includes(site.id)
                                  ? "取消收藏"
                                  : "加入收藏"
                              }
                              onClick={() => toggleFavorite(site.id)}
                            >
                              <Star
                                size={15}
                                fill={
                                  favorites.includes(site.id)
                                    ? "currentColor"
                                    : "none"
                                }
                              />
                            </button>
                          </article>
                        ))}
                    </SiteGrid>
                    {category === "全部网站" &&
                      !query &&
                      groupTabs[group.name] &&
                      groupTabs[group.name] !== "全部" &&
                      !group.items.some(
                        (site) => childCategory(site) === groupTabs[group.name],
                      ) && (
                        <p className="group-empty">
                          这个分类还没有已发布的网站。
                        </p>
                      )}
                  </section>
                ))
            )}
          </section>
          <footer>
            <span>
              <Layers size={14} /> {catalog.settings.name} ·{" "}
              {catalog.settings.footer}
            </span>
            <span>保持好奇，慢慢探索。</span>
          </footer>
        </main>
      </div>
      <Dialog
        open={settings}
        onOpenChange={setSettings}
        title="让工作台更合你意"
        description="外观偏好会自动保存在当前浏览器。"
      >
        <div className="settings-section">
          <h3>颜色主题</h3>
          <div className="theme-options">
            {[
              { name: "浅色", dark: false, icon: Sun },
              { name: "深色", dark: true, icon: Moon },
            ].map((t) => (
              <button
                key={t.name}
                className={dark === t.dark ? "selected" : ""}
                onClick={() => setDark(t.dark)}
              >
                <t.icon size={20} />
                <span>{t.name}</span>
                {dark === t.dark && <Check size={16} />}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-section">
          <h3>每行网站数量</h3>
          <div className="column-options">
            {["auto", "2", "3", "4", "5", "6"].map((v) => (
              <button
                key={v}
                className={columns === v ? "selected" : ""}
                onClick={() => setColumns(v)}
              >
                {v === "auto" ? "自适应" : v + " 列"}
              </button>
            ))}
          </div>
          <p className="setting-note">
            所选列数为上限，内容区不足时自动减少，每张卡片至少约 220 px。
          </p>
        </div>
        <div className="preview-note">
          <FileText size={18} />
          <p>网站目录由服务端提供。收藏与外观偏好保存在当前浏览器。</p>
        </div>
        <Button className="settings-done" onClick={() => setSettings(false)}>
          完成
        </Button>
      </Dialog>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {location.pathname === "/admin" ||
    location.pathname.startsWith("/admin/") ? (
      <Admin />
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
