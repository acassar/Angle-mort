import type { LobbyMessage, ViewMessage } from "@angle-mort/protocol";
import { useI18n } from "../i18n";
import { HiddenTile } from "./Tiles";
import { Avatar } from "./Avatar";

export function Results({ msg, lobby, onAgain, onLeave }: { msg: ViewMessage; lobby: LobbyMessage; onAgain: () => void; onLeave: () => void }) {
  const { t } = useI18n();
  const view = msg.view;
  const players = new Map(lobby.players.map((p) => [p.id, p]));
  const names = new Map(lobby.players.map((p) => [p.id, p.name]));
  const ranking = msg.ranking ?? [];
  const winner = ranking[0];
  const isHost = lobby.hostId === view.me;
  return (
    <main className="screen results">
      <div className="results-body">
        <div className="kicker center">{t("end.title")}</div>
        <h1 className="results-title">{winner && t("end.won", { name: names.get(winner.id) ?? "?" })}</h1>
        <div>
          <p className="muted center small">{t("end.yourCode")}</p>
          <div className="my-tiles">
            {view.myBeacons.map((b) => (
              <HiddenTile key={b.position} freq={b.freq} position={b.position} n={b.n} />
            ))}
          </div>
        </div>
        <ol className="ranking">
          {ranking.map((r) => (
            <li key={r.id} className={r.id === view.me ? "is-me" : ""}>
              <span className={`place ${r.place <= 3 ? "accent" : "muted"}`}>{r.place === 1 ? t("end.placeFirst") : t("end.place", { n: r.place })}</span>
              {players.get(r.id) && <Avatar avatar={players.get(r.id)!.avatar} color={players.get(r.id)!.color} size={28} />}
              <span className="grow">{names.get(r.id) ?? "?"}</span>
              <span className="muted">
                {r.decodedAtRound !== null ? t("end.decodedAt", { n: r.decodedAtRound }) : r.eliminated ? t("end.eliminated") : r.announced ? t("end.correct", { n: r.correct }) : t("end.notDecoded")}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <footer className="footer">
        {isHost ? (
          <button type="button" className="btn btn-primary" onClick={onAgain}>
            {t("end.again")}
          </button>
        ) : (
          <p className="muted center">{t("end.waitHost")}</p>
        )}
        <button type="button" className="btn btn-ghost" onClick={onLeave}>
          {t("lobby.leave")}
        </button>
      </footer>
    </main>
  );
}
