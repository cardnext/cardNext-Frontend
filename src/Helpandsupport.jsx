// giftcardsell.jsx
import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  Gift,
  ArrowRight,
  Upload,
  CheckCircle2,
  Clock,
  ShieldCheck,
  FileImage,
  KeyRound,
  CreditCard,
  Send,
  X,
  Info,
  Wallet,
  ChevronDown,
  Check,
  Coins,
  ArrowUp,
  Loader2,
  History,
  RefreshCw
} from "lucide-react";

const API_BASE =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE) ||
  "http://localhost:5000";

const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";
const MANUAL_REVIEW_SECONDS = 15 * 60;
const USER_SYNC_COOLDOWN_MS = 15000;

const CURRENCIES = {
  NGN: { symbol: "₦", rate: 1500, label: "NGN (₦)", name: "Nigerian Naira" },
  USD: { symbol: "$", rate: 1, label: "USD ($)", name: "US Dollar" },
  EUR: { symbol: "€", rate: 0.92, label: "EUR (€)", name: "Euro" },
  GBP: { symbol: "£", rate: 0.79, label: "GBP (£)", name: "British Pound" }
};

const SELL_COUNTRIES = [
  { code: "US", name: "United States", flag: "🇺🇸", currency: "USD", symbol: "$", baseRate: 1240 },
  { code: "GB", name: "United Kingdom", flag: "🇬🇧", currency: "GBP", symbol: "£", baseRate: 1560 },
  { code: "EU", name: "Europe (EUR)", flag: "🇪🇺", currency: "EUR", symbol: "€", baseRate: 1330 },
  { code: "CA", name: "Canada", flag: "🇨🇦", currency: "CAD", symbol: "C$", baseRate: 890 }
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
    etaMins: 10
  },
  {
    id: "amazon",
    name: "Amazon",
    category: "E-Commerce & Retail",
    badge: "AMZ",
    bg: "#713b17",
    fg: "#ffffff",
    multiplier: 0.94,
    etaMins: 15
  },
  {
    id: "steam",
    name: "Steam Wallet",
    category: "Gaming",
    badge: "STM",
    bg: "#2b190e",
    fg: "#f3c77c",
    multiplier: 0.97,
    etaMins: 10
  },
  {
    id: "google-play",
    name: "Google Play",
    category: "Digital & App Store",
    badge: "GP",
    bg: "#8c522b",
    fg: "#ffffff",
    multiplier: 0.92,
    etaMins: 12
  },
  {
    id: "xbox",
    name: "Xbox",
    category: "Gaming",
    badge: "XBX",
    bg: "#3d1f10",
    fg: "#f3c77c",
    multiplier: 0.91,
    etaMins: 15
  },
  {
    id: "sephora",
    name: "Sephora",
    category: "Lifestyle",
    badge: "SPH",
    bg: "#542c13",
    fg: "#f3c77c",
    multiplier: 0.89,
    etaMins: 20
  }
];

const CARD_TYPES = ["E-Code", "Physical Card"];

const DELIVERY_METHODS = [
  { id: "code", label: "Code & Upload", icon: KeyRound },
  { id: "upload", label: "Photo Only", icon: Upload },
  { id: "transfer", label: "Direct / Escrow", icon: Send }
];

const RANGE_TIERS = [
  { id: "r1", label: "$10 – $49", sampleAmount: "25", bonus: -0.03, tag: "-3%" },
  { id: "r2", label: "$50 – $99", sampleAmount: "75", bonus: 0.0, tag: "Base" },
  { id: "r3", label: "$100 – $249", sampleAmount: "150", bonus: 0.025, tag: "+2.5%" },
  { id: "r4", label: "$250+", sampleAmount: "300", bonus: 0.045, tag: "+4.5%" }
];

function readStoredUserId(currentUser) {
  if (currentUser?.id) return String(currentUser.id);
  try {
    const rawUser = localStorage.getItem("cardnext_user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.id) return String(parsed.id);
    }
  } catch {}
  const id = localStorage.getItem("userId");
  return id && id !== "null" && id !== "undefined" ? id : null;
}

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
    maximumFractionDigits: 2
  })}`;
}

function formatTimer(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function parseMetadataObj(rawMeta) {
  if (!rawMeta) return {};
  if (typeof rawMeta === "object") return rawMeta;
  if (typeof rawMeta === "string") {
    try {
      const parsed = JSON.parse(rawMeta);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function isGiftCardSellTx(tx) {
  if (!tx || typeof tx !== "object") return false;
  const meta = parseMetadataObj(tx.metadata);
  const typeStr = String(tx.type || tx.transaction_type || meta.serviceType || "")
    .trim()
    .toLowerCase();
  const descStr = String(tx.description || meta.description || "").toLowerCase();

  if (
    typeStr === "gift_card_sell" ||
    typeStr === "giftcard_sell" ||
    typeStr === "sell_gift_card" ||
    typeStr === "sell_giftcard" ||
    meta.serviceType === "gift_card_sell" ||
    meta.tradeType === "sell" ||
    meta.sellOrder === true
  ) {
    return true;
  }

  return (
    descStr.includes("gift card") &&
    (descStr.includes("sell") || descStr.includes("sold"))
  );
}

function normalizeGiftCardSellTx(tx, idx = 0) {
  const meta = parseMetadataObj(tx.metadata);
  const rawDate =
    tx.created_at || tx.createdAt || tx.dateTime || tx.date || new Date().toISOString();
  const parsedDate = new Date(rawDate);
  const hasValidDate = !Number.isNaN(parsedDate.getTime());

  const amount = Number(
    meta.amount ?? meta.faceAmount ?? meta.face_amount ?? tx.amount ?? 0
  );
  const payoutNGN = Number(
    meta.payoutNGN ??
      meta.payout_ngn ??
      meta.amount_ngn ??
      tx.payoutNGN ??
      tx.amountNGN ??
      tx.payout_ngn ??
      tx.amount ??
      0
  );

  const currencyCode = String(
    meta.currency || meta.currency_code || meta.code || tx.currency || "USD"
  ).toUpperCase();

  const symbolMap = {
    USD: "$",
    GBP: "£",
    EUR: "€",
    CAD: "C$",
    NGN: "₦"
  };

  const brand =
    meta.brand ||
    meta.brandName ||
    meta.brand_name ||
    meta.productName ||
    tx.brand ||
    tx.productName ||
    "Gift Card";

  const country =
    meta.country ||
    meta.countryName ||
    meta.country_name ||
    meta.country_code ||
    tx.country ||
    "Global";

  const cardType = meta.cardType || meta.card_type || tx.cardType || "E-Code";
  const method = meta.method || meta.deliveryMethod || tx.method || "Code & Upload";
  const rangeLabel =
    meta.rangeLabel || meta.range_label || getRangeTierForAmount(amount).label;

  const rawStatus = String(tx.status || "Manual Queue");
  const isQueue =
    rawStatus.toLowerCase().includes("queue") ||
    rawStatus.toLowerCase().includes("pending") ||
    rawStatus.toLowerCase().includes("review");

  const remainingSec = isQueue
    ? Math.max(
        0,
        Number(meta.remainingSec ?? tx.remainingSec ?? MANUAL_REVIEW_SECONDS) || 0
      )
    : 0;

  return {
    id: String(tx.id || tx.reference || tx.tx_ref || `GC-SELL-${idx + 1}`),
    reference: String(tx.reference || tx.tx_ref || tx.id || `GC-SELL-${idx + 1}`),
    brand,
    category: meta.category || tx.category || "Gift Card Sale",
    country,
    cardType,
    method,
    rangeLabel,
    symbol: meta.symbol || tx.symbol || symbolMap[currencyCode] || "$",
    code: currencyCode,
    amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
    payoutNGN: Number.isFinite(payoutNGN) ? Math.abs(payoutNGN) : 0,
    status: isQueue ? "Manual Queue" : rawStatus,
    remainingSec,
    time: hasValidDate
      ? parsedDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : isQueue
      ? formatTimer(remainingSec)
      : "Recent",
    timestamp: hasValidDate ? parsedDate.getTime() : 0
  };
}

function extractGiftCardSellHistoryFromPayload(payload) {
  const candidates = [
    payload?.trades,
    payload?.data?.trades,
    payload?.orders,
    payload?.data?.orders,
    payload?.transactions,
    payload?.data?.transactions,
    payload?.history,
    payload?.data?.history,
    Array.isArray(payload?.data) ? payload.data : null,
    Array.isArray(payload) ? payload : null
  ];

  const rawList = candidates.find((arr) => Array.isArray(arr)) || [];
  const filtered = rawList.filter(isGiftCardSellTx).map(normalizeGiftCardSellTx);

  const seen = new Set();
  return filtered
    .filter((item) => {
      const key = `${item.reference}::${item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.timestamp - a.timestamp);
}

function readCachedGiftCardSellHistory() {
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return extractGiftCardSellHistoryFromPayload(parsed);
  } catch {
    return [];
  }
}

function syncWalletCacheAndTx(addedNGN, txRecord = null) {
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    const prev = raw ? JSON.parse(raw) : {};
    const prevBal =
      Number(prev?.balanceData?.walletBalance ?? prev?.walletBalance ?? 0) || 0;
    const nextBal = prevBal + Number(addedNGN || 0);
    const nextBalanceData = {
      ...(prev.balanceData || {}),
      walletBalance: nextBal,
      netWorthUSD: nextBal / CURRENCIES.NGN.rate,
      liquidity: formatNGN(nextBal)
    };

    const existingTxs = Array.isArray(prev.transactions) ? prev.transactions : [];
    const nextTxs = txRecord
      ? [
          txRecord,
          ...existingTxs.filter(
            (t) =>
              !(
                (txRecord.reference && t.reference === txRecord.reference) ||
                (txRecord.id && String(t.id) === String(txRecord.id))
              )
          )
        ]
      : existingTxs;

    const nextCache = {
      ...prev,
      balanceData: nextBalanceData,
      transactions: nextTxs,
      updatedAt: Date.now()
    };
    localStorage.setItem(WALLET_CACHE_KEY, JSON.stringify(nextCache));
    window.dispatchEvent(
      new CustomEvent(WALLET_UPDATED_EVENT, {
        detail: {
          balanceData: nextBalanceData,
          walletBalance: nextBal,
          transactions: nextTxs
        }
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
  setWalletBalance
}) {
  const isSignedIn = Boolean(
    !isGuestPreview && currentUser && (currentUser.id || currentUser.email)
  );

  const [currentCurrency, setCurrentCurrency] = useState("NGN");
  const [isCurrencyDropdownOpen, setIsCurrencyDropdownOpen] = useState(false);
  const currencyDropdownRef = useRef(null);

  // Step 1: Gift Card dropdown
  const [brandId, setBrandId] = useState("");
  const [isBrandOpen, setIsBrandOpen] = useState(false);
  const brandRef = useRef(null);

  // Step 2: Country dropdown
  const [countryCode, setCountryCode] = useState("");
  const [isCountryOpen, setIsCountryOpen] = useState(false);
  const countryRef = useRef(null);

  // Step 3: Card & submission details
  const [cardType, setCardType] = useState("E-Code");
  const [method, setMethod] = useState("code");
  const [amountStr, setAmountStr] = useState("100");
  const [cardCode, setCardCode] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [fileName, setFileName] = useState("");
  const [trades, setTrades] = useState(() =>
    isGuestPreview || !currentUser ? [] : readCachedGiftCardSellHistory()
  );
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTimerSec, setActiveTimerSec] = useState(null);
  const [activeTradeId, setActiveTradeId] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [alert, setAlert] = useState(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const fileInputRef = useRef(null);
  const lastUserSyncRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 260);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const onOutsideClick = (e) => {
      if (currencyDropdownRef.current && !currencyDropdownRef.current.contains(e.target)) {
        setIsCurrencyDropdownOpen(false);
      }
      if (brandRef.current && !brandRef.current.contains(e.target)) {
        setIsBrandOpen(false);
      }
      if (countryRef.current && !countryRef.current.contains(e.target)) {
        setIsCountryOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, []);

  useEffect(() => {
    const onWalletUpdated = (e) => {
      if (!isSignedIn || !isMountedRef.current) return;
      const detail = e?.detail;
      if (detail && Array.isArray(detail.transactions)) {
        setTrades(extractGiftCardSellHistoryFromPayload(detail));
      } else {
        setTrades(readCachedGiftCardSellHistory());
      }
    };
    window.addEventListener(WALLET_UPDATED_EVENT, onWalletUpdated);
    return () => window.removeEventListener(WALLET_UPDATED_EVENT, onWalletUpdated);
  }, [isSignedIn]);

  const fetchGiftCardSellHistory = useCallback(
    async (targetUserId, signal = undefined) => {
      if (!isSignedIn || !targetUserId) {
        if (isMountedRef.current) {
          setTrades([]);
          setIsLoadingHistory(false);
        }
        return;
      }

      if (isMountedRef.current) {
        setIsLoadingHistory(true);
      }

      const endpoints = [
        `${API_BASE}/api/gift-cards/sell/orders/${targetUserId}`,
        `${API_BASE}/api/gift-cards/sell/history/${targetUserId}`,
        `${API_BASE}/api/wallet/transactions/${targetUserId}`
      ];

      for (const url of endpoints) {
        try {
          const res = await fetch(url, { signal });
          if (!res.ok) continue;
          const data = await res.json();
          if (!isMountedRef.current) return;

          const parsedHistory = extractGiftCardSellHistoryFromPayload(data);
          if (parsedHistory.length > 0) {
            setTrades(parsedHistory);
            setIsLoadingHistory(false);
            return;
          }
        } catch (err) {
          if (err?.name === "AbortError") return;
        }
      }

      if (isMountedRef.current) {
        setTrades(readCachedGiftCardSellHistory());
        setIsLoadingHistory(false);
      }
    },
    [isSignedIn]
  );

  useEffect(() => {
    const controller = new AbortController();

    if (!isSignedIn) {
      setTrades([]);
      setIsHistoryOpen(false);
      setReceipt(null);
      setActiveTradeId(null);
      setActiveTimerSec(null);
      return () => controller.abort();
    }

    const syncHistory = (force = false) => {
      const now = Date.now();
      if (!force && now - lastUserSyncRef.current < USER_SYNC_COOLDOWN_MS) return;
      lastUserSyncRef.current = now;

      const activeUserId = readStoredUserId(currentUser);
      if (!activeUserId) return;
      fetchGiftCardSellHistory(activeUserId, controller.signal);
    };

    const handleFocus = () => syncHistory(false);
    const handleStorage = () => syncHistory(true);

    syncHistory(true);

    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleFocus);
    return () => {
      controller.abort();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleFocus);
    };
  }, [isSignedIn, currentUser, fetchGiftCardSellHistory]);

  useEffect(() => {
    if (activeTimerSec === null || activeTimerSec <= 0) return;
    const interval = setInterval(() => {
      setActiveTimerSec((prev) => (prev === null || prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeTimerSec]);

  useEffect(() => {
    const interval = setInterval(() => {
      setTrades((prev) =>
        prev.map((t) =>
          t.status === "Manual Queue" && t.remainingSec > 0
            ? { ...t, remainingSec: t.remainingSec - 1 }
            : t
        )
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatFromNGN = useCallback(
    (amountInNGN) => {
      const numericNGN = Number(amountInNGN || 0);
      const curr = CURRENCIES[currentCurrency] || CURRENCIES.NGN;
      const inUSD = numericNGN / CURRENCIES.NGN.rate;
      const converted = inUSD * curr.rate;
      return `${curr.symbol}${converted.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
    },
    [currentCurrency]
  );

  const activeBrand = useMemo(
    () => GIFT_CARD_CATALOG.find((b) => b.id === brandId) || null,
    [brandId]
  );

  const activeCountry = useMemo(
    () => SELL_COUNTRIES.find((c) => c.code === countryCode) || null,
    [countryCode]
  );

  const amount = useMemo(() => {
    const n = parseFloat(amountStr);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amountStr]);

  const rangeTier = useMemo(() => getRangeTierForAmount(amount), [amount]);

  const ratePerUnit = useMemo(() => {
    if (!activeBrand || !activeCountry) return 0;
    const typeFactor = cardType === "Physical Card" ? 0.97 : 1.0;
    const rangeFactor = 1 + rangeTier.bonus;
    return Math.round(
      activeCountry.baseRate * activeBrand.multiplier * typeFactor * rangeFactor
    );
  }, [activeCountry, activeBrand, cardType, rangeTier]);

  const estimatedPayoutNGN = useMemo(
    () => Math.round(amount * ratePerUnit),
    [amount, ratePerUnit]
  );

  const handleSelectBrand = (brand) => {
    setBrandId(brand.id);
    setCountryCode("");
    setIsBrandOpen(false);
    setIsCountryOpen(false);
    setIsCurrencyDropdownOpen(false);
    setAlert(null);
  };

  const handleSelectCountry = (country) => {
    setCountryCode(country.code);
    setIsCountryOpen(false);
    setIsBrandOpen(false);
    setIsCurrencyDropdownOpen(false);
    setAlert(null);
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      setAlert(null);
    }
  };

  const handleToggleHistory = () => {
    const nextOpen = !isHistoryOpen;
    setIsHistoryOpen(nextOpen);
    if (nextOpen && isSignedIn) {
      const activeUserId = readStoredUserId(currentUser);
      if (activeUserId) {
        fetchGiftCardSellHistory(activeUserId);
      }
    }
  };

  const handleRefreshHistory = (e) => {
    e.stopPropagation();
    if (!isSignedIn || isLoadingHistory) return;
    const activeUserId = readStoredUserId(currentUser);
    if (activeUserId) {
      lastUserSyncRef.current = Date.now();
      fetchGiftCardSellHistory(activeUserId);
    }
  };

  const handleSellSubmit = async (e) => {
    e.preventDefault();
    setAlert(null);

    if (!isSignedIn) {
      if (typeof onGuestAction === "function") onGuestAction("Sell gift cards");
      else if (typeof onRequireAuth === "function") onRequireAuth();
      return;
    }

    if (!activeBrand) {
      setAlert({ type: "err", msg: "Select a gift card first." });
      return;
    }
    if (!activeCountry) {
      setAlert({ type: "err", msg: "Select a card country first." });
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

    setIsSubmitting(true);
    const activeUserId = readStoredUserId(currentUser);
    const methodLabel =
      DELIVERY_METHODS.find((m) => m.id === method)?.label || "Code & Upload";
    const fallbackTradeId = `GC-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    const payload = {
      userId: activeUserId ? Number(activeUserId) || activeUserId : undefined,
      brandId: activeBrand.id,
      brand: activeBrand.name,
      category: activeBrand.category,
      countryCode: activeCountry.code,
      country: activeCountry.name,
      cardType,
      method: methodLabel,
      rangeLabel: rangeTier.label,
      currency: activeCountry.currency,
      symbol: activeCountry.symbol,
      amount,
      ratePerUnit,
      payoutNGN: estimatedPayoutNGN,
      cardCode: cardCode.trim() || undefined,
      transferRef: transferRef.trim() || undefined,
      fileName: fileName || undefined
    };

    try {
      const res = await fetch(`${API_BASE}/api/gift-cards/sell`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      let result = null;
      if (res.ok) {
        result = await res.json().catch(() => null);
      }

      if (!isMountedRef.current) return;

      const serverOrder = result?.order || result?.trade || result?.data || {};
      const tradeId = String(
        serverOrder.reference ||
          serverOrder.id ||
          result?.reference ||
          result?.id ||
          fallbackTradeId
      );

      const newTrade = normalizeGiftCardSellTx({
        id: tradeId,
        reference: tradeId,
        type: "gift_card_sell",
        amount: serverOrder.amount ?? amount,
        payoutNGN:
          serverOrder.payoutNGN ?? serverOrder.payout_ngn ?? estimatedPayoutNGN,
        currency: activeCountry.currency,
        status: serverOrder.status || "Manual Queue",
        remainingSec: MANUAL_REVIEW_SECONDS,
        created_at: serverOrder.created_at || nowIso,
        metadata: {
          serviceType: "gift_card_sell",
          tradeType: "sell",
          sellOrder: true,
          brand: activeBrand.name,
          category: activeBrand.category,
          country: activeCountry.name,
          cardType,
          method: methodLabel,
          rangeLabel: rangeTier.label,
          symbol: activeCountry.symbol,
          currency: activeCountry.currency,
          amount,
          payoutNGN: estimatedPayoutNGN,
          remainingSec: MANUAL_REVIEW_SECONDS
        }
      });

      setTrades((prev) => [
        newTrade,
        ...prev.filter(
          (t) => t.reference !== newTrade.reference && t.id !== newTrade.id
        )
      ]);
      setActiveTradeId(tradeId);
      setActiveTimerSec(MANUAL_REVIEW_SECONDS);

      if (typeof setWalletBalance === "function") {
        setWalletBalance((prev) => (Number(prev) || 0) + estimatedPayoutNGN);
      }
      syncWalletCacheAndTx(estimatedPayoutNGN, {
        id: tradeId,
        reference: tradeId,
        type: "gift_card_sell",
        amount: estimatedPayoutNGN,
        currency: "NGN",
        status: "Manual Queue",
        created_at: nowIso,
        metadata: {
          serviceType: "gift_card_sell",
          tradeType: "sell",
          sellOrder: true,
          brand: activeBrand.name,
          category: activeBrand.category,
          country: activeCountry.name,
          cardType,
          method: methodLabel,
          rangeLabel: rangeTier.label,
          symbol: activeCountry.symbol,
          currency: activeCountry.currency,
          amount,
          payoutNGN: estimatedPayoutNGN,
          remainingSec: MANUAL_REVIEW_SECONDS
        }
      });

      setCardCode("");
      setTransferRef("");
      setFileName("");
      if (fileInputRef.current) fileInputRef.current.value = "";

      setAlert({
        type: "ok",
        msg: `Trade ${tradeId} queued for manual admin review (${formatTimer(
          MANUAL_REVIEW_SECONDS
        )}).`
      });

      if (activeUserId) {
        lastUserSyncRef.current = Date.now();
        await fetchGiftCardSellHistory(activeUserId);
      }
    } catch (err) {
      console.error("Gift card sell submission error:", err);
      if (isMountedRef.current) {
        setAlert({
          type: "err",
          msg: "Unable to reach server to submit gift card sell order."
        });
      }
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="gcs-compact-page gcs-enter-stagger">
      {/* Neat Responsive Top Status Bar */}
      <div
        className="gcs-top-bar gcs-delay-1"
        style={{ zIndex: isCurrencyDropdownOpen ? 500 : 30 }}
      >
        <div className="gcs-status-bar">
          <div className="gcs-status-left">
            <div
              className="gcs-curr-wrap"
              ref={currencyDropdownRef}
              style={{ zIndex: isCurrencyDropdownOpen ? 520 : 35 }}
            >
              <button
                type="button"
                className={`gcs-pill curr-btn ${isCurrencyDropdownOpen ? "open" : ""}`}
                onClick={() => {
                  setIsCurrencyDropdownOpen((v) => !v);
                  setIsBrandOpen(false);
                  setIsCountryOpen(false);
                }}
                aria-label="Select display currency"
              >
                <span className="gcs-pill-icon">
                  <Coins size={13} />
                </span>
                <span className="gcs-pill-label">{CURRENCIES[currentCurrency].label}</span>
                <ChevronDown
                  size={13}
                  className={`gcs-pill-caret ${isCurrencyDropdownOpen ? "rot-180" : ""}`}
                />
              </button>

              {isCurrencyDropdownOpen && (
                <div className="gcs-dd-menu right-align top-layer gcs-delay-pop">
                  <div className="gcs-dd-title">Display Currency</div>
                  {Object.keys(CURRENCIES).map((curr) => {
                    const active = currentCurrency === curr;
                    return (
                      <button
                        key={curr}
                        type="button"
                        className={`gcs-dd-opt ${active ? "active" : ""}`}
                        onClick={() => {
                          setCurrentCurrency(curr);
                          setIsCurrencyDropdownOpen(false);
                        }}
                      >
                        <span>
                          {CURRENCIES[curr].symbol} · {curr}
                        </span>
                        <span className="gcs-dd-meta-right">
                          <small>{CURRENCIES[curr].name}</small>
                          {active && <Check size={13} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {activeTimerSec !== null && (
              <div className="gcs-pill timer gcs-delay-pop">
                <Clock size={12} />
                <span className="gcs-timer-prefix">SLA:</span>
                <strong className="tabular-nums">{formatTimer(activeTimerSec)}</strong>
              </div>
            )}
          </div>

          <div className="gcs-pill wallet">
            <span className="gcs-pill-icon wallet-ic">
              <Wallet size={13} />
            </span>
            <span className="gcs-wallet-copy">
              <span className="gcs-wallet-prefix">
                {isSignedIn ? "Wallet:" : "Preview:"}
              </span>
              <strong className="tabular-nums">
                {isSignedIn ? formatFromNGN(walletBalance) : formatFromNGN(0)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Dropdown-Only Step Flow */}
      <div className="gcs-flow-col gcs-centered-flow">
        {/* 1. Select Gift Card * */}
        <section
          className="card gcs-step-box gcs-delay-2"
          ref={brandRef}
          style={{ zIndex: isBrandOpen ? 420 : 20 }}
        >
          <div className="gcs-step-header">
            <span className="gcs-step-num">01</span>
            <label className="gcs-step-title">
              Select Gift Card <span>*</span>
            </label>
          </div>

          <div className="gcs-dd-wrap">
            <button
              type="button"
              className={`gcs-dd-trigger ${isBrandOpen ? "open" : ""} ${
                activeBrand ? "filled" : ""
              }`}
              onClick={() => {
                setIsBrandOpen((v) => !v);
                setIsCountryOpen(false);
                setIsCurrencyDropdownOpen(false);
              }}
            >
              {activeBrand ? (
                <span className="gcs-dd-selected">
                  <span
                    className="gcs-mini-badge"
                    style={{ background: activeBrand.bg, color: activeBrand.fg }}
                  >
                    {activeBrand.badge}
                  </span>
                  <strong>{activeBrand.name}</strong>
                  <small>{activeBrand.category}</small>
                </span>
              ) : (
                <span className="gcs-dd-placeholder">Choose a gift card brand...</span>
              )}
              <ChevronDown
                size={15}
                className={`gcs-dd-caret ${isBrandOpen ? "rot-180" : ""}`}
              />
            </button>

            {isBrandOpen && (
              <div className="gcs-dd-menu gcs-delay-pop">
                <div className="gcs-dd-scroll">
                  {GIFT_CARD_CATALOG.map((b, idx) => {
                    const isSel = b.id === activeBrand?.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        style={{ animationDelay: `${idx * 25}ms` }}
                        className={`gcs-dd-opt gcs-item-stagger ${isSel ? "active" : ""}`}
                        onClick={() => handleSelectBrand(b)}
                      >
                        <span className="gcs-dd-row-left">
                          <span
                            className="gcs-mini-badge"
                            style={{ background: b.bg, color: b.fg }}
                          >
                            {b.badge}
                          </span>
                          <strong>{b.name}</strong>
                        </span>
                        <span className="gcs-dd-meta-right">
                          {b.category}
                          {isSel && <Check size={13} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 2. Select Country * */}
        <section
          className="card gcs-step-box gcs-delay-3"
          ref={countryRef}
          style={{ zIndex: isCountryOpen ? 410 : 15 }}
        >
          <div className="gcs-step-header">
            <span className="gcs-step-num">02</span>
            <label className="gcs-step-title">
              Select Country <span>*</span>
            </label>
          </div>

          <div className="gcs-dd-wrap">
            <button
              type="button"
              disabled={!activeBrand}
              className={`gcs-dd-trigger ${isCountryOpen ? "open" : ""} ${
                activeCountry ? "filled" : ""
              } ${!activeBrand ? "disabled" : ""}`}
              onClick={() => {
                if (!activeBrand) return;
                setIsCountryOpen((v) => !v);
                setIsBrandOpen(false);
                setIsCurrencyDropdownOpen(false);
              }}
            >
              {!activeBrand ? (
                <span className="gcs-dd-placeholder">Select a gift card first...</span>
              ) : activeCountry ? (
                <span className="gcs-dd-selected">
                  <span className="gcs-dd-flag">{activeCountry.flag}</span>
                  <strong>{activeCountry.name}</strong>
                  <small>{activeCountry.currency}</small>
                </span>
              ) : (
                <span className="gcs-dd-placeholder">Choose card region/country...</span>
              )}
              <ChevronDown
                size={15}
                className={`gcs-dd-caret ${isCountryOpen ? "rot-180" : ""}`}
              />
            </button>

            {isCountryOpen && activeBrand && (
              <div className="gcs-dd-menu gcs-delay-pop">
                {SELL_COUNTRIES.map((sc, idx) => {
                  const isSel = sc.code === activeCountry?.code;
                  return (
                    <button
                      key={sc.code}
                      type="button"
                      style={{ animationDelay: `${idx * 28}ms` }}
                      className={`gcs-dd-opt gcs-item-stagger ${isSel ? "active" : ""}`}
                      onClick={() => handleSelectCountry(sc)}
                    >
                      <span className="gcs-dd-row-left">
                        <span className="gcs-dd-flag">{sc.flag}</span>
                        <strong>{sc.name}</strong>
                      </span>
                      <span className="gcs-dd-meta-right">
                        {sc.currency}
                        {isSel && <Check size={13} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 3. Card & Submission Details */}
        {activeBrand && activeCountry && (
          <form
            className="card gcs-step-box gcs-reveal-delayed"
            style={{ zIndex: 10 }}
            onSubmit={handleSellSubmit}
          >
            <div className="gcs-step-header">
              <span className="gcs-step-num">03</span>
              <label className="gcs-step-title">Card &amp; Submission Details</label>
            </div>

            <div className="gcs-details-body">
              <div className="gcs-two-compact gcs-stagger-a">
                <div>
                  <label className="gcs-sub-label">Format</label>
                  <div className="gcs-seg-compact">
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
                  <label htmlFor="gcs-amount" className="gcs-sub-label">
                    Amount ({activeCountry.currency}) <span>*</span>
                  </label>
                  <div className="gcs-amt-input">
                    <span>{activeCountry.symbol}</span>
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
                  </div>
                </div>
              </div>

              <div className="gcs-field-block gcs-stagger-b">
                <label className="gcs-sub-label">Value Tier</label>
                <div className="gcs-tier-row">
                  {RANGE_TIERS.map((tier) => (
                    <button
                      key={tier.id}
                      type="button"
                      className={`gcs-tier-btn ${
                        tier.id === rangeTier.id ? "active" : ""
                      }`}
                      onClick={() => {
                        setAmountStr(tier.sampleAmount);
                        setAlert(null);
                      }}
                    >
                      <strong>{tier.label}</strong>
                      <small>{tier.tag}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="gcs-price-strip highlight gcs-stagger-c">
                <div className="gcs-payout-meta">
                  <span>
                    Estimated Payout ({rangeTier.label} · ₦
                    {ratePerUnit.toLocaleString()}/{activeCountry.currency})
                  </span>
                  <small>Est. review ~{activeBrand.etaMins} mins</small>
                </div>
                <strong className="tabular-nums">
                  {formatFromNGN(estimatedPayoutNGN)}
                </strong>
              </div>

              <div className="gcs-field-block gcs-stagger-d">
                <label className="gcs-sub-label">Submission Method</label>
                <div className="gcs-method-row">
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
                        <Icon size={12} />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {method === "code" && (
                <div className="gcs-field-block gcs-delay-pop">
                  <label htmlFor="gcs-code" className="gcs-sub-label">
                    Gift Card Code
                  </label>
                  <input
                    id="gcs-code"
                    type="text"
                    className="gcs-text-input"
                    placeholder="XXXX-XXXX-XXXX"
                    value={cardCode}
                    onChange={(e) => setCardCode(e.target.value)}
                  />
                </div>
              )}

              {method === "transfer" && (
                <div className="gcs-field-block gcs-delay-pop">
                  <label htmlFor="gcs-ref" className="gcs-sub-label">
                    Escrow / Merchant Transfer Ref
                  </label>
                  <input
                    id="gcs-ref"
                    type="text"
                    className="gcs-text-input"
                    placeholder="Enter transfer ID or account handle"
                    value={transferRef}
                    onChange={(e) => setTransferRef(e.target.value)}
                  />
                </div>
              )}

              <div className="gcs-field-block gcs-stagger-e">
                <label className="gcs-sub-label">
                  Upload File {method === "upload" ? "(Required)" : "(Optional)"}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFilePick}
                  style={{ display: "none" }}
                />
                <button
                  type="button"
                  className="gcs-file-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  <span>{fileName || "Upload card photo / receipt"}</span>
                  {fileName && (
                    <em className="gcs-file-tag">
                      <FileImage size={11} /> Ready
                    </em>
                  )}
                </button>
              </div>

              {alert && (
                <div className={`gcs-msg ${alert.type} gcs-delay-pop`}>
                  {alert.type === "ok" ? (
                    <CheckCircle2 size={14} />
                  ) : (
                    <Info size={14} />
                  )}
                  <span>{alert.msg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="gcs-submit-compact full gcs-stagger-f"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={14} className="spinning-loader" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <span>Sell · {formatFromNGN(estimatedPayoutNGN)}</span>
                    <ArrowRight size={14} />
                  </>
                )}
              </button>

              <div className="gcs-foot-shield">
                <ShieldCheck size={12} />
                <span>
                  Processed manually via Admin Panel
                  {activeTradeId ? ` · Active: ${activeTradeId}` : ""}
                </span>
              </div>
            </div>
          </form>
        )}

        {/* Premium Toggleable History Dropdown Section */}
        <section
          className={`card gcs-step-box gcs-history-box gcs-delay-4 ${
            isHistoryOpen ? "expanded" : ""
          }`}
          style={{ zIndex: 5 }}
        >
          <button
            type="button"
            className={`gcs-history-toggle ${isHistoryOpen ? "open" : ""}`}
            onClick={handleToggleHistory}
            aria-expanded={isHistoryOpen}
          >
            <span className="gcs-history-toggle-left">
              <span className="gcs-history-icon-badge">
                <History size={14} />
              </span>
              <span className="gcs-history-title-group">
                <strong>Sell History</strong>
                <small>
                  {isHistoryOpen ? "Hide database trades" : "View database trades"}
                </small>
              </span>
            </span>

            <span className="gcs-history-toggle-right">
              <span className="gcs-count-pill tabular-nums">{trades.length}</span>
              {isSignedIn && isHistoryOpen && (
                <span
                  role="button"
                  tabIndex={0}
                  className="gcs-refresh-chip"
                  onClick={handleRefreshHistory}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleRefreshHistory(e);
                    }
                  }}
                  title="Refresh sell history"
                  aria-label="Refresh sell history"
                >
                  <RefreshCw
                    size={12}
                    className={isLoadingHistory ? "spinning-loader" : ""}
                  />
                </span>
              )}
              <span className={`gcs-chevron-badge ${isHistoryOpen ? "open" : ""}`}>
                <ChevronDown size={15} />
              </span>
            </span>
          </button>

          {isHistoryOpen && (
            <div className="gcs-history-drawer gcs-delay-pop">
              {isLoadingHistory && trades.length === 0 ? (
                <div className="gcs-empty-state">
                  <Loader2 size={13} className="spinning-loader" />
                  <span>Loading gift card sell history...</span>
                </div>
              ) : !isSignedIn || trades.length === 0 ? (
                <div className="gcs-empty-state">
                  <span>
                    {!isSignedIn
                      ? "Sign in to view your gift card sell history."
                      : "No gift card sell transactions yet."}
                  </span>
                </div>
              ) : (
                <div className="gcs-items-stack">
                  {trades.map((tr, idx) => {
                    const isQueue = tr.status === "Manual Queue";
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                        className="gcs-row-item gcs-item-stagger"
                        onClick={() => setReceipt(tr)}
                      >
                        <div className="gcs-row-left-group">
                          <span className="gcs-q-ico">
                            <Gift size={13} />
                          </span>
                          <div>
                            <strong>
                              {tr.brand}
                              {tr.amount > 0
                                ? ` · ${tr.symbol}${tr.amount} ${tr.code}`
                                : ""}
                            </strong>
                            <small>
                              {tr.cardType} · {tr.rangeLabel} · {tr.method}
                            </small>
                          </div>
                        </div>
                        <div className="gcs-row-right">
                          <strong className="gcs-payout-ok tabular-nums">
                            +{formatFromNGN(tr.payoutNGN)}
                          </strong>
                          <span
                            className={`status-pill ${isQueue ? "pending" : "success"}`}
                          >
                            {isQueue ? `Manual ${formatTimer(tr.remainingSec)}` : tr.status}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Receipt Modal */}
      {receipt && (
        <div
          className="modal-overlay gcs-delay-pop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setReceipt(null);
          }}
        >
          <div
            className="modal gcs-modal-pop"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span className="modal-kicker">ADMIN SELL ORDER</span>
                <h2>{receipt.id}</h2>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setReceipt(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="gcs-modal-kv">
              <div>
                <span>Category</span>
                <strong>{receipt.category}</strong>
              </div>
              <div>
                <span>Card</span>
                <strong>{receipt.brand}</strong>
              </div>
              <div>
                <span>Country</span>
                <strong>{receipt.country}</strong>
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
                <span>Payout ({currentCurrency})</span>
                <strong className="gcs-brown-val">
                  {formatFromNGN(receipt.payoutNGN)}
                </strong>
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

      {showScrollTop && (
        <button
          type="button"
          className="gcs-scroll-btn gcs-delay-pop"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Scroll to top"
        >
          <ArrowUp size={16} />
        </button>
      )}

      <style>{`
        @keyframes gcsRise {
          0% { opacity: 0; transform: translateY(12px) scale(0.988); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }

        @keyframes gcsDelayedStep {
          0% { opacity: 0; transform: translateY(16px) scale(0.985); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }

        @keyframes gcsPop {
          0% { opacity: 0; transform: scale(0.95) translateY(6px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }

        @keyframes gcsModalIn {
          0% { opacity: 0; transform: scale(0.94) translateY(10px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }

        @keyframes spin { to { transform: rotate(360deg); } }

        .gcs-delay-1 {
          position: relative;
          opacity: 0;
          animation: gcsRise 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.04s forwards;
        }
        .gcs-delay-2 {
          position: relative;
          opacity: 0;
          animation: gcsRise 0.38s cubic-bezier(0.22, 1, 0.36, 1) 0.12s forwards;
        }
        .gcs-delay-3 {
          position: relative;
          opacity: 0;
          animation: gcsRise 0.38s cubic-bezier(0.22, 1, 0.36, 1) 0.20s forwards;
        }
        .gcs-delay-4 {
          position: relative;
          opacity: 0;
          animation: gcsRise 0.4s cubic-bezier(0.22, 1, 0.36, 1) 0.28s forwards;
        }

        .gcs-reveal-delayed {
          position: relative;
          opacity: 0;
          animation: gcsDelayedStep 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.09s forwards;
        }

        .gcs-stagger-a { opacity: 0; animation: gcsRise 0.3s cubic-bezier(0.22, 1, 0.36, 1) 0.13s forwards; }
        .gcs-stagger-b { opacity: 0; animation: gcsRise 0.3s cubic-bezier(0.22, 1, 0.36, 1) 0.19s forwards; }
        .gcs-stagger-c { opacity: 0; animation: gcsRise 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.25s forwards; }
        .gcs-stagger-d { opacity: 0; animation: gcsRise 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.31s forwards; }
        .gcs-stagger-e { opacity: 0; animation: gcsRise 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.36s forwards; }
        .gcs-stagger-f { opacity: 0; animation: gcsRise 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.41s forwards; }

        .gcs-item-stagger {
          opacity: 0;
          animation: gcsPop 0.26s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .gcs-delay-pop {
          animation: gcsPop 0.22s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .gcs-modal-pop {
          animation: gcsModalIn 0.26s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .spinning-loader { animation: spin 1s linear infinite; }

        .rot-180 {
          transform: rotate(180deg);
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .gcs-compact-page {
          display: flex;
          flex-direction: column;
          gap: 12px;
          width: 100%;
          max-width: 100%;
          color: #3d1f10;
        }

        .gcs-compact-page input,
        .gcs-compact-page textarea,
        .gcs-compact-page select {
          font-size: 16px;
        }

        .gcs-top-bar {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
        }

        .gcs-status-bar {
          width: 100%;
          max-width: 540px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 7px 9px;
          border-radius: 14px;
          background: linear-gradient(180deg, #fdfbf8 0%, #f6efe4 100%);
          border: 1.5px solid #d5c1a8;
          box-shadow: 0 6px 20px rgba(61, 31, 16, 0.06);
        }

        .gcs-status-left {
          display: flex;
          align-items: center;
          gap: 7px;
          flex-shrink: 0;
        }

        .gcs-curr-wrap { position: relative; flex-shrink: 0; }

        .gcs-pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          height: 36px;
          padding: 0 12px;
          border-radius: 10px;
          background: #ffffff;
          border: 1.5px solid #cbb499;
          font-size: 11.5px;
          font-weight: 850;
          color: #3d1f10;
          white-space: nowrap;
          box-shadow: 0 2px 6px rgba(61, 31, 16, 0.05);
          transition: all 0.16s ease;
        }

        .gcs-pill.curr-btn:hover,
        .gcs-pill.curr-btn.open {
          border-color: #3d1f10;
          background: #faf7f2;
          transform: translateY(-1px);
        }

        .gcs-pill.curr-btn.open {
          box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.12);
        }

        .gcs-pill.wallet {
          flex: 1;
          min-width: 0;
          justify-content: flex-end;
          background: linear-gradient(135deg, #2b150b 0%, #713b17 100%);
          border-color: #3d1f10;
          color: #fff4e4;
          padding: 0 13px;
        }

        .gcs-pill.timer {
          height: 36px;
          padding: 0 10px;
          border-radius: 10px;
          background: linear-gradient(135deg, #3d1f10 0%, #241007 100%);
          border-color: #3d1f10;
          color: #f3c77c;
          font-size: 11px;
        }
        .gcs-pill.timer strong { color: #f3c77c; font-weight: 950; }

        .gcs-pill-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #713b17;
          flex-shrink: 0;
        }

        .gcs-pill-icon.wallet-ic { color: #f3c77c; }

        .gcs-pill-label {
          font-weight: 900;
          color: #3d1f10;
        }

        .gcs-pill-caret {
          color: #3d1f10;
          flex-shrink: 0;
          transition: transform 0.2s ease;
        }

        .gcs-wallet-copy {
          display: inline-flex;
          align-items: baseline;
          justify-content: flex-end;
          gap: 5px;
          min-width: 0;
          overflow: hidden;
        }

        .gcs-wallet-prefix {
          font-size: 10.5px;
          font-weight: 750;
          color: #f3e2c8;
          flex-shrink: 0;
        }

        .gcs-pill.wallet strong {
          font-size: 12.5px;
          font-weight: 950;
          color: #f3c77c;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .gcs-flow-col { display: flex; flex-direction: column; gap: 11px; }

        .gcs-centered-flow {
          width: 100%;
          max-width: 540px;
          margin: 0 auto;
        }

        .gcs-step-box {
          padding: 15px 16px !important;
          border-radius: 14px !important;
          border: 1.5px solid #d9c7b0 !important;
          background: linear-gradient(180deg, #ffffff 0%, #fcfaf7 100%) !important;
          box-shadow: 0 8px 24px rgba(61, 31, 16, 0.05) !important;
          overflow: visible !important;
          transition: border-color 0.2s ease, box-shadow 0.2s ease !important;
        }

        .gcs-step-box:hover {
          border-color: #8c522b !important;
          box-shadow: 0 10px 28px rgba(61, 31, 16, 0.08) !important;
        }

        .gcs-history-box.expanded {
          border-color: #713b17 !important;
          box-shadow: 0 12px 30px rgba(61, 31, 16, 0.09) !important;
        }

        .gcs-step-header {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          margin-bottom: 9px;
        }

        .gcs-step-num {
          font-size: 9.5px;
          font-weight: 950;
          color: #3d1f10;
          background: #f2e4d2;
          border: 1px solid #d5b998;
          padding: 2px 7px;
          border-radius: 6px;
          letter-spacing: 0.4px;
        }

        .gcs-step-title {
          font-size: 12.5px;
          font-weight: 900;
          color: #3d1f10;
          margin: 0;
        }

        .gcs-step-title span { color: #713b17; }

        .gcs-dd-wrap { position: relative; width: 100%; }

        .gcs-dd-trigger {
          width: 100%;
          height: 44px;
          padding: 0 13px;
          border-radius: 10px;
          background: #faf7f2;
          border: 1.5px solid #cbb499;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 12px;
          font-weight: 850;
          color: #3d1f10;
          text-align: left;
          transition: all 0.18s ease;
        }

        .gcs-dd-trigger:hover:not(.disabled) {
          border-color: #713b17;
          background: #fff;
          transform: translateY(-1px);
        }

        .gcs-dd-trigger.filled {
          background: #fff;
          border-color: #8c522b;
        }

        .gcs-dd-trigger.open {
          border-color: #3d1f10;
          background: #fff;
          box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.14);
        }

        .gcs-dd-trigger.disabled {
          opacity: 0.72;
          cursor: not-allowed;
          background: #f3ede4;
          border-color: #d8c7b2;
        }

        .gcs-dd-placeholder {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: #542c13;
          font-weight: 800;
          font-size: 11.5px;
        }

        .gcs-dd-selected {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex: 1;
        }

        .gcs-dd-selected strong {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 12px;
          font-weight: 900;
          color: #3d1f10;
        }

        .gcs-dd-selected small {
          margin-left: auto;
          font-size: 10px;
          font-weight: 850;
          color: #713b17;
          white-space: nowrap;
        }

        .gcs-dd-caret {
          color: #3d1f10;
          flex-shrink: 0;
          transition: transform 0.2s ease;
        }

        .gcs-dd-menu {
          position: absolute;
          left: 0;
          right: 0;
          top: calc(100% + 6px);
          background: #fff;
          border: 1.5px solid #cbb499;
          border-radius: 12px;
          padding: 5px;
          box-shadow: 0 18px 42px rgba(61, 31, 16, 0.2);
          z-index: 600;
        }

        .gcs-dd-menu.right-align { left: 0; right: auto; width: 215px; }
        .gcs-dd-menu.top-layer { z-index: 900; }

        .gcs-dd-title {
          padding: 5px 8px;
          font-size: 9px;
          font-weight: 900;
          text-transform: uppercase;
          color: #713b17;
          border-bottom: 1px solid #efe4d6;
        }

        .gcs-dd-scroll {
          max-height: 220px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .gcs-dd-opt {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 10px;
          border-radius: 8px;
          background: transparent;
          text-align: left;
          font-size: 11.5px;
          font-weight: 800;
          color: #3d1f10;
          transition: background 0.14s ease, transform 0.14s ease;
        }

        .gcs-dd-opt:hover,
        .gcs-dd-opt.active {
          background: #f5ece0;
          color: #3d1f10;
          font-weight: 900;
          transform: translateX(2px);
        }

        .gcs-dd-row-left {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex: 1;
        }

        .gcs-dd-row-left strong {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 11.5px;
          font-weight: 850;
          color: #3d1f10;
        }

        .gcs-dd-meta-right {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 10px;
          font-weight: 850;
          color: #713b17;
          white-space: nowrap;
        }

        .gcs-dd-flag { font-size: 14px; line-height: 1; flex-shrink: 0; }

        .gcs-mini-badge {
          width: 24px;
          height: 24px;
          border-radius: 7px;
          display: grid;
          place-items: center;
          font-size: 8px;
          font-weight: 950;
          flex-shrink: 0;
          box-shadow: 0 2px 6px rgba(61, 31, 16, 0.18);
        }

        .gcs-details-body { display: flex; flex-direction: column; gap: 11px; }
        .gcs-field-block { display: flex; flex-direction: column; gap: 5px; }

        .gcs-sub-label {
          font-size: 11px;
          font-weight: 900;
          color: #3d1f10;
        }
        .gcs-sub-label span { color: #713b17; }

        .gcs-two-compact { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }

        .gcs-seg-compact {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 3px;
          padding: 3px;
          border-radius: 9px;
          background: #efe4d6;
          border: 1px solid #d8c3a8;
          height: 42px;
        }

        .gcs-seg-compact button {
          border-radius: 7px;
          background: transparent;
          font-size: 10.5px;
          font-weight: 850;
          color: #3d1f10;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          transition: all 0.16s ease;
        }

        .gcs-seg-compact button.active {
          background: linear-gradient(135deg, #713b17 0%, #3d1f10 100%);
          color: #fff;
          font-weight: 900;
          box-shadow: 0 2px 6px rgba(61, 31, 16, 0.24);
        }

        .gcs-amt-input {
          display: flex;
          align-items: center;
          gap: 7px;
          height: 42px;
          padding: 0 11px;
          border-radius: 9px;
          background: #faf7f2;
          border: 1.5px solid #cbb499;
          transition: border-color 0.16s ease, background 0.16s ease;
        }

        .gcs-amt-input:focus-within {
          border-color: #3d1f10;
          background: #fff;
          box-shadow: 0 0 0 2px rgba(113, 59, 23, 0.12);
        }

        .gcs-amt-input span { font-size: 12px; font-weight: 950; color: #3d1f10; }
        .gcs-amt-input input {
          flex: 1;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          font-size: 16px;
          font-weight: 900;
          color: #3d1f10;
        }

        .gcs-tier-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
        .gcs-tier-btn {
          padding: 7px 4px;
          border-radius: 9px;
          background: #faf7f2;
          border: 1.5px solid #d5c1a8;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1px;
          transition: all 0.16s ease;
        }
        .gcs-tier-btn:hover { border-color: #713b17; transform: translateY(-1px); }
        .gcs-tier-btn strong { font-size: 10px; font-weight: 900; color: #3d1f10; }
        .gcs-tier-btn small { font-size: 8.5px; font-weight: 850; color: #713b17; }
        .gcs-tier-btn.active {
          background: linear-gradient(135deg, #3d1f10 0%, #241007 100%);
          border-color: #3d1f10;
          box-shadow: 0 4px 10px rgba(61, 31, 16, 0.22);
        }
        .gcs-tier-btn.active strong { color: #fff; }
        .gcs-tier-btn.active small { color: #f3c77c; }

        .gcs-price-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 11px 13px;
          border-radius: 11px;
          background: #f5ece0;
          border: 1.5px solid #d5b998;
          font-size: 11px;
        }

        .gcs-price-strip.highlight {
          background: linear-gradient(135deg, #2b150b 0%, #713b17 100%);
          border-color: #3d1f10;
          color: #fff;
          box-shadow: 0 8px 20px rgba(61, 31, 16, 0.2);
        }

        .gcs-payout-meta {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .gcs-price-strip.highlight span { color: #fff4e4; font-weight: 850; font-size: 10.5px; }
        .gcs-price-strip.highlight small { color: #f3c77c; font-size: 9.5px; font-weight: 750; }
        .gcs-price-strip.highlight strong { font-size: 15px; font-weight: 950; color: #f3c77c; white-space: nowrap; }

        .gcs-method-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
        .gcs-method-row button {
          height: 36px;
          border-radius: 9px;
          background: #faf7f2;
          border: 1.5px solid #d5c1a8;
          font-size: 10.5px;
          font-weight: 850;
          color: #3d1f10;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          transition: all 0.16s ease;
        }
        .gcs-method-row button:hover { border-color: #713b17; }
        .gcs-method-row button.active {
          background: linear-gradient(135deg, #713b17 0%, #3d1f10 100%);
          border-color: #3d1f10;
          color: #fff;
          font-weight: 900;
        }

        .gcs-text-input {
          width: 100%;
          height: 42px;
          padding: 0 11px;
          border-radius: 9px;
          background: #faf7f2;
          border: 1.5px solid #cbb499;
          font-size: 16px;
          font-weight: 800;
          color: #3d1f10;
          outline: 0;
          transition: border-color 0.16s ease, background 0.16s ease;
        }

        .gcs-text-input::placeholder { color: #8c522b; opacity: 0.65; }

        .gcs-text-input:focus {
          border-color: #3d1f10;
          background: #fff;
          box-shadow: 0 0 0 2px rgba(113, 59, 23, 0.12);
        }

        .gcs-file-btn {
          width: 100%;
          height: 40px;
          padding: 0 11px;
          border-radius: 9px;
          border: 1.5px dashed #8c522b;
          background: #fcf8f2;
          color: #3d1f10;
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 11px;
          font-weight: 850;
          transition: all 0.16s ease;
        }
        .gcs-file-btn:hover { background: #f5ece0; border-color: #3d1f10; }
        .gcs-file-btn span { flex: 1; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .gcs-file-tag { font-style: normal; display: inline-flex; align-items: center; gap: 3px; font-size: 9.5px; font-weight: 900; color: #3d1f10; background: #f3c77c; padding: 2px 7px; border-radius: 5px; }

        .gcs-msg {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 9px 11px;
          border-radius: 9px;
          font-size: 11px;
          font-weight: 850;
        }
        .gcs-msg.ok { background: #f5ece0; border: 1px solid #8c522b; color: #3d1f10; }
        .gcs-msg.err { background: #fee2e2; border: 1px solid #dc2626; color: #7f1d1d; }

        .gcs-submit-compact {
          height: 42px;
          padding: 0 15px;
          border-radius: 10px;
          background: linear-gradient(135deg, #8c522b 0%, #713b17 55%, #3d1f10 100%);
          color: #fff;
          font-size: 12px;
          font-weight: 900;
          letter-spacing: 0.2px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          box-shadow: 0 6px 16px rgba(61, 31, 16, 0.24);
          transition: transform 0.16s ease, box-shadow 0.16s ease;
        }
        .gcs-submit-compact:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 8px 20px rgba(61, 31, 16, 0.3);
        }
        .gcs-submit-compact:active:not(:disabled) { transform: translateY(0); }
        .gcs-submit-compact.full { width: 100%; }
        .gcs-submit-compact:disabled { opacity: 0.55; cursor: not-allowed; box-shadow: none; }

        .gcs-foot-shield {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          font-size: 10px;
          font-weight: 800;
          color: #542c13;
        }

        /* Premium Toggleable History Dropdown */
        .gcs-history-toggle {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 12px;
          border-radius: 11px;
          background: linear-gradient(135deg, #faf6f0 0%, #f3e8d8 100%);
          border: 1.5px solid #cbb499;
          color: #3d1f10;
          text-align: left;
          transition: all 0.18s ease;
        }

        .gcs-history-toggle:hover {
          background: linear-gradient(135deg, #fffdf9 0%, #f6ecde 100%);
          border-color: #713b17;
          transform: translateY(-1px);
          box-shadow: 0 6px 16px rgba(61, 31, 16, 0.08);
        }

        .gcs-history-toggle.open {
          background: linear-gradient(135deg, #2b150b 0%, #542c13 55%, #713b17 100%);
          border-color: #3d1f10;
          color: #fff4e4;
          box-shadow: 0 8px 20px rgba(61, 31, 16, 0.18);
        }

        .gcs-history-toggle-left {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .gcs-history-icon-badge {
          width: 32px;
          height: 32px;
          border-radius: 9px;
          background: #3d1f10;
          color: #f3c77c;
          display: grid;
          place-items: center;
          flex-shrink: 0;
          box-shadow: 0 3px 8px rgba(61, 31, 16, 0.2);
        }

        .gcs-history-toggle.open .gcs-history-icon-badge {
          background: rgba(243, 199, 124, 0.18);
          border: 1px solid rgba(243, 199, 124, 0.45);
          color: #f3c77c;
        }

        .gcs-history-title-group {
          display: flex;
          flex-direction: column;
          gap: 1px;
          min-width: 0;
        }

        .gcs-history-title-group strong {
          font-size: 12px;
          font-weight: 950;
          color: inherit;
          line-height: 1.2;
        }

        .gcs-history-title-group small {
          font-size: 10px;
          font-weight: 750;
          color: #713b17;
          line-height: 1.2;
        }

        .gcs-history-toggle.open .gcs-history-title-group small {
          color: #f3c77c;
        }

        .gcs-history-toggle-right {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }

        .gcs-count-pill {
          padding: 3px 9px;
          border-radius: 999px;
          background: #f2e4d2;
          border: 1px solid #d5b998;
          color: #3d1f10;
          font-size: 10px;
          font-weight: 950;
        }

        .gcs-history-toggle.open .gcs-count-pill {
          background: #f3c77c;
          border-color: #f3c77c;
          color: #2b150b;
        }

        .gcs-refresh-chip {
          width: 26px;
          height: 26px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(243, 199, 124, 0.35);
          color: #f3c77c;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: all 0.15s ease;
        }

        .gcs-refresh-chip:hover {
          background: rgba(243, 199, 124, 0.25);
          transform: scale(1.04);
        }

        .gcs-chevron-badge {
          width: 26px;
          height: 26px;
          border-radius: 8px;
          background: #efe2d0;
          border: 1px solid #d4bc9d;
          color: #3d1f10;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease;
        }

        .gcs-history-toggle.open .gcs-chevron-badge {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(243, 199, 124, 0.35);
          color: #f3c77c;
        }

        .gcs-chevron-badge.open {
          transform: rotate(180deg);
        }

        .gcs-history-drawer {
          margin-top: 10px;
          padding-top: 10px;
          border-top: 1px dashed #d8c3a8;
        }

        .gcs-empty-state {
          padding: 14px 8px;
          text-align: center;
          font-size: 11px;
          font-weight: 800;
          color: #713b17;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }

        .gcs-items-stack { display: flex; flex-direction: column; gap: 7px; }
        .gcs-row-item {
          width: 100%;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          padding: 9px 11px;
          border-radius: 10px;
          background: #faf7f2;
          border: 1.5px solid #dfd0bc;
          text-align: left;
          transition: all 0.16s ease;
        }
        .gcs-row-item:hover {
          background: #fff;
          border-color: #713b17;
          transform: translateX(2px);
        }
        .gcs-row-left-group { display: flex; align-items: center; gap: 9px; min-width: 0; }
        .gcs-q-ico {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          background: #f2e4d2;
          color: #3d1f10;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }
        .gcs-row-item strong { display: block; font-size: 11.5px; font-weight: 900; color: #3d1f10; }
        .gcs-row-item small { font-size: 10px; font-weight: 750; color: #713b17; }
        .gcs-row-right { text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0; }
        .gcs-payout-ok { color: #3d1f10 !important; font-size: 11.5px; font-weight: 950; }
        .gcs-brown-val { color: #3d1f10 !important; font-weight: 950; }

        .status-pill { font-size: 9px; font-weight: 900; padding: 2px 7px; border-radius: 5px; text-transform: uppercase; }
        .status-pill.success { background: #e8dccb; color: #3d1f10; }
        .status-pill.pending { background: #3d1f10; color: #f3c77c; }

        .modal-overlay {
          position: fixed !important;
          inset: 0 !important;
          background: rgba(29, 14, 7, 0.72) !important;
          backdrop-filter: blur(8px) !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          z-index: 999999 !important;
          padding: 14px !important;
        }
        .modal {
          background: #fff !important;
          border: 1.5px solid #cbb499 !important;
          border-radius: 16px !important;
          width: 100% !important;
          max-width: 380px !important;
          padding: 18px !important;
          color: #3d1f10 !important;
        }
        .modal-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; }
        .modal-kicker { font-size: 9px; font-weight: 900; color: #713b17; letter-spacing: 0.9px; }
        .modal-header h2 { margin: 2px 0 0; font-size: 16px; font-weight: 950; color: #3d1f10; word-break: break-all; }
        .modal-close { width: 28px; height: 28px; border-radius: 8px; background: #f5ece0; display: grid; place-items: center; color: #3d1f10; flex-shrink: 0; }
        .gcs-modal-kv { display: flex; flex-direction: column; gap: 7px; padding: 11px; border-radius: 10px; background: #faf7f2; border: 1px solid #e5d5c0; font-size: 11.5px; }
        .gcs-modal-kv > div { display: flex; justify-content: space-between; gap: 8px; }
        .gcs-modal-kv span { color: #713b17; font-weight: 800; }
        .gcs-modal-kv strong { color: #3d1f10; font-weight: 900; text-align: right; }

        .gcs-scroll-btn {
          position: fixed;
          right: 16px;
          bottom: 18px;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: linear-gradient(135deg, #713b17 0%, #3d1f10 100%);
          color: #fff;
          display: grid;
          place-items: center;
          box-shadow: 0 8px 20px rgba(61, 31, 16, 0.28);
          z-index: 900;
        }

        @media (max-width: 600px) {
          .gcs-compact-page { max-width: 100%; gap: 9px; }
          .gcs-status-bar {
            max-width: 100%;
            flex-wrap: wrap;
            gap: 6px;
            padding: 6px 7px;
            border-radius: 12px;
          }
          .gcs-status-left {
            gap: 5px;
          }
          .gcs-pill {
            height: 34px;
            padding: 0 9px;
            gap: 5px;
            font-size: 10.5px;
            border-radius: 9px;
          }
          .gcs-pill.timer {
            height: 34px;
            padding: 0 8px;
            font-size: 10px;
          }
          .gcs-pill.wallet {
            padding: 0 10px;
          }
          .gcs-wallet-prefix {
            font-size: 9.5px;
          }
          .gcs-pill.wallet strong {
            font-size: 11px;
          }
          .gcs-dd-menu.right-align {
            width: 196px;
          }
          .gcs-centered-flow { max-width: 100%; margin-top: 0; }
          .gcs-step-box { padding: 11px 12px !important; border-radius: 12px !important; }
          .gcs-dd-trigger { height: 40px; font-size: 11.5px; }
          .gcs-two-compact, .gcs-method-row { grid-template-columns: 1fr; }
          .gcs-tier-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>
    </div>
  );
}