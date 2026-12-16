import { useId, useState } from "react";
import { useI18n } from "../i18n";
import { sound, useSoundPrefs } from "../audio/sound";
import { Dialog } from "./Dialog";
import { ICONS, Icon } from "./Icons";

/** Bouton haut-parleur qui ouvre les réglages du son. */
export function SoundButton({ className = "icon-btn" }: { className?: string }) {
  const { t } = useI18n();
  const prefs = useSoundPrefs();
  const [open, setOpen] = useState(false);
  const off = prefs.muted || (prefs.music === 0 && prefs.sfx === 0);
  return (
    <>
      <button type="button" className={className} aria-label={t("sound.title")} onClick={() => setOpen(true)}>
        <Icon d={off ? ICONS.soundOff : ICONS.sound} />
      </button>
      {open && <SoundDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Réglages du son de cet appareil : coupure générale, volume de la musique, volume des effets. */
export function SoundDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const prefs = useSoundPrefs();
  const musicId = useId();
  const sfxId = useId();
  return (
    <Dialog title={t("sound.title")} onClose={onClose}>
      <label className="card switch-row">
        <strong>{t("sound.enabled")}</strong>
        <input type="checkbox" role="switch" className="switch" checked={!prefs.muted} onChange={(e) => sound.setPrefs({ muted: !e.target.checked })} />
      </label>
      <div className={`card sound-sliders${prefs.muted ? " is-disabled" : ""}`}>
        <label htmlFor={musicId} className="label-caps">
          {t("sound.music")}
        </label>
        <input
          id={musicId}
          type="range"
          className="range"
          min={0}
          max={100}
          step={5}
          disabled={prefs.muted}
          value={Math.round(prefs.music * 100)}
          aria-valuetext={`${Math.round(prefs.music * 100)} %`}
          onChange={(e) => sound.setPrefs({ music: Number(e.target.value) / 100 })}
        />
        <label htmlFor={sfxId} className="label-caps">
          {t("sound.sfx")}
        </label>
        <input
          id={sfxId}
          type="range"
          className="range"
          min={0}
          max={100}
          step={5}
          disabled={prefs.muted}
          value={Math.round(prefs.sfx * 100)}
          aria-valuetext={`${Math.round(prefs.sfx * 100)} %`}
          onChange={(e) => sound.setPrefs({ sfx: Number(e.target.value) / 100 })}
          // Un exemple au relâcher, pour entendre le nouveau volume.
          onPointerUp={() => sound.play("answer")}
          onKeyUp={() => sound.play("select")}
        />
      </div>
      <p className="muted small">{t("sound.hint")}</p>
      <button type="button" className="btn btn-primary" onClick={onClose}>
        {t("set.done")}
      </button>
    </Dialog>
  );
}
