import { useTranslation } from "react-i18next";

import { Assistant } from "../features/assistant/Assistant";

export function Studio() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 p-6">
      <h1 className="m-0">{t("studio.title")}</h1>
      <p className="m-0 text-muted">{t("studio.soon")}</p>
      <Assistant />
    </div>
  );
}
