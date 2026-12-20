import { useEffect, useState } from "react";

export type ShelfTheme = "precision" | "paper" | "coral";

export const THEME_OPTIONS: {
  id: ShelfTheme;
  name: string;
  tagline: string;
  swatches: [string, string, string];
}[] = [
  {
    id: "precision",
    name: "精密靛蓝",
    tagline: "灰雾/深炭托盘配静谧靛蓝，冷静现代",
    swatches: ["#eef1f5", "#ffffff", "#3b5ccc"],
  },
  {
    id: "paper",
    name: "温润纸感",
    tagline: "暖石/暖炭托盘配松林绿与衬线书标",
    swatches: ["#f1ede5", "#fffdf9", "#245949"],
  },
  {
    id: "coral",
    name: "绯红炭影",
    tagline: "干净中性托盘配鲜明绯红焦点胶囊",
    swatches: ["#f1f2f4", "#202225", "#e5484d"],
  },
];

const THEME_KEY = "shiyepages-theme";
const DARK_KEY = "shiyepages-dark";

export function readStoredTheme(): ShelfTheme {
  try {
    const raw = localStorage.getItem(THEME_KEY)?.replace(/^"|"$/g, "");
    if (raw === "paper" || raw === "coral" || raw === "precision") return raw;
  } catch {}
  return "precision";
}

export function readStoredDark(): boolean {
  try {
    const raw = localStorage.getItem(DARK_KEY);
    if (raw === "true") return true;
    if (raw === "false") return false;
    return JSON.parse(raw || "false") === true;
  } catch {
    return false;
  }
}

export function nextTheme(current: ShelfTheme): ShelfTheme {
  const order: ShelfTheme[] = ["precision", "paper", "coral"];
  return order[(order.indexOf(current) + 1) % order.length];
}

export function themeDisplayName(theme: ShelfTheme): string {
  return THEME_OPTIONS.find((t) => t.id === theme)?.name || "精密靛蓝";
}

export function applyThemeAttributes(theme: ShelfTheme, dark: boolean) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", dark);
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) {
    if (dark) {
      meta.content =
        theme === "paper"
          ? "#141311"
          : theme === "coral"
            ? "#151618"
            : "#111317";
    } else {
      meta.content =
        theme === "paper"
          ? "#f1ede5"
          : theme === "coral"
            ? "#f1f2f4"
            : "#eef1f5";
    }
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
    localStorage.setItem(DARK_KEY, JSON.stringify(dark));
  } catch {}
}

export function useIsDarkMode(): boolean {
  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : false,
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const sync = () => setDark(root.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return dark;
}
