import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Check, Clock, Lock, Loader2 } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono, postFont } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import "../../styles/globalPoll.css";

/* --------------------------------------------------------------------------
   GENERAL POLLS — asked by the admin (Admin → Sondaje), shown on every
   player's dashboard feed. One vote per player: pick an answer, confirm,
   then the results fill in. Results stay hidden until you vote (or the poll
   closes) so the running count doesn't sway anyone.
-------------------------------------------------------------------------- */

const LETTERS = "ABCDEF";

function useCountdown(closesAt) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!closesAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [closesAt]);
  return closesAt ? new Date(closesAt).getTime() - now : null;
}

function relative(ms, lang) {
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "always" });
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return rtf.format(min, "minute");
  const h = Math.round(min / 60);
  if (h < 48) return rtf.format(h, "hour");
  return rtf.format(Math.round(h / 24), "day");
}

/** `preview` (admin composer): looks and reacts the same, never sends a vote. */
export function GlobalPollCard({ poll: initial, onChange, preview = false }) {
  const { t, lang } = useI18n();
  const [poll, setPoll] = useState(initial);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [justVoted, setJustVoted] = useState(false);
  const [filled, setFilled] = useState(false); // bars grow from 0 after the results render
  useEffect(() => { setPoll(initial); }, [initial]);

  const left = useCountdown(poll.closesAt);
  const closed = poll.closed || (left != null && left <= 0);
  const showResults = poll.showResults || closed;
  const canVote = !closed && !poll.myOptionId;

  useEffect(() => {
    if (!showResults) { setFilled(false); return undefined; }
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setFilled(true)));
    return () => cancelAnimationFrame(id);
  }, [showResults]);

  const total = poll.totalVotes || 0;
  const leader = useMemo(() => {
    if (!showResults || !total) return null;
    const max = Math.max(...poll.options.map((o) => o.votes || 0));
    return poll.options.filter((o) => o.votes === max).length === 1 ? max : null;
  }, [poll, showResults, total]);

  const submit = async () => {
    if (!picked || busy || preview) return;
    setBusy(true); setError("");
    try {
      const { poll: next } = await api.votePoll(poll.id, picked);
      setPoll(next); setJustVoted(true); onChange?.(next);
    } catch (e) {
      if (e.body?.poll) { setPoll(e.body.poll); onChange?.(e.body.poll); }
      setError(e.message || t("gpoll.error"));
    } finally { setBusy(false); }
  };

  const fmtN = (n) => Number(n || 0).toLocaleString(lang);
  const votesLabel = total === 1 ? t("gpoll.voteOne") : t("gpoll.votes", { n: fmtN(total) });

  return (
    <section className="gpoll" aria-label={t("gpoll.eyebrow")}>
      <div className="gpoll-glow" aria-hidden />
      <div className="relative flex flex-col gap-4 p-5 sm:p-6">
        {/* Header: eyebrow + status / countdown */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color: C.amber, ...font }}>
            <BarChart3 size={13} /> {t("gpoll.eyebrow")}
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{ background: closed ? "rgba(255,255,255,0.06)" : "rgba(52,211,153,0.12)", color: closed ? C.mist : "#6EE7B7", ...font }}>
            {closed ? <Lock size={11} /> : <span className="gpoll-live" aria-hidden />}
            {closed ? t("gpoll.closed") : t("gpoll.open")}
          </span>
          {!closed && left != null && (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{ background: "rgba(255,255,255,0.06)", color: "#C9D3CC", ...font }}>
              <Clock size={11} /> {t("gpoll.closes", { when: relative(left, lang) })}
            </span>
          )}
        </div>

        <div>
          <h3 className="text-lg sm:text-xl font-bold leading-snug" style={{ color: C.chalk, ...postFont }}>{poll.question}</h3>
          {poll.description && <p className="mt-1 text-sm leading-relaxed" style={{ color: C.mist, ...postFont }}>{poll.description}</p>}
        </div>

        {/* Options */}
        <div className="flex flex-col gap-2" role={canVote ? "radiogroup" : "list"} aria-label={poll.question}>
          {poll.options.map((o, i) => {
            const mine = poll.myOptionId === o.id;
            if (!showResults) {
              const on = picked === o.id;
              return (
                <button key={o.id} type="button" role="radio" aria-checked={on} disabled={!canVote || busy}
                  onClick={() => setPicked(o.id)}
                  className={`gpoll-option${on ? " is-picked" : ""}`}>
                  <span className="gpoll-letter" style={mono}>{on ? <Check size={13} strokeWidth={3} /> : LETTERS[i]}</span>
                  <span className="min-w-0 flex-1 text-left text-sm font-semibold" style={postFont}>{o.text}</span>
                </button>
              );
            }
            const pct = total ? Math.round(((o.votes || 0) / total) * 100) : 0;
            const lead = leader != null && o.votes === leader;
            return (
              <div key={o.id} role="listitem" className={`gpoll-result${mine ? " is-mine" : ""}${lead ? " is-lead" : ""}`}>
                <span className="gpoll-bar" style={{ width: filled ? `${pct}%` : 0, transitionDelay: `${i * 70}ms` }} aria-hidden />
                <span className="relative flex min-w-0 flex-1 items-center gap-2">
                  <span className="truncate text-sm font-semibold" style={{ color: C.chalk, ...postFont }}>{o.text}</span>
                  {mine && (
                    <span className={`gpoll-mine${justVoted ? " is-pop" : ""}`} style={font}>
                      <Check size={11} strokeWidth={3} /> {t("gpoll.yourVote")}
                    </span>
                  )}
                </span>
                <span className="relative shrink-0 text-sm font-bold tabular-nums" style={{ color: lead ? C.amber : C.chalk, ...mono }}>{pct}%</span>
              </div>
            );
          })}
        </div>

        {error && <div className="text-xs font-semibold" style={{ color: "#F59E8B", ...font }}>{error}</div>}

        {/* Footer */}
        <div className="flex flex-wrap items-center gap-3">
          {canVote ? (
            <>
              <span className="text-xs" style={{ color: C.mist, ...font }}>{t("gpoll.once")}</span>
              <button type="button" onClick={submit} disabled={!picked || busy} className="gpoll-cta ml-auto" style={font}>
                {busy && <Loader2 size={14} className="animate-spin" />} {t("gpoll.submit")}
              </button>
            </>
          ) : (
            <>
              <span className="text-xs font-semibold tabular-nums" style={{ color: C.mist, ...mono }}>{votesLabel}</span>
              <span className="ml-auto text-xs" style={{ color: justVoted ? "#6EE7B7" : C.mist, ...font }}>
                {justVoted ? t("gpoll.thanks") : poll.myOptionId ? t("gpoll.voted") : t("gpoll.missed")}
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** Every open (and recently closed) general poll, for the dashboard feed. */
export function GlobalPolls() {
  const [polls, setPolls] = useState([]);
  const load = useCallback(() => {
    api.listPolls().then(({ polls }) => setPolls(polls || [])).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!polls.length) return null;
  return (
    <div className="flex flex-col gap-3">
      {polls.map((p) => <GlobalPollCard key={p.id} poll={p} />)}
    </div>
  );
}
