import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import "./icons.css";
import {
  Compass,
  Sparkles,
  Code2,
  Palette,
  BookOpen,
  Globe,
  Box,
  Play,
  Layers,
  Zap,
  Github,
  Figma,
  Aperture,
  Bookmark,
  FileText,
} from "lucide-react";
export const iconMap = {
  Compass,
  Sparkles,
  Code2,
  Palette,
  BookOpen,
  Globe,
  Box,
  Play,
  Layers,
  Zap,
  Github,
  Figma,
  Aperture,
  Bookmark,
  FileText,
};
export function getIcon(name: string) {
  return iconMap[name as keyof typeof iconMap] || Compass;
}
export type GraphicSite = {
  name: string;
  color: string;
  symbol: string;
  url?: string;
  icon?: string | LucideIcon;
  iconType?: string;
  iconValue?: string;
};
export function isIconifyName(value: string) {
  return (
    /^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value.trim()) &&
    /[a-z]/i.test(value.split(":")[1] || "")
  );
}
export function iconImageURL(site: GraphicSite) {
  const type = site.iconType || (site.icon ? "builtin" : "text"),
    value = (site.iconValue || "").trim();
  if (type === "iconify" && isIconifyName(value)) {
    const [prefix, name] = value.toLowerCase().split(":");
    return `https://api.iconify.design/${prefix}/${name}.svg?height=64&color=${encodeURIComponent(site.color)}`;
  }
  if (type === "image") {
    if (/^\/api\/v1\/icons\/[a-f0-9]{64}$/.test(value)) return value;
    try {
      const url = new URL(value);
      if (
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      )
        return url.href;
    } catch {}
  }
  if (type === "favicon") {
    try {
      const url = new URL(site.url || "");
      if (["http:", "https:"].includes(url.protocol))
        return new URL("/favicon.ico", url).href;
    } catch {}
  }
  return "";
}
export function SiteGraphic({
  site,
  size = 21,
  onImageState,
}: {
  site: GraphicSite;
  size?: number;
  onImageState?: (loaded: boolean) => void;
}) {
  const source = iconImageURL(site),
    [failed, setFailed] = useState("");
  const type = site.iconType || (site.icon ? "builtin" : "text"),
    Icon = typeof site.icon === "string" ? getIcon(site.icon) : site.icon;
  if (source && failed !== source)
    return (
      <img
        className="shelf-site-image"
        src={source}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => {
          setFailed(source);
          onImageState?.(false);
        }}
        onLoad={() => onImageState?.(true)}
      />
    );
  if (type === "builtin" && Icon) return <Icon size={size} strokeWidth={1.8} />;
  return <span aria-hidden="true">{site.symbol || site.name.slice(0, 1)}</span>;
}
export function SiteMark({
  site,
  onImageState,
}: {
  site: GraphicSite;
  onImageState?: (loaded: boolean) => void;
}) {
  return (
    <span
      className="admin-site-mark"
      style={{ color: site.color, backgroundColor: site.color + "14" }}
    >
      <SiteGraphic site={site} onImageState={onImageState} />
    </span>
  );
}
