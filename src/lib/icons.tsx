import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { curatedIconURLs } from "./curatedIcons";
import { useIsDarkMode } from "./theme";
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

export type IconCandidate = {
  url: string;
  mode: "curated" | "avatar" | "badge-icon";
};

export type AvatarImageTone =
  | "default"
  | "opaque"
  | "opaque-light"
  | "self-rounded"
  | "self-rounded-light"
  | "transparent"
  | "transparent-dark"
  | "transparent-dark-mono";

export type ResolvedIconVisual = {
  mode: "curated" | "avatar" | "badge";
  avatarTone?: AvatarImageTone;
};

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

export function isIconifyName(value: string) {
  return (
    /^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value.trim()) &&
    /[a-z]/i.test(value.split(":")[1] || "")
  );
}

export function isColorfulIconify(value: string) {
  if (!isIconifyName(value)) return false;
  const prefix = value.trim().toLowerCase().split(":")[0];
  return COLORFUL_ICONIFY_PREFIXES.has(prefix);
}

function parseHexRGB(hex: string): [number, number, number] | null {
  const clean = (hex || "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function toHexRGB(r: number, g: number, b: number): string {
  const clamp = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function relativeLuminance(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Ensures brand badge ink stays legible on dark cards (e.g. GitHub #292c32, Vercel #17191d).
 */
export function adaptiveBadgeColor(color: string, isDark: boolean): string {
  const rgb = parseHexRGB(color);
  if (!rgb) return isDark ? "#dce3f0" : color;
  const [r, g, b] = rgb;
  const lum = relativeLuminance(r, g, b);
  if (isDark) {
    if (lum < 0.24) {
      // Very dark neutral/brand colors -> lift cleanly toward soft light ink
      const mix = 0.78;
      return toHexRGB(
        r + (236 - r) * mix,
        g + (240 - g) * mix,
        b + (248 - b) * mix,
      );
    }
    if (lum < 0.45) {
      const mix = 0.4;
      return toHexRGB(
        r + (244 - r) * mix,
        g + (246 - g) * mix,
        b + (252 - b) * mix,
      );
    }
    return color;
  }
  if (lum > 0.82) {
    return toHexRGB(r * 0.58, g * 0.58, b * 0.58);
  }
  return color;
}

const imageToneCache = new Map<string, AvatarImageTone>();

function probeSameOriginImageTone(
  img: HTMLImageElement,
  src: string,
): AvatarImageTone {
  const cached = imageToneCache.get(src);
  if (cached) return cached;
  if (!src.startsWith("/")) return "default";

  try {
    const size = 16;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "default";
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    const corners = [
      [0, 0],
      [size - 1, 0],
      [0, size - 1],
      [size - 1, size - 1],
      [1, 1],
      [size - 2, 1],
      [1, size - 2],
      [size - 2, size - 2],
    ];
    let opaqueCorners = 0;
    let cornerLumSum = 0;
    for (const [x, y] of corners) {
      const idx = (y * size + x) * 4;
      const a = data[idx + 3];
      if (a > 210) {
        opaqueCorners++;
        cornerLumSum += relativeLuminance(
          data[idx],
          data[idx + 1],
          data[idx + 2],
        );
      }
    }

    let opaquePixels = 0;
    let visiblePixels = 0;
    let lumSum = 0;
    let satSum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a > 200) opaquePixels++;
      if (a < 80) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      visiblePixels++;
      lumSum += relativeLuminance(r, g, b);
      satSum += max === 0 ? 0 : (max - min) / max;
    }

    const totalPixels = size * size;
    const opaqueRatio = opaquePixels / totalPixels;

    let tone: AvatarImageTone;
    if (opaqueCorners >= 6) {
      const avgCornerLum = cornerLumSum / opaqueCorners;
      tone = avgCornerLum > 0.85 ? "opaque-light" : "opaque";
    } else if (opaqueRatio >= 0.68) {
      // Pre-rounded / circular solid app icon (e.g. TikTok/Baidu PNG with transparent corners):
      // render cleanly without wrapping inside an extra white ring.
      const avgLum = visiblePixels > 0 ? lumSum / visiblePixels : 0.5;
      tone = avgLum > 0.82 ? "self-rounded-light" : "self-rounded";
    } else if (visiblePixels > 0) {
      const avgLum = lumSum / visiblePixels;
      const avgSat = satSum / visiblePixels;
      if (avgLum < 0.24 && avgSat < 0.22) {
        tone = "transparent-dark-mono";
      } else if (avgLum < 0.34) {
        tone = "transparent-dark";
      } else {
        tone = "transparent";
      }
    } else {
      tone = "transparent";
    }
    imageToneCache.set(src, tone);
    return tone;
  } catch {
    return "default";
  }
}

export function iconImageCandidates(
  site: GraphicSite,
  isDark = false,
): IconCandidate[] {
  const type = site.iconType || (site.icon ? "builtin" : "favicon");
  const value = (site.iconValue || "").trim();

  if (type === "iconify" && isIconifyName(value)) {
    const [prefix, name] = value.toLowerCase().split(":");
    if (isColorfulIconify(value)) {
      return [
        {
          url: `https://api.iconify.design/${prefix}/${name}.svg?height=64`,
          mode: "curated",
        },
      ];
    }
    const ink = adaptiveBadgeColor(site.color, isDark);
    return [
      {
        url: `https://api.iconify.design/${prefix}/${name}.svg?height=64&color=${encodeURIComponent(ink)}`,
        mode: "badge-icon",
      },
    ];
  }

  if (type === "image") {
    if (/^\/api\/v1\/icons\/[a-f0-9]{64}$/.test(value)) {
      return [{ url: value, mode: "avatar" }];
    }
    try {
      const url = new URL(value);
      if (
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      ) {
        return [{ url: url.href, mode: "avatar" }];
      }
    } catch {}
    return [];
  }

  if (type === "favicon") {
    try {
      const url = new URL(site.url || "");
      if (["http:", "https:"].includes(url.protocol) && url.hostname) {
        const list: IconCandidate[] = [];
        const isLocal =
          url.hostname === "localhost" ||
          /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname) ||
          url.hostname.includes(":");
        if (!isLocal) {
          for (const curated of curatedIconURLs(url.hostname, isDark)) {
            list.push({ url: curated, mode: "curated" });
          }
          list.push({
            url: `https://favicon.im/${encodeURIComponent(url.hostname)}?larger=true`,
            mode: "avatar",
          });
        }
        list.push({
          url: new URL("/favicon.ico", url).href,
          mode: "avatar",
        });
        return list;
      }
    } catch {}
  }

  return [];
}

export function SiteGraphic({
  site,
  size = 18,
  isDark = false,
  onVisualChange,
}: {
  site: GraphicSite;
  size?: number;
  isDark?: boolean;
  onVisualChange?: (visual: ResolvedIconVisual) => void;
}) {
  const candidates = useMemo(
    () => iconImageCandidates(site, isDark),
    [site.iconType, site.iconValue, site.icon, site.url, site.color, isDark],
  );
  const candidatesKey = candidates.map((c) => `${c.mode}:${c.url}`).join("|");
  const [attempt, setAttempt] = useState(0);
  const [loadedSrc, setLoadedSrc] = useState("");
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setAttempt(0);
  }, [candidatesKey]);

  const current = candidates[attempt];
  const source = current?.url || "";

  const reportLoaded = useCallback(
    (img: HTMLImageElement, cand: IconCandidate) => {
      setLoadedSrc(cand.url);
      if (cand.mode === "curated") {
        onVisualChange?.({ mode: "curated" });
      } else if (cand.mode === "badge-icon") {
        onVisualChange?.({ mode: "badge" });
      } else {
        const tone = probeSameOriginImageTone(img, cand.url);
        onVisualChange?.({ mode: "avatar", avatarTone: tone });
      }
    },
    [onVisualChange],
  );

  useEffect(() => {
    const img = imgRef.current;
    if (current && img && img.complete && img.naturalWidth > 0) {
      reportLoaded(img, current);
    } else if (!current) {
      onVisualChange?.({ mode: "badge" });
    }
  }, [current, reportLoaded, onVisualChange]);

  const type = site.iconType || (site.icon ? "builtin" : "favicon");
  const Icon = typeof site.icon === "string" ? getIcon(site.icon) : site.icon;

  if (current && source) {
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
            onVisualChange?.({ mode: "badge" });
          }
        }}
        onLoad={(e) => {
          reportLoaded(e.currentTarget, current);
        }}
      />
    );
  }

  if (type === "builtin" && Icon) {
    return <Icon size={size} strokeWidth={1.85} />;
  }

  return (
    <span aria-hidden="true">{site.symbol || site.name.slice(0, 1)}</span>
  );
}

export function siteBrandBadgeStyle(color: string, isDark = false) {
  const ink = adaptiveBadgeColor(color, isDark);
  const rgb = parseHexRGB(ink);
  if (rgb) {
    const [r, g, b] = rgb;
    return {
      color: ink,
      backgroundColor: isDark
        ? `rgba(${r}, ${g}, ${b}, 0.15)`
        : `rgba(${r}, ${g}, ${b}, 0.1)`,
      border: isDark
        ? `1px solid rgba(${r}, ${g}, ${b}, 0.24)`
        : `1px solid rgba(${r}, ${g}, ${b}, 0.18)`,
    };
  }
  return {
    color: ink,
    backgroundColor: `${ink}1a`,
    border: `1px solid ${ink}2c`,
  };
}

export function initialIconVisual(
  candidates: IconCandidate[],
): ResolvedIconVisual {
  const first = candidates[0];
  if (!first) return { mode: "badge" };
  if (first.mode === "curated") return { mode: "curated" };
  if (first.mode === "badge-icon") return { mode: "badge" };
  return { mode: "avatar", avatarTone: "default" };
}

export function iconVisualClassNames(visual: ResolvedIconVisual): string {
  if (visual.mode === "curated") return "site-icon-curated";
  if (visual.mode === "avatar") {
    const tone = visual.avatarTone || "default";
    return `site-icon-avatar avatar-tone-${tone}`;
  }
  return "site-icon-badge";
}

export function SiteMark({
  site,
  onImageState,
}: {
  site: GraphicSite;
  onImageState?: (loaded: boolean) => void;
}) {
  const isDark = useIsDarkMode();
  const candidates = useMemo(
    () => iconImageCandidates(site, isDark),
    [site.iconType, site.iconValue, site.icon, site.url, site.color, isDark],
  );
  const candidatesKey = candidates.map((c) => `${c.mode}:${c.url}`).join("|");
  const [visual, setVisual] = useState<ResolvedIconVisual>(() =>
    initialIconVisual(candidates),
  );

  useEffect(() => {
    setVisual(initialIconVisual(candidates));
  }, [candidatesKey]);

  const handleVisual = useCallback(
    (next: ResolvedIconVisual) => {
      setVisual(next);
      onImageState?.(next.mode !== "badge");
    },
    [onImageState],
  );

  const isBadge = visual.mode === "badge";

  return (
    <span
      className={"admin-site-mark " + iconVisualClassNames(visual)}
      style={isBadge ? siteBrandBadgeStyle(site.color, isDark) : undefined}
    >
      <SiteGraphic
        site={site}
        size={17}
        isDark={isDark}
        onVisualChange={handleVisual}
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

const SHELF_PAGE_BOT_PATH =
  "M14.5 50.5C24 41 37.5 37.5 52 40.2C44.5 49.8 31 53.8 14.5 50.5Z";
const SHELF_PAGE_MID_PATH =
  "M8.5 38.5C19.5 27.2 36 22.8 55.5 26.2C46.8 37.6 30.5 42.8 8.5 38.5Z";
const SHELF_PAGE_TOP_PATH =
  "M11.5 25.8C21 14.5 36 9.8 53.5 13C45.8 23.8 31.2 29 11.5 25.8Z";

const DEFAULT_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="5 5 54 54" fill="none"><defs><linearGradient id="m" x1="8" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#22B8F0"/><stop offset="52%" stop-color="#4568E8"/><stop offset="100%" stop-color="#7C4DFF"/></linearGradient><linearGradient id="s" x1="56" y1="14" x2="10" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#60A5FA"/><stop offset="54%" stop-color="#4F46E5"/><stop offset="100%" stop-color="#9333EA"/></linearGradient></defs><path d="${SHELF_PAGE_BOT_PATH}" fill="url(#s)" fill-opacity="0.58"/><path d="${SHELF_PAGE_MID_PATH}" fill="url(#s)" fill-opacity="0.88"/><path d="${SHELF_PAGE_TOP_PATH}" fill="url(#m)"/></svg>`;

export const DEFAULT_SHELF_FAVICON = `data:image/svg+xml,${encodeURIComponent(DEFAULT_FAVICON_SVG)}`;

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function")
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function ShelfLogoMark({
  size,
  animated = true,
  className = "",
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const reducedMotion = useReducedMotion();
  const runAnim = animated && !reducedMotion;
  const compact = Boolean(size && size < 24);
  const hasGlow = !compact;

  const classes = [
    "shelf-logo-svg",
    hasGlow ? "has-glow" : "",
    runAnim ? "is-animated" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <svg
      viewBox={compact ? "5 5 54 54" : "0 0 64 64"}
      width={size ?? "100%"}
      height={size ?? "100%"}
      fill="none"
      aria-hidden="true"
      className={classes}
    >
      <defs>
        <linearGradient
          id={`shelf_main_${uid}`}
          x1="8"
          y1="8"
          x2="54"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          <stop
            offset="0%"
            style={{ stopColor: "var(--shelf-mark-c1, #22b8f0)" }}
          />
          <stop
            offset="52%"
            style={{ stopColor: "var(--shelf-mark-c2, #4568e8)" }}
          />
          <stop
            offset="100%"
            style={{ stopColor: "var(--shelf-mark-c3, #7c4dff)" }}
          />
        </linearGradient>
        <linearGradient
          id={`shelf_sub_${uid}`}
          x1="56"
          y1="14"
          x2="10"
          y2="54"
          gradientUnits="userSpaceOnUse"
        >
          <stop
            offset="0%"
            style={{ stopColor: "var(--shelf-mark-b1, #60a5fa)" }}
          />
          <stop
            offset="54%"
            style={{ stopColor: "var(--shelf-mark-b2, #4f46e5)" }}
          />
          <stop
            offset="100%"
            style={{ stopColor: "var(--shelf-mark-b3, #9333ea)" }}
          />
        </linearGradient>
      </defs>

      <g className="shelf-page-bot">
        <path
          d={SHELF_PAGE_BOT_PATH}
          fill={`url(#shelf_sub_${uid})`}
          fillOpacity="0.58"
        />
      </g>
      <g className="shelf-page-mid">
        <path
          d={SHELF_PAGE_MID_PATH}
          fill={`url(#shelf_sub_${uid})`}
          fillOpacity="0.88"
        />
      </g>
      <g className="shelf-page-top">
        <path d={SHELF_PAGE_TOP_PATH} fill={`url(#shelf_main_${uid})`} />
      </g>
    </svg>
  );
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
      <ShelfLogoMark
        size={size}
        animated={size >= 24}
        className="shelf-brand-inline-svg"
      />
    );
  }

  return (
    <span
      className={
        className + (showImage ? " has-custom-logo" : " is-shelf-mark")
      }
    >
      {showImage ? (
        <img
          src={url}
          alt={name || "Logo"}
          className="shelf-brand-logo-img"
          onError={() => setFailed(true)}
        />
      ) : (
        <ShelfLogoMark animated />
      )}
    </span>
  );
}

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
  const link = existing || document.createElement("link");
  link.rel = "icon";
  link.dataset.shelfLogo = "true";
  if (url) {
    link.removeAttribute("type");
    link.href = url;
  } else {
    link.type = "image/svg+xml";
    link.href = DEFAULT_SHELF_FAVICON;
  }
  if (!existing) document.head.appendChild(link);
}
