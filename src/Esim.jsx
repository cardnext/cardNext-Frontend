// Esim.jsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Smartphone, Globe2, Signal, Search, ShieldCheck,
  Check, Download, X, Loader2, AlertCircle, History, Wallet,
  ChevronDown, ChevronUp, PlusCircle, RefreshCw, Copy, ArrowUp, FileText, ExternalLink
} from "lucide-react";

const API_BASE = (
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE) ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const CATALOG_CACHE_KEY = "cardnext_esim_catalog_cache_v2";
const CATALOG_CACHE_TTL_MS = 15 * 60 * 1000;
const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";

const DEFAULT_NGN_PER_USD = 1500;
const ICCID_REGEX = /^[A-Za-z0-9_-]{6,64}$/;
const FETCH_TIMEOUT_MS = 15000;

const RAIN_DROPS = Array.from({ length: 42 }, (_, idx) => ({
  id: idx,
  left: `${(idx * 2.4) % 100}%`,
  delay: `${(idx % 9) * 0.14}s`,
  duration: `${0.75 + (idx % 5) * 0.14}s`,
  opacity: 0.22 + (idx % 4) * 0.1,
  height: `${14 + (idx % 4) * 5}px`
}));

function SleekCircleLoader({ label = "Loading eSIMs..." }) {
  return (
    <div className="loading-state sleek-loader-wrap" role="status" aria-live="polite">
      <div className="sleek-circle-loader" aria-hidden="true">
        <span className="ring ring-outer" />
        <span className="ring ring-mid" />
        <span className="ring ring-inner" />
        <span className="ring-core" />
      </div>
      <span className="sleek-loader-label">{label}</span>
    </div>
  );
}

function parsePositiveIntId(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? String(num) : null;
}

function readStoredUserId(currentUser) {
  if (currentUser?.id) {
    const valid = parsePositiveIntId(currentUser.id);
    if (valid) return valid;
  }
  try {
    const rawUser = localStorage.getItem("cardnext_user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const valid = parsePositiveIntId(parsed?.id);
      if (valid) return valid;
    }
  } catch {}
  return null;
}

function readAuthToken(currentUser) {
  const storageKeys = [
    "cardnext_session_token",
    "cardnext_token",
    "cardnext_auth_token",
    "authToken",
    "token",
    "jwt"
  ];
  for (const key of storageKeys) {
    try {
      const val = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (typeof val === "string" && val.trim()) {
        return val.trim().replace(/^Bearer\s+/i, "");
      }
    } catch {}
  }

  try {
    const rawUser = localStorage.getItem("cardnext_user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const nested = parsed?.token || parsed?.accessToken || parsed?.jwt;
      if (typeof nested === "string" && nested.trim()) {
        return nested.trim().replace(/^Bearer\s+/i, "");
      }
    }
  } catch {}

  const candidates = [
    currentUser?.token,
    currentUser?.accessToken,
    currentUser?.jwt
  ];
  for (const cand of candidates) {
    if (typeof cand === "string" && cand.trim()) {
      return cand.trim().replace(/^Bearer\s+/i, "");
    }
  }

  return "";
}

function createIdempotencyKey(prefix = "esim") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function isSafeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildDirectInstallUrls(lpa = "lpa.airalo.com", matchingCode = "", iccid = "") {
  const cleanLpa = String(lpa || "lpa.airalo.com").trim();
  const cleanMatching = String(matchingCode || "").trim();
  const lpaString = cleanMatching
    ? `LPA:1$${cleanLpa}$${cleanMatching}`
    : `LPA:1$${cleanLpa}$$${iccid || ""}`;
  return {
    appleUrl: `https://esimsetup.apple.com/esim_qrcode_provisioning?carddata=${encodeURIComponent(lpaString)}`,
    androidUrl: `https://esimsetup.android.com/esim_qrcode_provisioning?carddata=${encodeURIComponent(lpaString)}`
  };
}

function normalizeStepsList(stepsObj) {
  if (!stepsObj) return [];
  if (Array.isArray(stepsObj)) {
    return stepsObj.map(s => String(s ?? "").trim()).filter(Boolean);
  }
  if (typeof stepsObj === "object") {
    return Object.entries(stepsObj)
      .sort(([a], [b]) => {
        const numA = Number(a);
        const numB = Number(b);
        if (Number.isFinite(numA) && Number.isFinite(numB)) return numA - numB;
        return String(a).localeCompare(String(b));
      })
      .map(([, val]) => String(val ?? "").trim())
      .filter(Boolean);
  }
  return [];
}

function extractPlatformInstruction(instructions, platform = "ios") {
  const list = Array.isArray(instructions?.[platform]) ? instructions[platform] : [];
  if (list.length === 0) return null;
  const entry = list[0] || {};
  const qrBlock = entry.installation_via_qr_code || {};
  const manualBlock = entry.installation_manual || {};
  const networkBlock = entry.network_setup || {};

  return {
    model: entry.model || null,
    version: entry.version || null,
    directUrl:
      platform === "ios"
        ? entry.direct_apple_installation_url || qrBlock.direct_apple_installation_url || ""
        : entry.direct_android_installation_url || qrBlock.direct_android_installation_url || "",
    qrCodeUrl: qrBlock.qr_code_url || "",
    qrCodeData: qrBlock.qr_code_data || "",
    qrSteps: normalizeStepsList(qrBlock.steps),
    manualSteps: normalizeStepsList(manualBlock.steps),
    manualAddress: manualBlock.smdp_address_and_activation_code || "",
    networkSteps: normalizeStepsList(networkBlock.steps),
    apnType: networkBlock.apn_type || "",
    apnValue: networkBlock.apn_value || "",
    isRoaming:
      typeof networkBlock.is_roaming === "boolean" ? networkBlock.is_roaming : null
  };
}

function syncWalletCacheAndEvent(nextBalanceNGN, txRecord = null, ngnPerUsd = DEFAULT_NGN_PER_USD) {
  const numericBal = Number(nextBalanceNGN);
  if (!Number.isFinite(numericBal) || numericBal < 0) return;

  let existing = {};
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    if (raw) existing = JSON.parse(raw) || {};
  } catch {}

  const prevBalObj = existing.balanceData || {};
  const nextBalObj = {
    ...prevBalObj,
    walletBalance: numericBal,
    netWorthUSD: numericBal / (ngnPerUsd || DEFAULT_NGN_PER_USD),
    liquidity: `₦${numericBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  };

  const existingTxs = Array.isArray(existing.transactions) ? existing.transactions : [];
  const nextTxs = txRecord
    ? [txRecord, ...existingTxs.filter(t => !txRecord.reference || t.reference !== txRecord.reference)]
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

function formatClassyErrorMessage(rawMessage = "", errorCode = "") {
  const codeStr = String(errorCode || "").trim();
  const lower = String(rawMessage).toLowerCase();
  if (lower.includes("insufficient") || lower.includes("balance")) {
    return "Low wallet balance. Fund wallet first.";
  }
  if (codeStr === "83") {
    return rawMessage || "Request throttled (Code 83). Check SIMs or history.";
  }
  if (codeStr === "34") {
    return rawMessage || "Plan unavailable (Code 34). Refreshing plans.";
  }
  if (codeStr === "73") {
    return rawMessage || "eSIM recycled (Code 73). Buy a new eSIM.";
  }
  return rawMessage || "Request failed. Try again.";
}

function resolveUsdPrice(pkg = {}) {
  const candidate =
    pkg.price ??
    pkg.retail_price ??
    pkg.recommended_retail_price?.USD ??
    pkg.net_price?.USD;
  const parsed = parseFloat(candidate);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function resolveMinUsdPrice(item = {}, fallbackUsd = 5.0) {
  const minVal =
    item.min_price?.recommended_retail_price?.USD ??
    item.min_price?.net_price?.USD ??
    fallbackUsd;
  const parsed = parseFloat(minVal);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackUsd;
}

async function safeParseJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const externalSignal = options.signal;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Request timed out")), timeoutMs);

  const onExternalAbort = () => controller.abort(externalSignal.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  return fetch(url, { ...options, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  });
}

export default function EsimPage({
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth,
  onWalletSync,
  globalCurrency,
  convertFromNGN,
  formatDisplayCurrency,
  convertFromUSD,
  formatDisplayCurrencyFromUSD
}) {
  const isGuest = Boolean(isGuestPreview || !currentUser);
  const resolvedUserId = isGuest ? null : readStoredUserId(currentUser);
  const authToken = isGuest ? "" : readAuthToken(currentUser);

  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const authTokenRef = useRef(authToken);
  authTokenRef.current = authToken;

  const getEffectiveToken = useCallback(() => {
    if (isGuest) return "";
    const token = authTokenRef.current || readAuthToken(currentUserRef.current);
    if (token) {
      authTokenRef.current = token;
    }
    return token;
  }, [isGuest]);

  const buildAuthHeaders = useCallback(
    (extraHeaders = {}) => {
      const headers = {
        Accept: "application/json",
        ...extraHeaders
      };
      const token = getEffectiveToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      return headers;
    },
    [getEffectiveToken]
  );

  const [userId, setUserId] = useState(() =>
    isGuestPreview || !currentUser ? null : readStoredUserId(currentUser)
  );
  const [activeTab, setActiveTab] = useState("Store");
  const [catalogScope, setCatalogScope] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [pricingConfig, setPricingConfig] = useState({
    ngnPerUsd: DEFAULT_NGN_PER_USD,
    markupPercent: 0
  });
  const pricingConfigRef = useRef(pricingConfig);
  pricingConfigRef.current = pricingConfig;

  const activeCurrency = globalCurrency || {
    currency: "NGN",
    symbol: "₦",
    rateToUSD: 1 / DEFAULT_NGN_PER_USD
  };
  const currentCurrency = activeCurrency.currency || "NGN";

  const formatUsd = useCallback((amount) => {
    if (typeof formatDisplayCurrencyFromUSD === "function") {
      return formatDisplayCurrencyFromUSD(amount, activeCurrency);
    }
    const converted = typeof convertFromUSD === "function"
      ? convertFromUSD(amount, activeCurrency)
      : Number(amount || 0) * (pricingConfigRef.current.ngnPerUsd || DEFAULT_NGN_PER_USD);
    return `${activeCurrency.symbol || "₦"}${Number(converted || 0).toLocaleString(undefined, {
      minimumFractionDigits: currentCurrency === "NGN" ? 0 : 2,
      maximumFractionDigits: 2
    })}`;
  }, [formatDisplayCurrencyFromUSD, convertFromUSD, activeCurrency, currentCurrency]);

  const formatNgn = useCallback((amount) => {
    if (typeof formatDisplayCurrency === "function") {
      return formatDisplayCurrency(Number(amount) || 0, activeCurrency);
    }
    const converted = typeof convertFromNGN === "function"
      ? convertFromNGN(Number(amount) || 0, activeCurrency)
      : Number(amount) || 0;
    return `${activeCurrency.symbol || "₦"}${Number(converted || 0).toLocaleString(undefined, {
      minimumFractionDigits: currentCurrency === "NGN" ? 0 : 2,
      maximumFractionDigits: 2
    })}`;
  }, [formatDisplayCurrency, convertFromNGN, activeCurrency, currentCurrency]);

  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showPurchaseRain, setShowPurchaseRain] = useState(false);
  const rainTimerRef = useRef(null);
  const isMountedRef = useRef(true);
  const purchaseInFlightRef = useRef(false);
  const topupInFlightRef = useRef(false);
  const pendingBuyIdempotencyKeyRef = useRef("");
  const pendingTopupIdempotencyKeyRef = useRef("");
  const historySeqRef = useRef(0);
  const lastHistoryCallRef = useRef({ key: "", ts: 0 });
  const authPromptedRef = useRef(false);

  const [rawApiPackages, setRawApiPackages] = useState([]);
  const [esimPackages, setEsimPackages] = useState([]);
  const [isMockCatalog, setIsMockCatalog] = useState(false);
  const [activeEsims, setActiveEsims] = useState([]);
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [userBalanceNgn, setUserBalanceNgn] = useState(0);
  const [isLoadingPackages, setIsLoadingPackages] = useState(true);
  const [hasCatalogSettled, setHasCatalogSettled] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [hasHistorySettled, setHasHistorySettled] = useState(false);
  const [apiError, setApiError] = useState("");

  const [expandedCardId, setExpandedCardId] = useState(null);

  const [selectedPackage, setSelectedPackage] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [orderQuantity, setOrderQuantity] = useState(1);
  const [orderDescription, setOrderDescription] = useState("");
  const [brandSettingsName, setBrandSettingsName] = useState("");
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState(false);
  const [purchaseError, setPurchaseError] = useState("");
  const [purchaseErrorCode, setPurchaseErrorCode] = useState("");
  const [lastTxRef, setLastTxRef] = useState("");
  const [lastIssuedSims, setLastIssuedSims] = useState([]);

  const [qrModalSim, setQrModalSim] = useState(null);
  const [instructionPlatform, setInstructionPlatform] = useState("ios");
  const [instructionLang, setInstructionLang] = useState("en");
  const [simInstructions, setSimInstructions] = useState(null);
  const [isLoadingInstructions, setIsLoadingInstructions] = useState(false);
  const [instructionsError, setInstructionsError] = useState("");

  const [copiedField, setCopiedField] = useState("");
  const [downloadedInvoiceKey, setDownloadedInvoiceKey] = useState("");
  const [openSummaryKey, setOpenSummaryKey] = useState(null);

  const [topupModalSim, setTopupModalSim] = useState(null);
  const [topupPackages, setTopupPackages] = useState([]);
  const [selectedTopup, setSelectedTopup] = useState(null);
  const [isLoadingTopups, setIsLoadingTopups] = useState(false);
  const [isProcessingTopup, setIsProcessingTopup] = useState(false);
  const [topupSuccess, setTopupSuccess] = useState(false);
  const [topupError, setTopupError] = useState("");
  const [topupErrorCode, setTopupErrorCode] = useState("");

  const [refreshingIccid, setRefreshingIccid] = useState(null);
  const [usageErrorByIccid, setUsageErrorByIccid] = useState({});

  const triggerAuthPrompt = useCallback(
    (actionLabel = "eSIM") => {
      if (authPromptedRef.current) return;
      authPromptedRef.current = true;
      setTimeout(() => {
        authPromptedRef.current = false;
      }, 4000);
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

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY =
        window.scrollY ||
        window.pageYOffset ||
        document.documentElement.scrollTop ||
        document.body.scrollTop ||
        0;
      setShowScrollTop(scrollY > 220);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("scroll", handleScroll, { capture: true });
    };
  }, []);

  const scrollToTop = () => {
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (_) {
      window.scrollTo(0, 0);
    }
    document.documentElement.scrollTo?.({ top: 0, behavior: "smooth" });
    document.body.scrollTo?.({ top: 0, behavior: "smooth" });
  };

  const triggerPurchaseRain = () => {
    setShowPurchaseRain(true);
    if (rainTimerRef.current) clearTimeout(rainTimerRef.current);
    rainTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setShowPurchaseRain(false);
      }
    }, 3600);
  };

  useEffect(() => {
    return () => {
      if (rainTimerRef.current) clearTimeout(rainTimerRef.current);
    };
  }, []);

  const fetchSimInstructions = useCallback(async (iccid, lang = "en", signal = undefined) => {
    if (!iccid || !ICCID_REGEX.test(iccid)) return;
    const token = getEffectiveToken();
    if (!token) {
      if (isMountedRef.current) {
        setIsLoadingInstructions(false);
        setInstructionsError("Sign in to view setup guide.");
      }
      return;
    }

    if (isMountedRef.current) {
      setIsLoadingInstructions(true);
      setInstructionsError("");
    }
    try {
      const res = await fetchWithTimeout(
        `${API_BASE}/api/esim/instructions/${encodeURIComponent(iccid)}?lang=${encodeURIComponent(lang)}`,
        { signal, headers: buildAuthHeaders() }
      );
      if (res.status === 401) {
        if (isMountedRef.current) {
          setSimInstructions(null);
          setInstructionsError("Session expired. Please sign in again.");
        }
        triggerAuthPrompt("Setup Guide");
        return;
      }
      const result = await safeParseJson(res);
      if (!isMountedRef.current) return;

      if (res.ok && result?.success && result.instructions) {
        setSimInstructions(result.instructions);
      } else {
        setSimInstructions(null);
        setInstructionsError(result?.message || "Setup guide unavailable.");
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      if (isMountedRef.current) {
        setSimInstructions(null);
        setInstructionsError("Unable to load setup guide.");
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoadingInstructions(false);
      }
    }
  }, [getEffectiveToken, buildAuthHeaders, triggerAuthPrompt]);

  useEffect(() => {
    if (!qrModalSim?.iccid || isGuest) {
      setSimInstructions(null);
      setInstructionsError("");
      setIsLoadingInstructions(false);
      return;
    }

    const controller = new AbortController();
    fetchSimInstructions(qrModalSim.iccid, instructionLang, controller.signal);
    return () => controller.abort();
  }, [qrModalSim, instructionLang, isGuest, fetchSimInstructions]);

  const getFlagEmoji = useCallback((countryCode, slug = "", coverageType = "local") => {
    if (countryCode && /^[A-Za-z]{2}$/.test(countryCode.trim())) {
      const codePoints = countryCode
        .trim()
        .toUpperCase()
        .split("")
        .map(char => 127397 + char.charCodeAt(0));
      return String.fromCodePoint(...codePoints);
    }
    const lowerSlug = String(slug || "").toLowerCase();
    if (lowerSlug === "world" || coverageType === "global") return "🌍";
    return "🌐";
  }, []);

  const getFlagFromCountryName = useCallback((name = "") => {
    const lower = name.toLowerCase();
    if (lower.includes("united states") || lower === "usa") return "🇺🇸";
    if (lower.includes("united kingdom") || lower === "uk") return "🇬🇧";
    if (lower.includes("emirates") || lower === "uae") return "🇦🇪";
    if (lower.includes("canada")) return "🇨🇦";
    if (lower.includes("france")) return "🇫🇷";
    if (lower.includes("germany")) return "🇩🇪";
    if (lower.includes("nigeria")) return "🇳🇬";
    if (lower.includes("world") || lower.includes("global")) return "🌍";
    return "🌐";
  }, []);

  const transformAiraloPackages = useCallback(
    (data, currencyCode, rateConfig = DEFAULT_NGN_PER_USD) => {
      if (!Array.isArray(data)) return [];
      const groupMap = new Map();
      const resolvedConfig = typeof rateConfig === "object" && rateConfig !== null
        ? rateConfig
        : { ngnPerUsd: Number(rateConfig) || DEFAULT_NGN_PER_USD, markupPercent: 0 };
      const ngnRate = Number(resolvedConfig.ngnPerUsd) || DEFAULT_NGN_PER_USD;
      const markupMult = 1 + Math.max(0, Number(resolvedConfig.markupPercent) || 0) / 100;

      data.forEach(item => {
        const rawCountryCode =
          typeof item.country_code === "string" ? item.country_code.trim() : "";
        const slug = String(item.slug || item.region_slug || "").trim();
        const operatorType = String(
          item.type || item.operators?.[0]?.type || ""
        ).toLowerCase();

        const isGlobalOrRegional =
          operatorType === "global" ||
          slug.toLowerCase() === "world" ||
          (!rawCountryCode && Boolean(slug));
        const coverageType = isGlobalOrRegional ? "global" : "local";

        const groupLabel =
          item.title ||
          item.country ||
          (rawCountryCode ? rawCountryCode.toUpperCase() : null) ||
          (slug ? slug.replace(/[-_]+/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "Global");

        const groupKey = rawCountryCode
          ? `local:${rawCountryCode.toUpperCase()}`
          : `global:${slug.toLowerCase() || groupLabel.toLowerCase()}`;

        const flag = getFlagEmoji(rawCountryCode, slug, coverageType);

        if (!groupMap.has(groupKey)) {
          groupMap.set(groupKey, {
            id: groupKey,
            country: groupLabel,
            countryCode: rawCountryCode || null,
            slug: slug || null,
            coverageType,
            flag,
            minUsdFromItem: item.min_price ? resolveMinUsdPrice(item, NaN) : NaN,
            plans: []
          });
        }

        const entryGroup = groupMap.get(groupKey);

        let packageList = [];
        if (Array.isArray(item.packages)) {
          packageList = item.packages;
        } else if (Array.isArray(item.operators)) {
          item.operators.forEach(op => {
            if (Array.isArray(op.packages)) {
              packageList.push(...op.packages);
            }
          });
        } else {
          packageList = [item];
        }

        packageList.forEach((pkg, pkgIdx) => {
          const planSize =
            pkg.data ||
            pkg.title ||
            (pkg.amount ? `${pkg.amount} GB` : "1 GB");
          const planValidity = pkg.day
            ? `${pkg.day} Days`
            : pkg.validity
              ? `${pkg.validity} Days`
              : "7 Days";

          const rawPriceUSD = resolveUsdPrice(pkg);
          if (rawPriceUSD === null) return;
          const rawPriceNgn = Number((rawPriceUSD * ngnRate * markupMult).toFixed(2));
          const planId =
            pkg.id ||
            pkg.slug ||
            `${groupKey}-${planSize}-${planValidity}-${pkgIdx}`;

          const hasFairUsage = Boolean(pkg.is_fair_usage_policy && pkg.fair_usage_policy);
          const fairUsageText = hasFairUsage ? String(pkg.fair_usage_policy) : "";

          const exists = entryGroup.plans.some(
            p =>
              p.id === planId ||
              (p.size === planSize &&
                p.validity === planValidity &&
                p.rawPriceUsd === rawPriceUSD)
          );

          if (!exists) {
            entryGroup.plans.push({
              id: String(planId),
              size: planSize,
              validity: planValidity,
              price: formatUsd(rawPriceUSD),
              rawPriceUsd: rawPriceUSD,
              rawPriceNgn,
              currency: currencyCode,
              isFairUsagePolicy: hasFairUsage,
              fairUsagePolicy: fairUsageText,
              operatorTitle: pkg.operator?.title || item.operators?.[0]?.title || ""
            });
          }
        });
      });

      return Array.from(groupMap.values())
        .filter(group => group.plans.length > 0)
        .map(group => {
          const minPlanUsd = Math.min(...group.plans.map(p => p.rawPriceUsd));
          const startingUsd = Number.isFinite(group.minUsdFromItem)
            ? Math.min(group.minUsdFromItem, minPlanUsd)
            : minPlanUsd;

          return {
            ...group,
            startingPrice: formatUsd(startingUsd)
          };
        });
    },
    [getFlagEmoji, formatUsd]
  );

  const readCachedCatalog = () => {
    try {
      const raw = localStorage.getItem(CATALOG_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.data) || !parsed.timestamp) return null;
      if (parsed.isMock) return null;
      if (Date.now() - parsed.timestamp > CATALOG_CACHE_TTL_MS) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  };

  const writeCachedCatalog = (pkgList, isMock = false) => {
    if (isMock) return;
    try {
      localStorage.setItem(
        CATALOG_CACHE_KEY,
        JSON.stringify({ data: pkgList, isMock: false, timestamp: Date.now() })
      );
    } catch (_) {}
  };

  const clearCachedCatalog = () => {
    try {
      localStorage.removeItem(CATALOG_CACHE_KEY);
    } catch (_) {}
  };

  const fetchCatalog = useCallback(
    async (forceRefresh = false, signal = undefined) => {
      if (isMountedRef.current) {
        setApiError("");
        setIsLoadingPackages(true);
      }

      let hasUsableCatalog = false;
      if (!forceRefresh) {
        const cached = readCachedCatalog();
        if (cached && cached.data.length > 0) {
          const mappedCached = transformAiraloPackages(
            cached.data,
            currentCurrency,
            pricingConfigRef.current
          );
          if (mappedCached.length > 0) {
            hasUsableCatalog = true;
            if (isMountedRef.current) {
              setRawApiPackages(cached.data);
              setIsMockCatalog(false);
              setEsimPackages(mappedCached);
              setHasCatalogSettled(true);
              setIsLoadingPackages(false);
            }
          }
        }
      }

      try {
        const url = forceRefresh
          ? `${API_BASE}/api/esim/packages?refresh=true`
          : `${API_BASE}/api/esim/packages`;
        const res = await fetchWithTimeout(url, { signal, headers: { Accept: "application/json" } });
        const result = await safeParseJson(res);
        if (!result) {
          throw new Error(`Catalog server returned an invalid response (${res.status}).`);
        }
        if (!res.ok) {
          throw new Error(result?.message || `Catalog request failed (${res.status}).`);
        }
        if (!isMountedRef.current) return;

        const nextPricing = {
          ngnPerUsd: Number(result?.pricingConfig?.ngnPerUsd) || DEFAULT_NGN_PER_USD,
          markupPercent: Number(result?.pricingConfig?.markupPercent) || 0
        };
        pricingConfigRef.current = nextPricing;
        setPricingConfig(nextPricing);

        const pkgList = Array.isArray(result)
          ? result
          : Array.isArray(result?.data)
            ? result.data
            : Array.isArray(result?.packages)
              ? result.packages
              : [];

        if (result?.success !== false && pkgList.length > 0) {
          const mockFlag = Boolean(
            result.isMock || String(result.source || "").includes("mock_fallback")
          );
          const formatted = transformAiraloPackages(pkgList, currentCurrency, nextPricing);
          if (formatted.length > 0) {
            setRawApiPackages(pkgList);
            setIsMockCatalog(mockFlag);
            writeCachedCatalog(pkgList, mockFlag);
            setEsimPackages(formatted);
            setApiError("");
          } else if (!hasUsableCatalog) {
            setApiError("The provider returned packages, but no displayable plans were found.");
          }
        } else if (!hasUsableCatalog) {
          setApiError(result?.message || "No eSIM packages are currently available.");
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        console.error("eSIM catalog refresh failed:", err);
        if (isMountedRef.current) {
          setApiError(
            hasUsableCatalog
              ? "Showing the last available catalog. Refresh again shortly for the latest plans."
              : (err?.message || "Unable to load eSIM packages. Please try again.")
          );
        }
      } finally {
        if (isMountedRef.current) {
          setHasCatalogSettled(true);
          setIsLoadingPackages(false);
        }
      }
    },
    [currentCurrency, transformAiraloPackages]
  );

  const fetchUserHistory = useCallback(
    async (targetUserId, signal = undefined, options = {}) => {
      const { force = false, promptOnUnauthorized = false } = options;

      if (isGuest) {
        if (isMountedRef.current) {
          setIsLoadingHistory(false);
          setHasHistorySettled(true);
        }
        return;
      }

      const activeId = parsePositiveIntId(targetUserId || resolvedUserId || userId);
      const token = getEffectiveToken();
      if (!activeId || !token) {
        if (isMountedRef.current) {
          setIsLoadingHistory(false);
          setHasHistorySettled(true);
        }
        return;
      }

      const callKey = `${activeId}:${token.slice(-12)}`;
      const now = Date.now();
      if (
        !force &&
        !signal &&
        lastHistoryCallRef.current.key === callKey &&
        now - lastHistoryCallRef.current.ts < 900
      ) {
        return;
      }
      lastHistoryCallRef.current = { key: callKey, ts: now };

      const seq = ++historySeqRef.current;
      if (isMountedRef.current) setIsLoadingHistory(true);

      try {
        const res = await fetchWithTimeout(
          `${API_BASE}/api/esim/history/${encodeURIComponent(activeId)}`,
          { signal, headers: buildAuthHeaders() }
        );

        if (res.status === 401) {
          if (promptOnUnauthorized) {
            triggerAuthPrompt("History");
          }
          return;
        }

        const result = await safeParseJson(res);
        if (!isMountedRef.current || seq !== historySeqRef.current) return;

        if (res.ok && result?.success && Array.isArray(result.history)) {
          setPurchaseHistory(result.history);

          const topupBonusByIccid = {};
          result.history.forEach(order => {
            if (order.status === "TOPUP_SUCCESS" && order.iccid) {
              const addedGb = parsePlanSizeToGb(order.plan_size, 0);
              topupBonusByIccid[order.iccid] =
                (topupBonusByIccid[order.iccid] || 0) + addedGb;
            }
          });

          const primaryOrders = result.history.filter(
            order => order.status !== "TOPUP_SUCCESS"
          );
          const mappedActiveSims = primaryOrders.map(order => {
            const baseGb = parsePlanSizeToGb(order.plan_size, 1.0);
            const hasIccid = Boolean(order.iccid && String(order.iccid).trim());
            const extraGb = hasIccid ? (topupBonusByIccid[order.iccid] || 0) : 0;
            const expiryMatch = order.plan_size?.match(/(\d+\s*Days?)/i);
            const lpa = hasIccid ? (order.lpa || "lpa.airalo.com") : "";
            const matchingCode = hasIccid
              ? (order.matching_code || `CN-${String(order.iccid).slice(-8)}`)
              : "";
            const fallbackUrls = hasIccid
              ? buildDirectInstallUrls(lpa, matchingCode, order.iccid)
              : { appleUrl: "", androidUrl: "" };
            const statusLower = String(order.status || "").toLowerCase();
            const simStatus = statusLower.includes("pending")
              ? "Provisioning"
              : statusLower.includes("failed")
                ? "Failed"
                : "Active";

            return {
              id: `sim-${order.id}`,
              orderId: order.id,
              country: order.country_name || "Global",
              flag: getFlagFromCountryName(order.country_name),
              plan: order.plan_size || "1 GB",
              status: simStatus,
              dataUsed: 0.0,
              dataTotal: Number((baseGb + extraGb).toFixed(2)),
              expiry: expiryMatch ? expiryMatch[1] : "30 Days",
              iccid: hasIccid ? order.iccid : "",
              lpa,
              matchingCode,
              qrCodeUrl: hasIccid && isSafeHttpUrl(order.qr_code_url) ? order.qr_code_url : "",
              directAppleInstallationUrl: hasIccid
                ? (isSafeHttpUrl(order.direct_apple_installation_url)
                    ? order.direct_apple_installation_url
                    : fallbackUrls.appleUrl)
                : "",
              directAndroidInstallationUrl: hasIccid
                ? (isSafeHttpUrl(order.direct_android_installation_url)
                    ? order.direct_android_installation_url
                    : fallbackUrls.androidUrl)
                : ""
            };
          });

          setActiveEsims(mappedActiveSims);
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        console.error("Could not fetch purchase history:", err);
      } finally {
        if (isMountedRef.current && seq === historySeqRef.current) {
          setHasHistorySettled(true);
          setIsLoadingHistory(false);
        }
      }
    },
    [
      isGuest,
      resolvedUserId,
      userId,
      getEffectiveToken,
      buildAuthHeaders,
      getFlagFromCountryName,
      triggerAuthPrompt
    ]
  );

  const fetchUserBalance = useCallback(
    async (targetUserId, signal = undefined) => {
      if (isGuest) return;
      const activeId = parsePositiveIntId(targetUserId || resolvedUserId || userId);
      const token = getEffectiveToken();
      if (!activeId || !token) return;

      try {
        let res = await fetchWithTimeout(
          `${API_BASE}/api/wallet/balance/${encodeURIComponent(activeId)}`,
          { signal, headers: buildAuthHeaders() }
        );
        if (!res.ok && res.status !== 401 && res.status !== 403) {
          res = await fetchWithTimeout(
            `${API_BASE}/api/esim/wallet/${encodeURIComponent(activeId)}`,
            { signal, headers: buildAuthHeaders() }
          );
        }
        if (res.status === 401) return;

        const result = await safeParseJson(res);
        if (!isMountedRef.current) return;

        if (res.ok && result?.success && result.walletBalance !== undefined) {
          const bal = Number(result.walletBalance);
          if (Number.isFinite(bal) && bal >= 0) {
            setUserBalanceNgn(bal);
            syncWalletCacheAndEvent(bal, null, pricingConfigRef.current.ngnPerUsd);
            if (typeof onWalletSync === "function") {
              onWalletSync(bal);
            }
          }
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        console.error("Could not fetch user balance:", err);
      }
    },
    [isGuest, resolvedUserId, userId, getEffectiveToken, onWalletSync, buildAuthHeaders]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchCatalog(false, controller.signal);

    if (isGuest) {
      setUserId(null);
      setUserBalanceNgn(0);
      setActiveEsims([]);
      setPurchaseHistory([]);
      setPurchaseSuccess(false);
      setIsLoadingHistory(false);
      setHasHistorySettled(true);
      setUsageErrorByIccid({});
      return () => controller.abort();
    }

    const activeUserId = resolvedUserId;
    const token = getEffectiveToken();
    if (!activeUserId || !token) {
      setUserId(activeUserId || null);
      setIsLoadingHistory(false);
      setHasHistorySettled(true);
      return () => controller.abort();
    }
    setUserId(activeUserId);

    fetchUserHistory(activeUserId, controller.signal, { promptOnUnauthorized: false });
    fetchUserBalance(activeUserId, controller.signal);

    return () => controller.abort();
  }, [
    isGuest,
    resolvedUserId,
    authToken,
    getEffectiveToken,
    fetchCatalog,
    fetchUserHistory,
    fetchUserBalance
  ]);

  useEffect(() => {
    if (rawApiPackages.length > 0) {
      setEsimPackages(
        transformAiraloPackages(rawApiPackages, currentCurrency, pricingConfigRef.current)
      );
    }
  }, [currentCurrency, pricingConfig, rawApiPackages, transformAiraloPackages]);

  const handleTopRefresh = async () => {
    if (isGuest) {
      triggerAuthPrompt("Sync");
      return;
    }
    const activeId = resolvedUserId || userId;
    if (!activeId) return;

    if (activeTab === "Store") {
      await fetchCatalog(true);
    } else if (activeTab === "My eSIMs" || activeTab === "History") {
      await Promise.all([
        fetchUserHistory(activeId, undefined, { force: true, promptOnUnauthorized: true }),
        fetchUserBalance(activeId)
      ]);
    }
  };

  const isTopRefreshing = isGuest
    ? false
    : activeTab === "Store"
      ? isLoadingPackages
      : isLoadingHistory;

  const refreshSimUsage = async (sim) => {
    if (isGuest) {
      triggerAuthPrompt("Usage");
      return;
    }
    if (!sim?.iccid || !ICCID_REGEX.test(sim.iccid)) return;
    setRefreshingIccid(sim.iccid);
    setUsageErrorByIccid(prev => {
      if (!prev[sim.iccid]) return prev;
      const next = { ...prev };
      delete next[sim.iccid];
      return next;
    });
    try {
      const res = await fetchWithTimeout(
        `${API_BASE}/api/esim/usage/${encodeURIComponent(sim.iccid)}`,
        { headers: buildAuthHeaders() }
      );
      if (res.status === 401) {
        triggerAuthPrompt("Usage");
        return;
      }
      const result = await safeParseJson(res);
      if (!isMountedRef.current) return;

      if (res.ok && result?.success && result.usage) {
        setActiveEsims(prev =>
          prev.map(item => {
            if (item.iccid !== sim.iccid) return item;
            return {
              ...item,
              dataUsed: result.usage.usedGb ?? item.dataUsed,
              dataTotal: result.usage.totalGb ?? item.dataTotal,
              status: result.usage.status === "EXPIRED" ? "Expired" : "Active"
            };
          })
        );
      } else {
        setUsageErrorByIccid(prev => ({
          ...prev,
          [sim.iccid]: formatClassyErrorMessage(result?.message || "Unable to fetch usage.", result?.code)
        }));
      }
    } catch (err) {
      console.error("Failed to refresh SIM usage:", err);
      if (isMountedRef.current) {
        setUsageErrorByIccid(prev => ({
          ...prev,
          [sim.iccid]: "Connection error while checking usage. Try again."
        }));
      }
    } finally {
      if (isMountedRef.current) setRefreshingIccid(null);
    }
  };

  const handlePurchase = async () => {
    if (purchaseInFlightRef.current || isPurchasing) return;
    const activeId = resolvedUserId || userId;
    if (isGuest || !activeId || !selectedPackage || !selectedPlan) {
      triggerAuthPrompt(selectedPackage ? `${selectedPackage.country} eSIM` : "Buy eSIM");
      return;
    }

    const safeQty = Math.max(1, Math.min(50, Number(orderQuantity) || 1));
    const estimatedDebitNgn = Number(selectedPlan.rawPriceNgn || 0) * safeQty;
    if (Number(userBalanceNgn) < estimatedDebitNgn) {
      setPurchaseErrorCode("");
      setPurchaseError("Low wallet balance. Fund wallet first.");
      return;
    }

    if (!pendingBuyIdempotencyKeyRef.current) {
      pendingBuyIdempotencyKeyRef.current = createIdempotencyKey("buy");
    }
    const idemKey = pendingBuyIdempotencyKeyRef.current;

    purchaseInFlightRef.current = true;
    setIsPurchasing(true);
    setPurchaseError("");
    setPurchaseErrorCode("");

    const payload = {
      userId: Number(activeId),
      packageId: String(selectedPlan.id || selectedPackage.id),
      countryName: String(selectedPackage.country || "International"),
      planSize: `${selectedPlan.size} · ${selectedPlan.validity}`,
      quantity: safeQty,
      idempotencyKey: idemKey
    };
    if (orderDescription.trim()) {
      payload.description = orderDescription.trim().slice(0, 255);
    }
    if (brandSettingsName.trim()) {
      payload.brandSettingsName = brandSettingsName.trim().slice(0, 120);
    }

    try {
      const response = await fetchWithTimeout(`${API_BASE}/api/esim/buy`, {
        method: "POST",
        headers: buildAuthHeaders({
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey
        }),
        body: JSON.stringify(payload)
      });

      if (response.status === 401) {
        triggerAuthPrompt("Buy eSIM");
        setPurchaseError("Session expired. Please sign in again.");
        return;
      }

      const result = await safeParseJson(response);
      if (!isMountedRef.current) return;

      if (response.ok && result?.success) {
        pendingBuyIdempotencyKeyRef.current = "";

        const serverBal = Number(result.newBalance);
        const nextBal = Number.isFinite(serverBal) && serverBal >= 0 ? serverBal : userBalanceNgn;
        const txRef = result.transactionRef || `ESIM-${Date.now()}`;
        const issuedList = Array.isArray(result.sims) && result.sims.length > 0
          ? result.sims
          : result.sim ? [result.sim] : [];

        setUserBalanceNgn(nextBal);
        setLastTxRef(result.transactionRef || "");
        setLastIssuedSims(issuedList);
        setPurchaseSuccess(true);
        triggerPurchaseRain();

        if (typeof onWalletSync === "function") {
          onWalletSync(nextBal);
        }

        syncWalletCacheAndEvent(
          nextBal,
          {
            id: txRef,
            reference: txRef,
            type: "ESIM_PURCHASE",
            amount: estimatedDebitNgn,
            currency: "NGN",
            status: "SUCCESS",
            created_at: new Date().toISOString()
          },
          pricingConfigRef.current.ngnPerUsd
        );

        await Promise.all([
          fetchUserHistory(activeId, undefined, { force: true }),
          fetchUserBalance(activeId)
        ]);
      } else {
        const code = String(result?.code || "");
        setPurchaseErrorCode(code);
        setPurchaseError(formatClassyErrorMessage(result?.message, code));

        if (code === "34") {
          pendingBuyIdempotencyKeyRef.current = "";
          clearCachedCatalog();
          fetchCatalog(true);
        } else if (code === "83") {
          await Promise.all([
            fetchUserHistory(activeId, undefined, { force: true }),
            fetchUserBalance(activeId)
          ]);
        }
      }
    } catch (err) {
      console.error("Order error:", err);
      if (isMountedRef.current) {
        setPurchaseErrorCode("");
        setPurchaseError("Connection error. Retry.");
      }
    } finally {
      purchaseInFlightRef.current = false;
      if (isMountedRef.current) setIsPurchasing(false);
    }
  };

  const closePurchaseModal = () => {
    pendingBuyIdempotencyKeyRef.current = "";
    setSelectedPackage(null);
    setSelectedPlan(null);
    setOrderQuantity(1);
    setOrderDescription("");
    setBrandSettingsName("");
    setPurchaseSuccess(false);
    setPurchaseError("");
    setPurchaseErrorCode("");
    setLastTxRef("");
    setLastIssuedSims([]);
  };

  const openTopupModal = async (sim) => {
    if (isGuest) {
      triggerAuthPrompt("Top Up");
      return;
    }
    if (!sim?.iccid || !ICCID_REGEX.test(sim.iccid)) return;

    pendingTopupIdempotencyKeyRef.current = "";
    setTopupModalSim(sim);
    setSelectedTopup(null);
    setTopupSuccess(false);
    setTopupError("");
    setTopupErrorCode("");
    setIsLoadingTopups(true);

    try {
      const res = await fetchWithTimeout(
        `${API_BASE}/api/esim/topups/${encodeURIComponent(sim.iccid)}`,
        { headers: buildAuthHeaders() }
      );
      if (res.status === 401) {
        triggerAuthPrompt("Top Up");
        return;
      }
      const result = await safeParseJson(res);
      if (!isMountedRef.current) return;

      if (res.ok && result?.success && Array.isArray(result.topups)) {
        const ngnRate = Number(pricingConfigRef.current.ngnPerUsd) || DEFAULT_NGN_PER_USD;
        const markupMult = 1 + Math.max(0, Number(pricingConfigRef.current.markupPercent) || 0) / 100;
        const formattedTopups = result.topups.map(t => {
          const usd = Number(
            t.price ??
              t.retail_price ??
              t.recommended_retail_price?.USD ??
              t.net_price?.USD
          );
          const safeUsd = Number.isFinite(usd) && usd > 0 ? usd : null;
          return {
            id: String(t.id),
            title: t.title || `${t.data} Top-Up`,
            data: t.data || "1 GB",
            validity: t.day ? `${t.day} Days` : "7 Days",
            rawPriceUsd: safeUsd,
            rawPriceNgn: Number((safeUsd * ngnRate * markupMult).toFixed(2))
          };
        }).filter(t => t.rawPriceUsd !== null);
        setTopupPackages(formattedTopups);
        if (formattedTopups.length > 0) setSelectedTopup(formattedTopups[0]);
      } else {
        setTopupError(result?.message || "No top-ups available.");
      }
    } catch (err) {
      console.error("Topup fetch error:", err);
      if (isMountedRef.current) {
        setTopupError("Failed to load top-ups.");
      }
    } finally {
      if (isMountedRef.current) setIsLoadingTopups(false);
    }
  };

  const handleConfirmTopup = async () => {
    if (topupInFlightRef.current || isProcessingTopup) return;
    const activeId = resolvedUserId || userId;
    if (isGuest || !topupModalSim || !selectedTopup || !activeId) return;

    if (Number(userBalanceNgn) < Number(selectedTopup.rawPriceNgn || 0)) {
      setTopupErrorCode("");
      setTopupError("Low wallet balance. Fund wallet first.");
      return;
    }

    if (!pendingTopupIdempotencyKeyRef.current) {
      pendingTopupIdempotencyKeyRef.current = createIdempotencyKey("topup");
    }
    const idemKey = pendingTopupIdempotencyKeyRef.current;

    topupInFlightRef.current = true;
    setIsProcessingTopup(true);
    setTopupError("");
    setTopupErrorCode("");

    try {
      const res = await fetchWithTimeout(`${API_BASE}/api/esim/topup/buy`, {
        method: "POST",
        headers: buildAuthHeaders({
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey
        }),
        body: JSON.stringify({
          userId: Number(activeId),
          iccid: String(topupModalSim.iccid),
          packageId: String(selectedTopup.id),
          countryName: `${topupModalSim.country} (Top-Up)`,
          planSize: `${selectedTopup.data} · ${selectedTopup.validity}`,
          idempotencyKey: idemKey
        })
      });

      if (res.status === 401) {
        triggerAuthPrompt("Top Up");
        setTopupError("Session expired. Please sign in again.");
        return;
      }

      const result = await safeParseJson(res);
      if (!isMountedRef.current) return;

      if (res.ok && result?.success) {
        pendingTopupIdempotencyKeyRef.current = "";

        const serverBal = Number(result.newBalance);
        const nextBal = Number.isFinite(serverBal) && serverBal >= 0 ? serverBal : userBalanceNgn;
        const txRef = result.transactionRef || `TOPUP-${Date.now()}`;

        setUserBalanceNgn(nextBal);
        setTopupSuccess(true);
        triggerPurchaseRain();

        if (typeof onWalletSync === "function") {
          onWalletSync(nextBal);
        }

        syncWalletCacheAndEvent(
          nextBal,
          {
            id: txRef,
            reference: txRef,
            type: "ESIM_TOPUP",
            amount: selectedTopup.rawPriceNgn,
            currency: "NGN",
            status: "SUCCESS",
            created_at: new Date().toISOString()
          },
          pricingConfigRef.current.ngnPerUsd
        );

        await Promise.all([
          fetchUserHistory(activeId, undefined, { force: true }),
          fetchUserBalance(activeId)
        ]);
      } else {
        const code = String(result?.code || "");
        setTopupErrorCode(code);
        setTopupError(formatClassyErrorMessage(result?.message, code));

        if (code === "83") {
          await Promise.all([
            fetchUserHistory(activeId, undefined, { force: true }),
            fetchUserBalance(activeId)
          ]);
        }
      }
    } catch (err) {
      console.error("Top-up submit error:", err);
      if (isMountedRef.current) {
        setTopupErrorCode("");
        setTopupError("Connection error. Retry.");
      }
    } finally {
      topupInFlightRef.current = false;
      if (isMountedRef.current) setIsProcessingTopup(false);
    }
  };

  const copyText = (text, label) => {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedField(label);
    setTimeout(() => {
      if (isMountedRef.current) {
        setCopiedField("");
      }
    }, 2000);
  };

  const handleDownloadEsimInvoice = (item, invoiceKey) => {
    if (isGuest) {
      triggerAuthPrompt("Invoice");
      return;
    }
    if (!item) return;

    const invoiceAccountId = resolvedUserId || userId || "Account";
    const isTopup = item.status === "TOPUP_SUCCESS";
    const txRef = String(
      item.transaction_ref || item.tx_ref || item.reference || `ORD-${item.id}`
    );
    const safeFilenameRef = txRef.replace(/[^a-zA-Z0-9_-]/g, "_");
    const ngnAmount = parseFloat(item.price) || 0;
    const formattedAmount = formatNgn(ngnAmount);
    const createdDate = item.created_at ? new Date(item.created_at) : null;
    const dateStr =
      createdDate && !Number.isNaN(createdDate.getTime())
        ? createdDate.toLocaleString()
        : new Date().toLocaleString();

    const invoiceHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CardNEXT eSIM Invoice - ${escapeHtml(txRef)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f5f3ef; color: #19110d; padding: 32px 16px; }
    .invoice-shell { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e6e0d6; border-radius: 20px; overflow: hidden; box-shadow: 0 20px 50px rgba(25, 17, 13, 0.08); }
    .invoice-header { background: linear-gradient(145deg, #19110d 0%, #371d10 60%, #22120a 100%); color: #ffffff; padding: 28px 32px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .brand-mark { font-size: 20px; font-weight: 900; letter-spacing: -0.5px; color: #f3c77c; }
    .brand-sub { font-size: 11px; color: #d8c7b4; margin-top: 4px; }
    .invoice-tag { text-align: right; }
    .invoice-tag span { display: inline-block; padding: 4px 10px; border-radius: 999px; background: rgba(243, 199, 124, 0.16); border: 1px solid rgba(243, 199, 124, 0.35); color: #f3c77c; font-size: 10px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; }
    .invoice-tag p { font-size: 11px; color: #d8c7b4; margin-top: 8px; font-family: monospace; }
    .invoice-body { padding: 28px 32px; }
    .amount-banner { background: #faf8f5; border: 1px solid #ece6dc; border-radius: 14px; padding: 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #6b7280; }
    .amount-value { font-size: 32px; font-weight: 900; margin-top: 6px; color: #5d3513; }
    .status-pill { display: inline-block; margin-top: 8px; padding: 4px 12px; border-radius: 999px; background: #e9f8f0; color: #10b981; font-size: 11px; font-weight: 800; }
    .meta-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .meta-table tr { border-bottom: 1px solid #f0ece6; }
    .meta-table tr:last-child { border-bottom: 0; }
    .meta-table td { padding: 12px 4px; vertical-align: top; }
    .meta-key { color: #6b7280; font-weight: 600; width: 38%; }
    .meta-val { color: #111827; font-weight: 700; text-align: right; word-break: break-all; }
    .mono { font-family: monospace; font-size: 12px; }
    .invoice-footer { background: #faf8f5; border-top: 1px solid #ece6dc; padding: 18px 32px; display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 11px; color: #6b7280; }
    .print-btn { background: #5d3513; color: #ffffff; border: 0; border-radius: 8px; padding: 8px 14px; font-size: 11px; font-weight: 700; cursor: pointer; }
    @media print { body { background: #ffffff; padding: 0; } .invoice-shell { box-shadow: none; border: 0; border-radius: 0; } .print-btn { display: none; } }
  </style>
</head>
<body>
  <div class="invoice-shell">
    <div class="invoice-header">
      <div>
        <div class="brand-mark">CardNEXT INVOICE</div>
        <div class="brand-sub">eSIM Receipt</div>
      </div>
      <div class="invoice-tag">
        <span>${isTopup ? "Top-Up" : "Order"}</span>
        <p>${escapeHtml(txRef)}</p>
      </div>
    </div>

    <div class="invoice-body">
      <div class="amount-banner">
        <div class="amount-label">Debited (${escapeHtml(currentCurrency)})</div>
        <div class="amount-value">${escapeHtml(formattedAmount)}</div>
        <div class="status-pill">${isTopup ? "TOP-UP PAID" : "PAID"}</div>
      </div>

      <table class="meta-table">
        <tr><td class="meta-key">Destination</td><td class="meta-val">${escapeHtml(item.country_name || "eSIM")}</td></tr>
        <tr><td class="meta-key">Plan</td><td class="meta-val">${escapeHtml(item.plan_size || "Standard")}</td></tr>
        <tr><td class="meta-key">ICCID</td><td class="meta-val mono">${escapeHtml(item.iccid || "Pending")}</td></tr>
        <tr><td class="meta-key">Reference</td><td class="meta-val mono">${escapeHtml(txRef)}</td></tr>
        <tr><td class="meta-key">Date</td><td class="meta-val">${escapeHtml(dateStr)}</td></tr>
        <tr><td class="meta-key">User</td><td class="meta-val mono">#${escapeHtml(invoiceAccountId)}</td></tr>
      </table>
    </div>

    <div class="invoice-footer">
      <span>CardNEXT · support@cardnext.ng</span>
      <button type="button" class="print-btn" onclick="window.print()">Print / PDF</button>
    </div>
  </div>
</body>
</html>`;

    try {
      const blob = new Blob([invoiceHtml], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `CardNEXT-eSIM-Invoice-${safeFilenameRef}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("Failed to download CardNEXT eSIM invoice:", err);
    }

    setDownloadedInvoiceKey(invoiceKey);
    setTimeout(() => {
      if (isMountedRef.current) {
        setDownloadedInvoiceKey(prev => (prev === invoiceKey ? "" : prev));
      }
    }, 2500);
  };

  const displayedSims = isGuest ? [] : activeEsims;
  const displayedHistory = isGuest ? [] : purchaseHistory;
  const filteredPackages = esimPackages.filter(pkg => {
    const matchesScope = catalogScope === "all" || pkg.coverageType === catalogScope;
    const query = searchQuery.toLowerCase().trim();
    if (!query) return matchesScope;
    const matchesCountry = pkg.country.toLowerCase().includes(query);
    const matchesSlug = (pkg.slug || "").toLowerCase().includes(query);
    const matchesCode = (pkg.countryCode || "").toLowerCase().includes(query);
    const matchesOperator = pkg.plans.some(
      p => String(p.operatorTitle || "").toLowerCase().includes(query)
    );
    const matchesPlan = pkg.plans.some(
      p =>
        String(p.size || "").toLowerCase().includes(query) ||
        String(p.validity || "").toLowerCase().includes(query)
    );
    return matchesScope && (
      matchesCountry || matchesSlug || matchesCode || matchesOperator || matchesPlan
    );
  });

  const totalSpentNgn = displayedHistory.reduce(
    (sum, item) => sum + (parseFloat(item.price) || 0),
    0
  );

  const effectiveQty = Math.max(1, Math.min(50, Number(orderQuantity) || 1));
  const totalOrderUsd = selectedPlan ? selectedPlan.rawPriceUsd * effectiveQty : 0;
  const totalOrderNgn = selectedPlan ? selectedPlan.rawPriceNgn * effectiveQty : 0;
  const formattedTotalOrder = selectedPlan ? formatUsd(totalOrderUsd) : "";
  const hasImmediateIccid = lastIssuedSims.some(s => Boolean(s?.iccid));

  const activePlatformInfo = extractPlatformInstruction(simInstructions, instructionPlatform);
  const hasRoamingFlag =
    activePlatformInfo?.isRoaming !== null &&
    activePlatformInfo?.isRoaming !== undefined;

  const candidateQrUrl = activePlatformInfo?.qrCodeUrl || qrModalSim?.qrCodeUrl || "";
  const resolvedQrImageUrl = isSafeHttpUrl(candidateQrUrl) ? candidateQrUrl : "";

  const candidateAppleUrl =
    activePlatformInfo?.directUrl && instructionPlatform === "ios"
      ? activePlatformInfo.directUrl
      : qrModalSim?.directAppleInstallationUrl || "";
  const resolvedAppleUrl = isSafeHttpUrl(candidateAppleUrl) ? candidateAppleUrl : "";

  const candidateAndroidUrl =
    activePlatformInfo?.directUrl && instructionPlatform === "android"
      ? activePlatformInfo.directUrl
      : qrModalSim?.directAndroidInstallationUrl || "";
  const resolvedAndroidUrl = isSafeHttpUrl(candidateAndroidUrl) ? candidateAndroidUrl : "";

  const showStoreLoader = isLoadingPackages || (!hasCatalogSettled && esimPackages.length === 0);
  const showSimsLoader = !isGuest && isLoadingHistory && !hasHistorySettled;
  const showHistoryLoader = !isGuest && isLoadingHistory && !hasHistorySettled;

  return (
    <div className="esim-page-container">
      {!isGuest && showPurchaseRain && (
        <div className="purchase-rain-overlay" aria-hidden="true">
          {RAIN_DROPS.map(drop => (
            <span
              key={drop.id}
              className="rain-drop"
              style={{
                left: drop.left,
                height: drop.height,
                opacity: drop.opacity,
                animationDelay: drop.delay,
                animationDuration: drop.duration
              }}
            />
          ))}
        </div>
      )}

      <div className="esim-top-bar">
        <div className="segmented-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "Store"}
            className={`seg-tab-btn ${activeTab === "Store" ? "active" : ""}`}
            onClick={() => setActiveTab("Store")}
          >
            <Globe2 size={14} />
            <span>Store</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "My eSIMs"}
            className={`seg-tab-btn ${activeTab === "My eSIMs" ? "active" : ""}`}
            onClick={() => setActiveTab("My eSIMs")}
          >
            <Smartphone size={14} />
            <span>SIMs ({displayedSims.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "History"}
            className={`seg-tab-btn ${activeTab === "History" ? "active" : ""}`}
            onClick={() => setActiveTab("History")}
          >
            <History size={14} />
            <span>History ({displayedHistory.length})</span>
          </button>
        </div>

        <div className="compact-utility-strip">
          <button
            type="button"
            className="icon-pill-btn"
            onClick={handleTopRefresh}
            disabled={isTopRefreshing}
            title="Sync"
          >
            <RefreshCw size={12.5} className={isTopRefreshing ? "spin" : ""} />
            <span className="pill-label-desktop">Sync</span>
          </button>

          <div className="wallet-compact-pill" title="Wallet">
            <Wallet size={12.5} />
            <b>{formatNgn(isGuest ? 0 : userBalanceNgn)}</b>
          </div>
        </div>
      </div>

      {activeTab === "Store" && (
        <div className="esim-store-layout">
          <div className="card esim-search-card">
            <div className="esim-search-input">
              <Search size={17} />
              <input
                type="text"
                placeholder="Search country, region, or plan..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="clear-search-btn"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="scope-filter-row" role="group" aria-label="Coverage">
              <button
                type="button"
                className={`scope-pill-btn ${catalogScope === "all" ? "active" : ""}`}
                onClick={() => setCatalogScope("all")}
              >
                All
              </button>
              <button
                type="button"
                className={`scope-pill-btn ${catalogScope === "local" ? "active" : ""}`}
                onClick={() => setCatalogScope("local")}
              >
                Local
              </button>
              <button
                type="button"
                className={`scope-pill-btn ${catalogScope === "global" ? "active" : ""}`}
                onClick={() => setCatalogScope("global")}
              >
                Global
              </button>
            </div>
          </div>

          {!showStoreLoader && esimPackages.length > 0 && (
            <div className="catalog-results-meta esim-drop-card" style={{ "--drop-delay": "0ms" }}>
              <span>{filteredPackages.length.toLocaleString()} destinations</span>
              <span>
                {esimPackages.reduce((count, item) => count + (item.plans?.length || 0), 0).toLocaleString()} available plans
              </span>
            </div>
          )}

          {isMockCatalog && (
            <div className="mock-catalog-banner" style={{ marginTop: "4px" }}>
              <AlertCircle size={15} />
              <span>Fallback catalog active.</span>
            </div>
          )}

          {apiError && !showStoreLoader && (
            <div className="error-alert" style={{ marginTop: "6px" }}>
              <AlertCircle size={16} />
              <div className="error-alert-body">
                <span>{apiError}</span>
                <div className="error-action-row">
                  <button
                    type="button"
                    className="error-action-link"
                    onClick={() => fetchCatalog(true)}
                  >
                    Retry Catalog
                  </button>
                </div>
              </div>
            </div>
          )}

          {showStoreLoader ? (
            <SleekCircleLoader label="Loading eSIM plans..." />
          ) : filteredPackages.length === 0 ? (
            <div className="empty-esim-state">
              <Globe2 size={32} />
              <h4>No plans found</h4>
              <p>Try another search or filter.</p>
            </div>
          ) : (
            <div className="esim-grid">
              {filteredPackages.map((pkg, index) => {
                const isExpanded = expandedCardId === pkg.id;
                const startingPrice =
                  pkg.startingPrice ||
                  pkg.plans?.[0]?.price ||
                  `${activeCurrency.symbol || "₦"}5,000`;
                const hasMultiplePlans = (pkg.plans?.length || 0) > 3;
                const dropDelay = `${Math.min(index, 16) * 42}ms`;

                return (
                  <div
                    className={`card esim-card esim-drop-card ${isExpanded ? "expanded" : ""}`}
                    key={pkg.id}
                    style={{ "--drop-delay": dropDelay }}
                  >
                    <div
                      className="esim-card-main"
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? "Hide" : "View"} ${pkg.country} eSIM plans`}
                      onKeyDown={e => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setExpandedCardId(isExpanded ? null : pkg.id);
                        }
                      }}
                      onClick={() => setExpandedCardId(isExpanded ? null : pkg.id)}
                    >
                      <div className="esim-card-header">
                        <span className="country-flag">{pkg.flag}</span>
                        <div className="country-title-meta">
                          <h3>{pkg.country}</h3>
                          <small>
                            <Signal size={11} />{" "}
                            {pkg.coverageType === "global"
                              ? "Global · 4G/5G"
                              : "Local · 4G/5G"}
                          </small>
                        </div>
                      </div>

                      <div className="esim-card-action-row">
                        <div className="starting-price-tag">
                          <span>From</span>
                          <strong>{startingPrice}</strong>
                        </div>
                        <button type="button" className="expand-toggle-btn">
                          {isExpanded ? (
                            <>
                              Hide <ChevronUp size={14} />
                            </>
                          ) : (
                            <>
                              Plans <ChevronDown size={14} />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="plans-drawer">
                        <div className="drawer-header-row">
                          <p className="drawer-title">Plans ({currentCurrency})</p>
                          {hasMultiplePlans && (
                            <span className="drawer-scroll-hint">Scroll ↕</span>
                          )}
                        </div>
                        <div className="plans-list">
                          {pkg.plans.map((plan, idx) => (
                            <div className="plan-item" key={plan.id || idx}>
                              <div className="plan-meta">
                                <strong>{plan.size}</strong>
                                <span>{plan.validity}</span>
                                {plan.isFairUsagePolicy && (
                                  <span className="fup-note">{plan.fairUsagePolicy}</span>
                                )}
                              </div>
                              <div className="plan-buy">
                                <strong>{plan.price}</strong>
                                <button
                                  type="button"
                                  className="buy-plan-btn"
                                  onClick={e => {
                                    e.stopPropagation();
                                    pendingBuyIdempotencyKeyRef.current = "";
                                    setSelectedPackage(pkg);
                                    setSelectedPlan(plan);
                                    setOrderQuantity(1);
                                    setOrderDescription("");
                                    setBrandSettingsName("");
                                    setPurchaseError("");
                                    setPurchaseErrorCode("");
                                    setPurchaseSuccess(false);
                                    setLastIssuedSims([]);
                                  }}
                                >
                                  Buy
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "My eSIMs" && (
        <div className="my-esims-layout">
          {showSimsLoader ? (
            <SleekCircleLoader label="Loading SIMs..." />
          ) : displayedSims.length === 0 ? (
            <div className="empty-esim-state">
              <Smartphone size={32} />
              <h4>No eSIMs</h4>
              <p>{isGuest ? "Sign in to view SIMs." : "Buy a plan to start."}</p>
              <button
                type="button"
                className="seg-tab-btn active"
                onClick={() => setActiveTab("Store")}
              >
                Store
              </button>
            </div>
          ) : (
            <div className="my-esims-grid">
              {displayedSims.map((sim, index) => {
                const usagePercent =
                  sim.dataTotal > 0
                    ? Math.min(100, Math.round((sim.dataUsed / sim.dataTotal) * 100))
                    : 0;
                const isRefreshing = refreshingIccid === sim.iccid;
                const usageError = sim.iccid ? usageErrorByIccid[sim.iccid] : "";
                const dropDelay = `${Math.min(index, 12) * 55}ms`;

                return (
                  <div
                    className="card my-sim-card esim-drop-card"
                    key={sim.id}
                    style={{ "--drop-delay": dropDelay }}
                  >
                    <div className="sim-card-top">
                      <div className="sim-flag-wrap">
                        <span className="sim-flag">{sim.flag}</span>
                        <div>
                          <h4>{sim.country}</h4>
                          <small>{sim.iccid || "Pending ICCID"}</small>
                        </div>
                      </div>
                      <span className={`sim-status-pill ${sim.status.toLowerCase()}`}>
                        {sim.status}
                      </span>
                    </div>

                    <div className="data-usage-box">
                      <div className="usage-labels">
                        <span>{sim.plan}</span>
                        <strong>
                          {sim.dataUsed} / {sim.dataTotal} GB ({usagePercent}%)
                        </strong>
                      </div>
                      <div className="progress-bar-bg">
                        <div
                          className="progress-bar-fill"
                          style={{ width: `${usagePercent}%` }}
                        />
                      </div>
                    </div>

                    {usageError && (
                      <div className="instructions-notice-row" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <AlertCircle size={13} />
                        <span>{usageError}</span>
                      </div>
                    )}

                    <div className="sim-meta-footer">
                      <span>
                        <b>{sim.expiry}</b>
                      </span>
                      <div className="sim-card-actions">
                        <button
                          type="button"
                          className="qr-button"
                          onClick={() => refreshSimUsage(sim)}
                          disabled={isRefreshing || !sim.iccid}
                          title="Usage"
                        >
                          <RefreshCw size={12} className={isRefreshing ? "spin" : ""} />{" "}
                          Usage
                        </button>
                        <button
                          type="button"
                          className="qr-button topup-btn"
                          onClick={() => openTopupModal(sim)}
                          disabled={!sim.iccid}
                        >
                          <PlusCircle size={12} /> Top Up
                        </button>
                        <button
                          type="button"
                          className="qr-button install-btn"
                          onClick={() => {
                            setInstructionsError("");
                            setQrModalSim(sim);
                          }}
                          disabled={!sim.iccid}
                        >
                          <Download size={12} /> QR
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "History" && (
        <div className="history-layout">
          <div className="card history-card-container">
            <div className="history-top-banner">
              <div>
                <h3>History</h3>
                <p className="history-sub">Orders, summaries &amp; invoices.</p>
              </div>
              {displayedHistory.length > 0 && (
                <div className="history-summary-chips">
                  <span className="history-chip">
                    Orders: <b>{displayedHistory.length}</b>
                  </span>
                  <span className="history-chip accent">
                    Spent ({currentCurrency}): <b>{formatNgn(totalSpentNgn)}</b>
                  </span>
                </div>
              )}
            </div>

            {showHistoryLoader ? (
              <SleekCircleLoader label="Loading history..." />
            ) : displayedHistory.length === 0 ? (
              <p className="no-history">
                {isGuest ? "Sign in to view history." : "No orders yet."}
              </p>
            ) : (
              <div className="history-feed">
                {displayedHistory.map((item, idx) => {
                  const isTopup = item.status === "TOPUP_SUCCESS";
                  const createdDate = item.created_at ? new Date(item.created_at) : null;
                  const formattedDate =
                    createdDate && !Number.isNaN(createdDate.getTime())
                      ? createdDate.toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric"
                        })
                      : "—";
                  const formattedTime =
                    createdDate && !Number.isNaN(createdDate.getTime())
                      ? createdDate.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit"
                        })
                      : "";
                  const txRef =
                    item.transaction_ref ||
                    item.tx_ref ||
                    item.reference ||
                    `ORD-${item.id || idx}`;
                  const itemKey = String(item.id ?? `${txRef}-${idx}`);
                  const ngnAmount = parseFloat(item.price) || 0;
                  const flag = getFlagFromCountryName(item.country_name);
                  const isSummaryOpen = openSummaryKey === itemKey;
                  const dropDelay = `${Math.min(idx, 12) * 48}ms`;

                  return (
                    <div
                      className="history-entry-card esim-drop-card"
                      key={itemKey}
                      style={{ "--drop-delay": dropDelay }}
                    >
                      <div className="history-entry-header">
                        <div className="history-entry-title-wrap">
                          <span className="history-flag">{flag}</span>
                          <div className="history-title-stack">
                            <div className="history-name-line">
                              <b>{item.country_name || "eSIM"}</b>
                              <span
                                className={`sim-status-pill ${isTopup ? "topup" : "active"}`}
                              >
                                {isTopup ? "Top-Up" : "Done"}
                              </span>
                            </div>
                            <span className="history-plan-sub">
                              <strong>{item.plan_size || "Standard"}</strong> ·{" "}
                              {formattedDate}
                              {formattedTime ? ` · ${formattedTime}` : ""}
                            </span>
                          </div>
                        </div>

                        <div className="history-amount-actions-wrap">
                          <div className="history-amount-block">
                            <strong>{formatNgn(ngnAmount)}</strong>
                            {currentCurrency !== "NGN" && (
                              <small>₦{ngnAmount.toLocaleString()}</small>
                            )}
                          </div>
                          <button
                            type="button"
                            className={`tx-summary-btn ${isSummaryOpen ? "active" : ""}`}
                            onClick={() =>
                              setOpenSummaryKey(prev => (prev === itemKey ? null : itemKey))
                            }
                          >
                            <FileText size={12} /> <span>Summary</span>
                          </button>
                          <button
                            type="button"
                            className="invoice-download-btn"
                            onClick={() => handleDownloadEsimInvoice(item, itemKey)}
                          >
                            {downloadedInvoiceKey === itemKey ? (
                              <>
                                <Check size={12} /> <span>Saved</span>
                              </>
                            ) : (
                              <>
                                <Download size={12} /> <span>Invoice</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {isSummaryOpen && (
                        <div className="tx-single-summary-box">
                          <div className="tx-single-summary-head">
                            <span>Summary</span>
                            <code>{txRef}</code>
                          </div>
                          <p className="tx-single-summary-text">
                            {isTopup ? "Top-up" : "Order"} ·{" "}
                            <b>{item.country_name || "eSIM"}</b> ({item.plan_size || "Standard"}) ·{" "}
                            <b>{formatNgn(ngnAmount)}</b> · {formattedDate}
                            {item.iccid ? (
                              <>
                                {" "}
                                · ICCID <code>{item.iccid}</code>
                              </>
                            ) : null}
                          </p>
                        </div>
                      )}

                      <div className="history-entry-meta-grid">
                        <div className="history-meta-cell">
                          <span className="meta-label">ICCID</span>
                          <div className="meta-value-with-copy">
                            <code>{item.iccid || "Pending"}</code>
                            {item.iccid && (
                              <button
                                type="button"
                                className="copy-mini-btn"
                                onClick={() =>
                                  copyText(item.iccid, `hist-iccid-${itemKey}`)
                                }
                                title="Copy"
                              >
                                {copiedField === `hist-iccid-${itemKey}` ? (
                                  <Check size={11} />
                                ) : (
                                  <Copy size={11} />
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="history-meta-cell">
                          <span className="meta-label">Ref</span>
                          <div className="meta-value-with-copy">
                            <code>{txRef}</code>
                            <button
                              type="button"
                              className="copy-mini-btn"
                              onClick={() =>
                                copyText(String(txRef), `hist-ref-${itemKey}`)
                              }
                              title="Copy"
                            >
                              {copiedField === `hist-ref-${itemKey}` ? (
                                <Check size={11} />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="history-meta-cell">
                          <span className="meta-label">Debit ({currentCurrency})</span>
                          <div className="meta-plain-value">
                            <b>{formatNgn(ngnAmount)}</b>
                            {currentCurrency !== "NGN" && (
                              <small className="meta-sub-currency">
                                (₦{ngnAmount.toLocaleString()})
                              </small>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-fab"
          onClick={scrollToTop}
          aria-label="Top"
          title="Top"
        >
          <ArrowUp size={18} />
        </button>
      )}

      {selectedPackage && selectedPlan && (
        <div className="modal-overlay" onClick={closePurchaseModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="modal-kicker">
                  {isGuest ? `PREVIEW (${currentCurrency})` : `CHECKOUT (${currentCurrency})`}
                </span>
                <h2>
                  {selectedPackage.flag} {selectedPackage.country}
                </h2>
                <p>
                  {selectedPlan.size} · {selectedPlan.validity}
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={closePurchaseModal}
              >
                <X size={19} />
              </button>
            </div>

            {purchaseError && (
              <div className="error-alert classy-low-balance-alert">
                <AlertCircle size={16} />
                <div className="error-alert-body">
                  <span>{purchaseError}</span>
                  {purchaseErrorCode === "83" && (
                    <button
                      type="button"
                      className="error-action-link"
                      onClick={() => {
                        closePurchaseModal();
                        setActiveTab("My eSIMs");
                      }}
                    >
                      View SIMs
                    </button>
                  )}
                </div>
              </div>
            )}

            {!isGuest && purchaseSuccess ? (
              <div className="success-state-box">
                <div className="success-icon">
                  <Check size={28} />
                </div>
                <h3>
                  {!hasImmediateIccid
                    ? "Provisioning eSIM"
                    : lastIssuedSims.length > 1
                      ? `${lastIssuedSims.length} eSIMs Ready`
                      : "eSIM Ready"}
                </h3>
                <p>
                  {hasImmediateIccid
                    ? "Wallet updated."
                    : "Your eSIM is being prepared. Check back shortly in My SIMs."}
                  {lastTxRef && (
                    <>
                      <br />
                      <code>{lastTxRef}</code>
                    </>
                  )}
                </p>
                {lastIssuedSims.length > 0 && (
                  <div className="issued-sims-list">
                    {lastIssuedSims.map((issued, idx) => (
                      <div key={issued.iccid || idx} className="issued-sim-chip">
                        <span>
                          <code>{issued.iccid || "Provisioning"}</code>
                        </span>
                        {issued.iccid && (
                          <button
                            type="button"
                            className="qr-button install-btn"
                            onClick={() => {
                              const fallbackUrls = buildDirectInstallUrls(
                                issued.lpa,
                                issued.matchingCode,
                                issued.iccid
                              );
                              setInstructionsError("");
                              setQrModalSim({
                                country: selectedPackage.country,
                                flag: selectedPackage.flag,
                                iccid: issued.iccid,
                                lpa: issued.lpa,
                                matchingCode: issued.matchingCode,
                                qrCodeUrl: isSafeHttpUrl(issued.qrCodeUrl) ? issued.qrCodeUrl : "",
                                directAppleInstallationUrl: isSafeHttpUrl(issued.directAppleInstallationUrl)
                                  ? issued.directAppleInstallationUrl
                                  : fallbackUrls.appleUrl,
                                directAndroidInstallationUrl: isSafeHttpUrl(issued.directAndroidInstallationUrl)
                                  ? issued.directAndroidInstallationUrl
                                  : fallbackUrls.androidUrl
                              });
                              closePurchaseModal();
                            }}
                          >
                            QR
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  className="modal-submit"
                  onClick={() => {
                    closePurchaseModal();
                    setActiveTab("My eSIMs");
                  }}
                >
                  My SIMs
                </button>
              </div>
            ) : (
              <>
                <div className="booking-summary-box">
                  <div className="summary-row">
                    <span>Plan</span>
                    <strong>
                      {selectedPlan.size} · {selectedPlan.validity}
                    </strong>
                  </div>
                  <div className="summary-row">
                    <span>Unit</span>
                    <strong>{selectedPlan.price}</strong>
                  </div>
                  <div className="summary-row align-center">
                    <span>Qty (1–50)</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={effectiveQty}
                      onChange={e => {
                        const raw = parseInt(e.target.value, 10);
                        setOrderQuantity(
                          Number.isFinite(raw) ? Math.max(1, Math.min(50, raw)) : 1
                        );
                      }}
                      className="qty-inline-input"
                    />
                  </div>
                  <div className="order-optional-fields">
                    <input
                      type="text"
                      maxLength={255}
                      placeholder="Note (optional)"
                      value={orderDescription}
                      onChange={e => setOrderDescription(e.target.value)}
                      className="optional-meta-input"
                    />
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="Brand name (optional)"
                      value={brandSettingsName}
                      onChange={e => setBrandSettingsName(e.target.value)}
                      className="optional-meta-input"
                    />
                  </div>
                  {selectedPlan.isFairUsagePolicy && (
                    <div className="summary-row">
                      <span>FUP</span>
                      <span style={{ maxWidth: "62%", textAlign: "right" }}>
                        {selectedPlan.fairUsagePolicy}
                      </span>
                    </div>
                  )}
                  <div className="summary-row">
                    <span>Fee</span>
                    <span style={{ color: "#10b981", fontWeight: 600 }}>Free</span>
                  </div>
                  <div className="summary-row total">
                    <span>Est. Total</span>
                    <strong>
                      {formattedTotalOrder}
                      {currentCurrency !== "NGN" && (
                        <small
                          style={{
                            display: "block",
                            fontSize: "11px",
                            color: "#6b7280",
                            fontWeight: 500
                          }}
                        >
                          ~₦{totalOrderNgn.toLocaleString()}
                        </small>
                      )}
                    </strong>
                  </div>
                </div>

                <p className="secure-note">
                  <ShieldCheck size={14} /> Server-verified pricing &amp; instant debit.
                </p>

                <button
                  type="button"
                  className="modal-submit"
                  onClick={handlePurchase}
                  disabled={isPurchasing}
                >
                  {isPurchasing ? (
                    <span className="btn-loading">
                      <Loader2 size={16} className="spin" /> Paying...
                    </span>
                  ) : (
                    `Pay ${formattedTotalOrder}`
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {!isGuest && qrModalSim && (
        <div
          className="modal-overlay"
          onClick={() => {
            setQrModalSim(null);
            setSimInstructions(null);
            setInstructionsError("");
          }}
        >
          <div className="modal qr-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ textAlign: "left" }}>
                <span className="modal-kicker">INSTALL</span>
                <h2>
                  {qrModalSim.flag} {qrModalSim.country}
                </h2>
                <p>QR, direct link, or manual code.</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => {
                  setQrModalSim(null);
                  setSimInstructions(null);
                  setInstructionsError("");
                }}
              >
                <X size={19} />
              </button>
            </div>

            <div className="instructions-controls-bar">
              <div className="platform-toggle-group" role="tablist" aria-label="Platform">
                <button
                  type="button"
                  role="tab"
                  aria-selected={instructionPlatform === "ios"}
                  className={`platform-toggle-btn ${instructionPlatform === "ios" ? "active" : ""}`}
                  onClick={() => setInstructionPlatform("ios")}
                >
                  iOS
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={instructionPlatform === "android"}
                  className={`platform-toggle-btn ${instructionPlatform === "android" ? "active" : ""}`}
                  onClick={() => setInstructionPlatform("android")}
                >
                  Android
                </button>
              </div>

              <select
                className="lang-select-input"
                aria-label="Language"
                value={instructionLang}
                onChange={e => setInstructionLang(e.target.value)}
              >
                <option value="en">EN</option>
                <option value="fr">FR</option>
                <option value="es">ES</option>
                <option value="de">DE</option>
                <option value="ar">AR</option>
              </select>
            </div>

            {isLoadingInstructions && (
              <div className="instructions-status-row">
                <Loader2 size={14} className="spin" />
                <span>Loading steps...</span>
              </div>
            )}

            {!isLoadingInstructions && instructionsError && (
              <div className="instructions-notice-row">
                <span>{instructionsError}</span>
              </div>
            )}

            <div className="qr-box">
              {resolvedQrImageUrl && (
                <img src={resolvedQrImageUrl} alt="QR" />
              )}

              {(resolvedAppleUrl || resolvedAndroidUrl) && (
                <div className="direct-install-actions">
                  {resolvedAppleUrl && (
                    <a
                      href={resolvedAppleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="direct-install-btn apple"
                    >
                      <span>iOS 17.4+</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                  {resolvedAndroidUrl && (
                    <a
                      href={resolvedAndroidUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="direct-install-btn android"
                    >
                      <span>Android 10+</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              )}

              <div className="manual-codes-wrap">
                <div className="manual-code-row">
                  <span>
                    <b>SM-DP+:</b>{" "}
                    {activePlatformInfo?.manualAddress || qrModalSim.lpa}
                  </span>
                  <button
                    type="button"
                    className="copy-mini-btn"
                    onClick={() =>
                      copyText(
                        activePlatformInfo?.manualAddress || qrModalSim.lpa,
                        "lpa"
                      )
                    }
                  >
                    {copiedField === "lpa" ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
                <div className="manual-code-row">
                  <span>
                    <b>Code:</b> {qrModalSim.matchingCode}
                  </span>
                  <button
                    type="button"
                    className="copy-mini-btn"
                    onClick={() => copyText(qrModalSim.matchingCode, "code")}
                  >
                    {copiedField === "code" ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
                <div className="manual-code-row">
                  <span>
                    <b>ICCID:</b> {qrModalSim.iccid}
                  </span>
                  <button
                    type="button"
                    className="copy-mini-btn"
                    onClick={() => copyText(qrModalSim.iccid, "iccid")}
                  >
                    {copiedField === "iccid" ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="qr-steps">
              <div className="steps-section-title">
                {instructionPlatform === "ios" ? "iOS Steps" : "Android Steps"}
                {simInstructions?.language ? ` · ${simInstructions.language}` : ""}
              </div>

              {(activePlatformInfo?.qrSteps?.length > 0
                ? activePlatformInfo.qrSteps
                : [
                    "Tap link or scan QR in SIM settings.",
                    "Or enter SM-DP+ and Code manually.",
                    "Turn Data Roaming on."
                  ]
              ).map((stepText, idx) => (
                <p key={`step-${idx}`}>
                  <b>{idx + 1}.</b> {stepText}
                </p>
              ))}

              {activePlatformInfo?.manualSteps?.length > 0 && (
                <div className="steps-sub-group">
                  <div className="steps-section-title">Manual</div>
                  {activePlatformInfo.manualSteps.map((stepText, idx) => (
                    <p key={`man-${idx}`}>
                      <b>{idx + 1}.</b> {stepText}
                    </p>
                  ))}
                </div>
              )}

              {(activePlatformInfo?.networkSteps?.length > 0 ||
                activePlatformInfo?.apnValue ||
                hasRoamingFlag) && (
                <div className="steps-sub-group">
                  <div className="steps-section-title">APN &amp; Network</div>
                  {(activePlatformInfo?.apnValue || hasRoamingFlag) && (
                    <div className="network-tags-row">
                      {activePlatformInfo?.apnValue && (
                        <span className="net-badge">
                          APN: <b>{activePlatformInfo.apnValue}</b>
                          {activePlatformInfo?.apnType
                            ? ` (${activePlatformInfo.apnType})`
                            : ""}
                        </span>
                      )}
                      {hasRoamingFlag && (
                        <span className="net-badge">
                          Roaming: <b>{activePlatformInfo?.isRoaming ? "On" : "Off"}</b>
                        </span>
                      )}
                    </div>
                  )}
                  {activePlatformInfo?.networkSteps?.map((stepText, idx) => (
                    <p key={`net-${idx}`}>
                      <b>{idx + 1}.</b> {stepText}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!isGuest && topupModalSim && (
        <div className="modal-overlay" onClick={() => setTopupModalSim(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="modal-kicker">TOP UP</span>
                <h2>
                  {topupModalSim.flag} {topupModalSim.country}
                </h2>
                <p>{topupModalSim.iccid}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setTopupModalSim(null)}
              >
                <X size={19} />
              </button>
            </div>

            {topupError && (
              <div className="error-alert classy-low-balance-alert">
                <AlertCircle size={16} />
                <div className="error-alert-body">
                  <span>{topupError}</span>
                  <div className="error-action-row">
                    {topupErrorCode === "83" && (
                      <button
                        type="button"
                        className="error-action-link"
                        onClick={() => {
                          setTopupModalSim(null);
                          setActiveTab("History");
                        }}
                      >
                        History
                      </button>
                    )}
                    {topupErrorCode === "73" && (
                      <button
                        type="button"
                        className="error-action-link"
                        onClick={() => {
                          setTopupModalSim(null);
                          setActiveTab("Store");
                        }}
                      >
                        New eSIM
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {topupSuccess ? (
              <div className="success-state-box">
                <div className="success-icon">
                  <Check size={28} />
                </div>
                <h3>Top-Up Done</h3>
                <p>Data added to your eSIM.</p>
                <button
                  type="button"
                  className="modal-submit"
                  onClick={() => setTopupModalSim(null)}
                >
                  Done
                </button>
              </div>
            ) : isLoadingTopups ? (
              <SleekCircleLoader label="Loading top-ups..." />
            ) : (
              <>
                <div className="plans-list">
                  {topupPackages.map(tp => {
                    const isPicked = selectedTopup?.id === tp.id;
                    return (
                      <div
                        key={tp.id}
                        className="plan-item"
                        style={{
                          cursor: "pointer",
                          borderColor: isPicked ? "#5d3513" : "#e5e7eb",
                          background: isPicked ? "#fdf5ef" : "#fff"
                        }}
                        onClick={() => {
                          setSelectedTopup(tp);
                          setTopupError("");
                          setTopupErrorCode("");
                        }}
                      >
                        <div className="plan-meta">
                          <strong>{tp.data}</strong>
                          <span>{tp.validity}</span>
                        </div>
                        <div className="plan-buy">
                          <strong>{formatUsd(tp.rawPriceUsd)}</strong>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {selectedTopup && (
                  <button
                    type="button"
                    className="modal-submit"
                    onClick={handleConfirmTopup}
                    disabled={isProcessingTopup}
                  >
                    {isProcessingTopup ? (
                      <span className="btn-loading">
                        <Loader2 size={16} className="spin" /> Topping Up...
                      </span>
                    ) : (
                      `Top Up (${formatUsd(selectedTopup.rawPriceUsd)})`
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <style>{`
        .esim-page-container { display: flex; flex-direction: column; gap: 14px; width: 100%; box-sizing: border-box; font-family: inherit; position: relative; }
        .esim-page-container input, .esim-page-container textarea, .esim-page-container select { font-size: 16px; }
        .purchase-rain-overlay { position: fixed; inset: 0; pointer-events: none; z-index: 1200; overflow: hidden; background: radial-gradient(circle at 50% 10%, rgba(243, 223, 202, 0.08), transparent 70%); }
        .rain-drop { position: absolute; top: -30px; width: 1.5px; border-radius: 999px; background: linear-gradient(180deg, rgba(255, 255, 255, 0) 0%, rgba(217, 167, 115, 0.85) 65%, rgba(255, 255, 255, 0.95) 100%); animation-name: rainFall; animation-timing-function: linear; animation-iteration-count: infinite; }
        @keyframes rainFall { 0% { transform: translate3d(0, -24px, 0); } 100% { transform: translate3d(-12px, 105vh, 0); } }

        /* Dark-brown concentric circle loader */
        .sleek-loader-wrap { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 15px; padding: 64px 16px; min-height: 220px; }
        .sleek-circle-loader { position: relative; width: 56px; height: 56px; display: grid; place-items: center; }
        .sleek-circle-loader .ring { position: absolute; border-radius: 50%; border-style: solid; border-color: transparent; }
        .sleek-circle-loader .ring-outer { inset: 0; border-width: 3px; border-top-color: #3b1f0e; border-right-color: rgba(59, 31, 14, 0.22); animation: sleekSpinCW 0.95s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite; }
        .sleek-circle-loader .ring-mid { inset: 8px; border-width: 2.5px; border-bottom-color: #5d3513; border-left-color: rgba(93, 53, 19, 0.25); animation: sleekSpinCCW 0.78s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite; }
        .sleek-circle-loader .ring-inner { inset: 16px; border-width: 2px; border-top-color: #241107; animation: sleekSpinCW 0.58s linear infinite; }
        .sleek-circle-loader .ring-core { width: 7px; height: 7px; border-radius: 50%; background: #3b1f0e; animation: sleekPulse 1.05s ease-in-out infinite; }
        .sleek-loader-label { font-size: 12.5px; font-weight: 700; color: #3b1f0e; letter-spacing: 0.2px; }
        @keyframes sleekSpinCW { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes sleekSpinCCW { from { transform: rotate(360deg); } to { transform: rotate(0deg); } }
        @keyframes sleekPulse { 0%, 100% { transform: scale(0.8); opacity: 0.65; } 50% { transform: scale(1.25); opacity: 1; } }

        /* Synced cascading fall-in entrance */
        .esim-drop-card {
          opacity: 0;
          transform: translate3d(0, -18px, 0) scale(0.98);
          animation: esimDropIn 0.48s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          animation-delay: var(--drop-delay, 0ms);
          will-change: transform, opacity;
        }
        @keyframes esimDropIn {
          0% { opacity: 0; transform: translate3d(0, -18px, 0) scale(0.98); }
          70% { opacity: 1; transform: translate3d(0, 2px, 0) scale(1.005); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .esim-drop-card { opacity: 1; transform: none; animation: none; }
        }

        .scroll-top-fab { position: fixed; right: 20px; bottom: 20px; width: 40px; height: 40px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.22); background: #5d3513; color: #fff; display: grid; place-items: center; cursor: pointer; z-index: 950; box-shadow: 0 10px 24px rgba(43, 29, 12, 0.28); transition: all .2s cubic-bezier(0.16, 1, 0.3, 1); animation: fabPopIn 0.2s ease-out; }
        .scroll-top-fab:hover { background: #42250d; transform: translateY(-3px); box-shadow: 0 14px 28px rgba(43, 29, 12, 0.36); }
        @keyframes fabPopIn { from { opacity: 0; transform: translateY(10px) scale(0.92); } to { opacity: 1; transform: translateY(0) scale(1); } }
        .esim-top-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 1px solid #e5e7eb; }
        .segmented-tabs { display: inline-flex; align-items: center; background: #f3f0ea; padding: 3px; border-radius: 11px; border: 1px solid #e6e1d8; gap: 2px; }
        .seg-tab-btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border-radius: 8.5px; border: 0; background: transparent; color: #6b7280; font-size: 12px; font-weight: 700; cursor: pointer; transition: all .18s ease; white-space: nowrap; }
        .seg-tab-btn.active { background: #5d3513; color: #fff; box-shadow: 0 3px 10px rgba(93, 53, 19, 0.2); }
        .compact-utility-strip { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .icon-pill-btn { display: inline-flex; align-items: center; gap: 5px; padding: 7px 10px; background: #fff; border: 1px solid #e5e7eb; border-radius: 9.5px; font-size: 11.5px; color: #374151; font-weight: 700; cursor: pointer; white-space: nowrap; }
        .icon-pill-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .wallet-compact-pill { display: inline-flex; align-items: center; gap: 5px; padding: 7px 11px; background: #fdf8f3; border: 1px solid #e8d5c2; border-radius: 9.5px; font-size: 11.5px; color: #5d3513; font-weight: 650; white-space: nowrap; }
        .wallet-compact-pill b { font-weight: 800; }
        .esim-store-layout, .my-esims-layout, .history-layout { display: flex; flex-direction: column; gap: 10px; width: 100%; }
        .esim-search-card { padding: 10px 12px; overflow: hidden; display: flex; flex-direction: column; gap: 8px; }
        .esim-search-input { display: flex; align-items: center; gap: 9px; height: 42px; padding: 0 12px; border: 1px solid #e5e7eb; border-radius: 10px; background: #fcfbf9; width: 100%; min-width: 0; box-sizing: border-box; }
        .esim-search-input input { border: 0; outline: 0; width: 100%; min-width: 0; background: transparent; font-size: 16px; color: #111827; }
        .clear-search-btn { border: 0; background: #f3f0ea; color: #6b7280; width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center; cursor: pointer; }
        .scope-filter-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .scope-pill-btn { padding: 5px 10px; border-radius: 8px; border: 1px solid #e5e7eb; background: #faf9f6; color: #4b5563; font-size: 11px; font-weight: 700; cursor: pointer; }
        .scope-pill-btn.active { background: #5d3513; color: #fff; border-color: #5d3513; }
        .mock-catalog-banner { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #fffbeb; border: 1px solid #fde68a; color: #92400e; border-radius: 11px; font-size: 12px; font-weight: 600; }
        .catalog-results-meta { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; color: #78716c; font-size: 11px; font-weight: 650; }
        .esim-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 245px), 1fr)); gap: 13px; align-items: start; }
        @media (max-width: 640px) { .esim-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } }
        .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 13px; box-shadow: 0 3px 14px rgba(0,0,0,0.02); box-sizing: border-box; }
        .esim-card { display: flex; flex-direction: column; overflow: hidden; }
        .esim-card.expanded { border-color: #5d3513; }
        .esim-card-main { padding: 14px 15px; cursor: pointer; display: flex; flex-direction: column; gap: 10px; }
        .esim-card-header { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .country-flag { font-size: 24px; line-height: 1; flex-shrink: 0; }
        .country-title-meta { min-width: 0; flex: 1; }
        .country-title-meta h3 { margin: 0 0 2px; font-size: 13.5px; font-weight: 750; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .country-title-meta small { display: flex; align-items: center; gap: 4px; color: #6b7280; font-size: 10px; }
        .esim-card-action-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; border-top: 1px solid #f3f4f6; padding-top: 8px; }
        .starting-price-tag span { display: block; font-size: 8.5px; color: #9ca3af; font-weight: 650; text-transform: uppercase; }
        .starting-price-tag strong { font-size: 12px; color: #5d3513; font-weight: 800; }
        .expand-toggle-btn { display: inline-flex; align-items: center; gap: 3px; padding: 5px 8.5px; border-radius: 7.5px; background: #fdf5ef; color: #5d3513; font-size: 10.5px; font-weight: 700; border: 0; cursor: pointer; }
        .plans-drawer { background: #faf9f6; border-top: 1px solid #e5e7eb; padding: 10px 11px 12px; display: flex; flex-direction: column; gap: 7px; }
        .drawer-header-row { display: flex; align-items: center; justify-content: space-between; }
        .drawer-title { margin: 0; font-size: 9.5px; font-weight: 700; color: #6b7280; text-transform: uppercase; }
        .drawer-scroll-hint { font-size: 9.5px; color: #9ca3af; }
        .plans-list { display: flex; flex-direction: column; gap: 6px; max-height: 300px; overflow-y: auto; }
        .plan-item { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 8px 9px; border: 1px solid #e5e7eb; border-radius: 9px; background: #fff; }
        .plan-meta { display: flex; flex-direction: column; gap: 1px; }
        .plan-meta strong { font-size: 11.5px; color: #111827; }
        .plan-meta span { font-size: 9.5px; color: #6b7280; }
        .fup-note { color: #92400e !important; font-weight: 600 !important; }
        .plan-buy { display: flex; align-items: center; gap: 6px; }
        .plan-buy strong { font-size: 11px; color: #5d3513; }
        .buy-plan-btn { padding: 4.5px 8.5px; border-radius: 7px; background: #5d3513; color: #fff; font-size: 10px; font-weight: 700; border: 0; cursor: pointer; }
        .loading-state, .empty-esim-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 50px 16px; color: #6b7280; font-size: 13px; text-align: center; }
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { 100% { transform: rotate(360deg); } }
        .my-esims-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
        @media (max-width: 768px) { .my-esims-grid { grid-template-columns: 1fr; gap: 10px; } }
        .my-sim-card { display: flex; flex-direction: column; gap: 12px; padding: 15px; }
        .sim-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .sim-flag-wrap { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .sim-flag { font-size: 24px; }
        .sim-card-top h4 { margin: 0 0 2px; font-size: 13.5px; font-weight: 750; }
        .sim-card-top small { color: #6b7280; font-size: 10px; font-family: monospace; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 175px; }
        .sim-status-pill { padding: 4px 9px; border-radius: 7px; font-size: 10px; font-weight: 700; }
        .sim-status-pill.active { background: #e9f8f0; color: #10b981; }
        .sim-status-pill.topup { background: #eff6ff; color: #2563eb; }
        .sim-status-pill.expired, .sim-status-pill.failed { background: #fef2f2; color: #dc2626; }
        .sim-status-pill.provisioning { background: #fffbeb; color: #92400e; }
        .data-usage-box { display: flex; flex-direction: column; gap: 7px; background: #faf9f6; padding: 11px; border-radius: 10px; }
        .usage-labels { display: flex; justify-content: space-between; font-size: 11px; color: #6b7280; gap: 8px; }
        .progress-bar-bg { height: 7px; border-radius: 4px; background: #e5e3db; overflow: hidden; }
        .progress-bar-fill { height: 100%; background: #5d3513; border-radius: 4px; }
        .sim-meta-footer { display: flex; align-items: center; justify-content: space-between; border-top: 1px solid #e5e7eb; padding-top: 10px; font-size: 11px; color: #6b7280; gap: 6px; flex-wrap: wrap; }
        .sim-card-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
        .qr-button { display: inline-flex; align-items: center; gap: 4px; padding: 6px 9px; border-radius: 8px; background: #f5f3ef; color: #111827; font-size: 10.5px; font-weight: 650; cursor: pointer; border: 0; }
        .qr-button:disabled { opacity: 0.5; cursor: not-allowed; }
        .qr-button.topup-btn { background: #fdf5ef; color: #5d3513; }
        .qr-button.install-btn { background: #5d3513; color: #fff; }
        .history-card-container { padding: 18px; display: flex; flex-direction: column; gap: 13px; }
        .history-top-banner { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-bottom: 11px; border-bottom: 1px solid #f0ece4; }
        .history-summary-chips { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .history-chip { padding: 6px 11px; border-radius: 9px; background: #faf9f6; border: 1px solid #e5e7eb; font-size: 11px; color: #4b5563; }
        .history-chip.accent { background: #fdf5ef; border-color: #ead3bc; color: #5d3513; }
        .history-feed { display: flex; flex-direction: column; gap: 9px; }
        .history-entry-card { border: 1px solid #ece8e0; background: #fff; border-radius: 12px; padding: 13px 15px; display: flex; flex-direction: column; gap: 10px; }
        .history-entry-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
        .history-entry-title-wrap { display: flex; align-items: center; gap: 10px; flex: 1 1 240px; }
        .history-flag { font-size: 22px; }
        .history-title-stack { display: flex; flex-direction: column; gap: 2px; }
        .history-name-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .history-plan-sub { font-size: 11px; color: #6b7280; }
        .history-amount-actions-wrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .history-amount-block { text-align: right; display: flex; flex-direction: column; }
        .history-amount-block strong { font-size: 14px; color: #5d3513; }
        .history-amount-block small { font-size: 10px; color: #6b7280; }
        .tx-summary-btn, .invoice-download-btn { display: inline-flex; align-items: center; gap: 5px; padding: 7px 10px; border-radius: 8.5px; border: 1px solid #e5e7eb; background: #faf9f6; color: #374151; font-size: 11px; font-weight: 750; cursor: pointer; }
        .invoice-download-btn { border-color: #e2cbb5; background: #fdf5ef; color: #5d3513; }
        .tx-single-summary-box { background: #faf8f4; border: 1px solid #e8dfd1; border-radius: 10px; padding: 10px 12px; }
        .tx-single-summary-head { display: flex; justify-content: space-between; font-size: 10px; font-weight: 800; color: #5d3513; margin-bottom: 4px; }
        .tx-single-summary-text { margin: 0; font-size: 11.5px; color: #374151; }
        .history-entry-meta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; padding-top: 9px; border-top: 1px dashed #e6e1d8; }
        @media (max-width: 820px) { .history-entry-meta-grid { grid-template-columns: 1fr; gap: 7px; } }
        .history-meta-cell { display: flex; flex-direction: column; gap: 3px; background: #faf9f6; padding: 7px 9px; border-radius: 9px; border: 1px solid #f0ece4; }
        .meta-label { font-size: 9px; font-weight: 750; color: #8c867d; text-transform: uppercase; }
        .meta-value-with-copy { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
        .history-meta-cell code { background: #fff; border: 1px solid #e5e7eb; padding: 3px 6px; border-radius: 6px; font-size: 10.5px; font-family: monospace; color: #111827; flex: 1; overflow-wrap: anywhere; }
        .meta-plain-value { font-size: 11.5px; color: #111827; display: flex; align-items: baseline; gap: 4px; }
        .meta-sub-currency { font-size: 10px; color: #6b7280; }
        .no-history { font-size: 12.5px; color: #6b7280; text-align: center; padding: 32px; }
        .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.55); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 999; padding: 16px; }
        .modal { background: #fff; width: 100%; max-width: 460px; max-height: 88vh; border-radius: 20px; padding: 28px; display: flex; flex-direction: column; gap: 18px; position: relative; overflow-y: auto; }
        .modal-header { display: flex; justify-content: space-between; align-items: flex-start; }
        .modal-kicker { font-size: 10px; font-weight: 800; color: #5d3513; letter-spacing: 1px; }
        .modal-header h2 { margin: 4px 0 3px; font-size: 20px; }
        .modal-header p { margin: 0; font-size: 12.5px; color: #6b7280; }
        .modal-close { background: #f5f3ef; border: 0; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; color: #6b7280; }
        .booking-summary-box { display: flex; flex-direction: column; gap: 11px; padding: 16px; background: #faf9f6; border-radius: 12px; font-size: 13px; border: 1px solid #e5e7eb; }
        .summary-row { display: flex; justify-content: space-between; color: #6b7280; gap: 10px; }
        .summary-row.align-center { align-items: center; }
        .summary-row.total { border-top: 1px solid #e5e3db; padding-top: 12px; font-weight: 750; color: #111827; font-size: 14px; text-align: right; }
        .qty-inline-input { width: 82px; padding: 7px 8px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; font-size: 16px; font-weight: 700; text-align: center; }
        .order-optional-fields { display: flex; flex-direction: column; gap: 8px; }
        .optional-meta-input { width: 100%; padding: 9px 11px; border-radius: 8px; border: 1px solid #e5e7eb; background: #fff; font-size: 16px; box-sizing: border-box; }
        .issued-sims-list { width: 100%; display: flex; flex-direction: column; gap: 6px; }
        .issued-sim-chip { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 9px; background: #faf9f6; border: 1px solid #e5e7eb; font-size: 11.5px; }
        .instructions-controls-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .platform-toggle-group { display: inline-flex; background: #f3f0ea; padding: 3px; border-radius: 9px; border: 1px solid #e6e1d8; gap: 2px; }
        .platform-toggle-btn { padding: 5px 12px; border-radius: 7px; border: 0; background: transparent; color: #6b7280; font-size: 11.5px; font-weight: 750; cursor: pointer; }
        .platform-toggle-btn.active { background: #5d3513; color: #fff; }
        .lang-select-input { padding: 6px 10px; border-radius: 8px; border: 1px solid #e5e7eb; background: #faf9f6; font-size: 16px; font-weight: 700; }
        .instructions-status-row { display: flex; align-items: center; justify-content: center; gap: 7px; font-size: 11.5px; color: #5d3513; }
        .instructions-notice-row { font-size: 11px; color: #92400e; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 7px 10px; }
        .direct-install-actions { width: 100%; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .direct-install-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 10px; border-radius: 9px; font-size: 11.5px; font-weight: 750; text-decoration: none; }
        .direct-install-btn.apple { background: #111827; color: #fff; }
        .direct-install-btn.android { background: #fdf5ef; color: #5d3513; border: 1px solid #e2cbb5; }
        .secure-note { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #6b7280; margin: 0; }
        .modal-submit { padding: 14px; border-radius: 12px; background: #5d3513; color: #fff; font-size: 14px; font-weight: 750; border: 0; cursor: pointer; display: flex; justify-content: center; align-items: center; gap: 8px; }
        .modal-submit:disabled { opacity: 0.75; cursor: not-allowed; }
        .btn-loading { display: inline-flex; align-items: center; gap: 8px; }
        .error-alert { display: flex; align-items: flex-start; gap: 8px; padding: 13px 16px; background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; border-radius: 12px; font-size: 13px; }
        .error-alert-body { display: flex; flex-direction: column; gap: 7px; flex: 1; }
        .error-action-row { display: flex; align-items: center; gap: 8px; }
        .error-action-link { padding: 4px 9px; border-radius: 7px; border: 1px solid #d4a373; background: #fff; color: #5d3513; font-size: 11px; font-weight: 750; cursor: pointer; }
        .classy-low-balance-alert { background: #fdf8f3; border: 1px solid #e7c9a9; color: #6b3a12; font-weight: 600; }
        .success-state-box { display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; padding: 14px 0; }
        .success-icon { width: 60px; height: 60px; border-radius: 50%; background: #e9f8f0; color: #10b981; display: flex; align-items: center; justify-content: center; }
        .qr-modal { text-align: center; }
        .qr-box { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 20px; border: 1px solid #e5e7eb; border-radius: 14px; background: #faf9f6; }
        .qr-box img { width: 190px; height: 190px; border-radius: 10px; background: #fff; padding: 8px; border: 1px solid #e5e3db; }
        .manual-codes-wrap { width: 100%; display: flex; flex-direction: column; gap: 6px; text-align: left; }
        .manual-code-row { display: flex; align-items: center; justify-content: space-between; background: #fff; padding: 8px 10px; border-radius: 8px; border: 1px solid #e5e7eb; font-size: 11.5px; }
        .copy-mini-btn { background: #f5f3ef; border: 0; border-radius: 6px; padding: 5px 7px; cursor: pointer; color: #5d3513; display: grid; place-items: center; }
        .qr-steps { text-align: left; font-size: 12px; color: #6b7280; display: flex; flex-direction: column; gap: 8px; background: #fdfcfb; padding: 14px; border-radius: 12px; border: 1px solid #e5e7eb; }
        .qr-steps p { margin: 0; }
        .steps-section-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; color: #5d3513; }
        .steps-sub-group { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px dashed #e6e1d8; }
        .network-tags-row { display: flex; flex-wrap: wrap; gap: 6px; }
        .net-badge { background: #fdf5ef; border: 1px solid #e2cbb5; color: #5d3513; padding: 4px 8px; border-radius: 7px; font-size: 10.5px; font-weight: 600; }
      `}</style>
    </div>
  );
}
