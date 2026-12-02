import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Database,
  Download,
  FileArchive,
  Check,
  RefreshCw,
  PanelLeftOpen,
  Settings2,
  Trash2,
  Upload,
  RotateCcw,
} from "lucide-react";
import {
  ApiError,
  api,
  json,
  downloadBackup,
  restoreBackup,
  uploadIcon,
} from "../lib/api";
import { BrandLogo } from "../lib/icons";
import type { Settings as SiteSettings } from "../lib/types";
import { FieldError, Modal } from "./Admin";
import type { PageProps } from "./Admin";

type SiteInfoForm = {
  name: string;
  description: string;
  footer: string;
  logo: string;
  version: number;
};

function pickSiteInfo(s: SiteSettings): SiteInfoForm {
  return {
    name: s.name,
    description: s.description,
    footer: s.footer,
    logo: s.logo || "",
    version: s.version,
  };
}

export function SettingsPage({
  data,
  mutate,
  setDirty,
  issue,
  refresh,
  loading,
  openMobileNav,
}: PageProps) {
  const [initial, setInitial] = useState(() => pickSiteInfo(data.settings)),
    [form, setForm] = useState(() => pickSiteInfo(data.settings)),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false);

  useEffect(() => {
    // Preserve unsaved input when a session is renewed; accept fresh data after a save.
    if (busy || JSON.stringify(form) === JSON.stringify(initial)) {
      const next = pickSiteInfo(data.settings);
      setInitial(next);
      setForm(next);
    }
  }, [data.settings]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);

  const handleUploadLogo = async (file: File) => {
    setUploading(true);
    try {
      let result: { url: string } | undefined;
      const ok = await mutate(async () => {
        if (file.size > 2 * 1024 * 1024) {
          throw new ApiError("Logo 图片不得超过 2 MB", 400, "logo");
        }
        result = await uploadIcon(file);
      }, "Logo 已上传，请点击保存设置生效");
      if (ok && result) {
        setForm((curr) => ({ ...curr, logo: result!.url }));
      }
    } finally {
      setUploading(false);
    }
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
            <Settings2 size={15} />
          </span>
          <h1>站点设置</h1>
          <span className={"admin-kpi-pill " + (dirty ? "warn" : "ok")}>
            <b>{dirty ? "有未保存修改" : "已同步"}</b>
          </span>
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
        </div>
      </header>

      <div className="admin-settings-layout">
        <form
          className="admin-panel"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const payload: SiteInfoForm = {
                ...form,
                logo: (form.logo || "").trim(),
              };
              if (
                await mutate(
                  () => api("/admin/settings", json("PUT", payload)),
                  "站点设置已保存",
                )
              ) {
                const saved: SiteInfoForm = {
                  ...payload,
                  name: payload.name.trim(),
                  description: payload.description.trim(),
                  footer: payload.footer.trim(),
                  version: payload.version + 1,
                };
                setInitial(saved);
                setForm(saved);
                setDirty(false);
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="admin-panel-heading">
            <h2>站点信息</h2>
            <p>这些内容会显示在公开的网站导航与浏览器标签页图标中。</p>
          </div>
          <fieldset className="admin-panel-body" disabled={busy || uploading}>
            <div className="admin-logo-field">
              <span className="admin-logo-field-label">站点 Logo</span>
              <div className="admin-logo-editor">
                <BrandLogo
                  logo={form.logo}
                  name={form.name}
                  size={20}
                  className="admin-logo-preview-box"
                />
                <div className="admin-logo-controls">
                  <div className="admin-icon-tools">
                    <label className="admin-icon-upload">
                      <Upload size={14} />
                      {uploading ? "上传中…" : "上传图片"}
                      <input
                        aria-label="上传站点 Logo"
                        type="file"
                        accept="image/png,image/jpeg,image/gif,image/webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) void handleUploadLogo(file);
                        }}
                      />
                    </label>
                    {(form.logo || "").trim() && (
                      <button
                        type="button"
                        className="admin-button secondary small"
                        onClick={() => setForm({ ...form, logo: "" })}
                      >
                        <RotateCcw size={13} />
                        恢复默认
                      </button>
                    )}
                  </div>
                  <input
                    aria-label="Logo 图片地址"
                    maxLength={2048}
                    value={form.logo || ""}
                    onChange={(e) => setForm({ ...form, logo: e.target.value })}
                    placeholder="上传本地图片，或输入 https:// 图片链接（留空使用默认图标）"
                  />
                  <span className="admin-field-hint">
                    支持 PNG、JPEG、GIF、WebP（≤2 MB），上传后随数据库自动备份并同步为浏览器标签图标。
                  </span>
                  <FieldError issue={issue} name="logo" />
                </div>
              </div>
            </div>

            <label>
              站点名称
              <input
                required
                maxLength={30}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <FieldError issue={issue} name="name" />
            </label>
            <label>
              站点说明
              <input
                maxLength={100}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />
              <FieldError issue={issue} name="description" />
            </label>
            <label>
              页脚文案
              <textarea
                rows={3}
                maxLength={100}
                value={form.footer}
                onChange={(e) => setForm({ ...form, footer: e.target.value })}
              />
              <FieldError issue={issue} name="footer" />
            </label>
          </fieldset>
          <div className="admin-panel-footer">
            <span>{dirty ? "有尚未保存的修改" : "所有修改已保存"}</span>
            <button
              className="admin-button small"
              disabled={!dirty || busy || uploading}
            >
              {busy ? "保存中…" : "保存设置"}
            </button>
          </div>
        </form>

        <aside className="admin-settings-preview">
          <span>前台展示预览</span>
          <div>
            <BrandLogo
              logo={form.logo}
              name={form.name}
              size={18}
              className="admin-brand-icon"
            />
            <div>
              <strong>{form.name || "站点名称"}</strong>
              <p>{form.description}</p>
            </div>
          </div>
          <p className="admin-preview-footer-line">
            <BrandLogo logo={form.logo} name={form.name} size={13} bare />
            <span>
              {form.name || "站点名称"} · {form.footer}
            </span>
          </p>
          <div className="admin-info">
            访客的主题、列数和收藏保存在各自浏览器本地；顶部天气等插件请在「插件设置」中管理。
          </div>
        </aside>
      </div>
    </>
  );
}

type SystemInfo = {
  version: string;
  dockerVersion: string;
  inDocker: boolean;
  migration: string;
  database: string;
  status: string;
};

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SystemPage({
  data,
  mutate,
  openMobileNav,
}: PageProps) {
  const [info, setInfo] = useState<SystemInfo | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [last, setLast] = useState(""),
    [attempt, setAttempt] = useState(0),
    [restoreOpen, setRestoreOpen] = useState(false),
    [restoreFile, setRestoreFile] = useState<File | null>(null),
    [restoreDrag, setRestoreDrag] = useState(false),
    [restorePassword, setRestorePassword] = useState(""),
    [restoreError, setRestoreError] = useState(""),
    [restoring, setRestoring] = useState(false),
    [resetOpen, setResetOpen] = useState(false),
    [resetPassword, setResetPassword] = useState(""),
    [resetError, setResetError] = useState(""),
    [resetting, setResetting] = useState(false);

  const closeRestore = () => {
    if (restoring) return;
    setRestoreOpen(false);
    setRestoreFile(null);
    setRestoreDrag(false);
    setRestorePassword("");
    setRestoreError("");
  };

  const closeReset = () => {
    if (resetting) return;
    setResetOpen(false);
    setResetPassword("");
    setResetError("");
  };

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreFile) {
      setRestoreError("请先选择要恢复的 .db 备份文件");
      return;
    }
    if (!restorePassword) {
      setRestoreError("请输入管理员密码");
      return;
    }
    setRestoring(true);
    setRestoreError("");
    try {
      const result = await restoreBackup(restoreFile, restorePassword);
      setRestoreOpen(false);
      setRestoreFile(null);
      setRestorePassword("");
      await mutate(
        () => Promise.resolve(),
        `备份已恢复（${result.categories} 个分类、${result.sites} 个网站）`,
      );
      setAttempt((v) => v + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setRestoreOpen(false);
        setRestorePassword("");
        await mutate(() => Promise.reject(err), "");
      } else {
        setRestoreError(
          err instanceof Error ? err.message : "备份恢复失败，请检查文件后重试",
        );
      }
    } finally {
      setRestoring(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassword) {
      setResetError("请输入管理员密码");
      return;
    }
    setResetting(true);
    setResetError("");
    try {
      await api("/admin/reset", json("POST", { password: resetPassword }));
      setResetOpen(false);
      setResetPassword("");
      await mutate(() => Promise.resolve(), "所有数据已初始化清空");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setResetOpen(false);
        setResetPassword("");
        await mutate(() => Promise.reject(err), "");
      } else {
        setResetError(
          err instanceof Error ? err.message : "数据初始化失败，请稍后重试",
        );
      }
    } finally {
      setResetting(false);
    }
  };

  useEffect(() => {
    let active = true;
    setError("");
    api<SystemInfo>("/admin/system")
      .then((v) => {
        if (active) setInfo(v);
      })
      .catch(() => {
        if (active) setError("无法读取运行状态，请重试。");
      });
    return () => {
      active = false;
    };
  }, [attempt]);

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
            <Database size={15} />
          </span>
          <h1>系统维护</h1>
          {info && (
            <span className="admin-kpi-pill ok">
              <b>{info.status}</b>
            </span>
          )}
          <span className="admin-kpi-pill">
            网站 <b>{data.sites.length}</b>
          </span>
          <span className="admin-kpi-pill">
            分类 <b>{data.categories.length}</b>
          </span>
        </div>
        <div className="admin-ws-actions">
          <button
            type="button"
            className="admin-icon-button outlined"
            aria-label="刷新状态"
            title="刷新状态"
            onClick={() => setAttempt((v) => v + 1)}
          >
            <RefreshCw size={14.5} />
          </button>
        </div>
      </header>

      <div className="admin-settings-layout">
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <h2>数据管理</h2>
            <p>导出完整数据库快照、从备份在线热恢复，或初始化清空所有业务数据。</p>
          </div>
          <div className="admin-panel-body">
            <div className="admin-system-action-row">
              <div className="admin-system-action-meta">
                <span
                  className="admin-system-action-icon primary"
                  aria-hidden="true"
                >
                  <Download size={15} />
                </span>
                <div>
                  <strong>导出数据库备份</strong>
                  <p>
                    下载包含网站、分类、站点/插件设置及图标资产的完整 SQLite 文件。
                  </p>
                  {last && (
                    <span className="admin-backup-result" role="status">
                      <Check size={13} />
                      最近生成：{last}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="admin-button small"
                disabled={busy || restoring || resetting}
                onClick={async () => {
                  setBusy(true);
                  try {
                    if (await mutate(downloadBackup, "备份已生成并开始下载"))
                      setLast(new Date().toLocaleString("zh-CN"));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Download size={14} />
                {busy ? "正在生成…" : "下载备份"}
              </button>
            </div>

            <div className="admin-system-action-row">
              <div className="admin-system-action-meta">
                <span
                  className="admin-system-action-icon neutral"
                  aria-hidden="true"
                >
                  <Upload size={15} />
                </span>
                <div>
                  <strong>从备份文件恢复</strong>
                  <p>
                    上传此前导出的 .db 快照在线热恢复，自动校验完整性并保留当前管理员登录态。
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="admin-button secondary small"
                disabled={busy || restoring || resetting}
                onClick={() => {
                  setRestoreFile(null);
                  setRestorePassword("");
                  setRestoreError("");
                  setRestoreOpen(true);
                }}
              >
                <Upload size={14} />
                恢复备份
              </button>
            </div>

            <div className="admin-system-divider" aria-hidden="true" />

            <div className="admin-system-action-row">
              <div className="admin-system-action-meta">
                <span
                  className="admin-system-action-icon danger"
                  aria-hidden="true"
                >
                  <RotateCcw size={15} />
                </span>
                <div>
                  <strong>初始化全部数据</strong>
                  <p>
                    永久清空所有网站、分类与图标资产，并将站点与插件设置重置为默认（保留管理员账号）。
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="admin-button danger-outline small"
                disabled={busy || restoring || resetting}
                onClick={() => {
                  setResetPassword("");
                  setResetError("");
                  setResetOpen(true);
                }}
              >
                <Trash2 size={14} />
                初始化数据
              </button>
            </div>
          </div>
          <div className="admin-panel-footer">
            <span>恢复与初始化操作均需验证当前管理员密码</span>
            <span>SQLite WAL · 原子事务保护</span>
          </div>
        </section>

        <aside className="admin-settings-preview">
          <span>运行状态</span>
          {error ? (
            <div className="admin-system-status-card">
              <p role="alert">{error}</p>
              <button
                type="button"
                className="admin-button secondary small"
                onClick={() => setAttempt((v) => v + 1)}
              >
                <RefreshCw size={14} />
                重试
              </button>
            </div>
          ) : info ? (
            <div className="admin-system-status-card">
              <dl className="admin-system-details">
                <div>
                  <dt>服务状态</dt>
                  <dd>
                    <span className="admin-status published">
                      <span />
                      {info.status}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>应用版本</dt>
                  <dd>{info.version}</dd>
                </div>
                <div>
                  <dt>Docker 版本</dt>
                  <dd
                    className={
                      info.inDocker
                        ? "admin-system-mono"
                        : "admin-system-muted-val"
                    }
                    title={info.dockerVersion}
                  >
                    {info.dockerVersion}
                  </dd>
                </div>
                <div>
                  <dt>数据库</dt>
                  <dd>{info.database}</dd>
                </div>
                <div>
                  <dt>结构版本</dt>
                  <dd className="admin-system-mono">{info.migration}</dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="admin-system-status-card" role="status">
              正在读取状态…
            </div>
          )}
          <div className="admin-info">
            <strong className="admin-info-title">升级与维护提示</strong>
            通过 Docker 或二进制升级前请先下载备份；日常迁移可直接在线恢复备份；跨大版本回退时需停止服务并替换兼容版本的 SQLite 数据库文件。
          </div>
        </aside>
      </div>

      <Modal
        open={restoreOpen}
        onClose={closeRestore}
        title="从备份文件恢复数据"
        description="上传此前导出的 .db 备份文件并验证管理员密码，即可在线热恢复。"
      >
        <form
          className="admin-modal-body admin-reset-form"
          onSubmit={handleRestoreSubmit}
        >
          <div className="admin-restore-warning" role="note">
            <AlertTriangle size={15} />
            <span>
              恢复后将覆盖当前全部网站、分类、图标资产及站点/插件设置；当前管理员账号与登录状态保持不变。
            </span>
          </div>

          <div className="admin-restore-field">
            <span className="admin-restore-label">备份文件</span>
            <label
              className={
                "admin-restore-dropzone" +
                (restoreDrag ? " is-drag" : "") +
                (restoreFile ? " has-file" : "")
              }
              onDragOver={(e) => {
                e.preventDefault();
                if (!restoring) setRestoreDrag(true);
              }}
              onDragLeave={() => setRestoreDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setRestoreDrag(false);
                if (restoring) return;
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) {
                  setRestoreFile(dropped);
                  if (restoreError) setRestoreError("");
                }
              }}
            >
              <FileArchive size={18} />
              {restoreFile ? (
                <>
                  <strong>{restoreFile.name}</strong>
                  <span>{formatFileSize(restoreFile.size)} · 点击可重新选择</span>
                </>
              ) : (
                <>
                  <strong>点击选择或拖拽 shelf-*.db 文件到此处</strong>
                  <span>自动校验 SQLite 完整性与结构版本（≤ 64 MB）</span>
                </>
              )}
              <input
                type="file"
                accept=".db,.sqlite,.sqlite3,application/vnd.sqlite3,application/octet-stream"
                disabled={restoring}
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  e.target.value = "";
                  if (picked) {
                    setRestoreFile(picked);
                    if (restoreError) setRestoreError("");
                  }
                }}
              />
            </label>
          </div>

          <label>
            管理员密码
            <input
              type="password"
              autoComplete="current-password"
              required
              disabled={restoring}
              placeholder="请输入当前管理员密码"
              value={restorePassword}
              onChange={(e) => {
                setRestorePassword(e.target.value);
                if (restoreError) setRestoreError("");
              }}
            />
          </label>
          {restoreError && (
            <p className="admin-field-error" role="alert">
              {restoreError}
            </p>
          )}
          <div className="admin-modal-actions">
            <button
              type="button"
              className="admin-button secondary small"
              disabled={restoring}
              onClick={closeRestore}
            >
              取消
            </button>
            <button
              type="submit"
              className="admin-button small"
              disabled={restoring || !restoreFile || !restorePassword}
            >
              <Upload size={14} />
              {restoring ? "正在恢复…" : "确认恢复备份"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={resetOpen}
        onClose={closeReset}
        title="确认初始化数据"
        description="此操作不可撤销，请输入当前管理员密码以确认清空全部数据。"
      >
        <form
          className="admin-modal-body admin-reset-form"
          onSubmit={handleResetSubmit}
        >
          <div className="admin-reset-warning" role="note">
            <AlertTriangle size={15} />
            <span>
              即将永久删除全部 {data.sites.length} 个网站、
              {data.categories.length}{" "}
              个分类及图标资产，并恢复默认站点与插件配置（保留当前管理员账号）。
            </span>
          </div>
          <label>
            管理员密码
            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              required
              disabled={resetting}
              placeholder="请输入当前管理员密码"
              value={resetPassword}
              onChange={(e) => {
                setResetPassword(e.target.value);
                if (resetError) setResetError("");
              }}
            />
          </label>
          {resetError && (
            <p className="admin-field-error" role="alert">
              {resetError}
            </p>
          )}
          <div className="admin-modal-actions">
            <button
              type="button"
              className="admin-button secondary small"
              disabled={resetting}
              onClick={closeReset}
            >
              取消
            </button>
            <button
              type="submit"
              className="admin-button danger small"
              disabled={resetting || !resetPassword}
            >
              <Trash2 size={14} />
              {resetting ? "正在清空…" : "确认清空所有数据"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
