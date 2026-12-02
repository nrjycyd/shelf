import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { DisplaySite } from "./SiteCard";
import { siteDomain, SiteIcon } from "./SiteCard";

export function CommandPalette({
  open,
  onClose,
  sites,
}: {
  open: boolean;
  onClose: () => void;
  sites: DisplaySite[];
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 16);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sites.slice(0, 8);
    return sites
      .filter((s) =>
        `${s.name} ${s.description} ${s.url} ${s.category} ${s.subcategory || ""} ${s.tag || ""}`
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 10);
  }, [sites, query]);

  useEffect(() => {
    setSelected((idx) =>
      matches.length ? Math.min(idx, matches.length - 1) : 0,
    );
  }, [matches.length]);

  if (!open) return null;

  const openSite = (site: DisplaySite) => {
    window.open(site.url, "_blank", "noopener,noreferrer");
    onClose();
  };

  return (
    <div
      className="cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="快捷启动网站"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-panel">
        <div className="cmd-header">
          <Search size={17} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                if (matches.length)
                  setSelected((i) => (i + 1) % matches.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (matches.length)
                  setSelected((i) => (i - 1 + matches.length) % matches.length);
              } else if (e.key === "Enter" && matches[selected]) {
                e.preventDefault();
                openSite(matches[selected]);
              }
            }}
            placeholder="输入网站名、分类、标签或域名，回车直达…"
            aria-label="快速搜索网站"
          />
          <kbd>ESC</kbd>
        </div>
        <div className="cmd-list" role="listbox">
          {matches.length === 0 ? (
            <div className="cmd-empty">没有找到匹配的网站</div>
          ) : (
            matches.map((site, index) => (
              <button
                key={site.id}
                type="button"
                role="option"
                aria-selected={index === selected}
                className={"cmd-item " + (index === selected ? "selected" : "")}
                onMouseEnter={() => setSelected(index)}
                onClick={() => openSite(site)}
              >
                <SiteIcon site={site} small />
                <div className="cmd-item-info">
                  <div className="cmd-item-name">{site.name}</div>
                  {site.description && (
                    <div className="cmd-item-desc">{site.description}</div>
                  )}
                </div>
                <span className="cmd-item-domain">{siteDomain(site.url)}</span>
              </button>
            ))
          )}
        </div>
        <div className="cmd-footer">
          <span>↑↓ 选择 · Enter 打开</span>
          <span>共 {sites.length} 个已收录网站</span>
        </div>
      </div>
    </div>
  );
}
