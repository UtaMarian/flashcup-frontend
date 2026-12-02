import React, { useState, useEffect, useCallback } from "react";
import { Mail, Shield, FileText, Inbox, Check, RefreshCw, MailOpen, Sparkles, Wrench, Bug, Reply, Send, AlertTriangle } from "lucide-react";
import { api } from "./lib/api";
import {
  C, font, mono, Card, SectionTitle, PrimaryButton, GhostButton,
  ErrorNote, SuccessNote, RoleBadge, fmtDate,
} from "./ui.jsx";
import { useI18n } from "./i18n.jsx";

/* ---------------------------------------------------------
   Shared vocab
--------------------------------------------------------- */
const TOPIC_IDS = ["GENERAL", "BUG", "ACCOUNT", "PAYMENT", "OTHER"];

const STATUS_META = {
  NEW: { bg: "#F2A93B", fg: "#3A2D05" },
  READ: { bg: "#E4E7E0", fg: "#5B6660" },
  RESOLVED: { bg: "#1F6F4A", fg: "#F5F7F2" },
};

function StatusChip({ status }) {
  const { t } = useI18n();
  const m = STATUS_META[status] || STATUS_META.NEW;
  return (
    <span
      className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide"
      style={{ background: m.bg, color: m.fg, ...font }}
    >
      {t(`fa.status.${STATUS_META[status] ? status : "NEW"}`)}
    </span>
  );
}

/* ---------------------------------------------------------
   CONTACT — player-facing form → POST /api/contact
--------------------------------------------------------- */
export function ContactPage({ user, onDone }) {
  const { t } = useI18n();
  const [form, setForm] = useState({ topic: "GENERAL", subject: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setMsg({});
    if (form.subject.trim().length < 3) { setMsg({ type: "err", text: t("contact.errSubject") }); return; }
    if (form.message.trim().length < 10) { setMsg({ type: "err", text: t("contact.errMessage") }); return; }
    setBusy(true);
    try {
      await api.submitContactMessage({
        topic: form.topic,
        subject: form.subject.trim(),
        message: form.message.trim(),
      });
      setSent(true);
      setForm({ topic: "GENERAL", subject: "", message: "" });
      setMsg({ type: "ok", text: t("contact.sent") });
    } catch (e) {
      setMsg({ type: "err", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = { border: `1px solid ${C.line}`, ...font };

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <SectionTitle eyebrow={t("contact.eyebrow")} title={t("contact.title")} />

      <Card>
        <div className="flex items-start gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#EEF6F1" }}>
            <Mail size={18} color={C.turf} />
          </div>
          <p className="text-sm" style={{ color: C.slate, ...font }}>
            {t("contact.intro", { email: user.email })}
          </p>
        </div>

        {msg.text && (msg.type === "ok" ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>)}

        {!sent && (
          <div className="grid grid-cols-1 gap-4 mt-4">
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("contact.topic")}</label>
              <select
                value={form.topic}
                onChange={e => setForm(f => ({ ...f, topic: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden"
                style={inputStyle}
              >
                {TOPIC_IDS.map(id => <option key={id} value={id}>{t(`contact.topic.${id}`)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("contact.subject")}</label>
              <input
                value={form.subject}
                onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                maxLength={160}
                placeholder={t("contact.subjectPlaceholder")}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("contact.message")}</label>
              <textarea
                value={form.message}
                onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                maxLength={4000}
                rows={7}
                placeholder={t("contact.messagePlaceholder")}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden resize-y"
                style={inputStyle}
              />
              <div className="text-[11px] mt-1 text-right" style={{ color: C.mist, ...mono }}>{form.message.length}/4000</div>
            </div>
            <div className="flex items-center gap-3">
              <PrimaryButton onClick={submit} disabled={busy}>{busy ? t("contact.sending") : t("contact.send")}</PrimaryButton>
            </div>
          </div>
        )}

        {sent && (
          <div className="mt-4">
            <GhostButton onClick={() => { setSent(false); setMsg({}); }}>{t("contact.another")}</GhostButton>
            {onDone && <span className="inline-block ml-3"><GhostButton onClick={onDone}>{t("contact.back")}</GhostButton></span>}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------
   LEGAL — static Privacy / Terms pages (ro + en; others fall back to en)
--------------------------------------------------------- */
const LEGAL_CONTENT = {
  ro: {
    updated: "30 august 2026",
    privacy: {
      title: "Declarație de confidențialitate",
      intro: "Flash Cup este un joc de simulare de fotbal. Această declarație explică ce date colectăm despre tine, de ce și cum le poți controla.",
      sections: [
        ["Ce date colectăm", "Datele contului (nume, prenume, adresă de email, naționalitatea aleasă), datele de joc (nivel, experiență, energie, statistici, istoricul echipelor, tranzacții cu tokens și cash virtual) și mesajele trimise prin formularul de contact."],
        ["Cum folosim datele", "Pentru a-ți crea și securiza contul, a rula simulările de meci, a calcula clasamentele și recompensele, a răspunde solicitărilor de suport și a preveni abuzurile."],
        ["Temeiul prelucrării", "Executarea contractului (furnizarea jocului), interesul legitim (securitate, prevenirea fraudei) și consimțământul acolo unde este cazul."],
        ["Partajarea datelor", "Nu vindem date personale. Numele tău de jucător, echipa, statisticile și trofeele sunt vizibile public în cadrul jocului. Datele pot fi procesate de furnizorii de infrastructură strict pentru operarea serviciului."],
        ["Păstrarea datelor", "Păstrăm datele cât timp contul este activ. La ștergerea contului, datele de identificare sunt eliminate sau anonimizate, cu excepția celor necesare pentru obligații legale."],
        ["Drepturile tale", "Ai dreptul de acces, rectificare, ștergere, restricționare, portabilitate și opoziție. Îți poți exercita aceste drepturi prin formularul de Contact."],
        ["Securitate", "Parolele sunt stocate sub formă de hash. Accesul la datele de producție este limitat. Cu toate acestea, niciun sistem nu este complet invulnerabil."],
        ["Modificări", "Vom actualiza această declarație când este necesar, iar data ultimei revizuiri apare mai sus."],
      ],
    },
    terms: {
      title: "Termeni și condiții",
      intro: "Prin crearea unui cont și utilizarea Flash Cup ești de acord cu termenii de mai jos. Dacă nu ești de acord, te rugăm să nu folosești serviciul.",
      sections: [
        ["Contul", "Ești responsabil pentru păstrarea confidențialității parolei și pentru toate activitățile din contul tău. Un singur cont per persoană; conturile multiple pentru a obține avantaje sunt interzise."],
        ["Conduită", "Sunt interzise limbajul abuziv, înșelarea altor jucători, exploatarea erorilor, folosirea de boți sau scripturi și orice încercare de a perturba serviciul."],
        ["Monedă virtuală", "Tokens și cash-ul din joc nu au valoare monetară reală, nu pot fi transferate în afara jocului și nu pot fi preschimbate în bani. Le putem ajusta pentru a corecta erori sau abuzuri."],
        ["Conținut generat de jucători", "Numele de echipă, mesajele și celelalte contribuții trebuie să respecte legea și să nu încalce drepturile altora. Putem elimina conținutul care încalcă acești termeni."],
        ["Disponibilitate", "Serviciul este oferit „ca atare”. Pot exista perioade de mentenanță, resetări de sezon sau schimbări de reguli de joc, comunicate în avans când este posibil."],
        ["Suspendarea contului", "Putem suspenda sau închide conturile care încalcă acești termeni, fără rambursare pentru bunurile virtuale."],
        ["Limitarea răspunderii", "Nu răspundem pentru pierderi de progres, bunuri virtuale sau alte daune indirecte rezultate din utilizarea jocului, în limitele permise de lege."],
        ["Modificări", "Putem actualiza acești termeni; continuarea utilizării după actualizare înseamnă acceptarea noii versiuni."],
      ],
    },
  },
  en: {
    updated: "August 30, 2026",
    privacy: {
      title: "Privacy statement",
      intro: "Flash Cup is a football simulation game. This statement explains what data we collect about you, why, and how you can control it.",
      sections: [
        ["What data we collect", "Account data (first name, last name, email address, chosen nationality), game data (level, experience, energy, statistics, team history, token and virtual-cash transactions) and the messages you send through the contact form."],
        ["How we use the data", "To create and secure your account, run match simulations, compute standings and rewards, answer support requests and prevent abuse."],
        ["Legal basis", "Performance of the contract (providing the game), legitimate interest (security, fraud prevention) and consent where applicable."],
        ["Data sharing", "We do not sell personal data. Your player name, team, statistics and trophies are publicly visible inside the game. Data may be processed by infrastructure providers strictly to operate the service."],
        ["Data retention", "We keep data while the account is active. When an account is deleted, identifying data is removed or anonymised, except where kept for legal obligations."],
        ["Your rights", "You have the right of access, rectification, erasure, restriction, portability and objection. You can exercise these rights through the Contact form."],
        ["Security", "Passwords are stored as hashes. Access to production data is limited. Even so, no system is completely invulnerable."],
        ["Changes", "We will update this statement when needed; the date of the last revision appears above."],
      ],
    },
    terms: {
      title: "Terms and conditions",
      intro: "By creating an account and using Flash Cup you agree to the terms below. If you do not agree, please do not use the service.",
      sections: [
        ["The account", "You are responsible for keeping your password confidential and for all activity in your account. One account per person; multiple accounts to gain an advantage are not allowed."],
        ["Conduct", "Abusive language, cheating other players, exploiting bugs, using bots or scripts, and any attempt to disrupt the service are forbidden."],
        ["Virtual currency", "In-game tokens and cash have no real monetary value, cannot be transferred outside the game and cannot be exchanged for money. We may adjust them to fix errors or abuse."],
        ["Player-generated content", "Team names, messages and other contributions must comply with the law and not infringe others' rights. We may remove content that breaks these terms."],
        ["Availability", "The service is provided “as is”. There may be maintenance windows, season resets or game-rule changes, announced in advance when possible."],
        ["Account suspension", "We may suspend or close accounts that break these terms, with no refund for virtual goods."],
        ["Limitation of liability", "We are not liable for lost progress, virtual goods or other indirect damages arising from use of the game, to the extent permitted by law."],
        ["Changes", "We may update these terms; continued use after an update means you accept the new version."],
      ],
    },
  },
};

export function LegalPage({ kind }) {
  const { lang, t } = useI18n();
  const pack = LEGAL_CONTENT[lang] || LEGAL_CONTENT.en || LEGAL_CONTENT.ro;
  const doc = pack[kind] || pack.privacy;
  const Icon = kind === "terms" ? FileText : Shield;
  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <SectionTitle eyebrow={t("legal.eyebrow")} title={doc.title} />
      <Card>
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#EEF6F1" }}>
            <Icon size={18} color={C.turf} />
          </div>
          <div>
            <p className="text-sm" style={{ color: C.slate, ...font }}>{doc.intro}</p>
            <p className="text-[11px] mt-1.5 uppercase tracking-wide" style={{ color: C.mist, ...font }}>{t("legal.updated", { date: pack.updated })}</p>
          </div>
        </div>

        <div className="flex flex-col divide-y" style={{ borderColor: C.line }}>
          {doc.sections.map(([h, body], i) => (
            <div key={i} className="py-4 first:pt-2">
              <h3 className="text-sm font-bold uppercase mb-1.5" style={{ color: C.ink, ...font }}>{i + 1}. {h}</h3>
              <p className="text-sm leading-relaxed" style={{ color: C.slate, ...font }}>{body}</p>
            </div>
          ))}
        </div>

        <p className="text-xs mt-5" style={{ color: C.mist, ...font }}>{t("legal.footer")}</p>
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------
   CHANGELOG — app version history in plain language
--------------------------------------------------------- */
const TAG_META = {
  new: { icon: Sparkles, bg: "#EEF6F1", fg: "#1F6F4A" },
  improved: { icon: Wrench, bg: "#FBF1DD", fg: "#B27A17" },
  fixed: { icon: Bug, bg: "#F3E7E4", fg: "#B24A3C" },
};

export function ChangelogPage() {
  const { t, lang, changelog } = useI18n();
  const [entries, setEntries] = useState(null);

  useEffect(() => {
    let alive = true;
    api.getChangelog(lang)
      .then(({ entries }) => { if (alive) setEntries(Array.isArray(entries) && entries.length ? entries : changelog); })
      .catch(() => { if (alive) setEntries(changelog); });
    return () => { alive = false; };
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = entries || changelog;

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <SectionTitle eyebrow={t("changelog.eyebrow")} title={t("changelog.title")} />

      <Card>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#EEF6F1" }}>
            <Sparkles size={18} color={C.turf} />
          </div>
          <p className="text-sm" style={{ color: C.slate, ...font }}>{t("changelog.intro")}</p>
        </div>
      </Card>

      <div className="flex flex-col gap-4">
        {list.map((v, idx) => (
          <Card key={v.version} style={idx === 0 ? { borderColor: "#F2D9AE" } : {}}>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="text-lg font-bold" style={{ color: C.ink, ...font }}>v{v.version}</span>
              {idx === 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide" style={{ background: C.amber, color: "#3A2D05", ...font }}>
                  {t("changelog.current")}
                </span>
              )}
              <span className="text-[11px] ml-auto" style={{ color: C.mist, ...mono }}>{t("changelog.released")} · {v.date}</span>
            </div>

            <div className="text-sm font-bold mb-2" style={{ color: C.ink, ...font }}>{v.title}</div>
            {v.intro && <p className="text-sm mb-3 leading-relaxed" style={{ color: C.slate, ...font }}>{v.intro}</p>}

            <ul className="flex flex-col gap-2">
              {v.items.map((it, i) => {
                const meta = TAG_META[it.type] || TAG_META.new;
                const TagIcon = meta.icon;
                return (
                  <li key={i} className="flex items-start gap-2.5">
                    <span
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide shrink-0 mt-0.5"
                      style={{ background: meta.bg, color: meta.fg, ...font }}
                    >
                      <TagIcon size={10} /> {t(`changelog.tag.${it.type}`)}
                    </span>
                    <span className="text-sm leading-relaxed" style={{ color: C.slate, ...font }}>{it.text}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
   ADMIN — "Formulare": every contact submission
--------------------------------------------------------- */
const FILTERS = [
  { id: "", key: "fa.filterAll" },
  { id: "NEW", key: "fa.filterNew" },
  { id: "READ", key: "fa.filterRead" },
  { id: "RESOLVED", key: "fa.filterResolved" },
];

/** Admin email replies under a contact message: history + composer. */
function ReplyThread({ message, onReplied }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [resolve, setResolve] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const replies = message.replies || [];

  const send = async () => {
    const text = body.trim();
    if (text.length < 2) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await api.replyContactMessage(message.id, text, resolve);
      setBody("");
      setOpen(false);
      setNotice(res.emailDelivered ? t("fa.replySent", { email: message.email }) : `${t("fa.replyNotDelivered")}${res.emailError ? ` (${res.emailError})` : ""}`);
      onReplied(res.message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 flex flex-col gap-3">
      {replies.length > 0 && (
        <div className="flex flex-col gap-2 pl-3" style={{ borderLeft: `3px solid ${C.line}` }}>
          <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: C.mist, ...font }}>{t("fa.replies", { n: replies.length })}</div>
          {replies.map(r => (
            <div key={r.id} className="text-sm" style={{ color: C.ink, ...font }}>
              <div className="flex items-center gap-2 flex-wrap text-[11px] mb-0.5" style={{ color: C.mist }}>
                <b style={{ color: C.slate }}>{r.admin ? `${r.admin.firstName} ${r.admin.lastName}` : "Admin"}</b>
                <span style={mono}>{fmtDate(r.createdAt)}</span>
                <span className="inline-flex items-center gap-1" style={{ color: r.emailDelivered ? C.turf : C.amberDeep }}>
                  {r.emailDelivered ? <Check size={11} /> : <AlertTriangle size={11} />}
                  {r.emailDelivered ? t("fa.emailDelivered") : t("fa.emailNotDelivered")}
                </span>
                {!r.emailDelivered && r.emailError && (
                  <span className="basis-full text-[11px]" style={{ color: C.amberDeep, ...mono }}>{r.emailError}</span>
                )}
              </div>
              <p className="whitespace-pre-wrap leading-relaxed" style={{ color: C.slate }}>{r.body}</p>
            </div>
          ))}
        </div>
      )}

      {notice && <SuccessNote>{notice}</SuccessNote>}
      {error && <ErrorNote>{error}</ErrorNote>}

      {!open ? (
        <div>
          <button
            onClick={() => { setOpen(true); setNotice(""); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase"
            style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}
          >
            <Reply size={13} /> {t("fa.reply")}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <textarea
            value={body}
            onChange={e => setBody(e.target.value)}
            maxLength={5000}
            rows={5}
            autoFocus
            placeholder={t("fa.replyPlaceholder", { email: message.email })}
            className="w-full px-3 py-2 rounded-lg text-sm outline-hidden"
            style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink, ...font }}
          />
          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-1.5 text-xs" style={{ color: C.slate, ...font }}>
              <input type="checkbox" checked={resolve} onChange={e => setResolve(e.target.checked)} />
              {t("fa.resolveOnReply")}
            </label>
            <div className="ml-auto flex items-center gap-2">
              <GhostButton onClick={() => { setOpen(false); setError(""); }} disabled={busy}>{t("fa.cancel")}</GhostButton>
              <PrimaryButton onClick={send} disabled={busy || body.trim().length < 2}>
                <span className="inline-flex items-center gap-1.5"><Send size={13} /> {busy ? t("fa.sending") : t("fa.send")}</span>
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function FormsAdmin() {
  const { t } = useI18n();
  const [filter, setFilter] = useState("");
  const [messages, setMessages] = useState([]);
  const [counts, setCounts] = useState({ all: 0, unread: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api.listContactMessages(filter)
      .then(({ messages, counts }) => { setMessages(messages); setCounts(counts); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [filter]);

  useEffect(load, [load]);

  const setStatus = async (id, status) => {
    setBusyId(id);
    try {
      const { message } = await api.updateContactMessage(id, status);
      setMessages(list => {
        if (filter && message.status !== filter) return list.filter(m => m.id !== id);
        return list.map(m => (m.id === id ? message : m));
      });
      api.listContactMessages(filter).then(({ counts }) => setCounts(counts)).catch(() => {});
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  // A reply came back with the updated message (status may now be RESOLVED).
  const applyReply = (message) => {
    setMessages(list => {
      if (filter && message.status !== filter) return list.filter(m => m.id !== message.id);
      return list.map(m => (m.id === message.id ? message : m));
    });
    api.listContactMessages(filter).then(({ counts }) => setCounts(counts)).catch(() => {});
  };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle
        eyebrow={t("fa.eyebrow")}
        title={t("fa.title")}
        right={
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wide" style={{ color: C.mist, ...font }}>
              {t("fa.countLine", { all: counts.all, unread: counts.unread })}
            </span>
            <div className="flex rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
              {FILTERS.map(f => (
                <button
                  key={f.id || "all"}
                  onClick={() => setFilter(f.id)}
                  className="px-3.5 py-2 text-xs font-bold uppercase tracking-wide"
                  style={{ background: filter === f.id ? C.ink : C.paper, color: filter === f.id ? C.chalk : C.ink, ...font }}
                >
                  {t(f.key)}
                </button>
              ))}
            </div>
            <button onClick={load} title={t("fa.reload")} className="p-2 rounded-lg" style={{ border: `1px solid ${C.line}`, color: C.slate }}>
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        }
      />

      {error && <ErrorNote>{error}</ErrorNote>}

      {loading && messages.length === 0 && (
        <div className="flex items-center gap-2 text-sm" style={{ color: C.mist, ...font }}>
          <RefreshCw size={14} className="animate-spin" /> {t("fa.loading")}
        </div>
      )}

      {!loading && messages.length === 0 && (
        <Card>
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Inbox size={26} color={C.mist} />
            <div className="text-sm font-semibold" style={{ color: C.slate, ...font }}>{filter ? t("fa.emptyCat") : t("fa.emptyNone")}</div>
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-4">
        {messages.map(m => (
          <Card key={m.id} style={m.status === "NEW" ? { borderColor: "#F2D9AE" } : {}}>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide" style={{ background: "#EEF6F1", color: C.turf, ...font }}>
                {t(`fa.topic.${["GENERAL","BUG","ACCOUNT","PAYMENT","OTHER"].includes(m.topic) ? m.topic : "OTHER"}`)}
              </span>
              <StatusChip status={m.status} />
              <span className="text-[11px] ml-auto" style={{ color: C.mist, ...mono }}>{fmtDate(m.createdAt)}</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="text-sm font-bold" style={{ color: C.ink, ...font }}>{m.name}</span>
              {m.user && <RoleBadge role={m.user.role} />}
              <a href={`mailto:${m.email}`} className="text-xs font-semibold underline" style={{ color: C.slate, ...font }}>{m.email}</a>
            </div>

            <div className="text-sm font-bold mb-1" style={{ color: C.ink, ...font }}>{m.subject}</div>
            <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: C.slate, ...font }}>{m.message}</p>

            <div className="flex items-center gap-2 mt-4 flex-wrap">
              {m.status === "NEW" && (
                <button
                  onClick={() => setStatus(m.id, "READ")}
                  disabled={busyId === m.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase"
                  style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}
                >
                  <MailOpen size={13} /> {t("fa.markRead")}
                </button>
              )}
              {m.status !== "RESOLVED" && (
                <button
                  onClick={() => setStatus(m.id, "RESOLVED")}
                  disabled={busyId === m.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase"
                  style={{ background: C.turf, color: C.chalk, ...font }}
                >
                  <Check size={13} /> {t("fa.markResolved")}
                </button>
              )}
              {m.status === "RESOLVED" && (
                <button
                  onClick={() => setStatus(m.id, "NEW")}
                  disabled={busyId === m.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase"
                  style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}
                >
                  <RefreshCw size={13} /> {t("fa.reopen")}
                </button>
              )}
            </div>

            <ReplyThread message={m} onReplied={applyReply} />
          </Card>
        ))}
      </div>
    </div>
  );
}
