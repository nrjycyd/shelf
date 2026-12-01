import { Check, Moon, Sun } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { THEME_OPTIONS } from "../lib/theme";
import type { ShelfTheme } from "../lib/theme";

export function SettingsDialog({
  open,
  onOpenChange,
  theme,
  onThemeChange,
  dark,
  onDarkChange,
  columns,
  onColumnsChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: ShelfTheme;
  onThemeChange: (theme: ShelfTheme) => void;
  dark: boolean;
  onDarkChange: (dark: boolean) => void;
  columns: string;
  onColumnsChange: (columns: string) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="外观设置"
      description="主题风格、深浅模式与网格密度会自动保存在当前浏览器。"
    >
      <div className="settings-section">
        <h3>视觉风格</h3>
        <div className="style-options">
          {THEME_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={
                "style-option " + (theme === item.id ? "selected" : "")
              }
              onClick={() => onThemeChange(item.id)}
            >
              <div className="style-option-head">
                <span>{item.name}</span>
                <span className="style-swatches" aria-hidden="true">
                  {item.swatches.map((hex) => (
                    <i key={hex} style={{ background: hex }} />
                  ))}
                </span>
              </div>
              <p>{item.tagline}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="settings-section">
        <h3>颜色模式</h3>
        <div className="theme-options">
          {[
            { name: "浅色", dark: false, icon: Sun },
            { name: "深色", dark: true, icon: Moon },
          ].map((t) => (
            <button
              key={t.name}
              type="button"
              className={dark === t.dark ? "selected" : ""}
              onClick={() => onDarkChange(t.dark)}
            >
              <t.icon size={17} />
              <span>{t.name}</span>
              {dark === t.dark && <Check size={15} />}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-section">
        <h3>每行网站数量</h3>
        <div className="column-options">
          {["auto", "3", "4", "5", "6", "7"].map((v) => (
            <button
              key={v}
              type="button"
              className={columns === v ? "selected" : ""}
              onClick={() => onColumnsChange(v)}
            >
              {v === "auto" ? "自适应" : v + " 列"}
            </button>
          ))}
        </div>
        <p className="setting-note">
          自适应按屏幕宽度自动排布（宽屏可达 6–7 列）；单卡不小于 208 px，窄屏自动安全退回。
        </p>
      </div>

      <Button className="settings-done" onClick={() => onOpenChange(false)}>
        完成
      </Button>
    </Dialog>
  );
}
