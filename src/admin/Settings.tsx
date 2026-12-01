import { useEffect, useState } from "react";
import { Database, Download, Check, Layers, RefreshCw } from "lucide-react";
import { api, json, downloadBackup } from "../lib/api";
import { FieldError } from "./Admin";
import type { PageProps } from "./Admin";
export function SettingsPage({ data, mutate, setDirty, issue }: PageProps) {
  const [initial, setInitial] = useState(data.settings),
    [form, setForm] = useState(data.settings),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    // Preserve unsaved input when a session is renewed; accept fresh data after a save.
    if (busy || JSON.stringify(form) === JSON.stringify(initial)) {
      setInitial(data.settings);
      setForm(data.settings);
    }
  }, [data.settings]);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
  return (
    <div className="admin-settings-layout">
      <form
        className="admin-panel admin-settings-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            if (
              await mutate(
                () => api("/admin/settings", json("PUT", form)),
                "站点设置已保存",
              )
            ) {
              const saved = {
                ...form,
                name: form.name.trim(),
                description: form.description.trim(),
                footer: form.footer.trim(),
                version: form.version + 1,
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
          <p>这些内容会显示在公开的网站导航中。</p>
        </div>
        <fieldset className="admin-panel-body" disabled={busy}>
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
          <button className="admin-button" disabled={!dirty || busy}>
            {busy ? "保存中…" : "保存设置"}
          </button>
        </div>
      </form>
      <aside className="admin-settings-preview">
        <span>展示预览</span>
        <div>
          <Layers size={27} />
          <strong>{form.name || "站点名称"}</strong>
          <p>{form.description}</p>
        </div>
        <p>
          {form.name} · {form.footer}
        </p>
        <div className="admin-info">
          访客的主题、列数和收藏保留在各自浏览器中。
        </div>
      </aside>
    </div>
  );
}
type SystemInfo = {
  version: string;
  migration: string;
  database: string;
  status: string;
};
export function SystemPage({ mutate }: PageProps) {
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
              className="admin-button secondary"
              onClick={() => setAttempt((v) => v + 1)}
            >
              <RefreshCw size={16} />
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
            <Database size={18} />
            数据备份
          </h2>
          <p>下载包含网站、分类、设置和管理员信息的完整数据库。</p>
        </div>
        <div className="admin-panel-body">
          <p>备份含账号与登录会话，请存放在可信的位置。恢复后建议重新登录。</p>
          <button
            className="admin-button"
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
            <Download size={17} />
            {busy ? "正在生成备份…" : "下载数据库备份"}
          </button>
          {last && (
            <p className="admin-backup-result" role="status">
              <Check size={15} />
              最近生成：{last}
            </p>
          )}
        </div>
      </section>
      <section className="admin-panel admin-upgrade-note">
        <div className="admin-panel-heading">
          <h2>升级与恢复</h2>
          <p>通过 Docker 更新应用镜像，数据保存在持久化目录中。</p>
        </div>
        <div className="admin-panel-body">
          <p>
            升级前先生成备份。恢复数据需要停止服务，按安装文档替换数据库，再重新启动。
          </p>
          <p>回退到旧版应用时，请使用与旧版兼容的数据库备份。</p>
        </div>
      </section>
    </div>
  );
}
