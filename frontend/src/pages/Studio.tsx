import { useTranslation } from "react-i18next";

import { Panel } from "../components/Panel";

export function Studio() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-5xl p-6">
      <h1>{t("studio.title")}</h1>
      <Panel glass>
        <p className="m-0 text-muted">{t("studio.soon")}</p>
      </Panel>
    </div>
  );
}
