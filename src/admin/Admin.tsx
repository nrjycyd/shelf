import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import * as D from "@radix-ui/react-dialog";
import {
  Layers,
  Globe,
  FolderTree,
  Settings2,
  Database,
  ArrowUpRight,
  LogOut,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Check,
  RefreshCw,
  LoaderCircle,
} from "lucide-react";
import { api, ApiError, json, setCSRF } from "../lib/api";
import { emptyCatalog } from "../lib/types";
import type { Catalog, Identity, Site, Category } from "../lib/types";
import { SitesPage, SiteEditor } from "./Sites";
import { CategoriesPage, CategoryEditor } from "./Categories";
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
              <X size={19} />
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
  {
    key: "sites",
    name: "网站管理",
    icon: Globe,
    description: "整理值得留下的网站，让每一次寻找更轻松。",
  },
  {
    key: "categories",
    name: "分类管理",
    icon: FolderTree,
    description: "用清晰的两级分类，安排网站的位置。",
  },
  {
    key: "settings",
    name: "站点设置",
    icon: Settings2,
    description: "设置所有访客看到的名称与文案。",
  },
  {
    key: "system",
    name: "系统维护",
    icon: Database,
    description: "查看运行状态，备份你的内容。",
  },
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
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("shiyepages-dark") === "true";
    } catch {
      return false;
    }
  });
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
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem("shiyepages-dark", JSON.stringify(dark));
    } catch {}
  }, [dark]);
  useEffect(() => {
    document.title = "管理后台 · " + data.settings.name;
  }, [data.settings.name]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 3500);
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
  const props: PageProps = {
    data,
    mutate,
    confirm: setConfirm,
    setDirty,
    issue,
  };
  const meta = pages.find((p) => p.key === page)!;
  if (checking)
    return (
      <div className="admin-splash" role="status">
        <Layers size={28} />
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
  return (
    <div className={"admin-app " + (collapsed ? "admin-collapsed" : "")}>
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span className="admin-brand-icon">
            <Layers size={23} />
          </span>
          <div>
            <strong>{data.settings.name}</strong>
            <span>内容管理</span>
          </div>
          <button
            className="admin-icon-button admin-collapse"
            aria-label={collapsed ? "展开侧栏" : "折叠侧栏"}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </button>
        </div>
        <div className="admin-nav-label">工作台</div>
        <nav aria-label="后台导航">
          {pages.map((p) => (
            <button
              key={p.key}
              title={p.name}
              aria-current={page === p.key ? "page" : undefined}
              className={page === p.key ? "active" : ""}
              onClick={() => navigate(p.key)}
            >
              <p.icon size={19} />
              <span>{p.name}</span>
              {p.key === "sites" && <em>{data.sites.length}</em>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <a href="/" target="_blank" rel="noreferrer">
            <ArrowUpRight size={18} />
            <span>查看前台</span>
          </a>
          <button
            onClick={() => setDark(!dark)}
            title={dark ? "切换浅色主题" : "切换深色主题"}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            <span>{dark ? "浅色主题" : "深色主题"}</span>
          </button>
          <div className="admin-account">
            <span className="admin-avatar">
              {username.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{username}</strong>
              <span>管理员</span>
            </div>
            <button
              className="admin-icon-button"
              aria-label="退出登录"
              onClick={() =>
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
                )
              }
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <button
            className="admin-icon-button admin-mobile-menu"
            onClick={() => setCollapsed(!collapsed)}
            aria-label="切换导航菜单"
          >
            <PanelLeftOpen size={20} />
          </button>
          <div>
            <span>工作台</span>
            <span className="admin-breadcrumb-divider">/</span>
            <strong>{meta.name}</strong>
          </div>
          <span className="admin-topbar-note">拾页，让好网站各得其所</span>
        </header>
        <main className="admin-content">
          <div className="admin-page-heading">
            <div>
              <h1>{meta.name}</h1>
              <p>{meta.description}</p>
            </div>
            <button
              className="admin-icon-button"
              disabled={loading || dirty}
              aria-label="刷新数据"
              onClick={() => {
                setIssue(null);
                void reload().catch(problem);
              }}
            >
              <RefreshCw size={17} className={loading ? "admin-spin" : ""} />
            </button>
          </div>
          {issue && (
            <div className="admin-alert" role="alert">
              <span>{issue.message}</span>
              <button
                onClick={() => {
                  setIssue(null);
                  void reload().catch(problem);
                }}
                disabled={loading || dirty}
              >
                重新加载
              </button>
            </div>
          )}
          {!loaded ? (
            <div className="admin-empty" role="status">
              {loading ? (
                <>
                  <LoaderCircle className="admin-spin" />
                  正在读取内容…
                </>
              ) : (
                <>
                  内容加载失败
                  <button
                    className="admin-button"
                    onClick={() => void reload().catch(problem)}
                  >
                    重试
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              {page === "sites" && <SitesPage {...props} edit={editSite} />}{" "}
              {page === "categories" && (
                <CategoriesPage {...props} edit={editCategory} />
              )}{" "}
              {page === "settings" && <SettingsPage {...props} />}{" "}
              {page === "system" && <SystemPage {...props} />}
            </>
          )}
        </main>
        <footer className="admin-footer">
          <span>{data.settings.name} · 管理后台</span>
          <span>让收藏，慢慢有序。</span>
        </footer>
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
          <Check size={17} />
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
        <Layers size={25} />
        拾页
      </a>
      <div className="admin-login-panel">
        <div className="admin-login-mark">
          <BookmarkMark />
        </div>
        <h1>整理你的互联网</h1>
        <p>登录管理后台，收好每一个值得留下的网站。</p>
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
          返回网站导航 <ArrowUpRight size={14} />
        </a>
      </div>
      <p className="admin-login-footnote">
        首次使用？请按安装文档创建管理员账号。
      </p>
    </div>
  );
}
function BookmarkMark() {
  return <Layers size={29} strokeWidth={1.5} />;
}
