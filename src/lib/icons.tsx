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

const SHELF_S_PATH =
  "M16 46.5 C25.8 53.2 42.4 52.4 45 44.2 C47.2 37.0 38.4 34.4 31.0 32.2 C22.6 29.8 16.8 26.8 18.6 19.8 C20.6 12.2 36.2 11.6 46 17.5";
const SHELF_S_SUB_PATH =
  "M17.5 47.8 C26.8 53.6 43.2 52.8 45.8 45.0 C47.8 38.4 39.4 35.8 32.4 33.8 C24.4 31.4 19.6 28.4 21.2 21.6 C23.0 14.6 36.4 14.0 45.4 19.0";

const DEFAULT_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><defs><linearGradient id="v" x1="10" y1="4" x2="56" y2="62" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#182D64"/><stop offset="48%" stop-color="#0B1530"/><stop offset="100%" stop-color="#040712"/></linearGradient><radialGradient id="n" cx="76%" cy="24%" r="54%"><stop offset="0%" stop-color="#689AFF" stop-opacity="0.3"/><stop offset="100%" stop-color="#040712" stop-opacity="0"/></radialGradient><linearGradient id="t" x1="46" y1="16" x2="15" y2="48" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.98"/><stop offset="38%" stop-color="#FFEAC0" stop-opacity="0.82"/><stop offset="76%" stop-color="#8AB4FF" stop-opacity="0.36"/><stop offset="100%" stop-color="#B895FF" stop-opacity="0.06"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#v)"/><rect width="64" height="64" rx="16" fill="url(#n)"/><path d="${SHELF_S_PATH}" stroke="url(#t)" stroke-width="6.4" stroke-linecap="round" opacity="0.24"/><path d="${SHELF_S_PATH}" stroke="url(#t)" stroke-width="2.6" stroke-linecap="round"/><path d="M46 9.5C46.7 15 48 16.3 53.5 17.5C48 18.7 46.7 20 46 25.5C45.3 20 44 18.7 38.5 17.5C44 16.3 45.3 15 46 9.5Z" fill="#FFFFFF"/><circle cx="46" cy="17.5" r="1.8" fill="#FFEAC0"/></svg>`;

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
  const bloom = !size || size >= 24;
  const bloomFilter = bloom ? `url(#shelf_bloom_${uid})` : undefined;

  const dur = "24s";
  const flightTimes = "0; 0.76; 0.91; 1";
  const flightSplines = "0.35 0.08 0.32 1; 0 0 1 1; 0 0 1 1";
  const breathDur = "4.2s";
  const breathSpline = "0.45 0 0.55 1; 0.45 0 0.55 1";

  return (
    <svg
      viewBox="0 0 64 64"
      width={size ?? "100%"}
      height={size ?? "100%"}
      fill="none"
      aria-hidden="true"
      className={className || undefined}
      style={{ display: "block" }}
    >
      <defs>
        <linearGradient
          id={`shelf_void_${uid}`}
          x1="10"
          y1="4"
          x2="56"
          y2="62"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#182D64" />
          <stop offset="48%" stopColor="#0B1530" />
          <stop offset="100%" stopColor="#040712" />
        </linearGradient>
        <radialGradient id={`shelf_neb1_${uid}`} cx="24%" cy="76%" r="60%">
          <stop offset="0%" stopColor="#B895FF" stopOpacity="0.22" />
          <stop offset="55%" stopColor="#689AFF" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#040712" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`shelf_neb2_${uid}`} cx="76%" cy="24%" r="54%">
          <stop offset="0%" stopColor="#689AFF" stopOpacity="0.24" />
          <stop offset="65%" stopColor="#0B1530" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#040712" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`shelf_mHalo_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="36%" stopColor="#FFEAC0" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#8AB4FF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`shelf_fHalo_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="38%" stopColor="#FFEAC0" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#689AFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={`shelf_trail_${uid}`}
          x1="46"
          y1="16"
          x2="15"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="34%" stopColor="#FFEAC0" stopOpacity="0.78" />
          <stop offset="72%" stopColor="#8AB4FF" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#B895FF" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient
          id={`shelf_sub_${uid}`}
          x1="46"
          y1="18"
          x2="17"
          y2="49"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFEAC0" stopOpacity="0.8" />
          <stop offset="60%" stopColor="#8AB4FF" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#B895FF" stopOpacity="0" />
        </linearGradient>
        {bloom && (
          <filter
            id={`shelf_bloom_${uid}`}
            x="-50%"
            y="-50%"
            width="200%"
            height="200%"
          >
            <feGaussianBlur stdDeviation="1.35" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}
        <clipPath id={`shelf_clip_${uid}`}>
          <rect width="64" height="64" rx="16" />
        </clipPath>
      </defs>

      <g clipPath={`url(#shelf_clip_${uid})`}>
        <rect width="64" height="64" rx="16" fill={`url(#shelf_void_${uid})`} />
        <rect width="64" height="64" rx="16" fill={`url(#shelf_neb1_${uid})`} />
        <rect width="64" height="64" rx="16" fill={`url(#shelf_neb2_${uid})`} />

        {/* Distant silent cosmos stars */}
        <circle cx="12" cy="14" r="0.85" fill="#FFFFFF" opacity="0.5">
          {runAnim && (
            <animate
              attributeName="opacity"
              values="0.18; 0.74; 0.18"
              dur="7.2s"
              repeatCount="indefinite"
            />
          )}
        </circle>
        <circle cx="26.5" cy="9.5" r="0.58" fill="#8AB4FF" opacity="0.42">
          {runAnim && (
            <animate
              attributeName="opacity"
              values="0.14; 0.62; 0.14"
              dur="9.4s"
              begin="1.8s"
              repeatCount="indefinite"
            />
          )}
        </circle>
        <circle cx="53.5" cy="29.5" r="0.75" fill="#FFEAC0" opacity="0.48">
          {runAnim && (
            <animate
              attributeName="opacity"
              values="0.18; 0.72; 0.18"
              dur="8.3s"
              begin="3.2s"
              repeatCount="indefinite"
            />
          )}
        </circle>
        <circle cx="51" cy="51.5" r="0.68" fill="#FFFFFF" opacity="0.42">
          {runAnim && (
            <animate
              attributeName="opacity"
              values="0.15; 0.64; 0.15"
              dur="10.2s"
              begin="1.1s"
              repeatCount="indefinite"
            />
          )}
        </circle>
        <circle cx="11" cy="33" r="0.7" fill="#FFEAC0" opacity="0.38">
          {runAnim && (
            <animate
              attributeName="opacity"
              values="0.12; 0.62; 0.12"
              dur="11.0s"
              begin="4.5s"
              repeatCount="indefinite"
            />
          )}
        </circle>

        {runAnim ? (
          <>
            {/* Silky S starlight wake unfolding only behind the gliding mote */}
            <g>
              <animate
                attributeName="opacity"
                values="0; 1; 1; 0.94; 0"
                keyTimes="0; 0.04; 0.83; 0.92; 1"
                dur={dur}
                repeatCount="indefinite"
              />
              <path
                d={SHELF_S_PATH}
                pathLength={100}
                stroke={`url(#shelf_trail_${uid})`}
                strokeWidth="5.8"
                strokeLinecap="round"
                strokeDasharray="100 100"
                strokeDashoffset="100"
                opacity="0.22"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  values="100; 0; 0; 0"
                  keyTimes={flightTimes}
                  calcMode="spline"
                  keySplines={flightSplines}
                  dur={dur}
                  repeatCount="indefinite"
                />
              </path>
              <path
                d={SHELF_S_PATH}
                pathLength={100}
                stroke={`url(#shelf_trail_${uid})`}
                strokeWidth="1.85"
                strokeLinecap="round"
                strokeDasharray="100 100"
                strokeDashoffset="100"
                filter={bloomFilter}
              >
                <animate
                  attributeName="stroke-dashoffset"
                  values="100; 0; 0; 0"
                  keyTimes={flightTimes}
                  calcMode="spline"
                  keySplines={flightSplines}
                  dur={dur}
                  repeatCount="indefinite"
                />
              </path>
              <path
                d={SHELF_S_SUB_PATH}
                pathLength={100}
                stroke={`url(#shelf_sub_${uid})`}
                strokeWidth="0.75"
                strokeLinecap="round"
                strokeDasharray="100 100"
                strokeDashoffset="100"
                opacity="0.62"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  values="100; 0; 0; 0"
                  keyTimes={flightTimes}
                  calcMode="spline"
                  keySplines={flightSplines}
                  dur={dur}
                  repeatCount="indefinite"
                />
              </path>
            </g>

            {/* Tiny low-frequency, high-contrast flickering starlight mote */}
            <g>
              <animate
                attributeName="opacity"
                values="0; 1; 1; 0.85; 0"
                keyTimes="0; 0.04; 0.76; 0.85; 1"
                dur={dur}
                repeatCount="indefinite"
              />
              <animateMotion
                path={SHELF_S_PATH}
                keyPoints="0; 1; 1; 1"
                keyTimes={flightTimes}
                calcMode="spline"
                keySplines={flightSplines}
                dur={dur}
                repeatCount="indefinite"
              />
              <circle cx="0" cy="0" r="5.6" fill={`url(#shelf_mHalo_${uid})`}>
                <animate
                  attributeName="opacity"
                  values="0.1; 0.95; 0.1"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines={breathSpline}
                  dur={breathDur}
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="r"
                  values="3.0; 6.8; 3.0"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines={breathSpline}
                  dur={breathDur}
                  repeatCount="indefinite"
                />
              </circle>
              <g filter={bloomFilter}>
                <animate
                  attributeName="opacity"
                  values="0.06; 1; 0.06"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines={breathSpline}
                  dur={breathDur}
                  repeatCount="indefinite"
                />
                <animateTransform
                  attributeName="transform"
                  type="scale"
                  values="0.38; 1.24; 0.38"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines={breathSpline}
                  dur={breathDur}
                  repeatCount="indefinite"
                />
                <path
                  d="M0 -4.2 C0.34 -1.2 0.95 -0.56 4.2 0 C0.95 0.56 0.34 1.2 0 4.2 C-0.34 1.2 -0.95 0.56 -4.2 0 C-0.95 -0.56 -0.34 -1.2 0 -4.2 Z"
                  fill="#FFEAC0"
                />
              </g>
              <circle cx="0" cy="0" r="1.4" fill="#FFFFFF" filter={bloomFilter}>
                <animate
                  attributeName="r"
                  values="0.9; 1.85; 0.9"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines={breathSpline}
                  dur={breathDur}
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  values="0.22; 1; 0.22"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines={breathSpline}
                  dur={breathDur}
                  repeatCount="indefinite"
                />
              </circle>
            </g>

            {/* Final crisp starlight twinkle on calm arrival */}
            <g transform="translate(46 17.5)">
              <circle
                cx="0"
                cy="0"
                r="10.5"
                fill={`url(#shelf_fHalo_${uid})`}
                opacity="0"
              >
                <animate
                  attributeName="opacity"
                  values="0; 0; 0.96; 0.32; 0.7; 0; 0"
                  keyTimes="0; 0.75; 0.80; 0.84; 0.88; 0.95; 1"
                  dur={dur}
                  repeatCount="indefinite"
                />
                <animateTransform
                  attributeName="transform"
                  type="scale"
                  values="0.22; 0.22; 1.24; 0.9; 1.08; 0.3; 0.3"
                  keyTimes="0; 0.75; 0.80; 0.84; 0.88; 0.95; 1"
                  calcMode="spline"
                  keySplines="0 0 1 1; 0.18 0 0.22 1; 0.4 0 0.6 1; 0.4 0 0.6 1; 0.4 0 0.8 1; 0 0 1 1"
                  dur={dur}
                  repeatCount="indefinite"
                />
              </circle>
              <g opacity="0" filter={bloomFilter}>
                <animate
                  attributeName="opacity"
                  values="0; 0; 1; 0.42; 0.92; 0; 0"
                  keyTimes="0; 0.755; 0.80; 0.84; 0.875; 0.945; 1"
                  dur={dur}
                  repeatCount="indefinite"
                />
                <animateTransform
                  attributeName="transform"
                  type="scale"
                  values="0.05; 0.05; 1.2; 0.74; 0.98; 0.05; 0.05"
                  keyTimes="0; 0.755; 0.80; 0.84; 0.875; 0.945; 1"
                  calcMode="spline"
                  keySplines="0 0 1 1; 0.15 0 0.2 1; 0.4 0 0.6 1; 0.4 0 0.6 1; 0.4 0 0.8 1; 0 0 1 1"
                  dur={dur}
                  repeatCount="indefinite"
                />
                <path
                  d="M0 -9.8 C0.75 -2.7 2.1 -1.25 9.6 0 C2.1 1.25 0.75 2.7 0 9.8 C-0.75 2.7 -2.1 1.25 -9.6 0 C-2.1 -1.25 -0.75 -2.7 0 -9.8 Z"
                  fill="#FFEAC0"
                />
                <path
                  d="M0 -7.0 C0.48 -1.9 1.45 -0.82 6.8 0 C1.45 0.82 0.48 1.9 0 7.0 C-0.48 1.9 -1.45 0.82 -6.8 0 C-1.45 -0.82 -0.48 -1.9 0 -7.0 Z"
                  fill="#FFFFFF"
                />
                <circle cx="0" cy="0" r="1.35" fill="#FFFFFF" />
              </g>
            </g>
          </>
        ) : (
          <>
            <path
              d={SHELF_S_PATH}
              stroke={`url(#shelf_trail_${uid})`}
              strokeWidth="6.0"
              strokeLinecap="round"
              opacity="0.22"
            />
            <path
              d={SHELF_S_PATH}
              stroke={`url(#shelf_trail_${uid})`}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d={SHELF_S_SUB_PATH}
              stroke={`url(#shelf_sub_${uid})`}
              strokeWidth="0.9"
              strokeLinecap="round"
              opacity="0.6"
            />
            <g transform="translate(46 17.5)">
              <circle
                cx="0"
                cy="0"
                r="6.5"
                fill={`url(#shelf_fHalo_${uid})`}
                opacity="0.75"
              />
              <path
                d="M0 -7.6 C0.65 -2.3 1.9 -1.05 7.4 0 C1.9 1.05 0.65 2.3 0 7.6 C-0.65 2.3 -1.9 1.05 -7.4 0 C-1.9 -1.05 -0.65 -2.3 0 -7.6 Z"
                fill="#FFFFFF"
                filter={bloomFilter}
              />
              <circle cx="0" cy="0" r="1.45" fill="#FFFFFF" />
            </g>
          </>
        )}

        <rect
          x="0.75"
          y="0.75"
          width="62.5"
          height="62.5"
          rx="15.25"
          stroke="rgba(182, 212, 255, 0.22)"
          strokeWidth="1.2"
        />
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
