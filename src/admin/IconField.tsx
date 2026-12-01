import { Upload, Image as ImageIcon, ArrowUpRight } from "lucide-react";
import { uploadIcon, ApiError } from "../lib/api";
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
  const type = form.iconType || (form.icon ? "builtin" : "text"),
    custom = type === "image" || type === "iconify";
  const customValue = (value: string) =>
    onChange({
      ...form,
      iconType: isIconifyName(value) ? "iconify" : "image",
      iconValue: value,
    });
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
                icon: value === "builtin" ? form.icon || "Compass" : form.icon,
              });
            }}
          >
            <option value="text">文字标识</option>
            <option value="builtin">内置图标</option>
            <option value="custom">图片 / Iconify</option>
            <option value="favicon">网站 favicon</option>
          </select>
          <FieldError issue={issue} name="iconType" />
        </label>
        <label>
          图标颜色
          <input
            type="color"
            value={form.color}
            onChange={(e) => onChange({ ...form, color: e.target.value })}
          />
          <FieldError issue={issue} name="color" />
        </label>
      </div>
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
              placeholder="https://… 或 simple-icons:github"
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
            <label className="admin-icon-upload">
              <Upload size={16} />
              {uploading ? "正在上传…" : "上传本地图片"}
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
              搜索 Iconify 图标
              <ArrowUpRight size={13} />
            </a>
          </div>
          <p className="admin-field-hint">
            PNG、JPEG、GIF 或 WebP，最多 2
            MB、2048×2048。上传图片随数据库一起备份。
          </p>
          <FieldError issue={issue} name="file" />
        </div>
      )}
      {type === "favicon" && (
        <div className="admin-info">
          <ImageIcon size={17} />
          <span>使用网站根目录的 /favicon.ico，无法加载时显示文字标识。</span>
        </div>
      )}
      <label>
        {type === "text" ? "文字标识" : "备用文字标识"}
        <input
          maxLength={2}
          value={form.symbol}
          onChange={(e) => onChange({ ...form, symbol: e.target.value })}
          placeholder="默认使用名称首字"
        />
        <FieldError issue={issue} name="symbol" />
      </label>
    </>
  );
}
