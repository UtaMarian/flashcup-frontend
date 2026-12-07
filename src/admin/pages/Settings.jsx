import React, { useEffect, useMemo, useState } from "react";
import { RiMailSendLine, RiSaveLine, RiArrowGoBackLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { NumberField } from "@/components/base/number-field/number-field";
import { SwitchCard } from "@/components/base/switch/switch-card";
import { toast } from "@/components/base/toast/toast";
import { cx } from "@/utils/cx";
import { api } from "../../lib/api";
import { Panel, ErrorBanner, StatusBadge } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · SETĂRI — game-wide numbers (prizes, scheduling, defaults),
   grouped with a jump list; a sticky bar appears while there are unsaved
   changes. Plus an email delivery test.
--------------------------------------------------------- */

const GROUPS = [
  {
    id: "level-economy", title: "Economie pe nivel", unit: "cash", preview: true,
    fields: [
      ["dailyGiftBaseCash", "Bonus zilnic — cash de bază", "Primit la orice nivel."],
      ["dailyGiftCashPerLevel", "Bonus zilnic — cash per nivel", "Bonus = bază + nivel × valoare (înainte de bonusul de serie)."],
      ["betStakeBase", "Miză pariu — cash de bază"],
      ["betStakePerLevel", "Miză pariu — cash per nivel", "Miză = bază + nivel × valoare."],
    ],
  },
  {
    id: "league-prizes", title: "Premii campionat", unit: "cash",
    fields: [
      ["leagueWinnerTeamPrize", "Premiu echipă campioană"],
      ["championsQualifyTeamPrize", "Premiu calificare Cupa Campionilor"],
      ["internationalQualifyTeamPrize", "Premiu calificare Cupa Internațională"],
      ["leagueWinnerPlayerBonus", "Bonus jucător campion"],
      ["leaguePlayerMaxCash", "Cash jucător — locul 1"],
      ["leaguePlayerMinCash", "Cash jucător — ultimul loc"],
    ],
  },
  {
    id: "cup-prizes", title: "Premii Cupă Națională", unit: "cash",
    fields: [
      ["cupWinnerTeamPrize", "Echipă — câștigătoare"],
      ["cupFinalistTeamPrize", "Echipă — finalistă"],
      ["cupSemifinalistTeamPrize", "Echipă — semifinalistă"],
      ["cupQuarterfinalistTeamPrize", "Echipă — sfertfinalistă"],
      ["cupWinnerPlayerBonus", "Jucător — bonus câștigătoare"],
      ["cupFinalistPlayerPrize", "Jucător — finalistă"],
      ["cupSemifinalistPlayerPrize", "Jucător — semifinalistă"],
      ["cupQuarterfinalistPlayerPrize", "Jucător — sfertfinalistă"],
    ],
  },
  {
    id: "continental-prizes", title: "Premii cupe continentale", unit: "cash",
    fields: [
      ["championsCupWinnerTeamPrize", "Cupa Campionilor — echipă"],
      ["championsCupWinnerPlayerBonus", "Cupa Campionilor — jucător"],
      ["internationalCupWinnerTeamPrize", "Cupa Internațională — echipă"],
      ["internationalCupWinnerPlayerBonus", "Cupa Internațională — jucător"],
    ],
  },
  {
    id: "supercup-prizes", title: "Premii supercupe", unit: "cash",
    fields: [
      ["nationalSupercupWinnerTeamPrize", "Supercupa Națională — echipă"],
      ["nationalSupercupWinnerPlayerBonus", "Supercupa Națională — jucător"],
      ["internationalSupercupWinnerTeamPrize", "Supercupa Internațională — echipă"],
      ["internationalSupercupWinnerPlayerBonus", "Supercupa Internațională — jucător"],
    ],
  },
  {
    id: "scheduling", title: "Programare competiții",
    fields: [
      ["supercupDay", "Supercupa Națională — ziua din sezon", "Cea Internațională e a doua zi; se mută automat dacă se suprapune cu altă cupă."],
      ["nationalCupStartRound", "Cupa Națională — etapa de start", "O fază pe zi."],
      ["continentalCupStartRound", "Cupe continentale — etapa de start", "O fază pe zi."],
      ["cupMatchDayStartHour", "Cupe & supercupe — ora start meciuri"],
      ["cupMatchDayEndHour", "Cupe & supercupe — ora sfârșit meciuri"],
    ],
  },
  {
    id: "live", title: "Meciuri live",
    fields: [["liveMatchMinutes", "Durata transmisiunii live (minute reale)", "0 = rezultat instant."]],
  },
  {
    id: "defaults", title: "Reguli implicite pentru ligi noi",
    fields: [
      ["defaultMatchDayStartHour", "Ora start meciuri"],
      ["defaultMatchDayEndHour", "Ora sfârșit meciuri"],
      ["defaultDaysBetweenRounds", "Zile între etape"],
      ["defaultQualifyChampionsSlots", "Locuri Cupa Campionilor"],
      ["defaultQualifyInternationalSlots", "Locuri Cupa Internațională"],
    ],
    toggle: ["defaultDoubleRoundRobin", "Tur-retur implicit", "Ligile noi pornesc cu tur-retur."],
  },
];
const ALL_KEYS = GROUPS.flatMap((g) => [...g.fields.map((f) => f[0]), ...(g.toggle ? [g.toggle[0]] : [])]);

export default function SettingsPage() {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getGameSettings().then(({ settings }) => { setSaved(settings); setDraft(settings); }).catch((e) => setError(e.message));
  }, []);

  const changed = useMemo(() => (saved && draft ? ALL_KEYS.filter((k) => draft[k] !== saved[k]) : []), [saved, draft]);
  const invalid = draft ? ALL_KEYS.some((k) => typeof draft[k] === "number" && !Number.isFinite(draft[k])) : false;
  const set = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  // Leaving the page with unsaved numbers asks first.
  useEffect(() => {
    if (!changed.length) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed.length]);

  const save = async () => {
    setSaving(true);
    try {
      const { settings } = await api.updateGameSettings(draft);
      setSaved(settings); setDraft(settings);
      toast("Setări salvate", { status: "success", description: `${changed.length} ${changed.length === 1 ? "valoare schimbată" : "valori schimbate"}` });
    } catch (e) { toast("Salvarea a eșuat", { status: "error", description: e.message }); }
    finally { setSaving(false); }
  };

  if (error) return <ErrorBanner>{error}</ErrorBanner>;
  if (!draft) return <p className="text-body-2-regular text-text-tertiary">Se încarcă setările…</p>;

  const jump = (id) => document.getElementById(`set-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      {/* Jump list */}
      <nav aria-label="Secțiuni setări" className="hidden lg:block">
        <ul className="sticky top-0 flex flex-col gap-0.5">
          {[...GROUPS, { id: "email", title: "Test email" }].map((g) => {
            const n = g.fields ? g.fields.filter(([k]) => changed.includes(k)).length + (g.toggle && changed.includes(g.toggle[0]) ? 1 : 0) : 0;
            return (
              <li key={g.id}>
                <button type="button" onClick={() => jump(g.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-body-2-regular text-text-secondary outline-none hover:bg-background-secondary-default hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                  <span className="truncate">{g.title}</span>
                  {n > 0 && <span className="size-2 shrink-0 rounded-full bg-accent-500" aria-label={`${n} modificări`} />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-col gap-5 pb-20">
        {GROUPS.map((g) => (
          <div key={g.id} id={`set-${g.id}`} className="scroll-mt-4">
            <Panel title={g.title} description={g.unit === "cash" ? "Sume în cash din joc." : undefined}>
              <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
                {g.fields.map(([key, label, hint]) => (
                  <NumberField
                    key={key}
                    label={<span className={cx(changed.includes(key) && "text-accent-700 dark:text-accent-300")}>{label}</span>}
                    hint={hint || (changed.includes(key) ? `Înainte: ${saved[key]}` : undefined)}
                    value={draft[key]}
                    onChange={(v) => set(key, v)}
                    minValue={0}
                  />
                ))}
              </div>
              {g.preview && <LevelEconomyPreview s={draft} />}
              {g.toggle && (
                <SwitchCard className="mt-4" title={g.toggle[1]} description={g.toggle[2]} isSelected={!!draft[g.toggle[0]]} onChange={(v) => set(g.toggle[0], v)} />
              )}
            </Panel>
          </div>
        ))}

        <div id="set-email" className="scroll-mt-4"><EmailTest /></div>
      </div>

      {/* Unsaved-changes bar */}
      {changed.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 md:bottom-4 z-30 flex justify-center px-4">
          <div role="region" aria-label="Modificări nesalvate"
            className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-border-table bg-background-primary-default px-4 py-2.5 shadow-xl">
            <span className="text-body-2-medium text-text-primary">
              {changed.length} {changed.length === 1 ? "modificare nesalvată" : "modificări nesalvate"}
            </span>
            <Button variant="ghost" size="small" leadingIcon={RiArrowGoBackLine} onClick={() => setDraft(saved)} disabled={saving}>Renunță</Button>
            <Button variant="primary" size="small" leadingIcon={RiSaveLine} onClick={save} disabled={saving || invalid}>{saving ? "Se salvează…" : "Salvează"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** What players get / pay at a few sample levels with the values being edited. */
const PREVIEW_LEVELS = [1, 5, 10, 25, 50, 100];
function LevelEconomyPreview({ s }) {
  const n = (v) => (Number.isFinite(v) ? v : 0);
  const daily = (l) => n(s.dailyGiftBaseCash) + l * n(s.dailyGiftCashPerLevel);
  const stake = (l) => Math.max(1, n(s.betStakeBase) + Math.max(1, l) * n(s.betStakePerLevel));
  const fmt = (v) => Math.round(v).toLocaleString("ro-RO");
  return (
    <div className="mt-5 overflow-x-auto">
      <p className="mb-2 text-caption-1-regular text-text-tertiary">
        Previzualizare. Bonusul zilnic crește cu încă +15% pe zi de serie (până la +90% în ziua 7).
      </p>
      <table className="w-full min-w-96 text-body-2-regular">
        <thead>
          <tr className="text-text-tertiary">
            <th className="py-1.5 pe-3 text-start font-medium">Nivel</th>
            {PREVIEW_LEVELS.map((l) => <th key={l} className="px-2 py-1.5 text-end font-medium tabular-nums">{l}</th>)}
          </tr>
        </thead>
        <tbody className="text-text-primary">
          <tr className="border-t border-border-table">
            <td className="py-1.5 pe-3">Bonus zilnic</td>
            {PREVIEW_LEVELS.map((l) => <td key={l} className="px-2 py-1.5 text-end tabular-nums">{fmt(daily(l))}</td>)}
          </tr>
          <tr className="border-t border-border-table">
            <td className="py-1.5 pe-3">Miză pariu</td>
            {PREVIEW_LEVELS.map((l) => <td key={l} className="px-2 py-1.5 text-end tabular-nums">{fmt(stake(l))}</td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const PROVIDER = { "resend-api": "Resend API (HTTPS)", smtp: "SMTP", none: "neconfigurat" };

/** Sends a test email and shows the provider's exact answer. */
function EmailTest() {
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const run = async () => {
    setBusy(true); setRes(null);
    try { setRes(await api.testEmail(to.trim() || undefined)); }
    catch (e) { setRes({ ok: false, error: e.message }); }
    finally { setBusy(false); }
  };
  return (
    <Panel title="Test email" description="Trimite un email de test (implicit către contul tău) și vezi răspunsul exact al furnizorului.">
      <div className="flex flex-wrap items-end gap-2">
        <Input aria-label="Adresa" placeholder="adresa (opțional)" type="email" value={to} onChange={setTo} className="min-w-56 flex-1 sm:max-w-sm" />
        <Button variant="secondary" leadingIcon={RiMailSendLine} onClick={run} disabled={busy}>{busy ? "Se trimite…" : "Trimite test"}</Button>
      </div>
      {res && (
        <div className="mt-4 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={res.ok ? "ok" : "critical"}>{res.ok ? "Trimis" : "Eșuat"}</StatusBadge>
            <span className="text-body-2-regular text-text-secondary">
              {res.ok ? `Către ${res.to} în ${res.ms} ms. Verifică inbox-ul (și Spam).` : res.error}
            </span>
          </div>
          {res.info && (
            <p className="text-caption-1-regular text-text-tertiary">
              Furnizor: <b>{PROVIDER[res.info.provider] || res.info.provider}</b> · Expeditor: <b>{res.info.from}</b>
              {res.info.smtp && <> · SMTP {res.info.smtp.host}:{res.info.smtp.port}{res.info.smtp.auth ? "" : " (fără autentificare)"}</>}
              {res.info.rateLimit && <> · max {res.info.rateLimit}/s</>}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
