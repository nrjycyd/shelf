import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  CloudSun,
  MapPin,
  Music,
  PanelLeftOpen,
  Puzzle,
  RefreshCw,
} from "lucide-react";
import { api, json } from "../lib/api";
import { resolveHeaderWidgets } from "../lib/types";
import type {
  HeaderWidgets,
  HeaderWidgetSlot,
  WeatherLocationMode,
} from "../lib/types";
import { WeatherSvgIcon } from "../components/WeatherWidget";
import { FieldError } from "./Admin";
import type { PageProps } from "./Admin";

const QUICK_CITIES = ["北京", "上海", "广州", "深圳", "杭州", "成都"];

const UPCOMING_PLUGINS = [
  {
    id: "music",
    name: "音乐插件",
    desc: "支持在顶部槽位或悬浮条挂载轻音乐播放器，边工作边听歌。",
    icon: Music,
  },
  {
    id: "fx",
    name: "汇率兑换插件",
    desc: "展示常用货币实时牌价（如 USD/CNY、JPY/CNY）并支持快捷换算。",
    icon: ArrowLeftRight,
  },
];

export function PluginsPage({
  data,
  mutate,
  setDirty,
  issue,
  refresh,
  loading,
  openMobileNav,
}: PageProps) {
  const [initial, setInitial] = useState<HeaderWidgets>(() =>
    resolveHeaderWidgets(data.settings.widgets),
  );
  const [form, setForm] = useState<HeaderWidgets>(() =>
    resolveHeaderWidgets(data.settings.widgets),
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Preserve unsaved edits when session renews; accept fresh data after save.
    if (busy || JSON.stringify(form) === JSON.stringify(initial)) {
      const next = resolveHeaderWidgets(data.settings.widgets);
      setInitial(next);
      setForm(next);
    }
  }, [data.settings.widgets]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);

  const weather = form.weather;
  const enabledCount = weather.enabled ? 1 : 0;

  const patchWeather = (patch: Partial<HeaderWidgets["weather"]>) =>
    setForm((curr) => ({
      ...curr,
      weather: { ...curr.weather, ...patch },
    }));

  return (
    <>
      <header className="admin-ws-header">
        <div className="admin-ws-title">
          <button
            type="button"
            className="admin-icon-button admin-mobile-trigger"
            aria-label="打开导航"
            onClick={openMobileNav}
          >
            <PanelLeftOpen size={17} />
          </button>
          <span className="admin-ws-icon" aria-hidden="true">
            <Puzzle size={15} />
          </span>
          <h1>插件设置</h1>
          <span className="admin-kpi-pill">
            已启用 <b>{enabledCount}</b>
          </span>
          <span className={"admin-kpi-pill " + (dirty ? "warn" : "ok")}>
            <b>{dirty ? "有未保存修改" : "已同步"}</b>
          </span>
        </div>
        <div className="admin-ws-actions">
          <button
            type="button"
            className="admin-icon-button outlined"
            disabled={loading || dirty}
            aria-label="刷新数据"
            title="刷新数据"
            onClick={refresh}
          >
            <RefreshCw size={14.5} className={loading ? "admin-spin" : ""} />
          </button>
        </div>
      </header>

      <div className="admin-settings-layout">
        <div className="admin-plugins-stack">
          <form
            className="admin-panel"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const normalized: HeaderWidgets = {
                  ...form,
                  weather: {
                    ...form.weather,
                    city: form.weather.city.trim(),
                  },
                };
                if (
                  await mutate(
                    () =>
                      api(
                        "/admin/plugins",
                        json("PUT", {
                          widgets: normalized,
                          version: data.settings.version,
                        }),
                      ),
                    "插件设置已保存",
                  )
                ) {
                  setInitial(normalized);
                  setForm(normalized);
                  setDirty(false);
                }
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="admin-panel-heading">
              <h2>已安装插件</h2>
              <p>
                管理前台搜索栏上方槽位与桌面插件，开启后即刻对所有访客生效。
              </p>
            </div>
            <fieldset className="admin-panel-body" disabled={busy}>
              <div className="admin-plugin-card">
                <div className="admin-plugin-card-head">
                  <div className="admin-plugin-card-title">
                    <span className="admin-plugin-icon" aria-hidden="true">
                      <CloudSun size={15} />
                    </span>
                    <div>
                      <strong>天气插件</strong>
                      <span>基于 Open-Meteo 实时天气，免 API Key</span>
                    </div>
                  </div>
                  <label className="admin-switch">
                    <input
                      type="checkbox"
                      checked={weather.enabled}
                      onChange={(e) =>
                        patchWeather({ enabled: e.target.checked })
                      }
                    />
                    <span className="admin-switch-track" aria-hidden="true" />
                    <span className="admin-switch-text">
                      {weather.enabled ? "已启用" : "已关闭"}
                    </span>
                  </label>
                </div>

                {weather.enabled && (
                  <div className="admin-plugin-body">
                    <div className="admin-plugin-row">
                      <span className="admin-plugin-label">显示位置</span>
                      <div
                        className="admin-seg-group"
                        role="radiogroup"
                        aria-label="天气显示位置"
                      >
                        {(
                          [
                            ["left", "左上方"],
                            ["center", "正上方"],
                            ["right", "右上方"],
                          ] as Array<[HeaderWidgetSlot, string]>
                        ).map(([slotKey, label]) => (
                          <button
                            key={slotKey}
                            type="button"
                            role="radio"
                            aria-checked={weather.slot === slotKey}
                            className={
                              "admin-seg-btn " +
                              (weather.slot === slotKey ? "is-active" : "")
                            }
                            onClick={() => patchWeather({ slot: slotKey })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <FieldError issue={issue} name="weatherSlot" />
                    </div>

                    <div className="admin-plugin-row">
                      <span className="admin-plugin-label">位置来源</span>
                      <div
                        className="admin-seg-group"
                        role="radiogroup"
                        aria-label="天气位置来源"
                      >
                        {(
                          [
                            ["ip", "跟随访客 IP"],
                            ["city", "指定地址"],
                          ] as Array<[WeatherLocationMode, string]>
                        ).map(([modeKey, label]) => (
                          <button
                            key={modeKey}
                            type="button"
                            role="radio"
                            aria-checked={weather.mode === modeKey}
                            className={
                              "admin-seg-btn " +
                              (weather.mode === modeKey ? "is-active" : "")
                            }
                            onClick={() => patchWeather({ mode: modeKey })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <FieldError issue={issue} name="weatherMode" />
                    </div>

                    {weather.mode === "city" ? (
                      <div className="admin-plugin-row">
                        <label>
                          指定城市名称
                          <div className="admin-city-input-wrap">
                            <MapPin size={14} aria-hidden="true" />
                            <input
                              maxLength={40}
                              value={weather.city}
                              onChange={(e) =>
                                patchWeather({ city: e.target.value })
                              }
                              placeholder="输入中文或英文城市名，例如：杭州、北京、Tokyo"
                            />
                          </div>
                          <FieldError issue={issue} name="weatherCity" />
                        </label>
                        <div className="admin-icon-examples">
                          {QUICK_CITIES.map((city) => (
                            <button
                              key={city}
                              type="button"
                              className={
                                weather.city.trim() === city
                                  ? "is-selected"
                                  : ""
                              }
                              onClick={() => patchWeather({ city })}
                            >
                              {city}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <span className="admin-field-hint">
                        由访客浏览器静默通过 IP 定位（myip.la → ipip.net →
                        兜底北京），不弹出定位权限框。
                      </span>
                    )}
                  </div>
                )}
              </div>
            </fieldset>
            <div className="admin-panel-footer">
              <span>{dirty ? "有尚未保存的修改" : "所有插件配置已保存"}</span>
              <button
                className="admin-button small"
                disabled={!dirty || busy}
              >
                {busy ? "保存中…" : "保存插件设置"}
              </button>
            </div>
          </form>

          <section className="admin-panel">
            <div className="admin-panel-heading">
              <h2>即将接入</h2>
              <p>插件模块已预留统一配置结构与三槽位挂载能力。</p>
            </div>
            <div className="admin-panel-body">
              <div className="admin-upcoming-grid">
                {UPCOMING_PLUGINS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.id} className="admin-upcoming-card">
                      <div className="admin-upcoming-head">
                        <span
                          className="admin-plugin-icon muted"
                          aria-hidden="true"
                        >
                          <Icon size={14.5} />
                        </span>
                        <strong>{item.name}</strong>
                        <span className="admin-soon-badge">规划中</span>
                      </div>
                      <p>{item.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        <aside className="admin-settings-preview">
          <span>搜索栏顶部槽位预览</span>
          <div className="admin-widget-preview">
            <div className="admin-widget-slot-row">
              {(["left", "center", "right"] as HeaderWidgetSlot[]).map(
                (slotKey) => (
                  <div
                    key={slotKey}
                    className={
                      "admin-widget-slot-cell slot-" +
                      slotKey +
                      (weather.enabled && weather.slot === slotKey
                        ? " is-filled"
                        : "")
                    }
                  >
                    {weather.enabled && weather.slot === slotKey ? (
                      <span className="admin-widget-chip">
                        <WeatherSvgIcon kind="cloudSun" size={14} />
                        <span>
                          {weather.mode === "city"
                            ? weather.city.trim() || "指定城市"
                            : "IP 定位"}
                        </span>
                        <b>22°C</b>
                      </span>
                    ) : (
                      <span className="admin-widget-empty">
                        {slotKey === "left"
                          ? "左槽"
                          : slotKey === "center"
                            ? "中槽"
                            : "右槽"}
                      </span>
                    )}
                  </div>
                ),
              )}
            </div>
            <div className="admin-widget-search-mock">
              <span className="mock-g">G</span>
              <span className="mock-inp">搜索互联网…</span>
              <span className="mock-local">站内</span>
              <span className="mock-btn">搜索</span>
            </div>
          </div>
          <div className="admin-info">
            左上方、正上方与右上方三个槽位互不干扰，后续音乐、汇率等插件也可自由分配到不同槽位。
          </div>
        </aside>
      </div>
    </>
  );
}
