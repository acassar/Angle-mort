import { useEffect, useRef } from "react";
import { useConnection } from "./net";
import { useI18n } from "./i18n";
import { Home } from "./components/Home";
import { Lobby } from "./components/Lobby";
import { Game, clearMarks } from "./components/Game";
import { Toasts } from "./components/Toasts";
import { sound } from "./audio/sound";

export function App() {
  const c = useConnection();
  const { t, lang } = useI18n();
  const initialCode = new URLSearchParams(location.search).get("salon") ?? "";

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  // Une fois dans un salon, l'URL partageable reflète son code ; on ne l'efface qu'en quittant un salon.
  const hadLobby = useRef(false);
  useEffect(() => {
    const url = new URL(location.href);
    if (c.lobby) {
      url.searchParams.set("salon", c.lobby.code);
      hadLobby.current = true;
    } else if (hadLobby.current) {
      url.searchParams.delete("salon");
      hadLobby.current = false;
    } else return;
    history.replaceState(null, "", url);
  }, [c.lobby?.code]);

  // Musique d'ambiance dès qu'on est à une table (salon, partie, résultats) ; silence sur l'accueil.
  const atTable = Boolean(c.lobby && c.me);
  useEffect(() => sound.setMusic(atTable), [atTable]);

  // De retour au salon, les ratures de la partie précédente ne servent plus.
  useEffect(() => {
    if (c.lobby?.status === "lobby") clearMarks(c.lobby.code);
  }, [c.lobby?.status, c.lobby?.code]);

  let screen;
  if (c.lobby && c.me && c.game && c.lobby.status !== "lobby") {
    screen = (
      <Game
        msg={c.game}
        lobby={c.lobby}
        lastAnswer={c.lastAnswer}
        onAction={c.send.action}
        onVote={c.send.vote}
        onAnnounce={c.send.announce}
        onTour={c.send.tour}
        onReady={c.send.ready}
        onDismissAnswer={c.dismissAnswer}
        onBackToLobby={c.send.backToLobby}
        onLeave={c.leave}
      />
    );
  } else if (c.lobby && c.me) {
    screen = <Lobby lobby={c.lobby} me={c.me} onAddBot={c.send.addBot} onRemoveBot={c.send.removeBot} onStart={c.send.start} onLeave={c.leave} onProfile={c.send.profile} onSettings={c.send.settings} />;
  } else {
    screen = <Home busy={c.status === "connecting"} initialCode={initialCode} onCreate={c.create} onJoin={c.join} />;
  }

  return (
    <>
      {screen}
      {c.status === "reconnecting" && <div className="banner">{t("conn.lost")}</div>}
      <Toasts notices={c.notices} lobby={c.lobby} onDismiss={c.dismissNotice} />
    </>
  );
}
