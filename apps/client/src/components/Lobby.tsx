import { useState } from "react";
import { DEFAULT_SETTINGS, PLAYER_COLORS, type GameSettings, type LobbyMessage } from "@angle-mort/protocol";
import { signalsPerFrequency } from "@angle-mort/engine";
import { useI18n } from "../i18n";
import { ICONS, Icon } from "./Icons";
import { AVATARS, Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
import { SettingsDialog, settingsSummary } from "./Settings";
import { SoundButton } from "./SoundControl";

export function Lobby({
  lobby,
  me,
  onAddBot,
  onRemoveBot,
  onStart,
  onLeave,
  onProfile,
  onSettings,
}: {
  lobby: LobbyMessage;
  me: string;
  onAddBot: (level: "facile" | "normal") => void;
  onRemoveBot: (id: string) => void;
  onStart: () => void;
  onLeave: () => void;
  onProfile: (p: { avatar?: number; color?: string }) => void;
  onSettings: (s: Partial<GameSettings>) => void;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [picking, setPicking] = useState(false);
  /** Réglages ouverts : "view" pour consulter ou modifier, "start" juste avant de lancer. */
  const [settingsOpen, setSettingsOpen] = useState<"none" | "view" | "start">("none");
  const settings = lobby.settings ?? DEFAULT_SETTINGS;
  const mine = lobby.players.find((p) => p.id === me);
  const isHost = lobby.hostId === me;
  const n = lobby.players.length;
  const link = `${location.origin}/?salon=${lobby.code}`;

  const share = async () => {
    const shareData = { title: "Angle Mort", url: link };
    if (navigator.share) {
      await navigator.share(shareData).catch(() => undefined);
      return;
    }
    try {
      // Le presse-papiers n'existe que sur une origine sécurisée (https ou localhost).
      if (!navigator.clipboard) throw new Error("clipboard");
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t("lobby.share"), link);
    }
  };

  return (
    <main className="screen lobby">
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label={t("lobby.leave")} onClick={onLeave}>
          <Icon d={ICONS.back} />
        </button>
        <h1 className="topbar-title">{t("lobby.title")}</h1>
        <SoundButton />
      </header>
      <div className="lobby-body">
        <section className="card code-card">
          <div>
            <div className="label-caps">{t("lobby.code")}</div>
            <div className="room-code">{lobby.code}</div>
          </div>
          <button type="button" className="btn btn-soft" onClick={share}>
            <Icon d={ICONS.share} size={18} />
            {copied ? t("lobby.copied") : t("lobby.share")}
          </button>
        </section>
        <section>
          <div className="row-between">
            <h2 className="h2">{t("lobby.players")}</h2>
            <span className="muted small">
              {n} / 8 · {t("lobby.signals", { n: n >= 2 ? signalsPerFrequency(n) * 4 : 48 })}
            </span>
          </div>
          <ul className="player-list">
            {lobby.players.map((p) => (
              <li key={p.id} className="player-row">
                {p.id === me ? (
                  <button type="button" className="avatar-btn" aria-label={t("lobby.editLook")} onClick={() => setPicking(true)}>
                    <Avatar avatar={p.avatar} color={p.color} size={36} />
                    <span className="avatar-edit" aria-hidden="true">
                      <Icon d={ICONS.edit} size={10} />
                    </span>
                  </button>
                ) : (
                  <Avatar avatar={p.avatar} color={p.color} size={36} />
                )}
                <span className="grow">
                  <span className="player-name">
                    {p.name}
                    {p.id === me && <span className="muted"> · {t("lobby.you")}</span>}
                  </span>
                  <span className="muted small">
                    {p.isBot ? t("lobby.bot", { level: t(`bot.${p.botLevel ?? "normal"}`) }) : p.id === lobby.hostId ? t("lobby.host") : !p.connected ? t("lobby.offline") : ""}
                  </span>
                </span>
                {isHost && p.isBot && (
                  <button type="button" className="btn-text" onClick={() => onRemoveBot(p.id)}>
                    {t("lobby.remove")}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {isHost && n < 8 && (
            <div className="bot-row">
              <button type="button" className="btn btn-dashed" onClick={() => onAddBot("facile")}>
                {t("lobby.addBot", { level: t("bot.facile") })}
              </button>
              <button type="button" className="btn btn-dashed" onClick={() => onAddBot("normal")}>
                {t("lobby.addBot", { level: t("bot.normal") })}
              </button>
            </div>
          )}
        </section>
        <section className="card settings-card">
          <div className="grow">
            <strong className="block">{t("set.title")}</strong>
            <span className="muted small">{settingsSummary(t, settings)}</span>
          </div>
          <button type="button" className="btn btn-soft" onClick={() => setSettingsOpen("view")}>
            {isHost ? t("set.edit") : t("set.view")}
          </button>
        </section>
      </div>
      {picking && mine && (
        <Dialog title={t("look.title")} onClose={() => setPicking(false)}>
          <div className="avatar-grid" role="radiogroup" aria-label={t("look.title")}>
            {AVATARS.map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={mine.avatar === a}
                className={`avatar-choice${mine.avatar === a ? " is-on" : ""}`}
                onClick={() => onProfile({ avatar: a })}
              >
                <Avatar avatar={a} color={mine.color} size={44} />
              </button>
            ))}
          </div>
          <div className="label-caps">{t("look.color")}</div>
          <div className="color-row" role="radiogroup" aria-label={t("look.color")}>
            {PLAYER_COLORS.map((c) => {
              const taken = lobby.players.some((p) => p.id !== me && p.color === c);
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={mine.color === c}
                  aria-label={taken ? `${c} (${t("look.taken")})` : c}
                  disabled={taken}
                  className={`color-choice${mine.color === c ? " is-on" : ""}`}
                  style={{ background: c }}
                  onClick={() => onProfile({ color: c })}
                />
              );
            })}
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setPicking(false)}>
            {t("look.done")}
          </button>
        </Dialog>
      )}
      {settingsOpen !== "none" && (
        <SettingsDialog
          settings={settings}
          editable={isHost}
          onChange={onSettings}
          onClose={() => setSettingsOpen("none")}
          onStart={
            settingsOpen === "start" && isHost
              ? () => {
                  setSettingsOpen("none");
                  onStart();
                }
              : undefined
          }
        />
      )}
      <footer className="footer">
        {isHost ? (
          <button type="button" className="btn btn-primary" disabled={n < 2} onClick={() => setSettingsOpen("start")}>
            {t("lobby.start")}
          </button>
        ) : (
          <p className="muted center">{t("lobby.waitHost")}</p>
        )}
      </footer>
    </main>
  );
}
