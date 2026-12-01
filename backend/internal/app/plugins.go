package app

import (
	"context"
	"encoding/json"
	"strings"
)

type WeatherWidgetConfig struct {
	Enabled bool   `json:"enabled"`
	Slot    string `json:"slot"`
	Mode    string `json:"mode"`
	City    string `json:"city"`
}

// HeaderWidgets holds configuration for search-bar top-slot plugins
// (e.g. weather today; music, exchange-rate, etc. in future releases).
type HeaderWidgets struct {
	Weather WeatherWidgetConfig `json:"weather"`
}

type PluginsPayload struct {
	Widgets HeaderWidgets `json:"widgets"`
	Version int           `json:"version"`
}

func DefaultHeaderWidgets() HeaderWidgets {
	return HeaderWidgets{
		Weather: WeatherWidgetConfig{
			Enabled: true,
			Slot:    "left",
			Mode:    "ip",
			City:    "",
		},
	}
}

func decodeHeaderWidgets(raw string) HeaderWidgets {
	out := DefaultHeaderWidgets()
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "{}" {
		return out
	}
	_ = json.Unmarshal([]byte(raw), &out)
	if out.Weather.Slot != "left" && out.Weather.Slot != "center" && out.Weather.Slot != "right" {
		out.Weather.Slot = "left"
	}
	if out.Weather.Mode != "ip" && out.Weather.Mode != "city" {
		out.Weather.Mode = "ip"
	}
	out.Weather.City = strings.TrimSpace(out.Weather.City)
	return out
}

func normalizeHeaderWidgets(w HeaderWidgets) (HeaderWidgets, error) {
	w.Weather.Slot = strings.TrimSpace(w.Weather.Slot)
	if w.Weather.Slot == "" {
		w.Weather.Slot = "left"
	}
	if w.Weather.Slot != "left" && w.Weather.Slot != "center" && w.Weather.Slot != "right" {
		return w, bad("挂件位置仅支持左上方、正上方或右上方", "weatherSlot")
	}
	w.Weather.Mode = strings.TrimSpace(w.Weather.Mode)
	if w.Weather.Mode == "" {
		w.Weather.Mode = "ip"
	}
	if w.Weather.Mode != "ip" && w.Weather.Mode != "city" {
		return w, bad("天气定位方式仅支持跟随 IP 或指定地址", "weatherMode")
	}
	w.Weather.City = strings.TrimSpace(w.Weather.City)
	if !textOK(w.Weather.City, 0, 40) {
		return w, bad("城市名称最多 40 个字符", "weatherCity")
	}
	if w.Weather.Enabled && w.Weather.Mode == "city" && w.Weather.City == "" {
		return w, bad("选择指定地址时请输入城市名称", "weatherCity")
	}
	return w, nil
}

func (s *Store) SavePlugins(ctx context.Context, p PluginsPayload) error {
	normalized, e := normalizeHeaderWidgets(p.Widgets)
	if e != nil {
		return e
	}
	encoded, e := json.Marshal(normalized)
	if e != nil {
		return e
	}
	return changed(s.DB.ExecContext(ctx, "UPDATE settings SET widgets=?,version=version+1 WHERE id=1 AND version=?", string(encoded), p.Version))
}
