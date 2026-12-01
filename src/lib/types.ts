export type Category = {
  id: string;
  parentId: string;
  name: string;
  icon: string;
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
export type Settings = {
  name: string;
  description: string;
  footer: string;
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
    version: 1,
  },
};
export function categoryPath(categories: Category[], id: string) {
  const c = categories.find((v) => v.id === id);
  const parent = categories.find((v) => v.id === c?.parentId);
  return parent ? `${parent.name} / ${c?.name}` : c?.name || "未分类";
}
