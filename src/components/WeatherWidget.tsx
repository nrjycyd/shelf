import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { HeaderWidgetSlot, WeatherWidgetConfig } from "../lib/types";

type WeatherIconKey =
  | "sun"
  | "moon"
  | "cloudSun"
  | "cloudMoon"
  | "cloud"
  | "fog"
  | "rain"
  | "snow"
  | "thunder";

type WeatherLocation = {
  latitude: number;
  longitude: number;
  name: string;
  source: "myip.la" | "ipip.net" | "city" | "lastResort";
};

type WeatherPayload = {
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    weather_code: number;
    wind_speed_10m: number;
  };
  daily?: {
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
};

const LAST_RESORT: WeatherLocation = {
  name: "北京",
  latitude: 39.9075,
  longitude: 116.3972,
  source: "lastResort",
};

const WEATHER_TTL_MIN = 15;
const LOCATE_TTL_MIN = 30;

const WMO_TABLE: Record<number, [string, WeatherIconKey, WeatherIconKey]> = {
  0: ["晴", "sun", "moon"],
  1: ["晴间多云", "cloudSun", "cloudMoon"],
  2: ["多云", "cloudSun", "cloudMoon"],
  3: ["阴", "cloud", "cloud"],
  45: ["有雾", "fog", "fog"],
  48: ["冻雾", "fog", "fog"],
  51: ["小毛毛雨", "rain", "rain"],
  53: ["毛毛雨", "rain", "rain"],
  55: ["浓毛毛雨", "rain", "rain"],
  56: ["冻毛毛雨", "rain", "rain"],
  57: ["浓冻毛毛雨", "rain", "rain"],
  61: ["小雨", "rain", "rain"],
  63: ["中雨", "rain", "rain"],
  65: ["大雨", "rain", "rain"],
  66: ["冻雨", "rain", "rain"],
  67: ["强冻雨", "rain", "rain"],
  71: ["小雪", "snow", "snow"],
  73: ["中雪", "snow", "snow"],
  75: ["大雪", "snow", "snow"],
  77: ["米雪", "snow", "snow"],
  80: ["阵雨", "rain", "rain"],
  81: ["强阵雨", "rain", "rain"],
  82: ["暴雨", "rain", "rain"],
  85: ["阵雪", "snow", "snow"],
  86: ["强阵雪", "snow", "snow"],
  95: ["雷阵雨", "thunder", "thunder"],
  96: ["雷阵雨伴冰雹", "thunder", "thunder"],
  99: ["强雷阵雨伴冰雹", "thunder", "thunder"],
};

function describeWeather(code: number, isDay: boolean) {
  const entry = WMO_TABLE[code] || ["未知", "cloud", "cloud"];
  return { text: entry[0], icon: isDay ? entry[1] : entry[2] };
}

function shortCityName(name: string) {
  if (!name) return "";
  return (
    name
      .replace(/(特别行政区|自治州|地区|盟|市|县|区)$/u, "")
      .trim() || name
  );
}

function storeCache<T>(key: string, value: T, ttlMinutes: number) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ t: Date.now(), ttl: ttlMinutes * 60 * 1000, v: value }),
    );
  } catch {}
}

function loadCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const o = JSON.parse(raw) as { t: number; ttl: number; v: T };
    if (!o || Date.now() - o.t > o.ttl) return null;
    return o.v;
  } catch {
    return null;
  }
}

async function fetchJSON<T>(url: string, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url: string, timeoutMs = 8000): Promise<string> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal, credentials: "omit" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(timer);
  }
}

async function geocodeCity(
  name: string,
): Promise<{ latitude: number; longitude: number; name: string }> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("empty city");
  const url =
    "https://geocoding-api.open-meteo.com/v1/search?name=" +
    encodeURIComponent(trimmed) +
    "&count=1&language=zh&format=json";
  const d = await fetchJSON<{
    results?: Array<{ latitude: number; longitude: number; name?: string }>;
  }>(url, 7000);
  const r = d?.results?.[0];
  if (!r || typeof r.latitude !== "number" || typeof r.longitude !== "number") {
    throw new Error(`city not found: ${trimmed}`);
  }
  return {
    latitude: r.latitude,
    longitude: r.longitude,
    name: shortCityName(r.name || trimmed),
  };
}

async function ipLocation1(): Promise<WeatherLocation> {
  const d = await fetchJSON<{
    location?: {
      latitude?: string | number;
      longitude?: string | number;
      city?: string;
      province?: string;
    };
  }>("https://api.myip.la/cn?json", 7000);
  const loc = d?.location;
  if (!loc) throw new Error("missing myip.la location");
  const lat = Number(loc.latitude);
  const lon = Number(loc.longitude);
  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    throw new Error("invalid myip.la coords");
  }
  return {
    latitude: lat,
    longitude: lon,
    name: shortCityName(loc.city || loc.province || ""),
    source: "myip.la",
  };
}

function parseIpipText(text: string) {
  const m = /来自于[：:]\s*(.+)/.exec(text || "");
  if (!m) throw new Error("unrecognized ipip.net text");
  const parts = m[1]
    .trim()
    .split(/[\s\u3000]+/)
    .filter(Boolean);
  if (parts.length < 3) throw new Error("incomplete ipip.net fields");
  return {
    province: parts[1],
    city: parts.length >= 4 ? parts[parts.length - 2] : "",
  };
}

async function ipLocation2(): Promise<WeatherLocation> {
  const text = await fetchText("https://myip.ipip.net", 7000);
  const info = parseIpipText(text);
  const lookup = info.city || info.province;
  const geo = await geocodeCity(lookup);
  return {
    latitude: geo.latitude,
    longitude: geo.longitude,
    name: shortCityName(info.city || geo.name || ""),
    source: "ipip.net",
  };
}

async function resolveLocation(
  config: WeatherWidgetConfig,
  bypassCache = false,
): Promise<WeatherLocation> {
  if (config.mode === "city" && config.city.trim()) {
    const cityKey = `shelf_weather_loc_city_${config.city.trim()}`;
    if (!bypassCache) {
      const cached = loadCache<WeatherLocation>(cityKey);
      if (cached) return cached;
    }
    try {
      const geo = await geocodeCity(config.city.trim());
      const loc: WeatherLocation = {
        latitude: geo.latitude,
        longitude: geo.longitude,
        name: shortCityName(config.city.trim()) || geo.name,
        source: "city",
      };
      storeCache(cityKey, loc, LOCATE_TTL_MIN);
      return loc;
    } catch {
      return LAST_RESORT;
    }
  }

  const ipKey = "shelf_weather_loc_ip";
  if (!bypassCache) {
    const cached = loadCache<WeatherLocation>(ipKey);
    if (cached) return cached;
  }
  let loc: WeatherLocation;
  try {
    loc = await ipLocation1();
  } catch {
    try {
      loc = await ipLocation2();
    } catch {
      loc = LAST_RESORT;
    }
  }
  storeCache(ipKey, loc, LOCATE_TTL_MIN);
  return loc;
}

async function loadWeather(
  loc: WeatherLocation,
  bypassCache = false,
): Promise<WeatherPayload> {
  const key = `shelf_weather_data_${loc.latitude.toFixed(2)}_${loc.longitude.toFixed(2)}`;
  if (!bypassCache) {
    const cached = loadCache<WeatherPayload>(key);
    if (cached) return cached;
  }
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}` +
    `&longitude=${loc.longitude}` +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m" +
    "&daily=temperature_2m_max,temperature_2m_min" +
    "&timezone=auto&forecast_days=1&lang=zh";
  const data = await fetchJSON<WeatherPayload>(url, 9000);
  if (!data?.current) throw new Error("bad weather payload");
  storeCache(key, data, WEATHER_TTL_MIN);
  return data;
}

export function WeatherSvgIcon({
  kind,
  size = 20,
}: {
  kind: WeatherIconKey;
  size?: number;
}) {
  switch (kind) {
    case "sun":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#f5a623"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4.2" fill="#f5a623" stroke="none" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6" />
        </svg>
      );
    case "moon":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#7a8ba6"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"
            fill="#dfe6f0"
          />
        </svg>
      );
    case "cloudSun":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#f5a623"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="8" cy="7.5" r="3" fill="#f5a623" stroke="none" />
          <path d="M8 1.8v1.4M1.8 7.5h1.4M3.6 3.1l1 1M12.4 3.1l-1 1" />
          <path
            d="M9 17.5h8.2a3.3 3.3 0 0 0 .3-6.6 4.6 4.6 0 0 0-8.8 1.1A2.8 2.8 0 0 0 9 17.5z"
            fill="#cfd8e3"
            stroke="#9aa8b8"
          />
        </svg>
      );
    case "cloudMoon":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#9aa8b8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M13.5 2.6a6.4 6.4 0 0 0 7.9 7.9 6.4 6.4 0 1 1-7.9-7.9z"
            fill="#dfe6f0"
          />
          <path
            d="M8.5 20h8.2a3.3 3.3 0 0 0 .3-6.6 4.6 4.6 0 0 0-8.8 1.1A2.8 2.8 0 0 0 8.5 20z"
            fill="#cfd8e3"
            stroke="#9aa8b8"
          />
        </svg>
      );
    case "fog":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#9aa8b8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M7 12.5h9.2a3.8 3.8 0 0 0 .3-7.6 5.3 5.3 0 0 0-10.1 1.3A3.2 3.2 0 0 0 7 12.5z"
            fill="#cfd8e3"
          />
          <path d="M3.5 16.5h17M5.5 20h13" />
        </svg>
      );
    case "rain":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#4a90d9"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M7 14.5h9.2a3.8 3.8 0 0 0 .3-7.6 5.3 5.3 0 0 0-10.1 1.3A3.2 3.2 0 0 0 7 14.5z"
            fill="#cfd8e3"
            stroke="#9aa8b8"
          />
          <path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3" />
        </svg>
      );
    case "snow":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#7fb8e0"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M7 13.5h9.2a3.8 3.8 0 0 0 .3-7.6 5.3 5.3 0 0 0-10.1 1.3A3.2 3.2 0 0 0 7 13.5z"
            fill="#dfe6f0"
            stroke="#9aa8b8"
          />
          <path d="M9 17.5v3M7.7 18.3l2.6 1.4M12 17.5v3M10.7 18.3l2.6 1.4M15 17.5v3M13.7 18.3l2.6 1.4" />
        </svg>
      );
    case "thunder":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#4a90d9"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M7 13.5h9.2a3.8 3.8 0 0 0 .3-7.6 5.3 5.3 0 0 0-10.1 1.3A3.2 3.2 0 0 0 7 13.5z"
            fill="#cfd8e3"
            stroke="#9aa8b8"
          />
          <path
            d="M13 15.5l-3 4.5h2.6l-.6 3.5 3-4.5h-2.6z"
            fill="#f5a623"
            stroke="#f5a623"
          />
        </svg>
      );
    default:
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#9aa8b8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M7 18.5h9.2a3.8 3.8 0 0 0 .3-7.6 5.3 5.3 0 0 0-10.1 1.3A3.2 3.2 0 0 0 7 18.5z"
            fill="#cfd8e3"
          />
        </svg>
      );
  }
}

export function WeatherWidget({
  config,
  slot,
}: {
  config: WeatherWidgetConfig;
  slot: HeaderWidgetSlot;
}) {
  const [state, setState] = useState<{
    loc: WeatherLocation;
    data: WeatherPayload;
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const runFetch = async (bypassCache = false, aliveRef?: { current: boolean }) => {
    if (bypassCache) setRefreshing(true);
    try {
      const loc = await resolveLocation(config, bypassCache);
      const data = await loadWeather(loc, bypassCache);
      if (!aliveRef || aliveRef.current) {
        setState({ loc, data });
      }
    } catch {
      if (!aliveRef || aliveRef.current) {
        if (!bypassCache) setState(null);
      }
    } finally {
      if (!aliveRef || aliveRef.current) setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!config.enabled) {
      setState(null);
      return;
    }
    const alive = { current: true };
    void runFetch(false, alive);
    const timer = window.setInterval(
      () => void runFetch(true, alive),
      WEATHER_TTL_MIN * 60 * 1000,
    );
    return () => {
      alive.current = false;
      clearInterval(timer);
    };
  }, [config.enabled, config.mode, config.city]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!config.enabled || !state) return null;

  const { loc, data } = state;
  const cur = data.current;
  const info = describeWeather(cur.weather_code, cur.is_day === 1);
  const temp = Math.round(cur.temperature_2m);
  const feels = Math.round(cur.apparent_temperature);
  const humidity = Math.round(cur.relative_humidity_2m);
  const wind = Math.round(cur.wind_speed_10m);
  const tMax =
    data.daily?.temperature_2m_max?.length
      ? `${Math.round(data.daily.temperature_2m_max[0])}°`
      : "--";
  const tMin =
    data.daily?.temperature_2m_min?.length
      ? `${Math.round(data.daily.temperature_2m_min[0])}°`
      : "--";

  const sourceLabel =
    loc.source === "city"
      ? "指定城市"
      : loc.source === "lastResort"
        ? "默认兜底"
        : "IP 定位";

  const tooltip =
    `${loc.name ? loc.name + "　" : ""}${info.text}\n` +
    `温度：${temp}°C（体感 ${feels}°C）\n` +
    `今日：${tMin} ~ ${tMax}\n` +
    `湿度：${humidity}%\n` +
    `风速：${wind} km/h\n` +
    `来源：${sourceLabel} · Open-Meteo`;

  return (
    <div
      ref={wrapRef}
      className={
        "weather-widget " +
        `align-${slot} ` +
        (open ? "is-open" : "")
      }
    >
      <button
        type="button"
        className="weather-trigger"
        title={tooltip}
        aria-expanded={open}
        aria-label={`${loc.name} ${temp}度 ${info.text}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="weather-icon">
          <WeatherSvgIcon kind={info.icon} size={20} />
        </span>
        {loc.name && <span className="weather-city">{loc.name}</span>}
        <span className="weather-temp">{temp}°C</span>
        <span className="weather-desc">{info.text}</span>
      </button>

      <div className="weather-popover" role="region" aria-label="天气详情">
        <div className="weather-pop-head">
          <div className="weather-pop-now">
            <WeatherSvgIcon kind={info.icon} size={32} />
            <div>
              <strong>{temp}°C</strong>
              <span>
                {loc.name || "当前位置"} · {info.text}
              </span>
            </div>
          </div>
          <div className="weather-pop-meta">
            <span>
              今日 {tMin} ~ {tMax}
            </span>
            <span>{sourceLabel}</span>
          </div>
        </div>
        <div className="weather-pop-stats">
          <div>
            <span>体感温度</span>
            <b>{feels}°C</b>
          </div>
          <div>
            <span>相对湿度</span>
            <b>{humidity}%</b>
          </div>
          <div>
            <span>当前风速</span>
            <b>{wind} km/h</b>
          </div>
        </div>
        <div className="weather-pop-foot">
          <span>数据 · Open-Meteo</span>
          <button
            type="button"
            className="weather-refresh-btn"
            disabled={refreshing}
            onClick={() => void runFetch(true)}
          >
            <RefreshCw size={11.5} className={refreshing ? "weather-spin" : ""} />
            {refreshing ? "刷新中" : "刷新"}
          </button>
        </div>
      </div>
    </div>
  );
}
