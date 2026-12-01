import { useState } from "react";
import {
  ArrowUpRight,
  Download,
  Globe,
  LoaderCircle,
  Upload,
} from "lucide-react";
import { ApiError, fetchSiteIcon, uploadIcon } from "../lib/api";
import { iconMap, isIconifyName } from "../lib/icons";
import type { Site } from "../lib/types";
import { FieldError } from "./Admin";
import type { PageProps } from "./Admin";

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
  const type = form.iconType || (form.icon ? "builtin" : "favicon");
  const custom = type === "image" || type === "iconify";

  const customValue = (value: string) =>
    onChange({
      ...form,
      iconType: isIconifyName(value) ? "iconify" : "image",
      iconValue: value,
    });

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
        onChange({
          ...form,
          iconType: "image",
          iconValue: result.url,
        });
      }
    } finally {
      setFetching(false);
      setUploading(false);
    }
  };

  const canFetch = /^https?:\/\/[^/\s]+/i.test(form.url.trim());

  return (
    <>
      <div className="admin-form-grid">
        <label>
          图标来源
          <select
            value={custom ? "custom" : type}
            onChange={(e) => {
              const value = e.target.value;
              onChange({
                ...form,
                iconType:
                  value === "custom" ? "image" : (value as Site["iconType"]),
                iconValue: custom && value === "custom" ? form.iconValue : "",
                icon: value === "builtin" ? form.icon || "Compass" : "",
              });
            }}
          >
            <option value="favicon">网址自动提取（默认）</option>
            <option value="custom">已缓存 / 上传图片 / Iconify</option>
            <option value="text">文字标识</option>
            <option value="builtin">内置图标（兼容）</option>
          </select>
          <FieldError issue={issue} name="iconType" />
        </label>
        <label>
          回退徽章色
          <input
            type="color"
            value={form.color}
            onChange={(e) => onChange({ ...form, color: e.target.value })}
          />
          <FieldError issue={issue} name="color" />
        </label>
      </div>

      {type === "favicon" && (
        <div className="admin-favicon-box">
          <div className="admin-info">
            <Globe size={16} />
            <span>
              默认从网址自动提取图标；点击下方按钮可由服务端抓取高清图标并缓存到数据库，前台本地秒开且随备份保存。
            </span>
          </div>
          <div className="admin-icon-tools">
            <button
              type="button"
              className="admin-button secondary small"
              disabled={!canFetch || uploading || fetching}
              onClick={() => void handleFetchFromURL()}
            >
              {fetching ? (
                <LoaderCircle size={14} className="admin-spin" />
              ) : (
                <Download size={14} />
              )}
              {fetching ? "正在抓取高清图标…" : "抓取高清图标并缓存"}
            </button>
            {!canFetch && (
              <span className="admin-field-hint">请先填写完整的 http(s) 网址</span>
            )}
          </div>
        </div>
      )}

      {type === "builtin" && (
        <label>
          内置图标
          <select
            value={form.icon || "Compass"}
            onChange={(e) => onChange({ ...form, icon: e.target.value })}
          >
            {Object.keys(iconMap).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <FieldError issue={issue} name="icon" />
        </label>
      )}

      {custom && (
        <div className="admin-custom-icon">
          <label>
            图片地址或 Iconify 名称
            <input
              maxLength={2048}
              value={form.iconValue || ""}
              onChange={(e) => customValue(e.target.value)}
              placeholder="/api/v1/icons/…、https://… 或 simple-icons:github"
            />
            <FieldError issue={issue} name="iconValue" />
          </label>
          <div className="admin-icon-examples">
            {["simple-icons:github", "logos:google-gmail", "mdi:home"].map(
              (name) => (
                <button
                  type="button"
                  key={name}
                  onClick={() => customValue(name)}
                >
                  {name}
                </button>
              ),
            )}
          </div>
          <div className="admin-icon-tools">
            <button
              type="button"
              className="admin-button secondary small"
              disabled={!canFetch || uploading || fetching}
              onClick={() => void handleFetchFromURL()}
            >
              {fetching ? (
                <LoaderCircle size={14} className="admin-spin" />
              ) : (
                <Download size={14} />
              )}
              {fetching ? "抓取中…" : "重新从网址抓取"}
            </button>
            <label className="admin-icon-upload">
              <Upload size={15} />
              {uploading && !fetching ? "正在上传…" : "上传本地图片"}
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
                    if (ok && result)
                      onChange({
                        ...form,
                        iconType: "image",
                        iconValue: result.url,
                      });
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            <a
              href="https://icon-sets.iconify.design/"
              target="_blank"
              rel="noreferrer"
            >
              Iconify
              <ArrowUpRight size={13} />
            </a>
          </div>
          <p className="admin-field-hint">
            支持 PNG、JPEG、GIF、WebP（≤2 MB、2048×2048），缓存与上传的图标随数据库一起备份。
          </p>
          <FieldError issue={issue} name="file" />
        </div>
      )}

      <label>
        {type === "text" ? "文字标识" : "备用文字标识"}
        <input
          maxLength={2}
          value={form.symbol}
          onChange={(e) => onChange({ ...form, symbol: e.target.value })}
          placeholder="图标无法加载时显示，默认取名称首字"
        />
        <FieldError issue={issue} name="symbol" />
      </label>
    </>
  );
}
