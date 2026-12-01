import { useEffect, useState } from "react";
import {
  Database,
  Download,
  Check,
  RefreshCw,
  PanelLeftOpen,
  Settings2,
  Upload,
  RotateCcw,
} from "lucide-react";
import { ApiError, api, json, downloadBackup, uploadIcon } from "../lib/api";
import { BrandLogo } from "../lib/icons";
import type { Settings as SiteSettings } from "../lib/types";
import { FieldError } from "./Admin";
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
  migration: string;
  database: string;
  status: string;
};

export function SystemPage({
  mutate,
  openMobileNav,
}: PageProps) {
  const [info, setInfo] = useState<SystemInfo | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [last, setLast] = useState(""),
    [attempt, setAttempt] = useState(0);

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

      <div className="admin-system-layout">
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <h2>运行状态</h2>
            <p>当前安装的应用与数据库版本。</p>
          </div>
          {error ? (
            <div className="admin-panel-body">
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
                <dt>数据库</dt>
                <dd>{info.database}</dd>
              </div>
              <div>
                <dt>结构版本</dt>
                <dd>{info.migration}</dd>
              </div>
            </dl>
          ) : (
            <div className="admin-panel-body" role="status">
              正在读取状态…
            </div>
          )}
        </section>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <h2>
              <Database size={15} />
              数据备份
            </h2>
            <p>下载包含网站、分类、设置和图标资产的完整数据库。</p>
          </div>
          <div className="admin-panel-body">
            <p>备份含账号与登录会话，请存放在可信位置。恢复后建议重新登录。</p>
            <div>
              <button
                type="button"
                className="admin-button small"
                disabled={busy}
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
                {busy ? "正在生成备份…" : "下载数据库备份"}
              </button>
            </div>
            {last && (
              <p className="admin-backup-result" role="status">
                <Check size={14} />
                最近生成：{last}
              </p>
            )}
          </div>
        </section>

        <section className="admin-panel admin-upgrade-note">
          <div className="admin-panel-heading">
            <h2>升级与恢复说明</h2>
            <p>通过 Docker 或二进制更新应用，数据保存在持久化目录中。</p>
          </div>
          <div className="admin-panel-body">
            <p>
              升级前先生成备份。恢复数据需要停止服务，按安装文档替换 SQLite
              数据库文件，再重新启动。回退到旧版应用时，请使用与旧版兼容的数据库备份。
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
