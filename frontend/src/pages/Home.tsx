import { useTranslation } from "react-i18next";

import { GenreChip } from "../components/GenreChip";
import { Panel } from "../components/Panel";
import { GENRES } from "../genre/genres";
import { useApiHealth } from "./useApiHealth";

const PILLARS = ["llm", "lyrics", "audio"] as const;

export function Home() {
  const { t } = useTranslation();
  const api = useApiHealth();
  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <section className="nova-enter space-y-3 pt-6 text-center">
        <h1 className="nova-glow-text m-0 text-5xl font-semibold tracking-tight">{t("app.name")}</h1>
        <p className="m-0 text-lg text-muted">{t("app.tagline")}</p>
        <ul className="m-0 flex list-none flex-wrap justify-center gap-2 p-0" aria-label={t("home.genres")}>
          {GENRES.map((genre) => (
            <li key={genre}>
              <GenreChip genre={genre} />
            </li>
          ))}
        </ul>
      </section>
      <div className="grid gap-4 md:grid-cols-3">
        {PILLARS.map((pillar, index) => (
          <Panel key={pillar} title={t(`home.${pillar}.title`)} glow={index === 0}>
            <p className="m-0">{t(`home.${pillar}.body`)}</p>
          </Panel>
        ))}
      </div>
      <p className="nova-data text-center text-[12px] text-muted" role="status">
        {t("home.api")}: {t(`home.api_${api}`)}
      </p>
    </div>
  );
}
