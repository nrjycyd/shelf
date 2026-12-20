export type CuratedIconRule = {
  /** Primary Iconify icon name (e.g. "logos:google-icon" or "simple-icons:github") */
  iconify?: string;
  /** Optional dark-mode Iconify override when light uses a dark-core multicolor logo */
  iconifyDark?: string;
  /** Light-mode color for monochrome Iconify sets (e.g. simple-icons) */
  lightColor?: string;
  /** Dark-mode color for monochrome Iconify sets */
  darkColor?: string;
  /** homarr-labs/dashboard-icons SVG slug (e.g. "bing", "tiktok", "deepseek") */
  dashboard?: string;
  /** Dark-mode dashboard-icons SVG slug (e.g. "tiktok-light", "github-light") */
  dashboardDark?: string;
  /** Prefer dashboard-icons before Iconify (great for modern multicolor SVGs) */
  preferDashboard?: boolean;
};

const DASHBOARD_ICONS_BASE =
  "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons@main/svg";

/**
 * Curated domain -> high-definition vector icon catalog with native Light/Dark variants.
 * Exact hostname (without leading www.) is checked first, followed by parent domain fallback.
 */
const CURATED_DOMAIN_ICONS: Record<string, CuratedIconRule> = {
  // Search & Portals
  "baidu.com": {
    iconify: "simple-icons:baidu",
    lightColor: "#2932e1",
    darkColor: "#6384ff",
    dashboard: "baidu",
  },
  "pan.baidu.com": {
    iconify: "simple-icons:baidudisk",
    lightColor: "#06a7ff",
    darkColor: "#38baff",
    dashboard: "baidu",
  },
  "google.com": {
    iconify: "logos:google-icon",
    dashboard: "google",
  },
  "google.cn": {
    iconify: "logos:google-icon",
    dashboard: "google",
  },
  "google.com.hk": {
    iconify: "logos:google-icon",
    dashboard: "google",
  },
  "google.co.jp": {
    iconify: "logos:google-icon",
    dashboard: "google",
  },
  "mail.google.com": {
    iconify: "logos:google-gmail",
    dashboard: "gmail",
  },
  "gmail.com": {
    iconify: "logos:google-gmail",
    dashboard: "gmail",
  },
  "drive.google.com": {
    iconify: "logos:google-drive",
    dashboard: "google-drive",
  },
  "docs.google.com": {
    dashboard: "google-docs",
    iconify: "simple-icons:googledocs",
    lightColor: "#4285f4",
    darkColor: "#6ca4ff",
    preferDashboard: true,
  },
  "calendar.google.com": {
    iconify: "logos:google-calendar",
    dashboard: "google-calendar",
  },
  "photos.google.com": {
    iconify: "logos:google-photos",
    dashboard: "google-photos",
  },
  "translate.google.com": {
    dashboard: "google-translate",
    iconify: "simple-icons:googletranslate",
    lightColor: "#4285f4",
    darkColor: "#6ca4ff",
    preferDashboard: true,
  },
  "fonts.google.com": {
    iconify: "simple-icons:googlefonts",
    lightColor: "#4285f4",
    darkColor: "#6ca4ff",
  },
  "chromewebstore.google.com": {
    iconify: "logos:chrome",
    dashboard: "google-chrome",
  },
  "gemini.google.com": {
    dashboard: "google-gemini",
    iconify: "simple-icons:googlegemini",
    lightColor: "#4b7bec",
    darkColor: "#8fb3ff",
    preferDashboard: true,
  },
  "bing.com": {
    iconify: "logos:bing",
    dashboard: "bing",
  },
  "cn.bing.com": {
    iconify: "logos:bing",
    dashboard: "bing",
  },
  "bing.cn": {
    iconify: "logos:bing",
    dashboard: "bing",
  },
  "duckduckgo.com": {
    dashboard: "duckduckgo",
    iconify: "simple-icons:duckduckgo",
    lightColor: "#de5833",
    darkColor: "#f27350",
    preferDashboard: true,
  },
  "yandex.com": {
    iconify: "simple-icons:yandex",
    lightColor: "#fc3f1d",
    darkColor: "#ff5c40",
  },
  "sogou.com": {
    iconify: "simple-icons:sogou",
    lightColor: "#fb6022",
    darkColor: "#ff7a45",
  },

  // Video, Audio & Entertainment
  "youtube.com": {
    iconify: "logos:youtube-icon",
    dashboard: "youtube",
  },
  "youtu.be": {
    iconify: "logos:youtube-icon",
    dashboard: "youtube",
  },
  "music.youtube.com": {
    dashboard: "youtube-music",
    iconify: "simple-icons:youtubemusic",
    lightColor: "#ff0000",
    darkColor: "#ff3333",
    preferDashboard: true,
  },
  "bilibili.com": {
    iconify: "simple-icons:bilibili",
    lightColor: "#00a1d6",
    darkColor: "#23ade5",
    dashboard: "bilibili",
  },
  "b23.tv": {
    iconify: "simple-icons:bilibili",
    lightColor: "#00a1d6",
    darkColor: "#23ade5",
    dashboard: "bilibili",
  },
  "tiktok.com": {
    iconify: "logos:tiktok-icon",
    iconifyDark: "simple-icons:tiktok",
    darkColor: "#f1f3f7",
    dashboard: "tiktok",
    dashboardDark: "tiktok-light",
  },
  "douyin.com": {
    iconify: "logos:tiktok-icon",
    iconifyDark: "simple-icons:tiktok",
    darkColor: "#f1f3f7",
    dashboard: "tiktok",
    dashboardDark: "tiktok-light",
  },
  "netflix.com": {
    iconify: "logos:netflix-icon",
    dashboard: "netflix",
  },
  "spotify.com": {
    iconify: "logos:spotify-icon",
    dashboard: "spotify",
  },
  "twitch.tv": {
    iconify: "logos:twitch",
    dashboard: "twitch",
  },
  "vimeo.com": {
    iconify: "logos:vimeo-icon",
    dashboard: "vimeo",
  },
  "music.163.com": {
    iconify: "simple-icons:neteasecloudmusic",
    lightColor: "#d43c33",
    darkColor: "#ff5a52",
  },
  "y.qq.com": {
    iconify: "simple-icons:tencentqq",
    lightColor: "#12b7f5",
    darkColor: "#3bc6ff",
  },
  "steampowered.com": {
    dashboard: "steam",
    iconify: "simple-icons:steam",
    lightColor: "#1b2838",
    darkColor: "#d6e2f0",
    preferDashboard: true,
  },
  "store.steampowered.com": {
    dashboard: "steam",
    iconify: "simple-icons:steam",
    lightColor: "#1b2838",
    darkColor: "#d6e2f0",
    preferDashboard: true,
  },

  // AI & LLM Platforms
  "chatgpt.com": {
    iconify: "simple-icons:openai",
    lightColor: "#10a37f",
    darkColor: "#19c398",
    dashboard: "chatgpt",
    dashboardDark: "chatgpt-light",
  },
  "openai.com": {
    iconify: "simple-icons:openai",
    lightColor: "#18181b",
    darkColor: "#f1f3f7",
    dashboard: "openai",
    dashboardDark: "openai-light",
  },
  "claude.ai": {
    iconify: "simple-icons:claude",
    lightColor: "#d97757",
    darkColor: "#e89275",
    dashboard: "claude",
  },
  "anthropic.com": {
    iconify: "simple-icons:anthropic",
    lightColor: "#191919",
    darkColor: "#f1ece3",
  },
  "deepseek.com": {
    dashboard: "deepseek",
    iconify: "simple-icons:deepseek",
    lightColor: "#4d6bfe",
    darkColor: "#7590ff",
    preferDashboard: true,
  },
  "perplexity.ai": {
    iconify: "simple-icons:perplexity",
    lightColor: "#1f8a96",
    darkColor: "#38bccb",
    dashboard: "perplexity",
  },
  "huggingface.co": {
    iconify: "logos:hugging-face-icon",
    dashboard: "hugging-face",
  },
  "grok.com": {
    iconify: "simple-icons:x",
    lightColor: "#111216",
    darkColor: "#f1f3f7",
  },
  "kimi.moonshot.cn": {
    iconify: "simple-icons:moonshot",
    lightColor: "#18181b",
    darkColor: "#f1f3f7",
  },
  "poe.com": {
    iconify: "simple-icons:poe",
    lightColor: "#5b47d6",
    darkColor: "#8c7bff",
  },

  // Developer Tools & Code
  "github.com": {
    iconify: "simple-icons:github",
    lightColor: "#181717",
    darkColor: "#f1f3f7",
    dashboard: "github",
    dashboardDark: "github-light",
  },
  "gitlab.com": {
    iconify: "logos:gitlab",
    dashboard: "gitlab",
  },
  "gitee.com": {
    iconify: "simple-icons:gitee",
    lightColor: "#c71d23",
    darkColor: "#eb4046",
  },
  "bitbucket.org": {
    iconify: "logos:bitbucket",
    dashboard: "bitbucket",
  },
  "vercel.com": {
    iconify: "simple-icons:vercel",
    lightColor: "#111216",
    darkColor: "#f1f3f7",
    dashboard: "vercel",
    dashboardDark: "vercel-light",
  },
  "netlify.com": {
    iconify: "logos:netlify-icon",
    dashboard: "netlify",
  },
  "cloudflare.com": {
    iconify: "logos:cloudflare-icon",
    dashboard: "cloudflare",
  },
  "dash.cloudflare.com": {
    iconify: "logos:cloudflare-icon",
    dashboard: "cloudflare",
  },
  "docker.com": {
    iconify: "logos:docker-icon",
    dashboard: "docker",
  },
  "hub.docker.com": {
    iconify: "logos:docker-icon",
    dashboard: "docker",
  },
  "stackoverflow.com": {
    iconify: "logos:stackoverflow-icon",
    dashboard: "stackoverflow",
  },
  "developer.mozilla.org": {
    iconify: "simple-icons:mdnwebdocs",
    lightColor: "#1b1b1b",
    darkColor: "#f1f3f7",
  },
  "npmjs.com": {
    iconify: "logos:npm-icon",
    dashboard: "npm",
  },
  "pypi.org": {
    iconify: "logos:python",
    dashboard: "python",
  },
  "code.visualstudio.com": {
    iconify: "logos:visual-studio-code",
    dashboard: "vscode",
  },
  "supabase.com": {
    iconify: "logos:supabase-icon",
    dashboard: "supabase",
  },
  "firebase.google.com": {
    iconify: "logos:firebase",
    dashboard: "firebase",
  },
  "aws.amazon.com": {
    iconify: "logos:aws",
    dashboard: "aws",
    dashboardDark: "aws-light",
  },
  "azure.microsoft.com": {
    iconify: "logos:microsoft-azure",
    dashboard: "azure",
  },
  "aliyun.com": {
    iconify: "simple-icons:alibabacloud",
    lightColor: "#ff6a00",
    darkColor: "#ff8533",
  },
  "cloud.tencent.com": {
    iconify: "simple-icons:tencentqq",
    lightColor: "#006eff",
    darkColor: "#4096ff",
  },
  "linear.app": {
    iconify: "simple-icons:linear",
    lightColor: "#5e6ad2",
    darkColor: "#8b95f6",
    dashboard: "linear",
  },
  "ui.shadcn.com": {
    iconify: "simple-icons:shadcnui",
    lightColor: "#111216",
    darkColor: "#f1f3f7",
  },
  "tailwindcss.com": {
    iconify: "logos:tailwindcss-icon",
  },
  "react.dev": {
    iconify: "logos:react",
  },
  "vuejs.org": {
    iconify: "logos:vue",
  },
  "nextjs.org": {
    iconify: "simple-icons:nextdotjs",
    lightColor: "#111216",
    darkColor: "#f1f3f7",
  },
  "iconify.design": {
    iconify: "simple-icons:iconify",
    lightColor: "#1769aa",
    darkColor: "#4da3e8",
  },
  "juejin.cn": {
    iconify: "simple-icons:juejin",
    lightColor: "#1e80ff",
    darkColor: "#4d9bff",
  },
  "csdn.net": {
    iconify: "simple-icons:csdn",
    lightColor: "#fc5531",
    darkColor: "#ff7252",
  },
  "cnblogs.com": {
    iconify: "simple-icons:cnblogs",
    lightColor: "#2e7acc",
    darkColor: "#5ca0eb",
  },
  "news.ycombinator.com": {
    iconify: "simple-icons:ycombinator",
    lightColor: "#f06529",
    darkColor: "#ff7c45",
  },

  // Design & Creative
  "figma.com": {
    iconify: "logos:figma",
    dashboard: "figma",
  },
  "dribbble.com": {
    iconify: "logos:dribbble-icon",
    dashboard: "dribbble",
  },
  "behance.net": {
    iconify: "simple-icons:behance",
    lightColor: "#1769ff",
    darkColor: "#4d8dff",
  },
  "canva.com": {
    dashboard: "canva",
    iconify: "simple-icons:canva",
    lightColor: "#00c4cc",
    darkColor: "#29dde4",
    preferDashboard: true,
  },
  "pinterest.com": {
    iconify: "logos:pinterest",
    dashboard: "pinterest",
  },
  "unsplash.com": {
    iconify: "simple-icons:unsplash",
    lightColor: "#111216",
    darkColor: "#f1f3f7",
  },
  "pexels.com": {
    iconify: "simple-icons:pexels",
    lightColor: "#05a081",
    darkColor: "#1dc4a2",
  },
  "color.adobe.com": {
    iconify: "simple-icons:adobecreativecloud",
    lightColor: "#da1f26",
    darkColor: "#f4434a",
  },
  "coolors.co": {
    iconify: "simple-icons:coolors",
    lightColor: "#4f6ef7",
    darkColor: "#7892ff",
  },
  "gsap.com": {
    iconify: "simple-icons:greensock",
    lightColor: "#0a9e37",
    darkColor: "#35f06a",
  },

  // Productivity, Notes & Cloud Storage
  "notion.so": {
    iconify: "simple-icons:notion",
    lightColor: "#18181b",
    darkColor: "#f1f3f7",
    dashboard: "notion",
    dashboardDark: "notion-light",
  },
  "notion.site": {
    iconify: "simple-icons:notion",
    lightColor: "#18181b",
    darkColor: "#f1f3f7",
    dashboard: "notion",
    dashboardDark: "notion-light",
  },
  "obsidian.md": {
    dashboard: "obsidian",
    iconify: "simple-icons:obsidian",
    lightColor: "#7c3aed",
    darkColor: "#a78bfa",
    preferDashboard: true,
  },
  "feishu.cn": {
    iconify: "simple-icons:lark",
    lightColor: "#3370ff",
    darkColor: "#6392ff",
  },
  "yuque.com": {
    iconify: "simple-icons:yuque",
    lightColor: "#00b96b",
    darkColor: "#25d98a",
  },
  "onedrive.live.com": {
    dashboard: "onedrive",
    iconify: "logos:microsoft-onedrive",
    preferDashboard: true,
  },
  "dropbox.com": {
    iconify: "logos:dropbox",
    dashboard: "dropbox",
  },
  "icloud.com": {
    iconify: "simple-icons:icloud",
    lightColor: "#3693f3",
    darkColor: "#5eaef9",
  },
  "apple.com": {
    iconify: "simple-icons:apple",
    lightColor: "#18181b",
    darkColor: "#f1f3f7",
  },
  "microsoft.com": {
    iconify: "logos:microsoft-icon",
    dashboard: "microsoft",
  },
  "slack.com": {
    iconify: "logos:slack-icon",
    dashboard: "slack",
  },
  "trello.com": {
    iconify: "logos:trello",
    dashboard: "trello",
  },
  "airtable.com": {
    iconify: "logos:airtable",
    dashboard: "airtable",
  },
  "miro.com": {
    iconify: "logos:miro-icon",
    dashboard: "miro",
  },
  "deepl.com": {
    iconify: "simple-icons:deepl",
    lightColor: "#0f2b46",
    darkColor: "#69a8e6",
  },

  // Social, News & Community
  "x.com": {
    iconify: "simple-icons:x",
    lightColor: "#111216",
    darkColor: "#f1f3f7",
    dashboard: "x",
    dashboardDark: "x-light",
  },
  "twitter.com": {
    iconify: "simple-icons:x",
    lightColor: "#111216",
    darkColor: "#f1f3f7",
    dashboard: "x",
    dashboardDark: "x-light",
  },
  "reddit.com": {
    iconify: "logos:reddit-icon",
    dashboard: "reddit",
  },
  "discord.com": {
    iconify: "logos:discord-icon",
    dashboard: "discord",
  },
  "telegram.org": {
    iconify: "logos:telegram",
    dashboard: "telegram",
  },
  "web.telegram.org": {
    iconify: "logos:telegram",
    dashboard: "telegram",
  },
  "whatsapp.com": {
    iconify: "logos:whatsapp-icon",
    dashboard: "whatsapp",
  },
  "instagram.com": {
    iconify: "skill-icons:instagram",
    dashboard: "instagram",
  },
  "facebook.com": {
    iconify: "logos:facebook",
    dashboard: "facebook",
  },
  "linkedin.com": {
    iconify: "logos:linkedin-icon",
    dashboard: "linkedin",
  },
  "zhihu.com": {
    iconify: "simple-icons:zhihu",
    lightColor: "#0066ff",
    darkColor: "#4d94ff",
  },
  "weibo.com": {
    iconify: "simple-icons:sinaweibo",
    lightColor: "#e6162d",
    darkColor: "#ff4d60",
  },
  "xiaohongshu.com": {
    iconify: "simple-icons:xiaohongshu",
    lightColor: "#ff2442",
    darkColor: "#ff4d66",
  },
  "douban.com": {
    iconify: "simple-icons:douban",
    lightColor: "#007722",
    darkColor: "#2eb85c",
  },
  "medium.com": {
    iconify: "simple-icons:medium",
    lightColor: "#111216",
    darkColor: "#f1f3f7",
  },
  "substack.com": {
    iconify: "simple-icons:substack",
    lightColor: "#ff6719",
    darkColor: "#ff8142",
  },
  "wikipedia.org": {
    iconify: "simple-icons:wikipedia",
    lightColor: "#18181b",
    darkColor: "#f1f3f7",
    dashboard: "wikipedia",
    dashboardDark: "wikipedia-light",
  },
  "amazon.com": {
    iconify: "simple-icons:amazon",
    lightColor: "#ff9900",
    darkColor: "#ffad33",
  },
  "taobao.com": {
    iconify: "simple-icons:taobao",
    lightColor: "#ff5000",
    darkColor: "#ff7233",
  },
  "tmall.com": {
    iconify: "simple-icons:tmall",
    lightColor: "#ff0036",
    darkColor: "#ff3860",
  },
  "jd.com": {
    iconify: "simple-icons:jd",
    lightColor: "#e1251b",
    darkColor: "#ff4a40",
  },

  // Self-Hosted & Homelab Favorites
  "jellyfin.org": {
    dashboard: "jellyfin",
    iconify: "simple-icons:jellyfin",
    lightColor: "#00a4dc",
    darkColor: "#38c0f0",
    preferDashboard: true,
  },
  "plex.tv": {
    dashboard: "plex",
    iconify: "simple-icons:plex",
    lightColor: "#e5a00d",
    darkColor: "#f4b938",
    preferDashboard: true,
  },
  "home-assistant.io": {
    dashboard: "home-assistant",
    iconify: "simple-icons:homeassistant",
    lightColor: "#18bcf2",
    darkColor: "#45ccfa",
    preferDashboard: true,
  },
  "nextcloud.com": {
    dashboard: "nextcloud",
    iconify: "simple-icons:nextcloud",
    lightColor: "#0082c9",
    darkColor: "#33a3e0",
    preferDashboard: true,
  },
  "tailscale.com": {
    iconify: "simple-icons:tailscale",
    lightColor: "#242424",
    darkColor: "#f1f3f7",
    dashboard: "tailscale",
  },
  "grafana.com": {
    dashboard: "grafana",
    iconify: "logos:grafana",
    preferDashboard: true,
  },
  "immich.app": {
    dashboard: "immich",
    preferDashboard: true,
  },
  "proxmox.com": {
    dashboard: "proxmox",
    iconify: "simple-icons:proxmox",
    lightColor: "#e57000",
    darkColor: "#ff8c24",
    preferDashboard: true,
  },
  "synology.com": {
    dashboard: "synology",
    iconify: "simple-icons:synology",
    lightColor: "#b5b5b6",
    darkColor: "#d4d4d8",
    preferDashboard: true,
  },
  "unraid.net": {
    dashboard: "unraid",
    iconify: "simple-icons:unraid",
    lightColor: "#f15a2c",
    darkColor: "#ff7449",
    preferDashboard: true,
  },
};

function iconifySvgURL(iconName: string, color?: string): string {
  const [prefix, name] = iconName.toLowerCase().split(":");
  if (!prefix || !name) return "";
  const base = `https://api.iconify.design/${prefix}/${name}.svg?height=64`;
  return color ? `${base}&color=${encodeURIComponent(color)}` : base;
}

function dashboardSvgURL(slug: string): string {
  return `${DASHBOARD_ICONS_BASE}/${encodeURIComponent(slug)}.svg`;
}

export function matchCuratedIconRule(hostname: string): CuratedIconRule | null {
  const clean = hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  if (!clean) return null;

  if (CURATED_DOMAIN_ICONS[clean]) {
    return CURATED_DOMAIN_ICONS[clean];
  }

  // Walk parent domain segments (e.g. zh.wikipedia.org -> wikipedia.org, gist.github.com -> github.com)
  const parts = clean.split(".");
  for (let i = 1; i < parts.length - 1; i++) {
    const parent = parts.slice(i).join(".");
    if (CURATED_DOMAIN_ICONS[parent]) {
      return CURATED_DOMAIN_ICONS[parent];
    }
  }
  return null;
}

export function hasCuratedIconForURL(rawUrl?: string): boolean {
  try {
    const u = new URL((rawUrl || "").trim());
    if (!["http:", "https:"].includes(u.protocol) || !u.hostname) return false;
    return matchCuratedIconRule(u.hostname) !== null;
  } catch {
    return false;
  }
}

/**
 * Returns prioritized curated vector icon URLs for a hostname in the active color mode.
 */
export function curatedIconURLs(hostname: string, isDark: boolean): string[] {
  const rule = matchCuratedIconRule(hostname);
  if (!rule) return [];

  const urls: string[] = [];
  const push = (u: string) => {
    if (u && !urls.includes(u)) urls.push(u);
  };

  const dashSlug = isDark ? rule.dashboardDark || rule.dashboard : rule.dashboard;
  const dashURL = dashSlug ? dashboardSvgURL(dashSlug) : "";

  const iconifyName = isDark
    ? rule.iconifyDark || rule.iconify
    : rule.iconify;
  const iconifyColor = isDark
    ? rule.darkColor || rule.lightColor
    : rule.lightColor;
  // Only append color parameter for monochrome sets (not colorful logos/skill-icons)
  const isMonoSet =
    !!iconifyName &&
    !/^(logos|flat-color-icons|skill-icons|vscode-icons|devicon|twemoji|noto):/i.test(
      iconifyName,
    );
  const icoURL = iconifyName
    ? iconifySvgURL(iconifyName, isMonoSet ? iconifyColor : undefined)
    : "";

  if (rule.preferDashboard) {
    push(dashURL);
    push(icoURL);
  } else {
    push(icoURL);
    push(dashURL);
  }

  return urls;
}
