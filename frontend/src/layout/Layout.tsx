import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router-dom";

import { CommandPalette } from "../command/CommandPalette";
import { BootSequence } from "../motion/BootSequence";
import { THEMES, useTheme, type Theme } from "../theme/ThemeContext";

export function Layout() {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  return (
    <div className="flex h-screen flex-col">
      <BootSequence />
      <header className="flex flex-wrap items-center gap-4 border-b border-line bg-surface-1 px-4 py-2">
        <strong className="nova-data nova-gradient-text tracking-[0.3em] uppercase">
          {t("app.name")}
        </strong>
        <nav aria-label={t("nav.main")} className="flex flex-1 gap-3">
          <NavLink to="/" end>
            {t("nav.home")}
          </NavLink>
          <NavLink to="/studio">{t("nav.studio")}</NavLink>
        </nav>
        <CommandPalette />
        <label className="text-muted">
          {t("theme.label")}{" "}
          <select value={theme} onChange={(event) => setTheme(event.target.value as Theme)}>
            {THEMES.map((value) => (
              <option key={value} value={value}>
                {t(`theme.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-muted">
          {t("nav.language")}{" "}
          <select
            value={i18n.language}
            onChange={(event) => void i18n.changeLanguage(event.target.value)}
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </label>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
