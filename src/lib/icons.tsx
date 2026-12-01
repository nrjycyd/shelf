import { useEffect, useRef, useState } from "react";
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

export function iconImageCandidates(site: GraphicSite): string[] {
  const type = site.iconType || (site.icon ? "builtin" : "favicon");
  const value = (site.iconValue || "").trim();

  if (type === "iconify" && isIconifyName(value)) {
    const [prefix, name] = value.toLowerCase().split(":");
    return [
      `https://api.iconify.design/${prefix}/${name}.svg?height=64&color=${encodeURIComponent(site.color)}`,
    ];
  }

  if (type === "image") {
    if (/^\/api\/v1\/icons\/[a-f0-9]{64}$/.test(value)) return [value];
    try {
      const url = new URL(value);
      if (
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      )
        return [url.href];
    } catch {}
    return [];
  }

  if (type === "favicon") {
    try {
      const url = new URL(site.url || "");
      if (["http:", "https:"].includes(url.protocol) && url.hostname) {
        const list: string[] = [];
        const isLocal =
          url.hostname === "localhost" ||
          /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname) ||
          url.hostname.includes(":");
        if (!isLocal) {
          list.push(
            `https://favicon.im/${encodeURIComponent(url.hostname)}?larger=true`,
          );
        }
        list.push(new URL("/favicon.ico", url).href);
        return list;
      }
    } catch {}
  }

  return [];
}

export function iconImageURL(site: GraphicSite) {
  return iconImageCandidates(site)[0] || "";
}

export function SiteGraphic({
  site,
  size = 19,
  onImageState,
}: {
  site: GraphicSite;
  size?: number;
  onImageState?: (loaded: boolean) => void;
}) {
  const candidates = iconImageCandidates(site);
  const candidatesKey = candidates.join("|");
  const [attempt, setAttempt] = useState(0);
  const [loadedSrc, setLoadedSrc] = useState("");
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setAttempt(0);
  }, [candidatesKey]);

  const source = candidates[attempt] || "";

  useEffect(() => {
    const img = imgRef.current;
    if (source && img && img.complete && img.naturalWidth > 0) {
      setLoadedSrc(source);
      onImageState?.(true);
    }
  }, [source, onImageState]);

  const type = site.iconType || (site.icon ? "builtin" : "favicon");
  const Icon = typeof site.icon === "string" ? getIcon(site.icon) : site.icon;

  if (source) {
    return (
      <img
        ref={imgRef}
        key={source}
        className={
          "shelf-site-image " + (loadedSrc === source ? "is-loaded" : "")
        }
        src={source}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          const next = attempt + 1;
          setAttempt(next);
          if (next >= candidates.length) {
            onImageState?.(false);
          }
        }}
        onLoad={() => {
          setLoadedSrc(source);
          onImageState?.(true);
        }}
      />
    );
  }

  if (type === "builtin" && Icon) {
    return <Icon size={size} strokeWidth={1.8} />;
  }

  return (
    <span aria-hidden="true">{site.symbol || site.name.slice(0, 1)}</span>
  );
}

export function siteBrandBadgeStyle(color: string) {
  return {
    color,
    backgroundColor: `${color}1a`,
    border: `1px solid ${color}2c`,
  };
}

export function SiteMark({
  site,
  onImageState,
}: {
  site: GraphicSite;
  onImageState?: (loaded: boolean) => void;
}) {
  const candidates = iconImageCandidates(site);
  const candidatesKey = candidates.join("|");
  const [imageActive, setImageActive] = useState(candidates.length > 0);

  useEffect(() => {
    setImageActive(candidates.length > 0);
  }, [candidatesKey]);

  const usesTray = imageActive && site.iconType !== "iconify";

  return (
    <span
      className={"admin-site-mark " + (usesTray ? "has-image" : "")}
      style={usesTray ? undefined : siteBrandBadgeStyle(site.color)}
    >
      <SiteGraphic
        site={site}
        onImageState={(ok) => {
          setImageActive(ok);
          onImageState?.(ok);
        }}
      />
    </span>
  );
}

export function safeLogoURL(raw?: string): string {
  const value = (raw || "").trim();
  if (!value) return "";
  if (/^\/api\/v1\/icons\/[a-f0-9]{64}$/.test(value)) return value;
  try {
    const u = new URL(value);
    if (
      ["http:", "https:"].includes(u.protocol) &&
      !u.username &&
      !u.password
    ) {
      return u.href;
    }
  } catch {
    /* ignore */
  }
  return "";
}

export function BrandLogo({
  logo,
  name,
  size = 18,
  className = "",
  bare = false,
}: {
  logo?: string;
  name?: string;
  size?: number;
  className?: string;
  bare?: boolean;
}) {
  const url = safeLogoURL(logo);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const showImage = !!url && !failed;

  if (bare) {
    return showImage ? (
      <img
        src={url}
        alt={name || "Logo"}
        className="shelf-brand-inline-img"
        style={{ width: size, height: size }}
        onError={() => setFailed(true)}
      />
    ) : (
      <Layers size={size} />
    );
  }

  return (
    <span className={className + (showImage ? " has-custom-logo" : "")}>
      {showImage ? (
        <img
          src={url}
          alt={name || "Logo"}
          className="shelf-brand-logo-img"
          onError={() => setFailed(true)}
        />
      ) : (
        <Layers size={size} />
      )}
    </span>
  );
}

const COLORFUL_ICONIFY_PREFIXES = new Set([
  "logos",
  "flat-color-icons",
  "twemoji",
  "fluent-emoji",
  "fluent-emoji-flat",
  "noto",
  "vscode-icons",
  "skill-icons",
  "catppuccin",
  "devicon",
  "circle-flags",
  "flag",
  "emojione",
  "openmoji",
  "streamline-emojis",
]);

export function CategoryIcon({
  icon,
  iconType,
  iconValue,
  size = 15,
}: {
  icon?: string;
  iconType?: "builtin" | "image" | "iconify";
  iconValue?: string;
  size?: number;
}) {
  const type = iconType || "builtin";
  const value = (iconValue || "").trim();
  const [failed, setFailed] = useState(false);

  const imageSrc = type === "image" ? safeLogoURL(value) : "";
  const validIconify = type === "iconify" && isIconifyName(value);
  const iconifyPrefix = validIconify ? value.toLowerCase().split(":")[0] : "";
  const iconifyName = validIconify ? value.toLowerCase().split(":")[1] : "";
  const iconifyURL = validIconify
    ? `https://api.iconify.design/${iconifyPrefix}/${iconifyName}.svg?height=64`
    : "";

  useEffect(() => {
    setFailed(false);
  }, [type, imageSrc, iconifyURL]);

  if (type === "image" && imageSrc && !failed) {
    return (
      <img
        src={imageSrc}
        alt=""
        aria-hidden="true"
        className="shelf-cat-icon-img"
        style={{ width: size, height: size }}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }

  if (validIconify && !failed) {
    if (COLORFUL_ICONIFY_PREFIXES.has(iconifyPrefix)) {
      return (
        <img
          src={iconifyURL}
          alt=""
          aria-hidden="true"
          className="shelf-cat-icon-img"
          style={{ width: size, height: size }}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      );
    }
    return (
      <i
        aria-hidden="true"
        className="shelf-cat-icon-mask"
        style={{
          width: size,
          height: size,
          WebkitMaskImage: `url("${iconifyURL}")`,
          maskImage: `url("${iconifyURL}")`,
        }}
      />
    );
  }

  const Builtin = getIcon(icon || "Compass");
  return <Builtin size={size} />;
}

export function applySiteFavicon(logo?: string) {
  if (typeof document === "undefined") return;
  const url = safeLogoURL(logo);
  const selector = 'link[rel="icon"][data-shelf-logo="true"]';
  const existing = document.head.querySelector<HTMLLinkElement>(selector);
  if (!url) {
    existing?.remove();
    return;
  }
  const link = existing || document.createElement("link");
  link.rel = "icon";
  link.dataset.shelfLogo = "true";
  link.href = url;
  if (!existing) document.head.appendChild(link);
}
