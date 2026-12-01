import type { ReactNode } from "react";
import type { HeaderWidgets, HeaderWidgetSlot } from "../lib/types";
import { resolveHeaderWidgets } from "../lib/types";
import { WeatherWidget } from "./WeatherWidget";

export type RegisteredWidget = {
  id: string;
  slot: HeaderWidgetSlot;
  render: () => ReactNode;
};

export function SearchTopWidgets({
  widgets,
}: {
  widgets?: HeaderWidgets;
}) {
  const cfg = resolveHeaderWidgets(widgets);

  // Extensible plugin slot registry: future search-top widgets register here.
  const active: RegisteredWidget[] = [];
  if (cfg.weather.enabled) {
    active.push({
      id: "weather",
      slot: cfg.weather.slot,
      render: () => (
        <WeatherWidget config={cfg.weather} slot={cfg.weather.slot} />
      ),
    });
  }

  if (active.length === 0) return null;

  const bySlot = (slot: HeaderWidgetSlot) =>
    active.filter((item) => item.slot === slot);

  return (
    <div className="search-widget-bar" aria-label="顶部小组件">
      <div className="search-widget-slot slot-left">
        {bySlot("left").map((item) => (
          <div key={item.id} className="search-widget-item">
            {item.render()}
          </div>
        ))}
      </div>
      <div className="search-widget-slot slot-center">
        {bySlot("center").map((item) => (
          <div key={item.id} className="search-widget-item">
            {item.render()}
          </div>
        ))}
      </div>
      <div className="search-widget-slot slot-right">
        {bySlot("right").map((item) => (
          <div key={item.id} className="search-widget-item">
            {item.render()}
          </div>
        ))}
      </div>
    </div>
  );
}
