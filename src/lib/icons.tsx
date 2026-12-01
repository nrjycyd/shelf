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
export function SiteMark({
  site,
}: {
  site: { icon: string; symbol: string; color: string; name: string };
}) {
  const Icon = site.icon ? getIcon(site.icon) : null;
  return (
    <span
      className="admin-site-mark"
      style={{ color: site.color, backgroundColor: site.color + "14" }}
    >
      {Icon ? <Icon size={21} /> : site.symbol || site.name.slice(0, 1)}
    </span>
  );
}
