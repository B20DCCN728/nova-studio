import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { Button } from "../components/Button";
import { THEMES, useTheme } from "../theme/ThemeContext";
import { useHotkeys } from "./useHotkeys";

const OVERLAY = "fixed inset-0 z-40 bg-black/60";
const CONTENT = "nova-panel fixed top-[15vh] left-1/2 z-50 w-[min(92vw,34rem)] -translate-x-1/2";

const SHORTCUTS = [
  { keys: "Ctrl + K", label: "command.open" },
  { keys: "?", label: "command.shortcuts" },
  { keys: "↑ ↓  Enter", label: "command.choose" },
  { keys: "Esc", label: "command.close" },
];

export function CommandPalette() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const [view, setView] = useState<"palette" | "help" | null>(null);

  useHotkeys({
    palette: useCallback(() => setView((v) => (v === "palette" ? null : "palette")), []),
    help: useCallback(() => setView("help"), []),
  });

  const setLanguage = (language: string) => void i18n.changeLanguage(language);

  const groups = [
    {
      heading: t("command.pages"),
      items: [
        { label: t("nav.home"), run: () => navigate("/") },
        { label: t("nav.studio"), run: () => navigate("/studio") },
      ],
    },
    {
      heading: t("theme.label"),
      items: THEMES.map((theme) => ({
        label: `${t("theme.label")}: ${t(`theme.${theme}`)}`,
        run: () => setTheme(theme),
      })),
    },
    {
      heading: t("command.actions"),
      items: [
        { label: "Ngôn ngữ: Tiếng Việt", run: () => setLanguage("vi") },
        { label: "Language: English", run: () => setLanguage("en") },
        { label: t("command.shortcuts"), run: () => setView("help"), keepOpen: true },
      ],
    },
  ];

  return (
    <>
      <Button aria-keyshortcuts="Control+K" onClick={() => setView("palette")}>
        {t("command.open")} <kbd className="nova-data text-muted">Ctrl K</kbd>
      </Button>

      <Dialog.Root open={view !== null} onOpenChange={(open) => !open && setView(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className={OVERLAY} />
          <Dialog.Content className={CONTENT} aria-describedby={undefined}>
            <div className="nova-panel-body">
              <Dialog.Title className="nova-label">
                {t(view === "help" ? "command.shortcuts" : "command.open")}
              </Dialog.Title>
              {view === "help" ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                  {SHORTCUTS.map((shortcut) => (
                    <div key={shortcut.keys} className="contents">
                      <dt className="nova-data text-accent">{shortcut.keys}</dt>
                      <dd className="m-0">{t(shortcut.label)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <Command label={t("command.open")}>
                  <Command.Input
                    autoFocus
                    placeholder={t("command.placeholder")}
                    className="w-full border border-line bg-surface-2 px-3 py-2"
                  />
                  <Command.List className="mt-2 max-h-72 overflow-auto">
                    <Command.Empty className="p-2 text-muted">{t("command.empty")}</Command.Empty>
                    {groups.map((group) => (
                      <Command.Group
                        key={group.heading}
                        heading={group.heading}
                        className="[&_[cmdk-group-heading]]:nova-label [&_[cmdk-group-heading]]:mt-2"
                      >
                        {group.items.map((item) => (
                          <Command.Item
                            key={item.label}
                            onSelect={() => {
                              if (!("keepOpen" in item)) setView(null);
                              item.run();
                            }}
                            className="cursor-pointer px-3 py-1.5 data-[selected=true]:bg-surface-2 data-[selected=true]:text-accent"
                          >
                            {item.label}
                          </Command.Item>
                        ))}
                      </Command.Group>
                    ))}
                  </Command.List>
                </Command>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
