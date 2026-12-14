import { useEffect } from "react";
import type { LobbyMessage } from "@angle-mort/protocol";
import type { Notice } from "../net";
import { useI18n, type MessageKey } from "../i18n";
import { errorKey } from "../format";
import { DICTS } from "../i18n";

export function Toasts({ notices, lobby, onDismiss }: { notices: Notice[]; lobby: LobbyMessage | null; onDismiss: (id: number) => void }) {
  const { t } = useI18n();
  useEffect(() => {
    const timers = notices.map((n) => setTimeout(() => onDismiss(n.id), 4000));
    return () => timers.forEach(clearTimeout);
  }, [notices, onDismiss]);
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
  return (
    <div className="toasts" aria-live="polite">
      {notices.map((n) => (
        <button key={n.id} type="button" className={`toast toast-${n.kind}`} onClick={() => onDismiss(n.id)}>
          {text(n)}
        </button>
      ))}
    </div>
  );
}
