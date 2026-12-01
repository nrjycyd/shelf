export type Category = {
  id: string;
  parentId: string;
  name: string;
  icon: string;
  iconType?: "builtin" | "image" | "iconify";
  iconValue?: string;
  sortOrder: number;
  enabled: boolean;
  version: number;
};
export type Site = {
  iconType?: "builtin" | "text" | "image" | "iconify" | "favicon";
  iconValue?: string;
  id: string;
  name: string;
  description: string;
  url: string;
  categoryId: string;
  color: string;
  symbol: string;
  icon: string;
  tag: string;
  sortOrder: number;
  status: "draft" | "published";
  version: number;
};
export type HeaderWidgetSlot = "left" | "center" | "right";
export type WeatherLocationMode = "ip" | "city";
export type WeatherWidgetConfig = {
  enabled: boolean;
  slot: HeaderWidgetSlot;
  mode: WeatherLocationMode;
  city: string;
};
export type HeaderWidgets = {
  weather: WeatherWidgetConfig;
};
export const defaultHeaderWidgets: HeaderWidgets = {
  weather: {
    enabled: true,
    slot: "left",
    mode: "ip",
    city: "",
  },
};
export function resolveHeaderWidgets(raw?: HeaderWidgets): HeaderWidgets {
  const w = raw?.weather;
  const slot: HeaderWidgetSlot =
    w?.slot === "center" || w?.slot === "right" ? w.slot : "left";
  const mode: WeatherLocationMode = w?.mode === "city" ? "city" : "ip";
  return {
    weather: {
      enabled: w ? Boolean(w.enabled) : true,
      slot,
      mode,
      city: (w?.city || "").trim(),
    },
  };
}
export type Settings = {
  name: string;
  description: string;
  footer: string;
  logo?: string;
  widgets?: HeaderWidgets;
  version: number;
};
export type Catalog = {
  categories: Category[];
  sites: Site[];
  settings: Settings;
};
export type Identity = { username: string; csrf: string };
export const emptyCatalog: Catalog = {
  categories: [],
  sites: [],
  settings: {
    name: "拾页",
    description: "个人搜索工作台",
    footer: "收好每一份灵感",
    logo: "",
    widgets: defaultHeaderWidgets,
    version: 1,
  },
};
export function categoryPath(categories: Category[], id: string) {
  const c = categories.find((v) => v.id === id);
  const parent = categories.find((v) => v.id === c?.parentId);
  return parent ? `${parent.name} / ${c?.name}` : c?.name || "未分类";
}
