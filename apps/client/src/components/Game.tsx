import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { autoStruck, beaconHints, commonKnowledge, type Action, type Guess, type PlayerView, type RoundResolution, type Signal } from "@angle-mort/engine";
import { allowsAutoHelp, showsHints, type LobbyMessage } from "@angle-mort/protocol";
import type { GameMessage } from "../net";
import { useI18n } from "../i18n";
import { answerText } from "../format";
import type { Answer } from "@angle-mort/engine";
import { Dialog } from "./Dialog";
import { ICONS, Icon } from "./Icons";
import { BeaconMarks, HiddenTile, Tile } from "./Tiles";
import { NotebookPanel } from "./Notebook";
import { CodeHint } from "./Hint";
import { DecodeDialog } from "./Decode";
import { Results } from "./Results";
import { Coach, TUTO_KEY } from "./Coach";
import { Avatar } from "./Avatar";
import { SoundDialog } from "./SoundControl";
import { useGameSounds } from "../audio/useGameSounds";
import { situatedByGap } from "../situated";
import { RadarBox } from "./Radar";

/** Vrai tant que la requête média correspond (mise en page ordinateur, par exemple). */
export function useMedia(query: string): boolean {
  const get = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  const [match, setMatch] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function useHelp(): [boolean, (v: boolean) => void] {
  const [help, setHelp] = useState(() => localStorage.getItem("help") !== "off");
  return [help, (v) => (localStorage.setItem("help", v ? "on" : "off"), setHelp(v))];
}

const MARKS_KEY = "angle-mort:marks:";

/** Durée de la phase de confirmation annoncée par le serveur (barre du chrono). */
const CONFIRM_MS = 3_000;

/** Numéros rayés à la main dans le carnet, gardés le temps de la partie (rechargement compris). */
export function useMarks(code: string): [Set<number>, (n: number) => void] {
  const key = MARKS_KEY + code;
  const [marks, setMarks] = useState<Set<number>>(() => {
    try {
      const list = JSON.parse(sessionStorage.getItem(key) ?? "[]") as unknown;
      return new Set(Array.isArray(list) ? list.filter((n): n is number => typeof n === "number") : []);
    } catch {
      return new Set();
    }
  });
  const toggle = (n: number) =>
    setMarks((prev) => {
      const next = new Set(prev);
      if (!next.delete(n)) next.add(n);
      sessionStorage.setItem(key, JSON.stringify([...next]));
      return next;
    });
  return [marks, toggle];
}

/** Une nouvelle partie repart d'un carnet vierge. */
export function clearMarks(code: string): void {
  sessionStorage.removeItem(MARKS_KEY + code);
}

export function Game({
  msg,
  lobby,
  lastAnswer,
  onAction,
  onAnnounce,
  onTour,
  onReady,
  onDismissAnswer,
  onBackToLobby,
  onLeave,
}: {
  msg: GameMessage;
  lobby: LobbyMessage;
  lastAnswer: Answer | null;
  onAction: (a: Action) => void;
  onAnnounce: (g: Guess) => void;
  onTour: (active: boolean) => void;
  onReady: () => void;
  onDismissAnswer: () => void;
  onBackToLobby: () => void;
  onLeave: () => void;
}) {
  const { t } = useI18n();
  const view = msg.view;
  const [helpPref, setHelp] = useHelp();
  const difficulty = lobby.settings?.difficulty ?? "facile";
  const helpAllowed = allowsAutoHelp(difficulty);
  // En difficile, aucun indice : ni sous mes balises, ni sous les codes adverses, ni pour préremplir l'annonce.
  const hintsOn = showsHints(difficulty);
  const help = helpAllowed && helpPref;
  const [marks, toggleMark] = useMarks(lobby.code);
  const [signal, setSignal] = useState<number | null>(null);
  const [beacon, setBeacon] = useState<number | null>(null);
  const [panel, setPanel] = useState<"none" | "notebook" | "decode" | "menu" | "sound">("none");
  const [tour, setTour] = useState(() => !localStorage.getItem(TUTO_KEY));
  // L'étape vit ici : ouvrir un panneau masque la visite sans la faire repartir de zéro.
  const [tourStep, setTourStep] = useState(0);
  const now = useNow(view.status !== "ended");
  useGameSounds(msg);
  const names = useMemo(() => new Map(lobby.players.map((p) => [p.id, p])), [lobby]);
  // L'aide automatique ne fait que rayer la grille. Les indices des balises partent de la grille rayée
  // (à la main ou automatiquement, jamais de la vérité) et appliquent toujours mes réponses.
  const auto = useMemo(() => (help && view.status !== "ended" ? autoStruck(view) : new Set<number>()), [view, help]);
  const myHints = useMemo(() => {
    const struck = new Set([...auto, ...marks]);
    return beaconHints(
      view.myBeacons.map((b) => b.freq),
      view.signals,
      struck,
      view.myAnswers,
    );
  }, [view, auto, marks]);
  // Adversaires : ce que chacun peut savoir de son code d'après ce que nous voyons tous les deux.
  const oppHints = useMemo(
    () =>
      new Map(
        view.players
          .filter((p) => p.id !== view.me && p.code)
          .map((p) => [p.id, beaconHints(p.code!.map((n) => view.signals[n]!.freq), view.signals, commonKnowledge(view, p.id))] as const),
      ),
    [view],
  );
  const me = view.players.find((p) => p.id === view.me)!;
  const acted = me.hasActed;
  const revealing = msg.revealing;
  const preparing = msg.preparing ?? null;
  const iAmReady = preparing?.ready.includes(view.me) ?? false;

  // Pendant une roulette, les réponses attendent la fin de l'animation : elles trahiraient qui a gagné.
  const [rouletteDone, setRouletteDone] = useState<RoundResolution | null>(null);
  // Même objet tant que c'est la même manche : une vue renvoyée pendant la révélation ne relance pas la roulette.
  const resolutionRef = useRef<RoundResolution | null>(null);
  const incoming = msg.resolution ?? null;
  if (incoming?.round !== resolutionRef.current?.round || (incoming === null) !== (resolutionRef.current === null)) resolutionRef.current = incoming;
  const resolution = resolutionRef.current;
  const held = revealing && resolution !== null && resolution.claims.some((c) => c.rivals.length > 1) && rouletteDone !== resolution;

  // Réponse de Situer : pas de fenêtre, le signal vient se ranger dans ma file jusqu'à la manche suivante.
  const [placed, setPlaced] = useState<{ signal: number; below: number; round: number } | null>(null);
  const onDismissRef = useRef(onDismissAnswer);
  onDismissRef.current = onDismissAnswer;
  useEffect(() => {
    if (lastAnswer?.kind !== "situer" || held) return;
    setPlaced({ signal: lastAnswer.signal, below: lastAnswer.below, round: view.round });
    onDismissRef.current();
  }, [lastAnswer, held]);
  useEffect(() => {
    if (placed && (view.round !== placed.round || view.status !== "playing")) setPlaced(null);
  }, [view.round, view.status, placed]);

  // Sur ordinateur, chaque signal situé reste à sa place entre mes balises jusqu'à la fin de la partie.
  const desktop = useMedia("(min-width: 1024px)");
  // La réponse de la manche arrive avant la vue qui la contient : on l'ajoute tant qu'elle est affichée.
  const situated = useMemo(
    () => situatedByGap(placed ? [...view.myAnswers, { kind: "situer", ...placed }] : view.myAnswers, view.myBeacons.length),
    [view.myAnswers, view.myBeacons.length, placed],
  );
  // En difficile, la trace reste aussi sur mobile : c'est tout ce qu'il reste pour raisonner.
  const keepTrail = desktop || !hintsOn;
  const hasSituated = keepTrail && situated.some((g) => g.length > 0);

  // Le signal glisse depuis le radar jusqu'à sa place.
  const placedRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = placedRef.current;
    if (!placed || !el || typeof el.animate !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const from = document.querySelector(`.radar-tiles [data-signal="${placed.signal}"]`)?.getBoundingClientRect();
    const to = el.getBoundingClientRect();
    const start = from
      ? `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.top + from.height / 2 - (to.top + to.height / 2)}px)`
      : "translateY(-24px)";
    el.animate([{ transform: start, opacity: from ? 1 : 0 }, { transform: "none", opacity: 1 }], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" });
  }, [placed]);

  // Le serveur suspend le chrono de la table tant que la visite guidée est ouverte.
  // (référence stable : la fonction reçue change à chaque rendu).
  const onTourRef = useRef(onTour);
  onTourRef.current = onTour;
  useEffect(() => {
    if (!tour) return;
    onTourRef.current(true);
    return () => onTourRef.current(false);
  }, [tour]);

  // Nouvelle manche : on oublie la sélection.
  useEffect(() => {
    setSignal(null);
    setBeacon(null);
  }, [view.round, view.status]);
  // Mon choix en cours (réservé sur le radar) reste sélectionné : on peut le modifier jusqu'à la clôture.
  const myAction = view.myAction;
  useEffect(() => {
    if (!myAction) return;
    setSignal(myAction.kind === "echo" ? null : myAction.signal);
    setBeacon(myAction.kind === "situer" ? null : myAction.beacon);
  }, [myAction?.kind, myAction && "signal" in myAction ? myAction.signal : null, myAction && "beacon" in myAction ? myAction.beacon : null]);
  useEffect(() => {
    if (signal !== null && !view.radar.includes(signal)) setSignal(null);
  }, [view.radar, signal]);

  if (view.status === "ended") {
    return <Results msg={msg} lobby={lobby} onAgain={onBackToLobby} onLeave={onLeave} />;
  }

  const paused = msg.pausedMs !== null && msg.pausedMs !== undefined;
  // Sans limite de temps : ni chrono ni barre, la manche attend que tout le monde ait choisi.
  const unlimited = !paused && msg.remainingMs === null && !revealing;
  // Compté depuis la réception, sur l'horloge locale : insensible au décalage d'horloge avec le serveur.
  const remaining = paused ? msg.pausedMs! : msg.remainingMs !== null ? Math.max(0, msg.remainingMs - (now - msg.receivedAt)) : 0;
  const total = (preparing ? (lobby.prepSeconds ?? 0) : view.status === "final" ? lobby.finalSeconds : lobby.roundSeconds) * 1000;
  // Phase de confirmation : tout le monde a choisi ; un nouveau choix part tout de suite et la relance.
  const confirmLeft = msg.confirmingMs !== null && msg.confirmingMs !== undefined && !revealing ? Math.max(0, msg.confirmingMs - (now - msg.receivedAt)) : null;
  const confirming = confirmLeft !== null && view.canAct && myAction !== null;
  const pct = confirmLeft !== null ? Math.min(100, (confirmLeft / CONFIRM_MS) * 100) : unlimited ? 100 : Math.min(100, (remaining / total) * 100);
  const secs = Math.ceil(remaining / 1000);
  const timer =
    confirmLeft !== null ? t("game.confirming", { n: Math.ceil(confirmLeft / 1000) }) : unlimited ? t("game.noLimit") : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const others = view.players.filter((p) => p.id !== view.me);
  const actedCount = view.players.filter((p) => p.hasActed).length;
  const activeCount = view.players.filter((p) => !p.eliminated && p.decodedAtRound === null && !p.jammed).length;
  // Tant que la manche n'est pas close, on peut changer d'action : la nouvelle remplace l'ancienne.
  const canPick = view.canAct && !revealing && !preparing;
  const humans = preparing?.waitingFor.length ?? 0;
  const readyHumans = preparing ? preparing.waitingFor.filter((id) => preparing.ready.includes(id)).length : 0;

  const send = (a: Action) => onAction(a);
  const isMine = (kind: Action["kind"]) => myAction?.kind === kind;

  // Ce qui s'affiche dans l'intervalle `below` de ma file : sur mobile, seulement le signal de la manche ;
  // sur ordinateur, tous ceux que j'ai situés, le dernier en surbrillance.
  const gap = (below: number) => {
    if (!keepTrail) return placed?.below === below ? <PlacedSignal ref={placedRef} signal={view.signals[placed.signal]!} /> : null;
    const list = situated[below] ?? [];
    if (list.length === 0) return null;
    return (
      <div className="situated-gap" aria-label={t("game.situatedHere")}>
        {list.map((n) =>
          placed?.signal === n ? (
            <div key={n} className="situated-signal" ref={placedRef}>
              <Tile signal={view.signals[n]!} size="s" selected />
            </div>
          ) : (
            <div key={n} className="situated-signal">
              <Tile signal={view.signals[n]!} size="s" />
            </div>
          ),
        )}
      </div>
    );
  };

  let status: string;
  if (preparing) status = iAmReady ? t("game.readyWait", { n: readyHumans, total: humans }) : t("game.prepHint");
  else if (placed) status = answerText(t, { kind: "situer", ...placed });
  else if (revealing) status = t("game.revealing");
  else if (me.decodedAtRound !== null) status = t("game.decoded");
  else if (me.eliminated) status = t("game.eliminated");
  else if (view.status === "final") status = view.canAnnounce ? t("game.finalHint") : t("game.finalDone");
  else if (me.jammed) status = t("game.jammed");
  else if (confirming) status = t("game.confirmHint");
  else if (acted && myAction) status = t("game.sent", { action: t(`game.${myAction.kind}`), n: actedCount, total: activeCount });
  else if (signal === null && beacon === null) status = t("game.pickSignal");
  else if (beacon === null) status = t("game.pickAction");
  else if (signal === null) status = t("game.pickEcho");
  else status = t("game.pickCompare");

  return (
    <main className="screen game">
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label={t("game.menuLeave")} onClick={() => setPanel("menu")}>
          <Icon d={ICONS.exit} />
        </button>
        <div className="timer">
          <div className="timer-label">
            {preparing ? t("game.prep") : view.status === "final" ? t("game.final") : t("game.round", { n: view.round, max: view.config.maxRounds })} ·{" "}
            <span className="accent">{timer}</span>
            {paused && <span className="timer-paused"> · {t("game.paused")}</span>}
          </div>
          <div className="timer-track" aria-hidden="true">
            <div className="timer-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <button type="button" className="icon-btn nb-toggle" aria-label={t("game.notebook")} onClick={() => setPanel("notebook")}>
          <Icon d={ICONS.book} />
        </button>
      </header>

      <div className="game-layout">
        <section className="opponents" aria-label={t("lobby.players")}>
          {others.map((p) => {
            const info = names.get(p.id);
            const badge = p.decodedAtRound !== null ? ["ok", t("game.statusDecoded")] : p.eliminated ? ["out", t("game.statusOut")] : p.jammed ? ["warn", t("game.statusJammed")] : p.hasActed ? ["ok", t("game.played")] : ["", t("game.thinking")];
            return (
              <div key={p.id} className={`opp-card${p.decodedAtRound !== null ? " is-decoded" : p.eliminated ? " is-out" : p.hasActed ? " is-acted" : ""}`}>
                <div className="opp-head">
                  <Avatar avatar={info?.avatar ?? 0} color={info?.color ?? "#888"} size={22} />
                  <span className="opp-name">{info?.name ?? "?"}</span>
                  {view.status === "playing" && <span className={`badge ${badge[0]}`}>{badge[1]}</span>}
                </div>
                <div className="opp-tiles">
                  {(p.code ?? []).map((n, i) => {
                    const h = oppHints.get(p.id)?.[i];
                    return (
                      <div key={n} className="opp-tile">
                        <Tile signal={view.signals[n]!} size="s" />
                        {hintsOn && h && p.decodedAtRound === null && !p.eliminated && <CodeHint hint={h} size="s" />}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>

        <div className="center-col">
          <RadarBox
            view={view}
            names={names}
            selected={signal}
            onPick={
              !canPick
                ? undefined
                : confirming && myAction.kind !== "echo"
                  ? (n) => n !== myAction.signal && send({ ...myAction, signal: n })
                  : (n) => setSignal(signal === n ? null : n)
            }
            resolution={resolution}
            onRouletteDone={setRouletteDone}
          />

          <section className="my-code">
            <div className="row-between">
              <h2 className="h3">{t("game.myCode")}</h2>
              <span className="muted small">{t("game.echoHint", { n: me.echoLeft })}</span>
            </div>
            <div className={`my-tiles${placed ? " has-placed" : ""}${hasSituated ? " has-situated" : ""}`}>
              {view.myBeacons.map((b) => (
                <Fragment key={b.position}>
                  {gap(b.position)}
                  <HiddenTile
                    freq={b.freq}
                    position={b.position}
                    n={b.n}
                    hint={hintsOn ? myHints[b.position] : undefined}
                    marks={hintsOn ? undefined : <BeaconMarks answers={view.myAnswers} position={b.position} signals={view.signals} />}
                    selected={beacon === b.position}
                    onClick={
                      !canPick
                        ? undefined
                        : confirming && myAction.kind !== "situer"
                          ? () => b.position !== myAction.beacon && send({ ...myAction, beacon: b.position })
                          : () => setBeacon(beacon === b.position ? null : b.position)
                    }
                  />
                </Fragment>
              ))}
              {gap(view.myBeacons.length)}
            </div>
          </section>

          <footer className="actions">
            <p className="status-line" role="status">
              {status}
            </p>
            {preparing ? (
              <button type="button" className="btn btn-primary ready-btn" disabled={iAmReady} onClick={onReady}>
                {t("game.ready")}
              </button>
            ) : view.status === "playing" && (
              <div className="action-row">
                <button type="button" className={`action-btn${isMine("situer") ? " is-chosen" : ""}`} disabled={!canPick || signal === null} onClick={() => send({ kind: "situer", signal: signal! })}>
                  <Icon d={ICONS.situer} size={18} />
                  <span className="action-name">{t("game.situer")}</span>
                  <span className="action-hint">{t("game.situerHint")}</span>
                </button>
                <button
                  type="button"
                  className={`action-btn${isMine("comparer") ? " is-chosen" : ""}`}
                  disabled={!canPick || signal === null || beacon === null}
                  onClick={() => send({ kind: "comparer", signal: signal!, beacon: beacon! })}
                >
                  <Icon d={ICONS.comparer} size={18} />
                  <span className="action-name">{t("game.comparer")}</span>
                  <span className="action-hint">{t("game.comparerHint")}</span>
                </button>
                <button type="button" className={`action-btn${isMine("echo") ? " is-chosen" : ""}`} disabled={!canPick || beacon === null || me.echoLeft <= 0} onClick={() => send({ kind: "echo", beacon: beacon! })}>
                  <Icon d={ICONS.echo} size={18} />
                  <span className="action-name">{t("game.echo")}</span>
                  <span className="action-hint">{t("game.echoHint", { n: me.echoLeft })}</span>
                </button>
              </div>
            )}
            <button type="button" className="btn btn-warn decode-btn" disabled={!view.canAnnounce || revealing || preparing !== null} onClick={() => setPanel("decode")}>
              {t("game.decode")}
            </button>
          </footer>
        </div>

        <aside className="side-notebook">
          <NotebookPanel view={view} help={help} helpAllowed={helpAllowed} onHelp={setHelp} auto={auto} marks={marks} onMark={toggleMark} hints={hintsOn ? myHints : null} />
        </aside>
      </div>

      {panel === "notebook" && (
        <Dialog title={t("nb.title")} onClose={() => setPanel("none")}>
          <NotebookPanel view={view} help={help} helpAllowed={helpAllowed} onHelp={setHelp} auto={auto} marks={marks} onMark={toggleMark} hints={hintsOn ? myHints : null} />
          <button type="button" className="btn btn-ghost" onClick={() => setPanel("none")}>
            {t("nb.back")}
          </button>
        </Dialog>
      )}
      {panel === "decode" && (
        <DecodeDialog
          view={view}
          prefill={myHints.map((h) => (hintsOn && h.candidates.length === 1 ? h.candidates[0]! : null))}
          onSubmit={(g) => {
            onAnnounce(g);
            setPanel("none");
          }}
          onClose={() => setPanel("none")}
        />
      )}
      {panel === "menu" && (
        <Dialog title={t("game.menuLeave")} onClose={() => setPanel("none")}>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => {
              setPanel("none");
              setTourStep(0);
              setTour(true);
            }}
          >
            {t("tuto.replay")}
          </button>
          <button type="button" className="btn btn-soft" onClick={() => setPanel("sound")}>
            {t("sound.title")}
          </button>
          <button type="button" className="btn btn-warn" onClick={onLeave}>
            {t("lobby.leave")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setPanel("none")}>
            {t("decode.cancel")}
          </button>
        </Dialog>
      )}
      {panel === "sound" && <SoundDialog onClose={() => setPanel("none")} />}
      {tour && panel === "none" && <Coach step={tourStep} onStep={setTourStep} onDone={() => setTour(false)} />}
      {lastAnswer && lastAnswer.kind !== "situer" && !held && panel === "none" && !tour && <AnswerSheet answer={lastAnswer} view={view} onClose={onDismissAnswer} />}
    </main>
  );
}

function PlacedSignal({ signal, ref }: { signal: Signal; ref: Ref<HTMLDivElement> }) {
  return (
    <div className="placed-signal" ref={ref}>
      <Tile signal={signal} size="m" selected />
    </div>
  );
}

function AnswerSheet({ answer, view, onClose }: { answer: Answer; view: PlayerView; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Dialog kicker={t(`answer.title.${answer.kind}`)} title={answerText(t, answer)} onClose={onClose}>
      {answer.kind !== "echo" && (
        <div className="answer-signal">
          <Tile signal={view.signals[answer.signal]!} size="l" selected />
        </div>
      )}
      <button type="button" className="btn btn-primary" onClick={onClose}>
        {t("answer.close")}
      </button>
    </Dialog>
  );
}
