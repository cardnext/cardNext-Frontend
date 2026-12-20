// Esim.jsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Smartphone, Globe2, Signal, Search, ShieldCheck,
  Check, Download, X, Loader2, AlertCircle, History, Wallet,
  ChevronDown, ChevronUp, PlusCircle, RefreshCw, Copy, ArrowUp, FileText, ExternalLink
} from "lucide-react";

const API_BASE =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE) ||
  "http://localhost:5000";
const CATALOG_CACHE_KEY = "cardnext_esim_catalog_cache_v2";
const CATALOG_CACHE_TTL_MS = 15 * 60 * 1000;
const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";

// Backend purchase/debit amounts are denominated in NGN. Keep this base
// conversion separate from the user's display currency.
const NGN_PER_USD = 1500;

const RAIN_DROPS = Array.from({ length: 42 }, (_, idx) => ({
  id: idx,
  left: `${(idx * 2.4) % 100}%`,
  delay: `${(idx % 9) * 0.14}s`,
  duration: `${0.75 + (idx % 5) * 0.14}s`,
  opacity: 0.22 + (idx % 4) * 0.1,
  height: `${14 + (idx % 4) * 5}px`
}));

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

function syncWalletCacheAndEvent(nextBalanceNGN, txRecord = null) {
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
    netWorthUSD: numericBal / NGN_PER_USD,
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

function resolveUsdPrice(pkg = {}, item = {}) {
  const candidate =
    pkg.price ??
    pkg.retail_price ??
    pkg.recommended_retail_price?.USD ??
    pkg.net_price?.USD ??
    item.min_price?.recommended_retail_price?.USD ??
    item.min_price?.net_price?.USD ??
    5.0;
  const parsed = parseFloat(candidate);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5.0;
}

function resolveMinUsdPrice(item = {}, fallbackUsd = 5.0) {
  const minVal =
    item.min_price?.recommended_retail_price?.USD ??
    item.min_price?.net_price?.USD ??
    fallbackUsd;
  const parsed = parseFloat(minVal);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackUsd;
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

  const [userId, setUserId] = useState(() =>
    isGuestPreview || !currentUser ? null : readStoredUserId(currentUser)
  );
  const [activeTab, setActiveTab] = useState("Store");
  const [catalogScope, setCatalogScope] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  // Dashboard owns display currency; this page only consumes its shared helpers.
  const activeCurrency = globalCurrency || { currency: "NGN", symbol: "₦", rateToUSD: 1 / NGN_PER_USD };
  const currentCurrency = activeCurrency.currency || "NGN";
  const formatUsd = useCallback((amount) => {
    if (typeof formatDisplayCurrencyFromUSD === "function") {
      return formatDisplayCurrencyFromUSD(amount, activeCurrency);
    }
    const converted = typeof convertFromUSD === "function"
      ? convertFromUSD(amount, activeCurrency)
      : Number(amount || 0) * NGN_PER_USD;
    return `${activeCurrency.symbol || "₦"}${Number(converted || 0).toLocaleString(undefined, { minimumFractionDigits: currentCurrency === "NGN" ? 0 : 2, maximumFractionDigits: 2 })}`;
  }, [formatDisplayCurrencyFromUSD, convertFromUSD, activeCurrency, currentCurrency]);
  const formatNgn = useCallback((amount) => {
    if (typeof formatDisplayCurrency === "function") return formatDisplayCurrency(Number(amount) || 0, activeCurrency);
    const converted = typeof convertFromNGN === "function" ? convertFromNGN(Number(amount) || 0, activeCurrency) : Number(amount) || 0;
    return `${activeCurrency.symbol || "₦"}${Number(converted || 0).toLocaleString(undefined, { minimumFractionDigits: currentCurrency === "NGN" ? 0 : 2, maximumFractionDigits: 2 })}`;
  }, [formatDisplayCurrency, convertFromNGN, activeCurrency, currentCurrency]);

  const [showScrollTop, setShowScrollTop] = useState(false);

  const [showPurchaseRain, setShowPurchaseRain] = useState(false);
  const rainTimerRef = useRef(null);
  const isMountedRef = useRef(true);


  const [rawApiPackages, setRawApiPackages] = useState([]);
  const [esimPackages, setEsimPackages] = useState([]);
  const [isMockCatalog, setIsMockCatalog] = useState(false);
  const [activeEsims, setActiveEsims] = useState([]);
  const [purchaseHistory, setPurchaseHistory] = useState([]);
  const [userBalanceNgn, setUserBalanceNgn] = useState(0);
  const [isLoadingPackages, setIsLoadingPackages] = useState(true);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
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

  const triggerAuthPrompt = useCallback(
    (actionLabel = "eSIM") => {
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
    if (!iccid) return;
    if (isMountedRef.current) {
      setIsLoadingInstructions(true);
      setInstructionsError("");
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/esim/instructions/${encodeURIComponent(iccid)}?lang=${encodeURIComponent(lang)}`,
        { signal }
      );
      const result = await res.json();
      if (!isMountedRef.current) return;

      if (result.success && result.instructions) {
        setSimInstructions(result.instructions);
      } else {
        setSimInstructions(null);
        setInstructionsError(result.message || "Setup guide unavailable.");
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
  }, []);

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

  const formatCurrencyValue = formatUsd;

  const transformAiraloPackages = useCallback(
    (data, currencyCode) => {
      if (!Array.isArray(data)) return [];
      const groupMap = new Map();

      data.forEach((item, itemIdx) => {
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

        // Stable keys merge duplicate provider records for the same destination.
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
            minUsdFromItem: item.min_price
              ? resolveMinUsdPrice(item, NaN)
              : NaN,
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

          const rawPriceUSD = resolveUsdPrice(pkg, item);
          const rawPriceNgn = Math.round(rawPriceUSD * NGN_PER_USD);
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
              price: formatCurrencyValue(rawPriceUSD, currencyCode),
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
            startingPrice: formatCurrencyValue(startingUsd, currencyCode)
          };
        });
    },
    [getFlagEmoji, formatCurrencyValue]
  );

  const readCachedCatalog = () => {
    try {
      const raw = localStorage.getItem(CATALOG_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.data) || !parsed.timestamp) return null;
      if (Date.now() - parsed.timestamp > CATALOG_CACHE_TTL_MS) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  };

  const writeCachedCatalog = (pkgList, isMock = false) => {
    try {
      localStorage.setItem(
        CATALOG_CACHE_KEY,
        JSON.stringify({ data: pkgList, isMock: Boolean(isMock), timestamp: Date.now() })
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
      if (isMountedRef.current) setApiError("");

      let hasUsableCatalog = false;
      if (!forceRefresh) {
        const cached = readCachedCatalog();
        if (cached && cached.data.length > 0) {
          hasUsableCatalog = true;
          if (isMountedRef.current) {
            setRawApiPackages(cached.data);
            setIsMockCatalog(Boolean(cached.isMock));
            setEsimPackages(transformAiraloPackages(cached.data, currentCurrency));
            setIsLoadingPackages(false);
          }
        }
      }

      if (isMountedRef.current && !hasUsableCatalog) setIsLoadingPackages(true);

      try {
        const url = forceRefresh
          ? `${API_BASE}/api/esim/packages?refresh=true`
          : `${API_BASE}/api/esim/packages`;
        const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
        let result;
        try {
          result = await res.json();
        } catch {
          throw new Error(`Catalog server returned an invalid response (${res.status}).`);
        }
        if (!res.ok) {
          throw new Error(result?.message || `Catalog request failed (${res.status}).`);
        }
        if (!isMountedRef.current) return;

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
          const formatted = transformAiraloPackages(pkgList, currentCurrency);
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
        if (isMountedRef.current) setIsLoadingPackages(false);
      }
    },
    [currentCurrency, transformAiraloPackages]
  );

  const fetchUserHistory = useCallback(
    async (targetUserId, signal = undefined) => {
      if (isGuest) return;
      const activeId = targetUserId || resolvedUserId || userId;
      if (!activeId) return;

      if (isMountedRef.current) setIsLoadingHistory(true);
      try {
        const res = await fetch(`${API_BASE}/api/esim/history/${activeId}`, { signal });
        const result = await res.json();
        if (!isMountedRef.current) return;

        if (result.success && Array.isArray(result.history)) {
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
            const extraGb = topupBonusByIccid[order.iccid] || 0;
            const expiryMatch = order.plan_size?.match(/(\d+\s*Days?)/i);
            const lpa = order.lpa || "lpa.airalo.com";
            const matchingCode = order.matching_code || `CN-${(order.iccid || "").slice(-8)}`;
            const fallbackUrls = buildDirectInstallUrls(lpa, matchingCode, order.iccid);

            return {
              id: `sim-${order.id}`,
              orderId: order.id,
              country: order.country_name || "Global",
              flag: getFlagFromCountryName(order.country_name),
              plan: order.plan_size || "1 GB",
              status: "Active",
              dataUsed: 0.0,
              dataTotal: Number((baseGb + extraGb).toFixed(2)),
              expiry: expiryMatch ? expiryMatch[1] : "30 Days",
              iccid: order.iccid,
              lpa,
              matchingCode,
              qrCodeUrl:
                order.qr_code_url ||
                `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=LPA:1$${lpa}$${matchingCode}`,
              directAppleInstallationUrl:
                order.direct_apple_installation_url ||
                order.directAppleInstallationUrl ||
                fallbackUrls.appleUrl,
              directAndroidInstallationUrl:
                order.direct_android_installation_url ||
                order.directAndroidInstallationUrl ||
                fallbackUrls.androidUrl
            };
          });

          setActiveEsims(mappedActiveSims);
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        console.error("Could not fetch purchase history:", err);
      } finally {
        if (isMountedRef.current) setIsLoadingHistory(false);
      }
    },
    [isGuest, resolvedUserId, userId, getFlagFromCountryName]
  );

  const fetchUserBalance = useCallback(
    async (targetUserId, signal = undefined) => {
      if (isGuest) return;
      const activeId = targetUserId || resolvedUserId || userId;
      if (!activeId) return;

      try {
        let res = await fetch(`${API_BASE}/api/wallet/balance/${activeId}`, { signal });
        if (!res.ok) {
          res = await fetch(`${API_BASE}/api/esim/wallet/${activeId}`, { signal });
        }
        const result = await res.json();
        if (!isMountedRef.current) return;

        if (result.success && result.walletBalance !== undefined) {
          const bal = parseFloat(result.walletBalance) || 0;
          setUserBalanceNgn(bal);
          syncWalletCacheAndEvent(bal);
          if (typeof onWalletSync === "function") {
            onWalletSync(bal);
          }
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        console.error("Could not fetch user balance:", err);
      }
    },
    [isGuest, resolvedUserId, userId, onWalletSync]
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
      return () => controller.abort();
    }

    const activeUserId = resolvedUserId;
    if (!activeUserId) {
      setUserId(null);
      return () => controller.abort();
    }
    setUserId(activeUserId);

    fetchUserHistory(activeUserId, controller.signal);
    fetchUserBalance(activeUserId, controller.signal);

    return () => controller.abort();
  }, [isGuest, resolvedUserId, fetchCatalog, fetchUserHistory, fetchUserBalance]);

  useEffect(() => {
    if (rawApiPackages.length > 0) {
      const formatted = transformAiraloPackages(rawApiPackages, currentCurrency);
      setEsimPackages(formatted);
    }
  }, [currentCurrency, rawApiPackages, transformAiraloPackages]);

  const formatPriceFromUsd = (usdAmount) => formatUsd(usdAmount);
  const formatConvertedFromNgn = (ngnAmount) => formatNgn(ngnAmount);
  const formatWalletBalance = () => formatNgn(isGuest ? 0 : userBalanceNgn);

  const handleTopRefresh = async () => {
    if (isGuest) {
      triggerAuthPrompt("Sync");
      return;
    }
    if (!userId) return;
    if (activeTab === "Store") {
      await fetchCatalog(true);
    } else if (activeTab === "My eSIMs" || activeTab === "History") {
      await fetchUserHistory(userId);
      await fetchUserBalance(userId);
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
    if (!sim?.iccid) return;
    setRefreshingIccid(sim.iccid);
    try {
      const res = await fetch(`${API_BASE}/api/esim/usage/${sim.iccid}`);
      const result = await res.json();
      if (!isMountedRef.current) return;

      if (result.success && result.usage) {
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
      }
    } catch (err) {
      console.error("Failed to refresh SIM usage:", err);
    } finally {
      if (isMountedRef.current) setRefreshingIccid(null);
    }
  };

  const handlePurchase = async () => {
    if (isGuest || !userId || userId === "null" || userId === "undefined") {
      triggerAuthPrompt(
        selectedPackage ? `${selectedPackage.country} eSIM` : "Buy eSIM"
      );
      return;
    }

    const safeQty = Math.max(1, Math.min(50, Number(orderQuantity) || 1));
    const debitNgn = selectedPlan.rawPriceNgn * safeQty;
    if (parseFloat(userBalanceNgn) < debitNgn) {
      setPurchaseErrorCode("");
      setPurchaseError("Low wallet balance. Fund wallet first.");
      return;
    }

    setIsPurchasing(true);
    setPurchaseError("");
    setPurchaseErrorCode("");

    const payload = {
      userId: Number(userId),
      packageId: selectedPlan.id || selectedPackage.id,
      priceNgn: debitNgn,
      countryName: selectedPackage.country,
      planSize: `${selectedPlan.size} · ${selectedPlan.validity}`,
      quantity: safeQty
    };
    if (orderDescription.trim()) {
      payload.description = orderDescription.trim();
    }
    if (brandSettingsName.trim()) {
      payload.brandSettingsName = brandSettingsName.trim();
    }

    try {
      const response = await fetch(`${API_BASE}/api/esim/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      if (!isMountedRef.current) return;

      if (result.success && result.sim) {
        const nextBal =
          result.newBalance !== undefined
            ? parseFloat(result.newBalance)
            : Math.max(0, parseFloat(userBalanceNgn) - debitNgn);

        setUserBalanceNgn(nextBal);
        setLastTxRef(result.transactionRef || "");
        setLastIssuedSims(
          Array.isArray(result.sims) && result.sims.length > 0
            ? result.sims
            : [result.sim]
        );
        setPurchaseSuccess(true);
        triggerPurchaseRain();

        if (typeof onWalletSync === "function") {
          onWalletSync(nextBal);
        }

        syncWalletCacheAndEvent(nextBal, {
          id: result.transactionRef || `ESIM-${Date.now()}`,
          reference: result.transactionRef || `ESIM-${Date.now()}`,
          type: "ESIM_PURCHASE",
          amount: debitNgn,
          currency: "NGN",
          status: "SUCCESS",
          created_at: new Date().toISOString()
        });

        await fetchUserHistory(userId);
        await fetchUserBalance(userId);
      } else {
        const code = String(result.code || "");
        setPurchaseErrorCode(code);
        setPurchaseError(formatClassyErrorMessage(result.message, code));

        if (code === "34") {
          clearCachedCatalog();
          fetchCatalog(true);
        } else if (code === "83") {
          fetchUserHistory(userId);
          fetchUserBalance(userId);
        }
      }
    } catch (err) {
      console.error("Order error:", err);
      if (isMountedRef.current) {
        setPurchaseErrorCode("");
        setPurchaseError("Connection error. Retry.");
      }
    } finally {
      if (isMountedRef.current) setIsPurchasing(false);
    }
  };

  const closePurchaseModal = () => {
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
    setTopupModalSim(sim);
    setSelectedTopup(null);
    setTopupSuccess(false);
    setTopupError("");
    setTopupErrorCode("");
    setIsLoadingTopups(true);

    try {
      const res = await fetch(`${API_BASE}/api/esim/topups/${sim.iccid}`);
      const result = await res.json();
      if (!isMountedRef.current) return;

      if (result.success && Array.isArray(result.topups)) {
        const formattedTopups = result.topups.map(t => {
          const usd = parseFloat(t.price || 5.0);
          return {
            id: t.id,
            title: t.title || `${t.data} Top-Up`,
            data: t.data || "1 GB",
            validity: t.day ? `${t.day} Days` : "7 Days",
            rawPriceUsd: usd,
            rawPriceNgn: Math.round(usd * NGN_PER_USD)
          };
        });
        setTopupPackages(formattedTopups);
        if (formattedTopups.length > 0) setSelectedTopup(formattedTopups[0]);
      } else {
        setTopupError("No top-ups available.");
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
    if (isGuest || !topupModalSim || !selectedTopup || !userId) return;

    if (parseFloat(userBalanceNgn) < selectedTopup.rawPriceNgn) {
      setTopupErrorCode("");
      setTopupError("Low wallet balance. Fund wallet first.");
      return;
    }

    setIsProcessingTopup(true);
    setTopupError("");
    setTopupErrorCode("");

    try {
      const res = await fetch(`${API_BASE}/api/esim/topup/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: Number(userId),
          iccid: topupModalSim.iccid,
          packageId: selectedTopup.id,
          priceNgn: selectedTopup.rawPriceNgn,
          countryName: `${topupModalSim.country} (Top-Up)`,
          planSize: `${selectedTopup.data} · ${selectedTopup.validity}`
        })
      });

      const result = await res.json();
      if (!isMountedRef.current) return;

      if (result.success) {
        const nextBal =
          result.newBalance !== undefined
            ? parseFloat(result.newBalance)
            : Math.max(0, parseFloat(userBalanceNgn) - selectedTopup.rawPriceNgn);

        setUserBalanceNgn(nextBal);
        setTopupSuccess(true);
        triggerPurchaseRain();

        if (typeof onWalletSync === "function") {
          onWalletSync(nextBal);
        }

        syncWalletCacheAndEvent(nextBal, {
          id: result.transactionRef || `TOPUP-${Date.now()}`,
          reference: result.transactionRef || `TOPUP-${Date.now()}`,
          type: "ESIM_TOPUP",
          amount: selectedTopup.rawPriceNgn,
          currency: "NGN",
          status: "SUCCESS",
          created_at: new Date().toISOString()
        });

        await fetchUserHistory(userId);
        await fetchUserBalance(userId);
      } else {
        const code = String(result.code || "");
        setTopupErrorCode(code);
        setTopupError(formatClassyErrorMessage(result.message, code));

        if (code === "83") {
          fetchUserHistory(userId);
          fetchUserBalance(userId);
        }
      }
    } catch (err) {
      console.error("Top-up submit error:", err);
      if (isMountedRef.current) {
        setTopupErrorCode("");
        setTopupError("Connection error. Retry.");
      }
    } finally {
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
    const formattedAmount = formatConvertedFromNgn(ngnAmount);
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
        <tr>
          <td class="meta-key">Destination</td>
          <td class="meta-val">${escapeHtml(item.country_name || "eSIM")}</td>
        </tr>
        <tr>
          <td class="meta-key">Plan</td>
          <td class="meta-val">${escapeHtml(item.plan_size || "Standard")}</td>
        </tr>
        <tr>
          <td class="meta-key">ICCID</td>
          <td class="meta-val mono">${escapeHtml(item.iccid || "Pending")}</td>
        </tr>
        <tr>
          <td class="meta-key">Reference</td>
          <td class="meta-val mono">${escapeHtml(txRef)}</td>
        </tr>
        <tr>
          <td class="meta-key">Date</td>
          <td class="meta-val">${escapeHtml(dateStr)}</td>
        </tr>
        <tr>
          <td class="meta-key">User</td>
          <td class="meta-val mono">#${escapeHtml(invoiceAccountId)}</td>
        </tr>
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
    const matchesScope =
      catalogScope === "all" || pkg.coverageType === catalogScope;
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
  const formattedTotalOrder = selectedPlan
    ? formatCurrencyValue(totalOrderUsd, currentCurrency)
    : "";

  const activePlatformInfo = extractPlatformInstruction(simInstructions, instructionPlatform);
  const hasRoamingFlag =
    activePlatformInfo?.isRoaming !== null &&
    activePlatformInfo?.isRoaming !== undefined;
  const resolvedQrImageUrl =
    activePlatformInfo?.qrCodeUrl || qrModalSim?.qrCodeUrl || "";
  const resolvedAppleUrl =
    activePlatformInfo?.directUrl && instructionPlatform === "ios"
      ? activePlatformInfo.directUrl
      : qrModalSim?.directAppleInstallationUrl || "";
  const resolvedAndroidUrl =
    activePlatformInfo?.directUrl && instructionPlatform === "android"
      ? activePlatformInfo.directUrl
      : qrModalSim?.directAndroidInstallationUrl || "";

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
            <b>{formatWalletBalance()}</b>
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

          {!isLoadingPackages && esimPackages.length > 0 && (
            <div className="catalog-results-meta">
              <span>{filteredPackages.length.toLocaleString()} destinations</span>
              <span>{esimPackages.reduce((count, item) => count + (item.plans?.length || 0), 0).toLocaleString()} available plans</span>
            </div>
          )}

          {isMockCatalog && (
            <div className="mock-catalog-banner" style={{ marginTop: "4px" }}>
              <AlertCircle size={15} />
              <span>Fallback catalog active.</span>
            </div>
          )}

          {apiError && (
            <div className="error-alert" style={{ marginTop: "6px" }}>
              <AlertCircle size={16} />
              <span>{apiError}</span>
            </div>
          )}

          {isLoadingPackages ? (
            <div className="loading-state">
              <Loader2 size={26} className="spin" />
              <span>Loading plans...</span>
            </div>
          ) : filteredPackages.length === 0 ? (
            <div className="empty-esim-state">
              <Globe2 size={32} />
              <h4>No plans found</h4>
              <p>Try another search or filter.</p>
            </div>
          ) : (
            <div className="esim-grid">
              {filteredPackages.map(pkg => {
                const isExpanded = expandedCardId === pkg.id;
                const startingPrice =
                  pkg.startingPrice ||
                  pkg.plans?.[0]?.price ||
                  `${activeCurrency.symbol || "₦"}5,000`;
                const hasMultiplePlans = (pkg.plans?.length || 0) > 3;

                return (
                  <div
                    className={`card esim-card ${isExpanded ? "expanded" : ""}`}
                    key={pkg.id}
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
          {!isGuest && isLoadingHistory ? (
            <div className="loading-state">
              <Loader2 size={24} className="spin" />
              <span>Loading SIMs...</span>
            </div>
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
              {displayedSims.map(sim => {
                const usagePercent =
                  sim.dataTotal > 0
                    ? Math.min(100, Math.round((sim.dataUsed / sim.dataTotal) * 100))
                    : 0;
                const isRefreshing = refreshingIccid === sim.iccid;

                return (
                  <div className="card my-sim-card" key={sim.id}>
                    <div className="sim-card-top">
                      <div className="sim-flag-wrap">
                        <span className="sim-flag">{sim.flag}</span>
                        <div>
                          <h4>{sim.country}</h4>
                          <small>{sim.iccid}</small>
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

                    <div className="sim-meta-footer">
                      <span>
                        <b>{sim.expiry}</b>
                      </span>
                      <div className="sim-card-actions">
                        <button
                          type="button"
                          className="qr-button"
                          onClick={() => refreshSimUsage(sim)}
                          disabled={isRefreshing}
                          title="Usage"
                        >
                          <RefreshCw size={12} className={isRefreshing ? "spin" : ""} />{" "}
                          Usage
                        </button>
                        <button
                          type="button"
                          className="qr-button topup-btn"
                          onClick={() => openTopupModal(sim)}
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
                    Spent ({currentCurrency}): <b>{formatConvertedFromNgn(totalSpentNgn)}</b>
                  </span>
                </div>
              )}
            </div>

            {!isGuest && isLoadingHistory ? (
              <div className="loading-state">
                <Loader2 size={20} className="spin" />
                <span>Loading...</span>
              </div>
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

                  return (
                    <div className="history-entry-card" key={itemKey}>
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
                            <strong>{formatConvertedFromNgn(ngnAmount)}</strong>
                            {currentCurrency !== "NGN" && (
                              <small>₦{ngnAmount.toLocaleString()}</small>
                            )}
                          </div>
                          <button
                            type="button"
                            className={`tx-summary-btn ${isSummaryOpen ? "active" : ""}`}
                            onClick={() =>
                              setOpenSummaryKey(prev =>
                                prev === itemKey ? null : itemKey
                              )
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
                            <b>{formatConvertedFromNgn(ngnAmount)}</b> · {formattedDate}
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
                            <b>{formatConvertedFromNgn(ngnAmount)}</b>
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
                  {lastIssuedSims.length > 1
                    ? `${lastIssuedSims.length} eSIMs Ready`
                    : "eSIM Ready"}
                </h3>
                <p>
                  Wallet updated.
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
                          <code>{issued.iccid}</code>
                        </span>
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
                              qrCodeUrl: issued.qrCodeUrl,
                              directAppleInstallationUrl:
                                issued.directAppleInstallationUrl ||
                                fallbackUrls.appleUrl,
                              directAndroidInstallationUrl:
                                issued.directAndroidInstallationUrl ||
                                fallbackUrls.androidUrl
                            });
                            closePurchaseModal();
                          }}
                        >
                          QR
                        </button>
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
                    <span>Total</span>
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
                          ₦{totalOrderNgn.toLocaleString()}
                        </small>
                      )}
                    </strong>
                  </div>
                </div>

                <p className="secure-note">
                  <ShieldCheck size={14} /> Instant debit &amp; delivery.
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
              <div className="loading-state" style={{ padding: "30px 0" }}>
                <Loader2 size={24} className="spin" />
                <span>Loading...</span>
              </div>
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
                          <strong>{formatPriceFromUsd(tp.rawPriceUsd)}</strong>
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
                      `Top Up (${formatPriceFromUsd(selectedTopup.rawPriceUsd)})`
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

        .esim-page-container input,
        .esim-page-container textarea,
        .esim-page-container select {
          font-size: 16px;
        }

        .purchase-rain-overlay { position: fixed; inset: 0; pointer-events: none; z-index: 1200; overflow: hidden; background: radial-gradient(circle at 50% 10%, rgba(243, 223, 202, 0.08), transparent 70%); }
        .rain-drop { position: absolute; top: -30px; width: 1.5px; border-radius: 999px; background: linear-gradient(180deg, rgba(255, 255, 255, 0) 0%, rgba(217, 167, 115, 0.85) 65%, rgba(255, 255, 255, 0.95) 100%); animation-name: rainFall; animation-timing-function: linear; animation-iteration-count: infinite; }
        @keyframes rainFall {
          0% { transform: translate3d(0, -24px, 0); }
          100% { transform: translate3d(-12px, 105vh, 0); }
        }

        .scroll-top-fab { position: fixed; right: 20px; bottom: 20px; width: 40px; height: 40px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.22); background: #5d3513; color: #fff; display: grid; place-items: center; cursor: pointer; z-index: 950; box-shadow: 0 10px 24px rgba(43, 29, 12, 0.28); transition: all .2s cubic-bezier(0.16, 1, 0.3, 1); animation: fabPopIn 0.2s ease-out; }
        .scroll-top-fab:hover { background: #42250d; transform: translateY(-3px); box-shadow: 0 14px 28px rgba(43, 29, 12, 0.36); }
        .scroll-top-fab:active { transform: scale(0.95); }
        @keyframes fabPopIn {
          from { opacity: 0; transform: translateY(10px) scale(0.92); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .esim-top-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 1px solid #e5e7eb; }

        .segmented-tabs { display: inline-flex; align-items: center; background: #f3f0ea; padding: 3px; border-radius: 11px; border: 1px solid #e6e1d8; gap: 2px; }
        .seg-tab-btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border-radius: 8.5px; border: 0; background: transparent; color: #6b7280; font-size: 12px; font-weight: 700; cursor: pointer; transition: all .18s ease; white-space: nowrap; }
        .seg-tab-btn:hover { color: #5d3513; }
        .seg-tab-btn.active { background: #5d3513; color: #fff; box-shadow: 0 3px 10px rgba(93, 53, 19, 0.2); }

        .compact-utility-strip { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .icon-pill-btn { display: inline-flex; align-items: center; gap: 5px; padding: 7px 10px; background: #fff; border: 1px solid #e5e7eb; border-radius: 9.5px; font-size: 11.5px; color: #374151; font-weight: 700; cursor: pointer; transition: all .18s ease; white-space: nowrap; }
        .icon-pill-btn:hover:not(:disabled) { border-color: #5d3513; color: #5d3513; }
        .icon-pill-btn:disabled { opacity: 0.6; cursor: not-allowed; }

        .custom-dropdown-container { position: relative; user-select: none; }
        .currency-dropdown-toggle { display: inline-flex; align-items: center; gap: 5px; padding: 7px 10px; background: #faf9f6; border: 1px solid #e5e7eb; border-radius: 9.5px; font-size: 11.5px; color: #5d3513; font-weight: 750; cursor: pointer; transition: all .18s ease; white-space: nowrap; }
        .currency-dropdown-toggle:hover, .currency-dropdown-toggle.open { border-color: #5d3513; background: #fff; }
        .chevron-icon { transition: transform .2s ease; color: #9ca3af; }
        .chevron-icon.rotate { transform: rotate(180deg); color: #5d3513; }

        .currency-dropdown-menu { position: absolute; right: 0; top: calc(100% + 6px); width: 210px; background: #fff; border: 1px solid #e5e7eb; border-radius: 13px; box-shadow: 0 14px 32px rgba(0,0,0,0.12); z-index: 100; overflow: hidden; animation: fadeInMenu 0.16s ease-out; }
        @keyframes fadeInMenu { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }

        .dropdown-menu-header { padding: 9px 12px; font-size: 10px; font-weight: 800; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.8px; border-bottom: 1px solid #f3f4f6; background: #faf9f6; }
        .currency-dropdown-item { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; cursor: pointer; transition: background .15s; border-bottom: 1px solid #f9fafb; }
        .currency-dropdown-item:last-child { border-bottom: 0; }
        .currency-dropdown-item:hover { background: #fdf5ef; }
        .currency-dropdown-item.selected { background: #faf2ec; }

        .currency-info-meta { display: flex; flex-direction: column; gap: 1px; }
        .currency-info-meta strong { font-size: 12.5px; color: #111827; font-weight: 750; }
        .currency-info-meta span { font-size: 10.5px; color: #6b7280; font-weight: 500; }
        .currency-symbol-tag { font-size: 12px; font-weight: 800; color: #5d3513; background: #f7e6d4; padding: 2px 7px; border-radius: 6px; }

        .wallet-compact-pill { display: inline-flex; align-items: center; gap: 5px; padding: 7px 11px; background: #fdf8f3; border: 1px solid #e8d5c2; border-radius: 9.5px; font-size: 11.5px; color: #5d3513; font-weight: 650; white-space: nowrap; }
        .wallet-compact-pill b { font-weight: 800; }

        .esim-store-layout, .my-esims-layout, .history-layout { display: flex; flex-direction: column; gap: 10px; width: 100%; }
        .esim-search-card { padding: 10px 12px; overflow: hidden; display: flex; flex-direction: column; gap: 8px; }
        .esim-search-input { display: flex; align-items: center; gap: 9px; height: 42px; padding: 0 12px; border: 1px solid #e5e7eb; border-radius: 10px; background: #fcfbf9; transition: border-color .2s; box-sizing: border-box; width: 100%; min-width: 0; }
        .esim-search-input:focus-within { border-color: #5d3513; box-shadow: 0 0 0 3px rgba(93, 53, 19, 0.08); }
        .esim-search-input input { border: 0; outline: 0; width: 100%; min-width: 0; background: transparent; font-size: 16px; color: #111827; box-sizing: border-box; }
        .clear-search-btn { border: 0; background: #f3f0ea; color: #6b7280; width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center; cursor: pointer; flex-shrink: 0; }
        .clear-search-btn:hover { background: #e6e1d8; color: #111827; }

        .scope-filter-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .scope-pill-btn { padding: 5px 10px; border-radius: 8px; border: 1px solid #e5e7eb; background: #faf9f6; color: #4b5563; font-size: 11px; font-weight: 700; cursor: pointer; transition: all .15s ease; }
        .scope-pill-btn:hover { border-color: #5d3513; color: #5d3513; }
        .scope-pill-btn.active { background: #5d3513; color: #fff; border-color: #5d3513; }

        .mock-catalog-banner { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #fffbeb; border: 1px solid #fde68a; color: #92400e; border-radius: 11px; font-size: 12px; font-weight: 600; }

        .catalog-results-meta { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 1px 2px 0; color: #78716c; font-size: 11px; font-weight: 650; }
        .esim-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 245px), 1fr)); gap: 13px; margin-top: 2px; align-items: start; width: 100%; }
        @media (max-width: 640px) { .esim-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } }
        @media (max-width: 400px) { .esim-grid { grid-template-columns: 1fr; } }

        .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 13px; box-shadow: 0 3px 14px rgba(0,0,0,0.02); box-sizing: border-box; transition: all .2s cubic-bezier(0.16, 1, 0.3, 1); }
        .card:hover { border-color: #e2cbb5; box-shadow: 0 8px 22px rgba(93, 53, 19, 0.06); }

        .esim-card { display: flex; flex-direction: column; overflow: hidden; border-color: #e5e7eb; }
        .esim-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(93, 53, 19, 0.09); border-color: #d7b697; }
        .esim-card.expanded { border-color: #5d3513; box-shadow: 0 10px 26px rgba(93, 53, 19, 0.12); }

        .esim-card-main { padding: 14px 15px; cursor: pointer; display: flex; flex-direction: column; gap: 10px; box-sizing: border-box; transition: background .2s ease; outline: none; }
        .esim-card-main:focus-visible { box-shadow: inset 0 0 0 2px #8b5e3c; }
        .esim-card:hover .esim-card-main { background: linear-gradient(180deg, #fffdfb 0%, #fdf8f3 100%); }
        .esim-card-header { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .country-flag { font-size: 24px; line-height: 1; transition: transform .22s cubic-bezier(0.16, 1, 0.3, 1); flex-shrink: 0; }
        .esim-card:hover .country-flag { transform: scale(1.06); }
        .country-title-meta { min-width: 0; flex: 1; }
        .country-title-meta h3 { margin: 0 0 2px; font-size: 13.5px; font-weight: 750; color: #111827; transition: color .2s ease; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .esim-card:hover .country-title-meta h3 { color: #5d3513; }
        .country-title-meta small { display: flex; align-items: center; gap: 4px; color: #6b7280; font-size: 10px; font-weight: 500; white-space: nowrap; }

        .esim-card-action-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; border-top: 1px solid #f3f4f6; padding-top: 8px; }
        .starting-price-tag { min-width: 0; }
        .starting-price-tag span { display: block; font-size: 8.5px; color: #9ca3af; font-weight: 650; text-transform: uppercase; letter-spacing: 0.5px; }
        .starting-price-tag strong { font-size: 12px; color: #5d3513; font-weight: 800; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        .expand-toggle-btn { display: inline-flex; align-items: center; gap: 3px; padding: 5px 8.5px; border-radius: 7.5px; background: #fdf5ef; color: #5d3513; font-size: 10.5px; font-weight: 700; border: 0; cursor: pointer; transition: all .18s ease; flex-shrink: 0; }
        .expand-toggle-btn:hover, .esim-card:hover .expand-toggle-btn { background: #f5e0ca; }

        .plans-drawer { background: #faf9f6; border-top: 1px solid #e5e7eb; padding: 10px 11px 12px; display: flex; flex-direction: column; gap: 7px; animation: slideDown 0.2s ease-out; box-sizing: border-box; }
        @keyframes slideDown { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }

        .drawer-header-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
        .drawer-title { margin: 0; font-size: 9.5px; font-weight: 700; color: #6b7280; text-transform: uppercase; letter-spacing: 0.7px; }
        .drawer-scroll-hint { font-size: 9.5px; font-weight: 600; color: #9ca3af; }

        .plans-list { display: flex; flex-direction: column; gap: 6px; max-height: 300px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #d6c4b3 transparent; }
        .plans-list::-webkit-scrollbar { display: none; }

        .plan-item { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 8px 9px; border: 1px solid #e5e7eb; border-radius: 9px; background: #fff; transition: all .16s ease; box-sizing: border-box; }
        .plan-item:hover { border-color: #5d3513; background: #fffdfb; }
        .plan-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
        .plan-meta strong { font-size: 11.5px; font-weight: 750; color: #111827; }
        .plan-meta span { font-size: 9.5px; color: #6b7280; font-weight: 500; }
        .fup-note { color: #92400e !important; font-weight: 600 !important; line-height: 1.3; margin-top: 2px; }
        .plan-buy { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
        .plan-buy strong { font-size: 11px; font-weight: 750; color: #5d3513; }
        .buy-plan-btn { padding: 4.5px 8.5px; border-radius: 7px; background: #5d3513; color: #fff; font-size: 10px; font-weight: 700; cursor: pointer; border: 0; transition: all .15s ease; }
        .buy-plan-btn:hover { background: #42250d; }

        .loading-state, .empty-esim-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 50px 16px; color: #6b7280; font-size: 13px; text-align: center; }
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { 100% { transform: rotate(360deg); } }

        .my-esims-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
        @media (max-width: 768px) { .my-esims-grid { grid-template-columns: 1fr; gap: 10px; } }
        .my-sim-card { display: flex; flex-direction: column; gap: 12px; padding: 15px; box-sizing: border-box; }
        .my-sim-card:hover { transform: translateY(-2px); border-color: #d7b697; box-shadow: 0 10px 24px rgba(93, 53, 19, 0.08); }
        .sim-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .sim-flag-wrap { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .sim-flag { font-size: 24px; transition: transform .22s ease; flex-shrink: 0; }
        .my-sim-card:hover .sim-flag { transform: scale(1.06); }
        .sim-card-top h4 { margin: 0 0 2px; font-size: 13.5px; font-weight: 750; }
        .sim-card-top small { color: #6b7280; font-size: 10px; font-family: monospace; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 175px; }
        .sim-status-pill { padding: 4px 9px; border-radius: 7px; font-size: 10px; font-weight: 700; flex-shrink: 0; }
        .sim-status-pill.active { background: #e9f8f0; color: #10b981; }
        .sim-status-pill.topup { background: #eff6ff; color: #2563eb; }
        .sim-status-pill.expired { background: #fef2f2; color: #dc2626; }

        .data-usage-box { display: flex; flex-direction: column; gap: 7px; background: #faf9f6; padding: 11px; border-radius: 10px; box-sizing: border-box; }
        .usage-labels { display: flex; justify-content: space-between; font-size: 11px; color: #6b7280; gap: 8px; flex-wrap: wrap; }
        .usage-labels strong { color: #111827; }
        .progress-bar-bg { height: 7px; border-radius: 4px; background: #e5e3db; overflow: hidden; }
        .progress-bar-fill { height: 100%; background: #5d3513; border-radius: 4px; transition: width .3s ease; }

        .sim-meta-footer { display: flex; align-items: center; justify-content: space-between; border-top: 1px solid #e5e7eb; padding-top: 10px; font-size: 11px; color: #6b7280; flex-wrap: wrap; gap: 6px; }
        .sim-card-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
        .qr-button { display: inline-flex; align-items: center; gap: 4px; padding: 6px 9px; border-radius: 8px; background: #f5f3ef; color: #111827; font-size: 10.5px; font-weight: 650; cursor: pointer; border: 0; transition: all .16s ease; }
        .qr-button:hover { background: #ebd8c8; transform: translateY(-1px); }
        .qr-button.topup-btn { background: #fdf5ef; color: #5d3513; }
        .qr-button.topup-btn:hover { background: #f5e0ca; }
        .qr-button.install-btn { background: #5d3513; color: #fff; }
        .qr-button.install-btn:hover { background: #42250d; }

        .history-card-container { padding: 18px; display: flex; flex-direction: column; gap: 13px; box-sizing: border-box; }
        .history-top-banner { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-bottom: 11px; border-bottom: 1px solid #f0ece4; }
        .history-card-container h3 { margin: 0 0 3px; font-size: 15.5px; color: #111827; font-weight: 800; }
        .history-sub { font-size: 11.5px; color: #6b7280; margin: 0; }
        .history-summary-chips { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .history-chip { padding: 6px 11px; border-radius: 9px; background: #faf9f6; border: 1px solid #e5e7eb; font-size: 11px; color: #4b5563; font-weight: 600; }
        .history-chip b { color: #111827; font-weight: 800; }
        .history-chip.accent { background: #fdf5ef; border-color: #ead3bc; color: #5d3513; }
        .history-chip.accent b { color: #5d3513; }

        .history-feed { display: flex; flex-direction: column; gap: 9px; width: 100%; }
        .history-entry-card { border: 1px solid #ece8e0; background: linear-gradient(180deg, #ffffff 0%, #fcfbfa 100%); border-radius: 12px; padding: 13px 15px; display: flex; flex-direction: column; gap: 10px; transition: all .2s ease; box-sizing: border-box; }
        .history-entry-card:hover { border-color: #d8b99a; box-shadow: 0 8px 22px rgba(93, 53, 19, 0.06); }

        .history-entry-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
        .history-entry-title-wrap { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 240px; }
        .history-flag { font-size: 22px; line-height: 1; flex-shrink: 0; }
        .history-title-stack { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .history-name-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .history-name-line b { font-size: 13px; color: #111827; font-weight: 800; }
        .history-plan-sub { font-size: 11px; color: #6b7280; }
        .history-plan-sub strong { color: #374151; font-weight: 700; }

        .history-amount-actions-wrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .history-amount-block { text-align: right; display: flex; flex-direction: column; gap: 1px; margin-right: 2px; }
        .history-amount-block strong { font-size: 14px; color: #5d3513; font-weight: 850; }
        .history-amount-block small { font-size: 10px; color: #6b7280; font-weight: 600; }

        .tx-summary-btn { display: inline-flex; align-items: center; gap: 5px; padding: 7px 10px; border-radius: 8.5px; border: 1px solid #e5e7eb; background: #faf9f6; color: #374151; font-size: 11px; font-weight: 750; cursor: pointer; transition: all .16s ease; white-space: nowrap; }
        .tx-summary-btn:hover, .tx-summary-btn.active { border-color: #5d3513; background: #fdf5ef; color: #5d3513; }

        .tx-single-summary-box { background: #faf8f4; border: 1px solid #e8dfd1; border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 5px; }
        .tx-single-summary-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #5d3513; }
        .tx-single-summary-head code { background: #fff; border: 1px solid #e5e7eb; padding: 2px 6px; border-radius: 5px; font-size: 10px; color: #374151; text-transform: none; }
        .tx-single-summary-text { margin: 0; font-size: 11.5px; line-height: 1.5; color: #374151; }
        .tx-single-summary-text b { color: #111827; font-weight: 750; }
        .tx-single-summary-text code { background: #fff; border: 1px solid #e5e7eb; padding: 1px 5px; border-radius: 5px; font-size: 10.5px; color: #111827; }

        .invoice-download-btn { display: inline-flex; align-items: center; gap: 5px; padding: 7px 11px; border-radius: 8.5px; border: 1px solid #e2cbb5; background: #fdf5ef; color: #5d3513; font-size: 11px; font-weight: 750; cursor: pointer; transition: all .16s ease; white-space: nowrap; }
        .invoice-download-btn:hover { background: #5d3513; color: #fff; border-color: #5d3513; }

        .history-entry-meta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; padding-top: 9px; border-top: 1px dashed #e6e1d8; }
        @media (max-width: 820px) { .history-entry-meta-grid { grid-template-columns: 1fr; gap: 7px; } }

        .history-meta-cell { display: flex; flex-direction: column; gap: 3px; background: #faf9f6; padding: 7px 9px; border-radius: 9px; border: 1px solid #f0ece4; min-width: 0; }
        .meta-label { font-size: 9px; font-weight: 750; color: #8c867d; text-transform: uppercase; letter-spacing: 0.6px; }
        .meta-value-with-copy { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
        .history-meta-cell code { background: #fff; border: 1px solid #e5e7eb; padding: 3px 6px; border-radius: 6px; font-size: 10.5px; font-family: monospace; color: #111827; overflow-wrap: anywhere; word-break: break-word; flex: 1; }
        .meta-plain-value { font-size: 11.5px; color: #111827; padding-top: 2px; display: flex; align-items: baseline; gap: 4px; flex-wrap: wrap; }
        .meta-sub-currency { font-size: 10px; color: #6b7280; font-weight: 600; }
        .no-history { font-size: 12.5px; color: #6b7280; text-align: center; padding: 32px; }

        @media (max-width: 640px) {
          .esim-page-container { gap: 10px; }
          .esim-top-bar { flex-direction: column; align-items: stretch; gap: 7px; padding-bottom: 8px; }
          .segmented-tabs { width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 2.5px; border-radius: 10px; }
          .seg-tab-btn { padding: 6px 6px; font-size: 11px; gap: 4px; justify-content: center; border-radius: 7.5px; }

          .compact-utility-strip { width: 100%; display: grid; grid-template-columns: auto auto 1fr; gap: 6px; }
          .icon-pill-btn, .currency-dropdown-toggle, .wallet-compact-pill { justify-content: center; padding: 6px 8px; border-radius: 8.5px; font-size: 11px; gap: 4px; }
          .pill-label-desktop { display: none; }
          .currency-dropdown-menu { left: 0; right: auto; width: 195px; }

          .card { border-radius: 11px; }
          .esim-search-card { padding: 8px 10px; }
          .esim-search-input { height: 42px; padding: 0 10px; border-radius: 9px; gap: 7px; }
          .esim-search-input input { font-size: 16px; }

          .catalog-results-meta { font-size: 10.5px; }
          .esim-card-main { padding: 11px 12px; gap: 8px; }
          .esim-card-header { gap: 8px; }
          .country-flag { font-size: 21px; }
          .country-title-meta h3 { font-size: 12.5px; margin-bottom: 1px; }
          .country-title-meta small { font-size: 9.5px; }
          .esim-card-action-row { padding-top: 7px; }
          .starting-price-tag span { font-size: 8px; }
          .starting-price-tag strong { font-size: 11px; }
          .expand-toggle-btn { padding: 4px 7px; border-radius: 6.5px; font-size: 10px; }

          .plans-drawer { padding: 8px 9px 10px; gap: 5px; }
          .plans-list { max-height: 190px; gap: 5px; }
          .plan-item { padding: 6.5px 8px; border-radius: 8px; }
          .plan-meta strong { font-size: 11px; }
          .plan-meta span { font-size: 9px; }
          .plan-buy { gap: 5px; }
          .plan-buy strong { font-size: 10.5px; }
          .buy-plan-btn { padding: 4px 7.5px; border-radius: 6.5px; font-size: 9.5px; }

          .my-sim-card { padding: 12px; gap: 10px; }
          .sim-flag { font-size: 22px; }
          .sim-card-top h4 { font-size: 12.5px; }
          .sim-card-top small { max-width: 130px; font-size: 9.5px; }
          .data-usage-box { padding: 9px; gap: 6px; }
          .usage-labels { font-size: 10.5px; }
          .sim-meta-footer { padding-top: 9px; font-size: 10.5px; }
          .qr-button { padding: 5.5px 8px; font-size: 10px; }

          .history-card-container { padding: 12px; gap: 10px; }
          .history-card-container h3 { font-size: 14px; }
          .history-sub { font-size: 10.5px; }
          .history-chip { padding: 5px 8px; font-size: 10px; }
          .history-entry-card { padding: 11px 12px; gap: 8px; border-radius: 10px; }
          .history-flag { font-size: 20px; }
          .history-name-line b { font-size: 12px; }
          .history-plan-sub { font-size: 10.5px; }
          .history-amount-actions-wrap { width: 100%; justify-content: space-between; }
          .history-amount-block { text-align: left; }
          .history-amount-block strong { font-size: 12.5px; }
          .tx-summary-btn, .invoice-download-btn { padding: 6px 9px; font-size: 10px; }
          .history-meta-cell { padding: 6px 8px; }
          .history-meta-cell code { font-size: 10px; }

          .scroll-top-fab { right: 14px; bottom: 16px; width: 36px; height: 36px; }
          .modal { padding: 18px; border-radius: 15px; gap: 13px; }
          .modal-header h2 { font-size: 17px; }
        }

        .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.55); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 999; padding: 16px; box-sizing: border-box; }
        .modal { background: #fff; width: 100%; max-width: 460px; max-height: 88vh; border-radius: 20px; padding: 28px; display: flex; flex-direction: column; gap: 18px; position: relative; box-shadow: 0 25px 50px rgba(0,0,0,0.2); box-sizing: border-box; overflow-y: auto; scrollbar-width: none; -ms-overflow-style: none; }
        .modal::-webkit-scrollbar { display: none; }
        .modal-header { display: flex; justify-content: space-between; align-items: flex-start; flex-shrink: 0; }
        .modal-kicker { font-size: 10px; font-weight: 800; color: #5d3513; letter-spacing: 1px; }
        .modal-header h2 { margin: 4px 0 3px; font-size: 20px; font-weight: 750; }
        .modal-header p { margin: 0; font-size: 12.5px; color: #6b7280; }
        .modal-close { background: #f5f3ef; border: 0; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; color: #6b7280; transition: background .15s; flex-shrink: 0; }
        .modal-close:hover { background: #e5e3db; }

        .booking-summary-box { display: flex; flex-direction: column; gap: 11px; padding: 16px; background: #faf9f6; border-radius: 12px; font-size: 13px; border: 1px solid #e5e7eb; box-sizing: border-box; }
        .summary-row { display: flex; justify-content: space-between; color: #6b7280; gap: 10px; }
        .summary-row.align-center { align-items: center; }
        .summary-row.total { border-top: 1px solid #e5e3db; padding-top: 12px; font-weight: 750; color: #111827; font-size: 14px; text-align: right; }

        .qty-inline-input { width: 82px; padding: 7px 8px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; font-size: 16px; font-weight: 700; color: #111827; text-align: center; }
        .qty-inline-input:focus { outline: none; border-color: #5d3513; }

        .order-optional-fields { display: flex; flex-direction: column; gap: 8px; padding-top: 4px; }
        .optional-meta-input { width: 100%; padding: 9px 11px; border-radius: 8px; border: 1px solid #e5e7eb; background: #fff; font-size: 16px; color: #111827; box-sizing: border-box; }
        .optional-meta-input:focus { outline: none; border-color: #5d3513; }

        .issued-sims-list { width: 100%; display: flex; flex-direction: column; gap: 6px; text-align: left; }
        .issued-sim-chip { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 9px; background: #faf9f6; border: 1px solid #e5e7eb; font-size: 11.5px; }

        .instructions-controls-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .platform-toggle-group { display: inline-flex; background: #f3f0ea; padding: 3px; border-radius: 9px; border: 1px solid #e6e1d8; gap: 2px; }
        .platform-toggle-btn { padding: 5px 12px; border-radius: 7px; border: 0; background: transparent; color: #6b7280; font-size: 11.5px; font-weight: 750; cursor: pointer; transition: all .15s ease; }
        .platform-toggle-btn.active { background: #5d3513; color: #fff; }
        .lang-select-input { padding: 6px 10px; border-radius: 8px; border: 1px solid #e5e7eb; background: #faf9f6; color: #111827; font-size: 16px; font-weight: 700; cursor: pointer; }
        .lang-select-input:focus { outline: none; border-color: #5d3513; }

        .instructions-status-row { display: flex; align-items: center; justify-content: center; gap: 7px; font-size: 11.5px; color: #5d3513; font-weight: 600; }
        .instructions-notice-row { font-size: 11px; color: #92400e; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 7px 10px; text-align: left; }

        .direct-install-actions { width: 100%; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        @media (max-width: 420px) { .direct-install-actions { grid-template-columns: 1fr; } }
        .direct-install-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 10px; border-radius: 9px; font-size: 11.5px; font-weight: 750; text-decoration: none; transition: all .16s ease; }
        .direct-install-btn.apple { background: #111827; color: #fff; }
        .direct-install-btn.apple:hover { background: #27272a; }
        .direct-install-btn.android { background: #fdf5ef; color: #5d3513; border: 1px solid #e2cbb5; }
        .direct-install-btn.android:hover { background: #5d3513; color: #fff; }

        .secure-note { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #6b7280; margin: 0; }
        .modal-submit { padding: 14px; border-radius: 12px; background: #5d3513; color: #fff; font-size: 14px; font-weight: 750; border: 0; cursor: pointer; display: flex; justify-content: center; align-items: center; gap: 8px; transition: all .16s ease; box-shadow: 0 4px 14px rgba(93, 53, 19, 0.25); box-sizing: border-box; }
        .modal-submit:hover { background: #42250d; transform: translateY(-1px); }
        .modal-submit:disabled { opacity: 0.75; cursor: not-allowed; }

        .btn-loading { display: inline-flex; align-items: center; gap: 8px; }
        .error-alert { display: flex; align-items: flex-start; gap: 8px; padding: 13px 16px; background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; border-radius: 12px; font-size: 13px; font-weight: 500; box-sizing: border-box; }
        .error-alert-body { display: flex; flex-direction: column; gap: 7px; flex: 1; }
        .error-action-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .error-action-link { align-self: flex-start; padding: 4px 9px; border-radius: 7px; border: 1px solid #d4a373; background: #fff; color: #5d3513; font-size: 11px; font-weight: 750; cursor: pointer; transition: all .15s ease; }
        .error-action-link:hover { background: #5d3513; color: #fff; border-color: #5d3513; }
        .classy-low-balance-alert { background: #fdf8f3; border: 1px solid #e7c9a9; color: #6b3a12; font-weight: 600; border-radius: 12px; padding: 12px 15px; }

        .success-state-box { display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; padding: 14px 0; }
        .success-icon { width: 60px; height: 60px; border-radius: 50%; background: #e9f8f0; color: #10b981; display: flex; align-items: center; justify-content: center; box-shadow: 0 6px 16px rgba(16, 185, 129, 0.25); }
        .success-state-box h3 { margin: 0; font-size: 19px; font-weight: 750; }
        .success-state-box p { margin: 0; font-size: 13px; color: #6b7280; line-height: 1.5; }
        .success-state-box code { background: #f5f3ef; padding: 3px 8px; border-radius: 6px; font-size: 12px; }

        .qr-modal { text-align: center; }
        .qr-box { display: flex; flex-direction: column; align-items: center; gap: 14px; margin: 4px 0; padding: 20px; border: 1px solid #e5e7eb; border-radius: 14px; background: #faf9f6; box-sizing: border-box; }
        .qr-box img { width: 190px; height: 190px; border-radius: 10px; background: #fff; padding: 8px; border: 1px solid #e5e3db; box-shadow: 0 4px 12px rgba(0,0,0,0.04); }
        .manual-codes-wrap { width: 100%; display: flex; flex-direction: column; gap: 6px; text-align: left; }
        .manual-code-row { display: flex; align-items: center; justify-content: space-between; background: #fff; padding: 8px 10px; border-radius: 8px; border: 1px solid #e5e7eb; font-size: 11.5px; color: #374151; }
        .copy-mini-btn { background: #f5f3ef; border: 0; border-radius: 6px; padding: 5px 7px; cursor: pointer; color: #5d3513; display: grid; place-items: center; flex-shrink: 0; }
        .copy-mini-btn:hover { background: #ebd8c8; }
        .qr-steps { text-align: left; font-size: 12px; color: #6b7280; display: flex; flex-direction: column; gap: 8px; background: #fdfcfb; padding: 14px; border-radius: 12px; border: 1px solid #e5e7eb; box-sizing: border-box; }
        .qr-steps p { margin: 0; }
        .steps-section-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #5d3513; }
        .steps-sub-group { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px dashed #e6e1d8; }
        .network-tags-row { display: flex; flex-wrap: wrap; gap: 6px; }
        .net-badge { background: #fdf5ef; border: 1px solid #e2cbb5; color: #5d3513; padding: 4px 8px; border-radius: 7px; font-size: 10.5px; font-weight: 600; }
      `}</style>
    </div>
  );
}
