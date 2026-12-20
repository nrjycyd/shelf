import React, { useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Copy, Star } from "lucide-react";
import {
  iconImageCandidates,
  iconVisualClassNames,
  initialIconVisual,
  siteBrandBadgeStyle,
  SiteGraphic,
} from "../lib/icons";
import type { ResolvedIconVisual } from "../lib/icons";
import { useIsDarkMode } from "../lib/theme";

export type DisplaySite = {
  id: string;
  name: string;
  description: string;
  url: string;
  category: string;
  subcategory?: string;
  color: string;
  symbol: string;
  icon?: LucideIcon;
  iconType?: string;
  iconValue?: string;
  tag?: string;
};

export function siteDomain(rawUrl: string) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return rawUrl;
  }
}

export function SiteIcon({
  site,
  small = false,
}: {
  site: DisplaySite;
  small?: boolean;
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

  const isBadge = visual.mode === "badge";

  return (
    <span
      className={
        "site-icon " +
        (small ? "small " : "") +
        iconVisualClassNames(visual)
      }
      style={isBadge ? siteBrandBadgeStyle(site.color, isDark) : undefined}
    >
      <SiteGraphic
        site={site}
        size={small ? 14 : 18}
        isDark={isDark}
        onVisualChange={setVisual}
      />
    </span>
  );
}

export function SiteGrid({
  columns,
  view,
  children,
}: {
  columns: string;
  view: "grid" | "list";
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(4);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0].contentRect.width;
      setCapacity(Math.max(1, Math.floor((width + 9) / (204 + 9))));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const requested = columns === "auto" ? Math.min(capacity, 7) : Number(columns);
  const count = view === "list" ? 1 : Math.max(1, Math.min(requested, capacity));

  return (
    <div
      ref={ref}
      className={"site-grid " + (view === "list" ? "list-view" : "")}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {children}
    </div>
  );
}

export function SiteCard({
  site,
  isFavorite,
  onToggleFavorite,
  onCopyURL,
}: {
  site: DisplaySite;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onCopyURL: (site: DisplaySite) => void;
}) {
  const domain = siteDomain(site.url);

  return (
    <article className="site-card">
      <a
        href={site.url}
        target="_blank"
        rel="noreferrer"
        className="site-main"
        title={`${site.name} · ${domain}`}
      >
        <SiteIcon site={site} />
        <div className="site-info">
          <div className="site-name">
            <span>{site.name}</span>
            {site.tag && <span className="site-tag">{site.tag}</span>}
          </div>
          {site.description && <p title={site.description}>{site.description}</p>}
          <span className="site-list-domain">{domain}</span>
        </div>
      </a>
      <div className={"site-actions " + (isFavorite ? "has-favorite" : "")}>
        <button
          type="button"
          className="site-action-btn copy-button"
          aria-label={`复制 ${site.name} 网址`}
          title="复制网址"
          onClick={() => onCopyURL(site)}
        >
          <Copy size={11.5} />
        </button>
        <button
          type="button"
          className={
            "site-action-btn favorite-button " +
            (isFavorite ? "is-favorite" : "")
          }
          aria-label={(isFavorite ? "取消收藏 " : "收藏 ") + site.name}
          title={isFavorite ? "取消收藏" : "加入收藏"}
          onClick={() => onToggleFavorite(site.id)}
        >
          <Star size={12} fill={isFavorite ? "currentColor" : "none"} />
        </button>
      </div>
    </article>
  );
}
