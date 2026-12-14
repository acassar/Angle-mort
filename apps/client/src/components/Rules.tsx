import { useI18n } from "../i18n";
import { Dialog } from "./Dialog";

export function RulesDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Dialog title={t("rules.title")} onClose={onClose}>
      {t("rules.body")
        .split("\n")
        .map((p, i) => (
          <p key={i} className="rules-p">
            {p}
          </p>
        ))}
      <button type="button" className="btn btn-primary" onClick={onClose}>
        {t("rules.close")}
      </button>
    </Dialog>
  );
}
