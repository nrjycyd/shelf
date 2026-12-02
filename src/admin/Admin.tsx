import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import * as D from "@radix-ui/react-dialog";
import {
  Globe,
  FolderTree,
  Puzzle,
  Settings2,
  Database,
  ArrowUpRight,
  House,
  LogOut,
  Palette,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  X,
  Check,
  LoaderCircle,
} from "lucide-react";
import { api, ApiError, json, setCSRF } from "../lib/api";
import { applySiteFavicon, BrandLogo, ShelfLogoMark } from "../lib/icons";
import {
  applyThemeAttributes,
  nextTheme,
  readStoredDark,
  readStoredTheme,
  themeDisplayName,
} from "../lib/theme";
import type { ShelfTheme } from "../lib/theme";
import { emptyCatalog } from "../lib/types";
import type { Catalog, Identity, Site, Category } from "../lib/types";
import { SitesPage, SiteEditor } from "./Sites";
import { CategoriesPage, CategoryEditor } from "./Categories";
import { PluginsPage } from "./Plugins";
import { SettingsPage, SystemPage } from "./Settings";
import "./admin.css";

export type ConfirmRequest = {
  title: string;
  description: string;
  label?: string;
  danger?: boolean;
  action: () => Promise<void> | void;
};

export type PageProps = {
  data: Catalog;
  mutate: (action: () => Promise<unknown>, message: string) => Promise<boolean>;
  confirm: (request: ConfirmRequest) => void;
  setDirty: (dirty: boolean) => void;
  issue: ApiError | null;
  refresh: () => void;
  loading: boolean;
  dirty: boolean;
  notify: (message: string) => void;
  openMobileNav: () => void;
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  drawer = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: ReactNode;
  drawer?: boolean;
}) {
  return (
    <D.Root
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <D.Portal>
        <D.Overlay className="admin-overlay" />
        <D.Content
          className={drawer ? "admin-drawer" : "admin-modal"}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <div className="admin-modal-heading">
            <D.Title>{title}</D.Title>
            <D.Description>{description}</D.Description>
            <D.Close aria-label="关闭" className="admin-icon-button">
              <X size={17} />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function FieldError({
  issue,
  name,
}: {
  issue: ApiError | null;
  name: string;
}) {
  return issue?.field === name ? (
    <span className="admin-field-error" role="alert">
      {issue.message}
    </span>
  ) : null;
}

const pages = [
  { key: "sites", name: "网站管理", icon: Globe },
  { key: "categories", name: "分类管理", icon: FolderTree },
  { key: "plugins", name: "插件设置", icon: Puzzle },
  { key: "settings", name: "站点设置", icon: Settings2 },
  { key: "system", name: "系统维护", icon: Database },
];

function currentPage() {
  return pages.some((p) => p.key === location.pathname.split("/")[2])
    ? location.pathname.split("/")[2]
    : "sites";
}

export function Admin() {
  const [identity, setIdentity] = useState<Identity | null>(null),
    [checking, setChecking] = useState(true),
    [data, setData] = useState<Catalog>(emptyCatalog),
    [loading, setLoading] = useState(false),
    [loaded, setLoaded] = useState(false);
  const [page, setPage] = useState(currentPage),
    [collapsed, setCollapsed] = useState(false),
    [dockMenuOpen, setDockMenuOpen] = useState(false),
    [mobileOpen, setMobileOpen] = useState(false),
    [dirty, setDirty] = useState(false),
    [issue, setIssue] = useState<ApiError | null>(null),
    [toast, setToast] = useState(""),
    [confirm, setConfirm] = useState<ConfirmRequest | null>(null),
    [confirmBusy, setConfirmBusy] = useState(false);
  const [siteEditor, setSiteEditor] = useState<Site | "new" | null>(null),
    [categoryEditor, setCategoryEditor] = useState<Category | "new" | null>(
      null,
    ),
    [newParent, setNewParent] = useState("");
  const [theme, setTheme] = useState<ShelfTheme>(readStoredTheme);
  const [dark, setDark] = useState<boolean>(readStoredDark);
  const dockPopRef = useRef<HTMLDivElement>(null);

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

  const problem = useCallback((error: unknown) => {
    const e =
      error instanceof ApiError
        ? error
        : new ApiError("无法连接服务，请检查网络后重试", 0);
    setIssue(e);
    if (e.status === 401) {
      setIdentity(null);
      setConfirm(null);
      setCSRF("");
    }
    return e;
  }, []);

  useEffect(() => {
    let active = true;
    api<Identity>("/auth/me")
      .then((v) => {
        if (active) {
          setIdentity(v);
          setCSRF(v.csrf);
        }
      })
      .catch((e) => {
        if (active && e.status !== 401) problem(e);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [problem]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const v = await api<Catalog>("/admin/catalog");
      setData(v);
      setLoaded(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (identity) {
      setIssue(null);
      void reload().catch(problem);
    }
  }, [identity, reload, problem]);

  useEffect(() => {
    applyThemeAttributes(theme, dark);
  }, [theme, dark]);

  useEffect(() => {
    document.title = "管理后台 · " + data.settings.name;
    applySiteFavicon(data.settings.logo);
  }, [data.settings.name, data.settings.logo]);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    const handler = () => {
      if (dirty) {
        const target = currentPage();
        history.pushState(null, "", "/admin/" + page);
        setConfirm({
          title: "放弃未保存的修改？",
          description: "离开后，本页尚未保存的内容将被丢弃。",
          label: "放弃修改",
          action: () => {
            setDirty(false);
            setSiteEditor(null);
            setCategoryEditor(null);
            setPage(target);
            history.replaceState(null, "", "/admin/" + target);
          },
        });
      } else setPage(currentPage());
    };
    window.addEventListener("popstate", handler);
    return () => window.removeEventListener("popstate", handler);
  }, [dirty, page]);

  const mutate = async (action: () => Promise<unknown>, message: string) => {
    setIssue(null);
    try {
      await action();
      setToast(message);
      try {
        await reload();
      } catch (e) {
        problem(e);
        setToast(message + "，列表刷新失败，请重新加载");
      }
      return true;
    } catch (e) {
      problem(e);
      return false;
    }
  };

  const discard = (action: () => void) => {
    if (dirty)
      setConfirm({
        title: "放弃未保存的修改？",
        description: "已输入的内容尚未保存。你可以返回继续编辑。",
        label: "放弃修改",
        danger: true,
        action: () => {
          setDirty(false);
          setIssue(null);
          action();
        },
      });
    else {
      setIssue(null);
      action();
    }
  };

  const navigate = (next: string) => {
    setMobileOpen(false);
    if (next === page) return;
    discard(() => {
      setSiteEditor(null);
      setCategoryEditor(null);
      setPage(next);
      history.pushState(null, "", "/admin/" + next);
    });
  };

  const editSite = (site: Site | "new") => discard(() => setSiteEditor(site));
  const editCategory = (category: Category | "new", parent = "") =>
    discard(() => {
      setNewParent(parent);
      setCategoryEditor(category);
    });

  const handleRefresh = useCallback(() => {
    setIssue(null);
    void reload().catch(problem);
  }, [reload, problem]);

  const props: PageProps = {
    data,
    mutate,
    confirm: setConfirm,
    setDirty,
    issue,
    refresh: handleRefresh,
    loading,
    dirty,
    notify: setToast,
    openMobileNav: () => setMobileOpen(true),
  };

  if (checking)
    return (
      <div className="admin-splash" role="status">
        <ShelfLogoMark size={40} animated />
        <span>正在打开管理后台…</span>
      </div>
    );

  const login = async (username: string, password: string) => {
    setIssue(null);
    try {
      const value = await api<Identity>(
        "/auth/login",
        json("POST", { username, password }),
      );
      setCSRF(value.csrf);
      setIdentity(value);
      return true;
    } catch (error) {
      problem(error);
      return false;
    }
  };

  if (!identity && !loaded) return <Login issue={issue} onLogin={login} />;

  const username = identity?.username || "管理员";
  const topCatCount = data.categories.filter((c) => !c.parentId).length;
  const requestLogout = () => {
    setDockMenuOpen(false);
    discard(() =>
      setConfirm({
        title: "退出管理后台？",
        description: "退出后需要重新登录才能维护内容。",
        label: "退出登录",
        action: async () => {
          try {
            await api("/auth/logout", json("POST", {}));
            setCSRF("");
            setIdentity(null);
            setLoaded(false);
            setToast("已退出登录");
          } catch (e) {
            problem(e);
          }
        },
      }),
    );
  };

  return (
    <div
      className={
        "admin-app " +
        (collapsed ? "admin-collapsed " : "") +
        (mobileOpen ? "admin-mobile-open" : "")
      }
    >
      <div
        className="admin-mobile-backdrop"
        aria-hidden="true"
        onClick={() => setMobileOpen(false)}
      />

      <aside className="admin-sidebar">
        <div className="admin-brand" title={data.settings.name}>
          <BrandLogo
            logo={data.settings.logo}
            name={data.settings.name}
            size={18}
            className="admin-brand-icon"
          />
          <div>
            <strong>{data.settings.name}</strong>
            <span>{data.settings.description}</span>
          </div>
        </div>

        <nav aria-label="后台导航">
          {pages.map((p) => (
            <button
              key={p.key}
              title={p.name}
              aria-current={page === p.key ? "page" : undefined}
              className={page === p.key ? "active" : ""}
              onClick={() => navigate(p.key)}
            >
              <p.icon size={16} />
              <span>{p.name}</span>
              {p.key === "sites" && <em>{data.sites.length}</em>}
              {p.key === "categories" && <em>{topCatCount}</em>}
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-account">
            <span className="admin-avatar" title={username}>
              {username.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{username}</strong>
              <span>管理员</span>
            </div>
            {!collapsed && (
              <button
                type="button"
                className="admin-icon-button admin-account-logout"
                aria-label="退出登录"
                title="退出登录"
                onClick={requestLogout}
              >
                <LogOut size={14.5} />
              </button>
            )}
          </div>

          {collapsed ? (
            <div className="admin-dock-duo" role="toolbar" aria-label="后台工具">
              <div
                ref={dockPopRef}
                className={
                  "admin-dock-pop " + (dockMenuOpen ? "is-open" : "")
                }
              >
                <button
                  type="button"
                  className="admin-dock-key"
                  aria-label="快捷工具"
                  aria-expanded={dockMenuOpen}
                  aria-haspopup="menu"
                  data-tip={dockMenuOpen ? undefined : "快捷工具"}
                  onClick={() => setDockMenuOpen((v) => !v)}
                >
                  <SlidersHorizontal size={15} />
                </button>
                <div
                  className="admin-dock-flyout"
                  role="menu"
                  aria-label="后台快捷工具菜单"
                >
                  <button
                    type="button"
                    className="admin-flyout-item"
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
                    className="admin-flyout-item"
                    role="menuitem"
                    onClick={() => {
                      setTheme(nextTheme(theme));
                      setDockMenuOpen(false);
                    }}
                  >
                    <Palette size={14.5} />
                    <span>切换配色</span>
                    <small>{themeDisplayName(theme)}</small>
                  </button>
                  <div className="admin-flyout-sep" role="separator" />
                  <a
                    href="/"
                    target="_blank"
                    rel="noreferrer"
                    className="admin-flyout-item"
                    role="menuitem"
                    onClick={() => setDockMenuOpen(false)}
                  >
                    <House size={14.5} />
                    <span>查看前台</span>
                  </a>
                  <button
                    type="button"
                    className="admin-flyout-item danger"
                    role="menuitem"
                    onClick={requestLogout}
                  >
                    <LogOut size={14.5} />
                    <span>退出登录</span>
                  </button>
                </div>
              </div>
              <span className="admin-dock-sep" aria-hidden="true" />
              <button
                type="button"
                className="admin-dock-key"
                aria-label="展开侧栏"
                data-tip="展开侧栏"
                onClick={() => setCollapsed(false)}
              >
                <PanelLeftOpen size={15} />
              </button>
            </div>
          ) : (
            <div className="admin-dock" role="toolbar" aria-label="后台工具">
              <button
                type="button"
                className="admin-dock-key"
                aria-label={dark ? "切换浅色" : "切换深色"}
                data-tip={dark ? "切换浅色" : "切换深色"}
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <span className="admin-dock-sep" aria-hidden="true" />
              <button
                type="button"
                className="admin-dock-key"
                aria-label={`配色：${themeDisplayName(theme)}`}
                data-tip={`配色：${themeDisplayName(theme)}`}
                onClick={() => setTheme(nextTheme(theme))}
              >
                <Palette size={15} />
              </button>
              <span className="admin-dock-sep" aria-hidden="true" />
              <a
                href="/"
                target="_blank"
                rel="noreferrer"
                className="admin-dock-key"
                aria-label="查看前台"
                data-tip="查看前台"
              >
                <House size={15} />
              </a>
              <span
                className="admin-dock-sep admin-dock-collapse-only"
                aria-hidden="true"
              />
              <button
                type="button"
                className="admin-dock-key admin-dock-collapse-only"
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

      <div className="admin-main">
        <main className="admin-content">
          {issue && (
            <div className="admin-alert" role="alert">
              <span>{issue.message}</span>
              <button onClick={handleRefresh} disabled={loading || dirty}>
                重新加载
              </button>
            </div>
          )}

          {!loaded ? (
            <div className="admin-table-card">
              <div className="admin-empty" role="status">
                {loading ? (
                  <>
                    <LoaderCircle size={22} className="admin-spin" />
                    <span>正在读取内容…</span>
                  </>
                ) : (
                  <>
                    <span>内容加载失败</span>
                    <button
                      className="admin-button small"
                      onClick={handleRefresh}
                    >
                      重试
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <>
              {page === "sites" && <SitesPage {...props} edit={editSite} />}
              {page === "categories" && (
                <CategoriesPage {...props} edit={editCategory} />
              )}
              {page === "plugins" && <PluginsPage {...props} />}
              {page === "settings" && <SettingsPage {...props} />}
              {page === "system" && <SystemPage {...props} />}
            </>
          )}
        </main>
      </div>

      {siteEditor && (
        <SiteEditor
          key={typeof siteEditor === "string" ? "new" : siteEditor.id}
          {...props}
          value={siteEditor}
          close={() => discard(() => setSiteEditor(null))}
          saved={() => {
            setDirty(false);
            setSiteEditor(null);
          }}
          editExisting={editSite}
        />
      )}

      {categoryEditor && (
        <CategoryEditor
          key={typeof categoryEditor === "string" ? "new" : categoryEditor.id}
          {...props}
          value={categoryEditor}
          parent={newParent}
          close={() => discard(() => setCategoryEditor(null))}
          saved={() => {
            setDirty(false);
            setCategoryEditor(null);
          }}
        />
      )}

      <Modal
        open={!!confirm}
        onClose={() => {
          if (!confirmBusy) setConfirm(null);
        }}
        title={confirm?.title || "确认操作"}
        description={confirm?.description || ""}
      >
        <div className="admin-modal-actions">
          <button
            className="admin-button secondary"
            disabled={confirmBusy}
            onClick={() => setConfirm(null)}
          >
            返回
          </button>
          <button
            className={"admin-button " + (confirm?.danger ? "danger" : "")}
            disabled={confirmBusy}
            onClick={async () => {
              setConfirmBusy(true);
              try {
                await confirm?.action();
                setConfirm(null);
              } catch (e) {
                problem(e);
              } finally {
                setConfirmBusy(false);
              }
            }}
          >
            {confirmBusy ? "正在处理…" : confirm?.label || "确认"}
          </button>
        </div>
      </Modal>

      <Modal
        open={!identity}
        onClose={() => {}}
        title="重新登录"
        description="登录状态已过期。重新登录后可继续编辑，已输入的内容会保留。"
      >
        <div className="admin-reauth">
          <Login issue={issue} onLogin={login} />
        </div>
      </Modal>

      {toast && (
        <div className="admin-toast" role="status">
          <Check size={15} />
          {toast}
        </div>
      )}
    </div>
  );
}

function Login({
  onLogin,
  issue,
}: {
  onLogin: (username: string, password: string) => Promise<boolean>;
  issue: ApiError | null;
}) {
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false);

  return (
    <div className="admin-login">
      <a href="/" className="admin-login-brand">
        <ShelfLogoMark size={24} animated={false} />
        拾页
      </a>
      <div className="admin-login-panel">
        <div className="admin-login-mark is-shelf-mark">
          <ShelfLogoMark animated />
        </div>
        <h1>管理工作台登录</h1>
        <p>登录后可高效维护网站、分类与站点配置。</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              if (await onLogin(username, password)) setPassword("");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            管理员账号
            <input
              autoFocus
              autoComplete="username"
              required
              maxLength={40}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label>
            密码
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {issue && (
            <p className="admin-field-error" role="alert">
              {issue.message}
            </p>
          )}
          <button className="admin-button" disabled={busy}>
            {busy ? "正在登录…" : "登录后台"}
          </button>
        </form>
        <a href="/" className="admin-login-return">
          返回网站导航 <ArrowUpRight size={13} />
        </a>
      </div>
      <p className="admin-login-footnote">
        首次使用？请按安装文档创建管理员账号。
      </p>
    </div>
  );
}
