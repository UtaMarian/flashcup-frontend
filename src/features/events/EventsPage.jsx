import React, { useState, useEffect, useCallback, useRef } from "react";
import { Zap, Check, X, Ticket, Coins } from "lucide-react";
import { setVisibleInterval } from "../../lib/poll";
import { api } from "../../lib/api";
import { C, font, mono, VALID_POSITIONS, Card, PrimaryButton, ErrorNote, SuccessNote, RESOURCE_ICON, CoverHeader, useCountdown, eventMeta, EVENTS_PAGE_COVER } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { useReducedMotion } from "../../lib/motion";
import { EventCoverHeader } from "./EventBanners.jsx";

// One prize card on the reel — a resource icon + its amount (or "nothing").
// Falls back to parsing the label ("+150 bani", "+25 energie", "+1 token")
// so the reel still reads right even if the API hasn't sent the amounts yet.
const CARD_W = 96;

function prizeCell(p) {
  let cash = p.cash || 0, tokens = p.tokens || 0, energy = p.energy || 0;
  if (!cash && !tokens && !energy && p.label) {
    const num = parseInt((p.label.match(/\d+/) || [0])[0], 10) || 0;
    if (/ban/i.test(p.label)) cash = num;
    else if (/energ/i.test(p.label)) energy = num;
    else if (/token/i.test(p.label)) tokens = num;
  }
  if (cash > 0) return { kind: "cash", cell: RESOURCE_ICON.CASH, amount: cash, tint: "#F6E7C8" };
  if (tokens > 0) return { kind: "tokens", cell: RESOURCE_ICON.TOKENS, amount: tokens, tint: "#E2ECF6" };
  if (energy > 0) return { kind: "energy", cell: RESOURCE_ICON.ENERGY, amount: energy, tint: "#E4F1E9" };
  return { kind: "none", cell: null, amount: null, tint: "#2A323A" };
}

function ReelCard({ p, highlight }) {
  const { kind, cell, amount, tint } = prizeCell(p);
  return (
    <div
      className={`shrink-0 flex flex-col items-center justify-center gap-1 ${highlight ? "fl-anim-win-flash" : ""}`}
      style={{
        width: CARD_W, height: "100%", borderRight: "1px solid rgba(255,255,255,0.08)",
        background: highlight ? "rgba(242,169,59,0.16)" : "transparent",
        borderRadius: highlight ? 10 : 0,
      }}
    >
      <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: tint }}>
        {kind === "cash" ? <Coins size={20} color="#B4881F" strokeWidth={2.4} />
          : kind === "tokens" ? <Ticket size={20} color="#2E74C9" strokeWidth={2.4} />
          : kind === "energy" ? <Zap size={20} color="#1F6F4A" strokeWidth={2.4} fill="#1F6F4A" />
          : <X size={18} color="#8FA097" strokeWidth={2.6} />}
      </div>
      <span className="text-xs font-bold" style={{ color: amount == null ? "rgba(255,255,255,0.45)" : "#fff", ...mono }}>
        {amount == null ? "—" : `+${amount}`}
      </span>
    </div>
  );
}

function RewardWheel({ event, onUserChanged, onReload }) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const me = event.me || {};
  const prizes = me.prizes || [];
  const n = Math.max(1, prizes.length);
  const cd = useCountdown(me.canSpin ? null : me.nextSpinAt);

  const wrapRef = useRef(null);
  const [w, setW] = useState(360);
  const [offset, setOffset] = useState(0);
  const [anim, setAnim] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [landedAt, setLandedAt] = useState(null); // strip index of the winning card
  const [confetti, setConfetti] = useState(false);
  const [error, setError] = useState("");

  React.useLayoutEffect(() => {
    const measure = () => { if (wrapRef.current) setW(wrapRef.current.clientWidth); };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const LOOPS = 20;
  const TARGET_COPY = 12;
  const strip = prizes.length ? Array.from({ length: LOOPS }, () => prizes).flat() : [];

  const destFor = (idx) => (TARGET_COPY * n + idx) * CARD_W + CARD_W / 2 - w / 2;

  const spin = async () => {
    if (!prizes.length) return;
    setError(""); setResult(null); setLandedAt(null); setConfetti(false); setSpinning(true);
    try {
      const res = await api.spinWheel(event.id);
      const idx = res.prize.prizeIndex ?? 0;
      const dest = destFor(idx);
      const finish = () => {
        setSpinning(false);
        setResult(res.prize);
        setLandedAt(TARGET_COPY * n + idx);
        setConfetti(true);
        setTimeout(() => setConfetti(false), 900);
        onUserChanged?.();
        onReload?.();
      };
      if (reduced) {
        setAnim(false);
        setOffset(dest);
        finish();
        return;
      }
      const cycles = 6;
      const from = dest - cycles * n * CARD_W;
      setAnim(false);
      setOffset(from);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setAnim(true);
          setOffset(dest);
        });
      });
      setTimeout(finish, 4000);
    } catch (e) {
      setError(e.message);
      setSpinning(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div
        ref={wrapRef}
        className="fl-reel-mask relative w-full"
        style={{ maxWidth: 420, height: 108, borderRadius: 14, overflow: "hidden", background: "#14181c", border: `2px solid ${C.ink}`, "--reel-edge": "#14181c" }}
      >
        {/* centre marker */}
        <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 2, marginLeft: -1, background: C.amber, zIndex: 4, boxShadow: "0 0 10px rgba(242,169,59,0.9)" }} />
        <div style={{ position: "absolute", left: "50%", top: 2, marginLeft: -7, width: 0, height: 0, borderLeft: "7px solid transparent", borderRight: "7px solid transparent", borderTop: `10px solid ${C.amber}`, zIndex: 5 }} />
        <div style={{ position: "absolute", left: "50%", bottom: 2, marginLeft: -7, width: 0, height: 0, borderLeft: "7px solid transparent", borderRight: "7px solid transparent", borderBottom: `10px solid ${C.amber}`, zIndex: 5 }} />

        {/* reel strip */}
        {strip.length > 0 ? (
          <div
            className="absolute top-0 flex"
            style={{
              height: "100%", left: 0,
              transform: `translateX(${-offset}px)`,
              transition: anim ? "transform 3.8s cubic-bezier(.12,.62,.14,1)" : "none",
              willChange: "transform",
            }}
          >
            {strip.map((p, i) => <ReelCard key={i} p={p} highlight={landedAt === i} />)}
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-xs" style={{ color: "rgba(255,255,255,0.5)", ...font }}>—</div>
        )}

        {/* win confetti */}
        {confetti && (
          <div className="absolute inset-0 pointer-events-none z-6 flex items-center justify-center">
            {Array.from({ length: 16 }).map((_, i) => {
              const ang = (i / 16) * Math.PI * 2;
              const dist = 46 + (i % 4) * 14;
              return (
                <span
                  key={i}
                  className="fl-anim-burst absolute"
                  style={{
                    width: 6, height: 6, borderRadius: 1,
                    background: i % 3 === 0 ? C.amber : i % 3 === 1 ? C.turf : "#fff",
                    "--tx": `${Math.cos(ang) * dist}px`, "--ty": `${Math.sin(ang) * dist}px`,
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {result && (
        <div className="fl-anim-pop text-sm font-bold px-3 py-1.5 rounded-lg" style={{ background: "#E4F1E9", color: C.turf, ...font }}>
          {t("ev.won", { label: result.label })}
        </div>
      )}
      <PrimaryButton onClick={spin} disabled={spinning || !me.canSpin || !prizes.length}>
        {spinning ? t("ev.spinning") : me.canSpin ? t("ev.spinWheel") : t("ev.availableIn", { t: cd.label })}
      </PrimaryButton>
    </div>
  );
}

function PositionChanger({ event, user, onUserChanged }) {
  const { t } = useI18n();
  const me = event.me || {};
  const cost = me.tokenCost ?? 50;
  const [pos, setPos] = useState(user.position || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const change = async () => {
    setError(""); setDone(""); setBusy(true);
    try {
      await api.changeEventPosition(event.id, pos);
      setDone(t("ev.posChanged", { pos }));
      onUserChanged?.();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const blocked = me.oncePerEvent && !me.canChange;

  return (
    <div className="flex flex-col gap-3">
      <div className="text-sm" style={{ color: C.slate, ...font }}>
        {t("ev.currentPos")} <b style={{ color: C.ink }}>{user.position || "—"}</b> · {t("ev.cost")} <b style={{ color: C.ink }}>{cost} {t("ev.tokensUnit")}</b> · {t("ev.youHave")} <b style={{ color: C.ink }}>{user.tokens}</b>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {done && <SuccessNote>{done}</SuccessNote>}
      <div className="flex items-center gap-2 flex-wrap">
        <select value={pos} onChange={e => setPos(e.target.value)} className="px-3 py-2 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}>
          <option value="">{t("auth.choosePosition")}</option>
          {(me.positions || VALID_POSITIONS).map(p => <option key={p} value={p}>{p} — {VALID_POSITIONS.includes(p) ? t(`pos.${p}`) : p}</option>)}
        </select>
        <PrimaryButton onClick={change} disabled={busy || blocked || !pos || pos === user.position || user.tokens < cost}>
          {busy ? "…" : t("ev.changePosBtn", { cost })}
        </PrimaryButton>
      </div>
      {blocked && <p className="text-xs" style={{ color: C.slate, ...font }}>{t("ev.posUsedAlready")}</p>}
    </div>
  );
}

function SuperbetInfo({ event, setPage }) {
  const { t } = useI18n();
  const me = event.me || {};
  return (
    <div className="flex flex-col gap-3">
      <div className="text-sm" style={{ color: C.slate, ...font }}>
        {t("ev.superbetsLeft")} <b style={{ color: C.ink }}>{me.grantsRemaining ?? 0}</b> · {t("ev.multiplierLabel")} <b style={{ color: C.ink }}>×{me.multiplier ?? 10}</b>
      </div>
      <p className="text-xs" style={{ color: C.slate, ...font }}>
        {t("ev.superbetBody", { m: me.multiplier ?? 10 })}
      </p>
      <div><PrimaryButton onClick={() => setPage("predictions")} disabled={(me.grantsRemaining ?? 0) <= 0}>{t("ev.goPredictions")}</PrimaryButton></div>
    </div>
  );
}

function EventCard({ event, user, onUserChanged, onReload, setPage }) {
  const { t } = useI18n();
  const meta = eventMeta(event.type);
  const claimType = ["REWARD_WHEEL", "POSITION_CHANGE", "SUPERBET"].includes(event.type);
  // On this page the wheel / position actions already live in the card body,
  // so a "go to Evenimente" CTA would be circular — hide it for those.
  const showLink = meta.link !== "events";
  return (
    <div className="rounded-2xl overflow-hidden self-start w-full" style={{ border: `1px solid ${C.line}`, background: "#fff" }}>
      <EventCoverHeader event={event} height={140} showLink={showLink} onGo={() => setPage(meta.link)} />
      <div className="p-5">
        {event.type === "REWARD_WHEEL" && <RewardWheel event={event} onUserChanged={onUserChanged} onReload={onReload} />}
        {event.type === "POSITION_CHANGE" && <PositionChanger event={event} user={user} onUserChanged={onUserChanged} />}
        {event.type === "SUPERBET" && <SuperbetInfo event={event} setPage={setPage} />}
        {!claimType && (
          <div className="flex items-start gap-2 text-xs" style={{ color: C.slate, ...font }}>
            <Check size={14} color={C.turf} className="mt-0.5 shrink-0" />
            <span>{t("ev.autoActive")}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function EventsPage({ user, onUserChanged, setPage }) {
  const { t } = useI18n();
  const [events, setEvents] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.getActiveEvents().then(({ events }) => setEvents(events || [])).catch(e => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const stopPoll = setVisibleInterval(load, 30000);
    return stopPoll;
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <CoverHeader image={EVENTS_PAGE_COVER} eyebrow={t("ev.eyebrow")} title={t("nav.events")} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {events && events.length === 0 && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("ev.none")}</p></Card>
      )}
      {events && events.length > 0 && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          {events.map(e => (
            <EventCard key={e.id} event={e} user={user} onUserChanged={onUserChanged} onReload={load} setPage={setPage} />
          ))}
        </div>
      )}
    </div>
  );
}
