import { useState } from "react";
import {
  ArrowUpRight,
  Download,
  LoaderCircle,
  Sparkles,
  Upload,
} from "lucide-react";
import { ApiError, fetchSiteIcon, uploadIcon } from "../lib/api";
import { hasCuratedIconForURL } from "../lib/curatedIcons";
import { iconMap } from "../lib/icons";
import type { Site } from "../lib/types";
import { FieldError } from "./Admin";
import type { PageProps } from "./Admin";

type SiteIconMode = "favicon" | "iconify" | "image" | "text" | "builtin";

const ICON_MODES: Array<[SiteIconMode, string]> = [
  ["favicon", "网址提取"],
  ["iconify", "Iconify"],
  ["image", "图片"],
  ["text", "文字"],
  ["builtin", "内置"],
];

export function IconField({
  form,
  onChange,
  uploading,
  setUploading,
  mutate,
  issue,
}: {
  form: Site;
  onChange: (site: Site) => void;
  uploading: boolean;
  setUploading: (value: boolean) => void;
  mutate: PageProps["mutate"];
  issue: PageProps["issue"];
}) {
  const [fetching, setFetching] = useState(false);
  const type: SiteIconMode =
    (form.iconType as SiteIconMode) || (form.icon ? "builtin" : "favicon");

  const [iconifyDraft, setIconifyDraft] = useState(
    type === "iconify" ? form.iconValue || "" : "",
  );
  const [imageDraft, setImageDraft] = useState(
    type === "image" ? form.iconValue || "" : "",
  );

  const switchMode = (next: SiteIconMode) => {
    if (next === type) return;
    if (next === "iconify") {
      onChange({
        ...form,
        iconType: "iconify",
        iconValue: iconifyDraft,
        icon: "",
      });
    } else if (next === "image") {
      onChange({
        ...form,
        iconType: "image",
        iconValue: imageDraft,
        icon: "",
      });
    } else if (next === "builtin") {
      onChange({
        ...form,
        iconType: "builtin",
        iconValue: "",
        icon: form.icon || "Compass",
      });
    } else {
      onChange({
        ...form,
        iconType: next,
        iconValue: "",
        icon: "",
      });
    }
  };

  const handleFetchFromURL = async () => {
    const url = form.url.trim();
    if (!url) return;
    setFetching(true);
    setUploading(true);
    try {
      let result: { url: string; width: number; height: number } | undefined;
      const ok = await mutate(async () => {
        result = await fetchSiteIcon(url);
      }, "已提取高清图标并缓存到本地数据库");
      if (ok && result) {
        setImageDraft(result.url);
        onChange({
          ...form,
          iconType: "image",
          iconValue: result.url,
          icon: "",
        });
      }
    } finally {
      setFetching(false);
      setUploading(false);
    }
  };

  const canFetch = /^https?:\/\/[^/\s]+/i.test(form.url.trim());
  const hasCurated = canFetch && hasCuratedIconForURL(form.url);

  return (
    <>
      <div className="admin-icon-source-field">
        <span className="admin-field-label">图标来源</span>
        <div
          className="admin-seg-group full-width flex-seg"
          role="radiogroup"
          aria-label="图标来源"
        >
          {ICON_MODES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={type === key}
              className={"admin-seg-btn " + (type === key ? "is-active" : "")}
              onClick={() => switchMode(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <FieldError issue={issue} name="iconType" />
      </div>

      <div className="admin-icon-mode-panel">
        {type === "favicon" && (
          <>
            <div className="admin-icon-tools">
              <button
                type="button"
                className="admin-button secondary small"
                disabled={!canFetch || uploading || fetching}
                onClick={() => void handleFetchFromURL()}
              >
                {fetching ? (
                  <LoaderCircle size={13.5} className="admin-spin" />
                ) : (
                  <Download size={13.5} />
                )}
                {fetching ? "正在抓取…" : "抓取高清图标并缓存"}
              </button>
            </div>
            <div className="admin-field-foot-meta">
              <span className="admin-field-hint">
                {hasCurated
                  ? "已命中高清策展矢量库（无框直出 + 自动适配暗色），无需再缓存位图"
                  : canFetch
                    ? "未命中策展库时回退圆形网站图标，也可点击缓存到本地数据库"
                    : "请先在上方填写完整的 http(s) 网址"}
              </span>
            </div>
          </>
        )}

        {type === "iconify" && (
          <>
            <input
              aria-label="Iconify 名称"
              maxLength={150}
              value={form.iconValue || ""}
              onChange={(e) => {
                const val = e.target.value;
                setIconifyDraft(val);
                onChange({ ...form, iconType: "iconify", iconValue: val });
              }}
              placeholder="输入 Iconify 名称，例如：simple-icons:github"
            />
            <div className="admin-field-foot-meta">
              <span className="admin-field-hint">
                单色图标将使用下方徽章色渲染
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

        {type === "image" && (
          <>
            <div className="admin-inline-upload-row">
              <input
                aria-label="图片地址"
                maxLength={2048}
                value={form.iconValue || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setImageDraft(val);
                  onChange({ ...form, iconType: "image", iconValue: val });
                }}
                placeholder="粘贴 https:// 图片链接"
              />
              <label className="admin-icon-upload admin-icon-upload-inline">
                <Upload size={14} />
                {uploading && !fetching ? "上传中…" : "上传"}
                <input
                  aria-label="上传本地图片"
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
                          throw new ApiError("图片不得超过 2 MB", 400, "file");
                        result = await uploadIcon(file);
                      }, "图标已上传");
                      if (ok && result) {
                        setImageDraft(result.url);
                        onChange({
                          ...form,
                          iconType: "image",
                          iconValue: result.url,
                          icon: "",
                        });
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
                支持 PNG / JPG / WebP（≤2 MB），随数据库备份
              </span>
              {hasCurated && (
                <button
                  type="button"
                  className="admin-field-ext"
                  disabled={uploading || fetching}
                  onClick={() => switchMode("favicon")}
                >
                  <Sparkles size={12} />
                  切换高清策展图标
                </button>
              )}
              {canFetch && (
                <button
                  type="button"
                  className="admin-field-ext"
                  disabled={uploading || fetching}
                  onClick={() => void handleFetchFromURL()}
                >
                  {fetching ? (
                    <LoaderCircle size={12} className="admin-spin" />
                  ) : (
                    <Download size={12} />
                  )}
                  {fetching ? "抓取中…" : "从网址抓取"}
                </button>
              )}
            </div>
            <FieldError issue={issue} name="iconValue" />
            <FieldError issue={issue} name="file" />
          </>
        )}

        {type === "text" && (
          <>
            <div className="admin-info admin-info-compact">
              直接使用下方「文字标识」与「徽章色」生成纯色圆角图标
            </div>
            <div className="admin-field-foot-meta">
              <span className="admin-field-hint">
                零外部依赖，适合内网或无图标网站
              </span>
            </div>
          </>
        )}

        {type === "builtin" && (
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
                        "admin-builtin-chip " + (selected ? "is-selected" : "")
                      }
                      onClick={() =>
                        onChange({ ...form, icon: name, iconType: "builtin" })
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
      </div>

      <div className="admin-form-grid">
        <label>
          {type === "text" ? "文字标识" : "备用文字标识"}
          <input
            maxLength={2}
            value={form.symbol}
            onChange={(e) => onChange({ ...form, symbol: e.target.value })}
            placeholder="默认取名称首字"
          />
          <FieldError issue={issue} name="symbol" />
        </label>
        <label>
          {type === "iconify" || type === "text" || type === "builtin"
            ? "图标徽章色"
            : "回退徽章色"}
          <input
            type="color"
            value={form.color}
            onChange={(e) => onChange({ ...form, color: e.target.value })}
          />
          <FieldError issue={issue} name="color" />
        </label>
      </div>
    </>
  );
}
