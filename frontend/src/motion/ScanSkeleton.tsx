import { useTranslation } from "react-i18next";

export function ScanSkeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("motion.loading")} className="space-y-2 p-4">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="nova-scan h-4" style={{ width: `${100 - index * 12}%` }} />
      ))}
    </div>
  );
}
