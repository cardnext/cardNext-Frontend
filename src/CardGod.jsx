// CardGod.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  ArrowRight,
  ArrowLeftRight,
  LogIn,
  Menu,
  X,
  Wallet,
  Bitcoin,
  ReceiptText,
  Gift,
  Smartphone,
  Check,
  Zap,
  Sparkles,
  Calculator,
} from "lucide-react";
import brandLogoPng from "./assets/cardnext.png";

const NAV_ITEMS = [
  { id: "calculator", label: "Calculator" },
  { id: "command", label: "Workspace" },
  { id: "features", label: "Features" },
  { id: "how-it-works", label: "How It Works" },
];

const HERO_STATS = [
  { value: "190+", label: "eSIM Destinations" },
  { value: "5", label: "Core FX Currencies" },
  { value: "24/7", label: "Instant Settlement" },
  { value: "99.9%", label: "Uptime Target" },
];

export const CALC_CRYPTO = {
  BTC: { label: "BTC", usd: 96400 },
  ETH: { label: "ETH", usd: 3420 },
  USDT: { label: "USDT", usd: 1 },
  SOL: { label: "SOL", usd: 215 },
};

export const CALC_GIFT_CARDS = {
  apple: { label: "Apple", rateNgn: 1180 },
  steam: { label: "Steam", rateNgn: 1240 },
  amazon: { label: "Amazon", rateNgn: 1210 },
  xbox: { label: "Xbox", rateNgn: 1160 },
};

const API_BASE = (
  import.meta.env.VITE_API_BASE || import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

// Reads the rates saved in the admin dashboard.
function useAdminGiftConfig() {
  const [state, setState] = useState({ config: null, failed: false });
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/gift-cards/sell-config`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok || !data.config || data.fallback) throw new Error("no rates");
        if (alive) setState({ config: data.config, failed: false });
      } catch {
        if (alive) setState((prev) => ({ ...prev, failed: !prev.config }));
      }
    };
    load();
    window.addEventListener("focus", load);
    window.addEventListener("cardnext:sell-config-updated", load);
    return () => {
      alive = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("cardnext:sell-config-updated", load);
    };
  }, []);
  return state;
}

// Same formula as quote() in gift.js, for a US card in the first listed format.
function buildGiftRates(config, amount) {
  const country = config?.countries?.find((c) => c.code === "US" && c.enabled !== false);
  if (!country) return null;
  const defaults = [["apple", "Apple", 1], ["amazon", "Amazon", 0.94], ["steam", "Steam", 0.97], ["google-play", "Google", 0.92]]
    .map(([id, name, multiplier]) => ({ id, name, multiplier }));
  const hidden = new Set(config.hiddenProductIds || []);
  const brands = (config.brands?.length ? config.brands : defaults).filter((b) => !hidden.has(String(b.id)));
  let bonus;
  if (config.tiers?.length) {
    const sorted = [...config.tiers].sort((a, b) => a.from - b.from);
    bonus = Number(sorted.reduce((pick, t) => (amount >= t.from ? t : pick), sorted[0]).bonus) || 0;
  } else {
    bonus = [-0.03, 0, 0.025, 0.045][amount >= 250 ? 3 : amount >= 100 ? 2 : amount >= 50 ? 1 : 0];
  }
  const cardType = config.cardTypes?.[0] || "E-Code";
  const custom = Number(config.typeFactors?.[cardType]);
  const typeFactor = custom > 0 ? custom : cardType.toLowerCase().includes("physical") ? 0.97 : 1;
  const map = {};
  brands.slice(0, 4).forEach((b) => {
    map[b.id] = {
      label: String(b.name).split(" ")[0],
      rateNgn: Math.round(country.baseRate * Number(b.multiplier || 1) * typeFactor * (1 + bonus)),
    };
  });
  return Object.keys(map).length ? map : null;
}

export const CALC_CURRENCIES = {
  NGN: { symbol: "₦", fromUsd: 1620 },
  USD: { symbol: "$", fromUsd: 1 },
  RMB: { symbol: "¥", fromUsd: 7.25 },
};

const FEATURE_BLOCKS = [
  {
    id: "crypto",
    pageName: "Crypto & RWA",
    kicker: "CRYPTO & RWA",
    title: "Trade & Hold Digital Assets Seamlessly",
    description:
      "Monitor live valuations, manage your crypto vault alongside your multi-currency balance, and convert between digital assets and supported currencies in seconds.",
    bullets: [
      "Real-time asset & FX rate visibility",
      "Unified portfolio view with your main wallet",
      "Clean, transparent execution flow",
    ],
    accentTone: "espresso",
    visualKind: "crypto",
    reverse: false,
  },
  {
    id: "fx",
    pageName: "Wallet & Cards",
    kicker: "MULTI-CURRENCY & FX",
    title: "Move Money Across Currencies & RMB",
    description:
      "Switch display currencies effortlessly, inspect live exchange rates, and prepare cross-border payouts without friction.",
    bullets: [
      "Instant USD, EUR, GBP, RMB & NGN rate checks",
      "Built-in smart converter with live spreads",
      "Designed for borderless everyday spending",
    ],
    accentTone: "gold",
    visualKind: "fx",
    reverse: true,
  },
  {
    id: "bills",
    anchorId: "bills-and-esim",
    pageName: "Bills & Utilities",
    kicker: "BILLS & UTILITIES",
    title: "Pay Bills & Metered Utilities Fast",
    description:
      "Verify account or meter details upfront and settle power, airtime, data, and utility bills straight from your CardNext balance.",
    bullets: [
      "Upfront meter & account verification",
      "Instant receipts & transaction history",
      "Zero cluttered menus",
    ],
    accentTone: "caramel",
    visualKind: "bills",
    reverse: false,
  },
  {
    id: "giftcards",
    pageName: "Gift Cards",
    kicker: "GIFT CARDS & ESIM",
    title: "Global Gift Cards & Travel eSIMs",
    description:
      "Pick up popular digital gift cards or activate a travel data eSIM across 190+ destinations—all inside one cohesive workspace.",
    bullets: [
      "Instant digital delivery & pass tracking",
      "Data usage & validity visibility",
      "One account for travel & rewards",
    ],
    accentTone: "espresso",
    visualKind: "gifts",
    reverse: true,
  },
];

const BILL_TILES = [
  { label: "Power Meter", pageName: "Bills & Utilities", tab: "electricity" },
  { label: "Airtime", pageName: "Bills & Utilities", tab: "airtime" },
  { label: "Data Pass", pageName: "Bills & Utilities", tab: "data" },
  { label: "Cable TV", pageName: "Bills & Utilities", tab: "cable" },
  { label: "Internet", pageName: "Bills & Utilities", tab: "internet" },
  { label: "Receipts", pageName: "Bills & Utilities", tab: "receipts" },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Create or Sign In",
    text: "Access your CardNext account in seconds with streamlined authentication.",
  },
  {
    step: "02",
    title: "Fund Your Wallet",
    text: "Top up your balance and view your multi-currency wallet and crypto vault side by side.",
  },
  {
    step: "03",
    title: "Transact & Go",
    text: "Convert currencies, pay bills, buy eSIMs, or manage gift cards in one place.",
  },
];

const INITIAL_BUBBLES = [
  { id: 1, left: 8, top: 18, size: 46, dur: 9.5, delay: 0, dx: 22, dy: -26, tint: "gold" },
  { id: 2, left: 88, top: 15, size: 58, dur: 11.2, delay: -2.4, dx: -26, dy: 24, tint: "brown" },
  { id: 3, left: 12, top: 44, size: 36, dur: 8.4, delay: -4.1, dx: 28, dy: 18, tint: "cream" },
  { id: 4, left: 84, top: 42, size: 48, dur: 10.6, delay: -1.5, dx: -20, dy: -24, tint: "gold" },
  { id: 5, left: 9, top: 72, size: 54, dur: 12.0, delay: -3.2, dx: 24, dy: -20, tint: "brown" },
  { id: 6, left: 90, top: 68, size: 40, dur: 9.0, delay: -5.0, dx: -24, dy: -22, tint: "gold" },
  { id: 7, left: 18, top: 88, size: 44, dur: 10.2, delay: -2.8, dx: 18, dy: -28, tint: "cream" },
  { id: 8, left: 80, top: 86, size: 52, dur: 11.6, delay: -0.9, dx: -22, dy: -18, tint: "brown" },
];

const POP_PARTICLES = [
  { angle: 0, dist: 28 },
  { angle: 51, dist: 32 },
  { angle: 102, dist: 26 },
  { angle: 153, dist: 30 },
  { angle: 204, dist: 27 },
  { angle: 255, dist: 31 },
  { angle: 306, dist: 29 },
];

function BrandLogo({ className = "" }) {
  return (
    <img
      src={brandLogoPng}
      alt="CardNext"
      className={`cg-brand-logo ${className}`}
    />
  );
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function useSmoothSectionScroll(headerRef) {
  const rafRef = useRef(null);

  const cancelScroll = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const scrollToSection = useCallback(
    (sectionId) => {
      cancelScroll();

      const targetEl =
        sectionId === "top" ? document.body : document.getElementById(sectionId);
      if (!targetEl) return;

      const headerHeight = headerRef.current
        ? headerRef.current.getBoundingClientRect().height
        : 54;
      const offset = sectionId === "top" ? 0 : headerHeight + 16;

      const startY = window.scrollY || window.pageYOffset || 0;
      const targetRectTop = targetEl.getBoundingClientRect().top + startY;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const destinationY = Math.min(
        maxScroll,
        Math.max(0, targetRectTop - offset)
      );
      const distance = destinationY - startY;

      if (Math.abs(distance) < 2) return;

      const prefersReduced =
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (prefersReduced) {
        window.scrollTo(0, destinationY);
        return;
      }

      const duration = Math.min(1050, Math.max(460, Math.abs(distance) * 0.4));
      const startTime = performance.now();

      const step = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        const eased = easeInOutCubic(progress);

        window.scrollTo(0, startY + distance * eased);

        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(step);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = window.requestAnimationFrame(step);
    },
    [headerRef, cancelScroll]
  );

  useEffect(() => {
    window.addEventListener("touchstart", cancelScroll, { passive: true });
    window.addEventListener("wheel", cancelScroll, { passive: true });
    return () => {
      cancelScroll();
      window.removeEventListener("touchstart", cancelScroll);
      window.removeEventListener("wheel", cancelScroll);
    };
  }, [cancelScroll]);

  return scrollToSection;
}

function useDropInView(threshold = 0.05) {
  const ref = useRef(null);
  const [droppedIn, setDroppedIn] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const checkVisible = () => {
      const rect = node.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.98 && rect.bottom > 0) {
        setDroppedIn(true);
        return true;
      }
      return false;
    };

    if (checkVisible()) return;

    const handleScrollOrHash = () => {
      if (checkVisible()) {
        window.removeEventListener("scroll", handleScrollOrHash, true);
        window.removeEventListener("hashchange", handleScrollOrHash);
      }
    };

    window.addEventListener("scroll", handleScrollOrHash, { passive: true, capture: true });
    window.addEventListener("hashchange", handleScrollOrHash);

    let observer = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setDroppedIn(true);
            observer.unobserve(entry.target);
          }
        },
        {
          threshold,
          rootMargin: "60px 0px 60px 0px",
        }
      );
      observer.observe(node);
    } else {
      setDroppedIn(true);
    }

    return () => {
      window.removeEventListener("scroll", handleScrollOrHash, true);
      window.removeEventListener("hashchange", handleScrollOrHash);
      if (observer) observer.disconnect();
    };
  }, [threshold]);

  return [ref, droppedIn];
}

function PlayfulBubblesLayer() {
  const [bubbles, setBubbles] = useState(INITIAL_BUBBLES);
  const [bursts, setBursts] = useState([]);
  const timersRef = useRef([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const handlePop = (bubble, e) => {
    e.stopPropagation();

    setBubbles((prev) => prev.filter((b) => b.id !== bubble.id));

    const burstId = `${bubble.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBursts((prev) => [
      ...prev,
      {
        id: burstId,
        left: bubble.left,
        top: bubble.top,
        size: bubble.size,
        tint: bubble.tint,
      },
    ]);

    const cleanBurstTimer = window.setTimeout(() => {
      setBursts((prev) => prev.filter((item) => item.id !== burstId));
    }, 560);

    const respawnTimer = window.setTimeout(() => {
      const tints = ["gold", "brown", "cream"];
      const isLeftSide = Math.random() < 0.5;
      const nextLeft = isLeftSide
        ? Math.floor(6 + Math.random() * 14)
        : Math.floor(80 + Math.random() * 14);
      const nextTop = Math.floor(14 + Math.random() * 76);
      const nextSize = Math.floor(34 + Math.random() * 22);
      const nextDur = Number((8.2 + Math.random() * 4.2).toFixed(1));
      const nextDx = Math.round((Math.random() - 0.5) * 44);
      const nextDy = Math.round((Math.random() - 0.5) * 42);
      const nextTint = tints[Math.floor(Math.random() * tints.length)];

      setBubbles((prev) => [
        ...prev,
        {
          id: Date.now() + Math.floor(Math.random() * 10000),
          left: nextLeft,
          top: nextTop,
          size: nextSize,
          dur: nextDur,
          delay: 0,
          dx: nextDx,
          dy: nextDy,
          tint: nextTint,
        },
      ]);
    }, 2200);

    timersRef.current.push(cleanBurstTimer, respawnTimer);
  };

  return (
    <div className="cg-bubbles-layer" aria-label="Interactive floating bubbles">
      {bubbles.map((b) => (
        <button
          key={b.id}
          type="button"
          className={`cg-bubble tint-${b.tint}`}
          aria-label="Pop bubble"
          title="Pop me!"
          onClick={(e) => handlePop(b, e)}
          style={{
            left: `${b.left}%`,
            top: `${b.top}%`,
            width: `${b.size}px`,
            height: `${b.size}px`,
            "--b-dur": `${b.dur}s`,
            "--b-delay": `${b.delay}s`,
            "--b-dx": `${b.dx}px`,
            "--b-dy": `${b.dy}px`,
          }}
        >
          <span className="cg-bubble-shine" />
        </button>
      ))}

      {bursts.map((burst) => (
        <div
          key={burst.id}
          className={`cg-bubble-burst tint-${burst.tint}`}
          style={{
            left: `${burst.left}%`,
            top: `${burst.top}%`,
            width: `${burst.size}px`,
            height: `${burst.size}px`,
          }}
        >
          <span className="cg-burst-ring" />
          {POP_PARTICLES.map((p) => {
            const rad = (p.angle * Math.PI) / 180;
            const tx = Math.round(Math.cos(rad) * p.dist);
            const ty = Math.round(Math.sin(rad) * p.dist);
            return (
              <i
                key={p.angle}
                className="cg-burst-droplet"
                style={{
                  "--p-tx": `${tx}px`,
                  "--p-ty": `${ty}px`,
                }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

function DropPane({ id, className = "", delayMs = 0, children }) {
  const [ref, droppedIn] = useDropInView(0.05);

  return (
    <div
      ref={ref}
      id={id}
      style={{ "--drop-delay": `${delayMs}ms` }}
      className={`cg-drop-pane ${droppedIn ? "is-dropped" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

function formatCalcCurrency(value, currencyCode, symbolOverride) {
  const meta = CALC_CURRENCIES[currencyCode] || CALC_CURRENCIES.NGN;
  const symbol = symbolOverride || meta.symbol;
  const safe = Number.isFinite(value) ? value : 0;
  return `${symbol}${safe.toLocaleString(undefined, {
    minimumFractionDigits: currencyCode === "USD" ? 2 : 0,
    maximumFractionDigits: currencyCode === "USD" ? 2 : 2,
  })}`;
}

export function CryptoGiftCalculator({
  mode,
  setMode,
  coin,
  setCoin,
  cardBrand,
  setCardBrand,
  currency,
  amount,
  setAmount,
  flipping,
  onCycleCurrency,
  onNavigateProduct,
  inPopover = false,
  isPrimaryPane = false,
  liveCryptoRates = null,
  liveGiftCardRates = null,
  liveCurrency = null,
}) {
  const [flowKey, setFlowKey] = useState(0);
  const [flowDir, setFlowDir] = useState("right");
  const parsedAmount = Math.max(0, parseFloat(amount) || 0);

  const triggerFlow = useCallback((dir = "right") => {
    setFlowDir(dir);
    setFlowKey((k) => k + 1);
  }, []);

  const cryptoMap = useMemo(() => {
    if (Array.isArray(liveCryptoRates) && liveCryptoRates.length > 0) {
      const next = {};
      liveCryptoRates.slice(0, 4).forEach((item) => {
        const sym = String(item.symbol || "").toUpperCase();
        if (!sym) return;
        const ratePer100NGN = Number(item.displayRateForUser) || 0;
        const ngnPerUsd = CALC_CURRENCIES.NGN.fromUsd || 1620;
        const usdPer100 = ngnPerUsd > 0 ? ratePer100NGN / ngnPerUsd : 100;
        const unitUsd =
          sym === "BTC"
            ? Math.max(1, usdPer100) * 964
            : sym === "ETH"
            ? Math.max(1, usdPer100) * 34.2
            : sym === "SOL"
            ? Math.max(1, usdPer100) * 2.15
            : Math.max(0.01, usdPer100 / 100);
        next[sym] = { label: sym, usd: unitUsd };
      });
      // Keep the buttons in the same order, however the server sorts the rates.
      const order = Object.keys(CALC_CRYPTO);
      const rank = (sym) => (order.includes(sym) ? order.indexOf(sym) : order.length);
      const sorted = Object.fromEntries(
        Object.entries(next).sort(([a], [b]) => rank(a) - rank(b))
      );
      if (Object.keys(sorted).length > 0) return sorted;
    }
    return CALC_CRYPTO;
  }, [liveCryptoRates]);

  const giftConfig = useAdminGiftConfig();
  const giftCardMap = useMemo(
    () =>
      buildGiftRates(giftConfig.config, parsedAmount) || {
        apple: { label: "Apple", rateNgn: 0 },
      },
    [giftConfig.config, parsedAmount]
  );

  const effectiveCurrency = useMemo(() => {
    if (liveCurrency?.currency) {
      const code = String(liveCurrency.currency).toUpperCase();
      const fromUsd = liveCurrency.rateToUSD
        ? 1 / Number(liveCurrency.rateToUSD)
        : CALC_CURRENCIES[code]?.fromUsd || 1;
      return {
        code,
        symbol: liveCurrency.symbol || CALC_CURRENCIES[code]?.symbol || "$",
        fromUsd,
      };
    }
    const code = currency || "NGN";
    const fallback = CALC_CURRENCIES[code] || CALC_CURRENCIES.NGN;
    return { code, symbol: fallback.symbol, fromUsd: fallback.fromUsd };
  }, [liveCurrency, currency]);

  const summary = useMemo(() => {
    const ngnFromUsd = CALC_CURRENCIES.NGN.fromUsd || 1620;
    if (mode === "crypto") {
      const keys = Object.keys(cryptoMap);
      const coinMeta = cryptoMap[coin] || cryptoMap[keys[0]] || CALC_CRYPTO.BTC;
      const total = parsedAmount * coinMeta.usd * effectiveCurrency.fromUsd;
      return {
        total,
        rateText: `1 ${coinMeta.label} ≈ ${formatCalcCurrency(
          coinMeta.usd * effectiveCurrency.fromUsd,
          effectiveCurrency.code,
          effectiveCurrency.symbol
        )}`,
        presets: [0.05, 0.25, 1, 2],
        unit: coinMeta.label,
        label: `${coinMeta.label} Amount`,
        pageName: "Crypto & RWA",
      };
    }
    const keys = Object.keys(giftCardMap);
    const cardMeta =
      giftCardMap[cardBrand] || giftCardMap[keys[0]] || CALC_GIFT_CARDS.apple;
    const ngnTotal = parsedAmount * cardMeta.rateNgn;
    const total =
      effectiveCurrency.code === "NGN"
        ? ngnTotal
        : (ngnTotal / (Number(giftConfig.config?.currencies?.NGN?.rate) || ngnFromUsd)) *
          effectiveCurrency.fromUsd;
    return {
      total,
      rateText: cardMeta.rateNgn
        ? `${cardMeta.label} · ₦${cardMeta.rateNgn}/$`
        : giftConfig.failed ? "Rate unavailable" : "Loading rate…",
      presets: [50, 100, 250, 500],
      unit: "USD",
      label: "Card Value (USD)",
      pageName: "Gift Cards",
    };
  }, [mode, coin, cardBrand, effectiveCurrency, parsedAmount, cryptoMap, giftCardMap, giftConfig]);

  const itemKeys =
    mode === "crypto" ? Object.keys(cryptoMap) : Object.keys(giftCardMap);
  const chosenKey = mode === "crypto" ? coin : cardBrand;
  const selectedKey = itemKeys.includes(chosenKey) ? chosenKey : itemKeys[0];
  const activeIdx = Math.max(0, itemKeys.indexOf(selectedKey));

  return (
    <div
      className={`cg-calc-box ${inPopover ? "is-popover" : ""} ${
        isPrimaryPane ? "is-glow-pane" : ""
      }`}
    >
      <div className="cg-calc-toolbar">
        <div className="cg-calc-mode-switch" role="tablist" aria-label="Calculator type">
          <span
            className={`cg-calc-mode-thumb ${mode === "gift" ? "is-right" : ""}`}
            aria-hidden="true"
          />
          <button
            type="button"
            role="tab"
            aria-selected={mode === "crypto"}
            className={`cg-calc-mode-btn ${mode === "crypto" ? "is-active" : ""}`}
            onClick={() => {
              triggerFlow("left");
              setMode("crypto");
              setAmount("0.25");
            }}
          >
            <Bitcoin size={15} />
            <span>Crypto</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "gift"}
            className={`cg-calc-mode-btn ${mode === "gift" ? "is-active" : ""}`}
            onClick={() => {
              triggerFlow("right");
              setMode("gift");
              setAmount("100");
            }}
          >
            <Gift size={15} />
            <span>Gift Card</span>
          </button>
        </div>

        <button
          type="button"
          className={`cg-calc-fx-toggle ${flipping ? "is-spinning" : ""}`}
          onClick={() => {
            triggerFlow("right");
            onCycleCurrency();
          }}
          aria-label="Switch payout currency"
          title="Switch currency"
        >
          <ArrowLeftRight size={14} />
          <span key={`curr-${effectiveCurrency.code}`} className="cg-flow-chip-text">
            {effectiveCurrency.code}
          </span>
        </button>
      </div>

      <div
        key={`nav-${mode}`}
        className="cg-calc-items"
        style={{
          "--item-count": Math.max(1, itemKeys.length),
          "--active-idx": activeIdx,
          gridTemplateColumns: `repeat(${Math.max(1, itemKeys.length)}, minmax(0, 1fr))`,
        }}
      >
        <span className="cg-calc-item-glide" aria-hidden="true" />
        {mode === "crypto"
          ? Object.keys(cryptoMap).map((key, idx) => (
              <button
                key={key}
                type="button"
                className={`cg-calc-item-btn ${selectedKey === key ? "is-selected" : ""}`}
                onClick={() => {
                  triggerFlow(idx >= activeIdx ? "right" : "left");
                  setCoin(key);
                }}
              >
                {key}
              </button>
            ))
          : Object.entries(giftCardMap).map(([key, item], idx) => (
              <button
                key={key}
                type="button"
                className={`cg-calc-item-btn ${selectedKey === key ? "is-selected" : ""}`}
                onClick={() => {
                  triggerFlow(idx >= activeIdx ? "right" : "left");
                  setCardBrand(key);
                }}
              >
                {item.label}
              </button>
            ))}
      </div>

      <div className="cg-calc-entry">
        <div
          key={`meta-${flowKey}-${mode}-${coin}-${cardBrand}-${effectiveCurrency.code}`}
          className={`cg-calc-entry-meta cg-flow-glide-${flowDir}`}
        >
          <span>{summary.label}</span>
          <span>{summary.rateText}</span>
        </div>
        <div className="cg-calc-entry-field">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-label="Calculator amount"
            className="cg-calc-input"
          />
          <span
            key={`unit-${summary.unit}`}
            className="cg-calc-unit cg-flow-chip-text"
          >
            {summary.unit}
          </span>
        </div>
        <div className="cg-calc-preset-row">
          {summary.presets.map((preset) => {
            const isActivePreset = String(parsedAmount) === String(preset);
            return (
              <button
                key={preset}
                type="button"
                className={`cg-calc-preset-btn ${isActivePreset ? "is-preset-active" : ""}`}
                onClick={() => {
                  triggerFlow("right");
                  setAmount(String(preset));
                }}
              >
                {mode === "crypto" ? preset : `$${preset}`}
              </button>
            );
          })}
        </div>
      </div>

      <div className="cg-calc-output">
        <div
          key={`out-${flowKey}-${mode}-${coin}-${cardBrand}-${effectiveCurrency.code}`}
          className={`cg-calc-output-readout cg-flow-glide-${flowDir}`}
        >
          <small className="cg-calc-output-kicker">
            ESTIMATED ({effectiveCurrency.code})
          </small>
          <strong className="cg-calc-output-value">
            {formatCalcCurrency(
              summary.total,
              effectiveCurrency.code,
              effectiveCurrency.symbol
            )}
          </strong>
        </div>
        <button
          type="button"
          className="cg-calc-action-btn"
          onClick={() => onNavigateProduct?.(summary.pageName)}
        >
          <span>Trade</span>
          <ArrowRight size={15} className="cg-calc-btn-arrow" />
        </button>
      </div>
    </div>
  );
}

function CommandCenterPreview({ onNavigateProduct }) {
  return (
    <div className="cg-cmd-stage">
      <div className="cg-cmd-window cg-float-slow">
        <div className="cg-cmd-topbar">
          <span className="cg-cmd-dots">
            <i />
            <i />
            <i />
          </span>
          <span className="cg-cmd-url">cardnext.ng / workspace</span>
          <span className="cg-cmd-live">
            <i className="cg-pulse-dot" /> Live
          </span>
        </div>

        <div className="cg-cmd-body">
          <div className="cg-cmd-sidebar">
            <button
              type="button"
              className="cg-cmd-nav-pill is-active"
              onClick={() => onNavigateProduct?.("Dashboard")}
            >
              Overview
            </button>
            <button
              type="button"
              className="cg-cmd-nav-pill"
              onClick={() => onNavigateProduct?.("Wallet & Cards")}
            >
              Wallet & Cards
            </button>
            <button
              type="button"
              className="cg-cmd-nav-pill"
              onClick={() => onNavigateProduct?.("Global eSIMs")}
            >
              Global eSIM
            </button>
            <button
              type="button"
              className="cg-cmd-nav-pill"
              onClick={() => onNavigateProduct?.("Bills & Utilities")}
            >
              Bills & FX
            </button>
          </div>

          <div className="cg-cmd-main">
            <div className="cg-cmd-vault-banner">
              <div>
                <small>PORTFOLIO OVERVIEW</small>
                <strong>$14,820.00 USD</strong>
              </div>
              <span className="cg-cmd-chip">+8.4%</span>
            </div>

            <div className="cg-cmd-mini-grid">
              <button
                type="button"
                className="cg-cmd-mini-card"
                onClick={() => onNavigateProduct?.("Wallet & Cards")}
              >
                <Wallet size={14} />
                <span>Multi-FX Wallet</span>
                <strong>USD · EUR · GBP</strong>
              </button>
              <button
                type="button"
                className="cg-cmd-mini-card is-gold"
                onClick={() => onNavigateProduct?.("Crypto & RWA")}
              >
                <Bitcoin size={14} />
                <span>Crypto Vault</span>
                <strong>$6,420.00</strong>
              </button>
              <button
                type="button"
                className="cg-cmd-mini-card"
                onClick={() => onNavigateProduct?.("Global eSIMs")}
              >
                <Smartphone size={14} />
                <span>Travel eSIM</span>
                <strong>190+ Regions</strong>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="cg-float-badge cg-badge-tl">
        <Zap size={13} />
        <span>Instant Settlement</span>
      </div>
      <div className="cg-float-badge cg-badge-br">
        <Sparkles size={13} />
        <span>Unified Vault</span>
      </div>
    </div>
  );
}

function FeatureArtwork({ kind, tone, onNavigateProduct }) {
  return (
    <div className={`cg-art-frame tone-${tone}`}>
      <div className="cg-art-glow" aria-hidden="true" />
      {kind === "crypto" && (
        <div className="cg-token-cluster cg-float-slow">
          <button
            type="button"
            className="cg-token-node main"
            onClick={() => onNavigateProduct?.("Crypto & RWA")}
          >
            <Bitcoin size={26} />
            <strong>BTC / USDT</strong>
          </button>
          <button
            type="button"
            className="cg-token-node orb-1"
            onClick={() => onNavigateProduct?.("Crypto & RWA")}
          >
            <span>ETH</span>
          </button>
          <button
            type="button"
            className="cg-token-node orb-2"
            onClick={() => onNavigateProduct?.("Crypto & RWA")}
          >
            <span>SOL</span>
          </button>
          <button
            type="button"
            className="cg-token-node orb-3"
            onClick={() => onNavigateProduct?.("Crypto & RWA")}
          >
            <span>USD</span>
          </button>
        </div>
      )}

      {kind === "fx" && (
        <button
          type="button"
          className="cg-fx-card cg-float-slow"
          onClick={() => onNavigateProduct?.("Wallet & Cards")}
        >
          <div className="cg-fx-row">
            <span>FROM</span>
            <strong>USD · EUR · GBP</strong>
          </div>
          <div className="cg-fx-divider">
            <span className="cg-fx-pulse-line" />
            <i className="cg-fx-swap-pill">FX</i>
          </div>
          <div className="cg-fx-row">
            <span>TO</span>
            <strong>RMB · NGN</strong>
          </div>
        </button>
      )}

      {kind === "bills" && (
        <div className="cg-bills-matrix cg-float-slow">
          {BILL_TILES.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              className={`cg-bill-tile ${idx === 0 ? "is-featured" : ""}`}
              onClick={() => onNavigateProduct?.(item.pageName, { billTab: item.tab })}
            >
              <ReceiptText size={14} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {kind === "gifts" && (
        <div className="cg-gift-stack cg-float-slow">
          <button
            type="button"
            className="cg-gift-card back"
            onClick={() => onNavigateProduct?.("Global eSIMs")}
          >
            <Smartphone size={18} />
            <span>Global eSIM Pass</span>
          </button>
          <button
            type="button"
            className="cg-gift-card front"
            onClick={() => onNavigateProduct?.("Gift Cards")}
          >
            <Gift size={20} />
            <strong>Digital Gift Cards</strong>
            <small>Instant code delivery</small>
          </button>
        </div>
      )}
    </div>
  );
}

export default function CardGod({ setActivePage, onNavigateAuth, onOpenProductPage }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [calcMode, setCalcMode] = useState("crypto");
  const [calcCoin, setCalcCoin] = useState("BTC");
  const [calcCard, setCalcCard] = useState("apple");
  const [calcCurrency, setCalcCurrency] = useState("NGN");
  const [calcAmount, setCalcAmount] = useState("0.25");
  const [calcSpin, setCalcSpin] = useState(false);

  const mobileMenuRef = useRef(null);
  const headerWrapRef = useRef(null);
  const scrollToSection = useSmoothSectionScroll(headerWrapRef);

  useEffect(() => {
    const handleOutsidePointer = (event) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        setCalcOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointer);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleCycleCurrency = useCallback(() => {
    const list = ["NGN", "USD", "RMB"];
    setCalcSpin(true);
    setCalcCurrency((prev) => list[(list.indexOf(prev) + 1) % list.length]);
    window.setTimeout(() => setCalcSpin(false), 380);
  }, []);

  const handleNavClick = (e, sectionId) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    scrollToSection(sectionId);
  };

  const handleSignIn = () => {
    setMobileMenuOpen(false);
    setCalcOpen(false);
    if (typeof onNavigateAuth === "function") {
      onNavigateAuth();
      return;
    }
    if (typeof setActivePage === "function") {
      setActivePage("Auth");
    }
  };

  const handleNavigateProduct = useCallback(
    (pageName, meta = {}) => {
      setMobileMenuOpen(false);
      setCalcOpen(false);
      if (typeof onOpenProductPage === "function") {
        onOpenProductPage(pageName, meta);
        return;
      }
      if (typeof setActivePage === "function") {
        setActivePage(pageName);
      }
    },
    [onOpenProductPage, setActivePage]
  );

  const calcProps = {
    mode: calcMode,
    setMode: setCalcMode,
    coin: calcCoin,
    setCoin: setCalcCoin,
    cardBrand: calcCard,
    setCardBrand: setCalcCard,
    currency: calcCurrency,
    amount: calcAmount,
    setAmount: setCalcAmount,
    flipping: calcSpin,
    onCycleCurrency: handleCycleCurrency,
    onNavigateProduct: handleNavigateProduct,
  };

  return (
    <>
      <style>{`
        .cg-god-root {
          --bg: #f7f6f3;
          --surface: #ffffff;
          --surface-warm: #fbf9f5;
          --brown: #713b17;
          --brown-dark: #3d1f10;
          --brown-mid: #8c522b;
          --gold: #f3c77c;
          --gold-deep: #d49b43;
          --gold-wash: rgba(243, 199, 124, 0.22);
          --ink: #202633;
          --muted: #6f7582;
          --border: #e8e3d9;
          --shadow-sm: 0 8px 24px rgba(61, 31, 16, 0.045);
          --shadow-lg: 0 22px 54px rgba(61, 31, 16, 0.08);
          --flow-ease: cubic-bezier(0.22, 1, 0.36, 1);

          position: relative;
          min-height: 100vh;
          min-height: 100dvh;
          width: 100%;
          background:
            radial-gradient(circle at 50% 0%, rgba(243, 199, 124, 0.26), transparent 42%),
            radial-gradient(circle at 85% 32%, rgba(113, 59, 23, 0.07), transparent 45%),
            var(--bg);
          color: var(--ink);
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          padding: 0;
          box-sizing: border-box;
          overflow-x: clip;
          -webkit-text-size-adjust: 100%;
        }

        .cg-god-root * {
          box-sizing: border-box;
        }

        .cg-brand-logo {
          display: block;
          width: auto;
          height: var(--logo-h, 96px);
          max-width: var(--logo-max-w, 380px);
          object-fit: contain;
          flex-shrink: 0;
        }

        .cg-top-logo {
          --logo-h: 118px;
          --logo-max-w: 460px;
          margin: -18px 0;
          position: relative;
          z-index: 2;
        }

        @media (max-width: 768px) {
          .cg-top-logo {
            --logo-h: 68px;
            --logo-max-w: min(240px, 64vw);
            margin: -6px 0;
          }
        }

        .cg-footer-logo {
          --logo-h: 104px;
          --logo-max-w: min(360px, 72vw);
        }

        @media (max-width: 768px) {
          .cg-footer-logo {
            --logo-h: 76px;
          }
        }

        .cg-bubbles-layer {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 25;
          overflow: hidden;
        }

        .cg-bubble {
          position: fixed;
          pointer-events: auto;
          border-radius: 50%;
          padding: 0;
          cursor: pointer;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
          border: 1.5px solid rgba(255, 255, 255, 0.78);
          outline: none;
          transform: translate(-50%, -50%);
          animation: cgBubbleDrift var(--b-dur, 10s) ease-in-out var(--b-delay, 0s) infinite alternate;
          transition: transform 0.2s var(--flow-ease), filter 0.2s ease;
          will-change: transform;
        }

        @media (max-width: 640px) {
          .cg-bubble {
            opacity: 0.78;
          }
        }

        .cg-bubble:hover {
          transform: translate(-50%, -50%) scale(1.14);
          filter: brightness(1.06);
        }

        .cg-bubble.tint-gold {
          background: radial-gradient(circle at 30% 28%, rgba(255, 248, 226, 0.92), rgba(243, 199, 124, 0.56) 62%, rgba(212, 155, 67, 0.42) 100%);
          border-color: rgba(243, 199, 124, 0.85);
          box-shadow: 0 8px 20px rgba(212, 155, 67, 0.24), inset 0 -4px 10px rgba(113, 59, 23, 0.14);
        }

        .cg-bubble.tint-brown {
          background: radial-gradient(circle at 30% 28%, rgba(243, 199, 124, 0.45), rgba(140, 82, 43, 0.42) 64%, rgba(113, 59, 23, 0.36) 100%);
          border-color: rgba(140, 82, 43, 0.52);
          box-shadow: 0 8px 20px rgba(113, 59, 23, 0.16), inset 0 -4px 10px rgba(61, 31, 16, 0.16);
        }

        .cg-bubble.tint-cream {
          background: radial-gradient(circle at 30% 28%, rgba(255, 255, 255, 0.96), rgba(251, 249, 245, 0.72) 68%, rgba(243, 199, 124, 0.35) 100%);
          border-color: rgba(255, 255, 255, 0.95);
          box-shadow: 0 8px 18px rgba(61, 31, 16, 0.1), inset 0 -4px 8px rgba(212, 155, 67, 0.16);
        }

        .cg-bubble-shine {
          position: absolute;
          top: 18%;
          left: 22%;
          width: 32%;
          height: 20%;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.85);
          transform: rotate(-28deg);
          pointer-events: none;
        }

        @keyframes cgBubbleDrift {
          0% {
            transform: translate(-50%, -50%) translate3d(0px, 0px, 0) scale(1);
          }
          50% {
            transform: translate(-50%, -50%) translate3d(var(--b-dx, 20px), var(--b-dy, -22px), 0) scale(1.05);
          }
          100% {
            transform: translate(-50%, -50%) translate3d(calc(var(--b-dx, 20px) * -0.5), calc(var(--b-dy, -22px) * 0.6), 0) scale(0.97);
          }
        }

        .cg-bubble-burst {
          position: fixed;
          transform: translate(-50%, -50%);
          pointer-events: none;
        }

        .cg-burst-ring {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          border: 2px solid var(--gold-deep);
          animation: cgBurstRingAnim 0.46s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        .cg-bubble-burst.tint-brown .cg-burst-ring {
          border-color: var(--brown);
        }

        .cg-burst-droplet {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 7px;
          height: 7px;
          margin: -3.5px 0 0 -3.5px;
          border-radius: 50%;
          background: var(--gold-deep);
          animation: cgDropletPop 0.52s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        .cg-bubble-burst.tint-brown .cg-burst-droplet {
          background: var(--brown);
        }

        @keyframes cgBurstRingAnim {
          0% {
            opacity: 0.95;
            transform: scale(0.65);
          }
          100% {
            opacity: 0;
            transform: scale(1.55);
          }
        }

        @keyframes cgDropletPop {
          0% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
          }
          100% {
            opacity: 0;
            transform: translate3d(var(--p-tx, 24px), var(--p-ty, -24px), 0) scale(0.2);
          }
        }

        @keyframes cgHeroDropIn {
          0% {
            transform: translateY(-10px) scale(0.992);
          }
          100% {
            transform: translateY(0) scale(1);
          }
        }

        @keyframes cgFloatGentle {
          0%, 100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-7px);
          }
        }

        @keyframes cgBadgeFloat {
          0%, 100% {
            transform: translateY(0px) rotate(0deg);
          }
          50% {
            transform: translateY(-5px) rotate(1deg);
          }
        }

        @keyframes cgPulse {
          0%, 100% {
            opacity: 1;
            transform: scale(1);
          }
          50% {
            opacity: 0.45;
            transform: scale(0.82);
          }
        }

        @keyframes cgFlowBeam {
          0% {
            transform: translateX(-100%);
          }
          100% {
            transform: translateX(250%);
          }
        }

        @keyframes cgDropdownIn {
          0% {
            opacity: 0;
            transform: translateY(-6px) scale(0.98);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes cgCalcFabPulse {
          0%, 100% {
            transform: translateY(0) scale(1);
          }
          50% {
            transform: translateY(-3px) scale(1.03);
          }
        }

        @keyframes cgCalcSpin {
          0% {
            transform: rotate(0deg) scale(1);
          }
          50% {
            transform: rotate(180deg) scale(1.08);
          }
          100% {
            transform: rotate(360deg) scale(1);
          }
        }

        @keyframes cgPaneGlowAura {
          0%, 100% {
            box-shadow:
              0 22px 58px rgba(61, 31, 16, 0.14),
              0 0 0 1px rgba(243, 199, 124, 0.55),
              0 0 38px rgba(243, 199, 124, 0.28);
          }
          50% {
            box-shadow:
              0 26px 66px rgba(61, 31, 16, 0.18),
              0 0 0 1.5px rgba(243, 199, 124, 0.85),
              0 0 54px rgba(243, 199, 124, 0.42);
          }
        }

        @keyframes cgFlowSlideRight {
          0% {
            transform: translateX(14px) scale(0.992);
          }
          100% {
            transform: translateX(0) scale(1);
          }
        }

        @keyframes cgFlowSlideLeft {
          0% {
            transform: translateX(-14px) scale(0.992);
          }
          100% {
            transform: translateX(0) scale(1);
          }
        }

        @keyframes cgFlowGlideRight {
          0% {
            transform: translateX(10px);
          }
          100% {
            transform: translateX(0);
          }
        }

        @keyframes cgFlowGlideLeft {
          0% {
            transform: translateX(-10px);
          }
          100% {
            transform: translateX(0);
          }
        }

        @keyframes cgChipFlowPop {
          0% {
            transform: translateY(3px) scale(0.94);
          }
          100% {
            transform: translateY(0) scale(1);
          }
        }

        .cg-flow-slide-right {
          animation: cgFlowSlideRight 0.32s var(--flow-ease) both;
        }

        .cg-flow-slide-left {
          animation: cgFlowSlideLeft 0.32s var(--flow-ease) both;
        }

        .cg-flow-glide-right {
          animation: cgFlowGlideRight 0.28s var(--flow-ease) both;
        }

        .cg-flow-glide-left {
          animation: cgFlowGlideLeft 0.28s var(--flow-ease) both;
        }

        .cg-flow-chip-text {
          display: inline-block;
          animation: cgChipFlowPop 0.26s var(--flow-ease) both;
        }

        .cg-hero-anim {
          opacity: 1;
          animation: cgHeroDropIn 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        .cg-drop-pane {
          opacity: 1;
          transform: translateY(-8px);
          transition:
            transform 0.45s cubic-bezier(0.16, 1, 0.3, 1) var(--drop-delay, 0ms);
          will-change: transform;
        }

        .cg-drop-pane.is-dropped {
          opacity: 1;
          transform: translateY(0);
        }

        .cg-float-slow {
          animation: cgFloatGentle 5.4s ease-in-out infinite;
        }

        .cg-float-badge {
          animation: cgBadgeFloat 4.2s ease-in-out infinite;
        }

        .cg-header-wrap {
          position: sticky;
          top: 0;
          left: 0;
          right: 0;
          width: 100%;
          z-index: 60;
          padding-top: env(safe-area-inset-top, 0px);
          background: rgba(255, 255, 255, 0.94);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border-bottom: 1px solid rgba(232, 227, 217, 0.95);
          box-shadow: 0 4px 18px rgba(61, 31, 16, 0.04);
        }

        .cg-header {
          max-width: 1140px;
          width: 100%;
          min-height: 52px;
          margin: 0 auto;
          padding: 4px clamp(14px, 4vw, 36px);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .cg-brand {
          display: inline-flex;
          align-items: center;
          text-decoration: none;
          min-width: 0;
          flex-shrink: 1;
          transition: transform 0.2s var(--flow-ease);
        }

        .cg-brand:hover {
          transform: scale(1.03);
        }

        .cg-nav-desktop {
          display: flex;
          align-items: center;
          gap: 20px;
        }

        .cg-nav-links {
          display: flex;
          align-items: center;
          gap: 18px;
        }

        .cg-nav-link {
          text-decoration: none;
          font-size: 12px;
          font-weight: 650;
          color: var(--muted);
          padding: 4px 2px;
          border-bottom: 1.5px solid transparent;
          transition: color 0.18s ease, border-color 0.18s ease;
        }

        .cg-nav-link:hover {
          color: var(--brown-dark);
          border-bottom-color: var(--gold-deep);
        }

        .cg-btn-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          height: 36px;
          padding: 0 16px;
          border-radius: 10px;
          border: 0;
          background: linear-gradient(145deg, var(--brown-mid) 0%, var(--brown) 55%, var(--brown-dark) 100%);
          color: #ffffff;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          touch-action: manipulation;
          box-shadow: 0 8px 18px rgba(113, 59, 23, 0.2);
          transition:
            transform 0.24s var(--flow-ease),
            box-shadow 0.24s ease,
            filter 0.2s ease;
        }

        .cg-btn-primary:hover {
          transform: translateY(-2px);
          box-shadow: 0 12px 24px rgba(61, 31, 16, 0.26);
          filter: brightness(1.04);
        }

        .cg-btn-primary:active {
          transform: scale(0.98);
        }

        .cg-btn-primary .cg-arrow {
          transition: transform 0.24s var(--flow-ease);
        }

        .cg-btn-primary:hover .cg-arrow {
          transform: translateX(3px);
        }

        .cg-btn-ghost {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          height: 40px;
          padding: 0 16px;
          border-radius: 11px;
          text-decoration: none;
          background: var(--surface-warm);
          border: 1px solid var(--border);
          color: var(--brown-dark);
          font-size: 12.5px;
          font-weight: 750;
          touch-action: manipulation;
          transition: background 0.18s ease, border-color 0.18s ease;
        }

        .cg-btn-ghost:hover {
          background: #f2ece1;
          border-color: #d6be9e;
        }

        .cg-mobile-nav {
          display: none;
          position: relative;
          flex-shrink: 0;
        }

        .cg-hamburger {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: var(--surface-warm);
          border: 1px solid var(--border);
          color: var(--brown-dark);
          display: grid;
          place-items: center;
          cursor: pointer;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
          transition: background 0.18s ease, border-color 0.18s ease;
        }

        .cg-hamburger:hover,
        .cg-hamburger.is-open {
          background: #f2ece1;
          border-color: #d6be9e;
          color: var(--brown);
        }

        .cg-dropdown {
          position: absolute;
          top: calc(100% + 10px);
          right: 0;
          width: 220px;
          max-width: calc(100vw - 24px);
          padding: 10px;
          border-radius: 16px;
          background: var(--surface);
          border: 1px solid var(--border);
          box-shadow: 0 18px 42px rgba(37, 30, 22, 0.15);
          display: flex;
          flex-direction: column;
          gap: 3px;
          z-index: 80;
          animation: cgDropdownIn 0.18s var(--flow-ease) forwards;
        }

        .cg-dropdown-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 11px;
          border-radius: 9px;
          text-decoration: none;
          color: var(--brown-dark);
          font-size: 13px;
          font-weight: 650;
          transition: background 0.15s ease;
        }

        .cg-dropdown-item:hover {
          background: var(--surface-warm);
        }

        .cg-dropdown-sep {
          height: 1px;
          background: var(--border);
          margin: 5px 0;
        }

        .cg-dropdown-signin {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          width: 100%;
          height: 42px;
          border-radius: 10px;
          border: 0;
          background: linear-gradient(145deg, var(--brown-mid), var(--brown));
          color: #ffffff;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
          touch-action: manipulation;
        }

        @media (max-width: 768px) {
          .cg-nav-desktop {
            display: none;
          }
          .cg-mobile-nav {
            display: block;
          }
        }

        .cg-main {
          position: relative;
          z-index: 30;
          max-width: 1080px;
          margin: 0 auto;
          padding: clamp(28px, 5vw, 56px) clamp(14px, 4vw, 48px) 0;
          display: flex;
          flex-direction: column;
          gap: clamp(44px, 7.5vw, 88px);
        }

        .cg-hero {
          text-align: center;
          max-width: 740px;
          margin: 0 auto;
        }

        .cg-hero-h1 {
          margin: 4px 0 14px;
          font-size: clamp(28px, 5.4vw, 54px);
          font-weight: 900;
          letter-spacing: -1.3px;
          line-height: 1.1;
          color: var(--brown-dark);
        }

        .cg-hero-h1 span.cg-grad-word {
          background: linear-gradient(135deg, var(--brown) 0%, var(--brown-mid) 55%, var(--gold-deep) 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }

        .cg-hero-lead {
          margin: 0 auto 24px;
          max-width: 540px;
          font-size: clamp(13.5px, 1.8vw, 15.5px);
          line-height: 1.65;
          color: var(--muted);
        }

        .cg-hero-actions {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .cg-hero-cta-lg {
          height: 46px;
          padding: 0 24px;
          font-size: 13.5px;
          border-radius: 13px;
        }

        @media (max-width: 420px) {
          .cg-hero-actions {
            flex-direction: column;
            width: 100%;
          }
          .cg-hero-cta-lg {
            width: 100%;
          }
        }

        .cg-stats-bar {
          margin: 26px auto 0;
          max-width: 780px;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 20px;
          padding: 16px 12px;
          box-shadow: var(--shadow-sm);
        }

        @media (max-width: 640px) {
          .cg-stats-bar {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px 6px;
            padding: 14px 10px;
          }
        }

        .cg-stat-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 3px;
          padding: 4px 8px;
          border-right: 1px solid #efebe2;
        }

        .cg-stat-item:last-child {
          border-right: 0;
        }

        @media (max-width: 640px) {
          .cg-stat-item:nth-child(2n) {
            border-right: 0;
          }
        }

        .cg-stat-item strong {
          font-size: clamp(18px, 2.5vw, 24px);
          font-weight: 900;
          color: var(--brown-dark);
          letter-spacing: -0.6px;
        }

        .cg-stat-item span {
          font-size: 11px;
          font-weight: 650;
          color: var(--muted);
        }

        .cg-calc-section {
          position: relative;
          max-width: 660px;
          width: 100%;
          margin: 0 auto;
        }

        .cg-calc-glow-halo {
          position: absolute;
          inset: -14px;
          border-radius: 34px;
          background: radial-gradient(
            circle at 50% 35%,
            rgba(243, 199, 124, 0.42),
            rgba(212, 155, 67, 0.16) 52%,
            transparent 76%
          );
          filter: blur(18px);
          pointer-events: none;
          z-index: 0;
        }

        .cg-calc-box {
          position: relative;
          z-index: 2;
          background: linear-gradient(180deg, #ffffff 0%, #fcfbf8 100%);
          border: 1px solid var(--border);
          border-radius: 26px;
          padding: clamp(20px, 3.5vw, 30px);
          box-shadow: var(--shadow-lg);
          display: flex;
          flex-direction: column;
          gap: 16px;
          opacity: 1;
          visibility: visible;
        }

        .cg-calc-box.is-glow-pane {
          background: linear-gradient(180deg, #ffffff 0%, #fffdf8 100%);
          border-color: rgba(243, 199, 124, 0.78);
          animation: cgPaneGlowAura 3.8s ease-in-out infinite;
        }

        .cg-calc-box.is-popover {
          border: 0;
          box-shadow: none;
          padding: 0;
          background: transparent;
          gap: 10px;
        }

        .cg-calc-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }

        .cg-calc-mode-switch {
          position: relative;
          display: inline-grid;
          grid-template-columns: 1fr 1fr;
          background: var(--surface-warm);
          border: 1px solid var(--border);
          border-radius: 14px;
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
          border-radius: 11px;
          background: linear-gradient(145deg, var(--brown-mid), var(--brown-dark));
          box-shadow: 0 4px 12px rgba(61, 31, 16, 0.2), 0 0 14px rgba(243, 199, 124, 0.25);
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
          gap: 7px;
          height: 38px;
          padding: 0 18px;
          border-radius: 11px;
          border: 0;
          background: transparent;
          color: var(--muted);
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
          transition: color 0.24s var(--flow-ease), transform 0.16s var(--flow-ease);
        }

        .cg-calc-box.is-popover .cg-calc-mode-btn {
          height: 30px;
          padding: 0 12px;
          font-size: 11.5px;
        }

        .cg-calc-mode-btn:active {
          transform: scale(0.96);
        }

        .cg-calc-mode-btn.is-active {
          color: var(--gold);
        }

        .cg-calc-fx-toggle {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 38px;
          padding: 0 15px;
          border-radius: 12px;
          border: 1px solid rgba(212, 155, 67, 0.52);
          background: var(--gold-wash);
          color: var(--brown-dark);
          font-size: 12.5px;
          font-weight: 850;
          cursor: pointer;
          box-shadow: 0 0 18px rgba(243, 199, 124, 0.28);
          transition: transform 0.22s var(--flow-ease), background 0.2s ease, border-color 0.2s ease;
        }

        .cg-calc-box.is-popover .cg-calc-fx-toggle {
          height: 30px;
          padding: 0 10px;
          font-size: 11px;
          box-shadow: none;
        }

        .cg-calc-fx-toggle:hover {
          background: rgba(243, 199, 124, 0.36);
          border-color: var(--gold-deep);
          transform: translateY(-1px);
        }

        .cg-calc-fx-toggle:active {
          transform: scale(0.96);
        }

        .cg-calc-fx-toggle.is-spinning svg {
          animation: cgCalcSpin 0.38s var(--flow-ease);
        }

        .cg-calc-items {
          position: relative;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          isolation: isolate;
        }

        .cg-calc-item-glide {
          position: absolute;
          top: 0;
          bottom: 0;
          left: 0;
          width: calc((100% - (var(--item-count, 4) - 1) * 8px) / var(--item-count, 4));
          border-radius: 12px;
          background: linear-gradient(145deg, var(--brown-mid), var(--brown));
          box-shadow: 0 4px 14px rgba(113, 59, 23, 0.24), 0 0 16px rgba(243, 199, 124, 0.25);
          transform: translateX(calc(var(--active-idx, 0) * (100% + 8px)));
          transition: transform 0.34s var(--flow-ease);
          z-index: 0;
          pointer-events: none;
        }

        .cg-calc-box.is-popover .cg-calc-item-glide {
          border-radius: 9px;
        }

        .cg-calc-item-btn {
          position: relative;
          z-index: 1;
          height: 38px;
          border-radius: 12px;
          border: 1px solid var(--border);
          background: var(--surface-warm);
          color: var(--brown-dark);
          font-size: 12.5px;
          font-weight: 800;
          cursor: pointer;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          padding: 0 6px;
          transition:
            color 0.24s var(--flow-ease),
            border-color 0.24s var(--flow-ease),
            background 0.24s var(--flow-ease),
            transform 0.16s var(--flow-ease);
        }

        .cg-calc-box.is-popover .cg-calc-item-btn {
          height: 28px;
          font-size: 11px;
          border-radius: 9px;
        }

        .cg-calc-item-btn:hover:not(.is-selected) {
          border-color: var(--gold-deep);
          background: #fffdf8;
          transform: translateY(-1px);
        }

        .cg-calc-item-btn:active {
          transform: scale(0.96);
        }

        .cg-calc-item-btn.is-selected {
          background: transparent;
          border-color: transparent;
          color: #ffffff;
        }

        .cg-calc-entry {
          background: var(--surface-warm);
          border: 1px solid var(--border);
          border-radius: 18px;
          padding: 16px 18px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          overflow: hidden;
        }

        .cg-calc-box.is-popover .cg-calc-entry {
          padding: 10px 12px;
          border-radius: 14px;
          gap: 6px;
        }

        .cg-calc-entry-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 12px;
          font-weight: 700;
          color: var(--muted);
        }

        .cg-calc-box.is-popover .cg-calc-entry-meta {
          font-size: 10.5px;
        }

        .cg-calc-entry-field {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding-bottom: 4px;
          border-bottom: 1px solid #ece5d8;
          transition: border-color 0.22s var(--flow-ease);
        }

        .cg-calc-entry-field:focus-within {
          border-bottom-color: var(--gold-deep);
        }

        .cg-calc-input {
          width: 100%;
          min-width: 0;
          border: 0;
          background: transparent;
          color: var(--brown-dark);
          font-size: clamp(26px, 4.2vw, 34px);
          font-weight: 900;
          letter-spacing: -0.7px;
          outline: none;
          padding: 0;
        }

        .cg-calc-box.is-popover .cg-calc-input {
          font-size: 20px;
        }

        .cg-calc-unit {
          padding: 5px 12px;
          border-radius: 10px;
          background: var(--surface);
          border: 1px solid var(--border);
          font-size: 12px;
          font-weight: 850;
          color: var(--brown);
          flex-shrink: 0;
        }

        .cg-calc-box.is-popover .cg-calc-unit {
          padding: 3px 8px;
          font-size: 10.5px;
        }

        .cg-calc-preset-row {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          margin-top: 2px;
        }

        .cg-calc-preset-btn {
          height: 32px;
          border-radius: 10px;
          border: 1px solid #e6dfd2;
          background: var(--surface);
          color: var(--brown-mid);
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          transition:
            background 0.22s var(--flow-ease),
            color 0.22s var(--flow-ease),
            border-color 0.22s var(--flow-ease),
            transform 0.16s var(--flow-ease);
        }

        .cg-calc-box.is-popover .cg-calc-preset-btn {
          height: 24px;
          font-size: 10px;
          border-radius: 7px;
        }

        .cg-calc-preset-btn:hover {
          background: var(--gold-wash);
          border-color: rgba(212, 155, 67, 0.45);
          color: var(--brown-dark);
          transform: translateY(-1px);
        }

        .cg-calc-preset-btn:active {
          transform: scale(0.96);
        }

        .cg-calc-preset-btn.is-preset-active {
          background: rgba(243, 199, 124, 0.26);
          border-color: var(--gold-deep);
          color: var(--brown-dark);
        }

        .cg-calc-output {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          min-height: 82px;
          padding: 18px 22px;
          border-radius: 18px;
          background: linear-gradient(135deg, #21120a 0%, var(--brown) 65%, var(--brown-dark) 100%);
          color: #ffffff;
          box-shadow: 0 12px 26px rgba(61, 31, 16, 0.18), 0 0 28px rgba(243, 199, 124, 0.25);
          opacity: 1;
          visibility: visible;
          overflow: hidden;
        }

        .cg-calc-box.is-popover .cg-calc-output {
          min-height: 58px;
          padding: 11px 14px;
          border-radius: 14px;
          box-shadow: none;
        }

        .cg-calc-output-readout {
          min-width: 0;
          flex: 1;
          opacity: 1;
          visibility: visible;
        }

        .cg-calc-output-kicker {
          display: block;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 0.9px;
          color: var(--gold);
          line-height: 1.25;
          opacity: 1;
        }

        .cg-calc-output-value {
          display: block;
          font-size: clamp(24px, 3.8vw, 32px);
          font-weight: 900;
          letter-spacing: -0.6px;
          margin-top: 3px;
          color: #ffffff;
          line-height: 1.2;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          opacity: 1;
          visibility: visible;
          text-shadow: 0 0 18px rgba(243, 199, 124, 0.25);
        }

        .cg-calc-box.is-popover .cg-calc-output-value {
          font-size: 19px;
          text-shadow: none;
        }

        .cg-calc-action-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 42px;
          padding: 0 20px;
          border-radius: 12px;
          border: 0;
          background: var(--gold);
          color: var(--brown-dark);
          font-size: 12.5px;
          font-weight: 900;
          cursor: pointer;
          flex-shrink: 0;
          box-shadow: 0 0 20px rgba(243, 199, 124, 0.4);
          transition: transform 0.22s var(--flow-ease), filter 0.2s ease, box-shadow 0.22s ease;
        }

        .cg-calc-box.is-popover .cg-calc-action-btn {
          height: 34px;
          padding: 0 13px;
          font-size: 11.5px;
          border-radius: 10px;
          box-shadow: none;
        }

        .cg-calc-action-btn:hover {
          transform: translateY(-1px);
          filter: brightness(1.04);
          box-shadow: 0 4px 26px rgba(243, 199, 124, 0.56);
        }

        .cg-calc-action-btn:active {
          transform: scale(0.97);
        }

        .cg-calc-btn-arrow {
          transition: transform 0.24s var(--flow-ease);
        }

        .cg-calc-action-btn:hover .cg-calc-btn-arrow {
          transform: translateX(3px);
        }

        .cg-calc-fab {
          position: fixed;
          right: clamp(14px, 3vw, 26px);
          bottom: calc(18px + env(safe-area-inset-bottom, 0px));
          z-index: 65;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 40px;
          padding: 0 14px;
          border-radius: 999px;
          border: 1px solid rgba(243, 199, 124, 0.55);
          background: linear-gradient(145deg, var(--brown-dark), var(--brown));
          color: var(--gold);
          font-size: 11.5px;
          font-weight: 850;
          cursor: pointer;
          box-shadow: 0 12px 26px rgba(37, 20, 10, 0.26);
          animation: cgCalcFabPulse 3.2s ease-in-out infinite;
          transition: transform 0.2s var(--flow-ease);
        }

        .cg-calc-fab:hover {
          animation: none;
          transform: translateY(-2px) scale(1.04);
        }

        .cg-calc-backdrop {
          position: fixed;
          inset: 0;
          z-index: 75;
          background: rgba(24, 12, 6, 0.38);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: flex-end;
          justify-content: flex-end;
          padding: clamp(12px, 3vw, 26px);
          transition: opacity 0.22s var(--flow-ease);
        }

        .cg-calc-popover {
          width: 100%;
          max-width: 400px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 22px;
          padding: 14px;
          box-shadow: 0 22px 54px rgba(24, 12, 6, 0.26);
          animation: cgDropdownIn 0.24s var(--flow-ease) forwards;
        }

        .cg-calc-pop-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 8px;
          padding: 0 2px;
          font-size: 12px;
          font-weight: 850;
          color: var(--brown-dark);
        }

        .cg-calc-pop-top > span {
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .cg-calc-pop-close {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--surface-warm);
          color: var(--brown-dark);
          display: grid;
          place-items: center;
          cursor: pointer;
          transition: background 0.16s ease, transform 0.16s var(--flow-ease);
        }

        .cg-calc-pop-close:hover {
          background: #f2ece1;
          transform: scale(1.05);
        }

        .cg-section-head {
          text-align: center;
          max-width: 560px;
          margin: 0 auto 24px;
        }

        .cg-section-head small {
          display: inline-block;
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
          color: var(--brown-mid);
          margin-bottom: 6px;
        }

        .cg-section-head h2 {
          margin: 0 0 8px;
          font-size: clamp(22px, 3.6vw, 34px);
          font-weight: 900;
          letter-spacing: -0.8px;
          color: var(--brown-dark);
        }

        .cg-section-head p {
          margin: 0;
          font-size: 13.5px;
          line-height: 1.6;
          color: var(--muted);
        }

        .cg-cmd-stage {
          position: relative;
          max-width: 820px;
          margin: 0 auto;
          padding: 12px;
        }

        @media (max-width: 640px) {
          .cg-cmd-stage {
            padding: 0;
          }
        }

        .cg-cmd-window {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 22px;
          overflow: hidden;
          box-shadow: var(--shadow-lg);
        }

        .cg-cmd-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 11px 14px;
          background: var(--surface-warm);
          border-bottom: 1px solid var(--border);
          font-size: 11px;
          color: var(--muted);
        }

        .cg-cmd-url {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .cg-cmd-dots {
          display: inline-flex;
          gap: 5px;
          flex-shrink: 0;
        }

        .cg-cmd-dots i {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #dfd7c8;
          display: block;
        }

        .cg-cmd-live {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-weight: 750;
          color: var(--brown);
          flex-shrink: 0;
        }

        .cg-pulse-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--brown);
          animation: cgPulse 2s ease-in-out infinite;
        }

        .cg-cmd-body {
          display: grid;
          grid-template-columns: 170px minmax(0, 1fr);
          min-height: 220px;
        }

        @media (max-width: 640px) {
          .cg-cmd-body {
            grid-template-columns: 1fr;
          }
        }

        .cg-cmd-sidebar {
          padding: 14px;
          background: #fcfbf8;
          border-right: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        @media (max-width: 640px) {
          .cg-cmd-sidebar {
            flex-direction: row;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
            scrollbar-width: none;
            border-right: 0;
            border-bottom: 1px solid var(--border);
            padding: 10px 12px;
          }
          .cg-cmd-sidebar::-webkit-scrollbar {
            display: none;
          }
        }

        .cg-cmd-nav-pill {
          padding: 8px 10px;
          border-radius: 9px;
          font-size: 11px;
          font-weight: 650;
          color: var(--muted);
          white-space: nowrap;
          background: transparent;
          border: 0;
          text-align: left;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease;
        }

        .cg-cmd-nav-pill:hover {
          background: rgba(243, 199, 124, 0.14);
          color: var(--brown-dark);
        }

        .cg-cmd-nav-pill.is-active {
          background: var(--gold-wash);
          color: var(--brown-dark);
          font-weight: 800;
        }

        .cg-cmd-main {
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .cg-cmd-vault-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 16px;
          border-radius: 15px;
          background: linear-gradient(135deg, #21120a 0%, var(--brown) 62%, var(--brown-dark) 100%);
          color: #ffffff;
        }

        .cg-cmd-vault-banner small {
          display: block;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1px;
          color: var(--gold);
        }

        .cg-cmd-vault-banner strong {
          display: block;
          font-size: clamp(18px, 2.6vw, 24px);
          font-weight: 900;
          margin-top: 2px;
        }

        .cg-cmd-chip {
          padding: 5px 10px;
          border-radius: 999px;
          background: rgba(243, 199, 124, 0.18);
          border: 1px solid rgba(243, 199, 124, 0.35);
          color: var(--gold);
          font-size: 11px;
          font-weight: 800;
          flex-shrink: 0;
        }

        .cg-cmd-mini-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }

        @media (max-width: 520px) {
          .cg-cmd-mini-grid {
            grid-template-columns: 1fr;
          }
        }

        .cg-cmd-mini-card {
          padding: 11px 12px;
          border-radius: 12px;
          background: var(--surface-warm);
          border: 1px solid var(--border);
          color: var(--brown);
          display: flex;
          flex-direction: column;
          gap: 3px;
          text-align: left;
          cursor: pointer;
          transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
        }

        .cg-cmd-mini-card:hover {
          transform: translateY(-2px);
          border-color: var(--gold-deep);
          box-shadow: 0 8px 18px rgba(61, 31, 16, 0.08);
        }

        .cg-cmd-mini-card.is-gold {
          background: var(--gold-wash);
          border-color: rgba(212, 155, 67, 0.38);
        }

        .cg-cmd-mini-card span {
          font-size: 10px;
          font-weight: 700;
          color: var(--muted);
        }

        .cg-cmd-mini-card strong {
          font-size: 12.5px;
          font-weight: 850;
          color: var(--brown-dark);
        }

        .cg-float-badge {
          position: absolute;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 999px;
          background: var(--surface);
          border: 1px solid var(--border);
          color: var(--brown-dark);
          font-size: 11px;
          font-weight: 800;
          box-shadow: 0 12px 26px rgba(61, 31, 16, 0.1);
        }

        .cg-badge-tl {
          top: 0;
          left: 0;
        }

        .cg-badge-br {
          bottom: 0;
          right: 0;
        }

        @media (max-width: 640px) {
          .cg-float-badge {
            display: none;
          }
        }

        .cg-features-list {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .cg-feature-row {
          display: grid;
          grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
          gap: clamp(20px, 4vw, 48px);
          align-items: center;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 24px;
          padding: clamp(18px, 3.5vw, 36px);
          box-shadow: var(--shadow-sm);
        }

        .cg-feature-row.is-reverse .cg-feature-art {
          order: -1;
        }

        @media (max-width: 840px) {
          .cg-feature-row {
            grid-template-columns: 1fr;
            gap: 20px;
          }
          .cg-feature-row.is-reverse .cg-feature-art {
            order: 0;
          }
        }

        .cg-art-frame {
          position: relative;
          min-height: 210px;
          border-radius: 18px;
          border: 1px solid var(--border);
          background: var(--surface-warm);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 18px;
          overflow: hidden;
        }

        .cg-art-frame.tone-gold {
          background: linear-gradient(145deg, #fffdf9 0%, #fdf4e3 100%);
        }

        .cg-art-frame.tone-caramel {
          background: linear-gradient(145deg, #fbf9f5 0%, #f3e7d7 100%);
        }

        .cg-art-glow {
          position: absolute;
          width: 190px;
          height: 190px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(243, 199, 124, 0.36), transparent 70%);
          pointer-events: none;
        }

        .cg-token-cluster {
          position: relative;
          width: 210px;
          max-width: 100%;
          height: 170px;
          display: grid;
          place-items: center;
        }

        .cg-token-node {
          position: absolute;
          display: grid;
          place-items: center;
          background: var(--surface);
          border: 1px solid var(--border);
          color: var(--brown-dark);
          box-shadow: 0 10px 22px rgba(61, 31, 16, 0.08);
          cursor: pointer;
          transition: transform 0.18s ease, box-shadow 0.18s ease;
        }

        .cg-token-node:hover {
          transform: scale(1.06);
          box-shadow: 0 14px 26px rgba(61, 31, 16, 0.14);
        }

        .cg-token-node.main {
          width: 108px;
          height: 108px;
          border-radius: 24px;
          background: linear-gradient(145deg, var(--brown-dark), var(--brown));
          color: var(--gold);
          border-color: rgba(243, 199, 124, 0.45);
          gap: 4px;
          padding: 8px;
          text-align: center;
        }

        .cg-token-node.main strong {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.4px;
        }

        .cg-token-node.orb-1,
        .cg-token-node.orb-2,
        .cg-token-node.orb-3 {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          font-size: 10.5px;
          font-weight: 850;
          color: var(--brown);
        }

        .cg-token-node.orb-1 { top: 4px; right: 12px; }
        .cg-token-node.orb-2 { bottom: 6px; left: 10px; }
        .cg-token-node.orb-3 { bottom: 10px; right: 16px; background: var(--gold-wash); }

        .cg-fx-card {
          width: 100%;
          max-width: 250px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 16px;
          box-shadow: 0 12px 26px rgba(61, 31, 16, 0.07);
          display: flex;
          flex-direction: column;
          gap: 10px;
          cursor: pointer;
          transition: transform 0.18s ease, border-color 0.18s ease;
        }

        .cg-fx-card:hover {
          transform: translateY(-3px);
          border-color: var(--gold-deep);
        }

        .cg-fx-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 9px 12px;
          border-radius: 10px;
          background: var(--surface-warm);
        }

        .cg-fx-row span {
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.6px;
          color: var(--muted);
        }

        .cg-fx-row strong {
          font-size: 12.5px;
          font-weight: 850;
          color: var(--brown-dark);
        }

        .cg-fx-divider {
          position: relative;
          height: 22px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }

        .cg-fx-pulse-line {
          position: absolute;
          left: 0;
          width: 45%;
          height: 2px;
          background: linear-gradient(90deg, transparent, var(--gold-deep), transparent);
          animation: cgFlowBeam 2.4s linear infinite;
        }

        .cg-fx-swap-pill {
          position: relative;
          z-index: 1;
          font-style: normal;
          padding: 3px 10px;
          border-radius: 999px;
          background: var(--brown);
          color: var(--gold);
          font-size: 10px;
          font-weight: 850;
        }

        .cg-bills-matrix {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          width: 100%;
          max-width: 270px;
        }

        .cg-bill-tile {
          padding: 10px 6px;
          border-radius: 11px;
          background: var(--surface);
          border: 1px solid var(--border);
          color: var(--brown-dark);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
          font-size: 10px;
          font-weight: 700;
          text-align: center;
          cursor: pointer;
          transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        }

        .cg-bill-tile:hover {
          transform: translateY(-2px);
          border-color: var(--gold-deep);
          box-shadow: 0 6px 14px rgba(61, 31, 16, 0.1);
        }

        .cg-bill-tile.is-featured {
          background: var(--brown);
          color: var(--gold);
          border-color: var(--brown);
        }

        .cg-gift-stack {
          position: relative;
          width: 100%;
          max-width: 250px;
          height: 168px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .cg-gift-card {
          position: absolute;
          width: min(215px, 84%);
          border-radius: 15px;
          padding: 14px 16px;
          border: 1px solid var(--border);
          box-shadow: 0 12px 24px rgba(61, 31, 16, 0.08);
          cursor: pointer;
          text-align: left;
          transition: transform 0.18s ease, box-shadow 0.18s ease;
        }

        .cg-gift-card:hover {
          transform: translateY(-3px) scale(1.02);
          box-shadow: 0 16px 28px rgba(61, 31, 16, 0.14);
        }

        .cg-gift-card.back {
          top: 8px;
          right: 4px;
          background: var(--surface);
          color: var(--brown-mid);
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 11.5px;
          font-weight: 750;
          opacity: 0.94;
        }

        .cg-gift-card.front {
          bottom: 8px;
          left: 4px;
          background: linear-gradient(145deg, var(--brown-dark), var(--brown));
          color: #ffffff;
          border-color: rgba(243, 199, 124, 0.45);
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .cg-gift-card.front svg {
          color: var(--gold);
        }

        .cg-gift-card.front strong {
          font-size: 13px;
          font-weight: 850;
        }

        .cg-gift-card.front small {
          font-size: 10.5px;
          color: #e6d5be;
        }

        .cg-feature-copy small.cg-kicker {
          display: inline-block;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 0.9px;
          color: var(--brown-mid);
          margin-bottom: 6px;
        }

        .cg-feature-copy h3 {
          margin: 0 0 10px;
          font-size: clamp(20px, 2.8vw, 27px);
          font-weight: 900;
          letter-spacing: -0.6px;
          line-height: 1.18;
          color: var(--brown-dark);
        }

        .cg-feature-copy p {
          margin: 0 0 16px;
          font-size: 13px;
          line-height: 1.62;
          color: var(--muted);
        }

        .cg-check-list {
          list-style: none;
          margin: 0 0 18px;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .cg-check-list li {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          font-size: 12px;
          font-weight: 650;
          color: var(--brown-dark);
        }

        .cg-check-icon {
          width: 18px;
          height: 18px;
          margin-top: 1px;
          border-radius: 50%;
          background: var(--gold-wash);
          color: var(--brown);
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .cg-inline-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 0;
          background: transparent;
          border: 0;
          color: var(--brown);
          font-size: 12.5px;
          font-weight: 800;
          cursor: pointer;
          touch-action: manipulation;
        }

        .cg-inline-link:hover {
          color: var(--brown-dark);
          text-decoration: underline;
        }

        .cg-steps-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }

        @media (max-width: 768px) {
          .cg-steps-grid {
            grid-template-columns: 1fr;
          }
        }

        .cg-step-pane {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 20px;
          padding: 20px;
          box-shadow: var(--shadow-sm);
        }

        .cg-step-num {
          display: inline-grid;
          place-items: center;
          width: 34px;
          height: 34px;
          border-radius: 10px;
          background: linear-gradient(145deg, var(--brown-dark), var(--brown));
          color: var(--gold);
          font-size: 12px;
          font-weight: 900;
          margin-bottom: 12px;
        }

        .cg-step-pane h3 {
          margin: 0 0 6px;
          font-size: 15px;
          font-weight: 850;
          color: var(--brown-dark);
        }

        .cg-step-pane p {
          margin: 0;
          font-size: 12px;
          line-height: 1.55;
          color: var(--muted);
        }

        .cg-footer {
          position: relative;
          z-index: 30;
          margin-top: clamp(44px, 7.5vw, 84px);
          background: #1b0f09;
          color: #d8c7b4;
          border-top: 1px solid rgba(243, 199, 124, 0.2);
          padding: 28px clamp(16px, 4vw, 48px) calc(24px + env(safe-area-inset-bottom, 0px));
        }

        .cg-footer-inner {
          max-width: 1080px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
        }

        @media (max-width: 520px) {
          .cg-footer-inner {
            flex-direction: column;
            align-items: center;
            text-align: center;
          }
        }

        .cg-footer-brand {
          display: inline-flex;
          align-items: center;
          text-decoration: none;
          transition: transform 0.2s var(--flow-ease);
        }

        .cg-footer-brand:hover {
          transform: scale(1.03);
        }

        .cg-footer-meta {
          font-size: 11.5px;
          color: #a99581;
        }

        @media (prefers-reduced-motion: reduce) {
          .cg-bubble,
          .cg-burst-ring,
          .cg-burst-droplet,
          .cg-hero-anim,
          .cg-drop-pane,
          .cg-float-slow,
          .cg-float-badge,
          .cg-pulse-dot,
          .cg-fx-pulse-line,
          .cg-dropdown,
          .cg-calc-fab,
          .cg-calc-box.is-glow-pane,
          .cg-calc-fx-toggle.is-spinning svg,
          .cg-flow-slide-right,
          .cg-flow-slide-left,
          .cg-flow-glide-right,
          .cg-flow-glide-left,
          .cg-flow-chip-text,
          .cg-calc-mode-thumb,
          .cg-calc-item-glide {
            animation: none !important;
            transition: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      <div id="top" className="cg-god-root">
        <PlayfulBubblesLayer />

        <div ref={headerWrapRef} className="cg-header-wrap">
          <header className="cg-header" aria-label="CardNext navigation">
            <a
              href="#top"
              className="cg-brand"
              aria-label="CardNext home"
              onClick={(e) => handleNavClick(e, "top")}
            >
              <BrandLogo className="cg-top-logo" />
            </a>

            <div className="cg-nav-desktop">
              <nav className="cg-nav-links" aria-label="Page sections">
                {NAV_ITEMS.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="cg-nav-link"
                    onClick={(e) => handleNavClick(e, item.id)}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>

              <button
                type="button"
                className="cg-btn-primary"
                onClick={handleSignIn}
              >
                <LogIn size={13} />
                <span>Sign In</span>
              </button>
            </div>

            <div className="cg-mobile-nav" ref={mobileMenuRef}>
              <button
                type="button"
                className={`cg-hamburger ${mobileMenuOpen ? "is-open" : ""}`}
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              >
                {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
              </button>

              {mobileMenuOpen && (
                <div className="cg-dropdown" role="menu">
                  {NAV_ITEMS.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      className="cg-dropdown-item"
                      onClick={(e) => handleNavClick(e, item.id)}
                    >
                      <span>{item.label}</span>
                      <ArrowRight size={13} />
                    </a>
                  ))}
                  <div className="cg-dropdown-sep" />
                  <button
                    type="button"
                    className="cg-dropdown-signin"
                    onClick={handleSignIn}
                  >
                    <LogIn size={15} />
                    <span>Sign In</span>
                  </button>
                </div>
              )}
            </div>
          </header>
        </div>

        <main className="cg-main">
          <section
            className="cg-hero cg-hero-anim"
            aria-label="CardNext introduction"
          >
            <h1 className="cg-hero-h1">
              The Future of <span className="cg-grad-word">Multi-Currency Wallet</span>,
              Crypto, Bills & Gift Cards
            </h1>

            <p className="cg-hero-lead">
              Manage balances, track live rates, pay utility bills, activate global
              eSIMs, and access digital gift cards inside one refined workspace.
            </p>

            <div className="cg-hero-actions">
              <button
                type="button"
                className="cg-btn-primary cg-hero-cta-lg"
                onClick={handleSignIn}
              >
                <LogIn size={16} />
                <span>Sign In</span>
                <ArrowRight size={15} className="cg-arrow" />
              </button>

              <a
                href="#bills-and-esim"
                className="cg-btn-ghost cg-hero-cta-lg"
                onClick={(e) => handleNavClick(e, "bills-and-esim")}
              >
                <span>Explore Features</span>
              </a>
            </div>

            <div className="cg-stats-bar" aria-label="Platform highlights">
              {HERO_STATS.map((item) => (
                <div className="cg-stat-item" key={item.label}>
                  <strong>{item.value}</strong>
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </section>

          <DropPane id="calculator">
            <div className="cg-calc-section">
              <div className="cg-calc-glow-halo" aria-hidden="true" />
              <CryptoGiftCalculator {...calcProps} isPrimaryPane />
            </div>
          </DropPane>

          <DropPane id="command">
            <div className="cg-section-head">
              <small>COMMAND CENTRE</small>
              <h2>Your Financial Command Centre</h2>
              <p>
                See your multi-currency balance, crypto vault, and active services at a
                glance with zero clutter.
              </p>
            </div>
            <CommandCenterPreview onNavigateProduct={handleNavigateProduct} />
          </DropPane>

          <div id="features">
            <DropPane className="cg-section-head">
              <small>EVERYTHING IN ONE PLACE</small>
              <h2>Built for Speed & Clarity</h2>
              <p>
                Purpose-built modules designed to work together seamlessly as your
                activity grows.
              </p>
            </DropPane>

            <div className="cg-features-list">
              {FEATURE_BLOCKS.map((block, index) => (
                <DropPane
                  key={block.id}
                  id={block.anchorId}
                  delayMs={(index % 2) * 80}
                >
                  <article
                    className={`cg-feature-row ${block.reverse ? "is-reverse" : ""}`}
                  >
                    <div className="cg-feature-copy">
                      <small className="cg-kicker">{block.kicker}</small>
                      <h3>{block.title}</h3>
                      <p>{block.description}</p>
                      <ul className="cg-check-list">
                        {block.bullets.map((pt) => (
                          <li key={pt}>
                            <span className="cg-check-icon">
                              <Check size={11} strokeWidth={3} />
                            </span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        className="cg-inline-link"
                        onClick={() => handleNavigateProduct(block.pageName)}
                      >
                        <span>Sign in to use {block.kicker.toLowerCase()}</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>

                    <div className="cg-feature-art">
                      <FeatureArtwork
                        kind={block.visualKind}
                        tone={block.accentTone}
                        onNavigateProduct={handleNavigateProduct}
                      />
                    </div>
                  </article>
                </DropPane>
              ))}
            </div>
          </div>

          <div id="how-it-works">
            <DropPane className="cg-section-head">
              <small>GET STARTED</small>
              <h2>How It Works</h2>
              <p>Three straightforward steps from sign-in to everyday transactions.</p>
            </DropPane>

            <div className="cg-steps-grid">
              {HOW_IT_WORKS.map((item, idx) => (
                <DropPane key={item.step} delayMs={idx * 90}>
                  <div className="cg-step-pane">
                    <span className="cg-step-num">{item.step}</span>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                </DropPane>
              ))}
            </div>
          </div>
        </main>

        <button
          type="button"
          className="cg-calc-fab"
          aria-label="Open quick calculator"
          onClick={() => setCalcOpen((prev) => !prev)}
        >
          <Calculator size={14} />
          <span>Calc</span>
        </button>

        {calcOpen && (
          <div
            className="cg-calc-backdrop"
            role="dialog"
            aria-label="Crypto and gift card calculator"
            onClick={() => setCalcOpen(false)}
          >
            <div
              className="cg-calc-popover"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="cg-calc-pop-top">
                <span>
                  <Calculator size={14} />
                  <span>Calc</span>
                </span>
                <button
                  type="button"
                  className="cg-calc-pop-close"
                  aria-label="Close calculator"
                  onClick={() => setCalcOpen(false)}
                >
                  <X size={14} />
                </button>
              </div>
              <CryptoGiftCalculator {...calcProps} inPopover />
            </div>
          </div>
        )}

        <DropPane>
          <footer className="cg-footer">
            <div className="cg-footer-inner">
              <a
                href="#top"
                className="cg-footer-brand"
                aria-label="CardNext back to top"
                onClick={(e) => handleNavClick(e, "top")}
              >
                <BrandLogo className="cg-footer-logo" />
              </a>
              <div className="cg-footer-meta">
                © 2026 CardNext · All rights reserved
              </div>
            </div>
          </footer>
        </DropPane>
      </div>
    </>
  );
}