import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Star, Wallet, Users, Inbox, Eye, Clock, ArrowRight, Tag } from "lucide-react";
import { api } from "../../lib/api";
import {
  C, font, mono, Card, Pill, Tabs, TabSwap, PositionBadge, FlagIcon, Badge, normalizeTeam,
  positionGroup, ResourceIcon, RESOURCE_ICON, fmtCompact, fmtExact, fmtDateShort, ErrorNote, Loader,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   TRANSFER HUB (manager) — header with the club's numbers,
   then sub-tabs: Market · Free agents · Shortlist · Sell ·
   Offers · History. Every player is a responsive card with
   an estimated market value and a bargain / fair / pricey
   verdict on the asking price (transferService.marketValue).
--------------------------------------------------------- */

const VERDICT_STYLE = {
  BARGAIN: { bg: "#E4F1E9", fg: C.turf },
  FAIR: { bg: "#EEF0EC", fg: C.slate },
  PRICEY: { bg: "#FBEDEB", fg: C.red },
};
const OFFER_TONE = { PENDING: "amber", ACCEPTED: "green", DECLINED: "red", EXPIRED: "slate", CANCELLED: "slate" };
const has = (hay, needle) => hay.toLowerCase().includes(needle.trim().toLowerCase());
const hoursLeft = (iso) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 3600000));

function Money({ value, size = 14, bold = true }) {
  return (
    <span className={`inline-flex items-center gap-1 ${bold ? "font-bold" : ""}`} style={mono} title={fmtExact(value)}>
      <ResourceIcon cell={RESOURCE_ICON.CASH} size={size} />{fmtCompact(value)}
    </span>
  );
}

function VerdictTag({ verdict }) {
  const { t } = useI18n();
  if (!verdict) return null;
  const s = VERDICT_STYLE[verdict];
  return (
    <span className="px-1.5 py-0.5 rounded-sm text-[10px] font-bold uppercase tracking-wide" title={t("th.verdictHint")} style={{ background: s.bg, color: s.fg, ...font }}>
      {t(`th.verdict.${verdict}`)}
    </span>
  );
}

function Kpi({ icon: Icon, label, value, sub, accent = C.ink, children }) {
  return (
    <div className="rounded-xl px-4 py-3 flex flex-col gap-1 min-w-0" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
        <Icon size={13} color={accent} />{label}
      </div>
      <div className="text-xl font-bold leading-tight" style={{ color: C.ink, ...mono }}>{value}</div>
      {sub && <div className="text-xs truncate" style={{ color: C.slate, ...font }}>{sub}</div>}
      {children}
    </div>
  );
}

function StarButton({ on, onClick, disabled }) {
  const { t } = useI18n();
  return (
    <button onClick={onClick} disabled={disabled} title={on ? t("th.unwatch") : t("th.watch")} aria-pressed={on}
      className="p-1.5 -m-1.5 rounded-md hover:bg-black/4 disabled:opacity-40">
      <Star size={17} color={on ? C.amberDeep : C.slate} fill={on ? C.amber : "none"} />
    </button>
  );
}

function StatCell({ label, value }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-sm font-bold" style={{ color: C.ink, ...mono }}>{value}</span>
      <span className="text-[10px] uppercase tracking-wide" style={{ color: C.slate, ...font }}>{label}</span>
    </div>
  );
}

/** Responsive player card used by every tab. */
function PlayerCard({ player, club, highlight, star, price, verdict, value, footer, onOpenPlayer, onOpenClub }) {
  const { t } = useI18n();
  return (
    <div className="rounded-xl flex flex-col" style={{ background: C.paper, border: `1.5px solid ${highlight ? C.amber : C.line}`, boxShadow: highlight ? "0 0 0 3px #FFF1D6" : "none" }}>
      <div className="p-4 flex flex-col gap-3 flex-1">
        <div className="flex items-start gap-3">
          <PositionBadge pos={player.position} />
          <div className="min-w-0 flex-1">
            <button onClick={() => onOpenPlayer?.(player.id)} className="text-sm font-bold hover:underline flex items-center gap-1.5 max-w-full text-left" style={{ color: C.ink, ...font }}>
              <FlagIcon nationality={player.nationality} /><span className="truncate">{player.firstName} {player.lastName}</span>
            </button>
            {club
              ? <button onClick={() => onOpenClub?.(club.id)} className="mt-0.5 flex items-center gap-1.5 text-xs hover:underline max-w-full" style={{ color: C.slate, ...font }}>
                  <Badge team={normalizeTeam(club)} size={14} /><span className="truncate">{club.name}</span>
                </button>
              : <div className="mt-0.5 text-xs" style={{ color: C.turf, ...font }}>{t("trf.freeAgent")}</div>}
          </div>
          {star}
        </div>

        <div className="grid grid-cols-4 gap-1 py-2 rounded-lg" style={{ background: "#F7F8F6" }}>
          <StatCell label={t("th.lvl")} value={player.level} />
          <StatCell label={t("th.goals")} value={player.totalGoals ?? 0} />
          <StatCell label={t("th.assists")} value={player.totalAssists ?? 0} />
          <StatCell label={t("th.apps")} value={player.totalMatches ?? 0} />
        </div>

        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-widest" style={{ color: C.slate, ...font }}>{price != null ? t("th.asking") : t("th.value")}</div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-base"><Money value={price != null ? price : value} size={15} /></span>
              <VerdictTag verdict={verdict} />
            </div>
          </div>
          {price != null && value != null && (
            <div className="text-right shrink-0">
              <div className="text-[10px] uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("th.value")}</div>
              <span className="text-xs" style={{ color: C.slate }}><Money value={value} size={12} bold={false} /></span>
            </div>
          )}
        </div>
      </div>
      {footer && <div className="px-4 py-3 flex items-center justify-between gap-2" style={{ borderTop: `1px solid ${C.line}` }}>{footer}</div>}
    </div>
  );
}

function ActionButton({ children, onClick, disabled, tone = "primary" }) {
  const styles = tone === "primary"
    ? { background: C.turf, color: C.chalk }
    : tone === "danger" ? { background: "transparent", color: C.red } : { background: "transparent", color: C.slate };
  return (
    <button onClick={onClick} disabled={disabled}
      className="px-3 py-1.5 rounded-md text-xs font-bold uppercase disabled:opacity-40" style={{ ...styles, ...font }}>
      {children}
    </button>
  );
}

function FilterBar({ children }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg flex-1 min-w-[180px] max-w-sm" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
      <Search size={14} color={C.slate} />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="bg-transparent outline-hidden text-sm w-full" style={{ color: C.ink, ...font }} />
    </div>
  );
}

function Select({ value, onChange, children }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} className="px-3 py-2 rounded-lg text-sm outline-hidden" style={{ background: C.paper, border: `1px solid ${C.line}`, ...font }}>
      {children}
    </select>
  );
}

function PosSelect({ value, onChange }) {
  const { t } = useI18n();
  return (
    <Select value={value} onChange={onChange}>
      {["ALL", "GK", "DEF", "MID", "FWD"].map(g => <option key={g} value={g}>{t(`posgrp.${g}`)}</option>)}
    </Select>
  );
}

function Empty({ children }) {
  return <Card><p className="text-sm text-center py-6" style={{ color: C.slate, ...font }}>{children}</p></Card>;
}

const Grid = ({ children }) => <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{children}</div>;

export default function TransferHub({ onChanged, onOpenPlayer, onOpenClub }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("market");
  const [hub, setHub] = useState(null);
  const [listings, setListings] = useState([]);
  const [freeAgents, setFreeAgents] = useState([]);
  const [shortlist, setShortlist] = useState([]);
  const [offers, setOffers] = useState({ sent: [], incoming: [] });
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);

  // Filters
  const [q, setQ] = useState("");
  const [pos, setPos] = useState("ALL");
  const [verdict, setVerdict] = useState("ALL");
  const [affordable, setAffordable] = useState(false);
  const [sort, setSort] = useState("deal");
  const [histMine, setHistMine] = useState(false);
  const [prices, setPrices] = useState({});

  const load = useCallback(() => Promise.all([
    api.getTransferHub().then(setHub).catch(e => setError(e.message)),
    api.listTransferListings().then(r => setListings(r.listings)).catch(() => {}),
    api.listFreeAgents().then(r => setFreeAgents(r.freeAgents)).catch(() => {}),
    api.getShortlist().then(r => setShortlist(r.shortlist)).catch(() => {}),
    api.listSentTransferOffers().then(r => setOffers({ sent: r.offers || [], incoming: r.incoming || [] })).catch(() => {}),
    api.getTransfers().then(r => setHistory(r.transfers)).catch(() => {}),
  ]), []);
  useEffect(() => { load(); }, [load]);

  const run = async (key, fn) => {
    setBusy(key); setError("");
    try { await fn(); await load(); onChanged?.(); }
    catch (e) { setError(e.message); }
    finally { setBusy(null); }
  };

  const watched = useMemo(() => new Set(shortlist.map(s => s.player.id)), [shortlist]);
  const toggleWatch = (playerId) => run(`star:${playerId}`, () =>
    watched.has(playerId) ? api.removeFromShortlist(playerId) : api.addToShortlist(playerId));
  const star = (playerId) => <StarButton on={watched.has(playerId)} disabled={busy === `star:${playerId}`} onClick={() => toggleWatch(playerId)} />;

  if (!hub) return error ? <ErrorNote>{error}</ErrorNote> : <Loader />;

  const budget = hub.budget ?? 0;
  const myTeamId = hub.teamId;
  const market = listings.filter(l => !l.mine && l.status === "LISTED");
  const incomingByListing = offers.incoming.reduce((m, o) => {
    if (o.status === "PENDING" && o.listing) (m[o.listing.id] ||= []).push(o);
    return m;
  }, {});

  const matchesFilters = (p, clubName = "") =>
    has(`${p.firstName} ${p.lastName} ${clubName}`, q) && (pos === "ALL" || positionGroup(p.position) === pos);

  const marketView = market
    .filter(l => matchesFilters(l.player, l.fromTeam.name))
    .filter(l => verdict === "ALL" || l.verdict === verdict)
    .filter(l => !affordable || l.price <= budget)
    .sort((a, b) =>
      sort === "priceAsc" ? a.price - b.price
      : sort === "priceDesc" ? b.price - a.price
      : sort === "level" ? b.player.level - a.player.level
      : sort === "newest" ? new Date(b.createdAt) - new Date(a.createdAt)
      : a.price / (a.marketValue || 1) - b.price / (b.marketValue || 1));

  const freeView = freeAgents
    .filter(p => matchesFilters(p))
    .sort((a, b) => sort === "level" || sort === "deal" ? b.level - a.level : b.marketValue - a.marketValue);

  const available = shortlist.filter(s => s.status === "LISTED" || s.status === "FREE_AGENT");
  const pendingSent = offers.sent.filter(o => o.status === "PENDING");
  const incomingPending = offers.incoming.filter(o => o.status === "PENDING");

  const count = (n, alert) => n > 0 && (
    <span className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold"
      style={{ background: alert ? C.amber : "#E4E7E0", color: C.ink, ...mono }}>{n}</span>
  );
  const tabs = [
    { id: "market", label: <>{t("th.tab.market")}{count(market.length)}</> },
    { id: "free", label: <>{t("th.tab.free")}{count(freeAgents.length)}</> },
    { id: "shortlist", label: <>{t("th.tab.shortlist")}{count(available.length, true)}</> },
    { id: "squad", label: <>{t("th.tab.squad")}{count(hub.counts.listed)}</> },
    { id: "offers", label: <>{t("th.tab.offers")}{count(pendingSent.length + incomingPending.length, incomingPending.length > 0)}</> },
    { id: "history", label: t("th.tab.history") },
  ];

  const buyButton = (l) => l.myPendingOfferId
    ? <Pill tone="amber">{t("trf.offerSent")}</Pill>
    : <ActionButton onClick={() => run(`buy:${l.id}`, () => api.buyTransferListing(l.id))} disabled={l.price > budget || busy === `buy:${l.id}`}>
        {l.price > budget ? t("trf.insufficientBudget") : t("trf.buy")}
      </ActionButton>;
  const offerButton = (playerId, pendingOfferId) => pendingOfferId
    ? <ActionButton tone="ghost" onClick={() => run(`cancel:${playerId}`, () => api.cancelTransferOffer(pendingOfferId))} disabled={busy === `cancel:${playerId}`}>{t("trf.cancel")}</ActionButton>
    : <ActionButton onClick={() => run(`offer:${playerId}`, () => api.sendTransferOffer(playerId))} disabled={busy === `offer:${playerId}`}>{t("trf.propose")}</ActionButton>;

  const filters = (withPrice) => (
    <FilterBar>
      <SearchBox value={q} onChange={setQ} placeholder={t("trf.searchPlayerClub")} />
      <PosSelect value={pos} onChange={setPos} />
      {withPrice && (
        <Select value={verdict} onChange={setVerdict}>
          <option value="ALL">{t("th.anyPrice")}</option>
          {["BARGAIN", "FAIR", "PRICEY"].map(v => <option key={v} value={v}>{t(`th.verdict.${v}`)}</option>)}
        </Select>
      )}
      <Select value={sort} onChange={setSort}>
        {withPrice
          ? <>
              <option value="deal">{t("th.sortDeal")}</option>
              <option value="newest">{t("th.sortNewest")}</option>
              <option value="priceAsc">{t("th.sortPriceAsc")}</option>
              <option value="priceDesc">{t("th.sortPriceDesc")}</option>
              <option value="level">{t("th.sortLevel")}</option>
            </>
          : <>
              <option value="level">{t("th.sortLevel")}</option>
              <option value="value">{t("th.value")}</option>
            </>}
      </Select>
      {withPrice && (
        <label className="inline-flex items-center gap-2 text-sm cursor-pointer select-none" style={{ color: C.ink, ...font }}>
          <input type="checkbox" checked={affordable} onChange={e => setAffordable(e.target.checked)} />{t("th.affordable")}
        </label>
      )}
    </FilterBar>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Header — the four numbers a manager checks first */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi icon={Wallet} accent={C.amberDeep} label={t("th.kpiBudget")} value={<Money value={budget} size={18} />} />
        <Kpi icon={Users} label={t("th.kpiSquad")} value={`${hub.squadCount}/${hub.squadLimit}`}>
          <div className="h-1.5 rounded-full overflow-hidden mt-1" style={{ background: "#E4E7E0" }}>
            <div className="h-full rounded-full" style={{ width: `${(hub.squadCount / hub.squadLimit) * 100}%`, background: hub.squadCount >= hub.squadLimit ? C.red : C.turf }} />
          </div>
        </Kpi>
        <Kpi icon={Inbox} label={t("th.kpiOffers")} value={pendingSent.length + incomingPending.length}
          sub={t("th.kpiOffersSub", { sent: pendingSent.length, incoming: incomingPending.length })} />
        <Kpi icon={Eye} accent={available.length ? C.amberDeep : C.slate} label={t("th.kpiShortlist")}
          value={`${available.length}/${shortlist.length}`} sub={t("th.kpiShortlistSub")} />
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {error && <ErrorNote>{error}</ErrorNote>}

      <TabSwap k={tab} className="flex flex-col gap-4">
        {tab === "market" && <>
          {filters(true)}
          {marketView.length === 0 ? <Empty>{t("trf.noOnMarket")}</Empty> : (
            <Grid>
              {marketView.map(l => (
                <PlayerCard key={l.id} player={l.player} club={l.fromTeam} price={l.price} value={l.marketValue} verdict={l.verdict}
                  highlight={l.shortlisted} star={star(l.player.id)} onOpenPlayer={onOpenPlayer} onOpenClub={onOpenClub}
                  footer={<>
                    <span className="text-xs inline-flex items-center gap-1" style={{ color: C.slate, ...font }}><Clock size={12} />{fmtDateShort(l.createdAt)}</span>
                    {buyButton(l)}
                  </>} />
              ))}
            </Grid>
          )}
        </>}

        {tab === "free" && <>
          {filters(false)}
          <p className="text-xs" style={{ color: C.slate, ...font }}>{t("trf.freeAgentsNote")}</p>
          {freeView.length === 0 ? <Empty>{t("trf.noFreeAgents")}</Empty> : (
            <Grid>
              {freeView.map(p => (
                <PlayerCard key={p.id} player={p} value={p.marketValue} highlight={p.shortlisted} star={star(p.id)} onOpenPlayer={onOpenPlayer}
                  footer={<>
                    <span className="text-xs" style={{ color: C.turf, ...font }}>{t("trf.free")}</span>
                    {offerButton(p.id, p.pendingOfferId)}
                  </>} />
              ))}
            </Grid>
          )}
        </>}

        {tab === "shortlist" && (shortlist.length === 0 ? <Empty>{t("th.shortlistEmpty")}</Empty> : (
          <Grid>
            {[...shortlist]
              .sort((a, b) => Number(b.status === "LISTED" || b.status === "FREE_AGENT") - Number(a.status === "LISTED" || a.status === "FREE_AGENT"))
              .map(s => {
                const avail = s.status === "LISTED" || s.status === "FREE_AGENT";
                const listingRow = s.listing && market.find(l => l.id === s.listing.id);
                return (
                  <PlayerCard key={s.player.id} player={s.player} club={s.player.team} highlight={avail}
                    price={s.listing?.price ?? null} value={s.player.marketValue} verdict={s.listing?.verdict}
                    star={star(s.player.id)} onOpenPlayer={onOpenPlayer} onOpenClub={onOpenClub}
                    footer={<>
                      <Pill tone={avail ? "amber" : "slate"}>{avail ? t("th.availableNow") : t(`th.status.${s.status}`)}</Pill>
                      {s.status === "LISTED" && listingRow && buyButton(listingRow)}
                      {s.status === "FREE_AGENT" && offerButton(s.player.id, s.pendingOfferId)}
                    </>} />
                );
              })}
          </Grid>
        ))}

        {tab === "squad" && <>
          <p className="text-xs" style={{ color: C.slate, ...font }}>{t("th.squadNote")}</p>
          <Grid>
            {hub.squad.filter(p => !p.isBot).map(p => {
              const listing = p.listing;
              const bids = listing ? (incomingByListing[listing.id] || []) : [];
              const raw = prices[p.id] ?? "";
              const priceNum = Math.trunc(Number(raw));
              const previewVerdict = priceNum >= 1 ? (priceNum / p.marketValue <= 0.85 ? "BARGAIN" : priceNum / p.marketValue <= 1.15 ? "FAIR" : "PRICEY") : null;
              return (
                <PlayerCard key={p.id} player={p} value={p.marketValue} price={listing?.price ?? null}
                  verdict={listing ? (listing.price / p.marketValue <= 0.85 ? "BARGAIN" : listing.price / p.marketValue <= 1.15 ? "FAIR" : "PRICEY") : null}
                  highlight={bids.length > 0} onOpenPlayer={onOpenPlayer}
                  star={listing ? <Tag size={16} color={C.amberDeep} /> : null}
                  footer={listing ? <>
                    <span className="text-xs" style={{ color: bids.length ? C.amberDeep : C.slate, ...font }}>
                      {bids.length ? t("th.bids", { n: bids.length }) : t("th.noBids")}
                    </span>
                    <ActionButton tone="danger" onClick={() => run(`wd:${listing.id}`, () => api.withdrawTransferListing(listing.id))} disabled={busy === `wd:${listing.id}`}>{t("trf.withdraw")}</ActionButton>
                  </> : <>
                    <div className="flex items-center gap-2 min-w-0">
                      <input type="number" min="1" value={raw} placeholder={String(p.marketValue)}
                        onChange={e => setPrices(s => ({ ...s, [p.id]: e.target.value }))}
                        className="w-24 px-2 py-1.5 rounded-md text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...mono }} />
                      {previewVerdict ? <VerdictTag verdict={previewVerdict} /> : <span className="text-[11px] truncate" style={{ color: C.slate, ...font }}>{t("th.priceHint", { value: fmtCompact(p.marketValue) })}</span>}
                    </div>
                    <ActionButton disabled={busy === `list:${p.id}`}
                      onClick={() => run(`list:${p.id}`, () => api.createTransferListing(p.id, priceNum >= 1 ? priceNum : p.marketValue)
                        .then(() => setPrices(s => ({ ...s, [p.id]: "" }))))}>{t("trf.list")}</ActionButton>
                  </>} />
              );
            })}
          </Grid>
        </>}

        {tab === "offers" && <>
          <p className="text-xs inline-flex items-center gap-1.5" style={{ color: C.slate, ...font }}><Clock size={12} />{t("th.ttlNote", { h: hub.offerTtlHours })}</p>
          <OfferList title={t("th.offersSent")} offers={offers.sent} mode="sent" busy={busy}
            onCancel={(o) => run(`cancelOffer:${o.id}`, () => api.cancelTransferOffer(o.id))} onOpenPlayer={onOpenPlayer} />
          <OfferList title={t("th.offersIncoming")} note={t("th.offersIncomingNote")} offers={offers.incoming} mode="incoming" onOpenPlayer={onOpenPlayer} />
        </>}

        {tab === "history" && <>
          <FilterBar>
            <SearchBox value={q} onChange={setQ} placeholder={t("trf.searchPlayerClub")} />
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer select-none" style={{ color: C.ink, ...font }}>
              <input type="checkbox" checked={histMine} onChange={e => setHistMine(e.target.checked)} />{t("th.onlyMine")}
            </label>
          </FilterBar>
          <HistoryList onOpenPlayer={onOpenPlayer} myTeamId={myTeamId}
            rows={history
              .filter(h => has(`${h.player.firstName} ${h.player.lastName} ${h.toTeam.name} ${h.fromTeam?.name || ""}`, q))
              .filter(h => !histMine || h.toTeam.id === myTeamId || h.fromTeam?.id === myTeamId)} />
        </>}
      </TabSwap>
    </div>
  );
}

function OfferList({ title, note, offers, mode, busy, onCancel, onOpenPlayer }) {
  const { t } = useI18n();
  return (
    <Card style={{ padding: 0 }}>
      <div className="px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{title}</h3>
        {note && <p className="text-[11px] mt-0.5" style={{ color: C.slate, ...font }}>{note}</p>}
      </div>
      {offers.length === 0 && <p className="text-sm p-5" style={{ color: C.slate, ...font }}>{t("th.noOffers")}</p>}
      {offers.map(o => {
        const counterpart = mode === "sent" ? o.fromTeam : o.toTeam;
        return (
          <div key={o.id} className="flex items-center gap-3 px-5 py-3 flex-wrap" style={{ borderBottom: `1px solid ${C.line}` }}>
            <PositionBadge pos={o.targetUser.position} size="xs" />
            <div className="min-w-0 flex-1">
              <button onClick={() => onOpenPlayer?.(o.targetUser.id)} className="text-sm font-semibold hover:underline" style={{ color: C.turf, ...font }}>
                {o.targetUser.firstName} {o.targetUser.lastName}
              </button>
              <div className="text-xs flex items-center gap-1.5 flex-wrap" style={{ color: C.slate, ...font }}>
                <span>{t(`th.kind.${o.kind}`)}</span>
                {counterpart && <><ArrowRight size={11} /><span>{counterpart.name}</span></>}
                <span>· {fmtDateShort(o.createdAt)}</span>
                {o.status === "PENDING" && o.expiresAt && <span>· {t("th.expiresIn", { h: hoursLeft(o.expiresAt) })}</span>}
              </div>
            </div>
            <span className="text-sm">{o.fee > 0 ? <Money value={o.fee} /> : <span style={{ color: C.turf, ...font }}>{t("trf.free")}</span>}</span>
            <Pill tone={OFFER_TONE[o.status] || "slate"}>{t(`th.offerStatus.${o.status}`)}</Pill>
            {mode === "sent" && o.status === "PENDING" && (
              <ActionButton tone="ghost" onClick={() => onCancel(o)} disabled={busy === `cancelOffer:${o.id}`}>{t("trf.cancel")}</ActionButton>
            )}
          </div>
        );
      })}
    </Card>
  );
}

function HistoryList({ rows, myTeamId, onOpenPlayer }) {
  const { t } = useI18n();
  if (rows.length === 0) return <Empty>{t("trf.noTransfers")}</Empty>;
  return (
    <Card style={{ padding: 0 }}>
      {rows.map(h => {
        const mine = h.toTeam.id === myTeamId || h.fromTeam?.id === myTeamId;
        return (
          <div key={h.id} className="flex items-center gap-3 px-5 py-3 flex-wrap" style={{ borderBottom: `1px solid ${C.line}`, background: mine ? "#FFFBF2" : "transparent" }}>
            <PositionBadge pos={h.player.position} size="xs" />
            <div className="min-w-0 flex-1 text-sm" style={{ color: C.ink, ...font }}>
              <button onClick={() => onOpenPlayer?.(h.player.id)} className="font-semibold hover:underline" style={{ color: C.turf }}>{h.player.firstName} {h.player.lastName}</button>
              <div className="text-xs flex items-center gap-1.5 flex-wrap" style={{ color: C.slate }}>
                {h.fromTeam ? <><Badge team={normalizeTeam(h.fromTeam)} size={14} />{h.fromTeam.name}</> : t("trf.freeAgent")}
                <ArrowRight size={11} />
                <Badge team={normalizeTeam(h.toTeam)} size={14} />{h.toTeam.name}
              </div>
            </div>
            <span className="text-sm">{h.fee > 0 ? <Money value={h.fee} /> : <span style={{ color: C.turf, ...font }}>{t("trf.free")}</span>}</span>
            <span className="text-xs w-14 text-right" style={{ color: C.slate, ...mono }}>{fmtDateShort(h.createdAt)}</span>
          </div>
        );
      })}
    </Card>
  );
}
