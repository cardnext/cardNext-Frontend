// GiftCards.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Search,
  ShieldCheck,
  Check,
  ArrowUp,
  Loader2,
  AlertCircle,
  ChevronDown,
  Wallet,
  Coins,
  Download,
  Copy,
  ExternalLink,
  Gift,
  X,
  History,
  RefreshCw,
  SlidersHorizontal,
  Plus,
  Trash2,
  RotateCcw,
  Sparkles
} from "lucide-react";

const API_BASE =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE) ||
  "http://localhost:5000";

const DEFAULT_CURRENCIES = {
  NGN: { symbol: "₦", rate: 1500, label: "NGN (₦)", name: "Nigerian Naira" },
  USD: { symbol: "$", rate: 1, label: "USD ($)", name: "US Dollar" },
  EUR: { symbol: "€", rate: 0.92, label: "EUR (€)", name: "Euro" },
  GBP: { symbol: "£", rate: 0.79, label: "GBP (£)", name: "British Pound" }
};

const DEFAULT_BUY_COUNTRIES = [
  { code: "US", name: "United States", flag: "🇺🇸", defaultCurrency: "USD", enabled: true },
  { code: "NG", name: "Nigeria", flag: "🇳🇬", defaultCurrency: "NGN", enabled: true },
  { code: "GB", name: "United Kingdom", flag: "🇬🇧", defaultCurrency: "GBP", enabled: true },
  { code: "CA", name: "Canada", flag: "🇨🇦", defaultCurrency: "CAD", enabled: true },
  { code: "DE", name: "Germany", flag: "🇩🇪", defaultCurrency: "EUR", enabled: true },
  { code: "FR", name: "France", flag: "🇫🇷", defaultCurrency: "EUR", enabled: true }
];

const DEFAULT_BUY_CONFIG = {
  promoBadge: "Instant Digital Delivery",
  deliverySubtitle: "Instant Code / PIN Delivery",
  shieldText: "Instant code/PIN delivery & wallet sync",
  feePercent: 0,
  allowCustomAmount: true,
  countries: DEFAULT_BUY_COUNTRIES,
  currencies: DEFAULT_CURRENCIES,
  customProducts: [],
  hiddenProductIds: [],
  denominationOverrides: {},
  updatedAt: 0
};

const BUY_CONFIG_STORAGE_KEY = "cardnext_giftcard_buy_config_v1";
const BUY_CONFIG_EVENT = "cardnext:giftcard-buy-config-updated";

const CATALOG_CACHE_PREFIX = "cardnext_giftcards_catalog_v2_";
const CATALOG_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";
const USER_SYNC_COOLDOWN_MS = 15000;

async function safeParseJson(res) {
  if (!res) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export function normalizeGiftCardBuyConfig(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const mergedCurrencies = { ...DEFAULT_CURRENCIES };
  if (src.currencies && typeof src.currencies === "object") {
    Object.entries(src.currencies).forEach(([code, val]) => {
      if (val && typeof val === "object") {
        const rateNum = Number(val.rate);
        mergedCurrencies[code] = {
          symbol: val.symbol || DEFAULT_CURRENCIES[code]?.symbol || "$",
          rate:
            Number.isFinite(rateNum) && rateNum > 0
              ? rateNum
              : DEFAULT_CURRENCIES[code]?.rate || 1,
          label: val.label || `${code} (${val.symbol || "$"})`,
          name: val.name || DEFAULT_CURRENCIES[code]?.name || code
        };
      }
    });
  }

  const rawCountries =
    Array.isArray(src.countries) && src.countries.length > 0
      ? src.countries
      : DEFAULT_BUY_COUNTRIES;

  const normalizedCountries = rawCountries
    .map((c) => ({
      code: String(c?.code || "").trim().toUpperCase(),
      name: String(c?.name || "").trim(),
      flag: String(c?.flag || "🌍").trim(),
      defaultCurrency: String(c?.defaultCurrency || "USD").trim().toUpperCase(),
      enabled: c?.enabled !== false
    }))
    .filter((c) => c.code && c.name);

  const customProducts = Array.isArray(src.customProducts)
    ? src.customProducts
        .map((p, idx) => ({
          id: String(p?.id || `custom_gc_${idx + 1}`),
          name: String(p?.name || "").trim(),
          brand: String(p?.brand || p?.name || "CardNEXT").trim(),
          category: String(p?.category || "Featured").trim(),
          countryCode: String(p?.countryCode || "US").trim().toUpperCase(),
          logo: String(p?.logo || "🎁").trim(),
          currency: String(p?.currency || "USD").trim().toUpperCase(),
          min: Math.max(1, Number(p?.min ?? 10) || 10),
          max: Math.max(1, Number(p?.max ?? 500) || 500),
          fixedDenominations: Array.isArray(p?.fixedDenominations)
            ? p.fixedDenominations
                .map(Number)
                .filter((n) => Number.isFinite(n) && n > 0)
            : [],
          desc:
            String(p?.desc || "").trim() ||
            `Instant digital gift card for ${p?.brand || p?.name || "selected brand"}.`,
          isCustom: true
        }))
        .filter((p) => p.name)
    : [];

  const updatedAt =
    typeof src.updatedAt === "number"
      ? src.updatedAt
      : Date.parse(src.updatedAt || "") || 0;

  return {
    promoBadge:
      typeof src.promoBadge === "string" && src.promoBadge.trim()
        ? src.promoBadge.trim()
        : DEFAULT_BUY_CONFIG.promoBadge,
    deliverySubtitle:
      typeof src.deliverySubtitle === "string" && src.deliverySubtitle.trim()
        ? src.deliverySubtitle.trim()
        : DEFAULT_BUY_CONFIG.deliverySubtitle,
    shieldText:
      typeof src.shieldText === "string" && src.shieldText.trim()
        ? src.shieldText.trim()
        : DEFAULT_BUY_CONFIG.shieldText,
    feePercent: Math.max(0, Number(src.feePercent ?? 0) || 0),
    allowCustomAmount: src.allowCustomAmount !== false,
    countries:
      normalizedCountries.length > 0 ? normalizedCountries : DEFAULT_BUY_COUNTRIES,
    currencies: mergedCurrencies,
    customProducts,
    hiddenProductIds: Array.isArray(src.hiddenProductIds)
      ? src.hiddenProductIds.map(String)
      : [],
    denominationOverrides:
      src.denominationOverrides && typeof src.denominationOverrides === "object"
        ? src.denominationOverrides
        : {},
    updatedAt
  };
}

export function readGiftCardBuyConfig() {
  try {
    const raw = localStorage.getItem(BUY_CONFIG_STORAGE_KEY);
    if (!raw) return normalizeGiftCardBuyConfig(DEFAULT_BUY_CONFIG);
    return normalizeGiftCardBuyConfig(JSON.parse(raw));
  } catch {
    return normalizeGiftCardBuyConfig(DEFAULT_BUY_CONFIG);
  }
}

export function saveGiftCardBuyConfig(nextConfig) {
  const normalized = normalizeGiftCardBuyConfig({
    ...nextConfig,
    updatedAt: Date.now()
  });
  try {
    localStorage.setItem(BUY_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(BUY_CONFIG_EVENT, { detail: normalized })
    );
  }
  return normalized;
}

const readCatalogCache = (countryCode = "US") => {
  try {
    const raw = localStorage.getItem(`${CATALOG_CACHE_PREFIX}${countryCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.items) ||
      typeof parsed.cachedAt !== "number"
    ) {
      return null;
    }
    return {
      items: parsed.items,
      isExpired: Date.now() - parsed.cachedAt > CATALOG_CACHE_TTL_MS
    };
  } catch {
    return null;
  }
};

const writeCatalogCache = (countryCode = "US", items = []) => {
  try {
    localStorage.setItem(
      `${CATALOG_CACHE_PREFIX}${countryCode}`,
      JSON.stringify({ items, cachedAt: Date.now() })
    );
  } catch {}
};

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

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function extractSafeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {}
  return "";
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

function isGiftCardBuyTx(tx) {
  if (!tx || typeof tx !== "object") return false;
  const meta = parseMetadataObj(tx.metadata);
  if (meta.tradeType === "sell" || meta.sellOrder === true) return false;
  if (meta.serviceType === "gift_card_sell") return false;

  const typeStr = String(
    tx.type || tx.transaction_type || meta.serviceType || ""
  )
    .trim()
    .toLowerCase();
  const descStr = String(tx.description || meta.description || "").toLowerCase();

  if (typeStr.includes("sell") || descStr.includes("sell")) return false;
  if (
    typeStr === "gift_card_purchase" ||
    typeStr === "giftcard_purchase" ||
    typeStr === "gift_card_buy" ||
    typeStr === "giftcard_buy" ||
    typeStr === "gift_card" ||
    meta.tradeType === "buy" ||
    meta.serviceType === "gift_card" ||
    meta.productName ||
    meta.product_id
  ) {
    return true;
  }
  return descStr.includes("gift card");
}

function normalizeGiftCardBuyTx(tx, idx = 0) {
  const meta = parseMetadataObj(tx.metadata);
  const rawDate =
    tx.created_at ||
    tx.createdAt ||
    tx.dateTime ||
    tx.date ||
    new Date().toISOString();
  const parsedDate = new Date(rawDate);
  const hasValidDate = !Number.isNaN(parsedDate.getTime());

  const priceNGN = Number(
    meta.priceNgn ??
      meta.price_ngn ??
      meta.amount_ngn ??
      tx.price_ngn ??
      tx.priceNGN ??
      tx.amountNGN ??
      tx.amount ??
      0
  );

  const faceAmount = Number(
    meta.faceAmount ??
      meta.face_amount ??
      meta.denomination ??
      tx.faceAmount ??
      tx.amount ??
      0
  );

  const currency = String(
    meta.currency || meta.currency_code || tx.currency || "USD"
  ).toUpperCase();

  const productName =
    meta.productName ||
    meta.product_name ||
    tx.product_name ||
    tx.productName ||
    tx.description ||
    "Digital Gift Card";

  const giftCode =
    meta.giftCode ||
    meta.gift_code ||
    meta.code ||
    tx.gift_code ||
    tx.giftCode ||
    tx.code ||
    "Pending Gateway Code";

  const claimUrl = extractSafeUrl(
    meta.claimUrl || meta.claim_url || tx.claimUrl || tx.claim_url || ""
  );

  const reference = String(
    tx.reference || tx.tx_ref || tx.id || `GC-TX-${idx + 1}`
  );

  return {
    id: String(tx.id || reference || `gc-hist-${idx}`),
    reference,
    productId: meta.productId || meta.product_id || tx.product_id || "",
    productName,
    brand: meta.brandName || meta.brand_name || productName,
    countryName: meta.countryName || meta.country_name || meta.country_code || "",
    faceAmount: Number.isFinite(faceAmount) && faceAmount > 0 ? faceAmount : 0,
    currency,
    priceNGN: Number.isFinite(priceNGN) ? Math.abs(priceNGN) : 0,
    giftCode,
    claimUrl,
    recipientEmail: meta.recipientEmail || meta.recipient_email || null,
    redeemNote: meta.redeemNote || tx.description || "",
    date: hasValidDate ? parsedDate.toLocaleDateString() : String(rawDate),
    dateTime: hasValidDate ? parsedDate.toLocaleString() : String(rawDate),
    status: String(tx.status || "SUCCESS").toUpperCase(),
    timestamp: hasValidDate ? parsedDate.getTime() : 0
  };
}

function extractGiftCardHistoryFromPayload(payload) {
  const candidates = [
    payload?.transactions,
    payload?.data?.transactions,
    payload?.orders,
    payload?.data?.orders,
    payload?.history,
    payload?.data?.history,
    Array.isArray(payload?.data) ? payload.data : null,
    Array.isArray(payload) ? payload : null
  ];

  const rawList = candidates.find((arr) => Array.isArray(arr)) || [];
  const filtered = rawList
    .filter(isGiftCardBuyTx)
    .map(normalizeGiftCardBuyTx);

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

function readCachedGiftCardHistory() {
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return extractGiftCardHistoryFromPayload(parsed);
  } catch {
    return [];
  }
}

function syncWalletCacheAndEvent(
  nextBalanceNGN,
  txRecord = null,
  ngnRate = 1500
) {
  const numericBal = Number(nextBalanceNGN || 0);
  let existing = {};
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    if (raw) existing = JSON.parse(raw) || {};
  } catch {}

  const prevBalObj = existing.balanceData || {};
  const nextBalObj = {
    ...prevBalObj,
    walletBalance: numericBal,
    netWorthUSD: numericBal / (ngnRate || 1500),
    liquidity: `₦${numericBal.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  };

  const existingTxs = Array.isArray(existing.transactions)
    ? existing.transactions
    : [];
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

  try {
    localStorage.setItem(
      WALLET_CACHE_KEY,
      JSON.stringify({
        ...existing,
        balanceData: nextBalObj,
        transactions: nextTxs,
        updatedAt: Date.now()
      })
    );
  } catch {}

  window.dispatchEvent(
    new CustomEvent(WALLET_UPDATED_EVENT, {
      detail: {
        walletBalance: numericBal,
        balanceData: nextBalObj,
        transactions: nextTxs
      }
    })
  );
}

function extractCodeFromResult(result) {
  const gw = result?.gatewayResponse || result?.gateway_response || {};
  const tx = gw?.transaction || gw?.data?.transaction || gw?.data || gw;
  const codes = tx?.gift_card_codes || gw?.gift_card_codes;

  if (Array.isArray(codes) && codes.length > 0) {
    const first = codes[0];
    if (typeof first === "string" && first.trim()) return first.trim();
    if (first && typeof first === "object") {
      return (
        first.code ||
        first.gift_code ||
        first.pin ||
        first.voucher_code ||
        "Pending Gateway Code"
      );
    }
  }

  const firstCard =
    Array.isArray(tx?.cards) && tx.cards.length > 0
      ? tx.cards[0]
      : Array.isArray(tx?.vouchers) && tx.vouchers.length > 0
      ? tx.vouchers[0]
      : null;

  return (
    result?.giftCode ||
    result?.gift_code ||
    result?.code ||
    tx?.gift_code ||
    tx?.giftCode ||
    tx?.code ||
    tx?.voucher_code ||
    tx?.voucherCode ||
    tx?.card_number ||
    tx?.pin ||
    firstCard?.gift_code ||
    firstCard?.code ||
    firstCard?.voucher_code ||
    firstCard?.card_number ||
    "Pending Gateway Code"
  );
}

function extractClaimUrlFromResult(result, fallbackDesc = "") {
  const gw = result?.gatewayResponse || result?.gateway_response || {};
  const tx = gw?.transaction || gw?.data?.transaction || gw?.data || gw;
  const codes = tx?.gift_card_codes || gw?.gift_card_codes;
  const firstCodeObj =
    Array.isArray(codes) && codes.length > 0 && typeof codes[0] === "object"
      ? codes[0]
      : null;

  const candidate =
    result?.claimUrl ||
    result?.claim_url ||
    result?.redemptionUrl ||
    firstCodeObj?.claim_url ||
    firstCodeObj?.redeem_url ||
    firstCodeObj?.url ||
    tx?.claim_url ||
    tx?.redeem_url ||
    tx?.redemption_url ||
    tx?.url ||
    "";

  const safeDirect = extractSafeUrl(candidate);
  if (safeDirect) return safeDirect;

  const urlMatch = String(fallbackDesc || "").match(
    /https?:\/\/[^\s)"'<>]+/i
  );
  return urlMatch ? extractSafeUrl(urlMatch[0]) : "";
}

export default function GiftCardsPage({
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth,
  onWalletSync,
  allowUserConfigEdit = true
}) {
  const isGuest = Boolean(isGuestPreview || !currentUser);

  // Live editable Buy configuration synced with backend & localStorage
  const [buyConfig, setBuyConfig] = useState(() => readGiftCardBuyConfig());
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorStatusMsg, setEditorStatusMsg] = useState("");
  const [draftConfig, setDraftConfig] = useState(() => readGiftCardBuyConfig());

  // New dropdown item draft fields inside editor
  const [newCountryCode, setNewCountryCode] = useState("");
  const [newCountryName, setNewCountryName] = useState("");
  const [newCountryFlag, setNewCountryFlag] = useState("🌍");
  const [newCountryCurr, setNewCountryCurr] = useState("USD");

  const [newCardName, setNewCardName] = useState("");
  const [newCardBrand, setNewCardBrand] = useState("");
  const [newCardCountry, setNewCardCountry] = useState("US");
  const [newCardCurr, setNewCardCurr] = useState("USD");
  const [newCardMin, setNewCardMin] = useState("10");
  const [newCardMax, setNewCardMax] = useState("500");
  const [newCardFixedList, setNewCardFixedList] = useState("25, 50, 100");
  const [newCardEmoji, setNewCardEmoji] = useState("🎁");
  const [newCardDesc, setNewCardDesc] = useState("");

  const [userId, setUserId] = useState(() =>
    isGuestPreview || !currentUser ? null : readStoredUserId(currentUser)
  );
  const [showScrollTop, setShowScrollTop] = useState(false);

  const [currentCurrency, setCurrentCurrency] = useState("NGN");
  const [isCurrencyDropdownOpen, setIsCurrencyDropdownOpen] = useState(false);
  const currencyDropdownRef = useRef(null);

  // Step 1: Select Country
  const [selectedCountryCode, setSelectedCountryCode] = useState("");
  const [isCountryOpen, setIsCountryOpen] = useState(false);
  const countryRef = useRef(null);

  // Step 2: Select Gift Card
  const [apiGiftProducts, setApiGiftProducts] = useState([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [apiError, setApiError] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isCardOpen, setIsCardOpen] = useState(false);
  const [cardSearch, setCardSearch] = useState("");
  const cardRef = useRef(null);

  // Step 3: Purchase Details
  const [customAmount, setCustomAmount] = useState("");
  const [isAmountOpen, setIsAmountOpen] = useState(false);
  const amountRef = useRef(null);

  const [calculatedPriceNGN, setCalculatedPriceNGN] = useState(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState(false);
  const [revealedCode, setRevealedCode] = useState(null);
  const [settledPriceSummary, setSettledPriceSummary] = useState(null);

  // DB History & receipt modal state
  const [buyHistory, setBuyHistory] = useState(() =>
    isGuestPreview || !currentUser ? [] : readCachedGiftCardHistory()
  );
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState(null);

  // Account balance & copy state
  const [userBalance, setUserBalance] = useState(0);
  const [copiedCodeKey, setCopiedCodeKey] = useState("");

  const calcTimeoutRef = useRef(null);
  const copyTimerRef = useRef(null);
  const closeEditorTimerRef = useRef(null);
  const lastUserSyncRef = useRef(0);
  const isMountedRef = useRef(true);
  const isEditorOpenRef = useRef(false);

  useEffect(() => {
    isEditorOpenRef.current = isEditorOpen;
  }, [isEditorOpen]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (calcTimeoutRef.current) clearTimeout(calcTimeoutRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (closeEditorTimerRef.current) clearTimeout(closeEditorTimerRef.current);
    };
  }, []);

  const activeCurrencies = useMemo(
    () => buyConfig.currencies || DEFAULT_CURRENCIES,
    [buyConfig.currencies]
  );

  const activeCountries = useMemo(
    () =>
      (buyConfig.countries || DEFAULT_BUY_COUNTRIES).filter(
        (c) => c.enabled !== false
      ),
    [buyConfig.countries]
  );

  const selectedCountry = useMemo(
    () => activeCountries.find((c) => c.code === selectedCountryCode) || null,
    [activeCountries, selectedCountryCode]
  );

  const giftProducts = useMemo(() => {
    const hiddenSet = new Set(buyConfig.hiddenProductIds || []);
    const overrides = buyConfig.denominationOverrides || {};
    const matchingCustom = (buyConfig.customProducts || [])
      .filter((p) => !selectedCountryCode || p.countryCode === selectedCountryCode)
      .filter((p) => !hiddenSet.has(String(p.id)));

    const filteredApi = apiGiftProducts
      .filter((p) => !hiddenSet.has(String(p.id)))
      .map((p) => {
        const ov = overrides[String(p.id)];
        if (!ov) return p;
        const fixedList = Array.isArray(ov.fixedDenominations)
          ? ov.fixedDenominations
              .map(Number)
              .filter((n) => Number.isFinite(n) && n > 0)
          : p.fixedDenominations;
        return {
          ...p,
          min: Number(ov.min ?? p.min) || p.min,
          max: Number(ov.max ?? p.max) || p.max,
          fixedDenominations: fixedList
        };
      });

    return [...matchingCustom, ...filteredApi];
  }, [apiGiftProducts, buyConfig, selectedCountryCode]);

  // Keep selectedProduct synced with live config edits or clear if disabled/hidden
  useEffect(() => {
    if (!selectedProduct) return;
    if (
      selectedCountryCode &&
      !activeCountries.some((c) => c.code === selectedCountryCode)
    ) {
      setSelectedCountryCode("");
      setSelectedProduct(null);
      return;
    }
    const updated = giftProducts.find(
      (p) => String(p.id) === String(selectedProduct.id)
    );
    if (updated) {
      setSelectedProduct(updated);
    } else if (
      (buyConfig.hiddenProductIds || []).includes(String(selectedProduct.id)) ||
      (selectedProduct.isCustom &&
        selectedCountryCode &&
        selectedProduct.countryCode !== selectedCountryCode)
    ) {
      setSelectedProduct(null);
    }
  }, [
    giftProducts,
    selectedProduct,
    buyConfig.hiddenProductIds,
    selectedCountryCode,
    activeCountries
  ]);

  // Listen to live Buy config updates once and fetch backend buy-config safely
  useEffect(() => {
    const controller = new AbortController();

    const applyConfig = (rawCfg) => {
      if (!isMountedRef.current) return;
      const next = normalizeGiftCardBuyConfig(rawCfg);
      setBuyConfig((prev) => {
        if (
          prev.updatedAt &&
          next.updatedAt &&
          next.updatedAt < prev.updatedAt
        ) {
          return prev;
        }
        return next;
      });
      if (!isEditorOpenRef.current) {
        setDraftConfig(next);
      }
    };

    const handleConfigEvent = (e) => {
      applyConfig(e?.detail || readGiftCardBuyConfig());
    };

    const handleStorageEvent = (e) => {
      if (e.key === BUY_CONFIG_STORAGE_KEY) {
        applyConfig(readGiftCardBuyConfig());
      }
    };

    window.addEventListener(BUY_CONFIG_EVENT, handleConfigEvent);
    window.addEventListener("storage", handleStorageEvent);

    fetch(`${API_BASE}/api/gift-cards/buy-config`, {
      signal: controller.signal,
      cache: "no-store"
    })
      .then((res) => (res.ok ? safeParseJson(res) : null))
      .then((data) => {
        if (!isMountedRef.current || !data) return;
        const remoteCfg = data.config || data.data || data;
        if (
          remoteCfg &&
          typeof remoteCfg === "object" &&
          Object.keys(remoteCfg).length > 0
        ) {
          applyConfig({
            ...readGiftCardBuyConfig(),
            ...remoteCfg
          });
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          // Fallback to local config already loaded
        }
      });

    return () => {
      controller.abort();
      window.removeEventListener(BUY_CONFIG_EVENT, handleConfigEvent);
      window.removeEventListener("storage", handleStorageEvent);
    };
  }, []);

  const triggerAuthPrompt = useCallback(
    (actionLabel = "gift card actions") => {
      if (typeof onGuestAction === "function") {
        onGuestAction(actionLabel);
        return;
      }
      if (typeof onRequireAuth === "function") {
        onRequireAuth();
      }
    },
    [onGuestAction, onRequireAuth]
  );

  const copyVoucherCode = useCallback(async (codeValue, keyId) => {
    if (!codeValue) return;
    try {
      await navigator.clipboard.writeText(String(codeValue));
    } catch {}
    if (!isMountedRef.current) return;
    setCopiedCodeKey(keyId);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setCopiedCodeKey((prev) => (prev === keyId ? "" : prev));
      }
    }, 2000);
  }, []);

  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 260);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const onOutsideClick = (e) => {
      if (
        currencyDropdownRef.current &&
        !currencyDropdownRef.current.contains(e.target)
      ) {
        setIsCurrencyDropdownOpen(false);
      }
      if (countryRef.current && !countryRef.current.contains(e.target)) {
        setIsCountryOpen(false);
      }
      if (cardRef.current && !cardRef.current.contains(e.target)) {
        setIsCardOpen(false);
      }
      if (amountRef.current && !amountRef.current.contains(e.target)) {
        setIsAmountOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, []);

  useEffect(() => {
    const onWalletUpdated = (e) => {
      if (isGuest || !isMountedRef.current) return;
      const detail = e?.detail;
      if (detail && Array.isArray(detail.transactions)) {
        const extracted = extractGiftCardHistoryFromPayload(detail);
        setBuyHistory(extracted);
      } else {
        setBuyHistory(readCachedGiftCardHistory());
      }
      if (detail && detail.walletBalance !== undefined) {
        const numericBal = Number(detail.walletBalance);
        if (Number.isFinite(numericBal)) {
          setUserBalance(numericBal);
        }
      }
    };
    window.addEventListener(WALLET_UPDATED_EVENT, onWalletUpdated);
    return () =>
      window.removeEventListener(WALLET_UPDATED_EVENT, onWalletUpdated);
  }, [isGuest]);

  const ngnRate = activeCurrencies.NGN?.rate || DEFAULT_CURRENCIES.NGN.rate;
  const feeMultiplier =
    1 + Math.max(0, Number(buyConfig.feePercent || 0)) / 100;

  const formatFromNGN = useCallback(
    (amountInNGN) => {
      const numericNGN = Number(amountInNGN || 0);
      const curr = activeCurrencies[currentCurrency] || DEFAULT_CURRENCIES.NGN;
      const inUSD =
        numericNGN /
        (activeCurrencies.NGN?.rate || DEFAULT_CURRENCIES.NGN.rate);
      const converted = inUSD * (curr.rate || 1);
      return `${curr.symbol}${converted.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
    },
    [activeCurrencies, currentCurrency]
  );

  const fetchCatalog = useCallback(
    async (countryCode, signal = undefined) => {
      if (!countryCode) return;
      const normalizedCode = String(countryCode).toUpperCase();
      const cached = readCatalogCache(normalizedCode);
      const hasCachedItems = Boolean(
        cached && Array.isArray(cached.items) && cached.items.length > 0
      );

      if (hasCachedItems && !cached.isExpired) {
        if (isMountedRef.current) {
          setApiGiftProducts(cached.items);
          setApiError("");
          setIsLoadingProducts(false);
        }
        return;
      }

      if (isMountedRef.current) {
        if (!hasCachedItems) setIsLoadingProducts(true);
        setApiError("");
      }

      try {
        const res = await fetch(
          `${API_BASE}/api/gift-cards/buy/products?country_code=${encodeURIComponent(
            normalizedCode
          )}`,
          { signal }
        );
        const result = await safeParseJson(res);
        if (!isMountedRef.current) return;

        const rawList = Array.isArray(result)
          ? result
          : result?.data || result?.products || [];
        if (Array.isArray(rawList)) {
          const countryObj =
            activeCountries.find((c) => c.code === normalizedCode) ||
            DEFAULT_BUY_COUNTRIES[0];
          const formatted = rawList.map((item, index) => ({
            id:
              item.product_id || `${item.product_name || "gc"}-${index}`,
            name: item.product_name || item.brand_name || "Gift Card",
            brand: item.brand_name || "Global",
            category: item.category_name || "Entertainment",
            countryCode: normalizedCode,
            countryName: countryObj.name,
            logo: item.logo_urls?.[0] || "🎁",
            currency:
              item.currency_code || countryObj.defaultCurrency || "USD",
            min: Number(item.min_recipient_denomination ?? 10),
            max: Number(item.max_recipient_denomination ?? 500),
            fixedDenominations: Array.isArray(
              item.fixed_recipient_denominations
            )
              ? item.fixed_recipient_denominations
                  .map(Number)
                  .filter((n) => Number.isFinite(n) && n > 0)
              : [],
            desc:
              item.redeem_instruction?.concise ||
              `Official digital gift card for ${item.brand_name || "brand"}.`
          }));
          setApiGiftProducts(formatted);
          writeCatalogCache(normalizedCode, formatted);
        } else if (hasCachedItems) {
          setApiGiftProducts(cached.items);
        } else {
          setApiError("No gift cards available for this country.");
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        console.error("Gift card API connection error:", err);
        if (!isMountedRef.current) return;
        if (hasCachedItems) {
          setApiGiftProducts(cached.items);
        } else {
          setApiError("Unable to connect to gift card server.");
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoadingProducts(false);
        }
      }
    },
    [activeCountries]
  );

  const fetchGiftCardBuyHistory = useCallback(
    async (targetUserId, signal = undefined) => {
      if (isGuest || !targetUserId) {
        if (isMountedRef.current) {
          setBuyHistory([]);
          setIsLoadingHistory(false);
        }
        return;
      }

      if (isMountedRef.current) {
        setIsLoadingHistory(true);
      }

      const endpoints = [
        `${API_BASE}/api/gift-cards/history/${encodeURIComponent(
          targetUserId
        )}`,
        `${API_BASE}/api/wallet/transactions/${encodeURIComponent(
          targetUserId
        )}`
      ];

      for (const url of endpoints) {
        try {
          const res = await fetch(url, { signal, cache: "no-store" });
          if (!res.ok) continue;
          const data = await safeParseJson(res);
          if (!isMountedRef.current || !data) continue;

          const parsedHistory = extractGiftCardHistoryFromPayload(data);
          if (parsedHistory.length > 0) {
            setBuyHistory(parsedHistory);
            setIsLoadingHistory(false);
            return;
          }
        } catch (err) {
          if (err?.name === "AbortError") return;
        }
      }

      if (isMountedRef.current) {
        setBuyHistory(readCachedGiftCardHistory());
        setIsLoadingHistory(false);
      }
    },
    [isGuest]
  );

  const fetchUserBalance = useCallback(
    async (targetUserId, signal = undefined) => {
      if (isGuest || !targetUserId) return;
      try {
        const res = await fetch(
          `${API_BASE}/api/wallet/balance/${encodeURIComponent(targetUserId)}`,
          { signal, cache: "no-store" }
        );
        const result = await safeParseJson(res);
        if (!isMountedRef.current || !result) return;

        if (result?.success && result.walletBalance !== undefined) {
          const bal = Number(result.walletBalance) || 0;
          setUserBalance(bal);
          syncWalletCacheAndEvent(bal, null, ngnRate);
          if (typeof onWalletSync === "function") {
            onWalletSync(bal);
          }
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        console.error("Could not fetch user balance:", err);
      }
    },
    [onWalletSync, isGuest, ngnRate]
  );

  useEffect(() => {
    if (!selectedCountryCode) {
      setApiGiftProducts([]);
      setApiError("");
      setIsLoadingProducts(false);
      return;
    }
    const controller = new AbortController();
    fetchCatalog(selectedCountryCode, controller.signal);
    return () => controller.abort();
  }, [selectedCountryCode, fetchCatalog]);

  useEffect(() => {
    const controller = new AbortController();

    if (isGuest) {
      setUserId(null);
      setUserBalance(0);
      setBuyHistory([]);
      setIsHistoryOpen(false);
      setSelectedHistoryItem(null);
      setPurchaseSuccess(false);
      setRevealedCode(null);
      setSettledPriceSummary(null);
      return () => controller.abort();
    }

    const syncActiveUser = (force = false) => {
      const now = Date.now();
      if (!force && now - lastUserSyncRef.current < USER_SYNC_COOLDOWN_MS)
        return;
      lastUserSyncRef.current = now;

      const activeUserId = readStoredUserId(currentUser);
      if (!activeUserId) return;
      if (isMountedRef.current) {
        setUserId(activeUserId);
      }
      fetchUserBalance(activeUserId, controller.signal);
      fetchGiftCardBuyHistory(activeUserId, controller.signal);
    };

    const handleFocus = () => syncActiveUser(false);
    const handleStorage = () => syncActiveUser(true);

    syncActiveUser(true);

    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleFocus);
    return () => {
      controller.abort();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleFocus);
    };
  }, [isGuest, currentUser, fetchUserBalance, fetchGiftCardBuyHistory]);

  useEffect(() => {
    if (!selectedProduct || !customAmount || Number(customAmount) <= 0) {
      setCalculatedPriceNGN(null);
      setIsCalculating(false);
      return;
    }

    if (selectedProduct.isCustom) {
      setCalculatedPriceNGN(Number(customAmount) * ngnRate * feeMultiplier);
      setIsCalculating(false);
      return;
    }

    const controller = new AbortController();
    setIsCalculating(true);
    if (calcTimeoutRef.current) clearTimeout(calcTimeoutRef.current);

    calcTimeoutRef.current = setTimeout(() => {
      fetch(`${API_BASE}/api/gift-cards/buy/calculate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          product_id: selectedProduct.id,
          amount: Number(customAmount),
          quantity: 1
        })
      })
        .then((res) => (res.ok ? safeParseJson(res) : null))
        .then((data) => {
          if (!isMountedRef.current || !data) return;
          if (data?.status === "success" || data?.data || data?.success) {
            const priceData = data.data || data;
            const rawPrice =
              priceData.total_price_ngn ??
              priceData.unit_price_ngn ??
              priceData.amount_ngn ??
              priceData.price_ngn ??
              null;
            setCalculatedPriceNGN(
              rawPrice !== null && rawPrice !== undefined
                ? Number(rawPrice) * feeMultiplier
                : null
            );
          }
        })
        .catch((err) => {
          if (err?.name !== "AbortError") {
            console.error("Calculation error:", err);
          }
        })
        .finally(() => {
          if (isMountedRef.current) {
            setIsCalculating(false);
          }
        });
    }, 350);

    return () => {
      controller.abort();
      if (calcTimeoutRef.current) clearTimeout(calcTimeoutRef.current);
    };
  }, [customAmount, selectedProduct, ngnRate, feeMultiplier]);

  const filteredBuyProducts = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    if (!q) return giftProducts;
    return giftProducts.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q)
    );
  }, [giftProducts, cardSearch]);

  const handleSelectBuyCountry = (country) => {
    setSelectedCountryCode(country.code);
    setSelectedProduct(null);
    setCustomAmount("");
    setCalculatedPriceNGN(null);
    setCardSearch("");
    setPurchaseSuccess(false);
    setRevealedCode(null);
    setSettledPriceSummary(null);
    setIsCountryOpen(false);
    setIsCardOpen(false);
    setIsAmountOpen(false);
    setIsCurrencyDropdownOpen(false);
  };

  const handleSelectBuyProduct = (product) => {
    setSelectedProduct(product);
    setPurchaseSuccess(false);
    setRevealedCode(null);
    setSettledPriceSummary(null);
    setIsCardOpen(false);
    setIsAmountOpen(false);
    setIsCurrencyDropdownOpen(false);
    if (
      Array.isArray(product.fixedDenominations) &&
      product.fixedDenominations.length > 0
    ) {
      setCustomAmount("");
    } else if (buyConfig.allowCustomAmount !== false) {
      setCustomAmount(String(product.min || 10));
    } else {
      setCustomAmount("");
    }
  };

  const handleToggleHistory = () => {
    const nextOpen = !isHistoryOpen;
    setIsHistoryOpen(nextOpen);
    if (nextOpen && !isGuest) {
      const activeUserId = userId || readStoredUserId(currentUser);
      if (activeUserId) {
        fetchGiftCardBuyHistory(activeUserId);
      }
    }
  };

  const handleRefreshHistory = (e) => {
    e.stopPropagation();
    if (isGuest || isLoadingHistory) return;
    const activeUserId = userId || readStoredUserId(currentUser);
    if (activeUserId) {
      lastUserSyncRef.current = Date.now();
      fetchGiftCardBuyHistory(activeUserId);
    }
  };

  // Editable Premium Buy Configurator Actions
  const openEditorModal = () => {
    const fresh = readGiftCardBuyConfig();
    setDraftConfig(normalizeGiftCardBuyConfig({ ...buyConfig, ...fresh }));
    setEditorStatusMsg("");
    setIsEditorOpen(true);
  };

  const handleAddDraftCountry = () => {
    const code = newCountryCode.trim().toUpperCase();
    const name = newCountryName.trim();
    if (!code || !name) {
      setEditorStatusMsg("Enter both a country code (e.g. AE) and name.");
      return;
    }
    setDraftConfig((prev) => ({
      ...prev,
      countries: [
        ...prev.countries.filter((c) => c.code !== code),
        {
          code,
          name,
          flag: newCountryFlag.trim() || "🌍",
          defaultCurrency: (newCountryCurr || "USD").toUpperCase(),
          enabled: true
        }
      ]
    }));
    setNewCountryCode("");
    setNewCountryName("");
    setEditorStatusMsg(`Added country ${name} (${code}) to dropdown.`);
  };

  const handleAddDraftCustomCard = () => {
    if (!newCardName.trim()) {
      setEditorStatusMsg("Enter a gift card name to add to the dropdown.");
      return;
    }
    const fixedNums = String(newCardFixedList || "")
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const created = {
      id: `custom_gc_${Date.now()}`,
      name: newCardName.trim(),
      brand: (newCardBrand || newCardName).trim(),
      category: "Custom",
      countryCode: (newCardCountry || "US").toUpperCase(),
      logo: newCardEmoji.trim() || "🎁",
      currency: (newCardCurr || "USD").toUpperCase(),
      min: Math.max(1, Number(newCardMin) || 10),
      max: Math.max(1, Number(newCardMax) || 500),
      fixedDenominations: fixedNums,
      desc:
        newCardDesc.trim() ||
        `Custom gift card option for ${newCardName.trim()}.`,
      isCustom: true
    };

    setDraftConfig((prev) => ({
      ...prev,
      customProducts: [created, ...(prev.customProducts || [])]
    }));
    setNewCardName("");
    setNewCardBrand("");
    setNewCardDesc("");
    setEditorStatusMsg(
      `Added "${created.name}" to ${created.countryCode} gift card dropdown.`
    );
  };

  const handleSaveBuyConfig = async (e) => {
    e.preventDefault();
    const saved = saveGiftCardBuyConfig(draftConfig);
    setBuyConfig(saved);

    setCurrentCurrency((prevCurr) =>
      saved.currencies[prevCurr] ? prevCurr : "NGN"
    );

    try {
      await fetch(`${API_BASE}/api/gift-cards/buy-config`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: saved })
      });
    } catch {
      // Saved locally and broadcast immediately
    }

    if (!isMountedRef.current) return;
    setEditorStatusMsg("Saved and reflected live on the Gift Card Buy page.");
    if (closeEditorTimerRef.current) clearTimeout(closeEditorTimerRef.current);
    closeEditorTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setIsEditorOpen(false);
    }, 350);
  };

  const handleResetBuyConfig = () => {
    const reset = saveGiftCardBuyConfig(DEFAULT_BUY_CONFIG);
    setDraftConfig(reset);
    setBuyConfig(reset);
    setCurrentCurrency("NGN");
    setEditorStatusMsg(
      "Reset dropdowns, rates, and buy page details to defaults."
    );
  };

  const handlePurchase = async () => {
    if (isGuest || !userId) {
      triggerAuthPrompt(
        selectedProduct ? `Buy ${selectedProduct.name}` : "Buy Gift Card"
      );
      return;
    }
    if (!selectedProduct || !customAmount || Number(customAmount) <= 0) return;

    const faceVal = Number(customAmount);
    if (
      !Number.isFinite(faceVal) ||
      faceVal <= 0 ||
      faceVal < (selectedProduct.min ?? 0) ||
      faceVal > (selectedProduct.max ?? Infinity)
    ) {
      alert(
        `Enter an amount between ${selectedProduct.currency} ${selectedProduct.min} and ${selectedProduct.max}.`
      );
      return;
    }

    setIsPurchasing(true);

    const idempotencyKey =
      "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });

    const finalPriceNgn =
      calculatedPriceNGN !== null &&
      calculatedPriceNGN !== undefined &&
      Number(calculatedPriceNGN) > 0
        ? Number(calculatedPriceNGN)
        : faceVal * ngnRate * feeMultiplier;

    try {
      const response = await fetch(`${API_BASE}/api/gift-cards/buy`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify({
          userId: Number(userId) || userId,
          product_id: selectedProduct.id,
          productName: selectedProduct.name,
          country_code: selectedProduct.countryCode || selectedCountryCode,
          amount: faceVal,
          quantity: 1,
          expected_amount_ngn: finalPriceNgn,
          recipientEmail: recipientEmail.trim() || undefined
        })
      });

      const result = await safeParseJson(response);
      if (!isMountedRef.current) return;

      if (response.ok && result?.success) {
        const nextBal =
          result.newBalance !== undefined
            ? Number(result.newBalance) || 0
            : Math.max(
                0,
                Number(userBalance || 0) -
                  Number(result.priceNgn || finalPriceNgn)
              );

        const settledNgn = Number(result.priceNgn ?? finalPriceNgn);
        const issuedCode = extractCodeFromResult(result);
        const claimUrl = extractClaimUrlFromResult(
          result,
          selectedProduct.desc
        );
        const txRef = result.reference || `GC-${Date.now()}`;
        const orderStatus = String(result.status || "SUCCESS").toUpperCase();
        const nowIso =
          result.transaction?.created_at || new Date().toISOString();

        const newPriceRecord = normalizeGiftCardBuyTx({
          id: `gc-price-${result.orderId || Date.now()}`,
          reference: txRef,
          type: "gift_card_purchase",
          amount: settledNgn,
          currency: "NGN",
          status: orderStatus,
          created_at: nowIso,
          metadata: {
            serviceType: "gift_card",
            tradeType: "buy",
            sellOrder: false,
            productId: selectedProduct.id,
            productName: selectedProduct.name,
            brandName: selectedProduct.brand,
            countryName:
              selectedProduct.countryName || selectedCountry?.name || "",
            faceAmount: faceVal,
            currency: selectedProduct.currency || "USD",
            priceNgn: settledNgn,
            giftCode: issuedCode,
            claimUrl: claimUrl || null,
            recipientEmail: recipientEmail.trim() || null
          }
        });

        setUserBalance(nextBal);
        setSettledPriceSummary(newPriceRecord);
        setBuyHistory((prev) => [
          newPriceRecord,
          ...prev.filter((item) => item.reference !== newPriceRecord.reference)
        ]);
        setPurchaseSuccess(true);
        setRevealedCode(issuedCode);

        if (typeof onWalletSync === "function") {
          onWalletSync(nextBal);
        }

        syncWalletCacheAndEvent(
          nextBal,
          result.transaction || {
            id: txRef,
            reference: txRef,
            type: "gift_card_purchase",
            amount: settledNgn,
            currency: "NGN",
            status: orderStatus,
            metadata: {
              serviceType: "gift_card",
              tradeType: "buy",
              sellOrder: false,
              productId: selectedProduct.id,
              productName: selectedProduct.name,
              brandName: selectedProduct.brand,
              countryName:
                selectedProduct.countryName || selectedCountry?.name || "",
              faceAmount: faceVal,
              currency: selectedProduct.currency || "USD",
              priceNgn: settledNgn,
              giftCode: issuedCode,
              claimUrl: claimUrl || null
            },
            created_at: nowIso
          },
          ngnRate
        );

        lastUserSyncRef.current = Date.now();
        await Promise.all([
          fetchUserBalance(userId),
          fetchGiftCardBuyHistory(userId)
        ]);
      } else {
        alert(result?.message || "Gift card purchase submission failed.");
      }
    } catch (err) {
      console.error("Purchase error:", err);
      if (isMountedRef.current) {
        alert("Network error connecting to payment gateway.");
      }
    } finally {
      if (isMountedRef.current) {
        setIsPurchasing(false);
      }
    }
  };

  const handleDownloadGiftCardInvoice = (record) => {
    if (isGuest) {
      triggerAuthPrompt("Download Gift Card Invoice");
      return;
    }
    if (!record) return;
    const refCode = String(
      record.reference || record.id || `GC-INV-${Date.now()}`
    );
    const safeFilenameRef = refCode.replace(/[^a-zA-Z0-9_-]/g, "_");
    const productTitle =
      record.productName || record.name || "Digital Gift Card";
    const settledAmountFormatted = formatFromNGN(
      record.priceNGN ?? record.amountNGN ?? 0
    );
    const faceValueText = record.faceAmount
      ? `${record.currency || "USD"} ${Number(
          record.faceAmount
        ).toLocaleString()}`
      : "N/A";
    const dateText =
      record.dateTime || record.date || new Date().toLocaleString();
    const statusText = String(record.status || "SUCCESS").toUpperCase();
    const voucherCode =
      record.giftCode || record.code || "Pending Gateway Code";
    const claimLinkRow = record.claimUrl
      ? `<tr><td class="meta-key">Claim / Redeem Link</td><td class="meta-val mono"><a href="${escapeHtml(
          record.claimUrl
        )}" target="_blank" rel="noopener noreferrer">${escapeHtml(
          record.claimUrl
        )}</a></td></tr>`
      : "";

    const invoiceHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CardNEXT Gift Card Invoice - ${escapeHtml(refCode)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f5f3ef; color: #3d1f10; padding: 32px 16px; }
    .invoice-shell { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #cbb499; border-radius: 20px; overflow: hidden; box-shadow: 0 20px 50px rgba(61, 31, 16, 0.12); }
    .invoice-header { background: linear-gradient(145deg, #19110d 0%, #3d1f10 60%, #713b17 100%); color: #ffffff; padding: 28px 32px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .brand-mark { font-size: 20px; font-weight: 900; letter-spacing: -0.5px; color: #f3c77c; }
    .brand-sub { font-size: 11px; color: #e6d6c3; margin-top: 4px; }
    .invoice-tag { text-align: right; }
    .invoice-tag span { display: inline-block; padding: 4px 10px; border-radius: 999px; background: rgba(243, 199, 124, 0.18); border: 1px solid rgba(243, 199, 124, 0.35); color: #f3c77c; font-size: 10px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; }
    .invoice-tag p { font-size: 11px; color: #e6d6c3; margin-top: 8px; font-family: monospace; }
    .invoice-body { padding: 28px 32px; }
    .amount-banner { background: #faf7f2; border: 1px solid #dfd0bc; border-radius: 14px; padding: 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; color: #713b17; }
    .amount-value { font-size: 32px; font-weight: 950; margin-top: 6px; color: #3d1f10; }
    .status-pill { display: inline-block; margin-top: 8px; padding: 4px 12px; border-radius: 999px; background: #e8dccb; color: #3d1f10; font-size: 11px; font-weight: 900; }
    .meta-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .meta-table tr { border-bottom: 1px solid #f0ece6; }
    .meta-table tr:last-child { border-bottom: 0; }
    .meta-table td { padding: 12px 4px; vertical-align: top; }
    .meta-key { color: #713b17; font-weight: 750; width: 38%; }
    .meta-val { color: #3d1f10; font-weight: 850; text-align: right; word-break: break-all; }
    .meta-val a { color: #713b17; }
    .mono { font-family: monospace; font-size: 12px; }
    .invoice-footer { background: #faf7f2; border-top: 1px solid #dfd0bc; padding: 18px 32px; display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 11px; color: #713b17; font-weight: 700; }
    .print-btn { background: #713b17; color: #ffffff; border: 0; border-radius: 8px; padding: 8px 14px; font-size: 11px; font-weight: 800; cursor: pointer; }
  </style>
</head>
<body>
  <div class="invoice-shell">
    <div class="invoice-header">
      <div>
        <div class="brand-mark">CardNEXT INVOICE</div>
        <div class="brand-sub">Official Gift Card Purchase &amp; Receipt</div>
      </div>
      <div class="invoice-tag">
        <span>Gift Card Receipt</span>
        <p>${escapeHtml(refCode)}</p>
      </div>
    </div>
    <div class="invoice-body">
      <div class="amount-banner">
        <div class="amount-label">Amount (${escapeHtml(currentCurrency)})</div>
        <div class="amount-value">${escapeHtml(settledAmountFormatted)}</div>
        <div class="status-pill">${escapeHtml(statusText)}</div>
      </div>
      <table class="meta-table">
        <tr><td class="meta-key">Gift Card Product</td><td class="meta-val">${escapeHtml(productTitle)}</td></tr>
        <tr><td class="meta-key">Denomination</td><td class="meta-val mono">${escapeHtml(faceValueText)}</td></tr>
        <tr><td class="meta-key">Code / Reference</td><td class="meta-val mono">${escapeHtml(voucherCode)}</td></tr>
        ${claimLinkRow}
        <tr><td class="meta-key">Reference ID</td><td class="meta-val mono">${escapeHtml(refCode)}</td></tr>
        <tr><td class="meta-key">Date &amp; Time</td><td class="meta-val">${escapeHtml(dateText)}</td></tr>
      </table>
    </div>
    <div class="invoice-footer">
      <span>Generated by CardNEXT · support@cardnext.ng</span>
      <button type="button" class="print-btn" onclick="window.print()">Print / Save PDF</button>
    </div>
  </div>
</body>
</html>`;

    try {
      const blob = new Blob([invoiceHtml], {
        type: "text/html;charset=utf-8"
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `CardNEXT-GiftCard-Invoice-${safeFilenameRef}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("Failed to download gift card invoice:", err);
    }
  };

  const resetBuyAfterClose = () => {
    setPurchaseSuccess(false);
    setRevealedCode(null);
    setSettledPriceSummary(null);
    setRecipientEmail("");
  };

  const displayedBalance = isGuest ? 0 : userBalance;

  const numericBuyAmount = Number(customAmount || 0);
  const estimatedBuyNGN =
    calculatedPriceNGN !== null &&
    calculatedPriceNGN !== undefined &&
    Number(calculatedPriceNGN) > 0
      ? Number(calculatedPriceNGN)
      : numericBuyAmount * ngnRate * feeMultiplier;

  const hasFixedDenoms =
    Array.isArray(selectedProduct?.fixedDenominations) &&
    selectedProduct.fixedDenominations.length > 0;

  const isBuyReady =
    Boolean(selectedProduct) &&
    numericBuyAmount > 0 &&
    numericBuyAmount >= (selectedProduct?.min ?? 0) &&
    numericBuyAmount <= (selectedProduct?.max ?? Infinity);

  const activeCurrObj =
    activeCurrencies[currentCurrency] || DEFAULT_CURRENCIES.NGN;

  return (
    <div className="gc-compact-page gc-enter-stagger">
      {/* Neat Responsive Top Status Bar */}
      <div
        className="gc-top-bar gc-delay-1"
        style={{ zIndex: isCurrencyDropdownOpen ? 500 : 30 }}
      >
        <div className="gc-status-bar">
          <div
            className="gc-curr-wrap"
            ref={currencyDropdownRef}
            style={{ zIndex: isCurrencyDropdownOpen ? 520 : 35 }}
          >
            <button
              type="button"
              className={`gc-pill curr-btn ${
                isCurrencyDropdownOpen ? "open" : ""
              }`}
              onClick={() => {
                setIsCurrencyDropdownOpen((v) => !v);
                setIsCountryOpen(false);
                setIsCardOpen(false);
                setIsAmountOpen(false);
              }}
              aria-label="Select display currency"
            >
              <span className="gc-pill-icon">
                <Coins size={13} />
              </span>
              <span className="gc-pill-label">{activeCurrObj.label}</span>
              <ChevronDown
                size={13}
                className={`gc-pill-caret ${
                  isCurrencyDropdownOpen ? "rot-180" : ""
                }`}
              />
            </button>

            {isCurrencyDropdownOpen && (
              <div className="gc-dd-menu right-align top-layer gcs-delay-pop">
                <div className="gc-dd-title">Display Currency</div>
                {Object.keys(activeCurrencies).map((curr) => {
                  const active = currentCurrency === curr;
                  return (
                    <button
                      key={curr}
                      type="button"
                      className={`gc-dd-opt ${active ? "active" : ""}`}
                      onClick={() => {
                        setCurrentCurrency(curr);
                        setIsCurrencyDropdownOpen(false);
                      }}
                    >
                      <span>
                        {activeCurrencies[curr].symbol} · {curr}
                      </span>
                      <span className="gc-dd-meta-right">
                        <small>{activeCurrencies[curr].name}</small>
                        {active && <Check size={13} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="gc-pill wallet">
            <span className="gc-pill-icon wallet-ic">
              <Wallet size={13} />
            </span>
            <span className="gc-wallet-copy">
              <span className="gc-wallet-prefix">
                {isGuest ? "Preview:" : "Wallet:"}
              </span>
              <strong className="tabular-nums">
                {formatFromNGN(displayedBalance)}
              </strong>
            </span>
          </div>

          {allowUserConfigEdit && (
            <button
              type="button"
              className="gc-edit-trigger"
              onClick={openEditorModal}
              title="Edit dropdowns, rates, and buy page details"
            >
              <SlidersHorizontal size={12} />
              <span>Customize</span>
            </button>
          )}
        </div>
      </div>

      {/* Step-by-Step Dropdown Flow */}
      <div className="gc-flow-col gc-centered-flow">
        {/* 1. Select Country * */}
        <section
          className="card gc-step-box gc-delay-2"
          ref={countryRef}
          style={{ zIndex: isCountryOpen ? 420 : 20 }}
        >
          <div className="gc-step-header">
            <span className="gc-step-num">01</span>
            <label className="gc-step-title">
              Select Country <span>*</span>
            </label>
          </div>

          <div className="gc-dd-wrap">
            <button
              type="button"
              className={`gc-dd-trigger ${isCountryOpen ? "open" : ""} ${
                selectedCountry ? "filled" : ""
              }`}
              onClick={() => {
                setIsCountryOpen((v) => !v);
                setIsCardOpen(false);
                setIsAmountOpen(false);
                setIsCurrencyDropdownOpen(false);
              }}
            >
              {selectedCountry ? (
                <span className="gc-dd-selected">
                  <span className="gc-dd-flag">{selectedCountry.flag}</span>
                  <strong>{selectedCountry.name}</strong>
                  <small>{selectedCountry.defaultCurrency}</small>
                </span>
              ) : (
                <span className="gc-dd-placeholder">
                  Choose card country...
                </span>
              )}
              <ChevronDown
                size={15}
                className={`gc-dd-caret ${isCountryOpen ? "rot-180" : ""}`}
              />
            </button>

            {isCountryOpen && (
              <div className="gc-dd-menu gcs-delay-pop">
                {activeCountries.map((country, idx) => {
                  const isSel = selectedCountryCode === country.code;
                  return (
                    <button
                      key={country.code}
                      type="button"
                      style={{ animationDelay: `${idx * 25}ms` }}
                      className={`gc-dd-opt gcs-item-stagger ${
                        isSel ? "active" : ""
                      }`}
                      onClick={() => handleSelectBuyCountry(country)}
                    >
                      <span className="gc-dd-row-left">
                        <span className="gc-dd-flag">{country.flag}</span>
                        <strong>{country.name}</strong>
                      </span>
                      <span className="gc-dd-meta-right">
                        {country.defaultCurrency}
                        {isSel && <Check size={13} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 2. Select Gift Card * */}
        <section
          className="card gc-step-box gc-delay-3"
          ref={cardRef}
          style={{ zIndex: isCardOpen ? 410 : 15 }}
        >
          <div className="gc-step-header">
            <span className="gc-step-num">02</span>
            <label className="gc-step-title">
              Select Gift Card <span>*</span>
            </label>
          </div>

          <div className="gc-dd-wrap">
            <button
              type="button"
              disabled={!selectedCountryCode}
              className={`gc-dd-trigger ${isCardOpen ? "open" : ""} ${
                selectedProduct ? "filled" : ""
              } ${!selectedCountryCode ? "disabled" : ""}`}
              onClick={() => {
                if (!selectedCountryCode) return;
                setIsCardOpen((v) => !v);
                setIsCountryOpen(false);
                setIsAmountOpen(false);
                setIsCurrencyDropdownOpen(false);
              }}
            >
              {!selectedCountryCode ? (
                <span className="gc-dd-placeholder">
                  Select a country first...
                </span>
              ) : isLoadingProducts && giftProducts.length === 0 ? (
                <span className="gc-dd-placeholder">
                  <Loader2 size={13} className="spinning-loader" /> Loading gift
                  cards...
                </span>
              ) : selectedProduct ? (
                <span className="gc-dd-selected">
                  {typeof selectedProduct.logo === "string" &&
                  selectedProduct.logo.startsWith("http") ? (
                    <img
                      src={selectedProduct.logo}
                      alt={selectedProduct.brand}
                      className="gc-dd-thumb"
                    />
                  ) : (
                    <span className="gc-dd-emoji">{selectedProduct.logo}</span>
                  )}
                  <strong>{selectedProduct.name}</strong>
                  <small>
                    {selectedProduct.currency} {selectedProduct.min}–
                    {selectedProduct.max}
                  </small>
                </span>
              ) : (
                <span className="gc-dd-placeholder">
                  {filteredBuyProducts.length > 0
                    ? "Search and select a gift card..."
                    : "No gift cards available"}
                </span>
              )}
              <ChevronDown
                size={15}
                className={`gc-dd-caret ${isCardOpen ? "rot-180" : ""}`}
              />
            </button>

            {isCardOpen && selectedCountryCode && (
              <div className="gc-dd-menu gcs-delay-pop">
                <div className="gc-dd-search">
                  <Search size={13} />
                  <input
                    type="text"
                    placeholder="Type brand name..."
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    autoFocus
                  />
                </div>

                <div className="gc-dd-scroll">
                  {apiError && filteredBuyProducts.length === 0 ? (
                    <div className="gc-dd-empty err">
                      <AlertCircle size={13} /> <span>{apiError}</span>
                    </div>
                  ) : filteredBuyProducts.length > 0 ? (
                    filteredBuyProducts.map((item, idx) => {
                      const isSel = selectedProduct?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          style={{
                            animationDelay: `${Math.min(idx, 12) * 22}ms`
                          }}
                          className={`gc-dd-opt gcs-item-stagger ${
                            isSel ? "active" : ""
                          }`}
                          onClick={() => handleSelectBuyProduct(item)}
                        >
                          <span className="gc-dd-row-left">
                            {typeof item.logo === "string" &&
                            item.logo.startsWith("http") ? (
                              <img
                                src={item.logo}
                                alt={item.brand}
                                className="gc-dd-thumb"
                              />
                            ) : (
                              <span className="gc-dd-emoji">{item.logo}</span>
                            )}
                            <strong>{item.name}</strong>
                          </span>
                          <span className="gc-dd-meta-right">
                            {item.currency} {item.min}–{item.max}
                            {isSel && <Check size={13} />}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <div className="gc-dd-empty">No matching gift cards</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 3. Purchase Details */}
        {selectedCountry && selectedProduct && (
          <section
            className="card gc-step-box gcs-reveal-delayed"
            style={{ zIndex: 10 }}
          >
            <div className="gc-step-header">
              <span className="gc-step-num">03</span>
              <label className="gc-step-title">Purchase Details</label>
              <span className="gc-promo-tag">{buyConfig.promoBadge}</span>
            </div>

            {!isGuest && purchaseSuccess ? (
              <div className="gc-success-compact gcs-delay-pop">
                <div className="gc-success-badge">
                  <Check size={18} />
                </div>
                <h4>
                  {settledPriceSummary?.status === "PENDING"
                    ? "Order Processing"
                    : "Gift Card Issued!"}
                </h4>
                <p>
                  Settled:{" "}
                  <b>
                    {settledPriceSummary
                      ? formatFromNGN(settledPriceSummary.priceNGN)
                      : formatFromNGN(estimatedBuyNGN)}
                  </b>
                </p>

                <div className="gc-code-banner">
                  <code>{revealedCode}</code>
                  <button
                    type="button"
                    className="gc-copy-chip"
                    onClick={() => copyVoucherCode(revealedCode, "buy-success")}
                  >
                    {copiedCodeKey === "buy-success" ? (
                      <Check size={11} />
                    ) : (
                      <Copy size={11} />
                    )}
                    <span>
                      {copiedCodeKey === "buy-success" ? "Copied" : "Copy"}
                    </span>
                  </button>
                </div>

                {settledPriceSummary?.claimUrl && (
                  <a
                    href={settledPriceSummary.claimUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gc-claim-anchor"
                  >
                    <ExternalLink size={11} /> <span>Claim / Redeem Link</span>
                  </a>
                )}

                <div className="gc-success-actions">
                  {settledPriceSummary && (
                    <button
                      type="button"
                      className="gc-ghost-btn"
                      onClick={() =>
                        handleDownloadGiftCardInvoice(settledPriceSummary)
                      }
                    >
                      <Download size={12} /> <span>Invoice</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="gc-submit-compact"
                    onClick={resetBuyAfterClose}
                  >
                    Buy Another
                  </button>
                </div>
              </div>
            ) : (
              <div className="gc-details-body">
                <div
                  className="gc-field-block gcs-stagger-a"
                  ref={amountRef}
                  style={{ zIndex: isAmountOpen ? 405 : 12 }}
                >
                  <label className="gc-sub-label">
                    Amount ({selectedProduct.currency}) <span>*</span>
                  </label>

                  {hasFixedDenoms || buyConfig.allowCustomAmount === false ? (
                    <div className="gc-dd-wrap">
                      <button
                        type="button"
                        className={`gc-dd-trigger ${isAmountOpen ? "open" : ""} ${
                          customAmount ? "filled" : ""
                        }`}
                        onClick={() => {
                          setIsAmountOpen((v) => !v);
                          setIsCountryOpen(false);
                          setIsCardOpen(false);
                          setIsCurrencyDropdownOpen(false);
                        }}
                      >
                        {customAmount ? (
                          <span className="gc-dd-selected">
                            <strong>
                              {selectedProduct.currency}{" "}
                              {Number(customAmount).toLocaleString()}
                            </strong>
                          </span>
                        ) : (
                          <span className="gc-dd-placeholder">
                            Select an amount...
                          </span>
                        )}
                        <ChevronDown
                          size={15}
                          className={`gc-dd-caret ${
                            isAmountOpen ? "rot-180" : ""
                          }`}
                        />
                      </button>

                      {isAmountOpen && (
                        <div className="gc-dd-menu gcs-delay-pop">
                          <div className="gc-dd-scroll">
                            {(hasFixedDenoms
                              ? selectedProduct.fixedDenominations
                              : [selectedProduct.min, selectedProduct.max]
                            ).map((amt, idx) => {
                              const isSel = Number(customAmount) === amt;
                              return (
                                <button
                                  key={`${amt}-${idx}`}
                                  type="button"
                                  style={{ animationDelay: `${idx * 24}ms` }}
                                  className={`gc-dd-opt gcs-item-stagger ${
                                    isSel ? "active" : ""
                                  }`}
                                  onClick={() => {
                                    setCustomAmount(String(amt));
                                    setIsAmountOpen(false);
                                  }}
                                >
                                  <strong>
                                    {selectedProduct.currency}{" "}
                                    {amt.toLocaleString()}
                                  </strong>
                                  {isSel && <Check size={13} />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      <small className="gc-helper-txt">
                        Select one of the fixed amounts available (
                        {selectedProduct.currency} {selectedProduct.min} –{" "}
                        {selectedProduct.max}).
                      </small>
                    </div>
                  ) : (
                    <>
                      <div className="gc-amt-input">
                        <span>{selectedProduct.currency}</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder={`${selectedProduct.min} – ${selectedProduct.max}`}
                          value={customAmount}
                          onChange={(e) =>
                            setCustomAmount(
                              e.target.value.replace(/[^\d.]/g, "")
                            )
                          }
                        />
                      </div>
                      <small className="gc-helper-txt">
                        Allowed range: {selectedProduct.currency}{" "}
                        {selectedProduct.min} – {selectedProduct.max}
                      </small>
                    </>
                  )}
                </div>

                {numericBuyAmount > 0 && (
                  <div className="gc-price-strip highlight gcs-stagger-b">
                    <div className="gc-pay-meta">
                      <span>Total Price ({currentCurrency})</span>
                      <small>
                        {buyConfig.deliverySubtitle}
                        {buyConfig.feePercent > 0
                          ? ` · ${buyConfig.feePercent}% fee incl.`
                          : ""}
                      </small>
                    </div>
                    <strong className="tabular-nums">
                      {isCalculating ? (
                        <Loader2 size={14} className="spinning-loader" />
                      ) : (
                        formatFromNGN(estimatedBuyNGN)
                      )}
                    </strong>
                  </div>
                )}

                <div className="gc-field-block gcs-stagger-c">
                  <label className="gc-sub-label">
                    Recipient Email (Optional)
                  </label>
                  <input
                    type="email"
                    className="gc-text-input"
                    placeholder="recipient@example.com"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                  />
                </div>

                <button
                  type="button"
                  className="gc-submit-compact full gcs-stagger-d"
                  disabled={isPurchasing || !isBuyReady}
                  onClick={handlePurchase}
                >
                  {isPurchasing
                    ? "Processing..."
                    : `Pay ${formatFromNGN(estimatedBuyNGN)}`}
                </button>

                <div className="gc-foot-shield">
                  <ShieldCheck size={12} />
                  <span>{buyConfig.shieldText}</span>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Premium Toggleable History Dropdown Section */}
        <section
          className={`card gc-step-box gc-history-box gc-delay-4 ${
            isHistoryOpen ? "expanded" : ""
          }`}
          style={{ zIndex: 5 }}
        >
          <button
            type="button"
            className={`gc-history-toggle ${isHistoryOpen ? "open" : ""}`}
            onClick={handleToggleHistory}
            aria-expanded={isHistoryOpen}
          >
            <span className="gc-history-toggle-left">
              <span className="gc-history-icon-badge">
                <History size={14} />
              </span>
              <span className="gc-history-title-group">
                <strong>Purchase History</strong>
                <small>
                  {isHistoryOpen
                    ? "Hide gift card orders"
                    : "View gift card orders"}
                </small>
              </span>
            </span>

            <span className="gc-history-toggle-right">
              <span className="gc-count-pill tabular-nums">
                {buyHistory.length}
              </span>
              {!isGuest && isHistoryOpen && (
                <span
                  role="button"
                  tabIndex={0}
                  className="gc-refresh-chip"
                  onClick={handleRefreshHistory}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleRefreshHistory(e);
                    }
                  }}
                  title="Refresh purchase history"
                  aria-label="Refresh purchase history"
                >
                  <RefreshCw
                    size={12}
                    className={isLoadingHistory ? "spinning-loader" : ""}
                  />
                </span>
              )}
              <span
                className={`gc-chevron-badge ${isHistoryOpen ? "open" : ""}`}
              >
                <ChevronDown size={15} />
              </span>
            </span>
          </button>

          {isHistoryOpen && (
            <div className="gc-history-drawer gcs-delay-pop">
              {isLoadingHistory && buyHistory.length === 0 ? (
                <div className="gc-dd-empty">
                  <Loader2 size={13} className="spinning-loader" />
                  <span>Loading gift card purchases...</span>
                </div>
              ) : isGuest || buyHistory.length === 0 ? (
                <div className="gc-dd-empty">
                  <span>
                    {isGuest
                      ? "Sign in to view your gift card purchase history."
                      : "No gift card purchase transactions yet."}
                  </span>
                </div>
              ) : (
                <div className="gc-items-stack">
                  {buyHistory.map((item, idx) => {
                    const isPending =
                      String(item.status || "").toUpperCase() === "PENDING";
                    return (
                      <button
                        key={item.id || item.reference || idx}
                        type="button"
                        style={{
                          animationDelay: `${Math.min(idx, 8) * 35}ms`
                        }}
                        className="gc-row-item gcs-item-stagger"
                        onClick={() => setSelectedHistoryItem(item)}
                      >
                        <div className="gc-row-left-group">
                          <span className="gc-q-ico">
                            <Gift size={13} />
                          </span>
                          <div>
                            <strong>
                              {item.productName}
                              {item.faceAmount > 0
                                ? ` · ${
                                    item.currency
                                  } ${item.faceAmount.toLocaleString()}`
                                : ""}
                            </strong>
                            <small>
                              {item.reference} · {item.date || "Recent"}
                            </small>
                          </div>
                        </div>
                        <div className="gc-row-right">
                          <strong className="gc-payout-ok tabular-nums">
                            {formatFromNGN(item.priceNGN)}
                          </strong>
                          <span
                            className={`status-pill ${
                              isPending ? "pending" : "success"
                            }`}
                          >
                            {item.status || "SUCCESS"}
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

      {/* Premium Editable Configurator Modal */}
      {isEditorOpen && allowUserConfigEdit && (
        <div
          className="modal-overlay gcs-delay-pop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsEditorOpen(false);
          }}
        >
          <form
            className="modal gc-premium-modal gcs-modal-pop"
            role="dialog"
            aria-modal="true"
            onSubmit={handleSaveBuyConfig}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span className="modal-kicker">
                  <Sparkles size={10} /> PREMIUM BUY PAGE &amp; DROPDOWN EDITOR
                </span>
                <h2>Customize Gift Card Dropdowns &amp; Details</h2>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setIsEditorOpen(false)}
                aria-label="Close editor"
              >
                <X size={16} />
              </button>
            </div>

            {editorStatusMsg && (
              <div className="gc-editor-banner">{editorStatusMsg}</div>
            )}

            <div className="gc-editor-scroll">
              <div className="gc-editor-section">
                <h3>Page Details, Rates &amp; Fee</h3>
                <div className="gc-editor-grid2">
                  <div>
                    <label className="gc-sub-label">Badge Label</label>
                    <input
                      type="text"
                      className="gc-text-input compact"
                      value={draftConfig.promoBadge}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          promoBadge: e.target.value
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="gc-sub-label">NGN / USD Rate</label>
                    <input
                      type="number"
                      step="0.01"
                      className="gc-text-input compact"
                      value={draftConfig.currencies?.NGN?.rate ?? 1500}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1500);
                        setDraftConfig((p) => ({
                          ...p,
                          currencies: {
                            ...p.currencies,
                            NGN: { ...p.currencies.NGN, rate: val }
                          }
                        }));
                      }}
                    />
                  </div>
                  <div>
                    <label className="gc-sub-label">Delivery Note</label>
                    <input
                      type="text"
                      className="gc-text-input compact"
                      value={draftConfig.deliverySubtitle}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          deliverySubtitle: e.target.value
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="gc-sub-label">Markup / Fee (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      className="gc-text-input compact"
                      value={draftConfig.feePercent}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          feePercent: Math.max(0, Number(e.target.value) || 0)
                        }))
                      }
                    />
                  </div>
                </div>

                <div style={{ marginTop: 8 }}>
                  <label className="gc-sub-label">Footer Assurance Copy</label>
                  <input
                    type="text"
                    className="gc-text-input compact"
                    value={draftConfig.shieldText}
                    onChange={(e) =>
                      setDraftConfig((p) => ({
                        ...p,
                        shieldText: e.target.value
                      }))
                    }
                  />
                </div>

                <label className="gc-check-inline" style={{ marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={draftConfig.allowCustomAmount !== false}
                    onChange={(e) =>
                      setDraftConfig((p) => ({
                        ...p,
                        allowCustomAmount: e.target.checked
                      }))
                    }
                  />
                  <span>
                    Allow custom denomination typing alongside fixed dropdowns
                  </span>
                </label>
              </div>

              <div className="gc-editor-section">
                <h3>Country Dropdown Items</h3>
                <div className="gc-chip-list">
                  {(draftConfig.countries || []).map((c) => (
                    <div key={c.code} className="gc-chip-item">
                      <span>
                        {c.flag} <b>{c.name}</b> ({c.code} · {c.defaultCurrency})
                      </span>
                      <button
                        type="button"
                        className="gc-chip-toggle"
                        onClick={() =>
                          setDraftConfig((p) => ({
                            ...p,
                            countries: p.countries.map((item) =>
                              item.code === c.code
                                ? { ...item, enabled: item.enabled === false }
                                : item
                            )
                          }))
                        }
                      >
                        {c.enabled === false ? "Enable" : "Hide"}
                      </button>
                    </div>
                  ))}
                </div>

                <div className="gc-add-inline">
                  <input
                    type="text"
                    placeholder="Flag"
                    style={{ width: 54 }}
                    className="gc-text-input compact"
                    value={newCountryFlag}
                    onChange={(e) => setNewCountryFlag(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Code (AE)"
                    style={{ width: 78 }}
                    className="gc-text-input compact"
                    value={newCountryCode}
                    onChange={(e) => setNewCountryCode(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Country name"
                    style={{ flex: 1 }}
                    className="gc-text-input compact"
                    value={newCountryName}
                    onChange={(e) => setNewCountryName(e.target.value)}
                  />
                  <select
                    className="gc-text-input compact"
                    style={{ width: 84 }}
                    value={newCountryCurr}
                    onChange={(e) => setNewCountryCurr(e.target.value)}
                  >
                    <option value="USD">USD</option>
                    <option value="NGN">NGN</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="CAD">CAD</option>
                  </select>
                  <button
                    type="button"
                    className="gc-ghost-btn compact"
                    onClick={handleAddDraftCountry}
                  >
                    <Plus size={12} /> Add
                  </button>
                </div>
              </div>

              <div className="gc-editor-section">
                <h3>Add Custom Gift Card to Dropdown</h3>
                <div className="gc-editor-grid2">
                  <input
                    type="text"
                    placeholder="Card name (e.g. Apple US)"
                    className="gc-text-input compact"
                    value={newCardName}
                    onChange={(e) => setNewCardName(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Brand (optional)"
                    className="gc-text-input compact"
                    value={newCardBrand}
                    onChange={(e) => setNewCardBrand(e.target.value)}
                  />
                  <select
                    className="gc-text-input compact"
                    value={newCardCountry}
                    onChange={(e) => setNewCardCountry(e.target.value)}
                  >
                    {(draftConfig.countries || []).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Fixed amounts (25, 50, 100)"
                    className="gc-text-input compact"
                    value={newCardFixedList}
                    onChange={(e) => setNewCardFixedList(e.target.value)}
                  />
                  <input
                    type="number"
                    placeholder="Min"
                    className="gc-text-input compact"
                    value={newCardMin}
                    onChange={(e) => setNewCardMin(e.target.value)}
                  />
                  <input
                    type="number"
                    placeholder="Max"
                    className="gc-text-input compact"
                    value={newCardMax}
                    onChange={(e) => setNewCardMax(e.target.value)}
                  />
                </div>
                <div className="gc-add-inline" style={{ marginTop: 6 }}>
                  <input
                    type="text"
                    placeholder="Icon"
                    style={{ width: 54 }}
                    className="gc-text-input compact"
                    value={newCardEmoji}
                    onChange={(e) => setNewCardEmoji(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Short card note (optional)"
                    style={{ flex: 1 }}
                    className="gc-text-input compact"
                    value={newCardDesc}
                    onChange={(e) => setNewCardDesc(e.target.value)}
                  />
                  <button
                    type="button"
                    className="gc-ghost-btn compact"
                    onClick={handleAddDraftCustomCard}
                  >
                    <Plus size={12} /> Add Card
                  </button>
                </div>

                {(draftConfig.customProducts || []).length > 0 && (
                  <div className="gc-chip-list" style={{ marginTop: 8 }}>
                    {draftConfig.customProducts.map((cp) => (
                      <div key={cp.id} className="gc-chip-item">
                        <span>
                          {cp.logo} <b>{cp.name}</b> ({cp.countryCode} ·{" "}
                          {cp.currency} {cp.min}–{cp.max})
                        </span>
                        <button
                          type="button"
                          className="gc-icon-del"
                          onClick={() =>
                            setDraftConfig((p) => ({
                              ...p,
                              customProducts: p.customProducts.filter(
                                (item) => item.id !== cp.id
                              )
                            }))
                          }
                          aria-label={`Remove ${cp.name}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="gc-modal-actions">
              <button
                type="button"
                className="gc-ghost-btn"
                onClick={handleResetBuyConfig}
              >
                <RotateCcw size={12} /> Reset
              </button>
              <button type="submit" className="gc-submit-compact">
                <Check size={13} /> Save &amp; Apply Live
              </button>
            </div>
          </form>
        </div>
      )}

      {/* History Receipt Modal */}
      {selectedHistoryItem && (
        <div
          className="modal-overlay gcs-delay-pop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedHistoryItem(null);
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
                <span className="modal-kicker">GIFT CARD ORDER</span>
                <h2>
                  {selectedHistoryItem.reference || selectedHistoryItem.id}
                </h2>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setSelectedHistoryItem(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="gc-modal-kv">
              <div>
                <span>Product</span>
                <strong>{selectedHistoryItem.productName}</strong>
              </div>
              {selectedHistoryItem.faceAmount > 0 && (
                <div>
                  <span>Denomination</span>
                  <strong>
                    {selectedHistoryItem.currency}{" "}
                    {selectedHistoryItem.faceAmount.toLocaleString()}
                  </strong>
                </div>
              )}
              <div>
                <span>Code</span>
                <strong className="gc-code-inline">
                  {selectedHistoryItem.giftCode || "Pending Gateway Code"}
                </strong>
              </div>
              <div>
                <span>Total ({currentCurrency})</span>
                <strong className="gc-brown-val">
                  {formatFromNGN(selectedHistoryItem.priceNGN)}
                </strong>
              </div>
              <div>
                <span>Date</span>
                <strong>
                  {selectedHistoryItem.dateTime || selectedHistoryItem.date}
                </strong>
              </div>
              <div>
                <span>Status</span>
                <strong>{selectedHistoryItem.status || "SUCCESS"}</strong>
              </div>
            </div>

            <div className="gc-modal-actions">
              {selectedHistoryItem.giftCode && (
                <button
                  type="button"
                  className="gc-ghost-btn"
                  onClick={() =>
                    copyVoucherCode(
                      selectedHistoryItem.giftCode,
                      `hist-${selectedHistoryItem.id}`
                    )
                  }
                >
                  {copiedCodeKey === `hist-${selectedHistoryItem.id}` ? (
                    <Check size={12} />
                  ) : (
                    <Copy size={12} />
                  )}
                  <span>
                    {copiedCodeKey === `hist-${selectedHistoryItem.id}`
                      ? "Copied"
                      : "Copy Code"}
                  </span>
                </button>
              )}
              <button
                type="button"
                className="gc-submit-compact"
                onClick={() =>
                  handleDownloadGiftCardInvoice(selectedHistoryItem)
                }
              >
                <Download size={12} />
                <span>Download Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showScrollTop && (
        <button
          type="button"
          className="gc-scroll-btn gcs-delay-pop"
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
        .gcs-stagger-d { opacity: 0; animation: gcsRise 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.31s forwards; }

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

        .gc-compact-page {
          display: flex;
          flex-direction: column;
          gap: 12px;
          width: 100%;
          max-width: 100%;
          color: #3d1f10;
        }

        .gc-compact-page input,
        .gc-compact-page textarea,
        .gc-compact-page select {
          font-size: 16px;
        }

        .gc-top-bar {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
        }

        .gc-status-bar {
          width: 100%;
          max-width: 540px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 7px 9px;
          border-radius: 14px;
          background: linear-gradient(180deg, #fdfbf8 0%, #f6efe4 100%);
          border: 1.5px solid #d5c1a8;
          box-shadow: 0 6px 20px rgba(61, 31, 16, 0.06);
        }

        .gc-curr-wrap {
          position: relative;
          flex-shrink: 0;
        }

        .gc-pill {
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

        .gc-pill.curr-btn:hover,
        .gc-pill.curr-btn.open {
          border-color: #3d1f10;
          background: #faf7f2;
          transform: translateY(-1px);
        }

        .gc-pill.curr-btn.open {
          box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.12);
        }

        .gc-pill.wallet {
          flex: 1;
          min-width: 0;
          justify-content: flex-end;
          background: linear-gradient(135deg, #2b150b 0%, #713b17 100%);
          border-color: #3d1f10;
          color: #fff4e4;
          padding: 0 13px;
        }

        .gc-edit-trigger {
          height: 36px;
          padding: 0 10px;
          border-radius: 10px;
          background: #f5ece0;
          border: 1.5px solid #cbb499;
          color: #3d1f10;
          font-size: 11px;
          font-weight: 900;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-shrink: 0;
          white-space: nowrap;
          transition: all 0.16s ease;
        }

        .gc-edit-trigger:hover {
          background: #3d1f10;
          border-color: #3d1f10;
          color: #f3c77c;
        }

        .gc-pill-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #713b17;
          flex-shrink: 0;
        }

        .gc-pill-icon.wallet-ic {
          color: #f3c77c;
        }

        .gc-pill-label {
          font-weight: 900;
          color: #3d1f10;
        }

        .gc-pill-caret {
          color: #3d1f10;
          flex-shrink: 0;
          transition: transform 0.2s ease;
        }

        .gc-wallet-copy {
          display: inline-flex;
          align-items: baseline;
          justify-content: flex-end;
          gap: 5px;
          min-width: 0;
          overflow: hidden;
        }

        .gc-wallet-prefix {
          font-size: 10.5px;
          font-weight: 750;
          color: #f3e2c8;
          flex-shrink: 0;
        }

        .gc-pill.wallet strong {
          font-size: 12.5px;
          font-weight: 950;
          color: #f3c77c;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .gc-flow-col { display: flex; flex-direction: column; gap: 11px; }

        .gc-centered-flow {
          width: 100%;
          max-width: 540px;
          margin: 0 auto;
        }

        .gc-step-box {
          padding: 15px 16px !important;
          border-radius: 14px !important;
          border: 1.5px solid #d9c7b0 !important;
          background: linear-gradient(180deg, #ffffff 0%, #fcfaf7 100%) !important;
          box-shadow: 0 8px 24px rgba(61, 31, 16, 0.05) !important;
          overflow: visible !important;
          transition: border-color 0.2s ease, box-shadow 0.2s ease !important;
        }

        .gc-step-box:hover {
          border-color: #8c522b !important;
          box-shadow: 0 10px 28px rgba(61, 31, 16, 0.08) !important;
        }

        .gc-history-box.expanded {
          border-color: #713b17 !important;
          box-shadow: 0 12px 30px rgba(61, 31, 16, 0.09) !important;
        }

        .gc-step-header {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          margin-bottom: 9px;
          flex-wrap: wrap;
        }

        .gc-step-num {
          font-size: 9.5px;
          font-weight: 950;
          color: #3d1f10;
          background: #f2e4d2;
          border: 1px solid #d5b998;
          padding: 2px 7px;
          border-radius: 6px;
          letter-spacing: 0.4px;
        }

        .gc-step-title {
          font-size: 12.5px;
          font-weight: 900;
          color: #3d1f10;
          margin: 0;
        }

        .gc-step-title span { color: #713b17; }

        .gc-promo-tag {
          font-size: 9.5px;
          font-weight: 900;
          padding: 2px 8px;
          border-radius: 999px;
          background: #2b150b;
          color: #f3c77c;
        }

        .gc-dd-wrap { position: relative; width: 100%; }

        .gc-dd-trigger {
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

        .gc-dd-trigger:hover:not(.disabled) {
          border-color: #713b17;
          background: #fff;
          transform: translateY(-1px);
        }

        .gc-dd-trigger.filled {
          background: #fff;
          border-color: #8c522b;
        }

        .gc-dd-trigger.open {
          border-color: #3d1f10;
          background: #fff;
          box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.14);
        }

        .gc-dd-trigger.disabled {
          opacity: 0.72;
          cursor: not-allowed;
          background: #f3ede4;
          border-color: #d8c7b2;
        }

        .gc-dd-placeholder {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: #542c13;
          font-weight: 800;
          font-size: 11.5px;
        }

        .gc-dd-selected {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex: 1;
        }

        .gc-dd-selected strong {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 12px;
          font-weight: 900;
          color: #3d1f10;
        }

        .gc-dd-selected small {
          margin-left: auto;
          font-size: 10px;
          font-weight: 850;
          color: #713b17;
          white-space: nowrap;
        }

        .gc-dd-caret {
          color: #3d1f10;
          flex-shrink: 0;
          transition: transform 0.2s ease;
        }

        .gc-dd-menu {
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

        .gc-dd-menu.right-align { left: 0; right: auto; width: 215px; }
        .gc-dd-menu.top-layer { z-index: 900; }

        .gc-dd-title {
          padding: 5px 8px;
          font-size: 9px;
          font-weight: 900;
          text-transform: uppercase;
          color: #713b17;
          border-bottom: 1px solid #efe4d6;
        }

        .gc-dd-search {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 7px 9px;
          margin: 2px;
          border-radius: 8px;
          background: #faf7f2;
          border: 1.5px solid #d5c1a8;
          color: #3d1f10;
        }

        .gc-dd-search input {
          width: 100%;
          border: 0;
          outline: 0;
          background: transparent;
          font-size: 16px;
          font-weight: 800;
          color: #3d1f10;
        }

        .gc-dd-search input::placeholder {
          color: #8c522b;
          opacity: 0.7;
        }

        .gc-dd-scroll {
          max-height: 220px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .gc-dd-opt {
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

        .gc-dd-opt:hover,
        .gc-dd-opt.active {
          background: #f5ece0;
          color: #3d1f10;
          font-weight: 900;
          transform: translateX(2px);
        }

        .gc-dd-row-left {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex: 1;
        }

        .gc-dd-row-left strong {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 11.5px;
          font-weight: 850;
          color: #3d1f10;
        }

        .gc-dd-meta-right {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 10px;
          font-weight: 850;
          color: #713b17;
          white-space: nowrap;
        }

        .gc-dd-flag { font-size: 14px; line-height: 1; flex-shrink: 0; }
        .gc-dd-emoji { font-size: 14px; line-height: 1; flex-shrink: 0; }
        .gc-dd-thumb { width: 20px; height: 20px; object-fit: contain; border-radius: 5px; flex-shrink: 0; }

        .gc-dd-empty {
          padding: 12px 8px;
          text-align: center;
          font-size: 11px;
          font-weight: 800;
          color: #713b17;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
        }
        .gc-dd-empty.err { color: #991b1b; }

        .gc-details-body { display: flex; flex-direction: column; gap: 11px; }
        .gc-field-block { position: relative; display: flex; flex-direction: column; gap: 5px; }

        .gc-sub-label {
          font-size: 11px;
          font-weight: 900;
          color: #3d1f10;
          display: block;
          margin-bottom: 4px;
        }
        .gc-sub-label span { color: #713b17; }

        .gc-helper-txt {
          margin-top: 4px;
          font-size: 10px;
          font-weight: 750;
          color: #713b17;
          display: block;
        }

        .gc-amt-input {
          display: flex;
          align-items: center;
          gap: 7px;
          height: 44px;
          padding: 0 11px;
          border-radius: 9px;
          background: #faf7f2;
          border: 1.5px solid #cbb499;
          transition: border-color 0.16s ease, background 0.16s ease;
        }

        .gc-amt-input:focus-within {
          border-color: #3d1f10;
          background: #fff;
          box-shadow: 0 0 0 2px rgba(113, 59, 23, 0.12);
        }

        .gc-amt-input span { font-size: 12px; font-weight: 950; color: #3d1f10; }
        .gc-amt-input input {
          flex: 1;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          font-size: 16px;
          font-weight: 900;
          color: #3d1f10;
        }

        .gc-amt-input input::placeholder { color: #8c522b; opacity: 0.65; }

        .gc-text-input {
          width: 100%;
          height: 44px;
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

        .gc-text-input.compact {
          height: 36px;
          font-size: 12px;
          padding: 0 9px;
        }

        .gc-text-input::placeholder { color: #8c522b; opacity: 0.65; }

        .gc-text-input:focus {
          border-color: #3d1f10;
          background: #fff;
          box-shadow: 0 0 0 2px rgba(113, 59, 23, 0.12);
        }

        .gc-price-strip {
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

        .gc-price-strip.highlight {
          background: linear-gradient(135deg, #2b150b 0%, #713b17 100%);
          border-color: #3d1f10;
          color: #fff;
          box-shadow: 0 8px 20px rgba(61, 31, 16, 0.2);
        }

        .gc-pay-meta {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .gc-price-strip.highlight span { color: #fff4e4; font-weight: 850; font-size: 10.5px; }
        .gc-price-strip.highlight small { color: #f3c77c; font-size: 9.5px; font-weight: 750; }
        .gc-price-strip.highlight strong { font-size: 15px; font-weight: 950; color: #f3c77c; white-space: nowrap; }

        .gc-submit-compact {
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
        .gc-submit-compact:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 8px 20px rgba(61, 31, 16, 0.3);
        }
        .gc-submit-compact:active:not(:disabled) { transform: translateY(0); }
        .gc-submit-compact.full { width: 100%; }
        .gc-submit-compact:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }

        .gc-ghost-btn {
          height: 40px;
          padding: 0 13px;
          border-radius: 10px;
          background: #faf7f2;
          border: 1.5px solid #cbb499;
          color: #3d1f10;
          font-size: 11.5px;
          font-weight: 850;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .gc-ghost-btn.compact {
          height: 36px;
          padding: 0 10px;
          font-size: 11px;
          white-space: nowrap;
        }
        .gc-ghost-btn:hover { border-color: #713b17; background: #fff; }

        .gc-foot-shield {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          font-size: 10px;
          font-weight: 800;
          color: #542c13;
        }

        .gc-success-compact { text-align: center; padding: 4px 0; display: flex; flex-direction: column; align-items: center; gap: 8px; }
        .gc-success-badge { width: 38px; height: 38px; border-radius: 50%; background: #3d1f10; color: #f3c77c; display: grid; place-items: center; }
        .gc-success-compact h4 { margin: 0; font-size: 15px; font-weight: 950; color: #3d1f10; }
        .gc-success-compact p { margin: 0; font-size: 11.5px; font-weight: 750; color: #713b17; }
        .gc-success-compact p b { color: #3d1f10; font-weight: 950; }
        .gc-code-banner { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 11px; border-radius: 9px; background: #f5ece0; border: 1.5px dashed #713b17; }
        .gc-code-banner code { font-size: 12.5px; font-weight: 950; color: #3d1f10; word-break: break-all; }
        .gc-copy-chip { display: inline-flex; align-items: center; gap: 3px; padding: 4px 9px; border-radius: 6px; background: #fff; border: 1.5px solid #cbb499; font-size: 10px; font-weight: 900; color: #3d1f10; flex-shrink: 0; }
        .gc-claim-anchor { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 850; color: #713b17; text-decoration: none; }
        .gc-success-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-top: 2px; }

        /* Premium Toggleable History Dropdown */
        .gc-history-toggle {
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

        .gc-history-toggle:hover {
          background: linear-gradient(135deg, #fffdf9 0%, #f6ecde 100%);
          border-color: #713b17;
          transform: translateY(-1px);
          box-shadow: 0 6px 16px rgba(61, 31, 16, 0.08);
        }

        .gc-history-toggle.open {
          background: linear-gradient(135deg, #2b150b 0%, #542c13 55%, #713b17 100%);
          border-color: #3d1f10;
          color: #fff4e4;
          box-shadow: 0 8px 20px rgba(61, 31, 16, 0.18);
        }

        .gc-history-toggle-left {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .gc-history-icon-badge {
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

        .gc-history-toggle.open .gc-history-icon-badge {
          background: rgba(243, 199, 124, 0.18);
          border: 1px solid rgba(243, 199, 124, 0.45);
          color: #f3c77c;
        }

        .gc-history-title-group {
          display: flex;
          flex-direction: column;
          gap: 1px;
          min-width: 0;
        }

        .gc-history-title-group strong {
          font-size: 12px;
          font-weight: 950;
          color: inherit;
          line-height: 1.2;
        }

        .gc-history-title-group small {
          font-size: 10px;
          font-weight: 750;
          color: #713b17;
          line-height: 1.2;
        }

        .gc-history-toggle.open .gc-history-title-group small {
          color: #f3c77c;
        }

        .gc-history-toggle-right {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }

        .gc-count-pill {
          padding: 3px 9px;
          border-radius: 999px;
          background: #f2e4d2;
          border: 1px solid #d5b998;
          color: #3d1f10;
          font-size: 10px;
          font-weight: 950;
        }

        .gc-history-toggle.open .gc-count-pill {
          background: #f3c77c;
          border-color: #f3c77c;
          color: #2b150b;
        }

        .gc-refresh-chip {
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

        .gc-refresh-chip:hover {
          background: rgba(243, 199, 124, 0.25);
          transform: scale(1.04);
        }

        .gc-chevron-badge {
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

        .gc-history-toggle.open .gc-chevron-badge {
          background: rgba(255, 255, 255, 0.14);
          border-color: rgba(243, 199, 124, 0.35);
          color: #f3c77c;
        }

        .gc-chevron-badge.open {
          transform: rotate(180deg);
        }

        .gc-history-drawer {
          margin-top: 10px;
          padding-top: 10px;
          border-top: 1px dashed #d8c3a8;
        }

        .gc-items-stack { display: flex; flex-direction: column; gap: 7px; }
        .gc-row-item {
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
        .gc-row-item:hover {
          background: #fff;
          border-color: #713b17;
          transform: translateX(2px);
        }
        .gc-row-left-group { display: flex; align-items: center; gap: 9px; min-width: 0; }
        .gc-q-ico {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          background: #f2e4d2;
          color: #3d1f10;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }
        .gc-row-item strong {
          display: block;
          font-size: 11.5px;
          font-weight: 900;
          color: #3d1f10;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .gc-row-item small { font-size: 10px; font-weight: 750; color: #713b17; }
        .gc-row-right { text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0; }
        .gc-payout-ok { color: #3d1f10 !important; font-size: 11.5px; font-weight: 950; }
        .gc-brown-val { color: #3d1f10 !important; font-weight: 950; }
        .gc-code-inline { font-family: monospace; font-size: 11px; word-break: break-all; }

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
          max-width: 390px !important;
          padding: 18px !important;
          color: #3d1f10 !important;
        }
        .modal.gc-premium-modal {
          max-width: 540px !important;
          max-height: 88vh;
          display: flex;
          flex-direction: column;
        }
        .gc-editor-scroll {
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding-right: 2px;
        }
        .gc-editor-section {
          padding: 12px;
          border-radius: 12px;
          background: #faf7f2;
          border: 1px solid #e5d5c0;
        }
        .gc-editor-section h3 {
          margin: 0 0 8px;
          font-size: 11.5px;
          font-weight: 900;
          color: #3d1f10;
        }
        .gc-editor-grid2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        .gc-editor-banner {
          margin-bottom: 10px;
          padding: 8px 11px;
          border-radius: 9px;
          background: #f5ece0;
          border: 1px solid #d5b998;
          font-size: 11px;
          font-weight: 850;
          color: #3d1f10;
        }
        .gc-check-inline {
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 11px;
          font-weight: 800;
          color: #3d1f10;
          cursor: pointer;
        }
        .gc-chip-list {
          display: flex;
          flex-direction: column;
          gap: 5px;
          max-height: 128px;
          overflow-y: auto;
          margin-bottom: 8px;
        }
        .gc-chip-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 6px 9px;
          border-radius: 8px;
          background: #ffffff;
          border: 1px solid #e6d7c3;
          font-size: 11px;
        }
        .gc-chip-toggle {
          padding: 3px 8px;
          border-radius: 6px;
          background: #f5ece0;
          color: #3d1f10;
          font-size: 10px;
          font-weight: 850;
        }
        .gc-icon-del {
          width: 24px;
          height: 24px;
          border-radius: 6px;
          background: #fff3f2;
          color: #c53030;
          display: grid;
          place-items: center;
        }
        .gc-add-inline {
          display: flex;
          gap: 6px;
          align-items: center;
          flex-wrap: wrap;
        }
        .modal-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; }
        .modal-kicker { display: inline-flex; align-items: center; gap: 4px; font-size: 9px; font-weight: 900; color: #713b17; letter-spacing: 0.9px; }
        .modal-header h2 { margin: 2px 0 0; font-size: 15px; font-weight: 950; color: #3d1f10; word-break: break-all; }
        .modal-close { width: 28px; height: 28px; border-radius: 8px; background: #f5ece0; display: grid; place-items: center; color: #3d1f10; flex-shrink: 0; }
        .gc-modal-kv { display: flex; flex-direction: column; gap: 7px; padding: 11px; border-radius: 10px; background: #faf7f2; border: 1px solid #e5d5c0; font-size: 11.5px; }
        .gc-modal-kv > div { display: flex; justify-content: space-between; gap: 10px; }
        .gc-modal-kv span { color: #713b17; font-weight: 800; flex-shrink: 0; }
        .gc-modal-kv strong { color: #3d1f10; font-weight: 900; text-align: right; }
        .gc-modal-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; margin-top: 12px; }

        .gc-scroll-btn { position: fixed; right: 16px; bottom: 18px; width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(135deg, #713b17 0%, #3d1f10 100%); color: #fff; display: grid; place-items: center; box-shadow: 0 8px 20px rgba(61, 31, 16, 0.28); z-index: 900; }

        @media (max-width: 600px) {
          .gc-compact-page { max-width: 100%; gap: 9px; }
          .gc-status-bar {
            max-width: 100%;
            gap: 6px;
            padding: 6px 7px;
            border-radius: 12px;
          }
          .gc-pill {
            height: 34px;
            padding: 0 9px;
            gap: 5px;
            font-size: 10.5px;
            border-radius: 9px;
          }
          .gc-pill.wallet {
            padding: 0 10px;
          }
          .gc-wallet-prefix {
            font-size: 9.5px;
          }
          .gc-pill.wallet strong {
            font-size: 11px;
          }
          .gc-edit-trigger span {
            display: none;
          }
          .gc-dd-menu.right-align {
            width: 196px;
          }
          .gc-centered-flow { max-width: 100%; margin-top: 0; }
          .gc-step-box { padding: 11px 12px !important; border-radius: 12px !important; }
          .gc-dd-trigger { height: 40px; font-size: 11.5px; }
          .gc-editor-grid2 { grid-template-columns: 1fr; }
        }
      `}</style>
    </div>
  );
}