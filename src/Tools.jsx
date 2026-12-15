// Tools.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Smartphone,
  Bitcoin,
  ArrowRight,
  ChevronDown,
  Check,
  Wrench,
  RefreshCw
} from "lucide-react";
import { CryptoGiftCalculator, CALC_CURRENCIES } from "./CardGod";

const RAW_API_BASE =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE) ||
  "http://localhost:5000";
const API_BASE = RAW_API_BASE.replace(/\/+$/, "");
const API_BASE_URL = `${API_BASE}/api`;
const ESIM_API_BASE_URL = API_BASE;

const MARKET_SESSION_CACHE_KEY = "cardnext_market_rates_v1";
const MARKET_SESSION_TTL = 5 * 60 * 1000;
const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";

export const TOOL_CURRENCIES = [
  { currency: "NGN", name: "Nigerian Naira", flagCode: "ng", rateToUSD: 1 / 1500, symbol: "₦" },
  { currency: "USD", name: "US Dollar", flagCode: "us", rateToUSD: 1.0, symbol: "$" },
  { currency: "GBP", name: "British Pound", flagCode: "gb", rateToUSD: 1.28, symbol: "£" },
  { currency: "EUR", name: "Euro", flagCode: "eu", rateToUSD: 1.08, symbol: "€" },
  { currency: "CAD", name: "Canadian Dollar", flagCode: "ca", rateToUSD: 0.73, symbol: "CA$" },
  { currency: "GHS", name: "Ghanaian Cedi", flagCode: "gh", rateToUSD: 0.075, symbol: "GH₵" },
  { currency: "RMB", name: "Chinese Yuan", flagCode: "cn", rateToUSD: 1 / 7.25, symbol: "¥" }
];

function getCardMeta(name) {
  const lower = (name || "").toLowerCase();
  if (lower.includes("apple") || lower.includes("itunes")) return { slug: "itunes", emoji: "🍎", priority: 100 };
  if (lower.includes("amazon")) return { slug: "amazon", emoji: "📦", priority: 95 };
  if (lower.includes("steam")) return { slug: "steam", emoji: "🎮", priority: 90 };
  if (lower.includes("google") || lower.includes("play")) return { slug: "google-play", emoji: "▶️", priority: 85 };
  if (lower.includes("sephora")) return { slug: "sephora", emoji: "💄", priority: 80 };
  if (lower.includes("roblox")) return { slug: "roblox", emoji: "🧱", priority: 78 };
  if (lower.includes("vanilla") || lower.includes("visa") || lower.includes("mastercard")) return { slug: "vanilla", emoji: "💳", priority: 76 };
  if (lower.includes("american express") || lower.includes("amex")) return { slug: "amex", emoji: "💳", priority: 75 };
  if (lower.includes("nike")) return { slug: "nike", emoji: "👟", priority: 72 };
  if (lower.includes("xbox")) return { slug: "xbox", emoji: "🟢", priority: 70 };
  if (lower.includes("playstation") || lower.includes("psn")) return { slug: "playstation", emoji: "🎮", priority: 68 };
  if (lower.includes("footlocker")) return { slug: "footlocker", emoji: "👟", priority: 65 };
  if (lower.includes("lululemon")) return { slug: "lululemon", emoji: "🧘", priority: 62 };
  if (lower.includes("macy")) return { slug: "macys", emoji: "🛍️", priority: 60 };
  if (lower.includes("nordstrom")) return { slug: "nordstrom", emoji: "👜", priority: 58 };
  if (lower.includes("walmart")) return { slug: "walmart", emoji: "🛒", priority: 55 };
  if (lower.includes("ebay")) return { slug: "ebay", emoji: "🏷️", priority: 50 };
  return { slug: "giftcard", emoji: "🎁", priority: 10 };
}

function getFlagFromCountryName(name = "") {
  const lower = String(name).toLowerCase();
  if (lower.includes("united states") || lower === "usa") return "🇺🇸";
  if (lower.includes("united kingdom") || lower === "uk") return "🇬🇧";
  if (lower.includes("emirates") || lower === "uae") return "🇦🇪";
  if (lower.includes("canada")) return "🇨🇦";
  if (lower.includes("france")) return "🇫🇷";
  if (lower.includes("germany")) return "🇩🇪";
  if (lower.includes("nigeria")) return "🇳🇬";
  return "🌐";
}

function parsePlanSizeToGb(planSizeStr = "", fallbackGb = 1.0) {
  const match = String(planSizeStr).match(/(\d+(?:\.\d+)?)\s*(MB|GB)/i);
  if (!match) {
    const numOnly = parseFloat(planSizeStr);
    return Number.isFinite(numOnly) && numOnly > 0 ? numOnly : fallbackGb;
  }
  const value = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  if (!Number.isFinite(value) || value <= 0) return fallbackGb;
  return unit === "MB" ? value / 1024 : value;
}

function mapOrdersToActiveSims(history = []) {
  if (!Array.isArray(history) || history.length === 0) return [];

  const topupBonusByIccid = {};
  history.forEach((order) => {
    if (order?.status === "TOPUP_SUCCESS" && order?.iccid) {
      const addedGb = parsePlanSizeToGb(order.plan_size, 0);
      topupBonusByIccid[order.iccid] = (topupBonusByIccid[order.iccid] || 0) + addedGb;
    }
  });

  const primaryOrders = history.filter((order) => order?.status !== "TOPUP_SUCCESS");
  return primaryOrders.map((order, idx) => {
    const baseGb = parsePlanSizeToGb(order.plan_size, 1.0);
    const extraGb = order.iccid ? topupBonusByIccid[order.iccid] || 0 : 0;
    const expiryMatch = String(order.plan_size || "").match(/(\d+\s*Days?)/i);

    return {
      id: order.id ? `sim-${order.id}` : `sim-idx-${idx}`,
      orderId: order.id,
      country: order.country_name || "International",
      flag: getFlagFromCountryName(order.country_name),
      plan: order.plan_size || "1 GB",
      status: "Active",
      dataUsed: 0.0,
      dataTotal: Number((baseGb + extraGb).toFixed(2)),
      expiry: expiryMatch ? expiryMatch[1] : "30 Days",
      iccid: order.iccid || ""
    };
  });
}

function readWalletCache() {
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStoredUserId(propUserId, currentUser) {
  if (propUserId) return propUserId;
  if (currentUser?.id) return currentUser.id;
  try {
    const u = JSON.parse(localStorage.getItem("cardnext_user") || "null");
    if (u?.id) return u.id;
  } catch {}
  const id = localStorage.getItem("userId");
  return id && id !== "null" && id !== "undefined" ? id : null;
}

async function readJsonIfOk(response) {
  if (!response || !response.ok) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function CurrencyIcon({ currency, size = 22 }) {
  const c = currency || TOOL_CURRENCIES[0];
  const code = (c.flagCode || "ng").toLowerCase();
  const [sourceIndex, setSourceIndex] = useState(0);
  const sources = [
    `https://cdn.jsdelivr.net/gh/HatScripts/circle-flags/flags/${code}.svg`,
    `https://flagcdn.com/w80/${code}.png`
  ];

  useEffect(() => {
    setSourceIndex(0);
  }, [code]);

  if (sourceIndex >= sources.length) {
    return (
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "50%",
          background: "#713b17",
          color: "#fff",
          display: "grid",
          placeItems: "center",
          fontSize: `${Math.max(9, Math.round(size * 0.42))}px`,
          fontWeight: "800",
          flexShrink: 0,
          border: "1px solid rgba(255,255,255,0.2)"
        }}
      >
        {c.currency}
      </div>
    );
  }

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        overflow: "hidden",
        background: "#fff",
        border: "1px solid rgba(0,0,0,0.08)"
      }}
    >
      <img
        src={sources[sourceIndex]}
        alt={c.currency || "Currency"}
        onError={() => setSourceIndex((prev) => prev + 1)}
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />
    </div>
  );
}

function CoinsIcon({ symbol, size = 24 }) {
  const sym = (symbol || "").toLowerCase().trim();
  const upperSym = (symbol || "").toUpperCase();
  const [imgError, setImgError] = useState(false);
  const iconUrl = `https://cdn.jsdelivr.net/gh/atomiclabs/cryptocurrency-icons@0.18.1/svg/color/${sym}.svg`;

  useEffect(() => {
    setImgError(false);
  }, [sym]);

  if (!sym || imgError) {
    let bg = "#eaf3ff",
      color = "#4288d6";
    if (upperSym === "BTC") {
      bg = "#fff1dc";
      color = "#c57c23";
    } else if (upperSym === "ETH") {
      bg = "#f0eaff";
      color = "#8160c7";
    } else if (upperSym === "SOL") {
      bg = "#f3efff";
      color = "#9945FF";
    } else if (upperSym === "USDT" || upperSym === "USDC") {
      bg = "#e7f7ef";
      color = "#169b6b";
    }
    return (
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "50%",
          background: bg,
          color,
          display: "grid",
          placeItems: "center",
          fontSize: `${Math.max(7.5, Math.round(size * 0.35))}px`,
          fontWeight: "800",
          flexShrink: 0
        }}
      >
        {upperSym.slice(0, 3)}
      </div>
    );
  }

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        overflow: "hidden",
        background: "#fff",
        border: "1px solid #eee"
      }}
    >
      <img
        src={iconUrl}
        alt={upperSym}
        onError={() => setImgError(true)}
        style={{
          width: `${Math.round(size * 0.72)}px`,
          height: `${Math.round(size * 0.72)}px`,
          objectFit: "contain"
        }}
      />
    </div>
  );
}

function GiftCardIcon({ name }) {
  const meta = getCardMeta(name);

  return (
    <div
      style={{
        width: "24px",
        height: "24px",
        borderRadius: "50%",
        background: "#fbf2df",
        color: "#8c522b",
        display: "grid",
        placeItems: "center",
        fontSize: "12px",
        flexShrink: 0,
        border: "1px solid #f0e2cd"
      }}
    >
      {meta.emoji || "🎁"}
    </div>
  );
}

export function ActiveEsimWidget({ activeEsims, isLoadingEsims, setActivePage }) {
  const simsArray = Array.isArray(activeEsims) ? activeEsims : [];

  return (
    <section className="card widget-card compact-widget-card stretch-widget">
      <div className="section-heading compact-section-heading">
        <div>
          <span className="section-kicker compact-kicker">
            <Smartphone size={11} /> CONNECTIVITY
          </span>
          <h3>Active eSIM Data Passes</h3>
          <p>Ongoing roaming packages</p>
        </div>
        <button
          type="button"
          className="text-button"
          onClick={() => setActivePage && setActivePage("Global eSIMs")}
        >
          {simsArray.length > 0 ? "View All" : "Buy eSIM"} <ArrowRight size={13} />
        </button>
      </div>

      {isLoadingEsims && simsArray.length === 0 ? (
        <div className="empty-state compact-empty">Loading active eSIMs...</div>
      ) : simsArray.length > 0 ? (
        <div className="esim-widget-list stretch-esim-list">
          {simsArray.slice(0, 2).map((sim, idx) => {
            const safeTotal = Number(sim.dataTotal) || 0;
            const safeUsed = Number(sim.dataUsed) || 0;
            const usagePercent =
              safeTotal > 0
                ? Math.min(100, Math.max(0, Math.round((safeUsed / safeTotal) * 100)))
                : 0;
            const statusClass = String(sim.status || "Active").toLowerCase();

            return (
              <div
                className="esim-pass-item compact-esim-item stretch-esim-item"
                key={sim.id || sim.iccid || idx}
                onClick={() => setActivePage && setActivePage("Global eSIMs")}
                style={{ cursor: "pointer" }}
              >
                <div className="esim-pass-header">
                  <div className="esim-country-info">
                    <span className="esim-flag">{sim.flag || "🌐"}</span>
                    <strong>{sim.country || "International"} eSIM</strong>
                  </div>
                  <span
                    className={`esim-status-pill ${statusClass === "expired" ? "expired" : ""}`}
                  >
                    {sim.status || "Active"}
                  </span>
                </div>
                <div className="esim-progress-info">
                  <span>
                    Plan: <strong>{sim.plan || `${safeTotal} GB`}</strong> · {safeUsed} /{" "}
                    {safeTotal} GB
                  </span>
                  <span>
                    Valid: <strong>{sim.expiry || "30 Days"}</strong>
                  </span>
                </div>
                <div className="esim-progress-bar-bg">
                  <div
                    className="esim-progress-bar-fill"
                    style={{ width: `${usagePercent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty-esim-state compact-empty-esim">
          <div className="empty-esim-icon">
            <Smartphone size={15} />
          </div>
          <div>
            <strong>No active eSIM passes</strong>
            <p>Purchase a global data plan to track live usage.</p>
          </div>
          <button
            type="button"
            className="compact-inline-cta"
            onClick={() => setActivePage && setActivePage("Global eSIMs")}
          >
            Buy eSIM <ArrowRight size={12} />
          </button>
        </div>
      )}
    </section>
  );
}

export function WealthAndAssetsMarketWidget({
  setActivePage,
  cryptoRates,
  giftCardRates,
  loadingMarket,
  globalCurrency,
  cryptoBalance,
  balanceVisible
}) {
  const [marketTab, setMarketTab] = useState("crypto");
  const safeCrypto = Number(cryptoBalance) || 0;
  const activeCurrency = globalCurrency || TOOL_CURRENCIES[0];

  const convertRate = (amountInNGN) => {
    const amountInUSD = amountInNGN * TOOL_CURRENCIES[0].rateToUSD;
    return activeCurrency.currency === "NGN"
      ? amountInNGN
      : amountInUSD / (activeCurrency.rateToUSD || 1);
  };

  const formattedCryptoVault = `${activeCurrency.symbol}${convertRate(safeCrypto).toLocaleString(
    undefined,
    { minimumFractionDigits: 2, maximumFractionDigits: 2 }
  )}`;

  return (
    <section className="card widget-card executive-market-card compact-widget-card stretch-widget">
      <div className="section-heading market-heading-wrap compact-section-heading">
        <div>
          <span className="section-kicker compact-kicker">
            <Bitcoin size={11} /> WEALTH &amp; ASSETS
          </span>
          <h3>Live Market Rates</h3>
          <p>Real-time feeds in {activeCurrency.currency}</p>
        </div>
        <div className="calc-mode-switch compact-switch">
          <button
            type="button"
            className={marketTab === "crypto" ? "active" : ""}
            onClick={() => setMarketTab("crypto")}
          >
            Crypto
          </button>
          <button
            type="button"
            className={marketTab === "giftcards" ? "active" : ""}
            onClick={() => setMarketTab("giftcards")}
          >
            Gift Cards
          </button>
        </div>
      </div>

      {marketTab === "crypto" && (
        <div className="crypto-vault-banner compact-vault-banner">
          <div className="crypto-banner-left">
            <span className="crypto-banner-badge">
              <Bitcoin size={13} />
            </span>
            <div>
              <small>YOUR CRYPTO VAULT</small>
              <strong className="tabular-nums">
                {balanceVisible ? formattedCryptoVault : `${activeCurrency.symbol} ••••••`}
              </strong>
            </div>
          </div>
          <span className="crypto-banner-pill">{cryptoRates.length} Pairs</span>
        </div>
      )}

      <div className="pane-animated-wrap stretch-pane-wrap">
        {marketTab === "crypto" ? (
          <div
            key="crypto"
            className="market-list-container compact-market-list stretch-market-list no-scrollbar pane-fade-in"
          >
            <div className="rates-sleek-list compact-rates-list">
              {cryptoRates.map((c) => (
                <div className="rate-sleek-row crypto-rate-row compact-rate-row" key={c.symbol}>
                  <div className="rate-currency">
                    <CoinsIcon symbol={c.symbol} size={22} />
                    <div className="rate-asset-stack">
                      <strong>{c.name}</strong>
                      <small>
                        {c.symbol} · {c.defaultNetwork || "Spot"}
                      </small>
                    </div>
                  </div>
                  <div className="rate-price-col">
                    <span className="tabular-nums">
                      {activeCurrency.symbol}
                      {convertRate(Number(c.displayRateForUser) || 0).toLocaleString(undefined, {
                        maximumFractionDigits: 2
                      })}
                    </span>
                    <small>/ $100</small>
                  </div>
                  <small className="live-tag">Live</small>
                </div>
              ))}
              {cryptoRates.length === 0 && !loadingMarket && (
                <div className="empty-state compact-empty">No crypto rates available right now.</div>
              )}
              {loadingMarket && cryptoRates.length === 0 && (
                <div className="empty-state compact-empty">Loading live crypto feeds...</div>
              )}
            </div>
          </div>
        ) : (
          <div
            key="giftcards"
            className="market-list-container compact-market-list stretch-market-list no-scrollbar pane-fade-in"
          >
            <div className="rates-sleek-list compact-rates-list">
              {giftCardRates.map((b) => (
                <div className="rate-sleek-row compact-rate-row" key={b.id || b.slug || b.name}>
                  <div className="rate-currency">
                    <GiftCardIcon name={b.name} />
                    <strong>{b.name}</strong>
                  </div>
                  <span className="tabular-nums">
                    {activeCurrency.symbol}
                    {convertRate(Number(b.rate) || 0).toLocaleString(undefined, {
                      maximumFractionDigits: 2
                    })}
                    /$
                  </span>
                  <small className="live-tag">Top Traded</small>
                </div>
              ))}
              {giftCardRates.length === 0 && !loadingMarket && (
                <div className="empty-state compact-empty">No gift card rates available right now.</div>
              )}
              {loadingMarket && giftCardRates.length === 0 && (
                <div className="empty-state compact-empty">Loading top traded gift card feeds...</div>
              )}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        className="text-button compact-market-footer-btn"
        onClick={() =>
          setActivePage && setActivePage(marketTab === "crypto" ? "Crypto & RWA" : "Gift Cards")
        }
      >
        View full exchange marketplace <ArrowRight size={13} />
      </button>
    </section>
  );
}

export function AdvancedCalculator({
  setActivePage,
  cryptoRates,
  giftCardRates,
  globalCurrency
}) {
  const defaultCurrency = globalCurrency || TOOL_CURRENCIES[0];

  const [mode, setMode] = useState("crypto");
  const [coin, setCoin] = useState("BTC");
  const [cardBrand, setCardBrand] = useState("apple");
  const [payoutCurrency, setPayoutCurrency] = useState(defaultCurrency);
  const [amount, setAmount] = useState("0.25");
  const [flipping, setFlipping] = useState(false);
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);

  const currencyPickerRef = useRef(null);

  useEffect(() => {
    if (globalCurrency?.currency) {
      setPayoutCurrency(globalCurrency);
    }
  }, [globalCurrency]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (currencyPickerRef.current && !currencyPickerRef.current.contains(e.target)) {
        setCurrencyMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleCycleCurrency = useCallback(() => {
    setFlipping(true);
    window.setTimeout(() => setFlipping(false), 380);
    setPayoutCurrency((prev) => {
      const idx = TOOL_CURRENCIES.findIndex((c) => c.currency === prev?.currency);
      const nextIdx = idx >= 0 ? (idx + 1) % TOOL_CURRENCIES.length : 0;
      return TOOL_CURRENCIES[nextIdx];
    });
  }, []);

  // displayRateForUser is payout per $100 in NGN; convert into per-unit USD for CryptoGiftCalculator
  const normalizedCryptoRates = useMemo(() => {
    if (!Array.isArray(cryptoRates) || cryptoRates.length === 0) return null;
    const ngnPerUsd = CALC_CURRENCIES?.NGN?.fromUsd || 1620;
    return cryptoRates.slice(0, 4).map((item) => {
      const sym = String(item.symbol || "").toUpperCase();
      const ratePer100Ngn = Number(item.displayRateForUser) || 0;
      const usdPer100 = ngnPerUsd > 0 ? ratePer100Ngn / ngnPerUsd : 100;
      const unitUsd =
        sym === "BTC"
          ? Math.max(1, usdPer100)
          : sym === "ETH"
          ? Math.max(1, usdPer100)
          : sym === "SOL"
          ? Math.max(1, usdPer100)
          : Math.max(0.01, usdPer100 / 100);
      return {
        ...item,
        symbol: sym,
        displayRateForUser: unitUsd * ngnPerUsd * 100
      };
    });
  }, [cryptoRates]);

  return (
    <section
      className="card currency-card executive-calc-card compact-calc-card stretch-calc-card"
      id="advanced-calculator"
    >
      <div className="cg-calc-section-inner">
        <div className="cg-calc-glow-halo" aria-hidden="true" />
        <div className="cg-tools-currency-bar" ref={currencyPickerRef}>
          <button
            type="button"
            className="cg-fx-picker-btn"
            onClick={() => setCurrencyMenuOpen((prev) => !prev)}
            aria-label="Select payout currency"
          >
            <CurrencyIcon currency={payoutCurrency} size={15} />
            <span>{payoutCurrency?.currency || "NGN"}</span>
            <ChevronDown size={13} />
          </button>

          {currencyMenuOpen && (
            <div className="picker-dropdown cg-fx-dropdown">
              <div className="picker-list no-scrollbar">
                {TOOL_CURRENCIES.map((curr) => (
                  <button
                    key={curr.currency}
                    type="button"
                    className={`picker-item ${
                      payoutCurrency?.currency === curr.currency ? "active" : ""
                    }`}
                    onClick={() => {
                      setPayoutCurrency(curr);
                      setCurrencyMenuOpen(false);
                    }}
                  >
                    <CurrencyIcon currency={curr} size={18} />
                    <div className="item-info">
                      <strong>{curr.currency}</strong>
                      <small>{curr.name}</small>
                    </div>
                    {payoutCurrency?.currency === curr.currency && (
                      <Check size={13} className="item-check" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <CryptoGiftCalculator
          mode={mode}
          setMode={setMode}
          coin={coin}
          setCoin={setCoin}
          cardBrand={cardBrand}
          setCardBrand={setCardBrand}
          currency={payoutCurrency?.currency || "NGN"}
          amount={amount}
          setAmount={setAmount}
          flipping={flipping}
          onCycleCurrency={handleCycleCurrency}
          onNavigateProduct={(pageName) => setActivePage && setActivePage(pageName)}
          isPrimaryPane
          liveCryptoRates={normalizedCryptoRates}
          liveGiftCardRates={giftCardRates}
          liveCurrency={payoutCurrency}
        />
      </div>
    </section>
  );
}

export default function ToolsPage({
  setActivePage,
  userId,
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth,
  globalCurrency: propCurrency,
  cryptoBalance: propCryptoBalance,
  balanceVisible: propBalanceVisible = true,
  activeEsims: propActiveEsims,
  cryptoRates: propCryptoRates,
  giftCardRates: propGiftCardRates
}) {
  const isGuest = Boolean(isGuestPreview || !currentUser);
  const initialCache = isGuest ? null : readWalletCache();
  const resolvedUserId = isGuest ? null : readStoredUserId(userId, currentUser);

  const activeCurrency = propCurrency || TOOL_CURRENCIES[0];

  const [cryptoBalance, setCryptoBalance] = useState(() => {
    if (isGuest) return 0;
    if (propCryptoBalance !== undefined) return Number(propCryptoBalance) || 0;
    const cached =
      initialCache?.balanceData?.cryptoBalance ??
      initialCache?.balanceData?.crypto_balance ??
      0;
    return parseFloat(cached) || 0;
  });

  const [activeEsims, setActiveEsims] = useState(() =>
    isGuest
      ? []
      : Array.isArray(propActiveEsims)
      ? propActiveEsims
      : Array.isArray(initialCache?.activeEsims)
      ? initialCache.activeEsims
      : []
  );
  const [isLoadingEsims, setIsLoadingEsims] = useState(false);

  const [cryptoRates, setCryptoRates] = useState(() =>
    Array.isArray(propCryptoRates) ? propCryptoRates : []
  );
  const [giftCardRates, setGiftCardRates] = useState(() =>
    Array.isArray(propGiftCardRates) ? propGiftCardRates : []
  );
  const [loadingMarket, setLoadingMarket] = useState(
    !(Array.isArray(propCryptoRates) && propCryptoRates.length > 0)
  );
  const [isRefreshingFeeds, setIsRefreshingFeeds] = useState(false);

  useEffect(() => {
    if (isGuest) {
      setCryptoBalance(0);
      setActiveEsims([]);
      return;
    }
    if (propCryptoBalance !== undefined) {
      setCryptoBalance(Number(propCryptoBalance) || 0);
    }
  }, [isGuest, propCryptoBalance]);

  useEffect(() => {
    if (isGuest) {
      setActiveEsims([]);
      return;
    }
    if (Array.isArray(propActiveEsims)) setActiveEsims(propActiveEsims);
  }, [isGuest, propActiveEsims]);

  useEffect(() => {
    if (Array.isArray(propCryptoRates) && propCryptoRates.length > 0) {
      setCryptoRates(propCryptoRates);
      setLoadingMarket(false);
    }
  }, [propCryptoRates]);

  useEffect(() => {
    if (Array.isArray(propGiftCardRates) && propGiftCardRates.length > 0) {
      setGiftCardRates(propGiftCardRates);
    }
  }, [propGiftCardRates]);

  const fetchActiveEsims = useCallback(
    async (targetUserId, signal = undefined) => {
      if (isGuest) return;
      const numericId = Number(targetUserId);
      if (!Number.isInteger(numericId) || numericId <= 0) return;

      setIsLoadingEsims(true);
      try {
        const res = await fetch(`${ESIM_API_BASE_URL}/api/esim/history/${numericId}`, {
          signal
        });
        const data = await readJsonIfOk(res);
        if (signal?.aborted) return;

        if (data?.success && Array.isArray(data.history)) {
          const mapped = mapOrdersToActiveSims(data.history);
          setActiveEsims(mapped);
          try {
            const prev = readWalletCache() || {};
            localStorage.setItem(
              WALLET_CACHE_KEY,
              JSON.stringify({ ...prev, activeEsims: mapped, updatedAt: Date.now() })
            );
          } catch {}
        }
      } catch (err) {
        if (err?.name !== "AbortError") {
          console.error("Tools active eSIMs fetch error:", err);
        }
      } finally {
        if (!signal?.aborted) setIsLoadingEsims(false);
      }
    },
    [isGuest]
  );

  const loadMarketFeeds = useCallback(
    async ({ forceRefresh = false, signal = undefined } = {}) => {
      if (!forceRefresh) {
        try {
          const cachedRaw = sessionStorage.getItem(MARKET_SESSION_CACHE_KEY);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw);
            if (cached && Date.now() - cached.timestamp < MARKET_SESSION_TTL) {
              setCryptoRates(cached.cryptoRates || []);
              setGiftCardRates(cached.giftCardRates || []);
              setLoadingMarket(false);
              return;
            }
          }
        } catch {}
      }

      if (forceRefresh) {
        setIsRefreshingFeeds(true);
      } else {
        setLoadingMarket(true);
      }

      try {
        const [resCrypto, resCards] = await Promise.all([
          fetch(`${API_BASE_URL}/dashboard-crypto-rates`, { signal }),
          fetch(`${API_BASE_URL}/dashboard-gift-card-rates`, { signal })
        ]);
        const dataCrypto = await readJsonIfOk(resCrypto);
        const dataCards = await readJsonIfOk(resCards);
        if (signal?.aborted) return;

        const resolvedCrypto =
          dataCrypto?.success && Array.isArray(dataCrypto.rates) ? dataCrypto.rates : [];
        const resolvedCards =
          dataCards?.success && Array.isArray(dataCards.cards)
            ? dataCards.cards
                .map((b) => {
                  const meta = getCardMeta(b.name);
                  return {
                    ...b,
                    slug: meta.slug,
                    icon: meta.emoji,
                    priority: meta.priority,
                    rate: Number(b.rate || 0)
                  };
                })
                .sort((a, b) => b.priority - a.priority)
            : [];

        setCryptoRates(resolvedCrypto);
        setGiftCardRates(resolvedCards);

        if (resolvedCrypto.length > 0 || resolvedCards.length > 0) {
          try {
            sessionStorage.setItem(
              MARKET_SESSION_CACHE_KEY,
              JSON.stringify({
                timestamp: Date.now(),
                cryptoRates: resolvedCrypto,
                giftCardRates: resolvedCards
              })
            );
          } catch {}
        }
      } catch (err) {
        if (err?.name !== "AbortError") {
          console.error("Tools market fetch error:", err);
        }
      } finally {
        if (!signal?.aborted) {
          setLoadingMarket(false);
          setIsRefreshingFeeds(false);
        }
      }
    },
    []
  );

  const syncCryptoVault = useCallback(
    async (targetUserId, signal = undefined) => {
      if (isGuest) return;
      const numericId = Number(targetUserId);
      if (!Number.isInteger(numericId) || numericId <= 0) return;
      try {
        const res = await fetch(`${API_BASE_URL}/wallet/balance/${numericId}`, { signal });
        const data = await readJsonIfOk(res);
        if (signal?.aborted || !data?.success) return;
        const parsedCrypto = parseFloat(data.cryptoBalance ?? data.crypto_balance ?? 0) || 0;
        setCryptoBalance(parsedCrypto);
      } catch (err) {
        if (err?.name !== "AbortError") {
          console.error("Tools crypto balance sync error:", err);
        }
      }
    },
    [isGuest]
  );

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    loadMarketFeeds({ forceRefresh: false, signal });

    if (!isGuest && resolvedUserId) {
      syncCryptoVault(resolvedUserId, signal);
      fetchActiveEsims(resolvedUserId, signal);
    }

    return () => controller.abort();
  }, [isGuest, resolvedUserId, loadMarketFeeds, syncCryptoVault, fetchActiveEsims]);

  useEffect(() => {
    if (isGuest) return;

    const onWalletUpdated = (event) => {
      const detail = event?.detail || readWalletCache();
      if (!detail) return;
      const rawCrypto =
        detail?.balanceData?.cryptoBalance ??
        detail?.balanceData?.crypto_balance ??
        detail?.cryptoBalance;
      if (rawCrypto !== undefined && rawCrypto !== null) {
        const parsed = parseFloat(rawCrypto);
        if (Number.isFinite(parsed)) setCryptoBalance(parsed);
      }
      if (Array.isArray(detail?.activeEsims)) {
        setActiveEsims(detail.activeEsims);
      }
      if (resolvedUserId) {
        fetchActiveEsims(resolvedUserId);
      }
    };

    window.addEventListener(WALLET_UPDATED_EVENT, onWalletUpdated);
    return () => window.removeEventListener(WALLET_UPDATED_EVENT, onWalletUpdated);
  }, [isGuest, fetchActiveEsims, resolvedUserId]);

  const handleManualRefresh = () => {
    if (isGuest && typeof onGuestAction === "function") {
      // Public market feeds still refresh for everyone
    }
    loadMarketFeeds({ forceRefresh: true });
    if (!isGuest && resolvedUserId) {
      syncCryptoVault(resolvedUserId);
      fetchActiveEsims(resolvedUserId);
    } else if (isGuest && typeof onRequireAuth === "function") {
      // Keep public feeds active without blocking
    }
  };

  const displayedCryptoBalance = isGuest ? 0 : cryptoBalance;
  const displayedEsims = isGuest ? [] : activeEsims;
  const displayedLoadingEsims = isGuest ? false : isLoadingEsims;

  return (
    <div className="tools-page-wrap pane-fade-in">
      <div className="tools-header-strip">
        <div className="tools-header-left">
          <span className="tools-header-badge">
            <Wrench size={15} />
          </span>
          <div className="tools-header-copy">
            <span className="section-kicker compact-kicker">CARDNEXT UTILITIES</span>
            <h2 className="tools-page-title">Tools &amp; Live Feeds</h2>
          </div>
        </div>

        <div className="tools-header-actions">
          <button
            type="button"
            className="tools-refresh-btn"
            onClick={handleManualRefresh}
            disabled={isRefreshingFeeds}
            title="Sync live feeds"
          >
            <RefreshCw size={13} className={isRefreshingFeeds ? "spin-icon" : ""} />
            <span>{isRefreshingFeeds ? "Syncing..." : "Sync Feeds"}</span>
          </button>

          <span className="tools-currency-pill">
            <CurrencyIcon currency={activeCurrency} size={15} />
            <span>{activeCurrency.currency}</span>
          </span>
        </div>
      </div>

      <div className="tools-desktop-grid">
        <div className="tools-primary-col">
          <AdvancedCalculator
            setActivePage={setActivePage}
            cryptoRates={cryptoRates}
            giftCardRates={giftCardRates}
            globalCurrency={activeCurrency}
          />
        </div>

        <div className="tools-secondary-col">
          <WealthAndAssetsMarketWidget
            setActivePage={setActivePage}
            cryptoRates={cryptoRates}
            giftCardRates={giftCardRates}
            loadingMarket={loadingMarket}
            globalCurrency={activeCurrency}
            cryptoBalance={displayedCryptoBalance}
            balanceVisible={isGuest ? true : propBalanceVisible}
          />
          <ActiveEsimWidget
            activeEsims={displayedEsims}
            isLoadingEsims={displayedLoadingEsims}
            setActivePage={setActivePage}
          />
        </div>
      </div>

      <style>{`
        @keyframes spinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin-icon {
          animation: spinSlow 0.8s linear infinite;
        }

        @keyframes cgCalcSpin {
          0% { transform: rotate(0deg) scale(1); }
          50% { transform: rotate(180deg) scale(1.08); }
          100% { transform: rotate(360deg) scale(1); }
        }

        @keyframes cgPaneGlowAura {
          0%, 100% {
            box-shadow:
              0 16px 40px rgba(61, 31, 16, 0.09),
              0 0 0 1px rgba(243, 199, 124, 0.52),
              0 0 28px rgba(243, 199, 124, 0.22);
          }
          50% {
            box-shadow:
              0 20px 46px rgba(61, 31, 16, 0.13),
              0 0 0 1.5px rgba(243, 199, 124, 0.8),
              0 0 38px rgba(243, 199, 124, 0.34);
          }
        }

        @keyframes cgFlowSlideRight {
          0% { transform: translateX(12px) scale(0.992); }
          100% { transform: translateX(0) scale(1); }
        }

        @keyframes cgFlowSlideLeft {
          0% { transform: translateX(-12px) scale(0.992); }
          100% { transform: translateX(0) scale(1); }
        }

        @keyframes cgFlowGlideRight {
          0% { transform: translateX(10px); }
          100% { transform: translateX(0); }
        }

        @keyframes cgFlowGlideLeft {
          0% { transform: translateX(-10px); }
          100% { transform: translateX(0); }
        }

        @keyframes cgChipFlowPop {
          0% { transform: translateY(3px) scale(0.94); }
          100% { transform: translateY(0) scale(1); }
        }

        .cg-flow-slide-right {
          animation: cgFlowSlideRight 0.3s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .cg-flow-slide-left {
          animation: cgFlowSlideLeft 0.3s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .cg-flow-glide-right {
          animation: cgFlowGlideRight 0.26s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .cg-flow-glide-left {
          animation: cgFlowGlideLeft 0.26s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .cg-flow-chip-text {
          display: inline-block;
          animation: cgChipFlowPop 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .tools-page-wrap {
          --brown: #713b17;
          --brown-dark: #3d1f10;
          --brown-mid: #8c522b;
          --gold: #f3c77c;
          --gold-deep: #d49b43;
          --gold-wash: rgba(243, 199, 124, 0.22);
          --muted: #6f7582;
          --border: #e8e3d9;
          --flow-ease: cubic-bezier(0.22, 1, 0.36, 1);

          display: flex;
          flex-direction: column;
          gap: 14px;
          width: 100%;
          max-width: 100%;
          flex: 1;
        }

        .tools-header-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 16px;
          border-radius: 14px;
          background: #fff;
          border: 1px solid var(--border);
          box-shadow: var(--shadow);
          flex-wrap: wrap;
        }

        .tools-header-left {
          display: flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
        }

        .tools-header-badge {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          background: #f7eee3;
          color: var(--brown);
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .tools-header-copy {
          display: flex;
          flex-direction: column;
          gap: 1px;
          min-width: 0;
        }

        .compact-kicker {
          margin-bottom: 2px !important;
          font-size: 8.5px !important;
          letter-spacing: 0.9px !important;
        }

        .tools-page-title {
          margin: 0;
          font-size: 15.5px;
          font-weight: 800;
          color: #202633;
          letter-spacing: -0.25px;
          line-height: 1.2;
        }

        .tools-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .tools-refresh-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 10px;
          border-radius: 9px;
          background: #fff;
          border: 1px solid var(--border);
          color: #4b5563;
          font-size: 10.5px;
          font-weight: 700;
          transition: all 0.15s ease;
        }

        .tools-refresh-btn:hover:not(:disabled) {
          background: #faf7f2;
          border-color: #d6c5b0;
          color: var(--brown);
        }

        .tools-currency-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 10px;
          border-radius: 9px;
          background: #faf7f2;
          border: 1px solid #e6dfd3;
          font-size: 11px;
          font-weight: 750;
          color: var(--brown);
          flex-shrink: 0;
        }

        .tools-desktop-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
          gap: 16px;
          align-items: stretch;
          width: 100%;
          flex: 1;
        }

        .tools-primary-col,
        .tools-secondary-col {
          display: flex;
          flex-direction: column;
          gap: 16px;
          min-width: 0;
          height: 100%;
        }

        .compact-widget-card,
        .compact-calc-card {
          padding: 16px 18px !important;
          border-radius: 16px !important;
          overflow: visible !important;
        }

        .stretch-calc-card {
          display: flex;
          flex-direction: column;
          flex: 1;
          height: 100%;
        }

        .stretch-widget {
          display: flex;
          flex-direction: column;
          flex: 1;
        }

        .cg-calc-section-inner {
          position: relative;
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .cg-calc-glow-halo {
          position: absolute;
          inset: -8px;
          border-radius: 26px;
          background: radial-gradient(
            circle at 50% 35%,
            rgba(243, 199, 124, 0.34),
            rgba(212, 155, 67, 0.12) 55%,
            transparent 78%
          );
          filter: blur(14px);
          pointer-events: none;
          z-index: 0;
        }

        .cg-tools-currency-bar {
          position: relative;
          display: flex;
          justify-content: flex-end;
          z-index: 12;
        }

        .cg-fx-picker-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 30px;
          padding: 0 9px;
          border-radius: 9px;
          border: 1px solid #e8e3d9;
          background: #fbf9f5;
          color: #3d1f10;
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
        }

        .cg-fx-dropdown {
          right: 0 !important;
          left: auto !important;
          top: calc(100% + 6px) !important;
          width: 195px !important;
          z-index: 120 !important;
        }

        /* Calculator styling imported for ToolsPage when CardGod isn't mounted */
        .cg-calc-box {
          position: relative;
          z-index: 2;
          flex: 1;
          height: 100%;
          background: linear-gradient(180deg, #ffffff 0%, #fcfbf8 100%);
          border: 1px solid var(--border);
          border-radius: 20px;
          padding: 18px;
          box-shadow: 0 16px 40px rgba(61, 31, 16, 0.08);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 14px;
          opacity: 1;
          visibility: visible;
        }

        .cg-calc-box.is-glow-pane {
          background: linear-gradient(180deg, #ffffff 0%, #fffdf8 100%);
          border-color: rgba(243, 199, 124, 0.78);
          animation: cgPaneGlowAura 3.8s ease-in-out infinite;
        }

        .cg-calc-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }

        .cg-calc-mode-switch {
          position: relative;
          display: inline-grid;
          grid-template-columns: 1fr 1fr;
          background: #fbf9f5;
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 3px;
          gap: 4px;
          isolation: isolate;
        }

        .cg-calc-mode-thumb {
          position: absolute;
          top: 3px;
          bottom: 3px;
          left: 3px;
          width: calc(50% - 5px);
          border-radius: 9px;
          background: linear-gradient(145deg, var(--brown-mid), var(--brown-dark));
          box-shadow: 0 4px 12px rgba(61, 31, 16, 0.2), 0 0 12px rgba(243, 199, 124, 0.24);
          transform: translateX(0);
          transition: transform 0.34s var(--flow-ease);
          z-index: 0;
          pointer-events: none;
        }

        .cg-calc-mode-thumb.is-right {
          transform: translateX(calc(100% + 4px));
        }

        .cg-calc-mode-btn {
          position: relative;
          z-index: 1;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 34px;
          padding: 0 14px;
          border-radius: 9px;
          border: 0;
          background: transparent;
          color: var(--muted);
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          transition: color 0.22s var(--flow-ease), transform 0.16s var(--flow-ease);
        }

        .cg-calc-mode-btn.is-active {
          color: var(--gold);
        }

        .cg-calc-fx-toggle {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 34px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid rgba(212, 155, 67, 0.52);
          background: var(--gold-wash);
          color: var(--brown-dark);
          font-size: 11.5px;
          font-weight: 850;
          cursor: pointer;
          transition: transform 0.2s var(--flow-ease), background 0.2s ease;
        }

        .cg-calc-fx-toggle:hover {
          background: rgba(243, 199, 124, 0.36);
        }

        .cg-calc-fx-toggle.is-spinning svg {
          animation: cgCalcSpin 0.38s var(--flow-ease);
        }

        .cg-calc-items {
          position: relative;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 7px;
          isolation: isolate;
        }

        .cg-calc-item-glide {
          position: absolute;
          top: 0;
          bottom: 0;
          left: 0;
          width: calc((100% - (var(--item-count, 4) - 1) * 7px) / var(--item-count, 4));
          border-radius: 10px;
          background: linear-gradient(145deg, var(--brown-mid), var(--brown));
          box-shadow: 0 4px 12px rgba(113, 59, 23, 0.22);
          transform: translateX(calc(var(--active-idx, 0) * (100% + 7px)));
          transition: transform 0.34s var(--flow-ease);
          z-index: 0;
          pointer-events: none;
        }

        .cg-calc-item-btn {
          position: relative;
          z-index: 1;
          height: 34px;
          border-radius: 10px;
          border: 1px solid var(--border);
          background: #fbf9f5;
          color: var(--brown-dark);
          font-size: 11.5px;
          font-weight: 800;
          cursor: pointer;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          padding: 0 6px;
          transition: color 0.22s var(--flow-ease), border-color 0.22s var(--flow-ease), transform 0.16s var(--flow-ease);
        }

        .cg-calc-item-btn.is-selected {
          background: transparent;
          border-color: transparent;
          color: #ffffff;
        }

        .cg-calc-entry {
          background: #fbf9f5;
          border: 1px solid var(--border);
          border-radius: 15px;
          padding: 14px 16px;
          display: flex;
          flex-direction: column;
          gap: 9px;
          overflow: hidden;
        }

        .cg-calc-entry-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 11px;
          font-weight: 700;
          color: var(--muted);
        }

        .cg-calc-entry-field {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding-bottom: 4px;
          border-bottom: 1px solid #ece5d8;
        }

        .cg-calc-input {
          width: 100%;
          min-width: 0;
          border: 0;
          background: transparent;
          color: var(--brown-dark);
          font-size: clamp(24px, 3.6vw, 32px);
          font-weight: 900;
          letter-spacing: -0.6px;
          outline: none;
          padding: 0;
        }

        .cg-calc-unit {
          padding: 4px 10px;
          border-radius: 8px;
          background: #ffffff;
          border: 1px solid var(--border);
          font-size: 11px;
          font-weight: 850;
          color: var(--brown);
          flex-shrink: 0;
        }

        .cg-calc-preset-row {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 7px;
        }

        .cg-calc-preset-btn {
          height: 30px;
          border-radius: 9px;
          border: 1px solid #e6dfd2;
          background: #ffffff;
          color: var(--brown-mid);
          font-size: 11.5px;
          font-weight: 800;
          cursor: pointer;
          transition: all 0.18s ease;
        }

        .cg-calc-preset-btn:hover {
          background: var(--gold-wash);
          border-color: rgba(212, 155, 67, 0.45);
          color: var(--brown-dark);
        }

        .cg-calc-preset-btn.is-preset-active {
          background: rgba(243, 199, 124, 0.28);
          border-color: var(--gold-deep);
          color: var(--brown-dark);
        }

        .cg-calc-output {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          min-height: 76px;
          padding: 15px 18px;
          border-radius: 15px;
          background: linear-gradient(135deg, #21120a 0%, var(--brown) 65%, var(--brown-dark) 100%);
          color: #ffffff;
          box-shadow: 0 10px 22px rgba(61, 31, 16, 0.16), 0 0 22px rgba(243, 199, 124, 0.22);
          overflow: hidden;
        }

        .cg-calc-output-readout {
          min-width: 0;
          flex: 1;
        }

        .cg-calc-output-kicker {
          display: block;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.8px;
          color: var(--gold);
          line-height: 1.25;
        }

        .cg-calc-output-value {
          display: block;
          font-size: clamp(21px, 3.2vw, 28px);
          font-weight: 900;
          letter-spacing: -0.5px;
          margin-top: 3px;
          color: #ffffff;
          line-height: 1.2;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .cg-calc-action-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 38px;
          padding: 0 16px;
          border-radius: 10px;
          border: 0;
          background: var(--gold);
          color: var(--brown-dark);
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
          flex-shrink: 0;
          transition: transform 0.2s ease, filter 0.2s ease;
        }

        .cg-calc-action-btn:hover {
          transform: translateY(-1px);
          filter: brightness(1.04);
        }

        .cg-calc-btn-arrow {
          transition: transform 0.22s ease;
        }

        .cg-calc-action-btn:hover .cg-calc-btn-arrow {
          transform: translateX(3px);
        }

        .compact-section-heading {
          margin-bottom: 12px !important;
          align-items: center !important;
          gap: 10px !important;
        }

        .compact-section-heading h3 {
          font-size: 14px !important;
          gap: 6px !important;
        }

        .compact-section-heading p {
          margin-top: 2px !important;
          font-size: 10.5px !important;
        }

        .compact-switch {
          display: inline-flex;
          background: #f3f0ea;
          padding: 3px !important;
          border-radius: 9px !important;
          border: 1px solid #e7e2d9;
          flex-shrink: 0;
        }

        .compact-switch button {
          background: transparent;
          color: #6b7280;
          padding: 5px 10px !important;
          font-size: 10.5px !important;
          font-weight: 700;
          border-radius: 7px !important;
          transition: all 0.15s ease;
        }

        .compact-switch button.active {
          background: #fff;
          color: var(--brown);
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.06);
        }

        .picker-list {
          display: flex;
          flex-direction: column;
          gap: 2px;
          max-height: 220px;
          overflow-y: auto;
        }

        .picker-item {
          display: flex;
          align-items: center;
          gap: 9px;
          width: 100%;
          padding: 8px 10px;
          border-radius: 8px;
          background: transparent;
          text-align: left;
          color: #202633;
        }

        .picker-item:hover,
        .picker-item.active {
          background: #f7efe4;
          color: var(--brown);
        }

        .item-info {
          display: flex;
          flex-direction: column;
          flex: 1;
          min-width: 0;
        }

        .item-info strong {
          font-size: 11.5px;
          font-weight: 750;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .item-info small {
          font-size: 9.5px;
          color: var(--muted);
        }

        .item-check {
          color: var(--brown);
          flex-shrink: 0;
        }

        .crypto-vault-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          background: #fcf9f3;
          border: 1px solid #ece3d3;
        }

        .crypto-banner-left {
          display: flex;
          align-items: center;
          gap: 9px;
        }

        .crypto-banner-left small {
          display: block;
          font-size: 8.5px;
          font-weight: 800;
          color: var(--muted);
          letter-spacing: 0.6px;
        }

        .crypto-banner-badge {
          background: #fff1dc;
          color: #c57c23;
          display: grid;
          place-items: center;
        }

        .crypto-banner-pill {
          padding: 3px 8px;
          border-radius: 999px;
          background: #fff;
          border: 1px solid #e6dfd3;
          font-size: 9.5px;
          font-weight: 750;
          color: var(--brown);
        }

        .compact-vault-banner {
          padding: 9px 12px !important;
          border-radius: 10px !important;
          margin-bottom: 10px !important;
        }

        .compact-vault-banner .crypto-banner-badge {
          width: 26px !important;
          height: 26px !important;
          border-radius: 8px !important;
        }

        .compact-vault-banner .crypto-banner-left strong {
          font-size: 12.5px !important;
          color: #202633;
        }

        .compact-market-list {
          max-height: none !important;
          flex: 1;
          overflow-y: auto;
        }

        .stretch-market-list {
          max-height: 250px !important;
        }

        .rates-sleek-list {
          display: flex;
          flex-direction: column;
        }

        .compact-rates-list {
          gap: 6px !important;
        }

        .rate-sleek-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          background: #faf9f6;
          border: 1px solid #efece6;
        }

        .rate-currency {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        .rate-asset-stack {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .rate-asset-stack small {
          font-size: 9px;
          color: var(--muted);
        }

        .rate-price-col {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          margin-left: auto;
        }

        .rate-price-col small {
          font-size: 8.5px;
          color: var(--muted);
        }

        .live-tag {
          padding: 2px 6px;
          border-radius: 6px;
          background: #e9f8f0;
          color: var(--green);
          font-size: 9px;
          font-weight: 750;
          flex-shrink: 0;
        }

        .compact-rate-row {
          padding: 8px 10px !important;
          border-radius: 9px !important;
        }

        .compact-rate-row .rate-currency strong {
          font-size: 11px !important;
          color: #202633;
        }

        .compact-rate-row .rate-price-col span,
        .compact-rate-row > span {
          font-size: 11px !important;
          font-weight: 750;
          color: #202633;
        }

        .compact-market-footer-btn {
          margin-top: auto !important;
          padding-top: 10px !important;
          width: 100%;
          justify-content: center;
        }

        .esim-widget-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .stretch-esim-list {
          flex: 1;
          justify-content: center;
        }

        .esim-pass-item {
          background: #faf9f6;
          border: 1px solid #ece8e0;
          display: flex;
          flex-direction: column;
        }

        .esim-pass-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .esim-country-info {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11.5px;
        }

        .esim-status-pill {
          padding: 2px 7px;
          border-radius: 999px;
          background: #e9f8f0;
          color: var(--green);
          font-size: 9px;
          font-weight: 750;
        }

        .esim-status-pill.expired {
          background: #fff0ed;
          color: var(--red);
        }

        .esim-progress-info {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 10px;
          color: var(--muted);
        }

        .esim-progress-bar-bg {
          width: 100%;
          height: 5px;
          border-radius: 999px;
          background: #eae5dc;
          overflow: hidden;
        }

        .esim-progress-bar-fill {
          height: 100%;
          background: var(--brown);
          border-radius: 999px;
        }

        .compact-esim-item {
          padding: 10px 12px !important;
          border-radius: 10px !important;
          gap: 6px !important;
        }

        .compact-empty {
          padding: 12px 6px !important;
          font-size: 11px !important;
        }

        .compact-empty-esim {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 12px;
          border-radius: 10px;
          background: #faf9f6;
          border: 1px dashed #e3ddd2;
          margin-top: auto;
        }

        .compact-empty-esim > div:nth-child(2) {
          flex: 1;
          min-width: 0;
        }

        .compact-empty-esim strong {
          display: block;
          font-size: 11px;
          color: #2d323b;
        }

        .compact-empty-esim p {
          margin: 1px 0 0;
          font-size: 10px;
          color: var(--muted);
        }

        .empty-esim-icon {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          background: #f3ece2;
          color: var(--brown);
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .compact-inline-cta {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 6px 10px;
          border-radius: 8px;
          background: var(--brown);
          color: #fff;
          font-size: 10.5px;
          font-weight: 700;
          white-space: nowrap;
          flex-shrink: 0;
        }

        @media (max-width: 900px) {
          .tools-desktop-grid {
            grid-template-columns: 1fr;
            gap: 8px;
            align-items: start;
          }
          .tools-primary-col,
          .tools-secondary-col {
            gap: 8px;
            height: auto;
          }
          .stretch-calc-card,
          .cg-calc-box {
            height: auto;
          }
          .tools-header-strip {
            padding: 8px 10px;
            border-radius: 10px;
          }
          .tools-page-title {
            font-size: 13px;
          }
          .compact-widget-card,
          .compact-calc-card {
            padding: 10px !important;
            border-radius: 11px !important;
          }
          .compact-empty-esim {
            flex-direction: column;
            align-items: flex-start;
          }
        }
      `}</style>
    </div>
  );
}