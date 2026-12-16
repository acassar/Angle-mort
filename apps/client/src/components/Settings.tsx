import { useEffect, useState } from "react";
import { DIFFICULTIES, SETTING_CHOICES, type GameSettings } from "@angle-mort/protocol";
import { useI18n, type T } from "../i18n";
import { Dialog } from "./Dialog";

type NumberKey = keyof typeof SETTING_CHOICES;

/** Résumé d'une ligne des réglages, pour la carte du salon. */
export function settingsSummary(t: T, s: GameSettings): string {
  return t("set.summary", {
    difficulty: t(`set.diff.${s.difficulty}`),
    round: s.roundSeconds,
    prep: s.prepSeconds > 0 ? t("set.seconds", { n: s.prepSeconds }) : t("set.none").toLowerCase(),
    echoes: s.echoes,
    misses: s.maxMisses,
    rounds: s.maxRounds,
  });
}

/**
 * Écran des réglages de la partie. L'hôte les modifie (chaque choix part tout de suite au serveur,
 * qui renvoie le salon à jour) ; les autres joueurs les consultent.
 * Avec `onStart`, l'écran sert d'étape avant de lancer la partie.
 */
export function SettingsDialog({
  settings: confirmed,
  editable,
  onChange: send,
  onClose,
  onStart,
}: {
  settings: GameSettings;
  editable: boolean;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
  onStart?: (() => void) | undefined;
}) {
  const { t } = useI18n();
  // Affichage immédiat du choix, en attendant le salon à jour renvoyé par le serveur.
  const [pending, setPending] = useState<Partial<GameSettings>>({});
  useEffect(() => setPending({}), [confirmed]);
  const settings = { ...confirmed, ...pending };
  const onChange = (patch: Partial<GameSettings>) => {
    setPending((p) => ({ ...p, ...patch }));
    send(patch);
  };

  const choice = (key: NumberKey, label: string, format: (n: number) => string = String) => (
    <fieldset className="set-group" disabled={!editable}>
      <legend className="label-caps">{label}</legend>
      <div className="seg" role="radiogroup" aria-label={label}>
        {SETTING_CHOICES[key].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={settings[key] === v}
            className={`seg-btn${settings[key] === v ? " is-on" : ""}`}
            disabled={!editable}
            onClick={() => onChange({ [key]: v })}
          >
            {format(v)}
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <Dialog title={t("set.title")} onClose={onClose}>
      {!editable && <p className="muted small set-note">{t("set.hostOnly")}</p>}
      <fieldset className="set-group" disabled={!editable}>
        <legend className="label-caps">{t("set.difficulty")}</legend>
        <div className="seg" role="radiogroup" aria-label={t("set.difficulty")}>
          {DIFFICULTIES.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={settings.difficulty === d}
              className={`seg-btn${settings.difficulty === d ? " is-on" : ""}`}
              disabled={!editable}
              onClick={() => onChange({ difficulty: d })}
            >
              {t(`set.diff.${d}`)}
            </button>
          ))}
        </div>
        <span className="muted small">{t(`set.diffHint.${settings.difficulty}`)}</span>
      </fieldset>
      {choice("roundSeconds", t("set.round"), (n) => t("set.seconds", { n }))}
      {choice("prepSeconds", t("set.prep"), (n) => (n === 0 ? t("set.none") : t("set.seconds", { n })))}
      {choice("echoes", t("set.echoes"))}
      {choice("maxMisses", t("set.misses"))}
      {choice("maxRounds", t("set.rounds"))}
      {onStart ? (
        <>
          <button type="button" className="btn btn-primary" onClick={onStart}>
            {t("lobby.start")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t("decode.cancel")}
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t("set.done")}
        </button>
      )}
    </Dialog>
  );
}
