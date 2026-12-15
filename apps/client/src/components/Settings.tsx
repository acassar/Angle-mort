import { useEffect, useState } from "react";
import { SETTING_CHOICES, type GameSettings } from "@angle-mort/protocol";
import { useI18n, type T } from "../i18n";
import { Dialog } from "./Dialog";

type NumberKey = keyof typeof SETTING_CHOICES;

/** Résumé d'une ligne des réglages, pour la carte du salon. */
export function settingsSummary(t: T, s: GameSettings): string {
  return t("set.summary", {
    round: s.roundSeconds,
    help: t(s.autoHelp ? "set.allowed" : "set.forbidden"),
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
      {choice("roundSeconds", t("set.round"), (n) => t("set.seconds", { n }))}
      <label className={`card switch-row${editable ? "" : " is-disabled"}`}>
        <span>
          <strong>{t("set.autoHelp")}</strong>
          <span className="muted small block">{t("set.autoHelpHint")}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          checked={settings.autoHelp}
          disabled={!editable}
          onChange={(e) => onChange({ autoHelp: e.target.checked })}
        />
      </label>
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
