import { useEffect, useRef, useState } from "react";
import { Globe, ChevronDown, Check } from "lucide-react";
import { C, font, FlagIcon } from "../../ui.jsx";
import { useI18n, LANGS } from "../../i18n.jsx";

/**
 * Language switcher for the screens before the app shell (login / sign-up,
 * email verification, onboarding), where the account menu's picker isn't
 * available. The game opens in English; the choice is remembered (fl_lang).
 */
export function LanguagePicker({ className = "" }) {
  const { t, lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = LANGS.find((l) => l.code === lang) || LANGS[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("menu.language")}
        className="inline-flex items-center gap-2 rounded-full pl-2.5 pr-2 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors hover:bg-white/15"
        style={{ background: "rgba(11,20,32,0.55)", border: "1px solid rgba(255,255,255,0.16)", color: C.chalk, backdropFilter: "blur(8px)", ...font }}
      >
        <Globe size={14} color={C.mist} />
        <FlagIcon nationality={current.flag.toUpperCase()} size={14} />
        <span>{current.code}</span>
        <ChevronDown size={14} color={C.mist} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-48 rounded-xl overflow-hidden z-50 py-1"
          style={{ background: C.ink, border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 14px 30px rgba(0,0,0,0.45)" }}
        >
          {LANGS.map((l) => {
            const on = l.code === lang;
            return (
              <button
                key={l.code}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                onClick={() => { setLang(l.code); setOpen(false); }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-sm font-semibold text-left transition-colors hover:bg-white/5"
                style={{ color: on ? C.amber : C.chalk, ...font }}
              >
                <FlagIcon nationality={l.flag.toUpperCase()} size={14} />
                <span className="flex-1">{l.label}</span>
                {on && <Check size={14} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
