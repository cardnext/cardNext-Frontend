// giftcardsell.jsx
import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Gift,
  ArrowRight,
  Upload,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
  FileImage,
  KeyRound,
  CreditCard,
  Send,
  Layers,
  X,
  Info,
  Wallet,
  Timer,
} from "lucide-react";

const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";
const MANUAL_REVIEW_SECONDS = 15 * 60;

const CATEGORIES = [
  "All",
  "Digital & App Store",
  "E-Commerce & Retail",
  "Gaming",
  "Lifestyle",
];

const GIFT_CARD_CATALOG = [
  {
    id: "apple",
    name: "Apple / iTunes",
    category: "Digital & App Store",
    badge: "APL",
    bg: "#1b140f",
    fg: "#f3c77c",
    multiplier: 1.0,
    etaMins: 10,
  },
  {
    id: "amazon",
    name: "Amazon",
    category: "E-Commerce & Retail",
    badge: "AMZ",
    bg: "#713b17",
    fg: "#ffffff",
    multiplier: 0.94,
    etaMins: 15,
  },
  {
    id: "steam",
    name: "Steam Wallet",
    category: "Gaming",
    badge: "STM",
    bg: "#2b190e",
    fg: "#f3c77c",
    multiplier: 0.97,
    etaMins: 10,
  },
  {
    id: "google-play",
    name: "Google Play",
    category: "Digital & App Store",
    badge: "GP",
    bg: "#8c522b",
    fg: "#ffffff",
    multiplier: 0.92,
    etaMins: 12,
  },
  {
    id: "xbox",
    name: "Xbox",
    category: "Gaming",
    badge: "XBX",
    bg: "#3d1f10",
    fg: "#f3c77c",
    multiplier: 0.91,
    etaMins: 15,
  },
  {
    id: "sephora",
    name: "Sephora",
    category: "Lifestyle",
    badge: "SPH",
    bg: "#542c13",
    fg: "#f3c77c",
    multiplier: 0.89,
    etaMins: 20,
  },
];

const CARD_TYPES = ["E-Code", "Physical Card"];

const DELIVERY_METHODS = [
  { id: "code", label: "Code & Upload", icon: KeyRound },
  { id: "upload", label: "Photo Only", icon: Upload },
  { id: "transfer", label: "Direct / Escrow", icon: Send },
];

const CARD_CURRENCIES = [
  { code: "USD", symbol: "$", baseRate: 1240 },
  { code: "GBP", symbol: "£", baseRate: 1560 },
  { code: "EUR", symbol: "€", baseRate: 1330 },
  { code: "CAD", symbol: "C$", baseRate: 890 },
];

// Range tiers directly affect the effective NGN rate
const RANGE_TIERS = [
  { id: "r1", label: "$10 – $49", min: 10, max: 49, bonus: -0.03, tag: "Tier 1 · -3%" },
  { id: "r2", label: "$50 – $99", min: 50, max: 99, bonus: 0.0, tag: "Tier 2 · Base" },
  { id: "r3", label: "$100 – $249", min: 100, max: 249, bonus: 0.025, tag: "Tier 3 · +2.5%" },
  { id: "r4", label: "$250+", min: 250, max: 999999, bonus: 0.045, tag: "Tier 4 · +4.5%" },
];

const INITIAL_TRADES = [
  {
    id: "GC-9041",
    brand: "Apple / iTunes",
    category: "Digital & App Store",
    cardType: "E-Code",
    method: "Code & Upload",
    rangeLabel: "$100 – $249",
    symbol: "$",
    code: "USD",
    amount: 100,
    payoutNGN: 127100,
    status: "Settled",
    remainingSec: 0,
    time: "14:20",
  },
  {
    id: "GC-9028",
    brand: "Amazon",
    category: "E-Commerce & Retail",
    cardType: "Physical Card",
    method: "Photo Only",
    rangeLabel: "$50 – $99",
    symbol: "$",
    code: "USD",
    amount: 75,
    payoutNGN: 84180,
    status: "Manual Queue",
    remainingSec: 640,
    time: "Active",
  },
];

function getRangeTierForAmount(amount) {
  const val = Number(amount) || 0;
  if (val >= 250) return RANGE_TIERS[3];
  if (val >= 100) return RANGE_TIERS[2];
  if (val >= 50) return RANGE_TIERS[1];
  return RANGE_TIERS[0];
}

function formatNGN(val) {
  const num = Number.isFinite(Number(val)) ? Number(val) : 0;
  return `₦${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTimer(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function syncWalletCache(addedNGN) {
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    const prev = raw ? JSON.parse(raw) : {};
    const prevBal = Number(prev?.balanceData?.walletBalance ?? prev?.walletBalance ?? 0) || 0;
    const nextBal = prevBal + addedNGN;
    const nextBalanceData = {
      ...(prev.balanceData || {}),
      walletBalance: nextBal,
      netWorthUSD: nextBal / 1500,
      liquidity: formatNGN(nextBal),
    };
    const nextCache = {
      ...prev,
      balanceData: nextBalanceData,
      updatedAt: Date.now(),
    };
    localStorage.setItem(WALLET_CACHE_KEY, JSON.stringify(nextCache));
    window.dispatchEvent(
      new CustomEvent(WALLET_UPDATED_EVENT, {
        detail: {
          balanceData: nextBalanceData,
          walletBalance: nextBal,
        },
      })
    );
  } catch {}
}

export default function GiftCardSellPage({
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth,
  walletBalance = 0,
  setWalletBalance,
}) {
  const isSignedIn = Boolean(
    !isGuestPreview && currentUser && (currentUser.id || currentUser.email)
  );

  const [category, setCategory] = useState("All");
  const [brandId, setBrandId] = useState(GIFT_CARD_CATALOG[0].id);
  const [cardType, setCardType] = useState("E-Code");
  const [method, setMethod] = useState("code");
  const [currencyCode, setCurrencyCode] = useState("USD");
  const [amountStr, setAmountStr] = useState("100");
  const [cardCode, setCardCode] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [fileName, setFileName] = useState("");
  const [trades, setTrades] = useState(INITIAL_TRADES);
  const [activeTimerSec, setActiveTimerSec] = useState(null);
  const [activeTradeId, setActiveTradeId] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [alert, setAlert] = useState(null);

  const fileInputRef = useRef(null);

  // Live countdown timer for manual admin review
  useEffect(() => {
    if (activeTimerSec === null || activeTimerSec <= 0) return;
    const interval = setInterval(() => {
      setActiveTimerSec((prev) => {
        if (prev === null || prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeTimerSec]);

  useEffect(() => {
    const interval = setInterval(() => {
      setTrades((prev) =>
        prev.map((t) => {
          if (t.status === "Manual Queue" && t.remainingSec > 0) {
            return { ...t, remainingSec: t.remainingSec - 1 };
          }
          return t;
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const visibleBrands = useMemo(() => {
    if (category === "All") return GIFT_CARD_CATALOG;
    return GIFT_CARD_CATALOG.filter((b) => b.category === category);
  }, [category]);

  const activeBrand = useMemo(() => {
    const found = GIFT_CARD_CATALOG.find((b) => b.id === brandId);
    if (found && (category === "All" || found.category === category)) return found;
    return visibleBrands[0] || GIFT_CARD_CATALOG[0];
  }, [brandId, category, visibleBrands]);

  const activeCurrency = useMemo(
    () => CARD_CURRENCIES.find((c) => c.code === currencyCode) || CARD_CURRENCIES[0],
    [currencyCode]
  );

  const amount = useMemo(() => {
    const n = parseFloat(amountStr);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amountStr]);

  const rangeTier = useMemo(() => getRangeTierForAmount(amount), [amount]);

  // Price dynamically reflects brand, card type, currency, and range tier
  const ratePerUnit = useMemo(() => {
    const typeFactor = cardType === "Physical Card" ? 0.97 : 1.0;
    const rangeFactor = 1 + rangeTier.bonus;
    return Math.round(
      activeCurrency.baseRate * activeBrand.multiplier * typeFactor * rangeFactor
    );
  }, [activeCurrency, activeBrand, cardType, rangeTier]);

  const estimatedPayout = useMemo(
    () => Math.round(amount * ratePerUnit),
    [amount, ratePerUnit]
  );

  const handleSelectRange = (tier) => {
    setRangeTierAmount(tier);
    setAlert(null);
  };

  const setRangeTierAmount = (tier) => {
    if (tier.id === "r1") setAmountStr("25");
    else if (tier.id === "r2") setAmountStr("75");
    else if (tier.id === "r3") setAmountStr("150");
    else setAmountStr("300");
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      setAlert(null);
    }
  };

  const handleSellSubmit = (e) => {
    e.preventDefault();
    setAlert(null);

    if (!isSignedIn) {
      if (typeof onGuestAction === "function") onGuestAction("Sell gift cards");
      else if (typeof onRequireAuth === "function") onRequireAuth();
      return;
    }

    if (amount <= 0) {
      setAlert({ type: "err", msg: "Enter a valid card amount." });
      return;
    }
    if (method === "code" && !cardCode.trim() && !fileName) {
      setAlert({ type: "err", msg: "Enter card code or upload an image." });
      return;
    }
    if (method === "upload" && !fileName) {
      setAlert({ type: "err", msg: "Upload a card image first." });
      return;
    }
    if (method === "transfer" && !transferRef.trim() && !fileName) {
      setAlert({ type: "err", msg: "Enter transfer/escrow ref or upload proof." });
      return;
    }

    const tradeId = `GC-${Math.floor(1000 + Math.random() * 9000)}`;
    const methodLabel =
      DELIVERY_METHODS.find((m) => m.id === method)?.label || "Code & Upload";

    const newTrade = {
      id: tradeId,
      brand: activeBrand.name,
      category: activeBrand.category,
      cardType,
      method: methodLabel,
      rangeLabel: rangeTier.label,
      symbol: activeCurrency.symbol,
      code: activeCurrency.code,
      amount,
      payoutNGN: estimatedPayout,
      status: "Manual Queue",
      remainingSec: MANUAL_REVIEW_SECONDS,
      time: formatTimer(MANUAL_REVIEW_SECONDS),
    };

    setTrades((prev) => [newTrade, ...prev]);
    setActiveTradeId(tradeId);
    setActiveTimerSec(MANUAL_REVIEW_SECONDS);

    if (typeof setWalletBalance === "function") {
      setWalletBalance((prev) => (Number(prev) || 0) + estimatedPayout);
    }
    syncWalletCache(estimatedPayout);

    setCardCode("");
    setTransferRef("");
    setFileName("");
    if (fileInputRef.current) fileInputRef.current.value = "";

    setAlert({
      type: "ok",
      msg: `Trade ${tradeId} queued for manual admin review (${formatTimer(MANUAL_REVIEW_SECONDS)}).`,
    });
  };

  return (
    <div className="gcs-wrap pane-fade-in">
      {/* Top Bar */}
      <header className="gcs-topbar">
        <div>
          <span className="gcs-kicker">
            <Sparkles size={11} /> CARDNEXT SELL DESK · ADMIN MANUAL QUEUE
          </span>
          <h2>Sell Gift Cards</h2>
        </div>

        <div className="gcs-top-stats">
          {activeTimerSec !== null && (
            <div className="gcs-stat timer">
              <Timer size={13} />
              <span>Manual SLA</span>
              <strong className="tabular-nums">{formatTimer(activeTimerSec)}</strong>
            </div>
          )}
          <div className="gcs-stat">
            <Wallet size={13} />
            <span>Wallet</span>
            <strong className="tabular-nums">
              {isSignedIn ? formatNGN(walletBalance) : "Preview"}
            </strong>
          </div>
          <div className="gcs-stat gold">
            <Layers size={13} />
            <span>Rate</span>
            <strong className="tabular-nums">
              ₦{ratePerUnit.toLocaleString()}/{activeCurrency.code}
            </strong>
          </div>
        </div>
      </header>

      <div className="gcs-grid">
        {/* Left Panel: Category, Brand, Type, Range */}
        <div className="gcs-col">
          <section className="gcs-card">
            <div className="gcs-head">
              <h3>Category &amp; Card</h3>
              <div className="gcs-cat-pills" role="tablist">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={category === cat ? "active" : ""}
                    onClick={() => setCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="gcs-brands">
              {visibleBrands.map((b) => {
                const selected = b.id === activeBrand.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    className={`gcs-brand ${selected ? "selected" : ""}`}
                    onClick={() => {
                      setBrandId(b.id);
                      setAlert(null);
                    }}
                  >
                    <span
                      className="gcs-brand-ico"
                      style={{ background: b.bg, color: b.fg }}
                    >
                      {b.badge}
                    </span>
                    <div className="gcs-brand-meta">
                      <strong>{b.name}</strong>
                      <small>{b.category}</small>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="gcs-card">
            <div className="gcs-row-2">
              <div>
                <span className="gcs-label">Card Type</span>
                <div className="gcs-seg">
                  {CARD_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={cardType === t ? "active" : ""}
                      onClick={() => setCardType(t)}
                    >
                      {t === "E-Code" ? (
                        <KeyRound size={12} />
                      ) : (
                        <CreditCard size={12} />
                      )}
                      <span>{t}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="gcs-label">Currency</span>
                <div className="gcs-curr-row">
                  {CARD_CURRENCIES.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      className={currencyCode === c.code ? "active" : ""}
                      onClick={() => setCurrencyCode(c.code)}
                    >
                      {c.symbol} {c.code}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="gcs-mt">
              <span className="gcs-label">Value Range (Affects Rate)</span>
              <div className="gcs-range-grid">
                {RANGE_TIERS.map((tier) => {
                  const isTierActive = tier.id === rangeTier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      className={`gcs-range-btn ${isTierActive ? "active" : ""}`}
                      onClick={() => handleSelectRange(tier)}
                    >
                      <strong>{tier.label}</strong>
                      <small>{tier.tag}</small>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="gcs-mt">
              <label htmlFor="gcs-amount" className="gcs-label">
                Exact Amount ({activeCurrency.code})
              </label>
              <div className="gcs-num-box">
                <span>{activeCurrency.symbol}</span>
                <input
                  id="gcs-amount"
                  type="text"
                  inputMode="decimal"
                  value={amountStr}
                  onChange={(e) => {
                    setAmountStr(e.target.value.replace(/[^\d.]/g, ""));
                    setAlert(null);
                  }}
                />
                <span className="gcs-range-badge">{rangeTier.label}</span>
              </div>
            </div>
          </section>
        </div>

        {/* Right Panel: Delivery Method, Upload, Timer & Sell */}
        <div className="gcs-col">
          <form className="gcs-card" onSubmit={handleSellSubmit}>
            <div className="gcs-payout-banner">
              <div className="gcs-payout-top">
                <span>PAYOUT ({rangeTier.tag})</span>
                <span className="gcs-timer-chip tabular-nums">
                  <Clock size={12} />{" "}
                  {activeTimerSec !== null
                    ? `Review: ${formatTimer(activeTimerSec)}`
                    : "15:00 Manual SLA"}
                </span>
              </div>
              <div className="gcs-payout-val tabular-nums">
                {formatNGN(estimatedPayout)}
              </div>
              <div className="gcs-payout-sub">
                <span>
                  {activeBrand.name} · {cardType} · {activeCurrency.symbol}
                  {amount || 0} {activeCurrency.code}
                </span>
                <span className="tabular-nums">
                  ₦{ratePerUnit.toLocaleString()}/{activeCurrency.code}
                </span>
              </div>
            </div>

            <span className="gcs-label">Submission Method</span>
            <div className="gcs-method-tabs">
              {DELIVERY_METHODS.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={method === m.id ? "active" : ""}
                    onClick={() => {
                      setMethod(m.id);
                      setAlert(null);
                    }}
                  >
                    <Icon size={13} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {method === "code" && (
              <div className="gcs-mt">
                <label htmlFor="gcs-code" className="gcs-label">
                  Gift Card Code
                </label>
                <input
                  id="gcs-code"
                  type="text"
                  className="gcs-input"
                  placeholder="XXXX-XXXX-XXXX"
                  value={cardCode}
                  onChange={(e) => setCardCode(e.target.value)}
                />
              </div>
            )}

            {method === "transfer" && (
              <div className="gcs-mt">
                <label htmlFor="gcs-ref" className="gcs-label">
                  Escrow / Merchant Transfer Ref
                </label>
                <input
                  id="gcs-ref"
                  type="text"
                  className="gcs-input"
                  placeholder="Enter transfer ID or account handle"
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                />
              </div>
            )}

            <div className="gcs-mt">
              <span className="gcs-label">
                Upload File {method === "upload" ? "(Required)" : "(Optional)"}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                onChange={handleFilePick}
                style={{ display: "none" }}
              />
              <button
                type="button"
                className="gcs-drop"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} />
                <span>{fileName || "Upload card photo / receipt"}</span>
                {fileName && (
                  <em className="gcs-attached">
                    <FileImage size={12} /> Ready
                  </em>
                )}
              </button>
            </div>

            {alert && (
              <div className={`gcs-alert ${alert.type}`}>
                {alert.type === "ok" ? (
                  <CheckCircle2 size={15} />
                ) : (
                  <Info size={15} />
                )}
                <span>{alert.msg}</span>
              </div>
            )}

            <button type="submit" className="gcs-sell-btn">
              <span>Sell · {formatNGN(estimatedPayout)}</span>
              <ArrowRight size={15} />
            </button>

            <div className="gcs-foot-note">
              <ShieldCheck size={13} />
              <span>
                Processed manually via Admin Panel
                {activeTradeId ? ` · Active: ${activeTradeId}` : ""}
              </span>
            </div>
          </form>

          {/* Queue / History */}
          <section className="gcs-card">
            <div className="gcs-head compact">
              <h3>Admin Queue &amp; History</h3>
              <span className="gcs-badge tabular-nums">{trades.length}</span>
            </div>

            <div className="gcs-queue-list">
              {trades.map((tr) => {
                const isQueue = tr.status === "Manual Queue";
                return (
                  <button
                    key={tr.id}
                    type="button"
                    className="gcs-queue-item"
                    onClick={() => setReceipt(tr)}
                  >
                    <div className="gcs-q-ico">
                      <Gift size={14} />
                    </div>
                    <div className="gcs-q-info">
                      <strong>
                        {tr.brand} · {tr.symbol}
                        {tr.amount} {tr.code}
                      </strong>
                      <small>
                        {tr.cardType} · {tr.rangeLabel} · {tr.method}
                      </small>
                    </div>
                    <div className="gcs-q-right">
                      <strong className="tabular-nums">
                        +{formatNGN(tr.payoutNGN)}
                      </strong>
                      <span className={`gcs-pill ${isQueue ? "queue" : "done"}`}>
                        {isQueue ? `Manual ${formatTimer(tr.remainingSec)}` : tr.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {receipt && (
        <div
          className="gcs-modal-bg"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setReceipt(null);
          }}
        >
          <div className="gcs-modal" role="dialog" aria-modal="true">
            <div className="gcs-modal-head">
              <div>
                <span>ADMIN SELL ORDER</span>
                <h3>{receipt.id}</h3>
              </div>
              <button
                type="button"
                className="gcs-x"
                onClick={() => setReceipt(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="gcs-modal-rows">
              <div>
                <span>Category</span>
                <strong>{receipt.category}</strong>
              </div>
              <div>
                <span>Card</span>
                <strong>{receipt.brand}</strong>
              </div>
              <div>
                <span>Card Type</span>
                <strong>{receipt.cardType}</strong>
              </div>
              <div>
                <span>Range Tier</span>
                <strong>{receipt.rangeLabel}</strong>
              </div>
              <div>
                <span>Method</span>
                <strong>{receipt.method}</strong>
              </div>
              <div>
                <span>Payout</span>
                <strong className="gold">{formatNGN(receipt.payoutNGN)}</strong>
              </div>
              <div>
                <span>Status</span>
                <strong>
                  {receipt.status === "Manual Queue"
                    ? `Manual Queue (${formatTimer(receipt.remainingSec)})`
                    : receipt.status}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .gcs-wrap {
          display: flex;
          flex-direction: column;
          gap: 16px;
          width: 100%;
          color: #202633;
        }

        .gcs-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
          padding: 18px 22px;
          border-radius: 16px;
          background: linear-gradient(135deg, #ffffff 0%, #faf5ee 100%);
          border: 1px solid #e5ddd0;
          box-shadow: 0 8px 24px rgba(61, 31, 16, 0.04);
        }

        .gcs-kicker {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
          border-radius: 999px;
          background: #f5ece0;
          border: 1px solid #e2ceb5;
          color: #713b17;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 0.9px;
        }

        .gcs-topbar h2 {
          margin: 6px 0 0;
          font-size: 22px;
          font-weight: 900;
          letter-spacing: -0.5px;
          color: #202633;
        }

        .gcs-top-stats {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
        }

        .gcs-stat {
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding: 9px 14px;
          border-radius: 11px;
          background: #ffffff;
          border: 1px solid #e9e4db;
          min-width: 116px;
          color: #713b17;
        }

        .gcs-stat span {
          font-size: 9.5px;
          font-weight: 700;
          color: #858b95;
          text-transform: uppercase;
        }

        .gcs-stat strong {
          font-size: 13px;
          font-weight: 850;
          color: #713b17;
        }

        .gcs-stat.gold {
          background: #fbf4e8;
          border-color: #e2caa8;
        }

        .gcs-stat.timer {
          background: #3d1f10;
          border-color: #3d1f10;
          color: #f3c77c;
        }

        .gcs-stat.timer span {
          color: #e5cfb0;
        }

        .gcs-stat.timer strong {
          color: #f3c77c;
        }

        .gcs-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
          gap: 16px;
          align-items: start;
        }

        .gcs-col {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .gcs-card {
          background: #ffffff;
          border: 1px solid #e9e7e2;
          border-radius: 15px;
          padding: 18px;
          box-shadow: 0 6px 20px rgba(37, 30, 22, 0.03);
        }

        .gcs-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          margin-bottom: 12px;
        }

        .gcs-head h3 {
          margin: 0;
          font-size: 14px;
          font-weight: 800;
        }

        .gcs-cat-pills {
          display: flex;
          gap: 5px;
          flex-wrap: wrap;
        }

        .gcs-cat-pills button {
          padding: 5px 10px;
          border-radius: 8px;
          border: 1px solid #e6e0d5;
          background: #faf9f6;
          color: #5a606a;
          font-size: 10.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.14s ease;
        }

        .gcs-cat-pills button.active {
          background: #713b17;
          border-color: #713b17;
          color: #ffffff;
        }

        .gcs-brands {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 9px;
        }

        .gcs-brand {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 10px;
          border-radius: 11px;
          background: #faf9f6;
          border: 1px solid #eae5dc;
          text-align: left;
          cursor: pointer;
          transition: all 0.14s ease;
        }

        .gcs-brand:hover {
          border-color: #cfa97e;
          background: #ffffff;
        }

        .gcs-brand.selected {
          background: #fcf6ee;
          border-color: #713b17;
          box-shadow: 0 0 0 1px #713b17;
        }

        .gcs-brand-ico {
          width: 34px;
          height: 34px;
          border-radius: 9px;
          display: grid;
          place-items: center;
          font-size: 9.5px;
          font-weight: 900;
          flex-shrink: 0;
        }

        .gcs-brand-meta {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .gcs-brand-meta strong {
          font-size: 11.5px;
          font-weight: 800;
          color: #202633;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .gcs-brand-meta small {
          font-size: 9.5px;
          color: #858b95;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .gcs-row-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }

        .gcs-mt {
          margin-top: 13px;
        }

        .gcs-label {
          display: block;
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #6b645c;
          margin-bottom: 6px;
        }

        .gcs-seg {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 4px;
          padding: 3px;
          border-radius: 10px;
          background: #f2ede4;
        }

        .gcs-seg button {
          height: 34px;
          border-radius: 8px;
          background: transparent;
          color: #5a606a;
          font-size: 11px;
          font-weight: 750;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          cursor: pointer;
        }

        .gcs-seg button.active {
          background: #713b17;
          color: #ffffff;
        }

        .gcs-curr-row {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 5px;
        }

        .gcs-curr-row button {
          height: 40px;
          border-radius: 9px;
          border: 1px solid #e6e0d5;
          background: #faf9f6;
          font-size: 10.5px;
          font-weight: 750;
          color: #333842;
          cursor: pointer;
        }

        .gcs-curr-row button.active {
          background: #713b17;
          border-color: #713b17;
          color: #ffffff;
        }

        .gcs-range-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 7px;
        }

        .gcs-range-btn {
          padding: 9px 8px;
          border-radius: 10px;
          border: 1px solid #e6e0d5;
          background: #faf9f6;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          cursor: pointer;
          transition: all 0.14s ease;
        }

        .gcs-range-btn strong {
          font-size: 11px;
          font-weight: 850;
          color: #202633;
        }

        .gcs-range-btn small {
          font-size: 9px;
          font-weight: 750;
          color: #8c522b;
        }

        .gcs-range-btn.active {
          background: #3d1f10;
          border-color: #3d1f10;
        }

        .gcs-range-btn.active strong {
          color: #ffffff;
        }

        .gcs-range-btn.active small {
          color: #f3c77c;
        }

        .gcs-num-box {
          display: flex;
          align-items: center;
          gap: 8px;
          height: 44px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid #e2ddd3;
          background: #faf9f6;
        }

        .gcs-num-box span {
          font-size: 14px;
          font-weight: 850;
          color: #713b17;
        }

        .gcs-num-box input {
          flex: 1;
          min-width: 0;
          border: 0;
          background: transparent;
          outline: 0;
          font-size: 15px;
          font-weight: 850;
          color: #202633;
        }

        .gcs-range-badge {
          font-size: 10px !important;
          padding: 3px 8px;
          border-radius: 6px;
          background: #f4ece0;
        }

        .gcs-payout-banner {
          padding: 15px;
          border-radius: 13px;
          background: linear-gradient(140deg, #2b150b 0%, #713b17 100%);
          color: #ffffff;
          margin-bottom: 14px;
        }

        .gcs-payout-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.7px;
          color: #f3c77c;
        }

        .gcs-timer-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          border-radius: 999px;
          background: rgba(243, 199, 124, 0.16);
          color: #f3c77c;
        }

        .gcs-payout-val {
          font-size: 26px;
          font-weight: 900;
          letter-spacing: -0.6px;
          margin: 6px 0 4px;
        }

        .gcs-payout-sub {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          font-size: 10.5px;
          color: #f3e4d0;
          flex-wrap: wrap;
        }

        .gcs-method-tabs {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 6px;
        }

        .gcs-method-tabs button {
          height: 36px;
          border-radius: 9px;
          border: 1px solid #e6e0d5;
          background: #faf9f6;
          color: #4b5058;
          font-size: 10.5px;
          font-weight: 750;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          cursor: pointer;
        }

        .gcs-method-tabs button.active {
          background: #713b17;
          border-color: #713b17;
          color: #ffffff;
        }

        .gcs-input {
          width: 100%;
          height: 40px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid #e2ddd3;
          background: #faf9f6;
          font-size: 12px;
          color: #202633;
          outline: 0;
        }

        .gcs-input:focus {
          border-color: #713b17;
          background: #ffffff;
        }

        .gcs-drop {
          width: 100%;
          height: 44px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1.5px dashed #d4bfa4;
          background: #fcfaf6;
          color: #713b17;
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
        }

        .gcs-drop span {
          flex: 1;
          text-align: left;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .gcs-attached {
          font-style: normal;
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 2px 7px;
          border-radius: 6px;
          background: #e9f8f0;
          color: #139768;
          font-size: 10px;
          font-weight: 800;
        }

        .gcs-alert {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 11px;
          padding: 9px 11px;
          border-radius: 9px;
          font-size: 11px;
          font-weight: 700;
        }

        .gcs-alert.ok {
          background: #e9f8f0;
          color: #137333;
        }

        .gcs-alert.err {
          background: #fff3f2;
          color: #c53030;
        }

        .gcs-sell-btn {
          width: 100%;
          height: 44px;
          margin-top: 13px;
          border-radius: 10px;
          background: linear-gradient(145deg, #8c522b 0%, #713b17 60%, #3d1f10 100%);
          color: #ffffff;
          font-size: 12px;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          cursor: pointer;
        }

        .gcs-foot-note {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          margin-top: 9px;
          font-size: 10px;
          color: #7c7469;
        }

        .gcs-badge {
          padding: 2px 8px;
          border-radius: 999px;
          background: #f5ece0;
          color: #713b17;
          font-size: 10px;
          font-weight: 800;
        }

        .gcs-queue-list {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }

        .gcs-queue-item {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 11px;
          border-radius: 10px;
          background: #faf9f6;
          border: 1px solid #efeae1;
          text-align: left;
          cursor: pointer;
        }

        .gcs-q-ico {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          background: #f4eadc;
          color: #713b17;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .gcs-q-info {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
        }

        .gcs-q-info strong {
          font-size: 11.5px;
          font-weight: 800;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .gcs-q-info small {
          font-size: 9.5px;
          color: #858b95;
        }

        .gcs-q-right {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 2px;
          flex-shrink: 0;
        }

        .gcs-q-right strong {
          font-size: 11.5px;
          font-weight: 800;
          color: #139768;
        }

        .gcs-pill {
          font-size: 9px;
          font-weight: 800;
          padding: 2px 6px;
          border-radius: 999px;
        }

        .gcs-pill.queue {
          background: #fff2db;
          color: #8c522b;
        }

        .gcs-pill.done {
          background: #e9f8f0;
          color: #139768;
        }

        .gcs-modal-bg {
          position: fixed;
          inset: 0;
          z-index: 460;
          background: rgba(23, 19, 15, 0.58);
          display: grid;
          place-items: center;
          padding: 16px;
        }

        .gcs-modal {
          width: 100%;
          max-width: 380px;
          background: #ffffff;
          border-radius: 16px;
          padding: 20px;
          border: 1px solid #e9e7e2;
        }

        .gcs-modal-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 12px;
        }

        .gcs-modal-head span {
          font-size: 9px;
          font-weight: 800;
          color: #8c522b;
        }

        .gcs-modal-head h3 {
          margin: 3px 0 0;
          font-size: 17px;
          font-weight: 850;
        }

        .gcs-x {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          background: #f5f3ef;
          display: grid;
          place-items: center;
          cursor: pointer;
        }

        .gcs-modal-rows {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 12px;
          border-radius: 11px;
          background: #faf8f4;
          font-size: 11.5px;
        }

        .gcs-modal-rows > div {
          display: flex;
          justify-content: space-between;
          gap: 8px;
        }

        .gcs-modal-rows span {
          color: #7c7469;
        }

        .gcs-modal-rows strong.gold {
          color: #713b17;
        }

        @media (max-width: 920px) {
          .gcs-grid {
            grid-template-columns: 1fr;
          }
          .gcs-brands,
          .gcs-range-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 540px) {
          .gcs-row-2,
          .gcs-method-tabs {
            grid-template-columns: 1fr;
          }
          .gcs-brands {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}