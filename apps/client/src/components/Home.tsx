import { useState, type FormEvent } from "react";
import { LANGS, useI18n, type Lang } from "../i18n";
import { RadarLogo } from "./Icons";
import { RulesDialog } from "./Rules";
import { SoundButton } from "./SoundControl";

const LANG_LABEL: Record<Lang, string> = { fr: "Français", en: "English", de: "Deutsch" };

export function Home({
  busy,
  initialCode,
  onCreate,
  onJoin,
}: {
  busy: boolean;
  initialCode: string;
  onCreate: (name: string) => void;
  onJoin: (code: string, name: string) => void;
}) {
  const { t, lang, setLang } = useI18n();
  const [name, setName] = useState(() => localStorage.getItem("name") ?? "");
  const [code, setCode] = useState(initialCode);
  const [rules, setRules] = useState(false);
  const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, "");

  const remember = () => localStorage.setItem("name", name.trim());
  const join = (e: FormEvent) => {
    e.preventDefault();
    if (cleanCode.length < 6) return;
    remember();
    onJoin(cleanCode, name.trim());
  };

  return (
    <main className="screen home">
      <div className="home-top">
        <label className="lang-select">
          <span className="sr-only">{t("home.language")}</span>
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {LANG_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
        <SoundButton />
      </div>
      <div className="home-hero">
        <RadarLogo />
        <h1>Angle Mort</h1>
        <p className="muted">{t("app.tagline")}</p>
      </div>
      <div className="home-form">
        <label className="field">
          <span>{t("home.name")}</span>
          <input value={name} maxLength={16} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => {
            remember();
            onCreate(name.trim());
          }}
        >
          {t("home.create")}
        </button>
        <form className="join-row" onSubmit={join}>
          <label className="field grow">
            <span className="sr-only">{t("home.code")}</span>
            <input
              value={code}
              placeholder={t("home.code")}
              maxLength={7}
              autoCapitalize="characters"
              className="code-input"
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-ghost" disabled={busy || cleanCode.length < 6}>
            {t("home.join")}
          </button>
        </form>
        <button type="button" className="btn btn-link" onClick={() => setRules(true)}>
          {t("home.rules")}
        </button>
      </div>
      {rules && <RulesDialog onClose={() => setRules(false)} />}
    </main>
  );
}
