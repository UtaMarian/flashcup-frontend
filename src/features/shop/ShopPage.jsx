// Lazy-loaded page, split out of App.jsx so it isn't part of the initial bundle.
import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { Zap, TrendingUp, Sparkles, Clock, Gift, Ticket } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono, ErrorNote, SuccessNote, fmtCompact, RESOURCE_ICON, ResourceIcon, IconStat, CoverHeader, COVERS, Loader, useCountdown } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   SHOP — buy energy with cash
   GET /api/players/me/shop, POST /api/players/me/shop/energy
--------------------------------------------------------- */
/* Dark "fantasy shop" surface — a single boxed panel that holds the tabs and grids. */
const SHOP_PANEL = { background: C.ink, border: "1px solid rgba(255,255,255,0.08)" };

const SHOP_CARD = { background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.09)" };

function ShopSectionHead({ icon: Icon, title, note }) {
  return (
    <div className="flex items-start gap-2.5 mb-3">
      <div className="flex items-center justify-center rounded-lg shrink-0 mt-0.5" style={{ width: 30, height: 30, background: "rgba(242,169,59,0.14)" }}>
        <Icon size={16} color={C.amber} />
      </div>
      <div>
        <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{title}</div>
        {note && <div className="text-xs" style={{ color: C.mist, ...font }}>{note}</div>}
      </div>
    </div>
  );
}

function ShopPackTile({ tag, tagTone, iconCell, amount, unitLabel, bonus, priceLabel, onBuy, busy, disabled }) {
  const { t } = useI18n();
  return (
    <div className="relative rounded-xl p-3.5 flex flex-col items-center text-center" style={SHOP_CARD}>
      {tag && (
        <span
          className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide whitespace-nowrap"
          style={{ background: tagTone, color: C.chalk, ...font }}
        >
          {tag}
        </span>
      )}
      {bonus > 0 && (
        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold" style={{ background: "rgba(242,169,59,0.16)", color: C.amber, ...mono }}>
          +{bonus}%
        </span>
      )}
      <div className="mt-2 mb-1"><ResourceIcon cell={iconCell} size={34} /></div>
      <div className="text-xl font-bold" style={{ color: C.chalk, ...mono }}>{amount}</div>
      <div className="text-[10px] uppercase tracking-wide mb-3" style={{ color: C.mist, ...font }}>{unitLabel}</div>
      <button
        onClick={onBuy}
        disabled={busy || disabled}
        className="mt-auto w-full py-2 rounded-lg text-sm font-bold tracking-wide transition-opacity disabled:opacity-40"
        style={{ background: C.amber, color: C.ink, ...font }}
      >
        {busy ? t("shop.buying") : priceLabel}
      </button>
    </div>
  );
}

// Real-money purchases (Stripe) are switched off: the "Buy with real money"
// tab and the Starter Pack are hidden. Flip to true (together with
// REAL_MONEY_SHOP_ENABLED=true on the backend) to turn them back on.
const REAL_MONEY_SHOP_ENABLED = false;

function Shop({ user, onUpdate, onNavigate }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(REAL_MONEY_SHOP_ENABLED ? "money" : "tokens"); // "money" | "tokens"
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const reload = () => api.getShop().then(setData).catch(() => {});
  useEffect(() => {
    api.getShop().then(setData).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const eur = (n) => `${Number(n).toFixed(2)} €`;

  const settle = (r, msg) => { onUpdate(r.user, r.progression); setError(""); setDone(msg); reload(); };

  // Real-money packs (energy / currency / bundle / starter) go through
  // Stripe Checkout: the browser is redirected to Stripe's hosted payment
  // page, and the resources are granted server-side by a webhook once
  // payment is confirmed — never client-side here. See handleStripeReturn
  // below for what happens when the player comes back.
  const buyReal = async (kind, pack) => {
    setBusyId(pack.id); setError(""); setDone("");
    try {
      const { url } = await api.createShopCheckout(kind, pack.id);
      window.location.href = url;
    } catch (e) { setError(e.message); setBusyId(null); }
  };

  // Runs once on mount: if the browser just came back from Stripe Checkout
  // (success_url/cancel_url both point back at the app with a `shop=` query
  // param), report the outcome and, on success, poll briefly for the
  // webhook to finish granting resources (it's normally near-instant, but
  // isn't guaranteed to have landed before the redirect does).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get("shop");
    if (!outcome) return;
    const sessionId = params.get("session_id");
    // Drop ?shop=…&session_id=… through the router so its history state stays intact.
    navigate(window.location.pathname, { replace: true });

    if (outcome === "cancel") { setError(t("shop.paymentCancelled")); return; }
    if (outcome !== "success" || !sessionId) return;

    setDone(t("shop.paymentProcessing"));
    let cancelled = false;
    (async () => {
      for (let attempt = 0; attempt < 6; attempt++) {
        try {
          const order = await api.getShopOrderStatus(sessionId);
          if (cancelled) return;
          if (order.status === "PAID") {
            const parts = [
              order.grant.cash ? `+${fmtCompact(order.grant.cash)} ${t("shop.cash")}` : null,
              order.grant.energy ? `+${fmtCompact(order.grant.energy)} ${t("shop.energyUnit")}` : null,
              order.grant.tokens ? `+${order.grant.tokens} ${t("shop.walletTokens")}` : null,
            ].filter(Boolean).join(" ");
            api.playerMe().then(r => onUpdate(r.user, r.progression)).catch(() => {});
            setDone(t("shop.paymentSuccess", { summary: parts }));
            reload();
            return;
          }
          if (order.status === "FAILED" || order.status === "EXPIRED") {
            setDone(""); setError(t("shop.paymentError"));
            return;
          }
        } catch { /* keep polling — order row may not exist for a beat */ }
        await new Promise(r => setTimeout(r, 1500));
      }
      if (!cancelled) { setDone(""); setError(t("shop.paymentError")); }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buyTokens = async (pack) => {
    setBusyId(pack.id); setError(""); setDone("");
    try {
      const r = await api.buyTokenEnergy(pack.id);
      settle(r, t("shop.purchased", { summary: `+${fmtCompact(r.purchase.energyGained)} ${t("shop.energyUnit")}` }));
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };

  const claimGift = async () => {
    setBusyId("gift"); setError(""); setDone("");
    try {
      const r = await api.claimDailyGift();
      onUpdate(r.user, r.progression); setError("");
      setDone(t("shop.dailyGiftClaimed", { cash: fmtCompact(r.claim.cash), tokens: r.claim.tokens }));
      reload();
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };

  const gift = data?.dailyGift;
  const giftCd = useCountdown(gift && !gift.ready ? gift.availableAt : null);
  const starter = data?.starterPack;
  const showStarter = REAL_MONEY_SHOP_ENABLED && data && !data.starterPackClaimed && starter;

  return (
    <div className="flex flex-col gap-5">
      <CoverHeader image={COVERS.stadion} eyebrow={t("page.shop")} title={t("shop.title")}>
        <IconStat dark iconCell={RESOURCE_ICON.ENERGY} label={t("dash.energy")} value={fmtCompact(user.energy)} />
        <IconStat dark iconCell={RESOURCE_ICON.CASH} label={t("shop.cashAvailable")} value={fmtCompact(user.cash)} />
        <IconStat dark iconCell={RESOURCE_ICON.TOKENS} label={t("shop.walletTokens")} value={fmtCompact(user.tokens)} />
      </CoverHeader>

      {error && <ErrorNote>{error}</ErrorNote>}
      {done && <SuccessNote>{done}</SuccessNote>}

      {/* DAILY GIFT — manual claim */}
      <div className="rounded-2xl p-4 flex items-center gap-4 flex-wrap" style={{ ...SHOP_PANEL, borderLeft: `3px solid ${C.amber}` }}>
        <div className="flex items-center justify-center rounded-xl shrink-0" style={{ width: 46, height: 46, background: "rgba(242,169,59,0.16)" }}>
          <Gift size={22} color={C.amber} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{t("shop.dailyGiftTitle")}</div>
          <div className="text-xs flex items-center gap-1.5 flex-wrap" style={{ color: C.mist, ...font }}>
            {gift ? (
              <>
                <span>+{fmtCompact(gift.cash)}</span><ResourceIcon cell={RESOURCE_ICON.CASH} size={12} />
                <span>+{gift.tokens}</span><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={12} />
              </>
            ) : t("shop.dailyGiftDesc")}
          </div>
          {gift && (() => {
            // Ready → the day about to be claimed; otherwise the streak held so far.
            const day = gift.ready ? gift.nextStreak : gift.streak;
            const lit = Math.min(day, gift.streakCap);
            return (
              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                <span className="flex gap-1" aria-hidden="true">
                  {Array.from({ length: gift.streakCap }, (_, i) => (
                    <span key={i} className="rounded-full" style={{ width: 7, height: 7, background: i < lit ? C.amber : "rgba(255,255,255,0.14)" }} />
                  ))}
                </span>
                <span className="text-[11px] font-bold" style={{ color: C.amber, ...font }}>
                  {t("shop.streak", { n: day, cap: gift.streakCap })}{gift.ready && gift.bonusPct > 0 ? ` · +${gift.bonusPct}%` : ""}
                </span>
              </div>
            );
          })()}
        </div>
        {gift && gift.ready ? (
          <button
            onClick={claimGift}
            disabled={busyId === "gift"}
            className="px-5 py-2 rounded-lg text-sm font-bold tracking-wide transition-opacity disabled:opacity-40"
            style={{ background: C.amber, color: C.ink, ...font }}
          >
            {busyId === "gift" ? t("shop.buying") : t("shop.dailyGiftClaim")}
          </button>
        ) : gift ? (
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg" style={{ background: "rgba(255,255,255,0.05)" }}>
            <Clock size={13} color={C.mist} />
            <span className="text-xs font-bold" style={{ color: C.mist, ...mono }}>{t("shop.dailyGiftNext", { time: giftCd.label })}</span>
          </div>
        ) : null}
      </div>

      {/* STARTER PACK — one-time discounted offer */}
      {showStarter && (
        <div className="rounded-2xl p-4 flex items-center gap-4 flex-wrap" style={{ background: "rgba(242,169,59,0.06)", border: `1px solid ${C.amber}` }}>
          <div className="flex items-center justify-center rounded-xl shrink-0" style={{ width: 46, height: 46, background: "rgba(242,169,59,0.18)" }}>
            <Sparkles size={22} color={C.amber} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.ink, ...font }}>{t("shop.starterTitle")}</div>
            <div className="text-xs mb-1.5" style={{ color: C.slate, ...font }}>{t("shop.starterDesc")}</div>
            <div className="flex items-center gap-2 flex-wrap text-xs font-bold" style={{ color: C.ink, ...mono }}>
              <span className="flex items-center gap-1">+{fmtCompact(starter.cash)}<ResourceIcon cell={RESOURCE_ICON.CASH} size={13} /></span>
              <span className="flex items-center gap-1">+{fmtCompact(starter.energy)}<ResourceIcon cell={RESOURCE_ICON.ENERGY} size={13} /></span>
              <span className="flex items-center gap-1">+{starter.tokens}<ResourceIcon cell={RESOURCE_ICON.TOKENS} size={13} /></span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[11px] line-through" style={{ color: C.slate, ...mono }}>{eur(starter.valueEur)}</div>
              <div className="text-lg font-bold" style={{ color: C.ink, ...mono }}>{eur(starter.priceEur)}</div>
            </div>
            <button
              onClick={() => buyReal("starter", { id: "starter_pack" })}
              disabled={busyId === "starter_pack"}
              className="px-5 py-2.5 rounded-lg text-sm font-bold tracking-wide transition-opacity disabled:opacity-40"
              style={{ background: C.amber, color: C.ink, ...font }}
            >
              {busyId === "starter_pack" ? t("shop.buying") : t("shop.buy")}
            </button>
          </div>
        </div>
      )}

      {loading || !data ? (
        <Loader label={t("shop.loading")} />
      ) : (
        <div className="rounded-2xl p-4 md:p-6 flex flex-col gap-6" style={SHOP_PANEL}>
          {/* TAB STRIP — only shown when there is more than one tab */}
          {REAL_MONEY_SHOP_ENABLED && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl" style={{ background: "rgba(255,255,255,0.05)" }}>
            {[["money", t("shop.tabMoney"), RESOURCE_ICON.CASH], ["tokens", t("shop.tabTokens"), RESOURCE_ICON.TOKENS]].map(([id, label, cell]) => {
              const on = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold uppercase tracking-wide transition-colors"
                  style={{ background: on ? C.amber : "transparent", color: on ? C.ink : C.mist, ...font }}
                >
                  <ResourceIcon cell={cell} size={16} /> {label}
                </button>
              );
            })}
          </div>
          )}

          {REAL_MONEY_SHOP_ENABLED && tab === "money" ? (
            <>
              <div>
                <ShopSectionHead icon={Zap} title={t("shop.energyPacks")} note={t("shop.energyPacksNote")} />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {data.energyPacks.map(p => (
                    <ShopPackTile
                      key={p.id}
                      tag={p.tag === "POPULAR" ? t("shop.tagPopular") : null}
                      tagTone={C.turf}
                      iconCell={RESOURCE_ICON.ENERGY}
                      amount={fmtCompact(p.energy)}
                      unitLabel={t("shop.energyUnit")}
                      bonus={p.bonus}
                      priceLabel={eur(p.priceEur)}
                      busy={busyId === p.id}
                      onBuy={() => buyReal("energy", p)}
                    />
                  ))}
                </div>
              </div>

              <div>
                <ShopSectionHead icon={TrendingUp} title={t("shop.currencyPacks")} note={t("shop.currencyPacksNote")} />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {data.currencyPacks.map(p => (
                    <ShopPackTile
                      key={p.id}
                      tag={p.tag === "BEST_VALUE" ? t("shop.tagBestValue") : null}
                      tagTone={C.red}
                      iconCell={RESOURCE_ICON.CASH}
                      amount={fmtCompact(p.cash)}
                      unitLabel={t("shop.cash")}
                      bonus={p.bonus}
                      priceLabel={eur(p.priceEur)}
                      busy={busyId === p.id}
                      onBuy={() => buyReal("currency", p)}
                    />
                  ))}
                </div>
              </div>

              {/* SUPER VALUE BUNDLE */}
              <div className="rounded-xl p-4 flex items-center gap-4 flex-wrap" style={{ background: "rgba(242,169,59,0.08)", border: "1px solid rgba(242,169,59,0.35)" }}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{t("shop.bundleTitle")}</span>
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold" style={{ background: C.red, color: C.chalk, ...font }}>{t("shop.bundleValue")}</span>
                  </div>
                  <div className="text-xs flex items-center gap-1.5 mt-0.5" style={{ color: C.mist, ...font }}>
                    +{fmtCompact(data.bundle.cash)}<ResourceIcon cell={RESOURCE_ICON.CASH} size={12} />
                    +{fmtCompact(data.bundle.energy)}<ResourceIcon cell={RESOURCE_ICON.ENERGY} size={12} />
                  </div>
                </div>
                <button
                  onClick={() => buyReal("bundle", { id: "bundle_super" })}
                  disabled={busyId === "bundle_super"}
                  className="px-5 py-2.5 rounded-lg text-sm font-bold tracking-wide transition-opacity disabled:opacity-40"
                  style={{ background: C.amber, color: C.ink, ...font }}
                >
                  {busyId === "bundle_super" ? t("shop.buying") : eur(data.bundle.priceEur)}
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <ShopSectionHead icon={Zap} title={t("shop.energyRefills")} note={t("shop.energyRefillsNote")} />
                <div className="flex flex-col gap-2">
                  {data.tokenEnergyPacks.map(p => {
                    const tooPoor = user.tokens < p.tokens;
                    return (
                      <div key={p.id} className="rounded-xl p-3 flex items-center gap-3" style={SHOP_CARD}>
                        <ResourceIcon cell={RESOURCE_ICON.ENERGY} size={26} />
                        <div className="min-w-0 flex-1">
                          <span className="text-sm font-bold" style={{ color: C.chalk, ...mono }}>{fmtCompact(p.energy)}</span>
                          <span className="text-[10px] uppercase tracking-wide ml-1.5" style={{ color: C.mist, ...font }}>{t("shop.energyUnit")}</span>
                          {p.bonus > 0 && (
                            <span className="ml-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold" style={{ background: "rgba(242,169,59,0.16)", color: C.amber, ...mono }}>+{p.bonus}%</span>
                          )}
                        </div>
                        <button
                          onClick={() => buyTokens(p)}
                          disabled={tooPoor || busyId === p.id}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-opacity disabled:opacity-40"
                          style={{ background: "transparent", color: C.amber, border: `1px solid ${C.amber}`, ...font }}
                        >
                          <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={14} />
                          {busyId === p.id ? "…" : tooPoor ? t("shop.notEnoughTokens") : p.tokens}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] mt-2" style={{ color: C.mist, ...font }}>{t("shop.regenNote")}</p>
              </div>

              {/* EARN TOKENS */}
              <div className="rounded-xl p-4 flex items-center gap-4 flex-wrap" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.09)" }}>
                <div className="flex items-center justify-center rounded-xl shrink-0" style={{ width: 44, height: 44, background: "rgba(242,169,59,0.16)" }}>
                  <Ticket size={20} color={C.amber} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{t("shop.earnTokensTitle")}</div>
                  <div className="text-xs" style={{ color: C.mist, ...font }}>{t("shop.earnTokensDesc")}</div>
                </div>
                <button
                  onClick={() => onNavigate?.("events")}
                  className="px-5 py-2.5 rounded-lg text-sm font-bold tracking-wide"
                  style={{ background: C.amber, color: C.ink, ...font }}
                >
                  {t("shop.goToEvents")}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default Shop;
