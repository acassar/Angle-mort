import { useEffect, useRef } from "react";
import type { LobbyMessage } from "@angle-mort/protocol";
import type { Notice } from "../net";
import { useI18n, type MessageKey } from "../i18n";
import { errorKey } from "../format";
import { DICTS } from "../i18n";

/** Chaque notification a son propre minuteur, posé une seule fois à son apparition. */
function Toast({ id, kind, text, onDismiss }: { id: number; kind: string; text: string; onDismiss: (id: number) => void }) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => {
    const timer = setTimeout(() => dismiss.current(id), 4000);
    return () => clearTimeout(timer);
  }, [id]);
  return (
    <button type="button" className={`toast toast-${kind}`} onClick={() => onDismiss(id)}>
      {text}
    </button>
  );
}

export function Toasts({ notices, lobby, onDismiss }: { notices: Notice[]; lobby: LobbyMessage | null; onDismiss: (id: number) => void }) {
  const { t } = useI18n();
  const name = (id: string) => lobby?.players.find((p) => p.id === id)?.name ?? "?";
  const text = (n: Notice): string => {
    switch (n.kind) {
      case "error": {
        const key = errorKey(n.code);
        return key in DICTS.fr ? t(key as MessageKey) : t("error.unknown");
      }
      case "event":
        return t(n.event.decoded ? "event.decoded" : n.event.eliminated ? "event.out" : "event.miss", { name: name(n.event.playerId) });
      case "result":
        return t(n.result.eliminated ? "result.out" : "result.miss", { n: n.result.correct });
    }
  };
  // Sur l'écran de fin, le classement dit déjà qui a décodé : on ne garde que les erreurs, qui sinon masqueraient le titre.
  const shown = lobby?.status === "ended" ? notices.filter((n) => n.kind === "error") : notices;
  return (
    <div className="toasts" aria-live="polite">
      {shown.map((n) => (
        <Toast key={n.id} id={n.id} kind={n.kind} text={text(n)} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
