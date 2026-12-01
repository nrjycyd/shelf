import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useSlidingIndicator } from "../lib/useSlidingIndicator";

export function CategoryTabs({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [visible, setVisible] = useState<string[]>(options);
  const [overflow, setOverflow] = useState(false);
  const optionKey = options.join("|");
  const visibleKey = visible.join("|");

  useEffect(() => {
    const node = root.current;
    const ruler = measure.current;
    if (!node || !ruler) return;

    const update = () => {
      // Reserve 8px for the segmented track padding + border
      const width = Math.max(0, node.clientWidth - 8);
      const sizes = Array.from(
        ruler.querySelectorAll<HTMLElement>("[data-tab-size]"),
      ).map((item) => Math.ceil(item.getBoundingClientRect().width));
      const gap = 2;

      if (
        sizes.reduce((sum, w) => sum + w, 0) +
          Math.max(0, sizes.length - 1) * gap <=
        width
      ) {
        setVisible(options);
        setOverflow(false);
        return;
      }

      const moreEl = ruler.querySelector<HTMLElement>("[data-more-size]");
      const moreWidth =
        (moreEl ? Math.ceil(moreEl.getBoundingClientRect().width) : 52) + gap;
      const budget = Math.max(0, width - moreWidth);
      const indices: number[] = [];
      let used = 0;

      for (let i = 0; i < sizes.length; i++) {
        const next = sizes[i] + (indices.length ? gap : 0);
        if (used + next > budget) break;
        indices.push(i);
        used += next;
      }

      const selected = options.indexOf(value);
      if (selected >= 0 && !indices.includes(selected)) {
        while (indices.length && used + gap + sizes[selected] > budget) {
          const removed = indices.pop()!;
          used -= sizes[removed] + (indices.length ? gap : 0);
        }
        indices.push(selected);
      }

      setVisible(indices.map((index) => options[index]));
      setOverflow(true);
    };

    const observer = new ResizeObserver(update);
    observer.observe(node);
    observer.observe(ruler);
    update();
    return () => observer.disconnect();
  }, [optionKey, value]);

  useEffect(() => setExpanded(false), [label]);

  const pill = useSlidingIndicator(optionsRef, [value, visibleKey, expanded]);

  return (
    <div
      ref={root}
      className={"adaptive-tabs " + className}
      aria-label={label}
    >
      <div className={"tabs-track " + (expanded ? "is-expanded" : "")}>
        <div ref={optionsRef} className="tabs-options">
          <span
            className={pill.className}
            style={pill.style}
            aria-hidden="true"
          />
          {(expanded ? options : visible).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={value === name}
              className={value === name ? "selected" : ""}
              onClick={() => onChange(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {overflow && (
          <button
            type="button"
            className="tabs-more"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "收起" : "更多"}
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        )}
      </div>
      <div ref={measure} className="tabs-measure" aria-hidden="true">
        {options.map((name) => (
          <span data-tab-size key={name}>
            {name}
          </span>
        ))}
        <span data-more-size className="measure-more">
          更多
          <ChevronDown size={12} />
        </span>
      </div>
    </div>
  );
}
