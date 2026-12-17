import { useEffect, useState } from "react";
import { LAYOUTS } from "@angle-mort/engine";
import { DIFFICULTIES, SETTING_CHOICES, UNLIMITED, type GameSettings } from "@angle-mort/protocol";
import { useI18n, type T } from "../i18n";
import { Dialog } from "./Dialog";

type NumberKey = keyof typeof SETTING_CHOICES;

/** Résumé d'une ligne des réglages, pour la carte du salon. */
export function settingsSummary(t: T, s: GameSettings): string {
  return t("set.summary", {
    difficulty: t(`set.diff.${s.difficulty}`),
    round: s.roundSeconds === UNLIMITED ? t("set.unlimited").toLowerCase() : t("set.seconds", { n: s.roundSeconds }),
    layout: t(`set.layout.${s.layout}`).toLowerCase(),
    prep: s.prepSeconds > 0 ? t("set.seconds", { n: s.prepSeconds }) : t("set.none").toLowerCase(),
    echoes: s.echoes,
    misses: s.maxMisses,
    rounds: s.maxRounds,
  });
}

/**
 * Écran des réglages de la partie. L'hôte les modifie (chaque choix part tout de suite au serveur,
 * qui renvoie le salon à jour) ; les autres joueurs les consultent.
 * Le bouton « Lancer » du salon démarre directement : les réglages s'ouvrent seulement à la demande.
 */
export function SettingsDialog({
  settings: confirmed,
  editable,
  onChange: send,
  onClose,
}: {
  settings: GameSettings;
  editable: boolean;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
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
      {choice("roundSeconds", t("set.round"), (n) => (n === UNLIMITED ? t("set.unlimited") : t("set.seconds", { n })))}
      {settings.roundSeconds === UNLIMITED && <span className="muted small">{t("set.unlimitedHint")}</span>}
      {choice("prepSeconds", t("set.prep"), (n) => (n === 0 ? t("set.none") : t("set.seconds", { n })))}
      {choice("echoes", t("set.echoes"))}
      {choice("maxMisses", t("set.misses"))}
      {choice("maxRounds", t("set.rounds"))}
      <fieldset className="set-group" disabled={!editable}>
        <legend className="label-caps">{t("set.layout")}</legend>
        <div className="seg" role="radiogroup" aria-label={t("set.layout")}>
          {LAYOUTS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={settings.layout === l}
              className={`seg-btn${settings.layout === l ? " is-on" : ""}`}
              disabled={!editable}
              onClick={() => onChange({ layout: l })}
            >
              {t(`set.layout.${l}`)}
            </button>
          ))}
        </div>
        <span className="muted small">{t(`set.layoutHint.${settings.layout}`)}</span>
      </fieldset>
      <button type="button" className="btn btn-primary" onClick={onClose}>
        {t("set.done")}
      </button>
    </Dialog>
  );
}
