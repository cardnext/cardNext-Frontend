// Bills.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Zap, Tv, Wifi, Smartphone, ShieldCheck,
  Check, X, ArrowRight, History, AlertCircle, CheckCircle2,
  Ticket, Trophy, GraduationCap, Loader2, FileText, Download, RefreshCw, ChevronDown, Copy
} from "lucide-react";

const resolveApiBase = () => {
  try {
    if (typeof import.meta !== "undefined" && import.meta.env) {
      const viteBase =
        import.meta.env.VITE_API_BASE || import.meta.env.VITE_API_URL;
      if (typeof viteBase === "string" && viteBase.trim()) {
        return viteBase.trim().replace(/\/+$/, "");
      }
    }
  } catch {
    // Ignore if import.meta is unavailable
  }

  try {
    if (typeof process !== "undefined" && process.env) {
      const nodeBase =
        process.env.REACT_APP_API_BASE || process.env.REACT_APP_API_URL;
      if (typeof nodeBase === "string" && nodeBase.trim()) {
        return nodeBase.trim().replace(/\/+$/, "");
      }
    }
  } catch {
    // Ignore if process is unavailable
  }

  return "http://localhost:5000";
};

const API_BASE = resolveApiBase();
const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";
const BILLS_ACTIVE_STATE_KEY = "cardnext_bills_active_state";
const BILLS_CATALOG_CACHE_KEY = "cardnext_sogo_bills_catalog_cache";
const MIN_ELECTRICITY_AMOUNT = 2000;
const MIN_BETTING_AMOUNT = 1;
const DEFAULT_EPIN_PACK_SIZE = 10;
const DEFAULT_EPIN_MAX_PACKS = 5;
const HISTORY_PAGE_SIZE = 5;

const VERIFY_ENDPOINT_BY_SERVICE = {
  electricity: "/api/bills/electricity/verify-meter",
  tv: "/api/bills/cable-tv/verify-smartcard",
  education: "/api/bills/education/verify-jamb",
  bet_funding: "/api/bills/bet-funding/verify-account"
};

const PURCHASE_ENDPOINT_BY_SERVICE = {
  airtime: "/api/bills/airtime",
  data: "/api/bills/data",
  electricity: "/api/bills/electricity",
  tv: "/api/bills/cable-tv",
  education: "/api/bills/education",
  epin: "/api/bills/epin",
  bet_funding: "/api/bills/bet-funding"
};

function readAuthToken(currentUser) {
  const candidateProps = [
    currentUser?.token,
    currentUser?.accessToken,
    currentUser?.authToken
  ];
  for (const val of candidateProps) {
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }

  const storageKeys = [
    "cardnext_token",
    "cardnext_auth_token",
    "authToken",
    "token"
  ];
  for (const key of storageKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (typeof raw === "string" && raw.trim() && raw !== "null" && raw !== "undefined") {
        return raw.trim();
      }
    } catch {}
  }

  try {
    const rawUser = localStorage.getItem("cardnext_user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const nested = parsed?.token || parsed?.accessToken || parsed?.authToken;
      if (typeof nested === "string" && nested.trim()) {
        return nested.trim();
      }
    }
  } catch {}

  return "";
}

function buildAuthHeaders(currentUser, extraHeaders = {}) {
  const token = readAuthToken(currentUser);
  return {
    ...extraHeaders,
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

function createIdempotencyKey() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `bill_${crypto.randomUUID().replace(/-/g, "")}`;
    }
  } catch {}
  return `bill_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

const CATEGORY_ICON_MAP = {
  airtime: Smartphone,
  data: Wifi,
  electricity: Zap,
  tv: Tv,
  bet_funding: Trophy,
  education: GraduationCap,
  epin: Ticket
};

const CATEGORY_DEFAULTS = {
  airtime: {
    name: "Airtime",
    requiresCustomerRef: true,
    refLabel: "Recipient Phone Number",
    minRefLength: 10,
    hasMeterType: false
  },
  data: {
    name: "Data Bundles",
    requiresCustomerRef: true,
    refLabel: "Phone / Account Number",
    minRefLength: 10,
    hasMeterType: false
  },
  electricity: {
    name: "Electricity",
    requiresCustomerRef: true,
    refLabel: "Meter Number",
    minRefLength: 6,
    hasMeterType: true
  },
  tv: {
    name: "Cable TV",
    requiresCustomerRef: true,
    refLabel: "Smartcard / IUC Number",
    minRefLength: 8,
    hasMeterType: false
  },
  bet_funding: {
    name: "Betting",
    requiresCustomerRef: true,
    refLabel: "Betting Account ID",
    minRefLength: 4,
    hasMeterType: false
  },
  education: {
    name: "Education",
    requiresCustomerRef: true,
    refLabel: "JAMB Profile ID / Candidate Ref",
    minRefLength: 5,
    hasMeterType: false
  },
  epin: {
    name: "Recharge ePINs",
    requiresCustomerRef: false,
    refLabel: "Account Reference",
    minRefLength: 0,
    hasMeterType: false
  }
};

function normalizeCategoryId(rawId) {
  const key = String(rawId || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!key) return "";
  if (key === "cable_tv" || key === "cable" || key === "cabletv") return "tv";
  if (key === "betting" || key === "bet" || key === "sports_betting" || key === "bet_funding") return "bet_funding";
  if (key === "epins" || key === "recharge_epin" || key === "recharge_epins" || key === "voucher" || key === "vouchers") return "epin";
  if (key === "data_bundle" || key === "data_bundles" || key === "mobile_data" || key === "internet") return "data";
  return key;
}

function extractStatusText(rawStatus) {
  if (!rawStatus) return "";
  if (typeof rawStatus === "object") {
    return String(rawStatus.value ?? rawStatus.status ?? "").trim().toLowerCase();
  }
  return String(rawStatus).trim().toLowerCase();
}

function extractNumericAmount(rawAmount, fallback = 0) {
  if (rawAmount && typeof rawAmount === "object") {
    const nested = Number(String(rawAmount.raw ?? rawAmount.amount ?? fallback).replace(/[^\d.-]/g, ""));
    return Number.isFinite(nested) ? nested : Number(fallback || 0);
  }
  const num = Number(String(rawAmount ?? fallback).replace(/[^\d.-]/g, ""));
  return Number.isFinite(num) ? num : Number(fallback || 0);
}

function isItemActive(item) {
  if (!item || typeof item !== "object") return false;
  if (item.active === false || item.enabled === false || item.available === false) return false;
  const status = extractStatusText(item.status ?? item.state);
  if (["inactive", "disabled", "unavailable", "suspended", "offline", "maintenance", "false"].includes(status)) {
    return false;
  }
  return true;
}

function normalizeLiveCategories(rawCategories) {
  if (!Array.isArray(rawCategories)) return [];
  const seenCatIds = new Set();
  const normalized = [];

  for (const rawCat of rawCategories) {
    if (!rawCat || typeof rawCat !== "object" || !isItemActive(rawCat)) continue;
    const id = normalizeCategoryId(rawCat.id || rawCat.slug || rawCat.type || rawCat.category);
    if (!id || seenCatIds.has(id)) continue;

    const defaults = CATEGORY_DEFAULTS[id] || {
      name: id.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
      requiresCustomerRef: true,
      refLabel: "Customer / Account ID",
      minRefLength: 4,
      hasMeterType: false
    };

    const rawProviders = Array.isArray(rawCat.providers) ? rawCat.providers : [];
    const seenProvIds = new Set();
    const providers = [];

    for (const rawProv of rawProviders) {
      if (!rawProv || typeof rawProv !== "object" || !isItemActive(rawProv)) continue;
      const provId = String(rawProv.id || rawProv.slug || rawProv.code || "").trim().toLowerCase();
      if (!provId || seenProvIds.has(provId)) continue;
      seenProvIds.add(provId);

      providers.push({
        id: provId,
        name: String(rawProv.name || provId.toUpperCase()).trim(),
        tag: String(rawProv.tag || defaults.name).trim(),
        badge: String(rawProv.badge || "Active").trim()
      });
    }

    if (providers.length === 0) continue;

    seenCatIds.add(id);
    normalized.push({
      id,
      name: String(rawCat.name || defaults.name).trim(),
      icon: CATEGORY_ICON_MAP[id] || FileText,
      providers,
      requiresCustomerRef:
        typeof rawCat.requiresCustomerRef === "boolean"
          ? rawCat.requiresCustomerRef
          : defaults.requiresCustomerRef,
      refLabel: String(rawCat.refLabel || defaults.refLabel),
      minRefLength: Number.isFinite(Number(rawCat.minRefLength))
        ? Number(rawCat.minRefLength)
        : defaults.minRefLength,
      hasMeterType: id === "electricity" || Boolean(rawCat.hasMeterType ?? defaults.hasMeterType)
    });
  }

  return normalized;
}

function readCachedCatalog() {
  try {
    const raw = localStorage.getItem(BILLS_CATALOG_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return normalizeLiveCategories(parsed?.categories);
  } catch {
    return [];
  }
}

function writeCachedCatalog(categories) {
  try {
    localStorage.setItem(
      BILLS_CATALOG_CACHE_KEY,
      JSON.stringify({
        categories: categories.map(({ icon, ...rest }) => rest),
        updatedAt: Date.now()
      })
    );
  } catch {}
}

function resolveSelectionFromCategories(categories) {
  if (!Array.isArray(categories) || categories.length === 0) {
    return { category: null, provider: null };
  }
  try {
    const raw = localStorage.getItem(BILLS_ACTIVE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const matchedCat = categories.find(c => c.id === normalizeCategoryId(parsed?.categoryId));
      if (matchedCat) {
        const matchedProv =
          matchedCat.providers.find(p => p.id === String(parsed?.providerId || "").toLowerCase()) ||
          matchedCat.providers[0];
        return { category: matchedCat, provider: matchedProv };
      }
    }
  } catch {}
  return { category: categories[0], provider: categories[0].providers[0] };
}

function writePersistedBillsSelection(categoryId, providerId) {
  try {
    if (!categoryId || !providerId) return;
    localStorage.setItem(
      BILLS_ACTIVE_STATE_KEY,
      JSON.stringify({ categoryId, providerId })
    );
  } catch {}
}

const quickAmounts = [1000, 2000, 5000, 10000, 20000];
const epinDenominations = [100, 200, 500, 1000];

const DATA_BUCKET_META = [
  { id: "daily", label: "Daily Plans" },
  { id: "weekly", label: "Weekly Plans" },
  { id: "monthly", label: "Monthly Plans" }
];

const AIRTIME_RECENTS_KEY = "cardnext_airtime_recent_numbers";
const AIRTIME_NETWORKS = {
  mtn: { label: "MTN", color: "#ffcc00", text: "#171717", prefixes: ["0703", "0706", "0803", "0806", "0810", "0813", "0814", "0816", "0903", "0906", "0913", "0916"] },
  airtel: { label: "Airtel", color: "#e31e24", text: "#ffffff", prefixes: ["0701", "0708", "0802", "0808", "0812", "0902", "0907", "0912"] },
  glo: { label: "GLO", color: "#16a34a", text: "#ffffff", prefixes: ["0705", "0805", "0807", "0811", "0815", "0905", "0915"] },
  t2mobile: { label: "9mobile", color: "#087b49", text: "#ffffff", prefixes: ["0809", "0817", "0818", "0908", "0909"] }
};

function AirtimeNetworkLogo({ networkId, size = 38 }) {
  const common = { width: size, height: size, viewBox: "0 0 48 48", role: "img", "aria-label": AIRTIME_NETWORKS[networkId]?.label || "Mobile network" };
  if (networkId === "mtn") return <svg {...common}><circle cx="24" cy="24" r="23" fill="#FFCB05" /><ellipse cx="24" cy="24" rx="17" ry="10.5" fill="none" stroke="#111" strokeWidth="1.8" /><text x="24" y="27.2" textAnchor="middle" fontSize="9.5" fontWeight="900" fontFamily="Arial, sans-serif" fill="#111" letterSpacing="-.6">MTN</text></svg>;
  if (networkId === "airtel") return <svg {...common}><circle cx="24" cy="24" r="23" fill="#E31E24" /><path d="M14 31.5c2.2-7.5 6.8-15.8 10.8-19.5 1.3-1.2 3.1-.8 3.6.9l6.1 18.6h-6.8l-3.1-10.2c-1.7 2.5-3.1 5.8-4.1 10.2H14Z" fill="#fff" /><path d="M12.5 34.5h23" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" /></svg>;
  if (networkId === "glo") return <svg {...common}><circle cx="24" cy="24" r="23" fill="#079447" /><text x="24" y="29.5" textAnchor="middle" fontSize="17" fontWeight="800" fontFamily="Arial, sans-serif" fill="#fff" letterSpacing="-1.1">glo</text></svg>;
  return <svg {...common}><circle cx="24" cy="24" r="23" fill="#073F35" /><path d="M29.5 11.5c-8-3.2-17.2 2.2-17.2 11.8 0 8.1 6.1 13.1 13.3 13.1 6.1 0 10.2-3.7 10.2-9.2 0-4.7-3.1-7.7-7.7-7.7-3.3 0-5.8 1.7-6.7 4.4h6.1c1.2 0 2 .7 2 1.8 0 2.5-1.7 4.1-4.1 4.1-3.6 0-6.1-2.6-6.1-6.5 0-5.1 4.7-8.4 10.2-6.1Z" fill="#A8D82B" /><text x="24" y="39.5" textAnchor="middle" fontSize="5.5" fontWeight="700" fontFamily="Arial, sans-serif" fill="#fff" letterSpacing=".5">mobile</text></svg>;
}

function BillProviderLogo({ providerId, size = 38 }) {
  if (providerId === "smile") {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Smile">
        <circle cx="24" cy="24" r="23" fill="#6B35A5" />
        <path d="M14 27c2.2 5 6 7.5 10 7.5s7.8-2.5 10-7.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        <circle cx="17" cy="19" r="2" fill="#fff" /><circle cx="31" cy="19" r="2" fill="#fff" />
      </svg>
    );
  }
  if (AIRTIME_NETWORKS[providerId]) {
    return <AirtimeNetworkLogo networkId={providerId} size={size} />;
  }
  return null;
}

function normalizeNigerianPhone(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("234")) digits = `0${digits.slice(3)}`;
  return digits;
}

function detectAirtimeNetwork(value) {
  const phone = normalizeNigerianPhone(value);
  if (phone.length < 4 || phone[0] !== "0") return null;
  return Object.entries(AIRTIME_NETWORKS).find(([, network]) => network.prefixes.includes(phone.slice(0, 4)))?.[0] || null;
}

function readRecentAirtimeNumbers() {
  try {
    const value = JSON.parse(localStorage.getItem(AIRTIME_RECENTS_KEY) || "[]");
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value
      .map(item => {
        const phone = normalizeNigerianPhone(item?.phone);
        const network = String(item?.network || detectAirtimeNetwork(phone) || "").trim().toLowerCase();
        if (phone.length !== 11 || !network || seen.has(phone)) return null;
        seen.add(phone);
        return { phone, network };
      })
      .filter(Boolean)
      .slice(0, 12);
  } catch {
    return [];
  }
}

function formatNigerianPhone(value) {
  const digits = normalizeNigerianPhone(value);
  if (digits.length === 11) return `${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
  return digits;
}

function normalizeEpinStockState(payload) {
  const root =
    payload?.stock && typeof payload.stock === "object"
      ? payload
      : payload?.data && typeof payload.data === "object"
        ? payload.data
        : {};
  const stockMap = root.stock && typeof root.stock === "object" ? root.stock : {};
  const packSize = Number(root.pack_size ?? root.packSize);
  const maxPacks = Number(root.max_packs_per_transaction ?? root.maxPacksPerTransaction);

  return {
    stock: stockMap,
    pack_size: Number.isFinite(packSize) && packSize > 0 ? Math.floor(packSize) : DEFAULT_EPIN_PACK_SIZE,
    max_packs_per_transaction:
      Number.isFinite(maxPacks) && maxPacks > 0 ? Math.floor(maxPacks) : DEFAULT_EPIN_MAX_PACKS
  };
}

function normalizeDataPlansResponse(payload, fallbackNetwork) {
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.plans)
      ? payload.plans
      : Array.isArray(payload?.data?.plans)
        ? payload.data.plans
        : Array.isArray(payload?.data)
          ? payload.data
          : [];

  return rawList
    .map((item, idx) => {
      if (!item || typeof item !== "object") return null;
      const variationCode = String(
        item.variation_code ||
        item.variationCode ||
        item.code ||
        item.plan_code ||
        item.planCode ||
        item.id ||
        ""
      ).trim();

      const rawPrice =
        item.amount ??
        item.price ??
        item.variation_amount ??
        item.tariff ??
        0;
      const numericPrice = Number(String(rawPrice).replace(/[^\d.]/g, ""));

      const name = String(
        item.name ||
        item.title ||
        item.plan_name ||
        item.planName ||
        item.bundle ||
        item.data_value ||
        item.size ||
        variationCode ||
        `Data Plan ${idx + 1}`
      ).trim();

      const validity = String(
        item.validity ||
        item.duration ||
        item.validity_period ||
        item.validityPeriod ||
        item.day ||
        "Standard"
      ).trim();

      if (!variationCode || !Number.isFinite(numericPrice) || numericPrice <= 0) {
        return null;
      }

      const combinedText = `${name} ${validity} ${variationCode}`.toLowerCase();
      let bucket = "monthly";
      if (
        combinedText.includes("daily") ||
        combinedText.includes("1 day") ||
        combinedText.includes("24hrs") ||
        combinedText.includes("24 hrs") ||
        combinedText.includes("2 days") ||
        combinedText.includes("3 days")
      ) {
        bucket = "daily";
      } else if (
        combinedText.includes("weekly") ||
        combinedText.includes("7 days") ||
        combinedText.includes("14 days") ||
        combinedText.includes("2 weeks") ||
        combinedText.includes("1 week")
      ) {
        bucket = "weekly";
      }

      return {
        key: `${fallbackNetwork}-${variationCode}-${idx}`,
        variationCode,
        name,
        validity,
        amount: numericPrice,
        bucket,
        network: String(item.network || fallbackNetwork || "").toLowerCase()
      };
    })
    .filter(Boolean);
}

function normalizeCatalogPlansResponse(payload, fallbackProvider) {
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.packages)
      ? payload.packages
      : Array.isArray(payload?.plans)
        ? payload.plans
        : Array.isArray(payload?.data?.packages)
          ? payload.data.packages
          : Array.isArray(payload?.data?.plans)
            ? payload.data.plans
            : Array.isArray(payload?.data)
              ? payload.data
              : [];

  return rawList
    .map((item, idx) => {
      if (!item || typeof item !== "object") return null;
      const variationCode = String(
        item.variation_code ||
        item.variationCode ||
        item.package_code ||
        item.packageCode ||
        item.code ||
        item.plan_code ||
        item.planCode ||
        item.id ||
        ""
      ).trim();

      const rawPrice =
        item.amount ??
        item.price ??
        item.variation_amount ??
        item.tariff ??
        0;
      const numericPrice = Number(String(rawPrice).replace(/[^\d.]/g, ""));

      const name = String(
        item.name ||
        item.title ||
        item.package_name ||
        item.packageName ||
        item.plan_name ||
        item.planName ||
        variationCode ||
        `Plan ${idx + 1}`
      ).trim();

      const validity = String(
        item.validity ||
        item.duration ||
        item.validity_period ||
        item.validityPeriod ||
        item.service_type ||
        ""
      ).trim();

      if (!variationCode || !Number.isFinite(numericPrice) || numericPrice <= 0) {
        return null;
      }

      return {
        key: `${fallbackProvider}-${variationCode}-${idx}`,
        variationCode,
        name,
        validity,
        amount: numericPrice
      };
    })
    .filter(Boolean);
}

function normalizeBillStatus(rawStatus, pendingFlag = false) {
  const s = extractStatusText(rawStatus);
  if (s === "refunded") return "REFUNDED";
  if (s === "failed" || s === "reversed" || s === "error" || s === "cancelled") return "FAILED";
  if (s === "completed" || s === "success" || s === "successful" || s === "settled") return "COMPLETED";
  if (pendingFlag || s === "processing" || s === "pending" || s === "queued" || s === "in_progress") {
    return "PROCESSING";
  }
  return s ? s.toUpperCase() : "COMPLETED";
}

function isTerminalBillStatus(status) {
  const normalized = normalizeBillStatus(status);
  return normalized === "COMPLETED" || normalized === "FAILED" || normalized === "REFUNDED";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseTxMetadata(rawMeta) {
  if (!rawMeta) return {};
  if (typeof rawMeta === "object") return rawMeta;
  try {
    return JSON.parse(rawMeta);
  } catch {
    return {};
  }
}

function normalizeStringList(val) {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map(v => {
        if (typeof v === "string") return v.trim();
        if (v && typeof v === "object") {
          return String(v.pin || v.exam_pin || v.voucher_pin || v.token || v.code || v.serial || "").trim();
        }
        return "";
      })
      .filter(Boolean);
  }
  if (typeof val === "string" && val.trim()) {
    return val.split(/[\n,;]+/).map(v => v.trim()).filter(Boolean);
  }
  if (typeof val === "object") {
    const nested = val.pin || val.exam_pin || val.voucher_pin || val.token || val.code;
    return nested ? [String(nested).trim()] : [];
  }
  return [];
}

function pickFirstNonEmpty(containers, keys) {
  for (const c of containers) {
    if (!c || typeof c !== "object") continue;
    for (const k of keys) {
      const v = c[k];
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        return String(v).trim();
      }
    }
  }
  return "";
}

function sanitizeVoucherId(raw) {
  const cleaned = String(raw || "").trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(cleaned)) return "";
  return cleaned;
}

function extractEpinCardsFromRecord(record, meta = {}) {
  const gw = parseTxMetadata(record?.gateway_response);
  const gwData = gw?.data && typeof gw.data === "object" ? gw.data : {};
  const gwTx = gw?.transaction && typeof gw.transaction === "object" ? gw.transaction : {};
  const containers = [record, meta, gw, gwData, gwTx, gwTx?.metadata, gwData?.metadata];

  const rawCards = [];
  for (const c of containers) {
    if (c && typeof c === "object" && Array.isArray(c.epin_cards)) {
      rawCards.push(...c.epin_cards);
    }
  }

  const seen = new Set();
  const normalized = [];
  for (let i = 0; i < rawCards.length; i += 1) {
    const card = rawCards[i];
    if (!card || typeof card !== "object") continue;
    const rawId = String(card.id || card.voucher_id || "").trim();
    const safeId = sanitizeVoucherId(rawId);
    const dedupeKey = safeId || rawId || `pack-${i}`;
    if (!dedupeKey || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const imageUrl = String(card.image_url || card.imageUrl || "").trim();
    const safeImageUrl = /^data:image\/(webp|png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(imageUrl)
      ? imageUrl
      : "";
    const downloadUrl = String(card.download_url || card.downloadUrl || "").trim();

    normalized.push({
      id: safeId || "",
      displayId: rawId || `pack-${i}`,
      network: String(card.network || "").trim().toUpperCase(),
      denomination: Number(card.denomination || 0),
      piecesCount: Number(card.pieces_count ?? card.piecesCount ?? DEFAULT_EPIN_PACK_SIZE),
      imageUrl: safeImageUrl,
      downloadUrl
    });
  }

  return normalized;
}

function extractBillCodesFromRecord(record, meta = {}) {
  const gw = parseTxMetadata(record?.gateway_response);
  const gwData = gw?.data && typeof gw.data === "object" ? gw.data : {};
  const gwTx = gw?.transaction && typeof gw.transaction === "object" ? gw.transaction : {};
  const gwReceipt = gw?.receipt && typeof gw.receipt === "object" ? gw.receipt : {};
  const containers = [record, meta, gw, gwData, gwTx, gwReceipt];

  const tokens = Array.from(new Set([
    ...normalizeStringList(record?.tokens),
    ...normalizeStringList(meta.tokens),
    ...normalizeStringList(meta.electricity_token),
    ...normalizeStringList(meta.token),
    ...normalizeStringList(gw.token),
    ...normalizeStringList(gw.electricity_token),
    ...normalizeStringList(gwData.token),
    ...normalizeStringList(gwData.electricity_token),
    ...normalizeStringList(gwReceipt.token),
    ...normalizeStringList(gwReceipt.electricity_token)
  ]));

  const pins = Array.from(new Set([
    ...normalizeStringList(record?.pins),
    ...normalizeStringList(record?.education_exam_pins),
    ...normalizeStringList(meta.pins),
    ...normalizeStringList(meta.education_exam_pins),
    ...normalizeStringList(meta.educationExamPins),
    ...normalizeStringList(meta.pin),
    ...normalizeStringList(gw.pin),
    ...normalizeStringList(gw.voucher_pin),
    ...normalizeStringList(gw.education_exam_pins),
    ...normalizeStringList(gwData.pin),
    ...normalizeStringList(gwData.voucher_pin),
    ...normalizeStringList(gwData.education_exam_pins),
    ...normalizeStringList(gwTx.education_exam_pins)
  ]));

  const epinCards = extractEpinCardsFromRecord(record, meta);

  const delivery = {
    electricityUnits: pickFirstNonEmpty(containers, ["electricity_units", "electricityUnits", "units"]),
    kct1: pickFirstNonEmpty(containers, ["kct1", "kct_1"]),
    kct2: pickFirstNonEmpty(containers, ["kct2", "kct_2"]),
    vatAmount: pickFirstNonEmpty(containers, ["vat_amount", "vatAmount"]),
    electricityValue: pickFirstNonEmpty(containers, ["electricity_value", "electricityValue"]),
    tariffRate: pickFirstNonEmpty(containers, ["tariff_rate", "tariffRate"]),
    debtAmount: pickFirstNonEmpty(containers, ["debt_amount", "debtAmount"]),
    debtAmountPaid: pickFirstNonEmpty(containers, ["debt_amount_paid", "debtAmountPaid"]),
    debtRemaining: pickFirstNonEmpty(containers, ["debt_remaining", "debtRemaining"]),
    freeUnits: pickFirstNonEmpty(containers, ["free_units", "freeUnits"]),
    refundUnits: pickFirstNonEmpty(containers, ["refund_units", "refundUnits"]),
    customerName: pickFirstNonEmpty(containers, ["customer_name", "customerName"]),
    address: pickFirstNonEmpty(containers, ["address"]),
    disco: pickFirstNonEmpty(containers, ["disco"])
  };

  return { tokens, pins, epinCards, delivery };
}

function getTxKey(tx, idx) {
  return String(tx?.id ?? tx?.reference ?? tx?.ref ?? `bill-${idx}`);
}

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

function syncWalletBalanceCache(nextBalance) {
  const numeric = Number(nextBalance);
  if (!Number.isFinite(numeric)) return;

  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    const currentCache = raw ? JSON.parse(raw) : {};
    const nextBalanceData = {
      ...(currentCache.balanceData || {}),
      walletBalance: numeric,
      netWorthUSD: numeric / 1500,
      liquidity: `₦${numeric.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    };
    const nextCache = {
      ...currentCache,
      balanceData: nextBalanceData,
      updatedAt: Date.now()
    };
    localStorage.setItem(WALLET_CACHE_KEY, JSON.stringify(nextCache));
    window.dispatchEvent(
      new CustomEvent(WALLET_UPDATED_EVENT, {
        detail: {
          balanceData: nextBalanceData,
          walletBalance: numeric
        }
      })
    );
  } catch {}
}

export default function BillsPage({
  globalCurrency,
  formatDisplayCurrency,
  convertFromNGN,
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth
}) {
  const initialCategories = useMemo(() => readCachedCatalog(), []);
  const initialSelection = useMemo(
    () => resolveSelectionFromCategories(initialCategories),
    [initialCategories]
  );

  const isGuest = Boolean(isGuestPreview || !currentUser);
  const resolvedUserId = isGuest ? null : readStoredUserId(currentUser);

  const formatBillAmount = useCallback((amountInNGN, options = {}) => {
    const numeric = extractNumericAmount(amountInNGN, 0);
    if (typeof formatDisplayCurrency === "function" && globalCurrency) {
      return formatDisplayCurrency(numeric, globalCurrency, options);
    }
    if (typeof convertFromNGN === "function" && globalCurrency) {
      const converted = convertFromNGN(numeric, globalCurrency);
      const symbol = globalCurrency.symbol || globalCurrency.currency || "₦";
      return `${symbol}${Number(converted || 0).toLocaleString(undefined, {
        minimumFractionDigits: options.minimumFractionDigits ?? 2,
        maximumFractionDigits: options.maximumFractionDigits ?? 2
      })}`;
    }
    return `₦${numeric.toLocaleString(undefined, {
      minimumFractionDigits: options.minimumFractionDigits ?? 2,
      maximumFractionDigits: options.maximumFractionDigits ?? 2
    })}`;
  }, [formatDisplayCurrency, convertFromNGN, globalCurrency]);

  const displayCurrencyCode = globalCurrency?.currency || "NGN";

  const [userId, setUserId] = useState(() => (isGuestPreview || !currentUser ? null : readStoredUserId(currentUser)));
  const [billCategories, setBillCategories] = useState(() => initialCategories);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(() => initialCategories.length === 0);
  const [catalogError, setCatalogError] = useState("");
  const [discountRates, setDiscountRates] = useState(null);
  const [epinStock, setEpinStock] = useState(null);

  const [selectedCategory, setSelectedCategory] = useState(() => initialSelection.category?.id || "");
  const [activeCategoryObj, setActiveCategoryObj] = useState(() => initialSelection.category);
  const [selectedProvider, setSelectedProvider] = useState(() => initialSelection.provider);
  const [customerRef, setCustomerRef] = useState("");
  const [recentAirtimeNumbers, setRecentAirtimeNumbers] = useState(readRecentAirtimeNumbers);
  const [airtimeNetworkManuallySelected, setAirtimeNetworkManuallySelected] = useState(false);
  const [amount, setAmount] = useState("");
  const [meterType, setMeterType] = useState("prepaid");
  const [subscriptionType, setSubscriptionType] = useState("renew");
  const [educationServiceType, setEducationServiceType] = useState("result_checker");

  // Data bundle catalog state
  const [dataPlans, setDataPlans] = useState([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(false);
  const [dataPlansError, setDataPlansError] = useState("");
  const [planFilterBucket, setPlanFilterBucket] = useState("all");
  const [selectedDataPlan, setSelectedDataPlan] = useState(null);

  // Cable TV & Education catalog plan state
  const [servicePlans, setServicePlans] = useState([]);
  const [isLoadingServicePlans, setIsLoadingServicePlans] = useState(false);
  const [servicePlansError, setServicePlansError] = useState("");
  const [selectedServicePlan, setSelectedServicePlan] = useState(null);

  // ePIN pack state (pack_size pieces per pack * quantity * denomination)
  const [epinDenom, setEpinDenom] = useState(200);
  const [epinQty, setEpinQty] = useState(1);

  const [walletBalance, setWalletBalance] = useState(0);
  const [recentBills, setRecentBills] = useState([]);
  const [isSyncingLedger, setIsSyncingLedger] = useState(false);
  const [historyDropdownOpen, setHistoryDropdownOpen] = useState(false);
  const [visibleBillCount, setVisibleBillCount] = useState(HISTORY_PAGE_SIZE);
  const historyCardRef = useRef(null);

  // On phones, bring the history card to the top of the screen when it opens.
  useEffect(() => {
    if (!historyDropdownOpen) {
      setVisibleBillCount(HISTORY_PAGE_SIZE);
      return undefined;
    }
    if (!window.matchMedia?.("(max-width: 768px)").matches) return undefined;
    const timer = setTimeout(() => {
      historyCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 360);
    return () => clearTimeout(timer);
  }, [historyDropdownOpen]);

  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedCustomerName, setVerifiedCustomerName] = useState(null);
  const [verifiedMeterMeta, setVerifiedMeterMeta] = useState(null);
  const [verificationError, setVerificationError] = useState("");
  const [rateLimitCooldownUntil, setRateLimitCooldownUntil] = useState(0);

  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [lastSettledTx, setLastSettledTx] = useState(null);
  const [settledNotice, setSettledNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [copiedCode, setCopiedCode] = useState("");
  const [voucherImagesById, setVoucherImagesById] = useState({});
  const [loadingVoucherId, setLoadingVoucherId] = useState("");
  const [voucherImageError, setVoucherImageError] = useState("");

  const [openSummaryKey, setOpenSummaryKey] = useState(null);
  const [downloadedInvoiceKey, setDownloadedInvoiceKey] = useState("");

  const verifySeqRef = useRef(0);
  const billCategoriesRef = useRef(billCategories);
  const selectedCategoryRef = useRef(selectedCategory);
  const currentUserRef = useRef(currentUser);
  const userIdRef = useRef(userId);
  const purchaseIdempotencyKeyRef = useRef("");
  const pollTimerRef = useRef(null);
  const pollRunRef = useRef(0);
  const copyTimerRef = useRef(null);
  const voucherImagesRef = useRef({});
  const mountedRef = useRef(true);

  const epinPackSize = epinStock?.pack_size || DEFAULT_EPIN_PACK_SIZE;
  const epinMaxPacks = epinStock?.max_packs_per_transaction || DEFAULT_EPIN_MAX_PACKS;
  const epinQuantities = useMemo(
    () => Array.from({ length: Math.max(1, epinMaxPacks) }, (_, idx) => idx + 1),
    [epinMaxPacks]
  );

  const selectedEpinAvailablePacks = useMemo(() => {
    if (selectedCategory !== "epin" || !selectedProvider?.id || !epinStock?.stock) return null;
    const netStock = epinStock.stock[String(selectedProvider.id).toUpperCase()];
    if (!netStock || typeof netStock !== "object") return null;
    const raw = netStock[String(epinDenom)];
    if (raw === undefined || raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : null;
  }, [selectedCategory, selectedProvider?.id, epinStock, epinDenom]);

  useEffect(() => {
    if (epinQty > epinMaxPacks) {
      setEpinQty(epinMaxPacks);
    }
  }, [epinQty, epinMaxPacks]);

  useEffect(() => {
    voucherImagesRef.current = voucherImagesById;
  }, [voucherImagesById]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      Object.values(voucherImagesRef.current).forEach(url => {
        if (url) URL.revokeObjectURL(url);
      });
      voucherImagesRef.current = {};
    };
  }, []);

  useEffect(() => { billCategoriesRef.current = billCategories; }, [billCategories]);
  useEffect(() => { selectedCategoryRef.current = selectedCategory; }, [selectedCategory]);
  useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);
  useEffect(() => { userIdRef.current = userId; }, [userId]);

  const stopPollingReference = useCallback(() => {
    pollRunRef.current += 1;
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const clearVoucherImages = useCallback(() => {
    const currentUrls = Object.values(voucherImagesRef.current);
    voucherImagesRef.current = {};
    setVoucherImagesById({});
    currentUrls.forEach(url => {
      if (url) URL.revokeObjectURL(url);
    });
    setVoucherImageError("");
    setLoadingVoucherId("");
  }, []);

  const resetAttemptIdempotencyKey = useCallback(() => {
    purchaseIdempotencyKeyRef.current = "";
  }, []);

  const copyCodeValue = useCallback(async (val) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(String(val));
      if (!mountedRef.current) return;
      setCopiedCode(String(val));
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopiedCode("");
      }, 2000);
    } catch {}
  }, []);

  const fetchVoucherImage = useCallback(async (rawVoucherId, { download = false } = {}) => {
    const voucherId = sanitizeVoucherId(rawVoucherId);
    if (!voucherId || isGuest) return;
    if (!download && voucherImagesRef.current[voucherId]) return;

    setLoadingVoucherId(voucherId);
    setVoucherImageError("");
    try {
      const query = download ? "?download=1" : "";
      const res = await fetch(
        `${API_BASE}/api/bills/epin/vouchers/${encodeURIComponent(voucherId)}/image${query}`,
        { headers: buildAuthHeaders(currentUserRef.current) }
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message || "Voucher image unavailable.");
      }
      const blob = await res.blob();
      if (!mountedRef.current) return;
      const url = URL.createObjectURL(blob);

      const previousUrl = voucherImagesRef.current[voucherId];
      voucherImagesRef.current = { ...voucherImagesRef.current, [voucherId]: url };
      setVoucherImagesById(prev => ({ ...prev, [voucherId]: url }));
      if (previousUrl && previousUrl !== url) {
        URL.revokeObjectURL(previousUrl);
      }

      if (download) {
        const link = document.createElement("a");
        const ext = blob.type.includes("png") ? "png" : blob.type.includes("jpeg") ? "jpg" : "webp";
        link.href = url;
        link.download = `CardNEXT-ePIN-${voucherId}.${ext}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (err) {
      if (mountedRef.current) {
        setVoucherImageError(err?.message || "Unable to load voucher image.");
      }
    } finally {
      if (mountedRef.current) setLoadingVoucherId("");
    }
  }, [isGuest]);

  const refreshEpinStock = useCallback(async ({ forceRefresh = false, signal } = {}) => {
    try {
      const query = forceRefresh ? "?refresh=1" : "";
      const stockRes = await fetch(`${API_BASE}/api/bills/epin-stock${query}`, { signal });
      if (!stockRes?.ok) return;
      const stockBody = await stockRes.json().catch(() => null);
      if (stockBody && mountedRef.current && !signal?.aborted) {
        setEpinStock(normalizeEpinStockState(stockBody));
      }
    } catch {}
  }, []);

  const syncLiveCatalogFromSogo = useCallback(async ({ forceRefresh = false, signal } = {}) => {
    setIsLoadingCatalog(prev => (billCategoriesRef.current.length === 0 ? true : prev));
    try {
      const query = forceRefresh ? "?refresh=1" : "";
      const [res, discountRes] = await Promise.all([
        fetch(`${API_BASE}/api/bills/catalog${query}`, { signal }),
        fetch(`${API_BASE}/api/bills/discount-rates`, { signal }).catch(() => null)
      ]);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        throw new Error(body?.message || "Unable to load bill services right now.");
      }

      if (discountRes?.ok) {
        const discountBody = await discountRes.json().catch(() => null);
        if (discountBody?.data && mountedRef.current && !signal?.aborted) {
          setDiscountRates(discountBody.data);
        }
      }

      await refreshEpinStock({ forceRefresh, signal });

      const liveCats = normalizeLiveCategories(body.categories);
      if (!mountedRef.current || signal?.aborted) return;

      setBillCategories(liveCats);
      writeCachedCatalog(liveCats);
      setCatalogError(liveCats.length === 0 ? "No active bill services are currently available." : "");

      setActiveCategoryObj(prevCat => {
        if (liveCats.length === 0) {
          setSelectedCategory("");
          setSelectedProvider(null);
          return null;
        }
        const matchedCat =
          liveCats.find(c => c.id === (prevCat?.id || selectedCategoryRef.current)) || liveCats[0];
        setSelectedCategory(matchedCat.id);
        setSelectedProvider(prevProv => {
          const matchedProv =
            matchedCat.providers.find(p => p.id === prevProv?.id) || matchedCat.providers[0];
          writePersistedBillsSelection(matchedCat.id, matchedProv.id);
          return matchedProv;
        });
        return matchedCat;
      });
    } catch (err) {
      if (err?.name === "AbortError") return;
      console.error("Failed to sync bills catalog:", err);
      if (mountedRef.current && billCategoriesRef.current.length === 0) {
        setCatalogError(err?.message || "Unable to load live services.");
      }
    } finally {
      if (!signal?.aborted && mountedRef.current) {
        setIsLoadingCatalog(false);
      }
    }
  }, [refreshEpinStock]);

  useEffect(() => {
    const controller = new AbortController();
    syncLiveCatalogFromSogo({ forceRefresh: false, signal: controller.signal });
    return () => controller.abort();
  }, [syncLiveCatalogFromSogo]);

  const billServiceMap = useMemo(
    () => new Map(billCategories.map(cat => [cat.id, cat])),
    [billCategories]
  );

  const billProviderMap = useMemo(
    () =>
      new Map(
        billCategories.flatMap(cat =>
          cat.providers.map(prov => [`${cat.id}:${prov.id}`, { cat, prov }])
        )
      ),
    [billCategories]
  );

  const allProviderIds = useMemo(
    () => new Set(billCategories.flatMap(cat => cat.providers.map(prov => prov.id.toLowerCase()))),
    [billCategories]
  );

  const isBillsPageTransaction = useCallback((tx) => {
    if (!tx || typeof tx !== "object") return false;
    const meta = parseTxMetadata(tx.metadata);
    const service = normalizeCategoryId(meta.serviceType || tx.serviceType || "");
    const provider = String(meta.provider || tx.provider || "").trim().toLowerCase();

    if (billServiceMap.has(service)) return true;
    if (allProviderIds.has(provider)) return true;
    return false;
  }, [billServiceMap, allProviderIds]);

  const isBillsPageTransactionRef = useRef(isBillsPageTransaction);
  useEffect(() => { isBillsPageTransactionRef.current = isBillsPageTransaction; }, [isBillsPageTransaction]);

  const formatBillTitle = useCallback((tx) => {
    const meta = parseTxMetadata(tx?.metadata);
    const service = normalizeCategoryId(meta.serviceType || tx?.serviceType || "");
    const provider = String(meta.provider || tx?.provider || "").trim().toLowerCase();

    const pairMatch = billProviderMap.get(`${service}:${provider}`);
    if (pairMatch) {
      const planLabel = meta.planName || tx?.planName;
      return planLabel
        ? `${pairMatch.prov.name} · ${planLabel}`
        : `${pairMatch.prov.name} · ${pairMatch.cat.name}`;
    }

    const catMatch = billServiceMap.get(service);
    if (catMatch && provider) {
      return `${provider.toUpperCase()} · ${catMatch.name}`;
    }
    if (catMatch) {
      return catMatch.name;
    }
    if (provider) {
      return `${provider.toUpperCase()} Utility`;
    }
    return "Utility Payment";
  }, [billProviderMap, billServiceMap]);

  useEffect(() => {
    if (selectedCategory && selectedProvider?.id) {
      writePersistedBillsSelection(selectedCategory, selectedProvider.id);
    }
  }, [selectedCategory, selectedProvider?.id]);

  const saveRecentAirtimeNumber = useCallback((phone, networkId) => {
    const normalized = normalizeNigerianPhone(phone);
    if (normalized.length !== 11 || !networkId) return;
    setRecentAirtimeNumbers(previous => {
      const next = [
        { phone: normalized, network: networkId },
        ...previous.filter(item => normalizeNigerianPhone(item.phone) !== normalized)
      ].slice(0, 12);
      try { localStorage.setItem(AIRTIME_RECENTS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    if (selectedCategory !== "epin") return;
    setAmount(String(epinDenom * epinPackSize * epinQty));
  }, [selectedCategory, epinDenom, epinPackSize, epinQty]);

  useEffect(() => {
    if (selectedCategory !== "data" || !selectedProvider?.id) return;

    const controller = new AbortController();
    const providerId = selectedProvider.id;

    setIsLoadingPlans(true);
    setDataPlansError("");
    setSelectedDataPlan(null);
    setAmount("");

    fetch(`${API_BASE}/api/bills/data-plans?network=${encodeURIComponent(providerId)}`, {
      signal: controller.signal
    })
      .then(async res => {
        const body = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(body?.message || `Unable to load ${selectedProvider.name} data plans.`);
        }
        return body;
      })
      .then(body => {
        if (controller.signal.aborted || !mountedRef.current) return;
        const parsed = normalizeDataPlansResponse(body, providerId);
        setDataPlans(parsed);
        if (parsed.length === 0) {
          setDataPlansError(`No data bundles returned for ${selectedProvider.name} right now.`);
        }
      })
      .catch(err => {
        if (err?.name === "AbortError" || !mountedRef.current) return;
        console.error("Failed to load data plans:", err);
        setDataPlans([]);
        setDataPlansError(err?.message || "Could not load data bundles.");
      })
      .finally(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setIsLoadingPlans(false);
        }
      });

    return () => controller.abort();
  }, [selectedCategory, selectedProvider?.id, selectedProvider?.name]);

  useEffect(() => {
    if ((selectedCategory !== "tv" && selectedCategory !== "education") || !selectedProvider?.id) {
      setServicePlans([]);
      setSelectedServicePlan(null);
      setServicePlansError("");
      return;
    }

    const controller = new AbortController();
    const queryParams = new URLSearchParams({ provider: selectedProvider.id });
    if (selectedCategory === "education" && selectedProvider.id === "waec") {
      queryParams.set("service_type", educationServiceType);
    }
    const endpoint = selectedCategory === "tv"
      ? `${API_BASE}/api/bills/cable-packages?${queryParams.toString()}`
      : `${API_BASE}/api/bills/education-plans?${queryParams.toString()}`;

    setIsLoadingServicePlans(true);
    setServicePlansError("");
    setSelectedServicePlan(null);
    setAmount("");

    fetch(endpoint, { signal: controller.signal })
      .then(async res => {
        const body = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(body?.message || `Unable to load ${selectedProvider.name} plans.`);
        }
        return body;
      })
      .then(body => {
        if (controller.signal.aborted || !mountedRef.current) return;
        const parsed = normalizeCatalogPlansResponse(body, selectedProvider.id);
        setServicePlans(parsed);
        if (parsed.length === 0) {
          setServicePlansError(`No plans returned for ${selectedProvider.name}; you can enter amount manually.`);
        }
      })
      .catch(err => {
        if (err?.name === "AbortError" || !mountedRef.current) return;
        console.error("Failed to load service plans:", err);
        setServicePlans([]);
        setServicePlansError(err?.message || "Could not load plans; enter amount manually.");
      })
      .finally(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setIsLoadingServicePlans(false);
        }
      });

    return () => controller.abort();
  }, [selectedCategory, selectedProvider?.id, selectedProvider?.name, educationServiceType]);

  const groupedDataPlans = useMemo(() => {
    const buckets = {
      daily: [],
      weekly: [],
      monthly: []
    };
    for (const plan of dataPlans) {
      if (buckets[plan.bucket]) {
        buckets[plan.bucket].push(plan);
      } else {
        buckets.monthly.push(plan);
      }
    }
    return buckets;
  }, [dataPlans]);

  const visibleBucketSections = useMemo(() => {
    if (planFilterBucket === "all") {
      return DATA_BUCKET_META.filter(b => groupedDataPlans[b.id]?.length > 0);
    }
    return DATA_BUCKET_META.filter(b => b.id === planFilterBucket && groupedDataPlans[b.id]?.length > 0);
  }, [planFilterBucket, groupedDataPlans]);

  const chooseAirtimeNetwork = (networkId) => {
    const airtimeCat = billServiceMap.get("airtime");
    const provider = airtimeCat?.providers.find(item => item.id === networkId);
    if (!provider) return;
    verifySeqRef.current += 1;
    resetAttemptIdempotencyKey();
    setSelectedProvider(provider);
    setAirtimeNetworkManuallySelected(true);
    setVerifiedCustomerName(null);
    setVerifiedMeterMeta(null);
    setVerificationError("");
    setRateLimitCooldownUntil(0);
  };

  const chooseDataNetwork = (networkId) => {
    const dataCat = billServiceMap.get("data");
    const provider = dataCat?.providers.find(item => item.id === networkId);
    if (!provider) return;
    verifySeqRef.current += 1;
    resetAttemptIdempotencyKey();
    setSelectedProvider(provider);
    setAirtimeNetworkManuallySelected(true);
    setVerifiedCustomerName(null);
    setVerifiedMeterMeta(null);
    setVerificationError("");
    setRateLimitCooldownUntil(0);
  };

  const handleDataNumberChange = (value) => {
    const normalized = normalizeNigerianPhone(value).slice(0, 11);
    verifySeqRef.current += 1;
    resetAttemptIdempotencyKey();
    setCustomerRef(normalized);
    setVerifiedCustomerName(null);
    setVerifiedMeterMeta(null);
    setVerificationError("");
    setRateLimitCooldownUntil(0);
    setErrorMessage("");
    const detected = detectAirtimeNetwork(normalized);
    const provider = detected
      ? billServiceMap.get("data")?.providers.find(item => item.id === detected)
      : null;
    if (provider && !airtimeNetworkManuallySelected) setSelectedProvider(provider);
    if (!provider && detected && normalized.length >= 4) {
      setVerificationError("This network is not available for data bundles. Please select an available provider.");
    } else if (!detected && normalized.length >= 4 && !airtimeNetworkManuallySelected) {
      setVerificationError("Network could not be identified. Please select it manually.");
    }
  };

  const handleAirtimeNumberChange = (value) => {
    const normalized = normalizeNigerianPhone(value).slice(0, 11);
    verifySeqRef.current += 1;
    resetAttemptIdempotencyKey();
    setCustomerRef(normalized);
    setVerifiedCustomerName(null);
    setVerifiedMeterMeta(null);
    setVerificationError("");
    setRateLimitCooldownUntil(0);
    setErrorMessage("");
    const detected = detectAirtimeNetwork(normalized);
    if (detected && !airtimeNetworkManuallySelected) {
      const provider = billServiceMap.get("airtime")?.providers.find(item => item.id === detected);
      if (provider) setSelectedProvider(provider);
    }
    if (!detected && normalized.length >= 4) setVerificationError("Network could not be identified. Please select it manually.");
  };

  const selectRecentAirtimeNumber = (item) => {
    const provider =
      activeCategoryObj?.providers.find(entry => entry.id === item.network) ||
      billServiceMap.get("airtime")?.providers.find(entry => entry.id === item.network);
    if (provider) setSelectedProvider(provider);
    verifySeqRef.current += 1;
    resetAttemptIdempotencyKey();
    setAirtimeNetworkManuallySelected(true);
    setCustomerRef(normalizeNigerianPhone(item.phone));
    setVerifiedCustomerName(null);
    setVerifiedMeterMeta(null);
    setVerificationError("");
    setRateLimitCooldownUntil(0);
    setErrorMessage("");
  };

  const removeRecentAirtimeNumber = (phone) => {
    setRecentAirtimeNumbers(previous => {
      const next = previous.filter(item => normalizeNigerianPhone(item.phone) !== normalizeNigerianPhone(phone));
      try { localStorage.setItem(AIRTIME_RECENTS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const triggerAuthPromptRef = useRef(null);
  const triggerAuthPrompt = useCallback(
    (actionLabel = "bill payments") => {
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
  useEffect(() => { triggerAuthPromptRef.current = triggerAuthPrompt; }, [triggerAuthPrompt]);

  const fetchWalletAndTransactions = useCallback(async (targetUserId, signal) => {
    if (isGuest) return;
    const activeId = targetUserId || resolvedUserId || userIdRef.current;
    if (!activeId) return;

    const authHeaders = buildAuthHeaders(currentUserRef.current);

    setIsSyncingLedger(true);
    try {
      const [balanceRes, billHistRes] = await Promise.all([
        fetch(`${API_BASE}/api/wallet/balance/${encodeURIComponent(activeId)}`, {
          headers: authHeaders,
          signal
        }),
        fetch(`${API_BASE}/api/bills/history/${encodeURIComponent(activeId)}`, {
          headers: authHeaders,
          signal
        })
      ]);

      if (billHistRes.status === 401) {
        triggerAuthPromptRef.current?.("view bill history");
        return;
      }

      const balanceData = balanceRes.ok ? await balanceRes.json().catch(() => null) : null;
      const billHistData = billHistRes.ok ? await billHistRes.json().catch(() => null) : null;

      if (!mountedRef.current || signal?.aborted) return;

      if (balanceData?.success && balanceData.walletBalance !== undefined) {
        const parsedBal = Number(balanceData.walletBalance || 0);
        if (Number.isFinite(parsedBal)) {
          setWalletBalance(parsedBal);
          syncWalletBalanceCache(parsedBal);
        }
      }

      const filterFn = isBillsPageTransactionRef.current;
      if (billHistData?.success && Array.isArray(billHistData.transactions)) {
        const filtered = billHistData.transactions.filter(filterFn);
        setRecentBills(filtered);
        setLastSettledTx(prev => {
          if (!prev?.reference) return prev;
          const matched = filtered.find(item => item.reference === prev.reference);
          return matched ? { ...prev, ...matched } : prev;
        });
      } else {
        const txRes = await fetch(`${API_BASE}/api/wallet/transactions/${encodeURIComponent(activeId)}`, {
          headers: authHeaders,
          signal
        });
        const txData = txRes.ok ? await txRes.json().catch(() => null) : null;
        if (mountedRef.current && !signal?.aborted && txData?.success && Array.isArray(txData.transactions)) {
          setRecentBills(txData.transactions.filter(filterFn));
        }
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error("Failed to sync wallet data:", err);
      }
    } finally {
      if (!signal?.aborted && mountedRef.current) {
        setIsSyncingLedger(false);
      }
    }
  }, [resolvedUserId, isGuest]);

  const pollTransactionReference = useCallback(async (reference, targetUserId, attempt = 0) => {
    stopPollingReference();
    if (!reference || isGuest || !mountedRef.current) return;
    const maxAttempts = 5;
    if (attempt >= maxAttempts) return;
    const run = pollRunRef.current;

    try {
      const res = await fetch(
        `${API_BASE}/api/bills/transactions/${encodeURIComponent(reference)}`,
        { headers: buildAuthHeaders(currentUserRef.current) }
      );
      const body = await res.json().catch(() => null);
      if (run !== pollRunRef.current || !res.ok) return;
      const txPayload = body?.transaction || body?.data || body;
      const nextStatus = normalizeBillStatus(txPayload?.status || body?.status, Boolean(body?.pending));

      if (res.ok && txPayload && mountedRef.current) {
        const prevMeta = parseTxMetadata(txPayload.metadata);
        const extracted = extractBillCodesFromRecord({
          ...txPayload,
          tokens: body?.tokens ?? txPayload?.tokens,
          pins: body?.pins ?? txPayload?.pins,
          epin_cards: body?.epin_cards ?? txPayload?.epin_cards,
          education_exam_pins: body?.education_exam_pins ?? txPayload?.education_exam_pins
        }, prevMeta);
        const voucherId = sanitizeVoucherId(prevMeta.voucherId || txPayload?.voucherId || extracted.epinCards[0]?.id || "");
        const mergedMeta = {
          ...prevMeta,
          ...(extracted.tokens.length ? { tokens: extracted.tokens } : {}),
          ...(extracted.pins.length ? { pins: extracted.pins } : {}),
          ...(extracted.epinCards.length ? { epin_cards: extracted.epinCards } : {}),
          ...(body?.education_exam_pins ? { education_exam_pins: body.education_exam_pins } : {}),
          ...(voucherId ? { voucherId } : {})
        };
        const updatedRecord = {
          ...txPayload,
          reference,
          amount: extractNumericAmount(txPayload.amount, 0),
          status: nextStatus,
          tokens: extracted.tokens,
          pins: extracted.pins,
          epin_cards: extracted.epinCards,
          metadata: mergedMeta
        };

        setLastSettledTx(prev => (prev && prev.reference === reference ? { ...prev, ...updatedRecord } : prev));
        if (nextStatus === "REFUNDED") {
          setSettledNotice("Provider refunded this transaction back to your wallet.");
        } else if (nextStatus === "FAILED") {
          setSettledNotice("Provider reported this transaction as failed.");
        } else if (nextStatus === "COMPLETED" && extracted.epinCards.length > 0) {
          setSettledNotice("ePIN voucher packs delivered and transaction confirmed.");
        } else if (nextStatus === "COMPLETED" && extracted.tokens.length > 0) {
          setSettledNotice("Token delivered and transaction confirmed.");
        } else if (nextStatus === "COMPLETED" && extracted.pins.length > 0) {
          setSettledNotice("Exam PIN delivered and transaction confirmed.");
        }
        setRecentBills(prev => {
          const exists = prev.some(item => item.reference === reference);
          if (exists) {
            return prev.map(item => (item.reference === reference ? { ...item, ...updatedRecord } : item));
          }
          return prev;
        });
        if (voucherId && !extracted.epinCards.some(c => c.imageUrl)) {
          fetchVoucherImage(voucherId);
        }

        if (isTerminalBillStatus(nextStatus)) {
          await fetchWalletAndTransactions(targetUserId);
          return;
        }
      }
    } catch (err) {
      console.error("Transaction poll error:", err);
    }

    if (!mountedRef.current || run !== pollRunRef.current) return;
    pollTimerRef.current = setTimeout(() => {
      pollTransactionReference(reference, targetUserId, attempt + 1);
    }, 15000 * (attempt + 1));
  }, [isGuest, stopPollingReference, fetchVoucherImage, fetchWalletAndTransactions]);

  useEffect(() => {
    if (isGuest) {
      stopPollingReference();
      clearVoucherImages();
      setUserId(null);
      setWalletBalance(0);
      setRecentBills([]);
      setPaymentSuccess(false);
      setLastSettledTx(null);
      setSettledNotice("");
      return;
    }

    const activeUserId = resolvedUserId;
    if (!activeUserId) {
      setUserId(null);
      return;
    }
    setUserId(activeUserId);

    const controller = new AbortController();
    fetchWalletAndTransactions(activeUserId, controller.signal);
    return () => controller.abort();
  }, [isGuest, resolvedUserId, fetchWalletAndTransactions, stopPollingReference, clearVoucherImages]);

  // Depend on the reference only. Depending on recentBills restarted polling after every response.
  const pendingReference = recentBills.find(tx => !isTerminalBillStatus(tx.status))?.reference || "";

  useEffect(() => {
    if (!historyDropdownOpen || isGuest || !userId || !pendingReference) return;
    pollTransactionReference(pendingReference, userId, 0);
  }, [historyDropdownOpen, isGuest, userId, pendingReference, pollTransactionReference]);

  useEffect(() => {
    const needsVerification =
      activeCategoryObj?.requiresCustomerRef &&
      !(selectedCategory === "education" && selectedProvider?.id === "waec");

    if (isGuest || !needsVerification || !selectedProvider?.id) {
      setIsVerifying(false);
      setVerifiedCustomerName(null);
      setVerifiedMeterMeta(null);
      setVerificationError("");
      return;
    }

    const trimmed = customerRef.trim();
    if (selectedCategory === "airtime" && !airtimeNetworkManuallySelected && !detectAirtimeNetwork(trimmed)) {
      setIsVerifying(false);
      setVerifiedCustomerName(null);
      setVerifiedMeterMeta(null);
      return;
    }
    // Don't send half-typed numbers to the provider
    const fullLength = { electricity: 11, tv: 10, education: 10 }[selectedCategory] || 0;
    const minLen = Math.max(activeCategoryObj.minRefLength || 4, fullLength);
    if (!trimmed || trimmed.length < minLen) {
      setIsVerifying(false);
      setVerifiedCustomerName(null);
      setVerifiedMeterMeta(null);
      setVerificationError("");
      return;
    }

    if (Date.now() < rateLimitCooldownUntil) {
      return;
    }

    const currentSeq = ++verifySeqRef.current;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setIsVerifying(true);
      setVerificationError("");
      setVerifiedCustomerName(null);
      setVerifiedMeterMeta(null);

      try {
        const endpoint = VERIFY_ENDPOINT_BY_SERVICE[selectedCategory] || "/api/bills/verify";
        const response = await fetch(`${API_BASE}${endpoint}`, {
          method: "POST",
          headers: buildAuthHeaders(currentUserRef.current, { "Content-Type": "application/json" }),
          signal: controller.signal,
          body: JSON.stringify({
            serviceType: selectedCategory,
            provider: selectedProvider.id,
            customerId: trimmed,
            account_id: trimmed,
            meterType
          })
        });
        const result = await response.json().catch(() => null);
        if (currentSeq !== verifySeqRef.current || !mountedRef.current) return;

        if (response.ok && result?.success && result?.verified !== false) {
          const validation = result.validation || {};
          const data = result.data || {};
          const resolvedName =
            validation.name ||
            validation.username ||
            data.customerName ||
            data.name ||
            data.customer_name ||
            "Verified Subscriber Account";

          setVerifiedCustomerName(resolvedName);

          if (selectedCategory === "electricity") {
            setVerifiedMeterMeta({
              minimumPurchaseAmount:
                data.minimumPurchaseAmount ?? data.minimum_purchase_amount ?? null,
              customerArrears:
                data.customerArrears ?? data.customer_arrears ?? null,
              serviceBand: data.serviceBand || data.service_band || null,
              accountType: data.accountType || data.account_type || null,
              address: data.address || null
            });
          } else if (selectedCategory === "bet_funding") {
            const rawMinPayable =
              validation.min_payable_amount ??
              validation.minPayableAmount ??
              data.min_payable_amount ??
              data.minimumPurchaseAmount ??
              null;
            const parsedMinPayable =
              rawMinPayable !== null && rawMinPayable !== undefined && Number.isFinite(Number(rawMinPayable))
                ? Number(rawMinPayable)
                : null;

            setVerifiedMeterMeta({
              minimumPurchaseAmount: parsedMinPayable,
              providerLabel: validation.provider_label || data.provider_label || selectedProvider.name,
              accountIdentifier: validation.account_identifier || data.account_identifier || trimmed,
              username: validation.username ?? data.username ?? null
            });
          }

          if (selectedCategory === "airtime" || selectedCategory === "data") {
            saveRecentAirtimeNumber(trimmed, selectedProvider.id);
          }
        } else {
          if (response.status === 429) {
            const retryAfterSec = Number(response.headers.get("Retry-After") || 15);
            const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? retryAfterSec * 1000 : 15000;
            setRateLimitCooldownUntil(Date.now() + waitMs);
            setVerificationError("Too many verification requests. Please wait a moment and try again.");
          } else if (response.status === 422) {
            setVerificationError(result?.message || "Account could not be verified. Check the ID and try again.");
          } else {
            setVerificationError(result?.message || "Could not verify subscriber or meter details.");
          }
        }
      } catch (err) {
        if (err?.name === "AbortError" || currentSeq !== verifySeqRef.current || !mountedRef.current) return;
        console.error("Verification error:", err);
        setVerificationError("Unable to reach verification service.");
      } finally {
        if (currentSeq === verifySeqRef.current && mountedRef.current) {
          setIsVerifying(false);
        }
      }
    }, 1200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    customerRef,
    selectedCategory,
    selectedProvider,
    meterType,
    activeCategoryObj,
    saveRecentAirtimeNumber,
    airtimeNetworkManuallySelected,
    rateLimitCooldownUntil,
    isGuest
  ]);

  const handleCategoryChange = (catId) => {
    const catObj = billServiceMap.get(catId);
    if (!catObj || !catObj.providers.length) return;
    stopPollingReference();
    clearVoucherImages();
    verifySeqRef.current += 1;
    resetAttemptIdempotencyKey();
    setSelectedCategory(catId);
    const nextProvider = catObj.providers[0];
    setActiveCategoryObj(catObj);
    setSelectedProvider(nextProvider);
    writePersistedBillsSelection(catObj.id, nextProvider.id);
    setCustomerRef("");
    setAmount(catId === "epin" ? String(epinDenom * epinPackSize * epinQty) : "");
    setSelectedDataPlan(null);
    setSelectedServicePlan(null);
    setPlanFilterBucket("all");
    setSubscriptionType("renew");
    setEducationServiceType(nextProvider.id === "jamb" ? "jamb" : "result_checker");
    setAirtimeNetworkManuallySelected(false);
    setIsVerifying(false);
    setVerifiedCustomerName(null);
    setVerifiedMeterMeta(null);
    setVerificationError("");
    setRateLimitCooldownUntil(0);
    setErrorMessage("");
    if (catId === "epin") {
      refreshEpinStock({ forceRefresh: true });
    }
  };

  const handleSelectServicePlan = (plan) => {
    resetAttemptIdempotencyKey();
    setSelectedServicePlan(plan);
    setAmount(String(plan.amount));
    setErrorMessage("");
  };

  const effectiveElectricityMinimum = useMemo(() => {
    const meterMin = Number(verifiedMeterMeta?.minimumPurchaseAmount || 0);
    return Math.max(MIN_ELECTRICITY_AMOUNT, Number.isFinite(meterMin) ? meterMin : 0);
  }, [verifiedMeterMeta]);

  const effectiveBettingMinimum = useMemo(() => {
    if (selectedCategory !== "bet_funding") return MIN_BETTING_AMOUNT;
    const betMin = Number(verifiedMeterMeta?.minimumPurchaseAmount || 0);
    return Math.max(MIN_BETTING_AMOUNT, Number.isFinite(betMin) ? betMin : 0);
  }, [selectedCategory, verifiedMeterMeta]);

  const executePayment = useCallback(async (planOverride = null) => {
    if (isProcessing || !selectedProvider || !activeCategoryObj) return;

    if (isGuest || !userId || userId === "null" || userId === "undefined") {
      triggerAuthPrompt(`Pay ${selectedProvider.name}`);
      return;
    }

    const authToken = readAuthToken(currentUser);
    if (!authToken) {
      triggerAuthPrompt(`Pay ${selectedProvider.name}`);
      return;
    }

    const activePlan = selectedCategory === "data" ? (planOverride || selectedDataPlan) : null;
    const activeCatalogPlan = (selectedCategory === "tv" || selectedCategory === "education") ? selectedServicePlan : null;
    const isWaecEducation = selectedCategory === "education" && selectedProvider.id === "waec";
    const needsRefCheck = activeCategoryObj.requiresCustomerRef && !isWaecEducation;

    if (selectedCategory === "data") {
      if (!activePlan) {
        setErrorMessage("Please select a data bundle plan to buy.");
        return;
      }
      const normalizedPhone = normalizeNigerianPhone(customerRef);
      if (normalizedPhone.length !== 11 || !normalizedPhone.startsWith("0")) {
        setErrorMessage("Enter a valid 11-digit recipient phone number first.");
        return;
      }
      if (verificationError) {
        setErrorMessage(verificationError);
        return;
      }
    }

    if (selectedCategory === "education" && !activeCatalogPlan?.variationCode) {
      setErrorMessage(`Please select a ${selectedProvider.name} plan before continuing.`);
      return;
    }

    if (selectedCategory === "epin") {
      if (epinQty > epinMaxPacks) {
        setErrorMessage(`Maximum ${epinMaxPacks} ePIN packs allowed per transaction.`);
        return;
      }
      if (selectedEpinAvailablePacks !== null && selectedEpinAvailablePacks < epinQty) {
        setErrorMessage(
          selectedEpinAvailablePacks === 0
            ? `${selectedProvider.name} ₦${epinDenom} ePIN packs are currently out of stock.`
            : `Only ${selectedEpinAvailablePacks} ${selectedProvider.name} ₦${epinDenom} ePIN pack(s) available.`
        );
        return;
      }
    }

    const numericAmt = selectedCategory === "data" && activePlan
      ? Number(activePlan.amount)
      : selectedCategory === "epin"
        ? Number(epinDenom * epinPackSize * epinQty)
        : Number(amount);

    if ((needsRefCheck && !customerRef.trim()) || (selectedCategory !== "education" && (!Number.isFinite(numericAmt) || numericAmt <= 0))) return;

    if (selectedCategory === "electricity" && numericAmt < effectiveElectricityMinimum) {
      setErrorMessage(`Minimum electricity purchase for this meter is ₦${effectiveElectricityMinimum.toLocaleString()}.`);
      return;
    }

    if (selectedCategory === "bet_funding" && numericAmt < effectiveBettingMinimum) {
      setErrorMessage(`Minimum betting funding amount for this account is ₦${effectiveBettingMinimum.toLocaleString()}.`);
      return;
    }

    if (
      selectedCategory !== "data" &&
      needsRefCheck &&
      (verificationError || !verifiedCustomerName)
    ) {
      setErrorMessage("Please enter a valid, verified subscriber or meter identifier before paying.");
      return;
    }

    if (numericAmt > Number(walletBalance || 0)) {
      setErrorMessage("Insufficient wallet balance. Please fund your account.");
      return;
    }

    stopPollingReference();
    clearVoucherImages();
    setIsProcessing(true);
    setErrorMessage("");
    setSettledNotice("");

    const attemptKey = purchaseIdempotencyKeyRef.current || createIdempotencyKey();
    purchaseIdempotencyKeyRef.current = attemptKey;

    const trimmedRef = customerRef.trim() || "N/A";
    const resolvedVariationCode = activePlan?.variationCode || activeCatalogPlan?.variationCode || "";
    const resolvedPlanName =
      activePlan?.name ||
      activeCatalogPlan?.name ||
      (selectedCategory === "epin" ? `${epinQty}x ₦${epinDenom} Pack (${epinPackSize} pcs)` : "");
    const purchaseEndpoint = PURCHASE_ENDPOINT_BY_SERVICE[selectedCategory] || "/api/bills/purchase";
    const resolvedEduServiceType =
      selectedProvider.id === "jamb"
        ? "jamb"
        : ["result_checker", "registration", "jamb"].includes(educationServiceType)
          ? educationServiceType
          : "result_checker";

    try {
      const response = await fetch(`${API_BASE}${purchaseEndpoint}`, {
        method: "POST",
        headers: buildAuthHeaders(currentUser, {
          "Content-Type": "application/json",
          "Idempotency-Key": attemptKey,
          "X-Idempotency-Key": attemptKey
        }),
        body: JSON.stringify({
          userId: Number.isNaN(Number(userId)) ? userId : Number(userId),
          provider: selectedProvider.id,
          serviceType: selectedCategory,
          ...(numericAmt > 0 ? { amount: numericAmt } : {}),
          customerId: trimmedRef,
          ...(selectedCategory === "bet_funding" ? { account_id: trimmedRef } : {}),
          ...(selectedCategory === "education" && selectedProvider.id === "jamb"
            ? { profile_id: trimmedRef }
            : {}),
          meterType,
          subscriptionType,
          idempotencyKey: attemptKey,
          ...(selectedCategory === "electricity"
            ? { minimumPurchaseAmount: effectiveElectricityMinimum }
            : {}),
          ...(selectedCategory === "bet_funding"
            ? { minimumPurchaseAmount: effectiveBettingMinimum }
            : {}),
          ...(selectedCategory === "epin"
            ? { network: selectedProvider.id, denomination: epinDenom, quantity: epinQty }
            : {}),
          ...(selectedCategory === "education"
            ? { service_type: resolvedEduServiceType, quantity: epinQty }
            : {}),
          ...(resolvedVariationCode
            ? {
                planCode: resolvedVariationCode,
                variation_code: resolvedVariationCode
              }
            : {}),
          ...(resolvedPlanName ? { planName: resolvedPlanName } : {})
        })
      });

      const result = await response.json().catch(() => null);
      if (!mountedRef.current) return;

      if (response.status === 401) {
        resetAttemptIdempotencyKey();
        setErrorMessage(result?.message || "Session expired. Please sign in again.");
        triggerAuthPrompt(`Pay ${selectedProvider.name}`);
        return;
      }

      const accepted = response.status === 201 || (response.ok && Boolean(result?.success));
      if (accepted) {
        resetAttemptIdempotencyKey();
        if (selectedCategory === "epin") {
          refreshEpinStock({ forceRefresh: true });
        }
        if (selectedCategory === "airtime" || selectedCategory === "data") {
          saveRecentAirtimeNumber(trimmedRef, selectedProvider.id);
        }
        const effectiveChargedAmt = extractNumericAmount(result?.transaction?.amount, numericAmt);
        const nextBalance =
          result?.newBalance !== undefined
            ? Number(result.newBalance)
            : Math.max(0, Number(walletBalance || 0) - effectiveChargedAmt);

        const normalizedStatus = normalizeBillStatus(
          result?.transaction?.status || result?.status,
          response.status === 201 || Boolean(result?.pending)
        );
        const txMeta = parseTxMetadata(result?.transaction?.metadata);
        const extracted = extractBillCodesFromRecord({
          ...(result?.transaction || {}),
          tokens: result?.tokens,
          pins: result?.pins,
          epin_cards: result?.epin_cards,
          education_exam_pins: result?.education_exam_pins,
          gateway_response: result?.data
        }, txMeta);
        const voucherId = sanitizeVoucherId(txMeta.voucherId || extracted.epinCards[0]?.id || "");

        const settledRecord = {
          ...(result?.transaction || {}),
          id: result?.transaction?.id || `local-${Date.now()}`,
          reference: result?.transaction?.reference || result?.data?.reference || attemptKey,
          type: "bill_payment",
          amount: effectiveChargedAmt,
          currency: "NGN",
          status: normalizedStatus,
          tokens: extracted.tokens,
          pins: extracted.pins,
          epin_cards: extracted.epinCards,
          metadata: {
            ...txMeta,
            provider: selectedProvider.id,
            serviceType: selectedCategory,
            customerId: trimmedRef,
            meterType: selectedCategory === "electricity" ? meterType : undefined,
            planCode: resolvedVariationCode || undefined,
            planName: resolvedPlanName || undefined,
            ...(extracted.tokens.length ? { tokens: extracted.tokens } : {}),
            ...(extracted.pins.length ? { pins: extracted.pins } : {}),
            ...(extracted.epinCards.length ? { epin_cards: extracted.epinCards } : {}),
            ...(voucherId ? { voucherId } : {})
          },
          created_at: result?.transaction?.created_at || new Date().toISOString()
        };

        if (Number.isFinite(nextBalance)) {
          setWalletBalance(nextBalance);
          syncWalletBalanceCache(nextBalance);
        }
        setLastSettledTx(settledRecord);
        setSettledNotice(result?.message || "");
        if (voucherId && !extracted.epinCards.some(c => c.imageUrl)) {
          fetchVoucherImage(voucherId);
        }
        setRecentBills(prev => {
          const filtered = prev.filter(isBillsPageTransactionRef.current);
          const exists = filtered.some(
            item => item.reference && settledRecord.reference && item.reference === settledRecord.reference
          );
          if (exists) {
            return filtered.map(item =>
              item.reference === settledRecord.reference ? { ...item, ...settledRecord } : item
            );
          }
          return [settledRecord, ...filtered];
        });
        setOpenSummaryKey(getTxKey(settledRecord, 0));
        setPaymentSuccess(true);

        const needsTokenPoll =
          (selectedCategory === "electricity" &&
            meterType === "prepaid" &&
            extracted.tokens.length === 0) ||
          (selectedCategory === "education" &&
            !isTerminalBillStatus(normalizedStatus));

        if (!isTerminalBillStatus(normalizedStatus) || needsTokenPoll) {
          pollTransactionReference(settledRecord.reference, userId, 0);
        }

        await fetchWalletAndTransactions(userId);
      } else {
        if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
          resetAttemptIdempotencyKey();
        }
        if (response.status === 409 && selectedCategory === "epin") {
          refreshEpinStock({ forceRefresh: true });
        }
        const syncedBal =
          result?.newBalance !== undefined ? Number(result.newBalance) : Number(walletBalance || 0);
        if (result?.newBalance !== undefined && Number.isFinite(syncedBal)) {
          setWalletBalance(syncedBal);
          syncWalletBalanceCache(syncedBal);
        }

        const failureMsg = result?.message || "Bill provider rejected the transaction.";
        setErrorMessage(failureMsg);

        const rejectedStatus = normalizeBillStatus(result?.status, false);
        if (rejectedStatus === "REFUNDED" || rejectedStatus === "FAILED" || result?.refunded) {
          const finalStatus = rejectedStatus === "REFUNDED" || result?.refunded ? "REFUNDED" : "FAILED";
          const failedRecord = {
            id: `failed-${Date.now()}`,
            reference: attemptKey,
            type: "bill_payment",
            amount: numericAmt,
            currency: "NGN",
            status: finalStatus,
            metadata: {
              provider: selectedProvider.id,
              serviceType: selectedCategory,
              customerId: trimmedRef,
              meterType: selectedCategory === "electricity" ? meterType : undefined,
              planCode: resolvedVariationCode || undefined,
              planName: resolvedPlanName || undefined,
              refunded: Boolean(result?.refunded || finalStatus === "REFUNDED")
            },
            created_at: new Date().toISOString()
          };
          setLastSettledTx(failedRecord);
          setSettledNotice(failureMsg);
          setPaymentSuccess(true);
          await fetchWalletAndTransactions(userId);
        }
      }
    } catch (err) {
      console.error("Bill Purchase Error:", err);
      if (mountedRef.current) {
        setErrorMessage("Network timeout or connection error. You can retry safely without double-charging.");
      }
    } finally {
      if (mountedRef.current) setIsProcessing(false);
    }
  }, [
    isProcessing,
    selectedProvider,
    activeCategoryObj,
    isGuest,
    userId,
    currentUser,
    triggerAuthPrompt,
    selectedCategory,
    selectedDataPlan,
    selectedServicePlan,
    customerRef,
    verificationError,
    epinQty,
    epinMaxPacks,
    selectedEpinAvailablePacks,
    epinDenom,
    epinPackSize,
    amount,
    effectiveElectricityMinimum,
    effectiveBettingMinimum,
    verifiedCustomerName,
    walletBalance,
    stopPollingReference,
    clearVoucherImages,
    meterType,
    subscriptionType,
    educationServiceType,
    resetAttemptIdempotencyKey,
    refreshEpinStock,
    saveRecentAirtimeNumber,
    fetchVoucherImage,
    pollTransactionReference,
    fetchWalletAndTransactions
  ]);

  const handleInstantDataBundleClick = (plan) => {
    resetAttemptIdempotencyKey();
    setSelectedDataPlan(plan);
    setAmount(String(plan.amount));
    setErrorMessage("");
    executePayment(plan);
  };

  const handlePayment = () => {
    executePayment(null);
  };

  const handleDownloadBillInvoice = (tx, txKey) => {
    if (isGuest) {
      triggerAuthPrompt("Download Bill Invoice");
      return;
    }
    if (!tx) return;
    const meta = parseTxMetadata(tx.metadata);
    const title = formatBillTitle(tx);
    const txRef = String(tx.reference || tx.ref || tx.id || "BILL-TX");
    const safeFilenameRef = txRef.replace(/[^a-zA-Z0-9_-]/g, "_");
    const txAmount = extractNumericAmount(tx.amount, 0);
    const invoiceDisplayAmount = formatBillAmount(txAmount);
    const createdDate = tx.created_at ? new Date(tx.created_at) : null;
    const dateStr =
      createdDate && !Number.isNaN(createdDate.getTime())
        ? createdDate.toLocaleString()
        : new Date().toLocaleString();
    const customerAccount = meta.customerId || tx.customerId || "Direct Top-up";
    const statusLabel = normalizeBillStatus(tx.status);
    const accountLabel = userId ? `User #${escapeHtml(userId)}` : "Authenticated Account";
    const { tokens: txTokens, pins: txPins, epinCards: txEpinCards, delivery } = extractBillCodesFromRecord(tx, meta);

    const isBadStatus = statusLabel === "FAILED" || statusLabel === "REFUNDED";
    const isPendingStatus = statusLabel === "PROCESSING";
    const pillBg = isBadStatus ? "#fee2e2" : isPendingStatus ? "#fef3c7" : "#e9f8f0";
    const pillColor = isBadStatus ? "#dc2626" : isPendingStatus ? "#d97706" : "#16a34a";

    const extraRows = [
      delivery.customerName ? `<tr><td class="meta-key">Subscriber / Meter Name</td><td class="meta-val">${escapeHtml(delivery.customerName)}</td></tr>` : "",
      delivery.address ? `<tr><td class="meta-key">Service Address</td><td class="meta-val">${escapeHtml(delivery.address)}</td></tr>` : "",
      delivery.electricityUnits ? `<tr><td class="meta-key">Units Purchased</td><td class="meta-val mono">${escapeHtml(delivery.electricityUnits)} kWh</td></tr>` : "",
      delivery.kct1 ? `<tr><td class="meta-key">KCT1</td><td class="meta-val mono">${escapeHtml(delivery.kct1)}</td></tr>` : "",
      delivery.kct2 ? `<tr><td class="meta-key">KCT2</td><td class="meta-val mono">${escapeHtml(delivery.kct2)}</td></tr>` : "",
      delivery.tariffRate ? `<tr><td class="meta-key">Tariff Rate</td><td class="meta-val">${escapeHtml(delivery.tariffRate)}</td></tr>` : "",
      delivery.vatAmount ? `<tr><td class="meta-key">VAT</td><td class="meta-val">${escapeHtml(formatBillAmount(delivery.vatAmount))}</td></tr>` : "",
      delivery.debtAmount ? `<tr><td class="meta-key">Debt / Arrears</td><td class="meta-val">${escapeHtml(formatBillAmount(delivery.debtAmount))}</td></tr>` : "",
      delivery.debtRemaining ? `<tr><td class="meta-key">Debt Remaining</td><td class="meta-val">${escapeHtml(formatBillAmount(delivery.debtRemaining))}</td></tr>` : ""
    ].filter(Boolean).join("");

    const epinPackHtml = txEpinCards.length
      ? `<tr><td class="meta-key">ePIN Packs</td><td class="meta-val mono">${escapeHtml(txEpinCards.map(c => `${c.network} ₦${c.denomination} (${c.piecesCount} pcs · ${c.id || c.displayId})`).join(" | "))}</td></tr>`
      : "";

    const invoiceHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CardNEXT Bill Invoice - ${escapeHtml(txRef)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f5f3ef; color: #19110d; padding: 32px 16px; }
    .invoice-shell { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e6e0d6; border-radius: 20px; overflow: hidden; box-shadow: 0 20px 50px rgba(25, 17, 13, 0.08); }
    .invoice-header { background: linear-gradient(145deg, #19110d 0%, #3d210b 60%, #2b1b12 100%); color: #ffffff; padding: 28px 32px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .brand-mark { font-size: 20px; font-weight: 900; letter-spacing: -0.5px; color: #f3c77c; }
    .brand-sub { font-size: 11px; color: #d8c7b4; margin-top: 4px; }
    .invoice-tag { text-align: right; }
    .invoice-tag span { display: inline-block; padding: 4px 10px; border-radius: 999px; background: rgba(243, 199, 124, 0.16); border: 1px solid rgba(243, 199, 124, 0.35); color: #f3c77c; font-size: 10px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; }
    .invoice-tag p { font-size: 11px; color: #d8c7b4; margin-top: 8px; font-family: monospace; }
    .invoice-body { padding: 28px 32px; }
    .amount-banner { background: #faf8f5; border: 1px solid #ece6dc; border-radius: 14px; padding: 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #6b7280; }
    .amount-value { font-size: 32px; font-weight: 900; margin-top: 6px; color: #5d3513; }
    .status-pill { display: inline-block; margin-top: 8px; padding: 4px 12px; border-radius: 999px; background: ${pillBg}; color: ${pillColor}; font-size: 11px; font-weight: 800; }
    .meta-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .meta-table tr { border-bottom: 1px solid #f0ece6; }
    .meta-table tr:last-child { border-bottom: 0; }
    .meta-table td { padding: 12px 4px; vertical-align: top; }
    .meta-key { color: #6b7280; font-weight: 600; width: 38%; }
    .meta-val { color: #111827; font-weight: 700; text-align: right; word-break: break-all; }
    .mono { font-family: monospace; font-size: 12px; }
    .invoice-footer { background: #faf8f5; border-top: 1px solid #ece6dc; padding: 18px 32px; display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 11px; color: #6b7280; }
    .print-btn { background: #5d3513; color: #ffffff; border: 0; border-radius: 8px; padding: 8px 14px; font-size: 11px; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  <div class="invoice-shell">
    <div class="invoice-header">
      <div>
        <div class="brand-mark">CardNEXT INVOICE</div>
        <div class="brand-sub">Official Bills &amp; Utility Receipt</div>
      </div>
      <div class="invoice-tag">
        <span>Utility Receipt</span>
        <p>${escapeHtml(txRef)}</p>
      </div>
    </div>
    <div class="invoice-body">
      <div class="amount-banner">
        <div class="amount-label">${statusLabel === "REFUNDED" ? "Refunded Amount" : "Wallet Debit"} (${escapeHtml(displayCurrencyCode)})</div>
        <div class="amount-value">${escapeHtml(invoiceDisplayAmount)}</div>
        <div class="status-pill">${escapeHtml(statusLabel)}</div>
      </div>
      <table class="meta-table">
        <tr><td class="meta-key">Service / Provider</td><td class="meta-val">${escapeHtml(title)}</td></tr>
        <tr><td class="meta-key">Recipient / Account ID</td><td class="meta-val mono">${escapeHtml(customerAccount)}</td></tr>
        <tr><td class="meta-key">Reference ID</td><td class="meta-val mono">${escapeHtml(txRef)}</td></tr>
        <tr><td class="meta-key">Settlement Note</td><td class="meta-val">${statusLabel === "REFUNDED" ? "Refunded to CardNext wallet" : statusLabel === "PROCESSING" ? "Awaiting provider confirmation" : "Settled"}</td></tr>
        ${txTokens.length ? `<tr><td class="meta-key">Electricity Token / PIN</td><td class="meta-val mono">${escapeHtml(txTokens.join(", "))}</td></tr>` : ""}
        ${txPins.length ? `<tr><td class="meta-key">Exam / Voucher PINs</td><td class="meta-val mono">${escapeHtml(txPins.join(", "))}</td></tr>` : ""}
        ${epinPackHtml}
        ${extraRows}
        <tr><td class="meta-key">Date &amp; Time</td><td class="meta-val">${escapeHtml(dateStr)}</td></tr>
        <tr><td class="meta-key">Account ID</td><td class="meta-val mono">${accountLabel}</td></tr>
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
      const blob = new Blob([invoiceHtml], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `CardNEXT-Bill-Invoice-${safeFilenameRef}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("Failed to download CardNEXT bill invoice:", err);
    }

    setDownloadedInvoiceKey(txKey);
    setTimeout(() => {
      setDownloadedInvoiceKey(prev => (prev === txKey ? "" : prev));
    }, 2500);
  };

  const handleSyncClick = () => {
    syncLiveCatalogFromSogo({ forceRefresh: true });
    if (isGuest) return;
    fetchWalletAndTransactions(userId);
    if (lastSettledTx?.reference && !isTerminalBillStatus(lastSettledTx.status)) {
      pollTransactionReference(lastSettledTx.reference, userId, 0);
    }
  };

  const closeModal = () => {
    stopPollingReference();
    resetAttemptIdempotencyKey();
    clearVoucherImages();
    setPaymentSuccess(false);
    setLastSettledTx(null);
    setSettledNotice("");
    setAmount(selectedCategory === "epin" ? String(epinDenom * epinPackSize * epinQty) : "");
    setCustomerRef("");
    setSelectedDataPlan(null);
    setSelectedServicePlan(null);
    setVerifiedCustomerName(null);
    setVerifiedMeterMeta(null);
    setRateLimitCooldownUntil(0);
    setErrorMessage("");
  };

  const renderEpinCardsGrid = (cards) => {
    if (!Array.isArray(cards) || cards.length === 0) return null;
    return (
      <div className="epin-cards-grid">
        {cards.map((card, idx) => {
          const packKey = card.id || `${card.displayId || "pack"}-${idx}`;
          const previewSrc = (card.id && voucherImagesById[card.id]) || card.imageUrl || "";
          const isLoadingThis = Boolean(card.id && loadingVoucherId === card.id);
          return (
            <div className="epin-pack-card" key={packKey}>
              <div className="epin-pack-meta">
                <strong>{card.network} · ₦{card.denomination}</strong>
                <span>{card.piecesCount} cards</span>
              </div>
              {previewSrc ? (
                <img src={previewSrc} alt={`${card.network} ₦${card.denomination} ePIN pack`} />
              ) : (
                <code>Pack ID: {card.id || card.displayId}</code>
              )}
              <div className="epin-pack-actions">
                <button type="button" className="copy-code-btn" onClick={() => copyCodeValue(card.id || card.displayId)}>
                  {copiedCode === (card.id || card.displayId) ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copiedCode === (card.id || card.displayId) ? "Copied ID" : "Copy ID"}</span>
                </button>
                {card.id && (
                  <>
                    <button
                      type="button"
                      className="tx-invoice-btn"
                      disabled={isLoadingThis}
                      onClick={() => fetchVoucherImage(card.id, { download: false })}
                    >
                      {isLoadingThis ? <Loader2 size={11} className="spinning-loader" /> : <Download size={11} />}
                      <span>{previewSrc ? "Refresh" : "Load Image"}</span>
                    </button>
                    <button
                      type="button"
                      className="tx-invoice-btn"
                      disabled={isLoadingThis}
                      onClick={() => fetchVoucherImage(card.id, { download: true })}
                    >
                      <Download size={11} /> <span>Save</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const displayedBalance = isGuest ? 0 : Number(walletBalance || 0);
  const numericAmount = selectedCategory === "data" && selectedDataPlan
    ? Number(selectedDataPlan.amount || 0)
    : selectedCategory === "epin"
      ? Number(epinDenom * epinPackSize * epinQty)
      : Number(amount || 0);
  const settledAmount = lastSettledTx ? extractNumericAmount(lastSettledTx.amount, numericAmount) : numericAmount;
  const settledStatus = normalizeBillStatus(lastSettledTx?.status);
  const isFailureOrRefund = settledStatus === "FAILED" || settledStatus === "REFUNDED";
  const isProcessingStatus = settledStatus === "PROCESSING";
  const settledMeta = parseTxMetadata(lastSettledTx?.metadata);
  const {
    tokens: settledTokens,
    pins: settledPins,
    epinCards: settledEpinCards,
    delivery: settledDelivery
  } = extractBillCodesFromRecord(lastSettledTx, settledMeta);
  const filteredBillHistory = isGuest ? [] : recentBills.filter(isBillsPageTransaction);

  const activeAirtimeProviders = useMemo(
    () => billServiceMap.get("airtime")?.providers || [],
    [billServiceMap]
  );

  const activeDataProviders = useMemo(
    () => billServiceMap.get("data")?.providers || [],
    [billServiceMap]
  );

  const belowElectricityMinimum =
    selectedCategory === "electricity" && numericAmount > 0 && numericAmount < effectiveElectricityMinimum;

  const belowBettingMinimum =
    selectedCategory === "bet_funding" && numericAmount > 0 && numericAmount < effectiveBettingMinimum;

  const epinOutOfStock =
    selectedCategory === "epin" &&
    selectedEpinAvailablePacks !== null &&
    selectedEpinAvailablePacks < epinQty;

  const isWaecEducation = selectedCategory === "education" && selectedProvider?.id === "waec";

  const isFormInvalid =
    !activeCategoryObj ||
    !selectedProvider ||
    (activeCategoryObj.requiresCustomerRef && !isWaecEducation && !customerRef.trim()) ||
    (selectedCategory === "airtime" && (normalizeNigerianPhone(customerRef).length !== 11 || !verifiedCustomerName || isVerifying)) ||
    (selectedCategory === "data" && (!selectedDataPlan || normalizeNigerianPhone(customerRef).length !== 11)) ||
    (selectedCategory === "education" && !selectedServicePlan) ||
    (selectedCategory === "epin" && epinOutOfStock) ||
    (selectedCategory !== "airtime" && selectedCategory !== "data" && !isWaecEducation && activeCategoryObj.requiresCustomerRef && (!verifiedCustomerName || isVerifying)) ||
    Boolean(verificationError) ||
    (selectedCategory !== "education" && (!Number.isFinite(numericAmount) || numericAmount <= 0)) ||
    belowElectricityMinimum ||
    belowBettingMinimum ||
    isProcessing;

  return (
    <div className="bills-page-container animate-fade-in">
      <section className="bills-banner">
        <div className="bills-banner-glow" />
        <div className="bills-banner-text">
          <h2>Bills &amp; Utilities{isGuest ? " · Preview" : ""}</h2>
          {discountRates && (
            <small className="banner-sub-meta">Live discount rates active</small>
          )}
        </div>
        <div className="banner-wallet-preview">
          <small>{isGuest ? "Preview Balance" : "Wallet Balance"}</small>
          <h3>{formatBillAmount(displayedBalance)}</h3>
        </div>
      </section>

      <div className="bills-stack-layout">
        <div className="card bills-form-card">
          <div className="section-heading">
            <h3>Select Service</h3>
          </div>

          {isLoadingCatalog && billCategories.length === 0 ? (
            <div className="data-plans-loading">
              <Loader2 size={16} className="spinning-loader" />
              <span>Loading available services...</span>
            </div>
          ) : billCategories.length === 0 || !activeCategoryObj || !selectedProvider ? (
            <div className="data-plans-empty">
              <AlertCircle size={14} />
              <span>{catalogError || "No active bill services are currently available."}</span>
              <button type="button" className="sync-ledger-btn" onClick={() => syncLiveCatalogFromSogo({ forceRefresh: true })}>
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <>
              <div className="category-tabs-wrapper">
                <div className="category-tabs no-scrollbar">
                  {billCategories.map(cat => {
                    const Icon = cat.icon || FileText;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={`category-tab ${selectedCategory === cat.id ? "active" : ""}`}
                        onClick={() => handleCategoryChange(cat.id)}
                      >
                        <Icon size={15} />
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedCategory === "airtime" ? (
                <div className="form-group airtime-recipient-group">
                  <label>Recipient phone number</label>
                  <div className="airtime-recipient-input">
                    <div className="airtime-network-select-wrap">
                      <span className="airtime-network-logo"><AirtimeNetworkLogo networkId={selectedProvider.id} size={38} /></span>
                      <select aria-label="Select mobile network" value={selectedProvider.id} onChange={e => chooseAirtimeNetwork(e.target.value)}>
                        {activeAirtimeProviders.map(provider => (
                          <option key={provider.id} value={provider.id}>{provider.name}</option>
                        ))}
                      </select>
                      <ChevronDown size={13} />
                    </div>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="080 XXX XXXX"
                      value={customerRef.length === 11 ? formatNigerianPhone(customerRef) : customerRef}
                      maxLength={13}
                      onChange={e => handleAirtimeNumberChange(e.target.value)}
                    />
                    <div className="airtime-input-status">
                      {isVerifying && <Loader2 size={16} className="spinning-loader" />}
                      {verifiedCustomerName && !isVerifying && <CheckCircle2 size={17} className="verified-icon-glow" />}
                      {verificationError && !isVerifying && <AlertCircle size={16} style={{ color: "#dc2626" }} />}
                    </div>
                  </div>
                  <div className="airtime-verification-line">
                    {isVerifying ? <span className="airtime-verifying"><Loader2 size={12} className="spinning-loader" /> Verifying number...</span> : verifiedCustomerName ? <span className="verification-success-text"><CheckCircle2 size={12} /> Number verified</span> : verificationError ? <span className="verification-error-text"><AlertCircle size={12} /> {verificationError}</span> : <span>Network is detected automatically. Confirm the number before continuing.</span>}
                  </div>
                  {recentAirtimeNumbers.length > 0 && (
                    <div className="airtime-recents">
                      <div className="airtime-recents-heading"><span>Recent numbers</span><button type="button" onClick={() => { setRecentAirtimeNumbers([]); try { localStorage.removeItem(AIRTIME_RECENTS_KEY); } catch {} }}>Delete all</button></div>
                      {recentAirtimeNumbers.map(item => {
                        const ownPhone = normalizeNigerianPhone(currentUser?.phone || currentUser?.phoneNumber || currentUser?.mobile || currentUser?.phone_number || "");
                        const isMe = ownPhone && ownPhone === normalizeNigerianPhone(item.phone);
                        return (
                          <div className={`airtime-recent-row airtime-recent-item ${normalizeNigerianPhone(customerRef) === normalizeNigerianPhone(item.phone) ? "active" : ""}`} key={item.phone}>
                            <button type="button" className="airtime-recent-select" onClick={() => selectRecentAirtimeNumber(item)}>
                              <span>{formatNigerianPhone(item.phone)}</span>
                              {isMe && <small className="airtime-me-tag">me</small>}
                            </button>
                            {!isMe && <span className="airtime-recent-network-logo"><BillProviderLogo providerId={item.network} size={27} /></span>}
                            <button type="button" className="airtime-recent-remove" aria-label={`Remove ${item.phone}`} onClick={() => removeRecentAirtimeNumber(item.phone)}><X size={16} /></button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : selectedCategory === "data" ? (
                <div className="form-group airtime-recipient-group">
                  <label>Recipient phone number (tap any bundle below to buy instantly)</label>
                  <div className="airtime-recipient-input">
                    <div className="airtime-network-select-wrap">
                      <span className="airtime-network-logo">
                        <BillProviderLogo providerId={selectedProvider.id} size={38} />
                      </span>
                      <select
                        aria-label="Select data network"
                        value={selectedProvider.id}
                        onChange={e => chooseDataNetwork(e.target.value)}
                      >
                        {activeDataProviders.map(provider => (
                          <option key={provider.id} value={provider.id}>{provider.name}</option>
                        ))}
                      </select>
                      <ChevronDown size={13} />
                    </div>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="080 XXX XXXX"
                      value={customerRef.length === 11 ? formatNigerianPhone(customerRef) : customerRef}
                      maxLength={13}
                      onChange={e => handleDataNumberChange(e.target.value)}
                    />
                    <div className="airtime-input-status">
                      {isVerifying && <Loader2 size={16} className="spinning-loader" />}
                      {verifiedCustomerName && !isVerifying && <CheckCircle2 size={17} className="verified-icon-glow" />}
                      {verificationError && !isVerifying && <AlertCircle size={16} style={{ color: "#dc2626" }} />}
                    </div>
                  </div>
                  <div className="airtime-verification-line">
                    {isVerifying ? <span className="airtime-verifying"><Loader2 size={12} className="spinning-loader" /> Verifying number...</span> :
                      verifiedCustomerName ? <span className="verification-success-text"><CheckCircle2 size={12} /> Ready for instant bundle purchase</span> :
                      verificationError ? <span className="verification-error-text"><AlertCircle size={12} /> {verificationError}</span> :
                      <span>Enter an 11-digit number, then tap any Daily, Weekly, or Monthly bundle to buy immediately.</span>}
                  </div>
                  {recentAirtimeNumbers.length > 0 && (
                    <div className="airtime-recents">
                      <div className="airtime-recents-heading">
                        <span>Recent numbers</span>
                        <button type="button" onClick={() => { setRecentAirtimeNumbers([]); try { localStorage.removeItem(AIRTIME_RECENTS_KEY); } catch {} }}>Delete all</button>
                      </div>
                      {recentAirtimeNumbers.map(item => {
                        const ownPhone = normalizeNigerianPhone(currentUser?.phoneNumber || currentUser?.phone || currentUser?.mobile || "");
                        const isMe = ownPhone && ownPhone === normalizeNigerianPhone(item.phone);
                        return (
                          <div className={`airtime-recent-row airtime-recent-item ${normalizeNigerianPhone(customerRef) === normalizeNigerianPhone(item.phone) ? "active" : ""}`} key={item.phone}>
                            <button type="button" className="airtime-recent-select" onClick={() => selectRecentAirtimeNumber(item)}>
                              <span>{formatNigerianPhone(item.phone)}</span>
                              {isMe && <small className="airtime-me-tag">me</small>}
                            </button>
                            {!isMe && <span className="airtime-recent-network-logo"><BillProviderLogo providerId={item.network} size={27} /></span>}
                            <button type="button" className="airtime-recent-remove" aria-label={`Remove ${item.phone}`} onClick={() => removeRecentAirtimeNumber(item.phone)}><X size={16} /></button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="form-group">
                  <label>Provider</label>
                  <div className="providers-grid">
                    {activeCategoryObj.providers.map(prov => {
                      const isSelected = selectedProvider.id === prov.id;
                      const epinPacksForProv =
                        selectedCategory === "epin" && epinStock?.stock?.[String(prov.id).toUpperCase()]
                          ? Object.values(epinStock.stock[String(prov.id).toUpperCase()]).reduce(
                              (sum, v) => sum + (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0),
                              0
                            )
                          : null;
                      return (
                        <div
                          key={prov.id}
                          role="button"
                          tabIndex={0}
                          className={`provider-card ${isSelected ? "selected" : ""}`}
                          onClick={() => {
                            verifySeqRef.current += 1;
                            resetAttemptIdempotencyKey();
                            setSelectedProvider(prov);
                            writePersistedBillsSelection(selectedCategory, prov.id);
                            if (selectedCategory === "education") {
                              setEducationServiceType(prov.id === "jamb" ? "jamb" : "result_checker");
                            }
                            setSelectedServicePlan(null);
                            setVerifiedCustomerName(null);
                            setVerifiedMeterMeta(null);
                            setVerificationError("");
                            setRateLimitCooldownUntil(0);
                          }}
                          onKeyDown={e => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              verifySeqRef.current += 1;
                              resetAttemptIdempotencyKey();
                              setSelectedProvider(prov);
                              writePersistedBillsSelection(selectedCategory, prov.id);
                              if (selectedCategory === "education") {
                                setEducationServiceType(prov.id === "jamb" ? "jamb" : "result_checker");
                              }
                              setSelectedServicePlan(null);
                              setVerifiedCustomerName(null);
                              setVerifiedMeterMeta(null);
                              setVerificationError("");
                              setRateLimitCooldownUntil(0);
                            }
                          }}
                        >
                          <div className="provider-card-top">
                            <strong>{prov.name}</strong>
                            <span className="provider-badge">
                              {selectedCategory === "epin" && epinPacksForProv !== null
                                ? `${epinPacksForProv} packs`
                                : prov.badge}
                            </span>
                          </div>
                          <span className="provider-tag">{prov.tag}</span>
                          {isSelected && <div className="provider-selected-tick"><Check size={11} /></div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeCategoryObj.hasMeterType && (
                <div className="form-group">
                  <label>Meter Type</label>
                  <div className="meter-type-toggle">
                    <button
                      type="button"
                      className={`toggle-btn ${meterType === "prepaid" ? "active" : ""}`}
                      onClick={() => { resetAttemptIdempotencyKey(); setMeterType("prepaid"); }}
                    >
                      Prepaid
                    </button>
                    <button
                      type="button"
                      className={`toggle-btn ${meterType === "postpaid" ? "active" : ""}`}
                      onClick={() => { resetAttemptIdempotencyKey(); setMeterType("postpaid"); }}
                    >
                      Postpaid
                    </button>
                  </div>
                </div>
              )}

              {selectedCategory === "tv" && (
                <div className="form-group">
                  <label>Subscription Type</label>
                  <div className="meter-type-toggle">
                    <button
                      type="button"
                      className={`toggle-btn ${subscriptionType === "renew" ? "active" : ""}`}
                      onClick={() => { resetAttemptIdempotencyKey(); setSubscriptionType("renew"); }}
                    >
                      Renew Current Bouquet
                    </button>
                    <button
                      type="button"
                      className={`toggle-btn ${subscriptionType === "change" ? "active" : ""}`}
                      onClick={() => { resetAttemptIdempotencyKey(); setSubscriptionType("change"); }}
                    >
                      Change Bouquet
                    </button>
                  </div>
                </div>
              )}

              {selectedCategory === "education" && selectedProvider.id === "waec" && (
                <div className="form-group">
                  <label>Education Service Type</label>
                  <div className="meter-type-toggle">
                    <button
                      type="button"
                      className={`toggle-btn ${educationServiceType === "result_checker" ? "active" : ""}`}
                      onClick={() => { resetAttemptIdempotencyKey(); setEducationServiceType("result_checker"); }}
                    >
                      Result Checker
                    </button>
                    <button
                      type="button"
                      className={`toggle-btn ${educationServiceType === "registration" ? "active" : ""}`}
                      onClick={() => { resetAttemptIdempotencyKey(); setEducationServiceType("registration"); }}
                    >
                      Registration
                    </button>
                  </div>
                </div>
              )}

              {activeCategoryObj.requiresCustomerRef && selectedCategory !== "airtime" && selectedCategory !== "data" && !isWaecEducation && (
                <div className="form-group">
                  <label>{selectedCategory === "education" ? "JAMB Profile ID" : activeCategoryObj.refLabel}</label>
                  <div className="bills-input-wrap">
                    <input
                      type="text"
                      placeholder={selectedCategory === "education" ? "Enter JAMB profile ID..." : `Enter ${activeCategoryObj.refLabel.toLowerCase()}...`}
                      value={customerRef}
                      onChange={e => {
                        verifySeqRef.current += 1;
                        resetAttemptIdempotencyKey();
                        setCustomerRef(e.target.value);
                        setVerifiedCustomerName(null);
                        setVerifiedMeterMeta(null);
                        setVerificationError("");
                        setRateLimitCooldownUntil(0);
                      }}
                    />
                    <div className="input-status-indicator">
                      {isVerifying && <Loader2 size={15} className="spinning-loader" />}
                      {verifiedCustomerName && !isVerifying && <CheckCircle2 size={16} className="verified-icon-glow" />}
                      {verificationError && !isVerifying && <AlertCircle size={16} style={{ color: "#dc2626" }} />}
                    </div>
                  </div>
                  {verifiedCustomerName && (
                    <span className="verification-success-text animate-pop"><CheckCircle2 size={12} /> {verifiedCustomerName}</span>
                  )}
                  {selectedCategory === "electricity" && verifiedMeterMeta && (
                    <div className="meter-meta-strip animate-pop">
                      {verifiedMeterMeta.serviceBand && <span>Band {verifiedMeterMeta.serviceBand}</span>}
                      {verifiedMeterMeta.accountType && <span>{verifiedMeterMeta.accountType}</span>}
                      <span>Min ₦{effectiveElectricityMinimum.toLocaleString()}</span>
                      {Number(verifiedMeterMeta.customerArrears) > 0 && (
                        <span className="meter-arrears-warn">
                          Arrears: ₦{Number(verifiedMeterMeta.customerArrears).toLocaleString()}
                        </span>
                      )}
                    </div>
                  )}
                  {selectedCategory === "bet_funding" && verifiedMeterMeta && (
                    <div className="meter-meta-strip animate-pop">
                      {verifiedMeterMeta.providerLabel && <span>{verifiedMeterMeta.providerLabel}</span>}
                      {verifiedMeterMeta.accountIdentifier && <span>ID: {verifiedMeterMeta.accountIdentifier}</span>}
                      <span>Min ₦{effectiveBettingMinimum.toLocaleString()}</span>
                    </div>
                  )}
                  {verificationError && (
                    <span className="verification-error-text animate-pop"><AlertCircle size={12} /> {verificationError}</span>
                  )}
                </div>
              )}

              {(selectedCategory === "tv" || selectedCategory === "education") && (
                <div className="form-group">
                  <label>{selectedCategory === "tv" ? `${selectedProvider.name} Bouquets` : `${selectedProvider.name} Plans`}</label>
                  {isLoadingServicePlans ? (
                    <div className="data-plans-loading">
                      <Loader2 size={15} className="spinning-loader" />
                      <span>Loading {selectedProvider.name} plans...</span>
                    </div>
                  ) : servicePlans.length > 0 ? (
                    <div className="data-plans-grid">
                      {servicePlans.map(plan => {
                        const isPicked = selectedServicePlan?.key === plan.key;
                        return (
                          <button
                            key={plan.key}
                            type="button"
                            className={`data-plan-card ${isPicked ? "selected" : ""}`}
                            onClick={() => handleSelectServicePlan(plan)}
                          >
                            <div className="data-plan-top">
                              <span className="data-plan-validity">{plan.validity || plan.variationCode}</span>
                              {isPicked && <Check size={12} />}
                            </div>
                            <strong className="data-plan-name">{plan.name}</strong>
                            <span className="data-plan-price">
                              {formatBillAmount(plan.amount, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : servicePlansError ? (
                    <span className="airtime-verification-line">{servicePlansError}</span>
                  ) : null}
                </div>
              )}

              {selectedCategory === "education" && (
                <div className="form-group">
                  <label>Quantity (Exam PINs / Cards)</label>
                  <div className="quick-amounts-grid">
                    {epinQuantities.map(qty => (
                      <button
                        key={qty}
                        type="button"
                        className={`quick-chip ${epinQty === qty ? "active" : ""}`}
                        onClick={() => { resetAttemptIdempotencyKey(); setEpinQty(qty); }}
                      >
                        {qty} {qty === 1 ? "PIN" : "PINs"}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedCategory === "epin" && (
                <div className="form-group">
                  <div className="data-plans-header-row">
                    <label>
                      Voucher Denomination &amp; Pack Quantity ({epinPackSize} vouchers per pack · Max {epinMaxPacks} packs)
                      {selectedEpinAvailablePacks !== null ? ` · ${selectedEpinAvailablePacks} pack(s) in stock` : ""}
                    </label>
                    <button
                      type="button"
                      className="sync-ledger-btn"
                      onClick={() => refreshEpinStock({ forceRefresh: true })}
                    >
                      <RefreshCw size={11} />
                      <span>Stock</span>
                    </button>
                  </div>
                  <div className="quick-amounts-grid">
                    {epinDenominations.map(denom => {
                      const netStock = epinStock?.stock?.[String(selectedProvider.id).toUpperCase()];
                      const packsForDenom =
                        netStock && netStock[String(denom)] !== undefined
                          ? Number(netStock[String(denom)])
                          : null;
                      return (
                        <button
                          key={denom}
                          type="button"
                          className={`quick-chip ${epinDenom === denom ? "active" : ""}`}
                          onClick={() => { resetAttemptIdempotencyKey(); setEpinDenom(denom); }}
                        >
                          ₦{denom} × {epinPackSize}
                          {packsForDenom !== null ? ` (${packsForDenom})` : ""}
                        </button>
                      );
                    })}
                  </div>
                  <div className="quick-amounts-grid">
                    {epinQuantities.map(qty => {
                      const exceedsStock =
                        selectedEpinAvailablePacks !== null && qty > selectedEpinAvailablePacks;
                      return (
                        <button
                          key={qty}
                          type="button"
                          disabled={exceedsStock}
                          className={`quick-chip ${epinQty === qty ? "active" : ""}`}
                          onClick={() => { resetAttemptIdempotencyKey(); setEpinQty(qty); }}
                        >
                          {qty} {qty === 1 ? "Pack" : "Packs"} ({qty * epinPackSize} PINs)
                        </button>
                      );
                    })}
                  </div>
                  {epinOutOfStock && (
                    <span className="verification-error-text animate-pop">
                      <AlertCircle size={12} />{" "}
                      {selectedEpinAvailablePacks === 0
                        ? `${selectedProvider.name} ₦${epinDenom} ePIN packs are currently out of stock.`
                        : `Only ${selectedEpinAvailablePacks} pack(s) available for ${selectedProvider.name} ₦${epinDenom}.`}
                    </span>
                  )}
                </div>
              )}

              {selectedCategory === "data" ? (
                <div className="form-group">
                  <div className="data-plans-header-row">
                    <label>Data Bundles ({selectedProvider.name}) · Instant Buy on Tap</label>
                    <div className="plan-bucket-tabs">
                      {[
                        { id: "all", label: "All" },
                        { id: "daily", label: "Daily" },
                        { id: "weekly", label: "Weekly" },
                        { id: "monthly", label: "Monthly" }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          className={`plan-bucket-btn ${planFilterBucket === tab.id ? "active" : ""}`}
                          onClick={() => setPlanFilterBucket(tab.id)}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {isLoadingPlans ? (
                    <div className="data-plans-loading">
                      <Loader2 size={16} className="spinning-loader" />
                      <span>Loading {selectedProvider.name} data bundles...</span>
                    </div>
                  ) : visibleBucketSections.length > 0 ? (
                    <div className="data-sections-stack no-scrollbar">
                      {visibleBucketSections.map(section => {
                        const sectionPlans = groupedDataPlans[section.id] || [];
                        return (
                          <div key={section.id} className="data-bucket-section">
                            <div className="data-bucket-heading">
                              <span>{section.label}</span>
                              <small>{sectionPlans.length}</small>
                            </div>
                            <div className="data-plans-grid">
                              {sectionPlans.map(plan => {
                                const isPicked = selectedDataPlan?.key === plan.key;
                                return (
                                  <button
                                    key={plan.key}
                                    type="button"
                                    disabled={isProcessing}
                                    className={`data-plan-card ${isPicked ? "selected" : ""}`}
                                    onClick={() => handleInstantDataBundleClick(plan)}
                                  >
                                    <div className="data-plan-top">
                                      <span className="data-plan-validity">{plan.validity}</span>
                                      {isProcessing && isPicked ? (
                                        <Loader2 size={12} className="spinning-loader" />
                                      ) : isPicked ? (
                                        <Check size={12} />
                                      ) : null}
                                    </div>
                                    <strong className="data-plan-name">{plan.name}</strong>
                                    <span className="data-plan-price">
                                      {formatBillAmount(plan.amount, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="data-plans-empty">
                      <AlertCircle size={14} />
                      <span>{dataPlansError || "No data plans available for this network."}</span>
                    </div>
                  )}

                  {selectedDataPlan && (
                    <div className="selected-plan-summary animate-pop">
                      <span>
                        {isProcessing ? "Purchasing: " : "Last/Selected: "}
                        <strong>{selectedDataPlan.name}</strong> ({selectedDataPlan.validity})
                      </span>
                      <strong>{formatBillAmount(selectedDataPlan.amount)}</strong>
                    </div>
                  )}
                </div>
              ) : (
                <div className="form-group">
                  <label>
                    Amount (NGN)
                    {selectedCategory === "electricity" ? ` · Min ₦${effectiveElectricityMinimum.toLocaleString()}` : ""}
                    {selectedCategory === "bet_funding" ? ` · Min ₦${effectiveBettingMinimum.toLocaleString()}` : ""}
                  </label>
                  <div className="bills-input-wrap amount-wrap">
                    <span>₦</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      readOnly={selectedCategory === "epin"}
                      value={selectedCategory === "epin" ? String(epinDenom * epinPackSize * epinQty) : amount}
                      onChange={e => {
                        if (selectedCategory === "epin") return;
                        resetAttemptIdempotencyKey();
                        setSelectedServicePlan(null);
                        setAmount(e.target.value.replace(/[^\d.]/g, ""));
                        setErrorMessage("");
                      }}
                    />
                  </div>

                  {belowElectricityMinimum && (
                    <span className="verification-error-text animate-pop">
                      <AlertCircle size={12} /> Minimum electricity purchase for this meter is ₦{effectiveElectricityMinimum.toLocaleString()}.
                    </span>
                  )}

                  {belowBettingMinimum && (
                    <span className="verification-error-text animate-pop">
                      <AlertCircle size={12} /> Minimum betting funding amount for this account is ₦{effectiveBettingMinimum.toLocaleString()}.
                    </span>
                  )}

                  {selectedCategory !== "epin" && selectedCategory !== "education" && (
                    <div className={`quick-amounts-grid ${selectedCategory === "electricity" ? "four" : ""}`}>
                      {quickAmounts
                        .filter(val => selectedCategory !== "electricity" || val >= MIN_ELECTRICITY_AMOUNT)
                        .map(val => (
                        <button
                          key={val}
                          type="button"
                          className={`quick-chip ${numericAmount === val ? "active" : ""}`}
                          onClick={() => {
                            resetAttemptIdempotencyKey();
                            setSelectedServicePlan(null);
                            setAmount(val.toString());
                            setErrorMessage("");
                          }}
                        >
                          ₦{val.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {errorMessage && (
                <div className="error-banner animate-pop">
                  <AlertCircle size={14} /> <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="button"
                className="pay-bill-btn"
                onClick={handlePayment}
                disabled={isFormInvalid}
              >
                <span>
                  {isProcessing
                    ? "Processing..."
                    : selectedCategory === "data" && selectedDataPlan
                      ? `Buy ${selectedDataPlan.name} (${formatBillAmount(selectedDataPlan.amount, { minimumFractionDigits: 0, maximumFractionDigits: 2 })})`
                      : selectedCategory === "epin"
                        ? `Buy ${epinQty}x ₦${epinDenom} ePIN Pack (₦${(epinDenom * epinPackSize * epinQty).toLocaleString()})`
                        : `Pay ${selectedProvider.name} (${numericAmount > 0 ? `₦${numericAmount.toLocaleString()}` : "Catalog"})`}
                </span>
                <ArrowRight size={15} />
              </button>
            </>
          )}
        </div>

        <div
          ref={historyCardRef}
          className={`card history-dropdown-card ${historyDropdownOpen ? "is-open" : ""}`}
        >
          <div className="history-dropdown-header">
            <button
              type="button"
              className="history-dropdown-trigger"
              aria-expanded={historyDropdownOpen}
              onClick={() => setHistoryDropdownOpen(prev => !prev)}
            >
              <span className="history-trigger-left">
                <History size={16} />
                <span>Recent Bills</span>
                <span className="history-count-badge">{filteredBillHistory.length}</span>
              </span>
              <ChevronDown
                size={16}
                className={`history-chevron ${historyDropdownOpen ? "rotated" : ""}`}
              />
            </button>

            <button
              type="button"
              className="sync-ledger-btn"
              onClick={handleSyncClick}
              disabled={isSyncingLedger}
              title="Sync services, wallet, and bill history"
            >
              <RefreshCw size={12} className={isSyncingLedger ? "spinning-loader" : ""} />
              <span>Sync</span>
            </button>
          </div>

          <div className={`history-dropdown-collapse ${historyDropdownOpen ? "is-open" : ""}`}>
            <div className="history-dropdown-inner">
              {voucherImageError && (
                <div className="error-banner animate-pop" style={{ marginBottom: 8 }}>
                  <AlertCircle size={13} /> <span>{voucherImageError}</span>
                </div>
              )}
              <div className="recent-bills-list no-scrollbar">
                {filteredBillHistory.length > 0 ? (
                  filteredBillHistory.slice(0, visibleBillCount).map((tx, idx) => {
                    const txKey = getTxKey(tx, idx);
                    const meta = parseTxMetadata(tx.metadata);
                    const title = formatBillTitle(tx);
                    const txRef = tx.reference || tx.ref || tx.id || `BILL-${idx}`;
                    const txAmount = extractNumericAmount(tx.amount, 0);
                    const txDate = new Date(tx.created_at || Date.now()).toLocaleDateString();
                    const statusLabel = normalizeBillStatus(tx.status);
                    const { tokens: txTokens, pins: txPins, epinCards: txEpinCards, delivery: txDelivery } = extractBillCodesFromRecord(tx, meta);
                    const isSummaryOpen = openSummaryKey === txKey;

                    return (
                      <div className="recent-bill-item" key={txKey}>
                        <div className="recent-bill-main">
                          <div className="bill-item-info">
                            <strong>{title}</strong>
                            <span>{txRef} · {txDate}</span>
                          </div>
                          <div className="bill-item-right">
                            <strong>{formatBillAmount(txAmount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                            <span className={`status-pill ${statusLabel.toLowerCase()}`}>{statusLabel}</span>
                          </div>
                        </div>

                        {txTokens.length > 0 && (
                          <div className="inline-code-strip">
                            <span className="inline-code-label">Token / PIN:</span>
                            <code>{txTokens.join(" · ")}</code>
                            <button
                              type="button"
                              className="copy-code-btn"
                              onClick={() => copyCodeValue(txTokens.join(", "))}
                              title="Copy electricity token"
                            >
                              {copiedCode === txTokens.join(", ") ? <Check size={11} /> : <Copy size={11} />}
                              <span>{copiedCode === txTokens.join(", ") ? "Copied" : "Copy"}</span>
                            </button>
                          </div>
                        )}

                        {txPins.length > 0 && (
                          <div className="inline-code-strip">
                            <span className="inline-code-label">Exam / Voucher PIN:</span>
                            <code>{txPins.join(" · ")}</code>
                            <button
                              type="button"
                              className="copy-code-btn"
                              onClick={() => copyCodeValue(txPins.join(", "))}
                              title="Copy PIN"
                            >
                              {copiedCode === txPins.join(", ") ? <Check size={11} /> : <Copy size={11} />}
                              <span>{copiedCode === txPins.join(", ") ? "Copied" : "Copy"}</span>
                            </button>
                          </div>
                        )}

                        {renderEpinCardsGrid(txEpinCards)}

                        {(txDelivery.electricityUnits || txDelivery.kct1 || txDelivery.kct2) && (
                          <div className="meter-meta-strip">
                            {txDelivery.electricityUnits && <span>{txDelivery.electricityUnits} kWh</span>}
                            {txDelivery.kct1 && <span>KCT1: {txDelivery.kct1}</span>}
                            {txDelivery.kct2 && <span>KCT2: {txDelivery.kct2}</span>}
                          </div>
                        )}

                        <div className="recent-bill-actions">
                          <button
                            type="button"
                            className={`tx-summary-btn ${isSummaryOpen ? "active" : ""}`}
                            onClick={() => setOpenSummaryKey(prev => (prev === txKey ? null : txKey))}
                          >
                            <FileText size={11} /> <span>Summary</span>
                          </button>
                          <button
                            type="button"
                            className="tx-invoice-btn"
                            onClick={() => handleDownloadBillInvoice(tx, txKey)}
                          >
                            {downloadedInvoiceKey === txKey ? (
                              <>
                                <Check size={11} /> <span>Saved</span>
                              </>
                            ) : (
                              <>
                                <Download size={11} /> <span>CardNEXT Invoice</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className={`tx-summary-collapse ${isSummaryOpen ? "is-open" : ""}`}>
                          <div className="tx-summary-collapse-inner">
                            <div className="tx-summary-box">
                              <div className="tx-summary-top">
                                <span>Transaction Summary</span>
                                <code>{txRef}</code>
                              </div>
                              <p>
                                <b>{title}</b> for account <code>{meta.customerId || "N/A"}</code> is{" "}
                                <b>{statusLabel}</b> on <b>{txDate}</b>,{" "}
                                {statusLabel === "REFUNDED"
                                  ? <>refunding <b>{formatBillAmount(txAmount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> to your CardNext wallet.</>
                                  : <>debiting <b>{formatBillAmount(txAmount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> from your CardNext wallet.</>}
                              </p>
                              {txDelivery.customerName && <p>Subscriber: <b>{txDelivery.customerName}</b></p>}
                              {txDelivery.address && <p>Address: <b>{txDelivery.address}</b></p>}
                              {txDelivery.electricityUnits && <p>Units: <code>{txDelivery.electricityUnits} kWh</code></p>}
                              {(txDelivery.kct1 || txDelivery.kct2) && (
                                <p>KCT: <code>{[txDelivery.kct1, txDelivery.kct2].filter(Boolean).join(" / ")}</code></p>
                              )}
                              {txDelivery.tariffRate && <p>Tariff: <code>{txDelivery.tariffRate}</code></p>}
                              {txDelivery.vatAmount && <p>VAT: <code>{formatBillAmount(txDelivery.vatAmount)}</code></p>}
                              {txDelivery.debtRemaining && <p>Debt Remaining: <code>{formatBillAmount(txDelivery.debtRemaining)}</code></p>}
                              {txTokens.length > 0 && (
                                <p>Token: <code>{txTokens.join(", ")}</code></p>
                              )}
                              {txPins.length > 0 && (
                                <p>PINs: <code>{txPins.join(", ")}</code></p>
                              )}
                              {txEpinCards.length > 0 && (
                                <p>ePIN Packs: <code>{txEpinCards.map(c => `${c.network} ₦${c.denomination} (${c.id || c.displayId})`).join(", ")}</code></p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="empty-bills-state">
                    {isGuest ? "Sign in to view your utility payment history." : "No recent utility transactions."}
                  </div>
                )}
              </div>
              {filteredBillHistory.length > 0 && (
                <div className="history-footer">
                  {filteredBillHistory.length > visibleBillCount && (
                    <button
                      type="button"
                      className="history-footer-btn"
                      onClick={() => setVisibleBillCount(count => count + HISTORY_PAGE_SIZE)}
                    >
                      Show more ({filteredBillHistory.length - visibleBillCount} left)
                    </button>
                  )}
                  <button
                    type="button"
                    className="history-footer-btn"
                    onClick={() => setHistoryDropdownOpen(false)}
                  >
                    Close recent bills
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {!isGuest && paymentSuccess && selectedProvider && (
        <div className="modal-overlay animate-fade-in" onClick={closeModal}>
          <div className="modal luxury-modal animate-scale-up" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className={`modal-kicker ${isFailureOrRefund ? "is-failed" : isProcessingStatus ? "is-processing" : ""}`}>
                  {isProcessingStatus
                    ? "PROCESSING ASYNCHRONOUSLY"
                    : isFailureOrRefund
                      ? `STATUS: ${settledStatus}`
                      : "PAYMENT COMPLETE"}
                </span>
                <h2>
                  {isProcessingStatus
                    ? "Bill Queued"
                    : settledStatus === "REFUNDED"
                      ? "Refunded to Wallet"
                      : settledStatus === "FAILED"
                        ? "Bill Failed"
                        : "Bill Settled"}
                </h2>
              </div>
              <button type="button" className="modal-close" onClick={closeModal} aria-label="Close modal">
                <X size={18} />
              </button>
            </div>

            <div className="modal-scrollable-body">
              <div className="success-state-container">
                <div className={`success-icon-glow-ring ${isFailureOrRefund ? "is-failed" : isProcessingStatus ? "is-processing" : ""}`}>
                  <div className="success-icon-inner">
                    {isProcessingStatus ? (
                      <Loader2 size={24} className="spinning-loader" />
                    ) : isFailureOrRefund ? (
                      <AlertCircle size={24} />
                    ) : (
                      <Check size={26} strokeWidth={2.8} />
                    )}
                  </div>
                </div>
                <div className="success-text-block">
                  <h3>{formatBillAmount(settledAmount)} · {settledStatus}</h3>
                  <p>
                    {selectedCategory === "data" && selectedDataPlan
                      ? `${selectedProvider.name} · ${selectedDataPlan.name} (${customerRef})`
                      : selectedCategory === "epin"
                        ? `${selectedProvider.name} · ${epinQty}x ₦${epinDenom} Pack (${epinQty * epinPackSize} PINs)`
                        : `${selectedProvider.name} · ${customerRef || "Direct Top-up"}`}
                  </p>
                  {settledNotice && (
                    <p className={`modal-status-reason ${isFailureOrRefund ? "is-failed" : ""}`}>
                      {settledNotice}
                    </p>
                  )}
                  {voucherImageError && (
                    <p className="modal-status-reason is-failed">{voucherImageError}</p>
                  )}
                  {lastSettledTx?.reference && (
                    <small className="modal-tx-ref">Ref: {lastSettledTx.reference}</small>
                  )}

                  {settledTokens.length > 0 && (
                    <div className="token-box-row">
                      <span>Token / PIN:</span>
                      <code>{settledTokens.join(", ")}</code>
                      <button type="button" className="copy-code-btn" onClick={() => copyCodeValue(settledTokens.join(", "))}>
                        {copiedCode === settledTokens.join(", ") ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedCode === settledTokens.join(", ") ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  )}

                  {settledPins.length > 0 && (
                    <div className="token-box-row">
                      <span>PINs:</span>
                      <code>{settledPins.join(", ")}</code>
                      <button type="button" className="copy-code-btn" onClick={() => copyCodeValue(settledPins.join(", "))}>
                        {copiedCode === settledPins.join(", ") ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedCode === settledPins.join(", ") ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  )}

                  {renderEpinCardsGrid(settledEpinCards)}

                  {(settledDelivery.electricityUnits || settledDelivery.kct1 || settledDelivery.kct2 || settledDelivery.vatAmount || settledDelivery.debtRemaining) && (
                    <div className="meter-meta-strip" style={{ justifyContent: "center", marginTop: 8 }}>
                      {settledDelivery.electricityUnits && <span>{settledDelivery.electricityUnits} kWh</span>}
                      {settledDelivery.kct1 && <span>KCT1: {settledDelivery.kct1}</span>}
                      {settledDelivery.kct2 && <span>KCT2: {settledDelivery.kct2}</span>}
                      {settledDelivery.vatAmount && <span>VAT: {formatBillAmount(settledDelivery.vatAmount)}</span>}
                      {settledDelivery.debtRemaining && <span className="meter-arrears-warn">Debt: {formatBillAmount(settledDelivery.debtRemaining)}</span>}
                    </div>
                  )}
                </div>
              </div>

              <div className={`vault-info-banner ${isFailureOrRefund ? "is-failed" : isProcessingStatus ? "is-processing" : ""}`}>
                <ShieldCheck size={15} className="banner-ico" />
                <span>
                  {isProcessingStatus
                    ? "Queued asynchronously. Final tokens, exam PINs, or wallet refunds update automatically via webhook and polling."
                    : isFailureOrRefund
                      ? "Transaction was not completed. Wallet balance and bill history have been synced."
                      : "Wallet balance and bill history synced. Summary & CardNEXT Invoice are ready under Recent Bills."}
                </span>
              </div>
            </div>

            <button type="button" className="modal-submit premium-btn" onClick={closeModal}>
              Done
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes scaleUp {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes popIn {
          0% { opacity: 0; transform: scale(0.97); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }

        .animate-fade-in { animation: fadeIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .animate-scale-up { animation: scaleUp 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .animate-pop { animation: popIn 0.18s ease-out forwards; }
        .spinning-loader { animation: spin 1s linear infinite; color: #5d3513; }

        .bills-page-container { display: flex; flex-direction: column; gap: 20px; width: 100%; box-sizing: border-box; }

        .bills-page-container input,
        .bills-page-container textarea,
        .bills-page-container select {
          font-size: 16px;
        }

        .bills-banner { position: relative; display: flex; justify-content: space-between; align-items: center; gap: 14px; overflow: hidden; border-radius: 18px; background: linear-gradient(135deg, #3d210b 0%, #5d3513 60%, #7c481e 100%); border: 1px solid #4a280d; color: #fff; padding: 22px 26px; box-shadow: 0 12px 35px rgba(93, 53, 19, 0.15); box-sizing: border-box; }
        .bills-banner-glow { position: absolute; inset: 0; background: radial-gradient(circle at 85% 25%, rgba(255,255,255,0.15) 0%, transparent 65%); pointer-events: none; }
        .bills-banner-text { z-index: 2; display: flex; flex-direction: column; gap: 3px; }
        .bills-banner-text h2 { margin: 0; font-size: 20px; font-weight: 850; letter-spacing: -0.4px; color: #ffffff; }
        .banner-sub-meta { font-size: 10.5px; color: #fcefe3; opacity: 0.85; font-weight: 600; }

        .banner-wallet-preview { z-index: 2; background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.22); padding: 12px 18px; border-radius: 13px; text-align: right; backdrop-filter: blur(10px); box-sizing: border-box; flex-shrink: 0; }
        .banner-wallet-preview small { display: block; color: #fcefe3; font-size: 9.5px; text-transform: uppercase; font-weight: 750; margin-bottom: 2px; opacity: 0.85; }
        .banner-wallet-preview h3 { margin: 0; font-size: 18px; font-weight: 900; color: #ffffff; font-variant-numeric: tabular-nums; }

        .bills-stack-layout { display: flex; flex-direction: column; gap: 18px; width: 100%; }

        .bills-form-card { width: 100%; background: #ffffff; border: 1px solid #e8dfd3; border-radius: 20px; padding: 24px 26px; display: flex; flex-direction: column; gap: 16px; box-shadow: 0 8px 25px rgba(93, 53, 19, 0.04); box-sizing: border-box; }
        .section-heading h3 { margin: 0; font-size: 13.5px; font-weight: 800; color: #2b1b12; display: flex; align-items: center; gap: 7px; }

        .history-dropdown-card { width: 100%; background: #ffffff; border: 1px solid #e8dfd3; border-radius: 18px; padding: 14px 18px; box-shadow: 0 8px 25px rgba(93, 53, 19, 0.04); box-sizing: border-box; transition: border-color 0.22s ease, box-shadow 0.22s ease; }
        .history-dropdown-card.is-open { border-color: #d6c3ab; box-shadow: 0 12px 28px rgba(93, 53, 19, 0.07); }

        .history-dropdown-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .history-dropdown-trigger { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 10px; background: transparent; border: 0; padding: 4px 2px; color: #2b1b12; font-size: 13.5px; font-weight: 800; cursor: pointer; text-align: left; }
        .history-trigger-left { display: inline-flex; align-items: center; gap: 8px; }
        .history-count-badge { background: #f6efe6; color: #5d3513; border: 1px solid #e5d6c3; font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 999px; font-variant-numeric: tabular-nums; }
        .history-chevron { color: #6e594a; transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1); flex-shrink: 0; }
        .history-chevron.rotated { transform: rotate(180deg); color: #5d3513; }

        .history-dropdown-collapse { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s ease; }
        .history-dropdown-collapse.is-open { grid-template-rows: 1fr; opacity: 1; }
        .history-dropdown-inner { overflow: hidden; }
        .history-dropdown-collapse.is-open .history-dropdown-inner { padding-top: 12px; }

        .sync-ledger-btn { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border-radius: 8px; border: 1px solid #e8dfd3; background: #fcfaf7; color: #5d3513; font-size: 10.5px; font-weight: 750; cursor: pointer; transition: 0.15s; flex-shrink: 0; }
        .sync-ledger-btn:hover:not(:disabled) { background: #f5efe6; border-color: #cbb9a3; }
        .sync-ledger-btn:disabled { opacity: 0.6; cursor: not-allowed; }

        .category-tabs-wrapper { width: 100%; overflow: hidden; box-sizing: border-box; }
        .category-tabs { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 2px; }

        .category-tab { display: inline-flex; align-items: center; gap: 6px; padding: 9px 13px; border-radius: 11px; background: #f7f3ed; border: 1px solid #e8dfd3; color: #6e594a; font-size: 11px; font-weight: 750; cursor: pointer; transition: all .2s ease; white-space: nowrap; flex-shrink: 0; box-sizing: border-box; }
        .category-tab:hover { background: #efe7dc; color: #3d210b; border-color: #cbb9a3; }
        .category-tab.active { background: linear-gradient(135deg, #5d3513 0%, #3d210b 100%); color: #fff; border-color: #5d3513; box-shadow: 0 4px 12px rgba(93, 53, 19, 0.22); }

        .providers-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
        @media (max-width: 650px) { .providers-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

        .provider-card { position: relative; background: #fcfaf7; border: 1px solid #e8dfd3; border-radius: 13px; padding: 12px; padding-right: 28px; display: flex; flex-direction: column; gap: 4px; cursor: pointer; transition: all 0.2s ease; overflow: hidden; box-sizing: border-box; }
        .provider-card:hover { border-color: #cbb9a3; background: #f5efe6; }
        .provider-card.selected { background: #faf4ed; border-color: #5d3513; box-shadow: 0 4px 12px rgba(93, 53, 19, 0.08); }

        .provider-card-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
        .provider-card-top strong { font-size: 11.5px; font-weight: 800; color: #2b1b12; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .provider-badge { font-size: 8px; font-weight: 800; background: #ebd8c5; color: #5d3513; padding: 2px 5px; border-radius: 4px; flex-shrink: 0; }
        .provider-tag { font-size: 9.5px; color: #7c6b5e; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .provider-selected-tick { position: absolute; top: 9px; right: 9px; width: 16px; height: 16px; border-radius: 50%; background: #5d3513; color: #fff; display: grid; place-items: center; }

        .meter-type-toggle { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; background: #f7f3ed; padding: 4px; border: 1px solid #e8dfd3; border-radius: 12px; box-sizing: border-box; }
        .toggle-btn { background: transparent; border: 0; padding: 8px; color: #7c6b5e; font-size: 11px; font-weight: 750; border-radius: 9px; cursor: pointer; transition: 0.2s; }
        .toggle-btn.active { background: #5d3513; color: #fff; box-shadow: 0 2px 8px rgba(93, 53, 19, 0.2); }

        .form-group { display: flex; flex-direction: column; gap: 6px; }
        .form-group label { font-size: 11px; font-weight: 750; color: #2b1b12; }

        .bills-input-wrap { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 48px; padding: 0 14px; border: 1px solid #e8dfd3; border-radius: 12px; background: #fcfaf7; transition: all .2s; box-sizing: border-box; }
        .bills-input-wrap:focus-within { border-color: #5d3513; box-shadow: 0 0 0 3px rgba(93, 53, 19, 0.1); background: #ffffff; }
        .bills-input-wrap input { width: 100%; border: 0; outline: 0; background: transparent; font-size: 16px; color: #2b1b12; box-sizing: border-box; }
        .bills-input-wrap input::placeholder { color: #a8988a; }

        .input-status-indicator { display: flex; align-items: center; justify-content: center; width: 20px; flex-shrink: 0; }
        .verified-icon-glow { color: #16a34a; }

        .meter-meta-strip { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 2px; }
        .meter-meta-strip span { font-size: 10px; font-weight: 750; color: #5d3513; background: #faf4ed; border: 1px solid #e5d6c3; padding: 2px 7px; border-radius: 999px; }
        .meter-meta-strip .meter-arrears-warn { color: #b45309; background: #fef3c7; border-color: #fde68a; }

        .amount-wrap span { font-size: 16px; font-weight: 850; color: #5d3513; }
        .amount-wrap input { font-size: 16px; font-weight: 800; color: #2b1b12; font-variant-numeric: tabular-nums; }

        .data-plans-header-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
        .plan-bucket-tabs { display: inline-flex; gap: 4px; background: #f7f3ed; padding: 3px; border-radius: 9px; border: 1px solid #e8dfd3; }
        .plan-bucket-btn { border: 0; background: transparent; color: #7c6b5e; font-size: 10px; font-weight: 750; padding: 4px 8px; border-radius: 6px; cursor: pointer; transition: 0.15s; }
        .plan-bucket-btn.active { background: #5d3513; color: #fff; }

        .data-plans-loading, .data-plans-empty { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 18px 12px; border-radius: 12px; border: 1px solid #e8dfd3; background: #fcfaf7; font-size: 11px; color: #6e594a; font-weight: 700; flex-wrap: wrap; }

        .data-sections-stack { display: flex; flex-direction: column; gap: 12px; max-height: 310px; overflow-y: auto; padding-right: 2px; }
        .data-bucket-section { display: flex; flex-direction: column; gap: 7px; }
        .data-bucket-heading { display: flex; align-items: center; justify-content: space-between; padding: 0 2px; }
        .data-bucket-heading span { font-size: 10.5px; font-weight: 850; text-transform: uppercase; letter-spacing: 0.5px; color: #5d3513; }
        .data-bucket-heading small { font-size: 9.5px; font-weight: 800; color: #7c6b5e; background: #f5efe6; border: 1px solid #e8dfd3; padding: 1px 6px; border-radius: 999px; font-variant-numeric: tabular-nums; }

        .data-plans-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
        @media (max-width: 700px) { .data-plans-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

        .data-plan-card { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; text-align: left; padding: 10px 11px; border-radius: 12px; border: 1px solid #e8dfd3; background: #fcfaf7; cursor: pointer; transition: all 0.18s ease; box-sizing: border-box; }
        .data-plan-card:hover:not(:disabled) { border-color: #5d3513; background: #faf4ed; transform: translateY(-1px); }
        .data-plan-card.selected { border-color: #5d3513; background: #faf4ed; box-shadow: 0 4px 12px rgba(93, 53, 19, 0.12); }
        .data-plan-card:disabled { opacity: 0.65; cursor: not-allowed; }
        .data-plan-top { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
        .data-plan-validity { font-size: 9px; font-weight: 800; color: #5d3513; background: #ebd8c5; padding: 2px 6px; border-radius: 5px; }
        .data-plan-card.selected .data-plan-top { color: #5d3513; }
        .data-plan-name { font-size: 12px; font-weight: 850; color: #2b1b12; line-height: 1.25; }
        .data-plan-price { font-size: 11.5px; font-weight: 850; color: #5d3513; font-variant-numeric: tabular-nums; }

        .selected-plan-summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 12px; border-radius: 10px; background: #faf4ed; border: 1px solid #e2cbb5; font-size: 11px; color: #2b1b12; }

        .quick-amounts-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin-top: 2px; }
        @media (max-width: 600px) { .quick-amounts-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (min-width: 601px) { .quick-amounts-grid.four { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
        .quick-chip { background: #f7f3ed; border: 1px solid #e8dfd3; border-radius: 9px; color: #6e594a; padding: 7px 4px; font-size: 10.5px; font-weight: 750; cursor: pointer; transition: 0.2s; text-align: center; box-sizing: border-box; font-variant-numeric: tabular-nums; }
        .quick-chip:hover:not(:disabled) { background: #efe7dc; color: #2b1b12; border-color: #cbb9a3; }
        .quick-chip.active { background: #5d3513; color: #fff; border-color: #5d3513; }
        .quick-chip:disabled { opacity: 0.45; cursor: not-allowed; }

        .airtime-recipient-group { gap: 7px; }
        .airtime-recipient-input { min-height: 58px; display: flex; align-items: center; gap: 10px; border: 1px solid #e8dfd3; background: #fcfaf7; border-radius: 13px; padding: 0 13px; box-sizing: border-box; }
        .airtime-network-select-wrap { display: flex; align-items: center; gap: 6px; position: relative; flex-shrink: 0; }
        .airtime-network-logo { width: 38px; height: 38px; display: grid; place-items: center; flex-shrink: 0; }
        .airtime-network-logo svg, .airtime-recent-network-logo svg { display: block; }
        .airtime-recent-network-logo { width: 29px; height: 29px; display: grid; place-items: center; flex-shrink: 0; margin-right: 7px; }
        .airtime-network-select-wrap select { appearance: none; -webkit-appearance: none; position: relative; z-index: 4; display: block; width: 96px; min-width: 82px; height: 38px; padding: 0 25px 0 10px; border: 1px solid #e5d8c9; border-radius: 10px; outline: none; background: linear-gradient(180deg, #ffffff 0%, #fbf7f1 100%); color: #3d210b; opacity: 1; font-size: 11px !important; line-height: 1; font-weight: 800; cursor: pointer; box-shadow: 0 2px 7px rgba(61, 33, 11, 0.06), inset 0 1px 0 rgba(255,255,255,0.9); transition: border-color .18s ease, box-shadow .18s ease, background .18s ease; }
        .airtime-network-select-wrap select:hover { border-color: #cbb9a3; background: #fff; }
        .airtime-network-select-wrap select:focus-visible { border-color: #8a5b2e; box-shadow: 0 0 0 3px rgba(138, 91, 46, 0.14); }
        .airtime-network-select-wrap select option { background: #ffffff; color: #2b1b12; font-weight: 650; padding: 10px; }
        .airtime-network-select-wrap > svg { color: #8c7a6c; pointer-events: none; position: absolute; right: 8px; z-index: 5; }
        .airtime-recipient-input > input { flex: 1; min-width: 0; height: 52px; border: 0 !important; outline: 0 !important; background: transparent !important; color: #29231e; font-size: 17px !important; font-weight: 700; letter-spacing: .5px; }
        .airtime-recipient-input > input::placeholder { color: #a69b91; font-weight: 600; }
        .airtime-input-status { display: flex; align-items: center; color: #16a34a; flex-shrink: 0; }
        .airtime-verification-line { min-height: 17px; font-size: 10px; color: #8c7a6c; }
        .airtime-verifying { display: inline-flex; align-items: center; gap: 5px; color: #8a5b2e; font-weight: 700; }
        .airtime-recents { border-top: 1px solid #eee8e1; margin-top: 5px; padding-top: 9px; }
        .airtime-recents-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: 3px; font-size: 10px; font-weight: 800; color: #75665a; }
        .airtime-recents-heading button { border: 0; background: transparent; color: #9a8c80; font-size: 10px; cursor: pointer; }
        .airtime-recent-item { display: flex; align-items: center; min-height: 47px; border-bottom: 1px solid #f0ece7; gap: 8px; }
        .airtime-recent-item.active { background: #faf6f0; }
        .airtime-recent-select { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; padding: 8px 0; border: 0; background: transparent; text-align: left; color: #40372f; cursor: pointer; }
        .airtime-recent-select span { font-size: 13px; font-weight: 700; letter-spacing: .1px; }
        .airtime-me-tag { color: #138b62 !important; background: #e5f5ee; border-radius: 20px; padding: 2px 8px; }
        .airtime-recent-remove { border: 0; background: transparent; color: #8f8983; display: grid; place-items: center; padding: 7px; cursor: pointer; }
        .airtime-recent-remove:hover { color: #dc2626; }

        .verification-success-text { display: flex; align-items: center; gap: 5px; font-size: 11px; color: #16a34a; font-weight: 750; }
        .verification-error-text { display: flex; align-items: center; gap: 5px; font-size: 11px; color: #dc2626; font-weight: 750; }

        .error-banner { display: flex; align-items: center; gap: 8px; background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; padding: 10px 14px; border-radius: 12px; font-size: 11.5px; font-weight: 750; box-sizing: border-box; }

        .pay-bill-btn { display: flex; align-items: center; justify-content: center; gap: 8px; height: 46px; border-radius: 12px; background: linear-gradient(135deg, #5d3513 0%, #3d210b 100%); color: #fff; font-size: 12.5px; font-weight: 800; cursor: pointer; transition: all .2s ease; border: 0; box-shadow: 0 6px 20px rgba(93, 53, 19, 0.22); margin-top: 4px; box-sizing: border-box; }
        .pay-bill-btn:hover:not(:disabled) { background: linear-gradient(135deg, #7c481e, #5d3513); transform: translateY(-1px); }
        .pay-bill-btn:disabled { opacity: 0.55; cursor: not-allowed; }

        .recent-bills-list { display: flex; flex-direction: column; gap: 8px; max-height: 440px; overflow-y: auto; }
        .empty-bills-state { text-align: center; padding: 26px 14px; color: #8c6f56; font-size: 11.5px; }
        .recent-bill-item { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 1px solid #e8dfd3; border-radius: 12px; background: #fcfaf7; transition: 0.2s; box-sizing: border-box; }
        .recent-bill-item:hover { border-color: #cbb9a3; background: #f7f3ed; }
        .recent-bill-main { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .bill-item-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .bill-item-info strong { font-size: 12px; color: #2b1b12; font-weight: 750; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .bill-item-info span { font-size: 10px; color: #7c6b5e; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .bill-item-right { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0; }
        .bill-item-right strong { font-size: 12px; color: #2b1b12; font-weight: 800; font-variant-numeric: tabular-nums; }
        .status-pill { font-size: 9px; font-weight: 750; padding: 2px 7px; border-radius: 5px; }
        .status-pill.completed, .status-pill.success, .status-pill.successful { color: #16a34a; background: #dcfce7; border: 1px solid #bbf7d0; }
        .status-pill.processing, .status-pill.pending { color: #d97706; background: #fef3c7; border: 1px solid #fde68a; }
        .status-pill.failed, .status-pill.refunded { color: #dc2626; background: #fee2e2; border: 1px solid #fecaca; }

        .inline-code-strip { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; background: #faf4ed; border: 1px solid #e2cbb5; border-radius: 8px; padding: 6px 9px; font-size: 10.5px; color: #2b1b12; }
        .inline-code-label { font-weight: 800; color: #5d3513; font-size: 9.5px; text-transform: uppercase; }
        .inline-code-strip code { font-family: monospace; font-weight: 700; word-break: break-all; }

        .epin-cards-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 8px; margin-top: 8px; width: 100%; }
        .epin-pack-card { display: flex; flex-direction: column; gap: 6px; padding: 9px; border-radius: 10px; background: #faf8f5; border: 1px solid #e2cbb5; text-align: left; box-sizing: border-box; }
        .epin-pack-meta { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 10.5px; color: #2b1b12; }
        .epin-pack-meta span { font-size: 9.5px; font-weight: 750; color: #5d3513; }
        .epin-pack-card img { width: 100%; height: auto; border-radius: 7px; border: 1px solid #e8dfd3; display: block; }
        .epin-pack-card code { font-family: monospace; font-size: 10px; color: #374151; word-break: break-all; }
        .epin-pack-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }

        .recent-bill-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; border-top: 1px dashed #e5ddd0; padding-top: 7px; }
        .tx-summary-btn, .tx-invoice-btn { display: inline-flex; align-items: center; gap: 4px; padding: 5px 8.5px; border-radius: 7.5px; font-size: 10px; font-weight: 750; cursor: pointer; transition: 0.15s; border: 1px solid #e5ddd0; }
        .tx-summary-btn { background: #fff; color: #374151; }
        .tx-summary-btn:hover, .tx-summary-btn.active { background: #fdf5ef; border-color: #5d3513; color: #5d3513; }
        .tx-invoice-btn { background: #fdf5ef; border-color: #e2cbb5; color: #5d3513; }
        .tx-invoice-btn:hover:not(:disabled) { background: #5d3513; border-color: #5d3513; color: #fff; }
        .tx-invoice-btn:disabled { opacity: 0.6; cursor: not-allowed; }

        .tx-summary-collapse { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 0.25s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease; }
        .tx-summary-collapse.is-open { grid-template-rows: 1fr; opacity: 1; }
        .tx-summary-collapse-inner { overflow: hidden; }

        .tx-summary-box { background: #fff; border: 1px solid #e6ddd0; border-radius: 9px; padding: 8px 10px; display: flex; flex-direction: column; gap: 4px; }
        .tx-summary-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #5d3513; }
        .tx-summary-top code { background: #faf8f5; border: 1px solid #ece6dc; padding: 1.5px 5px; border-radius: 5px; font-size: 9.5px; color: #374151; text-transform: none; }
        .tx-summary-box p { margin: 0; font-size: 10.5px; line-height: 1.45; color: #374151; }
        .tx-summary-box b { color: #111827; font-weight: 750; }
        .tx-summary-box code { background: #faf8f5; border: 1px solid #ece6dc; padding: 1px 4px; border-radius: 4px; font-size: 10px; color: #111827; }

        .modal-overlay { position: fixed; inset: 0; background: rgba(43, 27, 18, 0.6); backdrop-filter: blur(8px); display: grid; place-items: center; z-index: 1000; padding: 16px; box-sizing: border-box; }
        .luxury-modal { background: #ffffff; border: 1px solid #e8dfd3; border-radius: 22px; width: 100%; max-width: 420px; max-height: 85vh; padding: 24px; box-shadow: 0 30px 70px rgba(43, 27, 18, 0.25); position: relative; display: flex; flex-direction: column; box-sizing: border-box; }
        .modal-scrollable-body { overflow-y: auto; max-height: calc(85vh - 90px); }

        .modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 16px; flex-shrink: 0; }
        .modal-kicker { font-size: 9px; font-weight: 800; color: #5d3513; letter-spacing: 1.2px; display: block; margin-bottom: 3px; }
        .modal-kicker.is-failed { color: #dc2626; }
        .modal-kicker.is-processing { color: #d97706; }
        .modal-header h2 { margin: 0; font-size: 17px; font-weight: 800; color: #2b1b12; }
        .modal-close { background: #f7f3ed; border: 1px solid #e8dfd3; color: #2b1b12; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; cursor: pointer; transition: 0.2s; flex-shrink: 0; }
        .modal-close:hover { background: #efe7dc; }

        .success-state-container { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 8px 0; }
        .success-icon-glow-ring { width: 62px; height: 62px; border-radius: 50%; background: #dcfce7; border: 1px solid #bbf7d0; display: grid; place-items: center; margin-bottom: 14px; }
        .success-icon-inner { width: 44px; height: 44px; border-radius: 50%; background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); color: #fff; display: grid; place-items: center; }
        .success-icon-glow-ring.is-failed { background: #fee2e2; border-color: #fecaca; }
        .success-icon-glow-ring.is-failed .success-icon-inner { background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); }
        .success-icon-glow-ring.is-processing { background: #fef3c7; border-color: #fde68a; }
        .success-icon-glow-ring.is-processing .success-icon-inner { background: linear-gradient(135deg, #d97706 0%, #b45309 100%); }
        .success-text-block h3 { margin: 0 0 4px; font-size: 17px; font-weight: 850; color: #2b1b12; }
        .success-text-block p { margin: 0; font-size: 11.5px; color: #7c6b5e; }
        .modal-status-reason { margin-top: 6px !important; font-weight: 700; color: #5d3513 !important; }
        .modal-status-reason.is-failed { color: #dc2626 !important; }
        .modal-tx-ref { display: inline-block; margin-top: 6px; font-family: monospace; font-size: 10px; color: #5d3513; background: #faf4ed; padding: 2px 7px; border-radius: 6px; }
        .token-box-row { display: inline-flex; align-items: center; gap: 6px; margin-top: 8px; padding: 6px 10px; border-radius: 8px; background: #faf8f5; border: 1px solid #e2cbb5; font-size: 11px; color: #2b1b12; word-break: break-all; }
        .token-box-row span { font-size: 9.5px; font-weight: 800; color: #5d3513; text-transform: uppercase; }
        .copy-code-btn { border: 0; background: #ebd8c5; color: #5d3513; border-radius: 6px; padding: 4px 7px; display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 800; cursor: pointer; flex-shrink: 0; }

        .vault-info-banner { display: flex; align-items: center; gap: 8px; background: #faf4ed; border: 1px solid #ebd8c5; padding: 10px 12px; border-radius: 11px; text-align: left; font-size: 10.5px; color: #6e594a; line-height: 1.35; margin-top: 12px; box-sizing: border-box; }
        .vault-info-banner .banner-ico { color: #5d3513; flex-shrink: 0; }
        .vault-info-banner.is-failed { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
        .vault-info-banner.is-failed .banner-ico { color: #dc2626; }
        .vault-info-banner.is-processing { background: #fffbeb; border-color: #fde68a; color: #92400e; }
        .vault-info-banner.is-processing .banner-ico { color: #d97706; }

        .premium-btn { width: 100%; padding: 12px; margin-top: 14px; background: linear-gradient(135deg, #5d3513 0%, #3d210b 100%); color: #fff; font-weight: 800; border-radius: 12px; border: 0; cursor: pointer; font-size: 12.5px; box-shadow: 0 6px 20px rgba(93, 53, 19, 0.25); transition: all 0.2s ease; box-sizing: border-box; }
        .premium-btn:hover { background: linear-gradient(135deg, #7c481e, #5d3513); }

        @media (max-width: 768px) {
          .bills-page-container { gap: 8px; }
          .bills-banner { padding: 12px 13px; border-radius: 13px; gap: 10px; }
          .bills-banner-text h2 { font-size: 15px; }
          .banner-wallet-preview { padding: 8px 11px; border-radius: 10px; }
          .banner-wallet-preview small { font-size: 8px; }
          .banner-wallet-preview h3 { font-size: 13.5px; }

          .bills-stack-layout { gap: 8px; }
          .bills-form-card { padding: 12px; border-radius: 13px; gap: 11px; }
          .history-dropdown-card { padding: 10px 12px; border-radius: 13px; }
          .history-dropdown-trigger { font-size: 12px; }
          .section-heading h3 { font-size: 12px; }

          .category-tabs { gap: 5px; }
          .category-tab { padding: 6.5px 9px; font-size: 9.5px; border-radius: 9px; gap: 4px; }

          .providers-grid { gap: 6px; }
          .provider-card { padding: 8px 22px 8px 9px; border-radius: 10px; gap: 2px; }
          .provider-card-top strong { font-size: 10.5px; }
          .provider-badge { font-size: 7.5px; padding: 1.5px 4px; }
          .provider-tag { font-size: 8.5px; }
          .provider-selected-tick { width: 14px; height: 14px; top: 7px; right: 7px; }

          .meter-type-toggle { padding: 3px; border-radius: 10px; }
          .toggle-btn { padding: 6px; font-size: 9.5px; border-radius: 7px; }

          .form-group { gap: 4px; }
          .form-group label { font-size: 9.5px; }
          .bills-input-wrap { height: 44px; padding: 0 11px; border-radius: 9px; }
          .airtime-recipient-input { min-height: 52px; padding: 0 9px; gap: 7px; }
          .airtime-recipient-input > input { font-size: 16px !important; }
          .airtime-recent-select span { font-size: 12px; }
          .airtime-recent-item { min-height: 43px; }
          .bills-input-wrap input { font-size: 16px; }
          .amount-wrap span, .amount-wrap input { font-size: 16px; }

          .quick-amounts-grid { gap: 5px; }
          .quick-chip { padding: 5px 3px; font-size: 9px; border-radius: 7px; }

          .pay-bill-btn { height: 38px; font-size: 11px; border-radius: 10px; margin-top: 2px; }

          .recent-bills-list { gap: 6px; max-height: 320px; }
          .recent-bill-item { padding: 8px 10px; border-radius: 10px; }
          .bill-item-info strong { font-size: 10.5px; }
          .bill-item-info span { font-size: 8.5px; }
          .bill-item-right strong { font-size: 10.5px; }
          .status-pill { font-size: 8px; padding: 1.5px 6px; }

          .luxury-modal { padding: 18px 16px; border-radius: 18px; }
        }

        .history-dropdown-collapse { grid-template-columns: minmax(0, 1fr); }
        .history-footer { display: flex; gap: 8px; margin-top: 10px; }
        .history-footer-btn { flex: 1; min-height: 40px; border-radius: 10px; border: 1px solid #e5ddd0; background: #fdf5ef; color: #5d3513; font-size: 12px; font-weight: 750; cursor: pointer; }

        /* Phone history: one page scroll, readable rows, easy tap targets */
        @media (max-width: 768px) {
          .bills-page-container { padding-bottom: calc(72px + env(safe-area-inset-bottom, 0px)); }
          .history-dropdown-card { scroll-margin-top: 72px; }
          .history-dropdown-trigger { min-height: 40px; font-size: 13px; }
          .sync-ledger-btn { min-height: 36px; }
          .recent-bills-list { max-height: none; overflow: visible; gap: 8px; }
          .recent-bill-item { flex-shrink: 0; padding: 11px; }
          .recent-bill-main { align-items: flex-start; }
          .bill-item-info { flex: 1; }
          .bill-item-info strong { font-size: 13px; white-space: normal; overflow-wrap: anywhere; }
          .bill-item-info span { font-size: 11px; white-space: normal; overflow-wrap: anywhere; }
          .bill-item-right strong { font-size: 13px; }
          .status-pill { font-size: 10px; }
          .tx-summary-btn, .tx-invoice-btn { flex: 1; justify-content: center; min-height: 36px; font-size: 11.5px; }
          .tx-summary-top { flex-wrap: wrap; }
          .tx-summary-box p { font-size: 12px; overflow-wrap: anywhere; }
          .epin-cards-grid { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>
    </div>
  );
}
