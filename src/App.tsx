import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  LayoutGrid,
  List,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Settings2,
  SlidersHorizontal,
  Star,
  Sun,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { CategoryTabs } from "./components/CategoryTabs";
import { CommandPalette } from "./components/CommandPalette";
import { SearchTopWidgets } from "./components/SearchTopWidgets";
import { SettingsDialog } from "./components/SettingsDialog";
import { SiteCard, SiteGrid, SiteIcon } from "./components/SiteCard";
import type { DisplaySite } from "./components/SiteCard";
import { api } from "./lib/api";
import {
  applySiteFavicon,
  BrandLogo,
  CategoryIcon,
  getIcon,
} from "./lib/icons";
import {
  applyThemeAttributes,
  readStoredDark,
  readStoredTheme,
  themeDisplayName,
} from "./lib/theme";
import type { ShelfTheme } from "./lib/theme";
import { emptyCatalog } from "./lib/types";
import type { Catalog } from "./lib/types";
import "./styles/storefront.css";

type PublicEngineId = "Google" | "Bing" | "百度";

const PUBLIC_ENGINES: Array<{
  id: PublicEngineId;
  label: string;
  url: string;
}> = [
  { id: "Google", label: "Google", url: "https://www.google.com/search?q=" },
  { id: "Bing", label: "Bing", url: "https://www.bing.com/search?q=" },
  { id: "百度", label: "百度", url: "https://www.baidu.com/s?wd=" },
];

function PublicEngineLogo({ id }: { id: PublicEngineId }) {
  if (id === "Bing") {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#008373"
          d="M5 3v15.4l4.4 2.6L19 15.5v-4.2l-6.4-2.3 1.9 4.4-4.9 2.5V5.6z"
        />
      </svg>
    );
  }
  if (id === "百度") {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="8.5" cy="7.5" r="2.2" fill="#2932E1" />
        <circle cx="15.5" cy="7.5" r="2.2" fill="#2932E1" />
        <circle cx="5.5" cy="12" r="2" fill="#2932E1" />
        <circle cx="18.5" cy="12" r="2" fill="#2932E1" />
        <path
          fill="#2932E1"
          d="M12 11.2c-3 0-5.4 2.3-5.4 5 0 2 1.4 3.3 3.4 3.3 1 0 1.6-.2 2-.2s1 .2 2 .2c2 0 3.4-1.3 3.4-3.3 0-2.7-2.4-5-5.4-5z"
        />
      </svg>
    );
  }
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5c-.2 1.2-1 2.3-2 3v2.5h3.3c1.9-1.8 3-4.4 3-7.4z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.3-2.5c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.8v2.6C4.5 19.7 8 22 12 22z"
      />
      <path
        fill="#FBBC05"
        d="M6.2 13.7c-.2-.6-.3-1.2-.3-1.7s.1-1.1.3-1.7V7.7H2.8C2.1 9 1.8 10.5 1.8 12s.4 3 1 4.3l3.4-2.6z"
      />
      <path
        fill="#EA4335"
        d="M12 6c1.5 0 2.9.5 3.9 1.5l2.9-2.9C17.1 3 14.8 2 12 2 8 2 4.5 4.3 2.8 7.7l3.4 2.6C7 7.8 9.3 6 12 6z"
      />
    </svg>
  );
}

function childCategory(site: DisplaySite) {
  return site.subcategory || "其他";
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function App() {
  const [catalog, setCatalog] = useState<Catalog>(emptyCatalog);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);

  const [theme, setTheme] = useState<ShelfTheme>(readStoredTheme);
  const [dark, setDark] = useState<boolean>(readStoredDark);
  const [columns, setColumns] = useState<string>(() =>
    readJSON("shiyepages-columns", "auto"),
  );
  const [favorites, setFavorites] = useState<string[]>(() => {
    const value = readJSON<unknown>("shiyepages-favorites", [
      "chatgpt",
      "github",
      "figma",
      "notion",
    ]);
    return Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string")
      : [];
  });

  const [category, setCategoryState] = useState("全部网站");
  const [subcategory, setSubcategory] = useState("全部");
  const [groupTabs, setGroupTabs] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [localQuery, setLocalQuery] = useState("");
  const [publicEngine, setPublicEngine] = useState<PublicEngineId>(() => {
    const saved = readJSON<string>("shiyepages-public-engine", "Google");
    return saved === "Bing" || saved === "百度" ? saved : "Google";
  });
  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [dockMenuOpen, setDockMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [groupViews, setGroupViews] = useState<
    Record<string, "grid" | "list">
  >(() => {
    const saved = readJSON<Record<string, unknown>>(
      "shiyepages-group-views",
      {},
    );
    if (!saved || typeof saved !== "object") return {};
    const clean: Record<string, "grid" | "list"> = {};
    for (const [k, v] of Object.entries(saved)) {
      if (v === "grid" || v === "list") clean[k] = v;
    }
    return clean;
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [toast, setToast] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const engineMenuRef = useRef<HTMLDivElement>(null);
  const dockPopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        "shiyepages-public-engine",
        JSON.stringify(publicEngine),
      );
    } catch {}
  }, [publicEngine]);

  useEffect(() => {
    if (!engineMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!engineMenuRef.current?.contains(e.target as Node)) {
        setEngineMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEngineMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [engineMenuOpen]);

  useEffect(() => {
    if (!collapsed) setDockMenuOpen(false);
  }, [collapsed]);

  useEffect(() => {
    if (!dockMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!dockPopRef.current?.contains(e.target as Node)) {
        setDockMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDockMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [dockMenuOpen]);

  useEffect(() => {
    applyThemeAttributes(theme, dark);
  }, [theme, dark]);

  useEffect(() => {
    try {
      localStorage.setItem("shiyepages-favorites", JSON.stringify(favorites));
    } catch {}
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem("shiyepages-columns", JSON.stringify(columns));
    } catch {}
  }, [columns]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "shiyepages-group-views",
        JSON.stringify(groupViews),
      );
    } catch {}
  }, [groupViews]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    api<Catalog>("/catalog", { signal: controller.signal })
      .then((data) => {
        setCatalog(data);
        document.title = data.settings.name + " · Shelf";
        applySiteFavicon(data.settings.logo);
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !cmdOpen &&
        !settingsOpen
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        const editable = (e.target as HTMLElement | null)?.isContentEditable;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT" && !editable) {
          e.preventDefault();
          inputRef.current?.focus();
        }
      } else if (e.key === "Escape" && !cmdOpen && (query || localQuery)) {
        setQuery("");
        setLocalQuery("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cmdOpen, settingsOpen, query, localQuery]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const categories = useMemo(
    () => [
      {
        name: "全部网站",
        icon: "Compass",
        iconType: "builtin" as const,
        iconValue: "",
      },
      ...catalog.categories
        .filter((c) => !c.parentId)
        .map((c) => ({
          name: c.name,
          icon: c.icon,
          iconType: c.iconType,
          iconValue: c.iconValue,
        })),
    ],
    [catalog.categories],
  );

  const subcategories = useMemo<Record<string, string[]>>(
    () =>
      Object.fromEntries(
        catalog.categories
          .filter((c) => !c.parentId)
          .map((c) => [
            c.name,
            catalog.categories
              .filter((child) => child.parentId === c.id)
              .map((child) => child.name),
          ]),
      ),
    [catalog.categories],
  );

  const sites = useMemo<DisplaySite[]>(() => {
    const byId = new Map(catalog.categories.map((c) => [c.id, c]));
    return catalog.sites.map((site) => {
      const cat = byId.get(site.categoryId);
      const parent = cat?.parentId ? byId.get(cat.parentId) : undefined;
      return {
        ...site,
        category: parent?.name || cat?.name || "",
        subcategory: parent ? cat?.name : undefined,
        icon: site.icon ? getIcon(site.icon) : undefined,
      };
    });
  }, [catalog.sites, catalog.categories]);

  function selectCategory(value: string) {
    setCategoryState(value);
    setSubcategory("全部");
    setQuery("");
    setLocalQuery("");
    setMobileOpen(false);
  }

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      setToast(prev.includes(id) ? "已取消收藏" : "已加入我的常用");
      return next;
    });
  };

  const copySiteURL = (site: DisplaySite) => {
    navigator.clipboard?.writeText(site.url).catch(() => {});
    setToast("已复制网址：" + site.name);
  };

  const results = useMemo(
    () =>
      sites.filter(
        (s) =>
          (category === "全部网站" ||
            (category === "我的收藏"
              ? favorites.includes(s.id)
              : s.category === category)) &&
          (subcategory === "全部" || childCategory(s) === subcategory) &&
          (!localQuery ||
            `${s.name} ${s.description} ${s.url} ${s.tag || ""} ${s.category} ${childCategory(s)}`
              .toLowerCase()
              .includes(localQuery.toLowerCase())),
      ),
    [sites, category, subcategory, localQuery, favorites],
  );

  const availableChildren = useMemo(() => {
    const defined = subcategories[category] || [];
    const nonEmpty = defined.filter((sub) =>
      sites.some((s) => s.category === category && childCategory(s) === sub),
    );
    const hasOther =
      defined.length > 0 &&
      sites.some((s) => s.category === category && childCategory(s) === "其他");
    return hasOther ? [...nonEmpty, "其他"] : nonEmpty;
  }, [subcategories, category, sites]);
  const isParentCategory = availableChildren.length > 0;

  const isHome = category === "全部网站" && !localQuery;
  const favoriteSites = useMemo(
    () => sites.filter((s) => favorites.includes(s.id)),
    [sites, favorites],
  );

  const groups = localQuery
    ? [{ name: "搜索结果", items: results }]
    : category === "全部网站"
      ? categories.slice(1).map((c) => ({
          name: c.name,
          items: results.filter((s) => s.category === c.name),
        }))
      : [{ name: category, items: results }];

  const viewOf = (groupName: string): "grid" | "list" =>
    groupViews[groupName] === "list" ? "list" : "grid";

  const toggleGroupView = (groupName: string) => {
    setGroupViews((prev) => ({
      ...prev,
      [groupName]: prev[groupName] === "list" ? "grid" : "list",
    }));
  };

  const renderViewButton = (groupName: string) => {
    const isList = viewOf(groupName) === "list";
    return (
      <button
        type="button"
        className={"group-view-btn " + (isList ? "is-list-mode" : "")}
        aria-label={
          isList ? `将${groupName}切回卡片网格` : `将${groupName}切换为列表`
        }
        aria-pressed={isList}
        data-tip={isList ? "切回卡片网格" : "切换为列表"}
        onClick={() => toggleGroupView(groupName)}
      >
        {isList ? <LayoutGrid size={14} /> : <List size={14} />}
      </button>
    );
  };

  const activePageViewKey = localQuery ? "搜索结果" : category;

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }
    const target =
      PUBLIC_ENGINES.find((item) => item.id === publicEngine) ||
      PUBLIC_ENGINES[0];
    window.open(
      target.url + encodeURIComponent(trimmed),
      "_blank",
      "noopener,noreferrer",
    );
  }

  function runLocalSearch() {
    const trimmed = query.trim();
    if (!trimmed) {
      setCmdOpen(true);
      return;
    }
    setLocalQuery(trimmed);
  }

  return (
    <div
      className={
        "app " +
        (collapsed ? "is-collapsed " : "") +
        (mobileOpen ? "mobile-open" : "")
      }
    >
      <div
        className="mobile-backdrop"
        aria-hidden="true"
        onClick={() => setMobileOpen(false)}
      />

      <aside className="sidebar">
        <div className="sidebar-brand-row">
          <a
            className="brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              selectCategory("全部网站");
            }}
            aria-label={catalog.settings.name + "首页"}
            title={catalog.settings.name}
          >
            <BrandLogo
              logo={catalog.settings.logo}
              name={catalog.settings.name}
              size={18}
              className="brand-mark"
            />
            <span className="brand-name">
              {catalog.settings.name}
              <span>{catalog.settings.description}</span>
            </span>
          </a>
        </div>

        <nav aria-label="网站分类">
          <button
            type="button"
            className={"nav-item " + (category === "全部网站" ? "active" : "")}
            onClick={() => selectCategory("全部网站")}
            title="全部网站"
          >
            <Compass size={16} />
            <span>全部网站</span>
            <em>{sites.length}</em>
          </button>
          <button
            type="button"
            className={"nav-item " + (category === "我的收藏" ? "active" : "")}
            onClick={() => selectCategory("我的收藏")}
            title="我的收藏"
          >
            <Star size={16} />
            <span>我的收藏</span>
            <em>{favoriteSites.length}</em>
          </button>

          <div className="nav-divider" />
          <div className="workspace-label">分类浏览</div>

          {categories.slice(1).map((c) => (
            <button
              type="button"
              key={c.name}
              title={c.name}
              className={"nav-item " + (category === c.name ? "active" : "")}
              onClick={() => selectCategory(c.name)}
            >
              <CategoryIcon
                icon={c.icon}
                iconType={c.iconType}
                iconValue={c.iconValue}
                size={15}
              />
              <span>{c.name}</span>
              <em>{sites.filter((s) => s.category === c.name).length}</em>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          {collapsed ? (
            <div className="sidebar-dock-duo" role="toolbar" aria-label="快捷工具">
              <div
                ref={dockPopRef}
                className={"dock-pop-anchor " + (dockMenuOpen ? "is-open" : "")}
              >
                <button
                  type="button"
                  className="dock-key"
                  aria-label="快捷工具"
                  aria-expanded={dockMenuOpen}
                  aria-haspopup="menu"
                  data-tip={dockMenuOpen ? undefined : "快捷工具"}
                  onClick={() => setDockMenuOpen((v) => !v)}
                >
                  <SlidersHorizontal size={15} />
                </button>
                <div className="dock-flyout" role="menu" aria-label="快捷工具菜单">
                  <button
                    type="button"
                    className="dock-flyout-item"
                    role="menuitem"
                    onClick={() => {
                      setDark(!dark);
                      setDockMenuOpen(false);
                    }}
                  >
                    {dark ? <Sun size={14.5} /> : <Moon size={14.5} />}
                    <span>{dark ? "切换浅色" : "切换深色"}</span>
                    <small>{dark ? "深色" : "浅色"}</small>
                  </button>
                  <button
                    type="button"
                    className="dock-flyout-item"
                    role="menuitem"
                    onClick={() => {
                      setDockMenuOpen(false);
                      setSettingsOpen(true);
                    }}
                  >
                    <Palette size={14.5} />
                    <span>外观设置</span>
                    <small>{themeDisplayName(theme)}</small>
                  </button>
                  <div className="dock-flyout-sep" role="separator" />
                  <a
                    className="dock-flyout-item"
                    role="menuitem"
                    href="/admin"
                    onClick={() => setDockMenuOpen(false)}
                  >
                    <Settings size={14.5} />
                    <span>后台管理</span>
                  </a>
                </div>
              </div>
              <span className="dock-sep" aria-hidden="true" />
              <button
                type="button"
                className="dock-key"
                aria-label="展开侧栏"
                data-tip="展开侧栏"
                onClick={() => setCollapsed(false)}
              >
                <PanelLeftOpen size={15} />
              </button>
            </div>
          ) : (
            <div className="sidebar-dock" role="toolbar" aria-label="快捷工具">
              <button
                type="button"
                className="dock-key"
                aria-label={dark ? "切换浅色模式" : "切换深色模式"}
                data-tip={dark ? "切换浅色" : "切换深色"}
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <span className="dock-sep" aria-hidden="true" />
              <button
                type="button"
                className="dock-key"
                aria-label="外观设置"
                data-tip="外观设置"
                onClick={() => {
                  setMobileOpen(false);
                  setSettingsOpen(true);
                }}
              >
                <Palette size={15} />
              </button>
              <span className="dock-sep" aria-hidden="true" />
              <a
                className="dock-key"
                href="/admin"
                aria-label="管理后台"
                data-tip="管理后台"
              >
                <Settings size={15} />
              </a>
              <span className="dock-sep dock-collapse-only" aria-hidden="true" />
              <button
                type="button"
                className="dock-key dock-collapse-only"
                aria-label="收起侧栏"
                data-tip="收起侧栏"
                onClick={() => setCollapsed(true)}
              >
                <PanelLeftClose size={15} />
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className="main-shell">
        <header className="mobile-topbar">
          <Button
            variant="ghost"
            size="icon"
            aria-label={mobileOpen ? "关闭分类菜单" : "打开分类菜单"}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X size={18} /> : <PanelLeftOpen size={18} />}
          </Button>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              selectCategory("全部网站");
            }}
          >
            <BrandLogo
              logo={catalog.settings.logo}
              name={catalog.settings.name}
              size={17}
              bare
            />
            <span>{catalog.settings.name}</span>
          </a>
          <div className="mobile-topbar-actions">
            <Button
              variant="ghost"
              size="icon"
              aria-label="快捷启动"
              onClick={() => setCmdOpen(true)}
            >
              <Search size={17} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="外观设置"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings2 size={17} />
            </Button>
          </div>
        </header>

        <main>
          {loadError && (
            <div className="catalog-notice" role="alert">
              <span>{loadError}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetry((v) => v + 1)}
              >
                重新加载
              </Button>
            </div>
          )}

          <section
            className={
              "search-hero " +
              (category === "全部网站" ? "home-search" : "category-search")
            }
            aria-label="搜索网站"
          >
            <SearchTopWidgets widgets={catalog.settings.widgets} />

            <form className="search-box" onSubmit={submitSearch}>
              <div
                ref={engineMenuRef}
                className={
                  "search-engine-wrap " + (engineMenuOpen ? "is-open" : "")
                }
              >
                <button
                  type="button"
                  className="search-engine-trigger"
                  aria-haspopup="menu"
                  aria-expanded={engineMenuOpen}
                  aria-label={`当前公共搜索引擎：${publicEngine}，点击切换`}
                  title={`当前公共引擎：${publicEngine}（点击切换）`}
                  onClick={() => setEngineMenuOpen((v) => !v)}
                >
                  <PublicEngineLogo id={publicEngine} />
                  <ChevronDown size={11.5} className="search-engine-chev" />
                </button>
                <div className="search-engine-menu" role="menu">
                  <div className="search-engine-menu-label">公共搜索引擎</div>
                  {PUBLIC_ENGINES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={publicEngine === item.id}
                      className={
                        "search-engine-option " +
                        (publicEngine === item.id ? "is-selected" : "")
                      }
                      onClick={() => {
                        setPublicEngine(item.id);
                        setEngineMenuOpen(false);
                        inputRef.current?.focus();
                      }}
                    >
                      <PublicEngineLogo id={item.id} />
                      <span>{item.label}</span>
                      {publicEngine === item.id && <small>当前</small>}
                    </button>
                  ))}
                </div>
              </div>
              <span className="search-engine-divider" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  if (!val.trim() && localQuery) setLocalQuery("");
                }}
                placeholder={`使用 ${publicEngine} 搜索互联网，或点右侧「站内」筛选收藏…`}
                aria-label="搜索网站"
              />
              {query && (
                <button
                  type="button"
                  className="clear-search"
                  aria-label="清除搜索"
                  onClick={() => {
                    setQuery("");
                    setLocalQuery("");
                    inputRef.current?.focus();
                  }}
                >
                  <X size={15} />
                </button>
              )}
              <button
                type="button"
                className={
                  "local-search-btn " + (localQuery ? "is-active" : "")
                }
                onClick={runLocalSearch}
                title="在站内收藏中搜索（输入框为空时打开 Ctrl/⌘ + K 快捷面板）"
              >
                <BookOpen size={13.5} />
                <span>站内</span>
              </button>
              <Button type="submit" className="search-submit">
                搜索
              </Button>
            </form>
          </section>

          {!loading && isHome && favoriteSites.length > 0 && (
            <section className="favorites-section" aria-label="我的常用">
              <span className="favorites-label" title="我的常用">
                <Star size={13} fill="currentColor" />
                <span className="favorites-label-text">常用</span>
              </span>
              <div className="quick-links">
                {favoriteSites.slice(0, 8).map((site) => (
                  <a
                    href={site.url}
                    key={site.id}
                    target="_blank"
                    rel="noreferrer"
                    className="quick-link"
                    title={site.url}
                  >
                    <SiteIcon site={site} small />
                    <span>{site.name}</span>
                  </a>
                ))}
              </div>
              <button
                type="button"
                className="text-action favorites-more-btn"
                aria-label="全部收藏"
                title="全部收藏"
                onClick={() => selectCategory("我的收藏")}
              >
                <span className="favorites-more-text">全部收藏</span>
                <ChevronRight size={14} />
              </button>
            </section>
          )}

          <section className={"directory " + (isHome ? "home-directory" : "")}>
            {!isHome && (
              <div className="directory-toolbar">
                <div className="directory-title">
                  <h2>
                    {localQuery
                      ? `站内搜索「${localQuery}」`
                      : category === "全部网站"
                        ? "全部网站"
                        : category}
                  </h2>
                  <span>{results.length} 个网站</span>
                </div>
                <div className="view-actions">
                  {localQuery && (
                    <button
                      type="button"
                      className="local-filter-clear"
                      onClick={() => {
                        setQuery("");
                        setLocalQuery("");
                      }}
                    >
                      返回全部
                    </button>
                  )}
                  {renderViewButton(activePageViewKey)}
                </div>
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

            {loading ? (
              <div
                className="skeleton-panel"
                role="status"
                aria-label="正在加载网站目录"
              >
                <div className="skeleton-grid">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <div className="skeleton-card" key={idx}>
                      <div className="skeleton-box" />
                      <div className="skeleton-lines">
                        <div
                          className="skeleton-line"
                          style={{ width: "54%" }}
                        />
                        <div
                          className="skeleton-line"
                          style={{ width: "84%" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : !loadError && results.length === 0 ? (
              <div className="empty">
                <Search size={28} />
                <h3>
                  {category === "我的收藏"
                    ? "还没有收藏的网站"
                    : "没有找到相关网站"}
                </h3>
                <p>
                  {category === "我的收藏"
                    ? "悬停在网站卡片上点击星标，即可加入常用收藏。"
                    : "试试其他关键词或切换分类。"}
                </p>
                <Button
                  variant="outline"
                  onClick={() => selectCategory("全部网站")}
                >
                  查看全部网站
                </Button>
              </div>
            ) : (
              groups
                .filter((g) => g.items.length)
                .map((group) => {
                  const groupView = viewOf(group.name);
                  const definedSubs = subcategories[group.name] || [];
                  const nonEmptySubs = [
                    ...definedSubs.filter((sub) =>
                      group.items.some((site) => childCategory(site) === sub),
                    ),
                    ...(definedSubs.length > 0 &&
                    group.items.some((site) => childCategory(site) === "其他")
                      ? ["其他"]
                      : []),
                  ];
                  const rawTab = groupTabs[group.name] || "全部";
                  const activeTab =
                    rawTab === "全部" || nonEmptySubs.includes(rawTab)
                      ? rawTab
                      : "全部";
                  const shownSites = group.items.filter(
                    (site) =>
                      category !== "全部网站" ||
                      Boolean(localQuery) ||
                      activeTab === "全部" ||
                      childCategory(site) === activeTab,
                  );
                  const groupCat = categories.find(
                    (c) =>
                      c.name === (isParentCategory ? category : group.name),
                  );

                  return (
                    <section className="site-group" key={group.name}>
                      <div className="group-header-row">
                        <div className="group-heading" hidden={isParentCategory}>
                          <span className="group-icon">
                            <CategoryIcon
                              icon={groupCat?.icon}
                              iconType={groupCat?.iconType}
                              iconValue={groupCat?.iconValue}
                              size={15}
                            />
                          </span>
                          <h3>{group.name}</h3>
                          <span>{shownSites.length}</span>
                        </div>
                        {category === "全部网站" &&
                          !query &&
                          nonEmptySubs.length > 0 && (
                            <CategoryTabs
                              label={group.name + "的二级分类"}
                              options={["全部", ...nonEmptySubs]}
                              value={activeTab}
                              onChange={(name) =>
                                setGroupTabs({
                                  ...groupTabs,
                                  [group.name]: name,
                                })
                              }
                            />
                          )}
                        {isHome && (
                          <div className="group-header-right">
                            {renderViewButton(group.name)}
                            <button
                              type="button"
                              className="group-more-link"
                              onClick={() => selectCategory(group.name)}
                            >
                              更多 <ChevronRight size={12} />
                            </button>
                          </div>
                        )}
                      </div>

                      {shownSites.length > 0 ? (
                        <SiteGrid columns={columns} view={groupView}>
                          {shownSites.map((site) => (
                            <SiteCard
                              key={site.id}
                              site={site}
                              isFavorite={favorites.includes(site.id)}
                              onToggleFavorite={toggleFavorite}
                              onCopyURL={copySiteURL}
                            />
                          ))}
                        </SiteGrid>
                      ) : (
                        <p className="group-empty">
                          这个子分类下还没有已发布的网站。
                        </p>
                      )}
                    </section>
                  );
                })
            )}
          </section>

          <footer>
            <span>
              <BrandLogo
                logo={catalog.settings.logo}
                name={catalog.settings.name}
                size={13}
                bare
              />{" "}
              {catalog.settings.name} · {catalog.settings.footer}
            </span>
            <span>按 ⌘K / Ctrl+K 快速直达</span>
          </footer>
        </main>
      </div>

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        theme={theme}
        onThemeChange={setTheme}
        dark={dark}
        onDarkChange={setDark}
        columns={columns}
        onColumnsChange={setColumns}
      />

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        sites={sites}
      />

      {toast && (
        <div className="toast" role="status">
          <Check size={15} />
          {toast}
        </div>
      )}
    </div>
  );
}
