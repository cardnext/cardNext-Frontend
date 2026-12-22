// Dashboard.jsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import cardNextLogo from "./assets/cardnext.png";
import {
  Plane, Smartphone, ReceiptText, Bitcoin, ArrowDownLeft,
  Wallet, CreditCard, Zap, ArrowRight, ArrowLeft, Check, TrendingUp, MoreHorizontal,
  Bell, ChevronDown, Plus, Copy, X, LayoutDashboard, Settings, Clock,
  Eye, EyeOff, Gift, HelpCircle, Wrench, LogOut, Lock, ShoppingBag,
  Coins, ShieldCheck, Send, Search, RefreshCcw, UserCheck, ShieldAlert,
  CheckCircle2, FileText, Landmark
} from "lucide-react";
import Sidebar from "./SideBar";
import WalletPage from "./Wallet";
import TravelPage from "./Travel";
import EsimPage from "./Esim";
import BillsPage from "./Bills";
import GiftCardsPage from "./GiftCards";
import GiftCardSellPage from "./giftcardsell";
import CryptoRwaPage from "./CryptoRwa";
import ToolsPage, { TOOL_CURRENCIES } from "./Tools";
import SettingsPage from "./Settings";
import HelpAndSupportPage from "./Helpandsupport";
import AuthPage from "./Auth";
import CardGodPage from "./CardGod";
import AdminLogin from "./AdminLogin";
import AdminDashboard from "./AdminDashboard";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000";
const API_BASE_URL = `${API_BASE}/api`;
const ESIM_API_BASE_URL = API_BASE;
const MARKET_SESSION_CACHE_KEY = "cardnext_market_rates_v1";
const MARKET_SESSION_TTL = 5 * 60 * 1000;
const ACTIVE_PAGE_STORAGE_KEY = "cardnext_active_page";
const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const USER_STORAGE_KEY = "cardnext_user";
const USER_AVATAR_STORAGE_KEY = "cardnext_user_avatar";
const SESSION_TOKEN_STORAGE_KEY = "cardnext_session_token";
const ADMIN_TOKEN_STORAGE_KEY = "cardnext_admin_token";
const SESSION_ACTIVE_STORAGE_KEY = "cardnext_has_session";
const LAST_SIGNED_IN_STORAGE_KEY = "cardnext_last_signed_in_at";
const RECENT_SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";
const PROFILE_UPDATED_EVENT = "cardnext:profile-updated";

const CARDGOD_URL_SLUG = "cardNEXT";
const SIGNUP_URL_SLUG = "signup";

const FALLBACK_CURRENCIES = [
  { currency: "NGN", name: "Nigerian Naira", symbol: "₦", flagCode: "ng", rateToUSD: 1 / 1500 },
  { currency: "USD", name: "US Dollar", symbol: "$", flagCode: "us", rateToUSD: 1 },
  { currency: "GBP", name: "British Pound", symbol: "£", flagCode: "gb", rateToUSD: 1.27 },
  { currency: "EUR", name: "Euro", symbol: "€", flagCode: "eu", rateToUSD: 1.08 },
];

const ALL_CURRENCIES =
  Array.isArray(TOOL_CURRENCIES) && TOOL_CURRENCIES.length > 0
    ? TOOL_CURRENCIES
    : FALLBACK_CURRENCIES;

// Shared display-currency utilities. Other pages can import these helpers
// and receive the selected currency from Dashboard as a prop.
export const DISPLAY_CURRENCY_STORAGE_KEY = "cardnext_display_currency";

export function convertFromNGN(amountInNGN, currency = ALL_CURRENCIES[0]) {
  const amount = Number(amountInNGN);
  if (!Number.isFinite(amount)) return 0;
  if (!currency || currency.currency === "NGN") return amount;

  const baseRate = Number(ALL_CURRENCIES.find((item) => item.currency === "NGN")?.rateToUSD) || 1 / 1500;
  const targetRate = Number(currency.rateToUSD);
  if (!Number.isFinite(targetRate) || targetRate <= 0) return amount;

  const converted = (amount * baseRate) / targetRate;
  return Number.isFinite(converted) ? converted : amount;
}

export function formatDisplayCurrency(amountInNGN, currency = ALL_CURRENCIES[0], options = {}) {
  const converted = convertFromNGN(amountInNGN, currency);
  const formatted = converted.toLocaleString(undefined, {
    minimumFractionDigits: options.minimumFractionDigits ?? 2,
    maximumFractionDigits: options.maximumFractionDigits ?? 2,
  });
  return `${currency?.symbol || "₦"}${formatted}`;
}

// USD-denominated balances and asset prices use the same shared currency rates.
export function convertFromUSD(amountInUSD, currency = ALL_CURRENCIES[0]) {
  const amount = Number(amountInUSD);
  const targetRate = Number(currency?.rateToUSD);
  if (!Number.isFinite(amount)) return 0;
  if (!Number.isFinite(targetRate) || targetRate <= 0) return amount;
  const converted = amount / targetRate;
  return Number.isFinite(converted) ? converted : amount;
}

export function convertToUSD(amount, currency = ALL_CURRENCIES[0]) {
  const value = Number(amount);
  const sourceRate = Number(currency?.rateToUSD);
  if (!Number.isFinite(value)) return 0;
  if (!Number.isFinite(sourceRate) || sourceRate <= 0) return value;
  const converted = value * sourceRate;
  return Number.isFinite(converted) ? converted : value;
}

export function formatDisplayCurrencyFromUSD(
  amountInUSD,
  currency = ALL_CURRENCIES[0],
  options = {}
) {
  const converted = convertFromUSD(amountInUSD, currency);
  const formatted = converted.toLocaleString(undefined, {
    minimumFractionDigits: options.minimumFractionDigits ?? 2,
    maximumFractionDigits: options.maximumFractionDigits ?? 2,
  });
  return `${currency?.symbol || "₦"}${formatted}`;
}

export function getDisplayCurrency() {
  if (typeof window === "undefined") return ALL_CURRENCIES[0];
  try {
    const saved = window.localStorage.getItem(DISPLAY_CURRENCY_STORAGE_KEY);
    return ALL_CURRENCIES.find((item) => item.currency === saved) || ALL_CURRENCIES[0];
  } catch {
    return ALL_CURRENCIES[0];
  }
}

const NAV_ITEMS = [
  { key: "Dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "Wallet & Cards", label: "Wallet & Cards", icon: Wallet },
  { key: "Global eSIMs", label: "Global eSIMs", icon: Smartphone },
  { key: "Bills & Utilities", label: "Bills & Utilities", icon: ReceiptText },
  { key: "Gift Cards", label: "Gift Cards", icon: Gift },
  { key: "Sell Gift Cards", label: "Sell Gift Cards", icon: Gift },
  { key: "Crypto & RWA", label: "Crypto & RWA", icon: Bitcoin },
  { key: "Tools", label: "Tools", icon: Wrench },
  { key: "Travel & Flights", label: "Travel & Flights", icon: Plane },
  { key: "Settings", label: "Settings", icon: Settings },
  { key: "Help & Support", label: "Help & Support", icon: HelpCircle },
];

const VALID_PAGES = new Set([
  ...NAV_ITEMS.map((item) => item.key),
  "Auth",
  "CardGod",
  "AdminLogin",
  "AdminDashboard",
]);

const PAGE_ICONS = NAV_ITEMS.reduce((acc, item) => {
  acc[item.key] = item.icon;
  return acc;
}, {});

const RAIN_DROPS = [
  { left: "8%", delay: "0.0s", duration: "1.15s", height: "14px", opacity: 0.42 },
  { left: "17%", delay: "0.45s", duration: "1.35s", height: "18px", opacity: 0.32 },
  { left: "26%", delay: "0.2s", duration: "1.05s", height: "12px", opacity: 0.48 },
  { left: "36%", delay: "0.7s", duration: "1.28s", height: "16px", opacity: 0.35 },
  { left: "46%", delay: "0.15s", duration: "1.1s", height: "15px", opacity: 0.44 },
  { left: "56%", delay: "0.6s", duration: "1.4s", height: "18px", opacity: 0.3 },
  { left: "65%", delay: "0.35s", duration: "1.18s", height: "14px", opacity: 0.45 },
  { left: "74%", delay: "0.8s", duration: "1.25s", height: "16px", opacity: 0.34 },
  { left: "83%", delay: "0.25s", duration: "1.12s", height: "13px", opacity: 0.46 },
  { left: "92%", delay: "0.55s", duration: "1.32s", height: "17px", opacity: 0.32 },
];

function CardNextBrandLogo({ size = 34 }) {
  return (
    <img
      src={cardNextLogo}
      alt="CardNext"
      className="mobile-brand-logo"
      style={{ width: `${size * 4.3}px`, height: `${size}px` }}
    />
  );
}

function toSlug(value = "") {
  return String(value)
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function resolvePageFromSlug(slugValue = "") {
  const clean = String(slugValue || "").trim().toLowerCase();
  if (!clean) return null;
  if (clean === CARDGOD_URL_SLUG.toLowerCase() || clean === "cardgod") {
    return "CardGod";
  }
  if (clean === SIGNUP_URL_SLUG.toLowerCase() || clean === "sign-up" || clean === "auth") {
    return "Auth";
  }
  if (clean === "admin" || clean === "adminlogin" || clean === "admin-login") {
    return "AdminLogin";
  }
  if (clean === "admindashboard" || clean === "admin-dashboard" || clean === "admin-console") {
    return "AdminDashboard";
  }
  if (clean === "dashboard") {
    return "Dashboard";
  }
  if (clean === "sell-gift-cards" || clean === "gift-cards-sell" || clean === "giftcardsell") {
    return "Sell Gift Cards";
  }
  for (const item of NAV_ITEMS) {
    if (toSlug(item.key) === clean) {
      return item.key;
    }
  }
  return null;
}

function readStoredAvatar() {
  try {
    const direct = localStorage.getItem(USER_AVATAR_STORAGE_KEY);
    if (direct && direct !== "null" && direct !== "undefined") {
      return String(direct);
    }
  } catch {}
  return "";
}

function resolveUserAvatar(userObj = null) {
  if (userObj && typeof userObj === "object") {
    if (userObj.avatarUrl) return String(userObj.avatarUrl);
    if (userObj.avatar_url) return String(userObj.avatar_url);
  }
  return readStoredAvatar();
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw || raw === "null" || raw === "undefined") return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.id && !parsed.email && !parsed.name && !parsed.fullName) return null;
    const avatar = resolveUserAvatar(parsed);
    return avatar ? { ...parsed, avatarUrl: avatar } : parsed;
  } catch {
    return null;
  }
}

function readSessionToken() {
  try {
    const token = localStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
    if (!token || token === "null" || token === "undefined") return "";
    return String(token);
  } catch {
    return "";
  }
}

function readAdminToken() {
  try {
    const token = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    if (!token || token === "null" || token === "undefined") return "";
    return String(token);
  } catch {
    return "";
  }
}

function clearAdminToken() {
  try {
    localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {}
}

function markSessionRegistered(userObj = null, token = "") {
  const now = Date.now();
  try {
    localStorage.setItem(SESSION_ACTIVE_STORAGE_KEY, "true");
    localStorage.setItem(LAST_SIGNED_IN_STORAGE_KEY, String(now));
    sessionStorage.setItem(SESSION_ACTIVE_STORAGE_KEY, "true");
    sessionStorage.setItem(LAST_SIGNED_IN_STORAGE_KEY, String(now));
    if (userObj && typeof userObj === "object") {
      const mergedUser = { ...userObj };
      const avatar = resolveUserAvatar(mergedUser);
      if (avatar) {
        mergedUser.avatarUrl = avatar;
        localStorage.setItem(USER_AVATAR_STORAGE_KEY, avatar);
      }
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(mergedUser));
    }
    if (token) {
      localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, String(token));
    }
  } catch {}
}

function hasRegisteredSession() {
  try {
    const activeFlag =
      localStorage.getItem(SESSION_ACTIVE_STORAGE_KEY) === "true" ||
      sessionStorage.getItem(SESSION_ACTIVE_STORAGE_KEY) === "true";
    const localTs = Number(localStorage.getItem(LAST_SIGNED_IN_STORAGE_KEY) || 0);
    const sessionTs = Number(sessionStorage.getItem(LAST_SIGNED_IN_STORAGE_KEY) || 0);
    const latestTs = Math.max(localTs, sessionTs);
    const withinWindow = latestTs > 0 && Date.now() - latestTs <= RECENT_SESSION_WINDOW_MS;

    if (activeFlag || withinWindow) {
      return true;
    }
  } catch {}
  return Boolean(readStoredUser() || readSessionToken());
}

function isSharedSignupLink() {
  if (typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams(window.location.search || "");
    const queryFlag = (
      params.get("signup") ||
      params.get("auth") ||
      params.get("page") ||
      params.get("view") ||
      ""
    ).toLowerCase();

    if (
      queryFlag === "1" ||
      queryFlag === "true" ||
      queryFlag === "signup" ||
      queryFlag === "sign-up" ||
      queryFlag === "auth"
    ) {
      return true;
    }

    const hashClean = String(window.location.hash || "")
      .replace(/^#\/?/, "")
      .toLowerCase();
    if (
      hashClean === "signup" ||
      hashClean === "sign-up" ||
      hashClean === "auth" ||
      hashClean.includes("signup=1") ||
      hashClean.includes("page=auth")
    ) {
      return true;
    }

    const segments = String(window.location.pathname || "")
      .split("/")
      .filter(Boolean)
      .map((s) => s.toLowerCase());
    const lastSeg = segments[segments.length - 1] || "";
    if (lastSeg === "signup" || lastSeg === "sign-up" || lastSeg === "auth") {
      return true;
    }
  } catch {}
  return false;
}

function pageFromLocation() {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search || "");
    const rawParam = params.get("page") || params.get("view") || "";
    if (rawParam) {
      if (VALID_PAGES.has(rawParam)) return rawParam;
      const byParamSlug = resolvePageFromSlug(rawParam);
      if (byParamSlug) return byParamSlug;
    }

    const segments = String(window.location.pathname || "")
      .split("/")
      .filter(Boolean);
    const lastRaw = segments[segments.length - 1] || "";
    if (lastRaw) {
      const fromPath = resolvePageFromSlug(lastRaw);
      if (fromPath) return fromPath;
    }

    const hashSegments = String(window.location.hash || "")
      .replace(/^#\/?/, "")
      .split("?")[0]
      .split("/")
      .filter(Boolean);
    const lastHash = hashSegments[hashSegments.length - 1] || "";
    if (lastHash) {
      const fromHash = resolvePageFromSlug(lastHash);
      if (fromHash) return fromHash;
    }
  } catch {}
  return null;
}

function getPageSlug(page) {
  if (page === "CardGod") return `/${CARDGOD_URL_SLUG}`;
  if (page === "Auth") return `/${SIGNUP_URL_SLUG}`;
  if (page === "AdminLogin") return "/admin";
  if (page === "AdminDashboard") return "/admin-dashboard";
  if (page === "Dashboard") return "/";
  const slug = toSlug(page || "Dashboard");
  return `/${slug || "dashboard"}`;
}

function buildTargetUrl(page) {
  if (typeof window === "undefined") return "/";
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("signup");
    url.searchParams.delete("auth");
    url.searchParams.delete("page");
    url.searchParams.delete("view");
    url.pathname = getPageSlug(page);
    url.hash = "";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return getPageSlug(page);
  }
}

function readPersistedPage() {
  try {
    const saved = localStorage.getItem(ACTIVE_PAGE_STORAGE_KEY);
    if (saved && VALID_PAGES.has(saved)) {
      return saved;
    }
  } catch {}
  return null;
}

function persistPage(page) {
  if (!VALID_PAGES.has(page)) return;
  try {
    localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, page);
    sessionStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, page);
  } catch {}
}

function resolveInitialPage() {
  if (isSharedSignupLink()) {
    persistPage("Auth");
    return "Auth";
  }

  const locPage = pageFromLocation();
  if (locPage && VALID_PAGES.has(locPage)) {
    persistPage(locPage);
    return locPage;
  }

  const savedPage = readPersistedPage();
  if (savedPage && VALID_PAGES.has(savedPage) && savedPage !== "Auth") {
    return savedPage;
  }

  const defaultLanding = hasRegisteredSession() ? "Dashboard" : "CardGod";
  persistPage(defaultLanding);
  return defaultLanding;
}

class DashboardErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || "Unexpected rendering error occurred.",
    };
  }

  componentDidCatch(error, info) {
    console.error("Dashboard render error:", error, info);
  }

  handleReset = () => {
    const locPage = pageFromLocation();
    const persisted = readPersistedPage();
    const fallbackPage =
      (locPage && VALID_PAGES.has(locPage) ? locPage : null) ||
      (persisted && persisted !== "Auth" ? persisted : null) ||
      (hasRegisteredSession() ? "Dashboard" : "CardGod");
    try {
      persistPage(fallbackPage);
      if (typeof window !== "undefined" && window.history) {
        window.history.replaceState(
          { ...(window.history.state || {}), page: fallbackPage },
          "",
          buildTargetUrl(fallbackPage)
        );
      }
    } catch {}
    this.setState({ hasError: false, message: "" });
    if (typeof this.props.onResetPage === "function") {
      this.props.onResetPage(fallbackPage);
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            background: "#f7f6f3",
            fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          }}
        >
          <div
            style={{
              maxWidth: "440px",
              width: "100%",
              background: "#fff",
              border: "1px solid #e9e7e2",
              borderRadius: "18px",
              padding: "26px 28px",
              boxShadow: "0 14px 34px rgba(37, 30, 22, 0.08)",
            }}
          >
            <div
              style={{
                fontSize: "9.5px",
                fontWeight: 800,
                letterSpacing: "1px",
                color: "#8c522b",
                textTransform: "uppercase",
              }}
            >
              CARDNEXT RECOVERY
            </div>
            <h2 style={{ margin: "7px 0 8px", fontSize: "20px", fontWeight: 800, color: "#713b17" }}>
              Something interrupted this view
            </h2>
            <p style={{ margin: "0 0 18px", fontSize: "12px", color: "#6b7280", lineHeight: 1.55 }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              style={{
                height: "42px",
                padding: "0 18px",
                borderRadius: "10px",
                border: 0,
                background: "#713b17",
                color: "#fff",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Reset View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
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
    const extraGb = order.iccid ? (topupBonusByIccid[order.iccid] || 0) : 0;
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
      iccid: order.iccid || "",
    };
  });
}

function readInitialWalletCache() {
  try {
    const raw = localStorage.getItem(WALLET_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function clearAllSessionAndCaches() {
  try {
    localStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(USER_AVATAR_STORAGE_KEY);
    localStorage.removeItem("cardnext_user_name");
    localStorage.removeItem("cardnext_user_email");
    localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    localStorage.removeItem(WALLET_CACHE_KEY);
    localStorage.removeItem(LAST_SIGNED_IN_STORAGE_KEY);
    localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, "CardGod");
    sessionStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY);
    sessionStorage.removeItem(LAST_SIGNED_IN_STORAGE_KEY);
    sessionStorage.removeItem(ACTIVE_PAGE_STORAGE_KEY);
    sessionStorage.removeItem(MARKET_SESSION_CACHE_KEY);
  } catch {}
}

async function readJsonIfOk(response) {
  if (!response || !response.ok) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function formatNotificationTime(rawDate) {
  if (!rawDate) return "Just now";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return parsed.toLocaleDateString();
}

function MobileGiftCardSubNav({ activePage, setActivePage }) {
  const isGiftActive = activePage === "Gift Cards" || activePage === "Sell Gift Cards";
  if (!isGiftActive) return null;

  return (
    <div className="mobile-gc-subnav mobile-only" role="tablist" aria-label="Gift card mode">
      <button
        type="button"
        role="tab"
        aria-selected={activePage === "Gift Cards"}
        className={`mobile-gc-subtab ${activePage === "Gift Cards" ? "active" : ""}`}
        onClick={() => setActivePage("Gift Cards")}
      >
        <ShoppingBag size={12} />
        <span>Buy Gift Cards</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activePage === "Sell Gift Cards"}
        className={`mobile-gc-subtab ${activePage === "Sell Gift Cards" ? "active" : ""}`}
        onClick={() => setActivePage("Sell Gift Cards")}
      >
        <Coins size={12} />
        <span>Sell Gift Cards</span>
      </button>
    </div>
  );
}

function UserAvatarBadge({ src, initials, alt, className = "avatar-button" }) {
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    setImgBroken(false);
  }, [src]);

  if (src && !imgBroken) {
    return (
      <span className={`${className} has-photo`}>
        <img
          src={src}
          alt={alt || initials || "User avatar"}
          onError={() => setImgBroken(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", borderRadius: "50%" }}
        />
      </span>
    );
  }

  return <span className={className}>{initials}</span>;
}

function Header({
  activePage,
  onAddMoney,
  onSendMoney,
  currentUser,
  isSignedIn,
  isVerifiedAdmin,
  walletBalance,
  setActivePage,
  mobileOpen,
  onToggleMobileNav,
  onSignOut,
  onRequireAuth,
  mobileNavToastLabel,
  notifications,
  unreadCount,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileNotifDropdownExpanded, setMobileNotifDropdownExpanded] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const headerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setNotificationsOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
        setMobileNotifDropdownExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const PageBadgeIcon = PAGE_ICONS[activePage] || LayoutDashboard;
  const userName = isSignedIn
    ? (currentUser?.name || currentUser?.fullName || "User")
    : "Guest";
  const userAvatar = isSignedIn ? resolveUserAvatar(currentUser) : "";
  const userInitials = isSignedIn
    ? (userName
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "U")
    : "GP";
  const safeBalance = isSignedIn && Number.isFinite(Number(walletBalance)) ? Number(walletBalance) : 0;
  const notifList = Array.isArray(notifications) ? notifications : [];
  const safeUnread = isSignedIn && Number.isFinite(Number(unreadCount)) ? Number(unreadCount) : 0;
  const hasUnreadAlert = isSignedIn && (safeUnread > 0 || notifList.length > 0);
  const isDashboardHome = activePage === "Dashboard";

  return (
    <header className="top-header" ref={headerRef}>
      <div className="header-inner-wrap">
        <div className="header-left-cluster">
          <button
            type="button"
            className={`mobile-nav-arrow-btn mobile-only ${mobileOpen ? "is-open" : ""}`}
            onClick={onToggleMobileNav}
            aria-label={mobileOpen ? "Hide navigation bar" : "Show navigation bar"}
            aria-expanded={mobileOpen}
            title={mobileOpen ? "Hide navigation bar" : "Show navigation bar"}
          >
            {mobileOpen ? (
              <ArrowLeft size={16} strokeWidth={2.15} className="naked-glow-arrow" />
            ) : (
              <ArrowRight size={16} strokeWidth={2.15} className="naked-glow-arrow" />
            )}
          </button>

          {isDashboardHome ? (
            <div className="mobile-brand-header mobile-only">
              <CardNextBrandLogo size={32} />
            </div>
          ) : (
            <div className="header-title-block mobile-only">
              <span className="sleek-page-icon" aria-label={activePage} title={activePage}>
                <PageBadgeIcon size={18} strokeWidth={2.05} />
              </span>
              <span className="mobile-page-title-text">{activePage}</span>
            </div>
          )}

          <div className="header-title-block desktop-only">
            <span className="sleek-page-icon" aria-label={activePage} title={activePage}>
              <PageBadgeIcon size={19} strokeWidth={2.05} />
            </span>
          </div>

          {mobileNavToastLabel && (
            <span className="mobile-nav-label-pill mobile-only" role="status">
              {mobileNavToastLabel}
            </span>
          )}
        </div>

        <div className="header-right-cluster">
          <div className="header-wallet-badge desktop-only" onClick={() => setActivePage("Wallet & Cards")} title="View Wallet">
            <Wallet size={14} />
            <span className="tabular-nums">
              ₦{safeBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <button type="button" className="header-primary desktop-only" onClick={onAddMoney}>
            <Plus size={16} /> <span>Add money</span>
          </button>

          <button type="button" className="header-secondary desktop-only" onClick={onSendMoney}>
            <Send size={14} /> <span>Send</span>
          </button>

          {!isSignedIn && (
            <button type="button" className="header-primary desktop-only" onClick={onRequireAuth}>
              <span>Sign in</span>
            </button>
          )}

          <div className="header-popover-wrap desktop-only">
            <button
              type="button"
              className={`icon-button ${notificationsOpen ? "active" : ""} ${hasUnreadAlert ? "is-ringing" : ""}`}
              aria-label={`Notifications${safeUnread > 0 ? ` (${safeUnread} unread)` : ""}`}
              onClick={() => {
                setNotificationsOpen((v) => !v);
                setProfileOpen(false);
              }}
            >
              <Bell size={18} className={hasUnreadAlert ? "bell-ring-icon" : ""} />
              {safeUnread > 0 && <span className="notification-dot" />}
            </button>
            {notificationsOpen && (
              <div className="header-popover notifications-popover">
                <div className="notif-popover-header">
                  <div>
                    <strong>Notifications</strong>
                    {safeUnread > 0 && <span className="notif-unread-badge">{safeUnread} new</span>}
                  </div>
                  {isSignedIn && (safeUnread > 0 || notifList.length > 0) && (
                    <button
                      type="button"
                      className="notif-mark-all-btn"
                      onClick={() => {
                        if (typeof onMarkAllNotificationsRead === "function") {
                          onMarkAllNotificationsRead();
                        }
                      }}
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {!isSignedIn ? (
                  <p>Sign in to receive live wallet and transaction alerts.</p>
                ) : notifList.length === 0 ? (
                  <p>You’re all caught up with your wallet activity.</p>
                ) : (
                  <div className="notif-list no-scrollbar">
                    {notifList.slice(0, 8).map((item, idx) => {
                      const isRead = Boolean(item.is_read ?? item.isRead);
                      const notifId = item.id ?? idx;
                      return (
                        <button
                          type="button"
                          key={notifId}
                          className={`notif-item-btn ${isRead ? "is-read" : "is-unread"}`}
                          onClick={() => {
                            if (typeof onMarkNotificationRead === "function") {
                              onMarkNotificationRead(item);
                            }
                            if (item.action_page && VALID_PAGES.has(item.action_page)) {
                              setActivePage(item.action_page);
                              setNotificationsOpen(false);
                            }
                          }}
                        >
                          <div className="notif-item-top">
                            <span className="notif-item-title">{item.title || "Update"}</span>
                            <span className="notif-item-time">{formatNotificationTime(item.created_at || item.createdAt)}</span>
                          </div>
                          <span className="notif-item-msg">{item.message || ""}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="header-popover-wrap desktop-only">
            <button
              type="button"
              className="account-pill-button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotificationsOpen(false);
              }}
              aria-label="Account menu"
              aria-expanded={profileOpen}
            >
              <UserAvatarBadge src={userAvatar} initials={userInitials} alt={userName} />
              <span className="account-name">{isSignedIn ? userName.split(" ")[0] : "Guest"}</span>
              <ChevronDown size={14} />
            </button>
            {profileOpen && (
              <div className="header-popover account-popover">
                <strong>{isSignedIn ? userName : "Guest Preview"}</strong>
                <p>{isSignedIn ? (currentUser?.email || "user@cardnext.io") : "Sign in to save balances & execute orders"}</p>
                {isSignedIn ? (
                  <>
                    {isVerifiedAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          setActivePage("AdminDashboard");
                        }}
                      >
                        <ShieldCheck size={13} />
                        <span>Admin Console</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActivePage("Settings");
                        setProfileOpen(false);
                      }}
                    >
                      Settings
                    </button>
                    <button
                      type="button"
                      className="popover-signout-btn"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut();
                      }}
                    >
                      <LogOut size={13} />
                      <span>Sign out</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onRequireAuth();
                    }}
                  >
                    Sign in / Sign up
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mobile-actions-dropdown-wrap mobile-only">
            <button
              type="button"
              className={`mobile-bell-trigger ${mobileMenuOpen ? "active" : ""} ${hasUnreadAlert ? "is-ringing" : ""}`}
              onClick={() => {
                setMobileMenuOpen((v) => {
                  const next = !v;
                  if (next) setMobileNotifDropdownExpanded(true);
                  return next;
                });
              }}
              aria-label="Notifications and quick menu"
              aria-expanded={mobileMenuOpen}
            >
              <Bell size={16} className={hasUnreadAlert ? "bell-ring-icon" : ""} />
              {hasUnreadAlert && <span className="mobile-menu-alert-dot" />}
            </button>

            {mobileMenuOpen && (
              <div className="mobile-actions-popover">
                <div
                  className="mobile-popover-wallet-info"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActivePage("Wallet & Cards");
                  }}
                >
                  <span className="mobile-popover-label">
                    <Wallet size={13} /> Wallet Balance
                  </span>
                  <strong className="tabular-nums">
                    ₦{safeBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </strong>
                </div>
                <button
                  type="button"
                  className="mobile-popover-action-item"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onAddMoney();
                  }}
                >
                  <Plus size={15} /> Add Money
                </button>
                <button
                  type="button"
                  className="mobile-popover-action-item"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSendMoney();
                  }}
                >
                  <Send size={14} /> Send Money
                </button>
                <div className="mobile-popover-notif-header">
                  <span className="mobile-popover-notif-title">
                    <Bell size={14} className={hasUnreadAlert ? "bell-ring-icon" : ""} /> Notifications
                  </span>
                  {isSignedIn && (safeUnread > 0 || notifList.length > 0) && (
                    <button
                      type="button"
                      className="mobile-popover-mark-all"
                      onClick={() => {
                        if (typeof onMarkAllNotificationsRead === "function") {
                          onMarkAllNotificationsRead();
                        }
                        setMobileNotifDropdownExpanded(false);
                      }}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {isSignedIn && notifList.length > 0 && (
                  <div className="mobile-notif-dropdown-box">
                    <button
                      type="button"
                      className="mobile-notif-dropdown-toggle"
                      aria-expanded={mobileNotifDropdownExpanded}
                      onClick={() => setMobileNotifDropdownExpanded((prev) => !prev)}
                    >
                      <span>
                        {mobileNotifDropdownExpanded
                          ? "Hide alerts"
                          : `Show alerts (${notifList.length})`}
                      </span>
                      <ChevronDown
                        size={12}
                        className={`notif-chevron ${mobileNotifDropdownExpanded ? "is-rotated" : ""}`}
                      />
                    </button>
                    {mobileNotifDropdownExpanded && (
                      <div className="mobile-notif-preview-list no-scrollbar">
                        {notifList.slice(0, 4).map((item, idx) => (
                          <div
                            key={item.id ?? idx}
                            className="mobile-notif-mini"
                            onClick={() => {
                              if (typeof onMarkNotificationRead === "function") {
                                onMarkNotificationRead(item);
                              }
                              setMobileMenuOpen(false);
                              setMobileNotifDropdownExpanded(false);
                              if (item.action_page && VALID_PAGES.has(item.action_page)) {
                                setActivePage(item.action_page);
                              }
                            }}
                          >
                            <strong>{item.title || "Update"}</strong>
                            <span>{item.message || ""}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className="mobile-popover-divider" />
                <div className="mobile-popover-user-row">
                  <UserAvatarBadge src={userAvatar} initials={userInitials} alt={userName} />
                  <div className="mobile-user-details">
                    <strong>{isSignedIn ? userName : "Guest Preview"}</strong>
                    <span>{isSignedIn ? (currentUser?.email || "user@cardnext.io") : "Preview mode"}</span>
                  </div>
                </div>
                {isSignedIn ? (
                  <>
                    {isVerifiedAdmin && (
                      <button
                        type="button"
                        className="mobile-popover-settings-btn"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setActivePage("AdminDashboard");
                        }}
                      >
                        <ShieldCheck size={14} /> Admin Console
                      </button>
                    )}
                    <button
                      type="button"
                      className="mobile-popover-settings-btn"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setActivePage("Settings");
                      }}
                    >
                      <Settings size={14} /> Account Settings
                    </button>
                    <button
                      type="button"
                      className="mobile-popover-signout-btn"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onSignOut();
                      }}
                    >
                      <LogOut size={14} /> Sign out
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="mobile-popover-settings-btn"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onRequireAuth();
                    }}
                  >
                    Sign in / Sign up
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

function GuestAuthPromptModal({ actionLabel, onSignIn, close }) {
  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      role="presentation"
    >
      <section className="modal coming-soon-modal" role="dialog" aria-modal="true" aria-labelledby="guest-auth-title">
        <button type="button" className="modal-close" aria-label="Close modal" onClick={close}>
          <X size={18} />
        </button>
        <div className="coming-soon-icon-badge">
          <Lock size={24} />
        </div>
        <span className="modal-kicker">ACCOUNT REQUIRED</span>
        <h2 id="guest-auth-title">Sign in to continue</h2>
        <p>
          You’re browsing CardNext in guest preview mode. Sign in or create an account to use{" "}
          <strong>{actionLabel || "transactions and account actions"}</strong>.
        </p>
        <div className="notify-form">
          <button
            type="button"
            className="modal-submit"
            onClick={() => {
              close();
              onSignIn();
            }}
          >
            Sign in / Sign up <ArrowRight size={15} />
          </button>
        </div>
        <button type="button" className="text-button" style={{ marginTop: "14px" }} onClick={close}>
          Continue browsing preview
        </button>
      </section>
    </div>
  );
}

function AddMoneyModal({
  userId,
  currentUser,
  walletBalance,
  onWalletSynced,
  onNavigatePage,
  close,
}) {
  const cached = readInitialWalletCache();
  const cachedBal = cached?.balanceData || {};
  const fallbackHolderName = currentUser?.name || currentUser?.fullName || "Account Holder";

  const [mode, setMode] = useState("menu"); // "menu" | "bank"
  const [accountNumber, setAccountNumber] = useState(() => cachedBal.accountNumber || "");
  const [accountName, setAccountName] = useState(() => cachedBal.accountName || fallbackHolderName);
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [fundedSuccessAmt, setFundedSuccessAmt] = useState(null);

  const prevBalanceRef = useRef(
    Number.isFinite(Number(walletBalance)) ? Number(walletBalance) : Number(cachedBal.walletBalance || 0)
  );
  const accountNameRef = useRef(accountName);
  accountNameRef.current = accountName;
  const provisioningRef = useRef(false);
  const closeTimerRef = useRef(null);
  const successAutoCloseRef = useRef(null);
  const fundingSettledRef = useRef(false);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (successAutoCloseRef.current) clearTimeout(successAutoCloseRef.current);
    };
  }, []);

  const handleSleekClose = useCallback(() => {
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    if (successAutoCloseRef.current) clearTimeout(successAutoCloseRef.current);
    closeTimerRef.current = setTimeout(() => {
      setMode("menu");
      setFundedSuccessAmt(null);
      fundingSettledRef.current = false;
      close();
    }, 200);
  }, [close]);

  const handleSelectTargetPage = useCallback(
    (targetPage) => {
      setIsClosing(true);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (successAutoCloseRef.current) clearTimeout(successAutoCloseRef.current);
      closeTimerRef.current = setTimeout(() => {
        setMode("menu");
        setFundedSuccessAmt(null);
        fundingSettledRef.current = false;
        close();
        if (typeof onNavigatePage === "function") {
          onNavigatePage(targetPage);
        }
      }, 150);
    },
    [close, onNavigatePage]
  );

  const handleCopyAccount = async () => {
    if (!accountNumber) return;
    try {
      await navigator.clipboard.writeText(accountNumber);
    } catch {}
    setCopiedAcc(true);
    setTimeout(() => setCopiedAcc(false), 2000);
  };

  useEffect(() => {
    if (mode !== "bank" || !userId) return;
    let active = true;
    fundingSettledRef.current = false;

    const provisionQuietly = async (baseBalData = {}) => {
      if (provisioningRef.current) return;
      provisioningRef.current = true;
      try {
        const res = await fetch(`${API_BASE_URL}/wallet/virtual-account`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: Number(userId) }),
        });
        const data = await readJsonIfOk(res);
        if (active && data?.success && data.accountNumber) {
          const resolvedName = data.accountName || baseBalData.accountName || accountNameRef.current;
          setAccountNumber(data.accountNumber);
          if (data.accountName) setAccountName(data.accountName);

          const nextBal = {
            ...baseBalData,
            accountNumber: data.accountNumber,
            accountName: resolvedName,
          };
          const prevCache = readInitialWalletCache() || {};
          try {
            localStorage.setItem(
              WALLET_CACHE_KEY,
              JSON.stringify({
                ...prevCache,
                balanceData: nextBal,
                updatedAt: Date.now(),
              })
            );
          } catch {}
          window.dispatchEvent(
            new CustomEvent(WALLET_UPDATED_EVENT, {
              detail: {
                balanceData: nextBal,
                transactions: Array.isArray(prevCache.transactions) ? prevCache.transactions : undefined,
                walletBalance: Number(nextBal.walletBalance || prevBalanceRef.current || 0),
              },
            })
          );
        }
      } catch (err) {
        console.error("Quiet virtual account error:", err);
      } finally {
        provisioningRef.current = false;
      }
    };

    const fundingStartedAt = Date.now();
    let lastTsqFallbackAt = 0;
    let checkInFlight = false;

    const syncAndCheckBalance = async () => {
      if (fundingSettledRef.current || checkInFlight) return;
      checkInFlight = true;
      try {
        // The Kuda webhook credits the wallet; this modal only has to notice it.
        // TSQ is a fallback: first after 20s with no credit, then at most every 30s.
        const nowTs = Date.now();
        if (nowTs - fundingStartedAt >= 20000 && nowTs - lastTsqFallbackAt >= 30000) {
          lastTsqFallbackAt = nowTs;
          try {
            await fetch(`${API_BASE_URL}/wallet/sync-dva`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: Number(userId) }),
            });
          } catch {}
        }

        const balRes = await fetch(`${API_BASE_URL}/wallet/balance/${encodeURIComponent(userId)}`);
        const balData = await readJsonIfOk(balRes);
        if (!active || !balData?.success || fundingSettledRef.current) return;

        if (balData.accountNumber) {
          setAccountNumber(balData.accountNumber);
        }
        if (balData.accountName) {
          setAccountName(balData.accountName);
        }

        const nextBalNum = Number(balData.walletBalance ?? balData.balance ?? 0);
        const prevBalNum = Number(prevBalanceRef.current || 0);

        if (Number.isFinite(nextBalNum)) {
          const delta = nextBalNum - prevBalNum;
          prevBalanceRef.current = nextBalNum;

          let nextTxs = Array.isArray(readInitialWalletCache()?.transactions)
            ? readInitialWalletCache().transactions
            : [];

          if (delta > 0.01) {
            fundingSettledRef.current = true;
            try {
              const txRes = await fetch(
                `${API_BASE_URL}/wallet/transactions/${encodeURIComponent(userId)}`
              );
              const txData = await readJsonIfOk(txRes);
              if (txData?.success && Array.isArray(txData.transactions)) {
                nextTxs = txData.transactions;
              }
            } catch {}
          }

          const prevCache = readInitialWalletCache() || {};
          const mergedBalData = {
            ...(prevCache.balanceData || {}),
            ...balData,
            walletBalance: nextBalNum,
            netWorthUSD: nextBalNum / 1500,
            liquidity: `₦${nextBalNum.toLocaleString()}`,
          };

          try {
            localStorage.setItem(
              WALLET_CACHE_KEY,
              JSON.stringify({
                ...prevCache,
                balanceData: mergedBalData,
                transactions: nextTxs,
                updatedAt: Date.now(),
              })
            );
          } catch {}

          if (typeof onWalletSynced === "function") {
            onWalletSynced(nextBalNum, nextTxs);
          }

          window.dispatchEvent(
            new CustomEvent(WALLET_UPDATED_EVENT, {
              detail: {
                balanceData: mergedBalData,
                transactions: nextTxs,
                walletBalance: nextBalNum,
              },
            })
          );

          if (delta > 0.01) {
            setFundedSuccessAmt(delta);
            if (successAutoCloseRef.current) clearTimeout(successAutoCloseRef.current);
            successAutoCloseRef.current = setTimeout(() => {
              handleSleekClose();
            }, 950);
            return;
          }
        }

        if (!balData.accountNumber) {
          await provisionQuietly(balData);
        }
      } catch (err) {
        console.error("Fund wallet sync error:", err);
      } finally {
        checkInFlight = false;
      }
    };

    syncAndCheckBalance();
    const interval = setInterval(syncAndCheckBalance, 1500);

    // Instant path: the server pushes an event the moment the credit commits.
    let fundingStream = null;
    try {
      if (typeof EventSource !== "undefined") {
        fundingStream = new EventSource(
          `${API_BASE_URL}/wallet/stream/${encodeURIComponent(userId)}`
        );
        fundingStream.addEventListener("wallet", () => {
          syncAndCheckBalance();
        });
      }
    } catch {}

    return () => {
      active = false;
      clearInterval(interval);
      if (fundingStream) fundingStream.close();
    };
  }, [mode, userId, onWalletSynced, handleSleekClose]);

  const isBankActive = mode === "bank";

  return (
    <div
      className={`modal-overlay ${isClosing ? "closing" : ""}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleSleekClose();
      }}
      role="presentation"
    >
      <section
        className={`modal add-money-modal ${isBankActive ? "green-glow-pane" : ""} ${
          fundedSuccessAmt !== null ? "funded-celebrate" : ""
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fund-wallet-title"
      >
        <div className="modal-header" style={{ marginBottom: "14px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "8px", minWidth: 0 }}>
            {isBankActive && fundedSuccessAmt === null && (
              <button
                type="button"
                className="add-money-back-btn"
                aria-label="Back to funding methods"
                onClick={() => setMode("menu")}
              >
                <ArrowLeft size={15} />
              </button>
            )}
            <div>
              <span className={`modal-kicker ${isBankActive ? "green-kicker" : ""}`}>
                {isBankActive ? "LIVE TRANSFER DETECTOR" : "ADD MONEY"}
              </span>
              <h2 id="fund-wallet-title">
                {fundedSuccessAmt !== null
                  ? "Money Received!"
                  : isBankActive
                    ? "Bank Transfer"
                    : "Choose funding method"}
              </h2>
              <p>
                {fundedSuccessAmt !== null
                  ? "Your wallet and dashboard balance have been updated"
                  : isBankActive
                    ? "Send to your dedicated account below — auto-closes on credit"
                    : "Fund via bank transfer, crypto, or gift card"}
              </p>
            </div>
          </div>
          <button type="button" className="modal-close" aria-label="Close modal" onClick={handleSleekClose}>
            <X size={18} />
          </button>
        </div>

        {mode === "menu" ? (
          <div className="add-money-options-list">
            <button
              type="button"
              className="add-money-option-card"
              onClick={() => setMode("bank")}
            >
              <span className="add-money-option-icon bank">
                <Landmark size={17} />
              </span>
              <span className="add-money-option-copy">
                <strong>Bank Transfer</strong>
                <small>{accountNumber ? `Kuda · ${accountNumber}` : "Instant dedicated account deposit"}</small>
              </span>
              <ArrowRight size={15} className="add-money-option-arrow" />
            </button>

            <button
              type="button"
              className="add-money-option-card"
              onClick={() => handleSelectTargetPage("Crypto & RWA")}
            >
              <span className="add-money-option-icon crypto">
                <Bitcoin size={17} />
              </span>
              <span className="add-money-option-copy">
                <strong>Add Money via Crypto</strong>
                <small>Deposit BTC, ETH, USDT &amp; digital assets</small>
              </span>
              <ArrowRight size={15} className="add-money-option-arrow" />
            </button>

            <button
              type="button"
              className="add-money-option-card"
              onClick={() => handleSelectTargetPage("Sell Gift Cards")}
            >
              <span className="add-money-option-icon gift">
                <Gift size={17} />
              </span>
              <span className="add-money-option-copy">
                <strong>Add Money via Gift Card</strong>
                <small>Trade gift cards directly into your wallet</small>
              </span>
              <ArrowRight size={15} className="add-money-option-arrow" />
            </button>
          </div>
        ) : fundedSuccessAmt !== null ? (
          <div className="fund-success-banner">
            <div className="fund-success-ring">
              <Check size={26} strokeWidth={3} />
            </div>
            <span className="fund-success-label">CREDITED TO WALLET</span>
            <strong className="fund-success-amount tabular-nums">
              +₦{Number(fundedSuccessAmt).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </strong>
            <span className="fund-success-closing">Closing window...</span>
          </div>
        ) : (
          <div className="fund-modal-body green-rain-stage">
            <div className="green-rain-layer" aria-hidden="true">
              {RAIN_DROPS.map((drop, i) => (
                <span
                  key={i}
                  className="green-rain-drop"
                  style={{
                    left: drop.left,
                    animationDelay: drop.delay,
                    animationDuration: drop.duration,
                    height: drop.height,
                    opacity: drop.opacity,
                  }}
                />
              ))}
            </div>

            <div className="fund-account-box green-glow-account-box">
              <span className="fund-account-kicker green-kicker">DEDICATED ACCOUNT NUMBER</span>
              <strong className="fund-account-number">{accountNumber || "Provisioning..."}</strong>
              <span className="fund-account-meta">
                Kuda Bank · {accountName || fallbackHolderName}
              </span>
            </div>

            <button
              type="button"
              className="modal-submit green-glow-btn"
              onClick={handleCopyAccount}
              disabled={!accountNumber}
            >
              <Copy size={15} /> {copiedAcc ? "Copied Account Number!" : "Copy Account Number"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function SendMoneyModal({
  userId,
  walletBalance,
  onTransferCompleted,
  close,
}) {
  const beneficiaryStorageKey = `cardnext_saved_beneficiaries_${userId || "guest"}`;

  const [isClosing, setIsClosing] = useState(false);
  const [transferSuccessState, setTransferSuccessState] = useState(false);
  const [transferReceiptDetails, setTransferReceiptDetails] = useState(null);
  const [banks, setBanks] = useState([]);
  const [filteredBanks, setFilteredBanks] = useState([]);
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBank, setSelectedBank] = useState(null);
  const [isBankDropdownOpen, setIsBankDropdownOpen] = useState(false);
  const bankDropdownRef = useRef(null);
  const closeTimerRef = useRef(null);

  const [transferForm, setTransferForm] = useState({
    accountNumber: "",
    amount: "",
    narration: "",
  });
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [verifyingName, setVerifyingName] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [transferSuccess, setTransferSuccess] = useState("");

  const [savedBeneficiaries, setSavedBeneficiaries] = useState(() => {
    if (!userId) return [];
    try {
      const raw =
        localStorage.getItem(`cardnext_saved_beneficiaries_${userId}`) ||
        localStorage.getItem("cardnext_saved_beneficiaries");
      if (raw) {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleSleekClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setIsClosing(false);
      setTransferSuccessState(false);
      setTransferReceiptDetails(null);
      setTransferSuccess("");
      setTransferForm({ accountNumber: "", amount: "", narration: "" });
      setSelectedBank(null);
      setBeneficiaryName("");
      setTransferError("");
      close();
    }, 220);
  }, [close, isClosing]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (bankDropdownRef.current && !bankDropdownRef.current.contains(event.target)) {
        setIsBankDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    let active = true;
    try {
      const cachedBanks = localStorage.getItem("cardnext_banks_cache");
      if (cachedBanks) {
        const parsed = JSON.parse(cachedBanks);
        if (Array.isArray(parsed) && parsed.length > 0 && active) {
          setBanks(parsed);
          setFilteredBanks(parsed);
        }
      }
    } catch {}

    fetch(`${API_BASE_URL}/wallet/banks`)
      .then((res) => readJsonIfOk(res))
      .then((data) => {
        if (!active || !data?.success) return;
        const list =
          data.banks ||
          data.data?.Banks ||
          data.data?.banks ||
          data.data ||
          [];
        if (Array.isArray(list) && list.length > 0) {
          const formatted = list
            .map((b) => ({
              bankName:
                b.bankName ||
                b.BankName ||
                b.name ||
                b.bank_name ||
                b.Bank ||
                "Unknown Bank",
              bankCode:
                b.bankCode ||
                b.BankCode ||
                b.code ||
                b.bank_code ||
                b.Code ||
                "",
            }))
            .filter((b) => b.bankCode);
          setBanks(formatted);
          setFilteredBanks(formatted);
          try {
            localStorage.setItem("cardnext_banks_cache", JSON.stringify(formatted));
          } catch {}
        }
      })
      .catch((err) => {
        console.error("Failed to load banks:", err);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleBankSearch = (query) => {
    setBankSearch(query);
    if (!query.trim()) {
      setFilteredBanks(banks);
    } else {
      const filtered = banks.filter((b) =>
        (b.bankName || "").toLowerCase().includes(query.toLowerCase())
      );
      setFilteredBanks(filtered);
    }
  };

  const verifyAccount = async (accNum, bCode) => {
    setVerifyingName(true);
    setTransferError("");
    setBeneficiaryName("");

    try {
      const res = await fetch(`${API_BASE_URL}/wallet/name-enquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber: accNum, bankCode: bCode }),
      });
      const data = await readJsonIfOk(res);
      if (data?.success) {
        const name =
          data.beneficiaryName ||
          data.data?.beneficiaryName ||
          data.data?.accountName ||
          data.data?.AccountName ||
          data.data?.name;
        if (name) {
          setBeneficiaryName(name);
        } else {
          setTransferError("Could not verify account name.");
        }
      } else {
        setTransferError(data?.message || "Account verification failed.");
      }
    } catch {
      setTransferError("Network error while verifying account.");
    } finally {
      setVerifyingName(false);
    }
  };

  const selectBank = (bank) => {
    if (selectedBank?.bankCode !== bank.bankCode) {
      setBeneficiaryName("");
    }
    setSelectedBank(bank);
    setIsBankDropdownOpen(false);
    setBankSearch("");
    setFilteredBanks(banks);

    if (transferForm.accountNumber.length === 10) {
      verifyAccount(transferForm.accountNumber, bank.bankCode);
    }
  };

  const handleAccountNumberChange = async (rawAccNum) => {
    const accNum = rawAccNum.replace(/\D/g, "").slice(0, 10);
    setTransferForm((prev) => ({ ...prev, accountNumber: accNum }));
    setBeneficiaryName("");
    setTransferError("");

    if (accNum.length === 10) {
      const matchedBen = savedBeneficiaries.find(
        (b) =>
          b.accountNumber === accNum &&
          (!selectedBank || b.bank?.bankCode === selectedBank.bankCode)
      );

      if (matchedBen) {
        setSelectedBank(matchedBen.bank);
        setBeneficiaryName(matchedBen.beneficiaryName);
        return;
      }

      if (selectedBank) {
        verifyAccount(accNum, selectedBank.bankCode);
      }
    }
  };

  const saveBeneficiaryToList = (accNum, bName, bankObj) => {
    if (!userId || !accNum || !bName || !bankObj) return;
    const existing = savedBeneficiaries.filter(
      (b) => !(b.accountNumber === accNum && b.bank?.bankCode === bankObj.bankCode)
    );
    const updated = [
      {
        accountNumber: accNum,
        beneficiaryName: bName,
        bank: bankObj,
        lastUsed: Date.now(),
      },
      ...existing,
    ].slice(0, 6);
    setSavedBeneficiaries(updated);
    try {
      localStorage.setItem(beneficiaryStorageKey, JSON.stringify(updated));
    } catch {}
  };

  const removeSavedBeneficiary = (e, accNum, bankCode) => {
    e.stopPropagation();
    const updated = savedBeneficiaries.filter(
      (b) => !(b.accountNumber === accNum && b.bank?.bankCode === bankCode)
    );
    setSavedBeneficiaries(updated);
    try {
      localStorage.setItem(beneficiaryStorageKey, JSON.stringify(updated));
    } catch {}
  };

  const handleQuickSelectBeneficiary = (ben) => {
    setSelectedBank(ben.bank);
    setTransferForm((prev) => ({ ...prev, accountNumber: ben.accountNumber }));
    setBeneficiaryName(ben.beneficiaryName);
    setTransferError("");
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    setTransferError("");
    setTransferSuccess("");

    const transferAmt = Number(transferForm.amount);
    if (!transferForm.accountNumber || !selectedBank || !transferAmt || transferAmt <= 0) {
      setTransferError("Pick a bank, account number, and amount.");
      return;
    }

    if (transferAmt > Number(walletBalance || 0)) {
      setTransferError("Not enough balance.");
      return;
    }

    setTransferring(true);
    try {
      const res = await fetch(`${API_BASE_URL}/wallet/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: Number(userId),
          beneficiaryAccount: transferForm.accountNumber,
          beneficiaryBankCode: selectedBank.bankCode,
          amountInNaira: transferAmt,
          beneficiaryName: beneficiaryName || "Verified Recipient",
          narration: transferForm.narration || "CardNext Payout",
        }),
      });
      const data = await readJsonIfOk(res);

      if (data?.success) {
        const resolvedRecipient = beneficiaryName || "Verified Recipient";
        saveBeneficiaryToList(transferForm.accountNumber, resolvedRecipient, selectedBank);

        const txReference = data.requestRef || `tf_${Date.now()}`;
        const createdAt = new Date().toISOString();
        const optimisticTx = {
          id: txReference,
          reference: txReference,
          type: "transfer",
          title: `Transfer to ${resolvedRecipient}`,
          narration: transferForm.narration || "CardNext Payout",
          amount: transferAmt,
          currency: "₦",
          status: "success",
          created_at: createdAt,
        };

        const nextNumericBal =
          typeof data.newBalance === "number"
            ? Number(data.newBalance)
            : Math.max(0, Number(walletBalance || 0) - transferAmt);

        setTransferReceiptDetails({
          amount: transferAmt,
          recipientName: resolvedRecipient,
          bankName: selectedBank.bankName,
          accountNumber: transferForm.accountNumber,
          narration: transferForm.narration || "CardNext Payout",
          reference: txReference,
          date: createdAt,
          txRecord: optimisticTx,
        });
        setTransferSuccess(`₦${transferAmt.toLocaleString()} sent to ${resolvedRecipient}.`);
        setTransferSuccessState(true);

        if (typeof onTransferCompleted === "function") {
          onTransferCompleted(nextNumericBal, optimisticTx);
        }
      } else {
        setTransferError(data?.message || "Transfer failed.");
      }
    } catch {
      setTransferError("Network error during transfer.");
    } finally {
      setTransferring(false);
    }
  };

  return (
    <div
      className={`modal-overlay ${isClosing ? "closing" : ""}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleSleekClose();
      }}
      role="presentation"
    >
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="send-money-title">
        {transferSuccessState && transferReceiptDetails ? (
          <div className="send-confirmation-pane">
            <div className="send-confirm-top-bar">
              <div className="send-confirm-badge">
                <CheckCircle2 size={13} />
                <span>Sent</span>
              </div>
              <button type="button" className="modal-close" aria-label="Close modal" onClick={handleSleekClose}>
                <X size={18} />
              </button>
            </div>

            <div className="send-confirm-ring">
              <Check size={30} strokeWidth={3} />
            </div>

            <h2 className="send-confirm-title">Transfer Sent</h2>
            <p className="send-confirm-sub">
              {transferSuccess} <strong style={{ color: "#111827" }}>{transferReceiptDetails.recipientName}</strong>
            </p>

            <div className="send-confirm-amount-box">
              <span>AMOUNT SENT</span>
              <strong>
                ₦{Number(transferReceiptDetails.amount).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </strong>
            </div>

            <div className="send-confirm-details">
              <div>
                <span>Recipient</span>
                <strong>{transferReceiptDetails.recipientName}</strong>
              </div>
              <div>
                <span>Bank</span>
                <strong>{transferReceiptDetails.bankName}</strong>
              </div>
              <div>
                <span>Account</span>
                <strong style={{ fontFamily: "monospace" }}>{transferReceiptDetails.accountNumber}</strong>
              </div>
              <div>
                <span>Reference</span>
                <strong style={{ fontFamily: "monospace", fontSize: "10.5px" }}>
                  {transferReceiptDetails.reference}
                </strong>
              </div>
            </div>

            <div className="send-confirm-actions">
              <button
                type="button"
                className="balance-button"
                style={{ flex: 1 }}
                onClick={() => {
                  const txObj = transferReceiptDetails.txRecord;
                  handleSleekClose();
                  if (txObj && typeof onTransferCompleted === "function") {
                    setTimeout(() => onTransferCompleted(null, txObj, true), 240);
                  }
                }}
              >
                <FileText size={14} /> Receipt
              </button>
              <button type="button" className="modal-submit" style={{ flex: 1 }} onClick={handleSleekClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="modal-header">
              <div>
                <span className="modal-kicker">BANK TRANSFER</span>
                <h2 id="send-money-title">Send Money</h2>
                <p>Select a bank, enter a 10-digit account number, and send</p>
              </div>
              <button type="button" className="modal-close" aria-label="Close modal" onClick={handleSleekClose}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="send-form-stack">
              {savedBeneficiaries.length > 0 && (
                <div className="send-ben-section">
                  <span className="send-ben-label">Saved Beneficiaries</span>
                  <div className="send-ben-chips no-scrollbar">
                    {savedBeneficiaries.map((ben, idx) => {
                      const isSelected =
                        transferForm.accountNumber === ben.accountNumber &&
                        selectedBank?.bankCode === ben.bank?.bankCode;
                      return (
                        <div
                          key={`${ben.accountNumber}-${ben.bank?.bankCode || idx}-${idx}`}
                          onClick={() => handleQuickSelectBeneficiary(ben)}
                          className={`send-ben-chip ${isSelected ? "active" : ""}`}
                        >
                          <UserCheck size={12} style={{ color: "#059669" }} />
                          <span>{String(ben.beneficiaryName || "Recipient").split(" ")[0]}</span>
                          <span
                            className="send-ben-remove"
                            onClick={(e) =>
                              removeSavedBeneficiary(e, ben.accountNumber, ben.bank?.bankCode)
                            }
                          >
                            <X size={10} />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="send-field-group" style={{ position: "relative" }} ref={bankDropdownRef}>
                <label className="send-field-label">Bank</label>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setIsBankDropdownOpen((v) => !v)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setIsBankDropdownOpen((v) => !v);
                    }
                  }}
                  className={`send-select-trigger ${isBankDropdownOpen ? "open" : ""}`}
                >
                  <span style={{ color: selectedBank ? "#111827" : "#9ca3af", fontWeight: selectedBank ? 750 : 500 }}>
                    {selectedBank ? selectedBank.bankName : "Choose bank"}
                  </span>
                  <ChevronDown size={15} className={`tx-chevron-icon ${isBankDropdownOpen ? "is-rotated" : ""}`} />
                </div>

                {isBankDropdownOpen && (
                  <div className="send-bank-menu">
                    <div className="send-bank-search">
                      <Search size={14} style={{ color: "#713b17", flexShrink: 0 }} />
                      <input
                        type="text"
                        placeholder="Search bank name"
                        value={bankSearch}
                        onChange={(e) => handleBankSearch(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <div className="send-bank-list no-scrollbar">
                      {filteredBanks.length === 0 ? (
                        <div className="send-bank-empty">No banks found</div>
                      ) : (
                        filteredBanks.map((b, i) => {
                          const isBankSelected = selectedBank?.bankCode === b.bankCode;
                          return (
                            <div
                              key={`${b.bankCode}-${i}`}
                              onClick={() => selectBank(b)}
                              className={`send-bank-option ${isBankSelected ? "selected" : ""}`}
                            >
                              <span>{b.bankName}</span>
                              {isBankSelected && <Check size={13} strokeWidth={2.6} />}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="send-field-group">
                <label className="send-field-label">Account Number</label>
                <input
                  type="text"
                  maxLength="10"
                  placeholder="10-digit account number"
                  className="send-input"
                  value={transferForm.accountNumber}
                  onChange={(e) => handleAccountNumberChange(e.target.value)}
                  required
                />
              </div>

              {verifyingName && (
                <div className="send-status-row">
                  <RefreshCcw size={13} className="spin-icon" />
                  <span>Verifying account name...</span>
                </div>
              )}

              {beneficiaryName && (
                <div className="send-beneficiary-verified">
                  <Check size={14} />
                  <span>{beneficiaryName}</span>
                </div>
              )}

              <div className="send-field-group">
                <div className="send-label-row">
                  <label className="send-field-label">Amount (₦)</label>
                  <span className="send-bal-hint tabular-nums">
                    Bal: ₦{Number(walletBalance || 0).toLocaleString()}
                  </span>
                </div>
                <input
                  type="number"
                  min="1"
                  step="any"
                  placeholder="0.00"
                  className="send-input"
                  value={transferForm.amount}
                  onChange={(e) =>
                    setTransferForm((prev) => ({ ...prev, amount: e.target.value }))
                  }
                  required
                />
                <div className="send-quick-amounts">
                  {[5000, 10000, 25000, 50000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className="send-amt-chip"
                      onClick={() =>
                        setTransferForm((prev) => ({ ...prev, amount: String(amt) }))
                      }
                    >
                      ₦{amt.toLocaleString()}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="send-amt-max"
                    onClick={() =>
                      setTransferForm((prev) => ({
                        ...prev,
                        amount: String(walletBalance || 0),
                      }))
                    }
                  >
                    Max
                  </button>
                </div>
              </div>

              <div className="send-field-group">
                <label className="send-field-label">Narration (Optional)</label>
                <input
                  type="text"
                  placeholder="What is this for?"
                  className="send-input"
                  value={transferForm.narration}
                  onChange={(e) =>
                    setTransferForm((prev) => ({ ...prev, narration: e.target.value }))
                  }
                />
              </div>

              {transferError && (
                <div className="send-error-banner">
                  <ShieldAlert size={15} />
                  <span>{transferError}</span>
                </div>
              )}

              <button
                type="submit"
                className="modal-submit"
                disabled={transferring || !beneficiaryName}
              >
                {transferring ? "Sending..." : "Send Money"}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

function ComingSoonModal({ featureName, close }) {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      role="presentation"
    >
      <section className="modal coming-soon-modal" role="dialog" aria-modal="true">
        <button type="button" className="modal-close" aria-label="Close modal" onClick={close}>
          <X size={18} />
        </button>
        <div className="coming-soon-icon-badge">
          <Clock size={26} />
        </div>
        <span className="modal-kicker">CARDNEXT EXCLUSIVE</span>
        <h2>{featureName} is Coming Soon</h2>
        <p>
          We’re putting the final polish on our live GDS airline booking engine to bring you instant PNR confirmations and
          seamless fares.
        </p>
        {!subscribed ? (
          <div className="notify-form">
            <input
              type="email"
              placeholder="Enter your email for early access"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button
              type="button"
              className="modal-submit"
              onClick={() => {
                if (email) setSubscribed(true);
              }}
              disabled={!email}
            >
              Notify me at launch <ArrowRight size={15} />
            </button>
          </div>
        ) : (
          <div className="success-notify-box">
            <Check size={18} />
            <span>
              You're on the VIP waitlist! We'll notify you as soon as {featureName} goes live.
            </span>
          </div>
        )}
        <button type="button" className="text-button" style={{ marginTop: "14px" }} onClick={close}>
          Back to dashboard
        </button>
      </section>
    </div>
  );
}

function TransactionDetailModal({ transaction, close }) {
  if (!transaction) return null;
  const safeTxAmount = Number.isFinite(Number(transaction.amount)) ? Number(transaction.amount) : 0;
  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      role="presentation"
    >
      <section className="modal" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <span className="modal-kicker">TRANSACTION RECEIPT</span>
            <h2>{transaction.title || transaction.narration || "Wallet Transaction"}</h2>
            <p>
              {transaction.created_at ? new Date(transaction.created_at).toLocaleString() : (transaction.date || "Recent")} ·{" "}
              {transaction.type || transaction.tag || "Activity"}
            </p>
          </div>
          <button type="button" className="modal-close" aria-label="Close modal" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="tx-receipt-card">
          <div className="tx-receipt-row">
            <span>Amount</span>
            <strong className={`transaction-amount tabular-nums ${transaction.type || ""}`} style={{ fontSize: "15px" }}>
              {transaction.currency || "₦"}
              {safeTxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
          </div>
          <div className="tx-receipt-row">
            <span>Type</span>
            <span
              style={{
                textTransform: "uppercase",
                fontSize: "11px",
                fontWeight: "700",
                color: transaction.type === "credit" || transaction.type === "deposit" ? "#139768" : "#df5c57",
              }}
            >
              {transaction.type || "Transaction"}
            </span>
          </div>
          <div className="tx-receipt-row">
            <span>Reference</span>
            <span style={{ fontSize: "11px", fontFamily: "monospace", color: "#3d1f10" }}>
              {transaction.reference || transaction.id || "N/A"}
            </span>
          </div>
          <div className="tx-receipt-row">
            <span>Status</span>
            <span style={{ fontSize: "11px", fontWeight: "700", color: "#139768" }}>
              {transaction.status ? String(transaction.status).toUpperCase() : "SUCCESSFUL"}
            </span>
          </div>
        </div>
        <button type="button" className="modal-submit" onClick={close}>
          Done
        </button>
      </section>
    </div>
  );
}

function CurrencyIcon({ currency, size = 22 }) {
  const c = currency || ALL_CURRENCIES[0];
  const code = (c.flagCode || "ng").toLowerCase();
  const [sourceIndex, setSourceIndex] = useState(0);
  const sources = [
    `https://cdn.jsdelivr.net/gh/HatScripts/circle-flags/flags/${code}.svg`,
    `https://flagcdn.com/w80/${code}.png`,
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
          border: "1px solid rgba(113, 59, 23, 0.16)",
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
        border: "1px solid rgba(0,0,0,0.08)",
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

function CoinsIcon({ symbol, size = 28 }) {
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
          flexShrink: 0,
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
        border: "1px solid #eee",
      }}
    >
      <img
        src={iconUrl}
        alt={upperSym}
        onError={() => setImgError(true)}
        style={{ width: `${Math.round(size * 0.72)}px`, height: `${Math.round(size * 0.72)}px`, objectFit: "contain" }}
      />
    </div>
  );
}

function BalanceCard({
  balanceVisible,
  setBalanceVisible,
  walletBalance,
  cryptoBalance,
  cryptoRates,
  setActivePage,
  globalCurrency,
  setGlobalCurrency,
  isSignedIn,
  onAddMoney,
  onSendMoney,
}) {
  const safeWallet = isSignedIn && Number.isFinite(Number(walletBalance)) ? Number(walletBalance) : 0;
  const safeCrypto = isSignedIn && Number.isFinite(Number(cryptoBalance)) ? Number(cryptoBalance) : 0;
  const combinedNGN = safeWallet + safeCrypto;
  const activeCurrency = globalCurrency || ALL_CURRENCIES[0];

  const [currencyDropdownOpen, setCurrencyDropdownOpen] = useState(false);
  const [walletPaneOpen, setWalletPaneOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setCurrencyDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fmt = (val) => formatDisplayCurrency(val, activeCurrency);

  const cryptoSharePct = combinedNGN > 0 ? Math.min(100, Math.max(0, (safeCrypto / combinedNGN) * 100)) : 0;
  const walletSharePct = combinedNGN > 0 ? Math.max(0, 100 - cryptoSharePct) : 100;

  const topAssets =
    Array.isArray(cryptoRates) && cryptoRates.length > 0
      ? cryptoRates.slice(0, 3)
      : [
          { symbol: "BTC", name: "Bitcoin" },
          { symbol: "ETH", name: "Ethereum" },
          { symbol: "USDT", name: "Tether" },
        ];

  return (
    <section className={`balance-card luxury-vault-card ${currencyDropdownOpen ? "dropdown-active" : ""}`}>
      <div className="balance-card-top">
        <div className="vault-title-stack">
          <span className="vault-pill-tag">
            <i className="vault-pulse-dot" /> Wallet Balance
          </span>
        </div>

        <div className="vault-top-actions">
          <button
            type="button"
            className="balance-eye-btn"
            onClick={() => setBalanceVisible((v) => !v)}
            aria-label={balanceVisible ? "Hide balance" : "Show balance"}
          >
            {balanceVisible ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>

          <div className="balance-currency-switcher-wrap" ref={dropdownRef}>
            <button
              type="button"
              className="balance-currency-trigger"
              aria-expanded={currencyDropdownOpen}
              onClick={() => setCurrencyDropdownOpen((v) => !v)}
              aria-label="Select display currency"
            >
              <CurrencyIcon currency={activeCurrency} size={16} />
              <span>{activeCurrency.currency}</span>
              <ChevronDown size={12} />
            </button>

            {currencyDropdownOpen && (
              <div className="balance-currency-popover" role="listbox" aria-label="Available currencies">
                <span className="popover-title">Display Currency</span>
                <div className="popover-list no-scrollbar">
                  {ALL_CURRENCIES.map((c) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={activeCurrency.currency === c.currency}
                      key={c.currency}
                      className={`popover-item ${activeCurrency.currency === c.currency ? "active" : ""}`}
                      onClick={() => {
                        setGlobalCurrency(c);
                        setCurrencyDropdownOpen(false);
                      }}
                    >
                      <CurrencyIcon currency={c} size={18} />
                      <div className="popover-item-text">
                        <strong>{c.currency}</strong>
                        <small>{c.name}</small>
                      </div>
                      <span className="popover-symbol">{c.symbol}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="vault-hero-row">
        <div className="vault-hero-amount-wrap">
          <h2 className="tabular-nums textured-balance-num">
            {balanceVisible ? fmt(safeWallet) : `${activeCurrency.symbol || "₦"} ••••••••`}
          </h2>
          <div className="vault-portfolio-subline">
            <span className="vault-hero-eyebrow">Total Portfolio Value</span>
            <strong className="vault-portfolio-inline-val tabular-nums">
              {balanceVisible ? fmt(combinedNGN) : `${activeCurrency.symbol || "₦"} ••••••`}
            </strong>
          </div>
        </div>

        <div className="lean-meta-cluster">
          <span className="balance-change">
            <TrendingUp size={12} /> +8.4%
          </span>
        </div>
      </div>

      <div className="vault-cta-row">
        <button type="button" className="vault-add-btn" onClick={onAddMoney}>
          <ArrowDownLeft size={15} />
          <span>Add Money</span>
        </button>
        <button type="button" className="vault-send-btn" onClick={onSendMoney}>
          <Send size={14} />
          <span>Send</span>
        </button>
      </div>

      <div className="vault-ledger-grid">
        <button
          type="button"
          className="vault-ledger-cell wallet-ledger-trigger"
          onClick={() => setWalletPaneOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={walletPaneOpen}
        >
          <div className="vault-cell-top">
            <span className="vault-cell-icon cash">
              <Wallet size={13} />
            </span>
            <span className="vault-cell-label">Wallet Balance</span>
            <span className="vault-cell-pct tabular-nums">{walletSharePct.toFixed(0)}%</span>
          </div>
          <strong className="vault-cell-value tabular-nums">{balanceVisible ? fmt(safeWallet) : "••••••"}</strong>
          <small className="vault-cell-sub">{isSignedIn ? "Kuda · 7006572702" : "Sign in to sync wallet"}</small>
        </button>

        <div className="vault-crypto-cell" onClick={() => setActivePage("Crypto & RWA")}>
          <div className="vault-cell-top">
            <span className="vault-cell-icon crypto">
              <Bitcoin size={13} />
            </span>
            <span className="vault-cell-label">Crypto Vault</span>
            <span className="vault-cell-pct gold tabular-nums">{cryptoSharePct.toFixed(0)}%</span>
          </div>
          <strong className="vault-cell-value gold textured-sub-num tabular-nums">
            {balanceVisible ? fmt(safeCrypto) : "••••••"}
          </strong>
          <div className="vault-mini-assets">
            {topAssets.map((a) => (
              <span key={a.symbol} className="vault-asset-chip">
                <CoinsIcon symbol={a.symbol} size={12} />
                <span>{a.symbol}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {walletPaneOpen && (
        <div
          className="wallet-detail-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setWalletPaneOpen(false);
          }}
        >
          <section className="wallet-detail-pane" role="dialog" aria-modal="true" aria-labelledby="wallet-detail-title">
            <div className="wallet-detail-header">
              <div className="wallet-detail-heading">
                <span className="wallet-detail-icon"><Wallet size={19} /></span>
                <div>
                  <span className="wallet-detail-eyebrow">Your account</span>
                  <h3 id="wallet-detail-title">Wallet Balance</h3>
                </div>
              </div>
              <button type="button" className="wallet-detail-close" onClick={() => setWalletPaneOpen(false)} aria-label="Close wallet details">
                <X size={18} />
              </button>
            </div>

            <div className="wallet-detail-total">
              <span>Available balance</span>
              <strong className="tabular-nums">{balanceVisible ? fmt(safeWallet) : `${activeCurrency.symbol || "₦"} ••••••••`}</strong>
              <small>{isSignedIn ? "Ready to use from your wallet" : "Sign in to view your live wallet balance"}</small>
            </div>

            <div className="wallet-detail-account">
              <span className="wallet-detail-account-icon"><Landmark size={16} /></span>
              <div>
                <strong>{isSignedIn ? "Kuda Bank" : "Wallet account"}</strong>
                <small>{isSignedIn ? "Account number · 7006572702" : "Account details appear after sign in"}</small>
              </div>
              {isSignedIn && (
                <button type="button" className="wallet-detail-copy" onClick={() => navigator.clipboard?.writeText("7006572702")} aria-label="Copy account number">
                  <Copy size={15} />
                </button>
              )}
            </div>

            <div className="wallet-detail-actions">
              <button type="button" className="vault-add-btn" onClick={() => { setWalletPaneOpen(false); onAddMoney(); }}>
                <ArrowDownLeft size={15} /> Add Money
              </button>
              <button type="button" className="vault-send-btn" onClick={() => { setWalletPaneOpen(false); onSendMoney(); }}>
                <Send size={14} /> Send
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function QuickAccess({ setActivePage }) {
  const [showAllServices, setShowAllServices] = useState(false);

  const services = [
    { title: "Virtual Cards", icon: CreditCard, color: "green", page: "Wallet & Cards" },
    { title: "Crypto", icon: Bitcoin, color: "orange", page: "Crypto & RWA" },
    { title: "eSIM", icon: Smartphone, color: "blue", page: "Global eSIMs" },
    { title: "Pay Bills", icon: ReceiptText, color: "purple", page: "Bills & Utilities" },
    { title: "Airtime", icon: Zap, color: "orange", page: "Bills & Utilities" },
    { title: "Gift Cards", icon: Gift, color: "purple", page: "Gift Cards" },
    { title: "Settings", icon: Settings, color: "neutral", page: "Settings" },
    { title: "Help & Support", icon: HelpCircle, color: "neutral", page: "Help & Support" },
  ];

  // Keep Settings and Help & Support in the See All panel, not the main shortcuts.
  const quickServices = services.filter(({ title }) => !["Settings", "Help & Support"].includes(title));

  useEffect(() => {
    if (!showAllServices) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setShowAllServices(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showAllServices]);

  const openService = (page) => {
    setShowAllServices(false);
    setActivePage(page);
  };

  const renderService = ({ title, icon: Icon, color, page }) => (
    <button
      type="button"
      className="quick-card"
      key={title}
      onClick={() => openService(page)}
      aria-label={`Open ${title}`}
    >
      <span className={`quick-icon ${color}`}><Icon size={19} /></span>
      <span className="quick-card-label">{title}</span>
      <ArrowRight className="quick-arrow" size={14} />
    </button>
  );

  return (
    <section className="quick-section">
      <div className="section-heading quick-section-heading">
        <div>
          <h3>Quick Access</h3>
          <p>Jump straight into a service</p>
        </div>
        <button
          type="button"
          className="text-button quick-see-all-btn"
          onClick={() => setShowAllServices(true)}
          aria-haspopup="dialog"
          aria-expanded={showAllServices}
        >
          <span>See All</span>
          <ArrowRight size={13} />
        </button>
      </div>
      <div className="quick-grid">
        {quickServices.map(renderService)}
      </div>

      {showAllServices && createPortal(
        <div
          className="quick-services-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowAllServices(false);
          }}
        >
          <section
            className="quick-services-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-services-modal-title"
          >
            <div className="quick-services-modal-header">
              <div>
                <span className="quick-services-kicker">CARDNEXT</span>
                <h2 id="quick-services-modal-title">All Services</h2>
                <p>Choose a service to continue.</p>
              </div>
              <button
                type="button"
                className="quick-services-close"
                onClick={() => setShowAllServices(false)}
                aria-label="Close services"
              >
                <X size={18} />
              </button>
            </div>
            <div className="quick-services-modal-grid">
              {services.map(({ title, icon: Icon, color, page }) => (
                <button
                  type="button"
                  className="quick-services-modal-item"
                  key={title}
                  onClick={() => openService(page)}
                >
                  <span className={`quick-icon ${color}`}><Icon size={21} /></span>
                  <span>{title}</span>
                  <ArrowRight size={14} className="quick-services-modal-arrow" />
                </button>
              ))}
            </div>
          </section>
        </div>,
        document.body
      )}
    </section>
  );
}

function CreditCardIconFallback({ size = 19 }) {
  return <ShoppingBag size={size} />;
}

function RecentTransactions({ transactions, isSignedIn, onRequireAuth, onOpenAll }) {
  const [selectedTx, setSelectedTx] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const txArray = Array.isArray(transactions) ? transactions : [];
  const visibleTransactions = showAll ? txArray : txArray.slice(0, 4);

  const toggleDropdown = () => {
    setIsOpen((v) => {
      if (v) setShowAll(false);
      return !v;
    });
  };

  return (
    <>
      <section className={`card transactions-card ${isOpen ? "is-open" : ""}`}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Hide recent transactions" : "Show recent transactions"}
          className="section-heading transaction-heading"
          onClick={toggleDropdown}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleDropdown();
            }
          }}
        >
          <div className="tx-heading-left">
            <div className="tx-heading-title-row">
              <h3>Recent Transactions</h3>
            </div>
            <p>Your latest activities</p>
          </div>

          <div className="tx-heading-right">
            <span className="tx-count-pill tabular-nums">{txArray.length}</span>
            <span className="tx-dropdown-chip">
              <span>{isOpen ? "Hide" : "View"}</span>
              <ChevronDown size={14} className={`tx-chevron-icon ${isOpen ? "is-rotated" : ""}`} />
            </span>
          </div>
        </div>

        <div className={`tx-collapse ${isOpen ? "is-open" : ""}`}>
          <div className="tx-collapse-inner">
            <div className="transactions-list">
              {visibleTransactions.map((t, idx) => {
                let Icon = Zap;
                const tType = (t.type || "").toLowerCase();
                const tTag = (t.tag || "").toLowerCase();
                if (tType === "transfer" || tTag === "transfer") Icon = ArrowDownLeft;
                if (tTag === "travel") Icon = Plane;
                if (tTag === "crypto") Icon = Bitcoin;
                if (tTag === "esim") Icon = Smartphone;
                if (tType === "deposit" || tType === "credit") Icon = ArrowDownLeft;

                const isCredit = tType === "credit" || tType === "deposit";
                const safeAmount = Number.isFinite(Number(t.amount)) ? Number(t.amount) : 0;
                const formattedAmount = `₦${safeAmount.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`;
                const txDate = t.created_at ? new Date(t.created_at).toLocaleDateString() : (t.date || "Recent");
                const txTitle = t.title || (isCredit ? "Wallet Deposit" : "Wallet Debit");
                const txTag = t.tag || t.type || "Transaction";

                return (
                  <div
                    className="transaction tx-stagger-item"
                    key={t.id || idx}
                    style={{ transitionDelay: isOpen ? `${Math.min(idx * 35, 210)}ms` : "0ms" }}
                    onClick={() => setSelectedTx(t)}
                  >
                    <div className={`transaction-icon ${isCredit ? "credit" : "debit"}`}>
                      <Icon size={16} />
                    </div>
                    <div className="transaction-info">
                      <strong>{txTitle}</strong>
                      <span>
                        {txDate} <i>·</i> {txTag}
                      </span>
                    </div>
                    <strong className={`transaction-amount tabular-nums ${isCredit ? "credit" : "debit"}`}>
                      {isCredit ? "+" : "-"}
                      {formattedAmount}
                    </strong>
                    <button
                      type="button"
                      className="transaction-more"
                      aria-label={`More options for ${txTitle}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTx(t);
                      }}
                    >
                      <MoreHorizontal size={16} />
                    </button>
                  </div>
                );
              })}
              {visibleTransactions.length === 0 && (
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <ReceiptText size={20} />
                  </div>
                  <span>
                    {isSignedIn ? "No recent transactions yet" : "No recent transactions yet"}
                  </span>
                </div>
              )}
            </div>

            {txArray.length > 4 && (
              <button
                type="button"
                className="balance-button mobile-full-history-btn tx-expand-all-btn"
                onClick={() => setShowAll((prev) => !prev)}
              >
                {showAll ? "Show fewer transactions" : `Show all transactions (${txArray.length})`}
              </button>
            )}

            {!isSignedIn && typeof onRequireAuth === "function" && (
              <button
                type="button"
                className="balance-button mobile-full-history-btn tx-expand-all-btn"
                onClick={onRequireAuth}
              >
                Sign in to sync activity
              </button>
            )}

            {isSignedIn && txArray.length === 0 && typeof onOpenAll === "function" && (
              <button
                type="button"
                className="balance-button mobile-full-history-btn tx-expand-all-btn"
                onClick={onOpenAll}
              >
                Open Wallet Ledger
              </button>
            )}
          </div>
        </div>
      </section>
      {selectedTx && <TransactionDetailModal transaction={selectedTx} close={() => setSelectedTx(null)} />}
    </>
  );
}

export default function Dashboard() {
  const initialCache = readInitialWalletCache();
  const initialUser = readStoredUser();

  const [currentUser, setCurrentUser] = useState(initialUser);
  const [activePage, setActivePage] = useState(() => resolveInitialPage());
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);
  const [showAddMoney, setShowAddMoney] = useState(false);
  const [showSendMoney, setShowSendMoney] = useState(false);
  const [receiptModalTx, setReceiptModalTx] = useState(null);
  const [guestPromptAction, setGuestPromptAction] = useState(null);
  const [comingSoonFeature, setComingSoonFeature] = useState(null);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileNavToastLabel, setMobileNavToastLabel] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [globalCurrency, setGlobalCurrency] = useState(() => getDisplayCurrency());

  useEffect(() => {
    if (!globalCurrency?.currency) return;
    try {
      window.localStorage.setItem(DISPLAY_CURRENCY_STORAGE_KEY, globalCurrency.currency);
      window.dispatchEvent(new CustomEvent("cardnext:display-currency-changed", {
        detail: { currency: globalCurrency.currency },
      }));
    } catch {
      // Currency selection still works for the current session if storage is unavailable.
    }
  }, [globalCurrency]);

  // Keep Dashboard state aligned when another page or browser tab changes currency.
  useEffect(() => {
    const syncDisplayCurrency = (event) => {
      let currencyCode = event?.detail?.currency;
      if (!currencyCode) {
        try {
          currencyCode = window.localStorage.getItem(DISPLAY_CURRENCY_STORAGE_KEY);
        } catch {
          currencyCode = null;
        }
      }
      if (!currencyCode) return;

      const nextCurrency = ALL_CURRENCIES.find(
        (item) => item.currency === currencyCode
      );
      if (!nextCurrency) return;

      setGlobalCurrency((current) =>
        current?.currency === nextCurrency.currency ? current : nextCurrency
      );
    };

    window.addEventListener("cardnext:display-currency-changed", syncDisplayCurrency);
    window.addEventListener("storage", syncDisplayCurrency);
    return () => {
      window.removeEventListener("cardnext:display-currency-changed", syncDisplayCurrency);
      window.removeEventListener("storage", syncDisplayCurrency);
    };
  }, []);

  // One consistent currency contract for every page rendered by Dashboard.
  // New pages can receive these props without adding page-specific currency wiring.
  const sharedCurrencyProps = {
    globalCurrency,
    onGlobalCurrencyChange: setGlobalCurrency,
    convertFromNGN,
    formatDisplayCurrency,
    convertFromUSD,
    convertToUSD,
    formatDisplayCurrencyFromUSD,
  };

  const isPopstateRef = useRef(false);
  const mobileLabelTimeoutRef = useRef(null);
  const toastBannerTimeoutRef = useRef(null);
  const seenNotifIdsRef = useRef(new Set());
  const notifInitializedRef = useRef(false);
  const prevNotifUserIdRef = useRef(null);
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;

  const isSignedIn = Boolean(currentUser && (currentUser.id || currentUser.email));
  const hasAnyModalOrPaneOpen = Boolean(
    showAddMoney || showSendMoney || receiptModalTx || guestPromptAction || comingSoonFeature
  );

  const [walletBalance, setWalletBalance] = useState(() => {
    if (!initialUser) return 0;
    const cachedBal = initialCache?.balanceData?.walletBalance ?? initialCache?.walletBalance;
    return cachedBal !== undefined ? (parseFloat(cachedBal) || 0) : 0;
  });
  const [cryptoBalance, setCryptoBalance] = useState(() => {
    if (!initialUser) return 0;
    const cachedCrypto = initialCache?.balanceData?.cryptoBalance ?? initialCache?.balanceData?.crypto_balance ?? 0;
    return parseFloat(cachedCrypto) || 0;
  });
  const [transactions, setTransactions] = useState(() => {
    if (!initialUser) return [];
    return Array.isArray(initialCache?.transactions) ? initialCache.transactions : [];
  });
  const [activeEsims, setActiveEsims] = useState(() => {
    if (!initialUser) return [];
    return Array.isArray(initialCache?.activeEsims) ? initialCache.activeEsims : [];
  });
  const [cryptoRates, setCryptoRates] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [liveAlertToast, setLiveAlertToast] = useState(null);
  const [fundsArrival, setFundsArrival] = useState(null);
  const fundsArrivalTimeoutRef = useRef(null);
  const lastObservedWalletBalanceRef = useRef(null);
  const walletPollInFlightRef = useRef(false);

  const walletBalanceRef = useRef(walletBalance);
  walletBalanceRef.current = walletBalance;
  const transactionsRef = useRef(transactions);
  transactionsRef.current = transactions;

  const loggedInUserId = isSignedIn && currentUser?.id ? Number(currentUser.id) : null;
  const userEmail = isSignedIn ? (currentUser?.email || "") : "";

  useEffect(() => {
    if (prevNotifUserIdRef.current !== loggedInUserId) {
      prevNotifUserIdRef.current = loggedInUserId;
      notifInitializedRef.current = false;
      seenNotifIdsRef.current.clear();
    }
  }, [loggedInUserId]);

  useEffect(() => {
    let cancelled = false;
    const adminToken = readAdminToken();
    if (!adminToken) {
      setIsVerifiedAdmin(false);
      return;
    }

    fetch(`${API_BASE_URL}/admin/verify`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setIsVerifiedAdmin(Boolean(data?.authorized && data?.isAdmin));
        }
      })
      .catch(() => {
        if (!cancelled) setIsVerifiedAdmin(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser, activePage]);

  useEffect(() => {
    if (hasAnyModalOrPaneOpen) {
      setMobileOpen(false);
      setMobileNavToastLabel("");
    }
  }, [hasAnyModalOrPaneOpen]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const observer = new MutationObserver(() => {
      if (window.innerWidth > 900) return;
      const openPaneOrDialog = document.querySelector(
        '[role="dialog"], .modal-overlay, .drawer.is-open, .drawer.open, [class*="drawer"].open, [class*="drawer"].is-open, [class*="sheet"].open, [class*="sheet"].is-open'
      );
      if (openPaneOrDialog) {
        setMobileOpen(false);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "aria-hidden", "open"],
    });

    return () => observer.disconnect();
  }, []);

  const syncUserFromStorage = useCallback((detail = null) => {
    const stored = readStoredUser();
    const avatarFromDetail =
      detail && typeof detail.avatarUrl === "string"
        ? detail.avatarUrl
        : resolveUserAvatar(stored);
    const nameFromDetail =
      detail && typeof detail.fullName === "string" ? detail.fullName : undefined;

    if (!stored && !nameFromDetail && avatarFromDetail === undefined) {
      currentUserRef.current = null;
      setCurrentUser(null);
      return;
    }

    const baseUser = stored || currentUserRef.current || {};
    const nextUser = {
      ...baseUser,
      ...(nameFromDetail !== undefined ? { fullName: nameFromDetail, name: nameFromDetail } : {}),
      ...(avatarFromDetail !== undefined
        ? { avatarUrl: avatarFromDetail, avatar_url: avatarFromDetail }
        : {}),
    };

    currentUserRef.current = nextUser;
    setCurrentUser(nextUser);
  }, []);

  const triggerLiveAlertToast = useCallback((notifItem) => {
    if (!notifItem) return;
    setLiveAlertToast({
      id: notifItem.id ?? Date.now(),
      title: notifItem.title || "New Notification",
      message: notifItem.message || "You have a new update on CardNext.",
      actionPage: notifItem.action_page || null,
    });
    if (toastBannerTimeoutRef.current) {
      clearTimeout(toastBannerTimeoutRef.current);
    }
    toastBannerTimeoutRef.current = setTimeout(() => {
      setLiveAlertToast(null);
    }, 4500);
  }, []);

  const fetchNotifications = useCallback(async (targetUserId, signal = undefined) => {
    const numericId = Number(targetUserId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setNotifications([]);
      setUnreadNotificationsCount(0);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/notifications/${encodeURIComponent(numericId)}`, { signal });
      if (!res.ok) return;
      const data = await readJsonIfOk(res);
      if (signal?.aborted || !data?.success) return;

      const rawList = Array.isArray(data.notifications) ? data.notifications : [];
      const unreadList = rawList.filter((n) => !(n.is_read ?? n.isRead));

      const currentIds = new Set(unreadList.map((n, i) => String(n.id ?? `idx-${i}`)));
      if (!notifInitializedRef.current) {
        notifInitializedRef.current = true;
        seenNotifIdsRef.current = currentIds;
      } else {
        const brandNew = unreadList.find((n, i) => !seenNotifIdsRef.current.has(String(n.id ?? `idx-${i}`)));
        seenNotifIdsRef.current = currentIds;
        if (brandNew) {
          triggerLiveAlertToast(brandNew);
        }
      }

      setNotifications(unreadList);
      const serverUnread = Number(data.unreadCount ?? data.unread_count);
      setUnreadNotificationsCount(
        Number.isFinite(serverUnread) && serverUnread >= 0 ? serverUnread : unreadList.length
      );
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error("Notifications fetch error:", err);
      }
    }
  }, [triggerLiveAlertToast]);

  const handleMarkNotificationRead = useCallback(async (notifItem) => {
    if (!notifItem || typeof notifItem !== "object") return;
    const notifId = notifItem.id;
    const alreadyRead = Boolean(notifItem.is_read ?? notifItem.isRead);

    setNotifications((prev) => prev.filter((item) => item.id !== notifId));
    if (!alreadyRead) {
      setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
    }

    if (notifId !== undefined && notifId !== null) {
      try {
        await fetch(`${API_BASE_URL}/notifications/${encodeURIComponent(notifId)}/read`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
        });
      } catch {}
    }
  }, []);

  const handleMarkAllNotificationsRead = useCallback(async () => {
    const activeUserId = currentUserRef.current?.id || readStoredUser()?.id;
    setNotifications([]);
    setUnreadNotificationsCount(0);
    setLiveAlertToast(null);
    seenNotifIdsRef.current.clear();

    if (activeUserId) {
      try {
        await fetch(`${API_BASE_URL}/notifications/read-all`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: Number(activeUserId) }),
        });
      } catch {}
    }
  }, []);

  const triggerMobileFunctionLabel = useCallback((labelText) => {
    if (!labelText) return;
    setMobileNavToastLabel(labelText);
    if (mobileLabelTimeoutRef.current) {
      clearTimeout(mobileLabelTimeoutRef.current);
    }
    mobileLabelTimeoutRef.current = setTimeout(() => {
      setMobileNavToastLabel("");
    }, 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (mobileLabelTimeoutRef.current) {
        clearTimeout(mobileLabelTimeoutRef.current);
      }
      if (toastBannerTimeoutRef.current) {
        clearTimeout(toastBannerTimeoutRef.current);
      }
    };
  }, []);

  const navigateSafe = useCallback((targetPage, options = {}) => {
    const { replace = false, fromPopstate = false } = options;
    setMobileOpen(false);
    setMobileNavToastLabel("");

    const persisted = readPersistedPage();
    const fallbackPage =
      (persisted && persisted !== "Auth" ? persisted : null) ||
      (hasRegisteredSession() ? "Dashboard" : "CardGod");
    const resolvedTarget = VALID_PAGES.has(targetPage) ? targetPage : fallbackPage;

    const previousPage = activePageRef.current;
    setActivePage(resolvedTarget);
    activePageRef.current = resolvedTarget;
    persistPage(resolvedTarget);

    if (typeof window === "undefined" || !window.history || fromPopstate) {
      return;
    }

    try {
      const targetUrl = buildTargetUrl(resolvedTarget);
      const nextHistoryState = { ...(window.history.state || {}), page: resolvedTarget };

      if (replace) {
        window.history.replaceState(nextHistoryState, "", targetUrl);
      } else if (previousPage !== resolvedTarget || window.history.state?.page !== resolvedTarget) {
        window.history.pushState(nextHistoryState, "", targetUrl);
      }
    } catch {}
  }, []);

  const handleGoToCardGod = useCallback(() => {
    setMobileOpen(false);
    setMobileNavToastLabel("");
    const activeUser = currentUserRef.current || readStoredUser();
    const token = readSessionToken();
    if (activeUser || token || hasRegisteredSession()) {
      markSessionRegistered(activeUser, token);
    }
    navigateSafe("CardGod");
  }, [navigateSafe]);

  const handleGoToAuth = useCallback(() => {
    setMobileOpen(false);
    setMobileNavToastLabel("");
    setGuestPromptAction(null);
    navigateSafe("Auth");
  }, [navigateSafe]);

  const handleGuestAction = useCallback((actionLabel = "this action") => {
    setMobileOpen(false);
    setGuestPromptAction(actionLabel || "this action");
  }, []);

  const handleAddMoneyClick = useCallback(() => {
    setMobileOpen(false);
    if (!isSignedIn) {
      handleGuestAction("Add money");
      return;
    }
    setShowAddMoney(true);
  }, [handleGuestAction, isSignedIn]);

  const handleSendMoneyClick = useCallback(() => {
    setMobileOpen(false);
    if (!isSignedIn) {
      handleGuestAction("Send money");
      return;
    }
    setShowSendMoney(true);
  }, [handleGuestAction, isSignedIn]);

  const handleTransferCompleted = useCallback(
    (nextBal, txRecord, openReceiptOnly = false) => {
      if (openReceiptOnly && txRecord) {
        setReceiptModalTx(txRecord);
        return;
      }

      const resolvedBal =
        typeof nextBal === "number" && Number.isFinite(nextBal)
          ? nextBal
          : walletBalanceRef.current;

      setWalletBalance(resolvedBal);
      const nextTxs = txRecord ? [txRecord, ...transactionsRef.current] : transactionsRef.current;
      if (txRecord) {
        setTransactions(nextTxs);
      }

      try {
        const prevCache = readInitialWalletCache() || {};
        const nextBalanceData = {
          ...(prevCache.balanceData || {}),
          walletBalance: resolvedBal,
          netWorthUSD: resolvedBal / 1500,
          liquidity: `₦${resolvedBal.toLocaleString()}`,
        };
        const payloadToStore = {
          ...prevCache,
          balanceData: nextBalanceData,
          transactions: nextTxs,
          updatedAt: Date.now(),
        };
        localStorage.setItem(WALLET_CACHE_KEY, JSON.stringify(payloadToStore));
        window.dispatchEvent(
          new CustomEvent(WALLET_UPDATED_EVENT, {
            detail: {
              balanceData: nextBalanceData,
              transactions: nextTxs,
              walletBalance: resolvedBal,
              action: "transfer",
              amount: txRecord?.amount,
            },
          })
        );
      } catch {}

      const activeId = loggedInUserId || readStoredUser()?.id;
      if (activeId) {
        fetch(`${API_BASE_URL}/wallet/balance/${encodeURIComponent(activeId)}`)
          .then((r) => readJsonIfOk(r))
          .then((balData) => {
            if (balData?.success && balData.walletBalance !== undefined) {
              const serverBal = parseFloat(balData.walletBalance) || 0;
              setWalletBalance(serverBal);
            }
          })
          .catch(() => {});

        fetch(`${API_BASE_URL}/wallet/transactions/${encodeURIComponent(activeId)}`)
          .then((r) => readJsonIfOk(r))
          .then((txData) => {
            if (txData?.success && Array.isArray(txData.transactions)) {
              setTransactions(txData.transactions);
            }
          })
          .catch(() => {});
      }
    },
    [loggedInUserId]
  );

  const revalidateAndEnterDashboard = useCallback(
    async (incomingUser = null) => {
      setMobileOpen(false);
      setMobileNavToastLabel("");
      setGuestPromptAction(null);

      let candidateUser = incomingUser?.user || incomingUser || currentUserRef.current || readStoredUser();
      const token = incomingUser?.sessionToken || readSessionToken();

      if (candidateUser || token || hasRegisteredSession()) {
        markSessionRegistered(candidateUser, token);
      }

      if (candidateUser) {
        const avatar = resolveUserAvatar(candidateUser);
        const normalized = avatar ? { ...candidateUser, avatarUrl: avatar } : candidateUser;
        currentUserRef.current = normalized;
        setCurrentUser(normalized);
      }

      const emailToCheck = candidateUser?.email || "";
      if (emailToCheck) {
        try {
          const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
          const res = await fetch(`${API_BASE_URL}/settings/profile/${encodeURIComponent(emailToCheck)}`, {
            headers,
          });
          const data = await readJsonIfOk(res);
          if (data?.success && data.user) {
            const avatar = resolveUserAvatar(data.user) || resolveUserAvatar(candidateUser);
            candidateUser = avatar ? { ...data.user, avatarUrl: avatar } : data.user;
            currentUserRef.current = candidateUser;
            setCurrentUser(candidateUser);
            markSessionRegistered(candidateUser, token);
          }
        } catch {}
      }

      if (candidateUser?.id) {
        try {
          const balRes = await fetch(
            `${API_BASE_URL}/wallet/balance/${encodeURIComponent(candidateUser.id)}`
          );
          const balData = await readJsonIfOk(balRes);
          if (balData?.success) {
            const parsedWallet = parseFloat(balData.walletBalance ?? balData.balance ?? 0) || 0;
            const parsedCrypto = parseFloat(balData.cryptoBalance ?? balData.crypto_balance ?? 0) || 0;
            setWalletBalance(parsedWallet);
            setCryptoBalance(parsedCrypto);
          }
        } catch {}
        fetchNotifications(candidateUser.id);
      }

      navigateSafe("Dashboard", { replace: true });
    },
    [fetchNotifications, navigateSafe]
  );

  useEffect(() => {
    const currentLockedPage = activePageRef.current;
    persistPage(currentLockedPage);

    if (typeof window !== "undefined" && window.history) {
      try {
        window.history.replaceState(
          { ...(window.history.state || {}), page: currentLockedPage },
          "",
          buildTargetUrl(currentLockedPage)
        );
      } catch {}
    }

    const handlePopState = (event) => {
      isPopstateRef.current = true;
      setMobileOpen(false);
      const locPage = pageFromLocation();
      const rawStatePage = event?.state?.page;
      const persisted = readPersistedPage();
      const nextPage =
        (locPage && VALID_PAGES.has(locPage) ? locPage : null) ||
        (rawStatePage && VALID_PAGES.has(rawStatePage) ? rawStatePage : null) ||
        (persisted && persisted !== "Auth" ? persisted : null) ||
        activePageRef.current;

      persistPage(nextPage);
      try {
        if (typeof window !== "undefined" && window.history) {
          window.history.replaceState(
            { ...(event?.state || {}), page: nextPage },
            "",
            buildTargetUrl(nextPage)
          );
        }
      } catch {}

      setActivePage(nextPage);
      activePageRef.current = nextPage;
      Promise.resolve().then(() => {
        isPopstateRef.current = false;
      });
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  const fetchActiveEsims = useCallback(async (targetUserId, signal = undefined) => {
    const numericId = Number(targetUserId);
    if (!Number.isInteger(numericId) || numericId <= 0) return;

    try {
      const token = readSessionToken();
      if (!token) return;
      const res = await fetch(`${ESIM_API_BASE_URL}/api/esim/history/${numericId}`, {
        signal,
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await readJsonIfOk(res);
      if (signal?.aborted) return;

      if (data?.success && Array.isArray(data.history)) {
        const mappedSims = mapOrdersToActiveSims(data.history);
        setActiveEsims(mappedSims);
        try {
          const prevCache = readInitialWalletCache() || {};
          localStorage.setItem(
            WALLET_CACHE_KEY,
            JSON.stringify({
              ...prevCache,
              activeEsims: mappedSims,
              updatedAt: Date.now(),
            })
          );
        } catch {}
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error("Active eSIMs fetch error:", err);
      }
    }
  }, []);

  const handleSignOut = useCallback(() => {
    clearAllSessionAndCaches();
    currentUserRef.current = null;
    notifInitializedRef.current = false;
    seenNotifIdsRef.current.clear();
    setIsVerifiedAdmin(false);
    setCurrentUser(null);
    setWalletBalance(0);
    setCryptoBalance(0);
    setTransactions([]);
    setActiveEsims([]);
    setCryptoRates([]);
    setNotifications([]);
    setUnreadNotificationsCount(0);
    setLiveAlertToast(null);
    setShowAddMoney(false);
    setShowSendMoney(false);
    setReceiptModalTx(null);
    setGuestPromptAction(null);
    setMobileOpen(false);
    navigateSafe("CardGod", { replace: true });
  }, [navigateSafe]);

  const applyWalletPayload = useCallback((payload) => {
    if (!payload || typeof payload !== "object") return;

    const balObj = payload.balanceData || payload;
    const rawWallet = balObj.walletBalance ?? balObj.balance;
    if (rawWallet !== undefined && rawWallet !== null) {
      const parsedWallet = parseFloat(rawWallet);
      if (Number.isFinite(parsedWallet)) {
        lastObservedWalletBalanceRef.current = parsedWallet;
        setWalletBalance((prev) => (prev === parsedWallet ? prev : parsedWallet));
      }
    }

    const rawCrypto = balObj.cryptoBalance ?? balObj.crypto_balance;
    if (rawCrypto !== undefined && rawCrypto !== null) {
      const parsedCrypto = parseFloat(rawCrypto);
      if (Number.isFinite(parsedCrypto)) {
        setCryptoBalance((prev) => (prev === parsedCrypto ? prev : parsedCrypto));
      }
    }

    if (Array.isArray(payload.transactions)) {
      setTransactions(payload.transactions);
    }

    if (Array.isArray(payload.activeEsims)) {
      setActiveEsims(payload.activeEsims);
    }
  }, []);

  const handleSetWalletBalanceFromChild = useCallback(
    (nextValueOrUpdater) => {
      if (!isSignedIn) {
        handleGuestAction("Wallet balance updates");
        return;
      }

      const resolved =
        typeof nextValueOrUpdater === "function" ? nextValueOrUpdater(walletBalance) : nextValueOrUpdater;
      const numeric = Number.isFinite(Number(resolved)) ? Number(resolved) : walletBalance;
      setWalletBalance(numeric);

      try {
        const currentCache = readInitialWalletCache() || {};
        const nextBalanceData = {
          ...(currentCache.balanceData || {}),
          walletBalance: numeric,
          netWorthUSD: numeric / 1500,
          liquidity: `₦${numeric.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        };
        const nextCache = {
          ...currentCache,
          balanceData: nextBalanceData,
          updatedAt: Date.now(),
        };
        localStorage.setItem(WALLET_CACHE_KEY, JSON.stringify(nextCache));
        window.dispatchEvent(
          new CustomEvent(WALLET_UPDATED_EVENT, {
            detail: {
              balanceData: nextBalanceData,
              transactions: Array.isArray(currentCache.transactions) ? currentCache.transactions : undefined,
              walletBalance: numeric,
            },
          })
        );
      } catch {}
    },
    [handleGuestAction, isSignedIn, walletBalance]
  );

  useEffect(() => {
    if (isPopstateRef.current) return;
    persistPage(activePage);
  }, [activePage]);

  useEffect(() => {
    const handleNavigateDashboard = () => {
      revalidateAndEnterDashboard();
    };
    const handleNavigateCardGod = () => {
      handleGoToCardGod();
    };
    const handleNavigateAuth = () => {
      handleGoToAuth();
    };
    const handleSignInAction = (event) => {
      revalidateAndEnterDashboard(event?.detail || null);
    };

    window.addEventListener("cardnext:navigate-dashboard", handleNavigateDashboard);
    window.addEventListener("cardnext:navigate-cardgod", handleNavigateCardGod);
    window.addEventListener("cardnext:navigate-auth", handleNavigateAuth);
    window.addEventListener("cardnext:signin", handleSignInAction);
    return () => {
      window.removeEventListener("cardnext:navigate-dashboard", handleNavigateDashboard);
      window.removeEventListener("cardnext:navigate-cardgod", handleNavigateCardGod);
      window.removeEventListener("cardnext:navigate-auth", handleNavigateAuth);
      window.removeEventListener("cardnext:signin", handleSignInAction);
    };
  }, [handleGoToAuth, handleGoToCardGod, revalidateAndEnterDashboard]);

  useEffect(() => {
    const handleProfileUpdated = (event) => {
      syncUserFromStorage(event?.detail || null);
    };

    const handleWalletUpdated = (event) => {
      const hasUser = Boolean(currentUserRef.current || readStoredUser());
      if (event?.detail && Number.isFinite(Number(event.detail.walletBalance)) && hasUser) {
        setWalletBalance(Number(event.detail.walletBalance));
      }
      if (!hasUser) return;
      if (event?.detail) {
        applyWalletPayload(event.detail);
      }
      const fromCache = readInitialWalletCache();
      if (fromCache) {
        applyWalletPayload(fromCache);
      }
      const activeUserId = currentUserRef.current?.id || readStoredUser()?.id;
      if (activeUserId) {
        fetchActiveEsims(activeUserId);
        fetchNotifications(activeUserId);
      }
    };

    const handleStorage = (event) => {
      if (event.key === WALLET_CACHE_KEY) {
        if (!event.newValue) {
          setWalletBalance(0);
          setCryptoBalance(0);
          setTransactions([]);
          setActiveEsims([]);
          return;
        }
        try {
          applyWalletPayload(JSON.parse(event.newValue));
        } catch {}
      } else if (event.key === USER_STORAGE_KEY || event.key === USER_AVATAR_STORAGE_KEY) {
        const nextUser = readStoredUser();
        currentUserRef.current = nextUser;
        setCurrentUser(nextUser);
        if (!nextUser) {
          setWalletBalance(0);
          setCryptoBalance(0);
          setTransactions([]);
          setActiveEsims([]);
          setNotifications([]);
          setUnreadNotificationsCount(0);
          setLiveAlertToast(null);
        }
      } else if (event.key === ADMIN_TOKEN_STORAGE_KEY) {
        if (!event.newValue) {
          setIsVerifiedAdmin(false);
        }
      } else if (event.key === ACTIVE_PAGE_STORAGE_KEY && event.newValue && VALID_PAGES.has(event.newValue)) {
        setActivePage(event.newValue);
        activePageRef.current = event.newValue;
      }
    };

    window.addEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
    window.addEventListener(WALLET_UPDATED_EVENT, handleWalletUpdated);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
      window.removeEventListener(WALLET_UPDATED_EVENT, handleWalletUpdated);
      window.removeEventListener("storage", handleStorage);
    };
  }, [applyWalletPayload, fetchActiveEsims, fetchNotifications, syncUserFromStorage]);

  // Keep the wallet and transaction feed live even when the Add Money modal is closed.
  // Kuda's webhook/TSQ sync updates the database; this poll reflects that confirmed
  // server balance in the UI without requiring a page refresh.
  useEffect(() => {
    if (!isSignedIn || !loggedInUserId || activePage === "CardGod" || activePage === "Auth") {
      lastObservedWalletBalanceRef.current = null;
      return undefined;
    }

    let cancelled = false;
    let isFirstSnapshot = true;

    let refreshQueued = false;
    const syncLiveWallet = async (opts) => {
      if (cancelled) return;
      if (walletPollInFlightRef.current) {
        // A push arrived while a read was in flight: that read may predate the credit, so run once more.
        if (opts && opts.queue) refreshQueued = true;
        return;
      }
      walletPollInFlightRef.current = true;

      try {
        const [balanceResponse, transactionsResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/wallet/balance/${encodeURIComponent(loggedInUserId)}`, {
            cache: "no-store",
          }),
          fetch(`${API_BASE_URL}/wallet/transactions/${encodeURIComponent(loggedInUserId)}`, {
            cache: "no-store",
          }),
        ]);

        const [balanceData, transactionsData] = await Promise.all([
          readJsonIfOk(balanceResponse),
          readJsonIfOk(transactionsResponse),
        ]);

        if (cancelled) return;

        if (balanceData?.success) {
          const serverBalance = Number(
            balanceData.walletBalance ?? balanceData.balance ?? 0
          );

          if (Number.isFinite(serverBalance)) {
            const previousBalance = lastObservedWalletBalanceRef.current;

            // Do not animate the initial page load; only animate a later confirmed increase.
            if (
              !isFirstSnapshot &&
              previousBalance !== null &&
              serverBalance > previousBalance + 0.01
            ) {
              const receivedAmount = Number((serverBalance - previousBalance).toFixed(2));
              setFundsArrival({ id: Date.now(), amount: receivedAmount });
              if (fundsArrivalTimeoutRef.current) {
                clearTimeout(fundsArrivalTimeoutRef.current);
              }
              fundsArrivalTimeoutRef.current = setTimeout(() => {
                setFundsArrival(null);
              }, 4200);
            }

            lastObservedWalletBalanceRef.current = serverBalance;
            setWalletBalance((current) =>
              current === serverBalance ? current : serverBalance
            );

            try {
              const previousCache = readInitialWalletCache() || {};
              const nextBalanceData = {
                ...(previousCache.balanceData || {}),
                ...balanceData,
                walletBalance: serverBalance,
              };
              localStorage.setItem(
                WALLET_CACHE_KEY,
                JSON.stringify({
                  ...previousCache,
                  balanceData: nextBalanceData,
                  updatedAt: Date.now(),
                })
              );
            } catch {}
          }
        }

        if (
          transactionsData?.success &&
          Array.isArray(transactionsData.transactions)
        ) {
          setTransactions(transactionsData.transactions);

          try {
            const previousCache = readInitialWalletCache() || {};
            localStorage.setItem(
              WALLET_CACHE_KEY,
              JSON.stringify({
                ...previousCache,
                transactions: transactionsData.transactions,
                updatedAt: Date.now(),
              })
            );
          } catch {}
        }

        isFirstSnapshot = false;
      } catch (error) {
        if (!cancelled) {
          console.error("Live wallet sync error:", error);
        }
      } finally {
        walletPollInFlightRef.current = false;
        if (refreshQueued && !cancelled) {
          refreshQueued = false;
          syncLiveWallet();
        }
      }
    };

    syncLiveWallet();
    const liveWalletInterval = setInterval(() => syncLiveWallet(), 2500);

    let walletStream = null;
    try {
      if (typeof EventSource !== "undefined") {
        walletStream = new EventSource(
          `${API_BASE_URL}/wallet/stream/${encodeURIComponent(loggedInUserId)}`
        );
        walletStream.addEventListener("wallet", () => {
          syncLiveWallet({ queue: true });
        });
      }
    } catch {}

    return () => {
      cancelled = true;
      clearInterval(liveWalletInterval);
      if (walletStream) walletStream.close();
      walletPollInFlightRef.current = false;
    };
  }, [isSignedIn, loggedInUserId, activePage]);

  useEffect(() => {
    return () => {
      if (fundsArrivalTimeoutRef.current) {
        clearTimeout(fundsArrivalTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isSignedIn || activePage === "CardGod" || activePage === "Auth") return;

    const controller = new AbortController();
    const { signal } = controller;

    const fetchUserData = async () => {
      if (!userEmail) return;
      try {
        const res = await fetch(`${API_BASE_URL}/settings/profile/${encodeURIComponent(userEmail)}`, { signal });
        const data = await readJsonIfOk(res);
        if (data?.success && data.user) {
          const avatar = resolveUserAvatar(data.user) || resolveUserAvatar(currentUserRef.current);
          const merged = avatar ? { ...data.user, avatarUrl: avatar } : data.user;
          currentUserRef.current = merged;
          setCurrentUser(merged);
          markSessionRegistered(merged, readSessionToken());
        }
      } catch (err) {
        if (err.name !== "AbortError") console.error("Profile fetch error:", err);
      }
    };

    const fetchWalletBalance = async () => {
      if (!loggedInUserId) return;
      try {
        const res = await fetch(`${API_BASE_URL}/wallet/balance/${encodeURIComponent(loggedInUserId)}`, { signal });
        const data = await readJsonIfOk(res);
        if (data?.success) {
          const parsedWallet = parseFloat(data.walletBalance ?? data.balance ?? 0) || 0;
          const parsedCrypto = parseFloat(data.cryptoBalance ?? data.crypto_balance ?? 0) || 0;
          setWalletBalance(parsedWallet);
          setCryptoBalance(parsedCrypto);

          try {
            const prevCache = readInitialWalletCache() || {};
            localStorage.setItem(
              WALLET_CACHE_KEY,
              JSON.stringify({
                ...prevCache,
                balanceData: {
                  ...(prevCache.balanceData || {}),
                  ...data,
                  walletBalance: parsedWallet,
                  cryptoBalance: parsedCrypto,
                },
                updatedAt: Date.now(),
              })
            );
          } catch {}
        }
      } catch (err) {
        if (err.name !== "AbortError") console.error("Balance fetch error:", err);
      }
    };

    const fetchTransactions = async () => {
      if (!loggedInUserId) return;
      try {
        const res = await fetch(`${API_BASE_URL}/wallet/transactions/${encodeURIComponent(loggedInUserId)}`, { signal });
        const data = await readJsonIfOk(res);
        if (data?.success && Array.isArray(data.transactions)) {
          setTransactions(data.transactions);
          try {
            const prevCache = readInitialWalletCache() || {};
            localStorage.setItem(
              WALLET_CACHE_KEY,
              JSON.stringify({
                ...prevCache,
                transactions: data.transactions,
                updatedAt: Date.now(),
              })
            );
          } catch {}
          return;
        }

        const resAlt = await fetch(`${API_BASE_URL}/transactions/${encodeURIComponent(loggedInUserId)}`, { signal });
        const dataAlt = await readJsonIfOk(resAlt);
        if (dataAlt?.success && Array.isArray(dataAlt.transactions)) {
          setTransactions(dataAlt.transactions);
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Transactions fetch error:", err);
        }
      }
    };

    fetchUserData();
    fetchWalletBalance();
    fetchTransactions();
    fetchActiveEsims(loggedInUserId, signal);
    fetchNotifications(loggedInUserId, signal);

    const notifPoll = setInterval(() => {
      if (!signal.aborted && loggedInUserId) {
        fetchNotifications(loggedInUserId, signal);
      }
    }, 30000);

    return () => {
      clearInterval(notifPoll);
      controller.abort();
    };
  }, [isSignedIn, activePage, userEmail, loggedInUserId, fetchActiveEsims, fetchNotifications]);

  useEffect(() => {
    if (!isSignedIn || activePage === "CardGod" || activePage === "Auth") return;

    const controller = new AbortController();
    const { signal } = controller;

    const loadCryptoChips = async () => {
      try {
        const cachedRaw = sessionStorage.getItem(MARKET_SESSION_CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached && Date.now() - cached.timestamp < MARKET_SESSION_TTL) {
            setCryptoRates(cached.cryptoRates || []);
            return;
          }
        }
      } catch {}

      try {
        const resCrypto = await fetch(`${API_BASE_URL}/dashboard-crypto-rates`, { signal });
        const dataCrypto = await readJsonIfOk(resCrypto);
        if (!signal.aborted && dataCrypto?.success && Array.isArray(dataCrypto.rates)) {
          setCryptoRates(dataCrypto.rates);
        }
      } catch (err) {
        if (err.name !== "AbortError") console.error("Crypto chips fetch error:", err);
      }
    };

    loadCryptoChips();
    return () => controller.abort();
  }, [isSignedIn, activePage]);

  if (activePage === "CardGod") {
    return (
      <DashboardErrorBoundary onResetPage={(page) => setActivePage(page)}>
        <CardGodPage
          {...sharedCurrencyProps}
          currentUser={currentUser}
          hasRecentSession={hasRegisteredSession()}
          setActivePage={navigateSafe}
          onSignIn={(userPayload) => revalidateAndEnterDashboard(userPayload)}
          onNavigateAuth={handleGoToAuth}
          onEnterApp={(userPayload) => revalidateAndEnterDashboard(userPayload)}
        />
      </DashboardErrorBoundary>
    );
  }

  if (activePage === "Auth") {
    return (
      <DashboardErrorBoundary onResetPage={(page) => setActivePage(page)}>
        <AuthPage
          {...sharedCurrencyProps}
          currentUser={currentUser}
          hasRecentSession={hasRegisteredSession()}
          onBackToCardGod={handleGoToCardGod}
          onLoginSuccess={(userData) => {
            if (userData) {
              const normalizedUser = userData.user || userData;
              currentUserRef.current = normalizedUser;
              setCurrentUser(normalizedUser);
              markSessionRegistered(normalizedUser, userData.sessionToken || "");
              setWalletBalance(parseFloat(normalizedUser.walletBalance ?? normalizedUser.balance ?? 0) || 0);
              setCryptoBalance(parseFloat(normalizedUser.cryptoBalance ?? normalizedUser.crypto_balance ?? 0) || 0);
            }
            revalidateAndEnterDashboard(userData);
          }}
        />
      </DashboardErrorBoundary>
    );
  }

  if (activePage === "AdminLogin") {
    return (
      <DashboardErrorBoundary onResetPage={(page) => setActivePage(page)}>
        <AdminLogin
          currentUser={currentUser}
          onSuccess={() => {
            setIsVerifiedAdmin(true);
            navigateSafe("AdminDashboard");
          }}
          onBack={() => navigateSafe("Dashboard")}
        />
      </DashboardErrorBoundary>
    );
  }

  if (activePage === "AdminDashboard") {
    return (
      <DashboardErrorBoundary onResetPage={(page) => setActivePage(page)}>
        <AdminDashboard
          currentUser={currentUser}
          onBackToApp={() => navigateSafe("Dashboard")}
          onLogout={() => {
            clearAdminToken();
            setIsVerifiedAdmin(false);
            navigateSafe("Dashboard");
          }}
        />
      </DashboardErrorBoundary>
    );
  }

  const desktopSidebarWidth = sidebarCollapsed ? "80px" : "260px";

  return (
    <DashboardErrorBoundary onResetPage={(page) => setActivePage(page)}>
      <>
        <style>{`
          :root {
            font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            color: #202633; background: #f7f6f3; font-synthesis: none; text-rendering: optimizeLegibility;
            --brown: #713b17; --brown-dark: #3d1f10; --brown-mid: #8c522b; --gold: #f3c77c;
            --background: #f7f6f3; --card: #fff; --text: #202633; --muted: #858b95;
            --border: #e9e7e2; --green: #139768; --red: #df5c57; --shadow: 0 7px 24px rgba(37, 30, 22, .035);
            --font-ledger: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          }

          * { box-sizing: border-box; min-width: 0; }
          html, body { margin: 0; padding: 0; width: 100%; max-width: 100%; min-width: 240px; min-height: 100vh; background: var(--background); overflow-x: clip; }
          button, input, select { font: inherit; max-width: 100%; }
          button { border: 0; cursor: pointer; }
          button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid rgba(145, 91, 46, .25); outline-offset: 2px; }
          button:disabled { opacity: .45; cursor: not-allowed; }
          .tabular-nums { font-variant-numeric: tabular-nums lining-nums; }

          @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
          .spin-icon { animation: spin 1s linear infinite; }

          @keyframes greenRainFall {
            0% { transform: translateY(-24px); opacity: 0; }
            20% { opacity: 0.9; }
            85% { opacity: 0.75; }
            100% { transform: translateY(155px); opacity: 0; }
          }

          @keyframes greenPanePulse {
            0%, 100% {
              box-shadow:
                0 24px 72px rgba(20, 14, 8, 0.22),
                0 12px 32px rgba(19, 151, 104, 0.24),
                0 0 0 1px rgba(16, 185, 129, 0.34);
            }
            50% {
              box-shadow:
                0 24px 72px rgba(20, 14, 8, 0.22),
                0 16px 42px rgba(16, 185, 129, 0.38),
                0 0 0 1.5px rgba(16, 185, 129, 0.52);
            }
          }

          .cn-brand-mark {
            display: inline-grid;
            place-items: center;
            border-radius: 10px;
            background: linear-gradient(145deg, #2b150b 0%, #5c2e12 58%, #8c522b 100%);
            box-shadow: 0 4px 12px rgba(61, 31, 16, 0.22);
            flex-shrink: 0;
          }

          @keyframes cardNextBrownGlow {
            0%, 100% {
              text-shadow:
                0 0 8px rgba(113, 59, 23, 0.24),
                0 0 18px rgba(140, 82, 43, 0.14);
            }
            50% {
              text-shadow:
                0 0 14px rgba(113, 59, 23, 0.46),
                0 0 28px rgba(140, 82, 43, 0.28);
            }
          }

          @keyframes paneFadeIn { from { transform: translateY(8px) scale(0.99); } to { transform: translateY(0) scale(1); } }
          .pane-fade-in { animation: paneFadeIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

          @keyframes arrowPulseGlow {
            0%, 100% {
              filter: drop-shadow(0 0 5px rgba(217, 155, 56, 0.55)) drop-shadow(0 0 11px rgba(243, 199, 124, 0.28));
            }
            50% {
              filter: drop-shadow(0 0 8px rgba(243, 199, 124, 0.88)) drop-shadow(0 0 16px rgba(217, 155, 56, 0.45));
            }
          }

          @keyframes bellRingSwing {
            0%, 100% { transform: rotate(0deg); }
            8% { transform: rotate(15deg); }
            16% { transform: rotate(-13deg); }
            24% { transform: rotate(10deg); }
            32% { transform: rotate(-7deg); }
            40% { transform: rotate(3deg); }
            48% { transform: rotate(0deg); }
          }
          .bell-ring-icon {
            transform-origin: top center;
            animation: bellRingSwing 2.2s ease-in-out infinite;
            color: var(--brown);
          }
          .icon-button.is-ringing,
          .mobile-actions-trigger.is-ringing,
          .mobile-bell-trigger.is-ringing {
            border-color: #d7b284;
          }
          .mobile-menu-alert-dot {
            position: absolute;
            top: 6px;
            right: 7px;
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: #df5c57;
            box-shadow: 0 0 0 2px #fff;
          }

          .live-alert-toast {
            position: fixed;
            right: 24px;
            bottom: 24px;
            z-index: 410;
            width: min(320px, calc(100vw - 32px));
            padding: 12px 14px;
            border-radius: 14px;
            background: #231309;
            border: 1px solid rgba(243, 199, 124, 0.36);
            box-shadow: 0 16px 38px rgba(20, 11, 5, 0.28);
            color: #fff7eb;
            display: flex;
            align-items: flex-start;
            gap: 10px;
            cursor: pointer;
            animation: paneFadeIn 0.2s ease-out;
          }
          .live-alert-toast-icon {
            width: 28px;
            height: 28px;
            border-radius: 8px;
            background: rgba(243, 199, 124, 0.16);
            color: var(--gold);
            display: grid;
            place-items: center;
            flex-shrink: 0;
          }
          .live-alert-toast-body {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
          }
          .live-alert-toast-body strong {
            font-size: 11.5px;
            font-weight: 800;
            color: #fff;
          }
          .live-alert-toast-body span {
            font-size: 10.5px;
            color: #dfd0be;
            line-height: 1.38;
          }
          .live-alert-toast-close {
            width: 22px;
            height: 22px;
            border-radius: 6px;
            background: rgba(255, 255, 255, 0.08);
            color: #ebd9c4;
            display: grid;
            place-items: center;
            flex-shrink: 0;
          }

          .no-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
          .no-scrollbar::-webkit-scrollbar { display: none; }

          .app { min-height: 100vh; background: var(--background); display: flex; width: 100%; max-width: 100%; position: relative; overflow-x: clip; }
          .main-content {
            margin-left: ${desktopSidebarWidth};
            width: calc(100% - ${desktopSidebarWidth});
            max-width: calc(100% - ${desktopSidebarWidth});
            min-height: 100vh;
            padding: 28px 40px;
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            transition: margin-left 0.34s cubic-bezier(0.22, 1, 0.36, 1), width 0.34s cubic-bezier(0.22, 1, 0.36, 1), max-width 0.34s cubic-bezier(0.22, 1, 0.36, 1);
          }

          .mobile-nav-arrow-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 22px;
            height: 24px;
            padding: 0;
            background: transparent !important;
            border: 0 !important;
            box-shadow: none !important;
            color: #9e5c26;
            flex-shrink: 0;
            transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), color 0.18s ease;
          }
          .mobile-nav-arrow-btn:hover {
            color: var(--brown);
            transform: translateX(2px);
          }
          .mobile-nav-arrow-btn.is-open {
            color: var(--brown);
          }
          .naked-glow-arrow {
            color: #9e5c26;
            animation: arrowPulseGlow 2.4s ease-in-out infinite;
          }

          .mobile-brand-header {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
          }
          .mobile-brand-logo {
            display: block;
            max-width: 138px;
            object-fit: cover;
            object-position: center;
            flex-shrink: 0;
          }
          .mobile-brand-copy {
            display: flex;
            flex-direction: column;
            gap: 1px;
            min-width: 0;
          }
          .mobile-brand-copy strong {
            font-size: 13px;
            font-weight: 850;
            color: var(--brown-dark);
            letter-spacing: -0.25px;
            line-height: 1.1;
          }
          .mobile-brand-copy span {
            font-size: 9.5px;
            font-weight: 600;
            color: #8c8276;
            line-height: 1.15;
          }
          .mobile-page-title-text {
            font-size: 12.5px;
            font-weight: 800;
            color: var(--brown);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .mobile-bell-trigger {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 34px;
            height: 34px;
            border-radius: 50%;
            background: #ffffff;
            border: 1px solid #e7e2da;
            color: #3d2c1e;
            box-shadow: 0 3px 10px rgba(37, 30, 22, 0.05);
            flex-shrink: 0;
          }
          .mobile-bell-trigger.active {
            background: #f6efe6;
            border-color: #c9b097;
          }

          .mobile-nav-label-pill {
            display: inline-flex;
            align-items: center;
            padding: 3px 8px;
            border-radius: 999px;
            background: #2b150b;
            color: #f3c77c;
            border: 1px solid rgba(243, 199, 124, 0.35);
            font-size: 9px;
            font-weight: 800;
            letter-spacing: 0.3px;
            white-space: nowrap;
            box-shadow: 0 6px 16px rgba(37, 20, 10, 0.16);
            animation: paneFadeIn 0.16s ease-out;
          }

          .mobile-gc-subnav {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 5px;
            padding: 4px;
            margin-bottom: 8px;
            border-radius: 11px;
            background: #ede7dd;
            border: 1px solid #dfd6c8;
          }

          .mobile-gc-subtab {
            height: 30px;
            border-radius: 8px;
            background: transparent;
            color: #5c493a;
            font-size: 10px;
            font-weight: 800;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 5px;
            transition: all 0.15s ease;
          }

          .mobile-gc-subtab.active {
            background: linear-gradient(145deg, #8c522b 0%, #713b17 65%, #3d1f10 100%);
            color: #ffffff;
            box-shadow: 0 3px 10px rgba(61, 31, 16, 0.2);
          }

          .mobile-signin-banner {
            width: 100%;
            padding: 13px 15px;
            border-radius: 15px;
            background: linear-gradient(120deg, #3a1c0c 0%, #582c13 55%, #8b5626 100%);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            box-shadow: 0 10px 24px rgba(58, 28, 12, 0.18);
            text-align: left;
            transition: transform 0.16s ease, box-shadow 0.16s ease;
          }
          .mobile-signin-banner:hover {
            transform: translateY(-1px);
            box-shadow: 0 12px 28px rgba(58, 28, 12, 0.24);
          }
          .mobile-signin-left {
            display: flex;
            align-items: center;
            gap: 11px;
            min-width: 0;
          }
          .mobile-signin-avatar {
            width: 34px;
            height: 34px;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.14);
            border: 1px solid rgba(255, 255, 255, 0.22);
            color: #ffffff;
            display: grid;
            place-items: center;
            flex-shrink: 0;
          }
          .mobile-signin-copy {
            display: flex;
            flex-direction: column;
            gap: 2px;
            min-width: 0;
          }
          .mobile-signin-copy strong {
            font-size: 13px;
            font-weight: 800;
            color: #ffffff;
            line-height: 1.2;
          }
          .mobile-signin-copy span {
            font-size: 10.5px;
            color: rgba(255, 245, 232, 0.84);
            line-height: 1.25;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .mobile-signin-arrow {
            color: #ffffff;
            flex-shrink: 0;
          }

          .sleek-page-icon {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            height: 24px;
            background: transparent;
            border: 0;
            box-shadow: none;
            color: #6f3916;
            flex-shrink: 0;
            filter: drop-shadow(0 0 7px rgba(217, 155, 56, 0.28));
          }

          .vault-cta-row {
            position: relative;
            z-index: 2;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 10px;
            margin-top: 14px;
          }
          .vault-add-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            min-height: 40px;
            padding: 0 14px;
            border-radius: 11px;
            background: linear-gradient(135deg, #8c522b 0%, #713b17 65%, #3d1f10 100%);
            color: #ffffff;
            font-size: 12px;
            font-weight: 750;
            box-shadow: 0 6px 16px rgba(113, 59, 23, 0.22);
            transition: transform 0.16s ease, box-shadow 0.16s ease;
          }
          .vault-add-btn:hover {
            transform: translateY(-1px);
            box-shadow: 0 10px 22px rgba(113, 59, 23, 0.3);
          }
          .vault-send-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            min-height: 40px;
            padding: 0 14px;
            border-radius: 11px;
            background: #faf7f2;
            border: 1px solid #dfd3c2;
            color: var(--brown);
            font-size: 12px;
            font-weight: 750;
            box-shadow: 0 4px 12px rgba(37, 30, 22, 0.05);
            transition: transform 0.16s ease, background 0.16s ease, border-color 0.16s ease;
          }
          .vault-send-btn:hover {
            transform: translateY(-1px);
            background: #f4ede2;
            border-color: #c9b293;
          }

          .add-money-back-btn {
            width: 30px;
            height: 30px;
            border-radius: 9px;
            background: #f5f2ec;
            border: 1px solid #e5ddd0;
            color: var(--brown);
            display: grid;
            place-items: center;
            flex-shrink: 0;
            margin-top: 2px;
            transition: background 0.15s ease;
          }
          .add-money-back-btn:hover { background: #ece6dc; }

          .add-money-options-list {
            display: flex;
            flex-direction: column;
            gap: 9px;
          }
          .add-money-option-card {
            width: 100%;
            padding: 12px 13px;
            border-radius: 13px;
            background: #faf8f4;
            border: 1px solid #e8e1d5;
            display: flex;
            align-items: center;
            gap: 11px;
            text-align: left;
            transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
          }
          .add-money-option-card:hover {
            transform: translateY(-1px);
            background: #ffffff;
            border-color: #d2bc9e;
            box-shadow: 0 8px 20px rgba(61, 31, 16, 0.07);
          }
          .add-money-option-icon {
            width: 38px;
            height: 38px;
            border-radius: 11px;
            display: grid;
            place-items: center;
            flex-shrink: 0;
          }
          .add-money-option-icon.bank { background: #f5ece2; color: var(--brown); }
          .add-money-option-icon.crypto { background: #fff1dc; color: #c57c23; }
          .add-money-option-icon.gift { background: #e8f5ee; color: #139768; }
          .add-money-option-copy {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
          }
          .add-money-option-copy strong {
            font-size: 12.5px;
            font-weight: 800;
            color: #2b150b;
            line-height: 1.2;
          }
          .add-money-option-copy small {
            font-size: 10.5px;
            font-weight: 500;
            color: #787e88;
            line-height: 1.3;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .add-money-option-arrow {
            color: #9c8874;
            flex-shrink: 0;
            transition: transform 0.15s ease, color 0.15s ease;
          }
          .add-money-option-card:hover .add-money-option-arrow {
            transform: translateX(2px);
            color: var(--brown);
          }

          .modal.green-glow-pane {
            border-color: rgba(16, 185, 129, 0.45);
            animation: greenPanePulse 2.4s ease-in-out infinite;
          }
          .modal-kicker.green-kicker {
            color: #0d8a5e;
          }
          .green-rain-stage {
            position: relative;
            overflow: hidden;
            padding: 8px 4px 4px;
            border-radius: 14px;
            background: radial-gradient(circle at 50% 0%, rgba(16, 185, 129, 0.11), rgba(255, 255, 255, 0) 72%);
          }
          .green-rain-layer {
            position: absolute;
            inset: 0;
            pointer-events: none;
            overflow: hidden;
            z-index: 1;
          }
          .green-rain-drop {
            position: absolute;
            top: -18px;
            width: 2px;
            border-radius: 999px;
            background: linear-gradient(180deg, rgba(16, 185, 129, 0) 0%, #10b981 55%, #6ee7b7 100%);
            box-shadow: 0 0 8px rgba(16, 185, 129, 0.55);
            animation-name: greenRainFall;
            animation-timing-function: linear;
            animation-iteration-count: infinite;
          }
          .green-glow-account-box {
            position: relative;
            z-index: 2;
            background: rgba(244, 252, 248, 0.94);
            border: 1px solid rgba(16, 185, 129, 0.34);
            box-shadow: 0 8px 24px rgba(16, 185, 129, 0.14);
          }
          .green-glow-btn {
            position: relative;
            z-index: 2;
            background: linear-gradient(135deg, #139768 0%, #0d7a53 100%);
            box-shadow: 0 8px 20px rgba(19, 151, 104, 0.28);
          }
          .green-glow-btn:hover:not(:disabled) {
            background: linear-gradient(135deg, #0f8259 0%, #096343 100%);
          }

          .fund-success-banner {
            display: flex;
            flex-direction: column;
            align-items: center;
            text-align: center;
            padding: 14px 12px 6px;
            gap: 6px;
          }
          .fund-success-ring {
            width: 52px;
            height: 52px;
            border-radius: 50%;
            background: linear-gradient(135deg, #10b981 0%, #0d8a5e 100%);
            color: #ffffff;
            display: grid;
            place-items: center;
            box-shadow: 0 10px 24px rgba(16, 185, 129, 0.34);
            margin-bottom: 4px;
          }
          .fund-success-label {
            font-size: 9.5px;
            font-weight: 800;
            letter-spacing: 1.1px;
            color: #0d8a5e;
          }
          .fund-success-amount {
            font-size: 24px;
            font-weight: 900;
            color: #095c3f;
          }
          .fund-success-closing {
            font-size: 11px;
            font-weight: 600;
            color: #6b7280;
          }

          .header-secondary {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            height: 40px;
            padding: 0 14px;
            border-radius: 11px;
            color: var(--brown);
            background: #faf7f2;
            border: 1px solid #dfd3c2;
            font-size: 12px;
            font-weight: 750;
            box-shadow: var(--shadow);
            transition: background 0.18s, transform 0.18s, border-color 0.18s;
            cursor: pointer;
            white-space: nowrap;
          }
          .header-secondary:hover {
            background: #f3ece1;
            border-color: #cbb495;
            transform: translateY(-1px);
          }

          .send-form-stack { display: flex; flex-direction: column; gap: 12px; }
          .send-ben-section { display: flex; flex-direction: column; gap: 6px; }
          .send-ben-label { font-size: 9.5px; font-weight: 800; color: var(--muted); text-transform: uppercase; letter-spacing: 0.7px; }
          .send-ben-chips { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
          .send-ben-chip {
            display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px;
            background: #faf8f4; border: 1px solid #e4ddd0; border-radius: 999px;
            font-size: 11px; font-weight: 700; color: #202633; cursor: pointer; white-space: nowrap;
          }
          .send-ben-chip.active { background: #d1fae5; border-color: #34d399; color: #065f46; }
          .send-ben-remove {
            display: inline-flex; align-items: center; justify-content: center;
            width: 14px; height: 14px; border-radius: 50%; background: rgba(0, 0, 0, 0.08); color: #4b5563;
          }
          .send-ben-remove:hover { background: #ef4444; color: #fff; }

          .send-field-group { display: flex; flex-direction: column; gap: 5px; }
          .send-field-label { font-size: 11px; font-weight: 750; color: #4b5563; }
          .send-label-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
          .send-bal-hint { font-size: 11px; font-weight: 700; color: #6b7280; }

          .send-select-trigger {
            width: 100%; padding: 10px 13px; border-radius: 11px;
            border: 1px solid #e2dbd0; background: #faf9f6;
            display: flex; align-items: center; justify-content: space-between; gap: 8px;
            font-size: 12.5px; cursor: pointer;
          }
          .send-select-trigger.open { border-color: var(--brown); background: #fff; }

          .send-bank-menu {
            position: absolute; top: calc(100% + 6px); left: 0; right: 0;
            background: #ffffff; border: 1px solid #dfd6c7; border-radius: 14px;
            box-shadow: 0 20px 44px rgba(24, 18, 12, 0.18); z-index: 80;
            max-height: 235px; display: flex; flex-direction: column; overflow: hidden;
          }
          .send-bank-search {
            padding: 8px 11px; border-bottom: 1px solid #ece6dc;
            display: flex; align-items: center; gap: 8px; background: #faf8f4;
          }
          .send-bank-search input {
            border: 0; outline: 0; background: transparent; width: 100%;
            font-size: 12.5px; color: #111827; font-weight: 600;
          }
          .send-bank-list { overflow-y: auto; max-height: 185px; padding: 5px; display: flex; flex-direction: column; gap: 2px; }
          .send-bank-empty { padding: 12px; text-align: center; font-size: 11.5px; color: var(--muted); }
          .send-bank-option {
            padding: 8px 10px; border-radius: 9px; font-size: 12px; font-weight: 600;
            color: #202633; display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer;
          }
          .send-bank-option:hover { background: #faf5ec; }
          .send-bank-option.selected { background: #3d1f10; color: #ffffff; font-weight: 750; }

          .send-input {
            width: 100%; padding: 10px 13px; border-radius: 11px;
            border: 1px solid #e2dbd0; background: #faf9f6; color: #111827;
            font-size: 12.5px; font-weight: 600; outline: none;
          }
          .send-input:focus { border-color: var(--brown); background: #ffffff; box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.12); }

          .send-quick-amounts { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 2px; }
          .send-amt-chip {
            padding: 5px 9px; background: #f5f2ec; border: 1px solid #e4ddd0;
            border-radius: 8px; font-size: 10.5px; font-weight: 700; color: #374151;
          }
          .send-amt-max {
            padding: 5px 10px; background: #202633; border-radius: 8px;
            font-size: 10.5px; font-weight: 750; color: #ffffff;
          }

          .send-status-row {
            font-size: 11.5px; color: #6b7280; display: flex; align-items: center; gap: 6px;
          }
          .send-beneficiary-verified {
            padding: 8px 11px; background: #d1fae5; border-radius: 10px;
            color: #065f46; font-size: 12px; font-weight: 700; display: flex; align-items: center; gap: 6px;
          }
          .send-error-banner {
            padding: 9px 12px; background: #fee2e2; color: #991b1b;
            border-radius: 10px; font-size: 11.5px; font-weight: 650; display: flex; align-items: center; gap: 7px;
          }

          .send-confirmation-pane { display: flex; flex-direction: column; align-items: center; text-align: center; }
          .send-confirm-top-bar { width: 100%; display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
          .send-confirm-badge {
            display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px;
            border-radius: 999px; background: #ecfdf5; border: 1px solid #a7f3d0;
            color: #065f46; font-size: 10px; font-weight: 800; text-transform: uppercase;
          }
          .send-confirm-ring {
            width: 58px; height: 58px; border-radius: 50%;
            background: linear-gradient(135deg, #10b981 0%, #059669 100%);
            display: grid; place-items: center; color: #fff; margin-bottom: 12px;
            box-shadow: 0 10px 22px rgba(5, 150, 105, 0.24);
          }
          .send-confirm-title { margin: 0 0 4px; font-size: 19px; font-weight: 900; color: #111827; }
          .send-confirm-sub { margin: 0 0 14px; font-size: 12px; color: #6b7280; }
          .send-confirm-amount-box {
            width: 100%; padding: 14px; border-radius: 14px; margin-bottom: 12px;
            background: linear-gradient(145deg, #22140c 0%, #3b2011 60%, #1d110a 100%); color: #fff;
          }
          .send-confirm-amount-box span { display: block; font-size: 9.5px; font-weight: 800; letter-spacing: 1px; color: #e6c38d; margin-bottom: 4px; }
          .send-confirm-amount-box strong { font-size: 25px; font-weight: 900; font-variant-numeric: tabular-nums; }
          .send-confirm-details {
            width: 100%; padding: 11px 13px; border-radius: 12px; margin-bottom: 14px;
            background: #faf8f5; border: 1px solid #ece6dc; display: flex; flex-direction: column; gap: 7px; text-align: left;
          }
          .send-confirm-details > div { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 11.5px; }
          .send-confirm-details span { color: #6b7280; font-weight: 600; }
          .send-confirm-details strong { color: #111827; font-weight: 750; text-align: right; word-break: break-word; }
          .send-confirm-actions { width: 100%; display: flex; gap: 8px; }

          @media (max-width: 900px) {
            .app.pane-or-modal-open .sidebar.mobile-rail-active {
              transform: translateX(-120%) !important;
              opacity: 0 !important;
              pointer-events: none !important;
            }
            .main-content {
              margin-left: 0 !important;
              width: 100% !important;
              max-width: 100% !important;
              padding: 10px 12px 24px !important;
            }
            .app.drawer-open:not(.pane-or-modal-open) .main-content {
              margin-left: 64px !important;
              width: calc(100% - 64px) !important;
              max-width: calc(100% - 64px) !important;
              padding: 10px 10px 24px 4px !important;
            }
            .modal-overlay,
            [role="dialog"],
            .drawer,
            .drawer.open,
            .drawer.is-open,
            [class*="drawer"],
            [class*="modal"]:not(.modal-overlay):not(.coming-soon-modal),
            [class*="sheet"],
            [class*="pane"] {
              z-index: 380 !important;
            }
            .desktop-only { display: none !important; }
            .textured-balance-num, .naked-glow-arrow, .bell-ring-icon { animation: none !important; }
            .modal-overlay { backdrop-filter: none !important; }
            .live-alert-toast { right: 12px; bottom: 18px; }

            .top-header { margin-bottom: 10px !important; padding-bottom: 4px !important; border-bottom: 0 !important; }
            .header-inner-wrap { gap: 6px !important; }
            .header-left-cluster { gap: 6px !important; }
            .sleek-page-icon { width: 19px !important; height: 19px !important; }

            .dashboard-grid { gap: 11px !important; }
            .dashboard-balance-row, .dashboard-sub-grid { gap: 11px !important; }
            .left-column, .right-column { gap: 11px !important; }

            .luxury-vault-card {
              padding: 15px 15px 14px !important;
              border-radius: 18px !important;
              background: linear-gradient(125deg, #fffdf9 0%, #fbf5ec 42%, #f1dec6 82%, #d89b62 100%) !important;
              border: 1px solid #ead8c3 !important;
              box-shadow: 0 10px 26px rgba(61, 31, 16, 0.06) !important;
            }
            .vault-pill-tag {
              padding: 4px 10px !important;
              font-size: 10px !important;
              letter-spacing: 0px !important;
              gap: 5px !important;
              background: rgba(255, 255, 255, 0.82) !important;
              border: 1px solid #e6d7c5 !important;
              color: #3a2618 !important;
              font-weight: 700 !important;
            }
            .vault-pulse-dot { width: 6px !important; height: 6px !important; background: #16a34a !important; }
            .balance-currency-trigger { padding: 4px 8px !important; border-radius: 8px !important; font-size: 10px !important; gap: 4px !important; background: rgba(255,255,255,0.85) !important; }
            .balance-currency-popover { right: -2px !important; top: calc(100% + 6px) !important; width: min(195px, calc(100vw - 24px)) !important; padding: 8px !important; }
            .vault-hero-row {
              margin-top: 8px !important;
              gap: 8px !important;
              padding-bottom: 10px !important;
              border-bottom: 1px solid rgba(113, 59, 23, 0.12) !important;
              align-items: center !important;
            }
            .vault-hero-eyebrow { font-size: 10px !important; letter-spacing: 0px !important; font-weight: 600 !important; color: #786e63 !important; text-transform: none !important; }
            .vault-portfolio-subline { display: flex; flex-direction: column; gap: 2px; margin-top: 4px; }
            .vault-portfolio-inline-val { font-size: 13px; font-weight: 800; color: #3d1f10; }
            .textured-balance-num { font-size: clamp(28px, 8.2vw, 34px) !important; font-weight: 900 !important; letter-spacing: -0.9px !important; line-height: 1.06 !important; color: #713b17 !important; }
            .balance-eye-btn { width: 28px !important; height: 28px !important; border-radius: 50% !important; background: rgba(255, 255, 255, 0.72) !important; border: 1px solid rgba(113, 59, 23, 0.14) !important; color: #4a3525 !important; }
            .balance-change { padding: 4px 8px !important; font-size: 10.5px !important; border-radius: 8px !important; background: rgba(233, 248, 240, 0.9) !important; }

            .vault-cta-row { gap: 8px !important; margin-top: 10px !important; }
            .vault-add-btn, .vault-send-btn { min-height: 36px !important; font-size: 11px !important; border-radius: 10px !important; }

            .vault-ledger-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 8px !important; margin-top: 11px !important; }
            .vault-ledger-cell, .vault-crypto-cell {
              padding: 10px 11px !important;
              border-radius: 13px !important;
              background: rgba(255, 255, 255, 0.9) !important;
              border: 1px solid rgba(231, 223, 209, 0.9) !important;
            }
            .vault-cell-top { gap: 5px !important; margin-bottom: 4px !important; }
            .vault-cell-icon { width: 24px !important; height: 24px !important; border-radius: 8px !important; }
            .vault-cell-label { font-size: 9.5px !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #78716c !important; }
            .vault-cell-pct { display: none !important; }
            .vault-cell-value { font-size: clamp(14px, 4.3vw, 17px) !important; font-weight: 850 !important; letter-spacing: -0.35px !important; color: #3d1f10 !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .vault-cell-sub { display: none !important; }
            .vault-mini-assets { display: none !important; }

            .quick-section .section-heading { margin-bottom: 8px !important; align-items: center !important; }
            .quick-section .section-heading h3 { font-size: 14px !important; font-weight: 800 !important; color: #713b17 !important; }
            .quick-section .section-heading p { display: none !important; }
            .quick-see-all-btn { font-size: 11px !important; font-weight: 700 !important; color: #713b17 !important; gap: 3px !important; }
            .quick-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 7px !important; }
            .quick-card {
              min-height: 0 !important;
              aspect-ratio: 1 / 1 !important;
              padding: 8px 5px !important;
              border-radius: 13px !important;
              gap: 6px !important;
              flex-direction: column !important;
              justify-content: center !important;
              background: #ffffff !important;
              border: 1px solid #ece8e1 !important;
            }
            .quick-icon { width: 34px !important; height: 34px !important; border-radius: 10px !important; flex-shrink: 0; }
            .quick-card-label { font-size: 9.5px !important; font-weight: 650 !important; line-height: 1.15 !important; text-align: center !important; color: #3d1f10 !important; white-space: normal !important; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
            .quick-arrow { display: none !important; }

            .card { padding: 12px !important; border-radius: 15px !important; }
            .transactions-card { padding: 12px 13px !important; border-radius: 16px !important; background: linear-gradient(180deg, #fbf4ea 0%, #ffffff 34%) !important; }
            .section-heading { margin-bottom: 6px !important; gap: 6px !important; }
            .section-heading h3 { font-size: 13.5px !important; font-weight: 800 !important; gap: 5px !important; color: #713b17 !important; }
            .section-heading p { font-size: 10px !important; margin-top: 1px !important; color: #8c857b !important; }
            .section-kicker { font-size: 7.5px !important; margin-bottom: 1.5px !important; }
            .text-button { font-size: 10.5px !important; gap: 3px !important; }
            .tx-heading-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
            .tx-count-pill { font-size: 10px !important; padding: 2px 7px !important; border-radius: 7px !important; background: #f2e4d3 !important; border-color: transparent !important; color: #4a2e19 !important; }
            .tx-dropdown-chip { padding: 4px 8px !important; font-size: 9.5px !important; border-radius: 7px !important; gap: 3px !important; }

            .transaction { min-height: 42px !important; gap: 8px !important; padding: 5px 6px !important; }
            .transaction-icon { width: 28px !important; height: 28px !important; border-radius: 8px !important; }
            .transaction-info strong { font-size: 10.5px !important; color: #3d1f10 !important; }
            .transaction-info span { font-size: 8.5px !important; }
            .transaction-amount { font-size: 10px !important; }
            .transaction-more { width: 18px !important; height: 18px !important; }
            .mobile-full-history-btn { min-height: 32px !important; font-size: 10px !important; margin-top: 8px !important; padding: 0 10px !important; }
            .empty-state { padding: 20px 8px !important; font-size: 11px !important; color: #9a948c !important; display: flex; flex-direction: column; align-items: center; gap: 6px; }
            .empty-state-icon { color: #b6b0a7; }

            .modal { padding: 20px 18px !important; border-radius: 16px !important; max-height: 88vh !important; }
            .modal-header { margin-bottom: 16px !important; }
            .modal-header h2 { font-size: 19px !important; color: #713b17 !important; }
            .coming-soon-modal { padding: 28px 20px 22px !important; }
            .coming-soon-modal h2 { font-size: 20px !important; color: #713b17 !important; }

            .app-footer { display: none !important; }
          }

          @media (max-width: 360px) {
            .app.drawer-open:not(.pane-or-modal-open) .main-content {
              margin-left: 60px !important;
              width: calc(100% - 60px) !important;
              max-width: calc(100% - 60px) !important;
              padding: 8px 8px 24px 4px !important;
            }
            .textured-balance-num { font-size: 26px !important; }
            .quick-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 5px !important; }
          }

          @media (min-width: 901px) {
            .mobile-only { display: none !important; }
            .mobile-nav-arrow-btn { display: none !important; }
            .vault-portfolio-subline { display: flex; align-items: center; gap: 8px; margin-top: 2px; }
            .vault-portfolio-inline-val { font-size: 13px; font-weight: 800; color: #3d1f10; }
          }

          .top-header {
            position: relative;
            z-index: 250;
            display: flex;
            width: 100%;
            margin-bottom: 24px;
            padding-bottom: 18px;
            border-bottom: 1px solid rgba(233, 231, 226, 0.9);
          }
          .header-inner-wrap { display: flex; align-items: center; justify-content: space-between; gap: 16px; width: 100%; position: relative; z-index: 250; }
          .header-left-cluster { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1; }
          .header-right-cluster { display: flex; align-items: center; gap: 10px; flex-shrink: 0; position: relative; z-index: 260; }
          @media (max-width: 900px) {
            .header-right-cluster { justify-content: flex-end; width: auto; }
          }

          .header-title-block { display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1; }

          .header-wallet-badge { display: flex; align-items: center; gap: 6px; padding: 9px 14px; background: #fff; border: 1px solid var(--border); border-radius: 11px; font-size: 12px; font-weight: 750; color: var(--brown); box-shadow: var(--shadow); white-space: nowrap; cursor: pointer; }
          .header-wallet-badge:hover { border-color: #c9b097; }

          .mobile-actions-dropdown-wrap { position: relative; z-index: 280; }
          .mobile-actions-popover { position: absolute; top: calc(100% + 8px); right: 0; z-index: 320; width: min(235px, calc(100vw - 32px)); padding: 12px; background: #fff; border: 1px solid var(--border); border-radius: 13px; box-shadow: 0 18px 48px rgba(26, 27, 28, 0.2); animation: paneFadeIn 0.15s ease-out; }
          .mobile-popover-wallet-info { display: flex; flex-direction: column; gap: 3px; padding: 8px 10px; background: #f9f5f0; border-radius: 9px; margin-bottom: 8px; cursor: pointer; }
          .mobile-popover-label { display: flex; align-items: center; gap: 5px; color: var(--muted); font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
          .mobile-popover-wallet-info strong { color: var(--brown); font-size: 13px; font-weight: 800; }
          .mobile-popover-action-item { display: flex; align-items: center; gap: 8px; width: 100%; height: 34px; padding: 0 8px; background: transparent; border-radius: 8px; color: #3d1f10; font-size: 11px; font-weight: 700; text-align: left; cursor: pointer; }
          .mobile-popover-action-item:hover { background: #f4f1ec; color: var(--brown); }
          .mobile-popover-notif-header { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 8px; margin-top: 2px; }
          .mobile-popover-notif-title { display: inline-flex; align-items: center; gap: 6px; color: #3d1f10; font-size: 10.5px; font-weight: 700; }
          .mobile-popover-mark-all { padding: 2px 6px; border-radius: 6px; background: #f4f1ec; color: var(--brown); font-size: 9.5px; font-weight: 750; cursor: pointer; }
          .mobile-popover-mark-all:hover { background: #eae4da; }
          .mobile-notif-dropdown-box { margin-top: 4px; }
          .mobile-notif-dropdown-toggle {
            width: 100%;
            height: 28px;
            padding: 0 8px;
            border-radius: 7px;
            background: #f5f2ec;
            border: 1px solid #e6dfd3;
            color: var(--brown);
            font-size: 10px;
            font-weight: 750;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            cursor: pointer;
          }
          .mobile-notif-dropdown-toggle:hover { background: #ede7dc; }
          .mobile-notif-preview-list { display: flex; flex-direction: column; gap: 5px; margin-top: 5px; max-height: 130px; overflow-y: auto; }
          .mobile-notif-mini { display: flex; flex-direction: column; gap: 2px; padding: 6px 8px; border-radius: 8px; background: #faf8f4; border: 1px solid #ece6dc; cursor: pointer; }
          .mobile-notif-mini strong { font-size: 10px; color: #3d1f10; }
          .mobile-notif-mini span { font-size: 9px; color: var(--muted); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .mobile-popover-divider { height: 1px; background: #f0ede6; margin: 6px 0; }
          .mobile-popover-user-row { display: flex; align-items: center; gap: 8px; padding: 4px; }
          .mobile-user-details { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
          .mobile-user-details strong { color: #3d1f10; font-size: 11.5px; font-weight: 750; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .mobile-user-details span { color: var(--muted); font-size: 9.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .mobile-popover-settings-btn { display: flex; align-items: center; gap: 7px; width: 100%; height: 34px; margin-top: 6px; padding: 0 8px; background: #f4f1ec; border-radius: 8px; color: var(--brown); font-size: 10.5px; font-weight: 700; cursor: pointer; }
          .mobile-popover-signout-btn { display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; height: 34px; margin-top: 6px; padding: 0 8px; background: #fff3f2; border: 1px solid #f7d4d1; border-radius: 8px; color: #c53030; font-size: 10.5px; font-weight: 750; cursor: pointer; }
          .mobile-popover-signout-btn:hover { background: #ffe5e3; }

          .header-primary { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 40px; padding: 0 16px; border-radius: 11px; color: #fff; background: var(--brown); font-size: 12px; font-weight: 700; box-shadow: 0 4px 12px #713b1720; transition: background .18s, transform .18s; cursor: pointer; white-space: nowrap; }
          .header-primary:hover { background: #542a12; transform: translateY(-1px); }

          .header-popover-wrap { position: relative; z-index: 270; }
          .icon-button { display: grid; place-items: center; position: relative; width: 40px; height: 40px; border: 1px solid var(--border); border-radius: 11px; color: #555b63; background: #fff; box-shadow: var(--shadow); cursor: pointer; transition: background .15s; }
          .icon-button:hover, .icon-button.active { background: #f4f0e9; color: var(--brown); }
          .notification-dot { position: absolute; top: 10px; right: 10px; width: 6px; height: 6px; border: 2px solid white; border-radius: 50%; background: #df5c57; }

          .account-pill-button { display: flex; align-items: center; gap: 8px; height: 40px; color: #3d1f10; background: #fff; border: 1px solid var(--border); padding: 0 12px 0 4px; border-radius: 24px; font-size: 12px; font-weight: 700; cursor: pointer; box-shadow: var(--shadow); }
          .account-pill-button:hover { border-color: #d0c5b8; }
          .avatar-button { width: 32px; height: 32px; border: 2px solid white; box-shadow: 0 0 0 1px var(--border); display: grid; place-items: center; border-radius: 50%; color: #fff; background: linear-gradient(145deg, #b48a68, #6d4935); font-size: 10.5px; font-weight: 800; flex-shrink: 0; overflow: hidden; }
          .avatar-button.has-photo { padding: 0; background: #fff; }

          .header-popover { position: absolute; top: calc(100% + 10px); right: 0; z-index: 300; width: 224px; padding: 16px; border: 1px solid #dfd7cb; border-radius: 14px; background: #ffffff; box-shadow: 0 20px 52px rgba(24, 18, 12, 0.2); animation: paneFadeIn 0.15s ease-out; }
          .header-popover strong { display: block; font-size: 12.5px; color: #3d1f10; font-weight: 800; }
          .header-popover p { margin: 4px 0 0; color: var(--muted); font-size: 11px; line-height: 1.45; word-break: break-word; }
          .header-popover button { margin-top: 10px; width: 100%; height: 34px; padding: 0 10px; border-radius: 8px; background: #f4f1ec; color: var(--brown); font-size: 11px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; transition: background 0.15s ease; }
          .header-popover button:hover { background: #eae4da; }
          .header-popover button.popover-signout-btn { margin-top: 6px; background: #fff3f2; border: 1px solid #f6d3d0; color: #c53030; }
          .header-popover button.popover-signout-btn:hover { background: #ffe4e2; }
          .account-popover { width: 220px; }

          .notifications-popover { width: 292px; padding: 14px; }
          .notif-popover-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
          .notif-popover-header > div { display: flex; align-items: center; gap: 6px; }
          .notif-unread-badge { padding: 2px 7px; border-radius: 999px; background: #f7eee3; color: var(--brown); font-size: 9.5px; font-weight: 800; }
          .header-popover button.notif-mark-all-btn { margin-top: 0; width: auto; height: auto; padding: 3px 7px; background: transparent; color: var(--brown); font-size: 10px; font-weight: 750; }
          .header-popover button.notif-mark-all-btn:hover { background: #f4f1ec; }
          .notif-chevron { transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1); flex-shrink: 0; }
          .notif-chevron.is-rotated { transform: rotate(180deg); }
          .notif-list { display: flex; flex-direction: column; gap: 6px; max-height: 250px; overflow-y: auto; }
          .header-popover button.notif-item-btn { margin-top: 0; height: auto; padding: 9px 10px; border-radius: 10px; background: #faf8f4; border: 1px solid #ece6dc; color: #3d1f10; display: flex; flex-direction: column; align-items: flex-start; text-align: left; gap: 3px; }
          .header-popover button.notif-item-btn.is-unread { background: #fcf7ef; border-color: #e4d2b8; }
          .header-popover button.notif-item-btn:hover { background: #f4ede2; }
          .notif-item-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; }
          .notif-item-title { font-size: 11px; font-weight: 800; color: #3d1f10; }
          .notif-item-time { font-size: 9.5px; font-weight: 600; color: var(--muted); flex-shrink: 0; }
          .notif-item-msg { font-size: 10.5px; font-weight: 500; color: #5b626d; line-height: 1.38; text-align: left; }

          .content-container { width: 100%; max-width: 100%; flex: 1; position: relative; z-index: 10; }
          .dashboard-grid { display: flex; flex-direction: column; gap: 22px; width: 100%; max-width: 100%; }
          .dashboard-balance-row, .dashboard-sub-grid { display: flex; flex-direction: column; gap: 22px; width: 100%; max-width: 100%; }
          .dashboard-balance-row { position: relative; z-index: 20; }
          .dashboard-sub-grid { position: relative; z-index: 10; }
          @media (max-width: 900px) {
            .dashboard-grid { gap: 11px; }
            .dashboard-balance-row, .dashboard-sub-grid { gap: 11px; }
          }

          .card { min-width: 0; max-width: 100%; padding: 24px 26px; border: 1px solid var(--border); border-radius: 16px; background: var(--card); box-shadow: var(--shadow); width: 100%; }

          .section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 18px; }
          .section-heading h3 { display: flex; align-items: center; gap: 8px; margin: 0; color: #713b17; font-size: 15.5px; font-weight: 800; letter-spacing: -.25px; }
          .section-heading p { margin: 4px 0 0; color: #969ba2; font-size: 11.5px; line-height: 1.5; }
          .section-kicker { display: inline-flex; align-items: center; gap: 5px; margin-bottom: 6px; color: #8c522b; font-size: 9.5px; font-weight: 800; letter-spacing: .8px; text-transform: uppercase; }
          .text-button { display: inline-flex; align-items: center; gap: 5px; padding: 4px 0; color: var(--brown); background: transparent; white-space: nowrap; font-size: 11.5px; font-weight: 700; cursor: pointer; }
          .text-button:hover { color: #a2612d; }

          .luxury-vault-card {
            position: relative;
            overflow: visible;
            padding: 24px 26px;
            border-radius: 16px;
            color: var(--brown-dark);
            background: var(--card);
            border: 1px solid var(--border);
            box-shadow: var(--shadow);
            width: 100%;
            max-width: 100%;
            z-index: 20;
          }
          .luxury-vault-card.dropdown-active {
            z-index: 120;
          }

          .vault-title-stack { display: flex; flex-direction: column; gap: 4px; }
          .vault-top-actions { display: flex; align-items: center; gap: 7px; }
          .vault-pill-tag {
            display: inline-flex; align-items: center; gap: 6px; width: fit-content;
            padding: 4px 10px; border-radius: 999px; background: #f6efe6;
            border: 1px solid #e6d8c6; color: var(--brown);
            font-size: 9px; font-weight: 800; letter-spacing: 1.5px;
          }
          .vault-pulse-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--green); }
          .balance-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; position: relative; z-index: 50; }

          .balance-currency-switcher-wrap { position: relative; z-index: 60; }
          .balance-currency-trigger {
            display: flex; align-items: center; gap: 6px; padding: 6px 11px;
            border: 1px solid var(--border); border-radius: 10px;
            color: #3d1f10; background: #faf9f6; font-size: 11px; font-weight: 700; cursor: pointer;
            transition: background 0.15s ease, border-color 0.15s ease;
          }
          .balance-currency-trigger:hover { background: #f3efe8; border-color: #d6c8b6; }
          .balance-currency-popover {
            position: absolute; right: 0; top: calc(100% + 8px); width: min(215px, calc(100vw - 32px)); background: #ffffff;
            border: 1px solid #dfd7cb; border-radius: 14px; padding: 10px;
            box-shadow: 0 20px 48px rgba(37, 30, 22, 0.16); z-index: 160; animation: paneFadeIn 0.15s ease-out;
          }
          .popover-title { display: block; color: var(--muted); font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 8px; padding-left: 6px; }
          .popover-list { display: flex; flex-direction: column; gap: 3px; max-height: 250px; overflow-y: auto; }
          .popover-item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 10px; background: transparent; border-radius: 8px; text-align: left; cursor: pointer; color: #3d1f10; }
          .popover-item:hover, .popover-item.active { background: #f6efe6; color: var(--brown); }
          .popover-item-text { display: flex; flex-direction: column; gap: 1px; flex: 1; }
          .popover-item-text strong { font-size: 12px; font-weight: 750; color: #3d1f10; }
          .popover-item-text small { font-size: 9.5px; color: var(--muted); }
          .popover-symbol { color: var(--brown); font-size: 12px; font-weight: 800; }

          .vault-hero-row {
            position: relative; z-index: 2;
            display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap;
            gap: 14px; margin-top: 14px; padding-bottom: 14px;
            border-bottom: 1px solid #f0ece4;
          }
          .vault-hero-amount-wrap {
            display: flex; flex-direction: column; gap: 4px; min-width: 0;
          }
          .vault-hero-eyebrow {
            font-size: 9.5px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase;
            color: #8c522b;
          }
          .textured-balance-num {
            margin: 0;
            font-family: var(--font-ledger);
            font-size: clamp(32px, 3.6vw, 44px);
            font-weight: 900;
            letter-spacing: -1.1px;
            line-height: 1.04;
            color: #713b17;
            animation: cardNextBrownGlow 2.8s ease-in-out infinite;
          }
          .textured-sub-num {
            font-family: var(--font-ledger);
            font-weight: 800;
            color: #713b17;
          }
          .lean-meta-cluster { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-bottom: 2px; }
          .balance-eye-btn { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--border); background: #faf9f6; color: #555b63; cursor: pointer; }
          .balance-eye-btn:hover { background: #f3efe8; color: var(--brown); }
          .balance-change { display: inline-flex; align-items: center; gap: 4px; padding: 5px 9px; border-radius: 7px; color: #139768; background: #e9f8f0; font-size: 11px; font-weight: 700; }

          .vault-ledger-grid {
            position: relative; z-index: 2; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px; margin-top: 14px;
          }
          .vault-ledger-cell, .vault-crypto-cell {
            padding: 13px 15px; border-radius: 12px; cursor: pointer; min-width: 0;
            transition: border-color 0.16s ease, background 0.16s ease;
          }
          .vault-ledger-cell {
            background: #faf9f6; border: 1px solid var(--border);
          }
          .vault-ledger-cell:hover { background: #f6f2ea; border-color: #d7c8b6; }
          .wallet-ledger-trigger {
            display: block; width: 100%; text-align: left; font: inherit; color: inherit; cursor: pointer;
          }
          .wallet-ledger-trigger:focus-visible { outline: 3px solid rgba(141, 82, 38, 0.24); outline-offset: 3px; }
          .wallet-detail-backdrop {
            position: fixed; inset: 0; z-index: 1200; display: grid; place-items: center;
            padding: 20px; background: rgba(25, 19, 14, 0.48); backdrop-filter: blur(7px);
            animation: walletPaneFade 180ms ease-out;
          }
          .wallet-detail-pane {
            width: min(460px, 100%); padding: 24px; border: 1px solid rgba(255,255,255,.75);
            border-radius: 22px; background: linear-gradient(145deg, #fffefa 0%, #f8f3ea 100%);
            box-shadow: 0 24px 80px rgba(35, 22, 12, .24); animation: walletPanePop 220ms cubic-bezier(.2,.8,.2,1);
          }
          .wallet-detail-header, .wallet-detail-heading, .wallet-detail-account, .wallet-detail-actions { display: flex; align-items: center; }
          .wallet-detail-header { justify-content: space-between; gap: 14px; margin-bottom: 20px; }
          .wallet-detail-heading { gap: 12px; }
          .wallet-detail-icon { width: 42px; height: 42px; display: grid; place-items: center; border-radius: 13px; color: #80502c; background: #f1e6d8; }
          .wallet-detail-eyebrow { display: block; color: #8b7867; font-size: 10px; font-weight: 800; letter-spacing: .09em; text-transform: uppercase; }
          .wallet-detail-heading h3 { margin: 3px 0 0; color: #3d1f10; font-size: 18px; font-weight: 850; }
          .wallet-detail-close { width: 34px; height: 34px; display: grid; place-items: center; border: 1px solid #e9dfd2; border-radius: 10px; background: #fff; color: #6b5848; cursor: pointer; }
          .wallet-detail-total { padding: 20px; border-radius: 16px; color: #fff; background: linear-gradient(120deg, #89512b, #4c2814); box-shadow: 0 10px 22px rgba(91, 48, 22, .18); }
          .wallet-detail-total span, .wallet-detail-total small { display: block; color: rgba(255,255,255,.76); font-size: 11px; }
          .wallet-detail-total strong { display: block; margin: 8px 0 5px; font-size: clamp(26px, 6vw, 34px); font-weight: 900; letter-spacing: -.8px; }
          .wallet-detail-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 12px 0; }
          .wallet-detail-stat { min-width: 0; padding: 14px; border: 1px solid #ece3d8; border-radius: 13px; background: rgba(255,255,255,.8); }
          .wallet-detail-stat span { display: block; margin-bottom: 6px; color: #817365; font-size: 10px; font-weight: 700; }
          .wallet-detail-stat strong { display: block; overflow-wrap: anywhere; color: #3d1f10; font-size: 16px; font-weight: 850; }
          .wallet-detail-account { gap: 11px; padding: 14px 2px; }
          .wallet-detail-account-icon { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 10px; background: #f0eee8; color: #80502c; }
          .wallet-detail-account div { flex: 1; min-width: 0; }
          .wallet-detail-account strong, .wallet-detail-account small { display: block; }
          .wallet-detail-account strong { color: #3d1f10; font-size: 12px; }
          .wallet-detail-account small { margin-top: 3px; color: #817365; font-size: 10px; }
          .wallet-detail-copy { width: 32px; height: 32px; display: grid; place-items: center; border: 1px solid #e9dfd2; border-radius: 9px; background: #fff; color: #80502c; cursor: pointer; }
          .wallet-detail-actions { gap: 10px; }
          .wallet-detail-actions button { flex: 1; min-height: 42px; justify-content: center; }
          @keyframes walletPaneFade { from { opacity: 0; } to { opacity: 1; } }
          @keyframes walletPanePop { from { opacity: 0; transform: translateY(10px) scale(.975); } to { opacity: 1; transform: translateY(0) scale(1); } }
          @media (max-width: 520px) { .wallet-detail-pane { padding: 18px; border-radius: 18px; } .wallet-detail-total { padding: 17px; } }
          @media (prefers-reduced-motion: reduce) { .wallet-detail-backdrop, .wallet-detail-pane { animation: none !important; } }

          .vault-crypto-cell {
            background: #fcfaf6; border: 1px solid #e7dfd1;
          }
          .vault-crypto-cell:hover { background: #f8f3ea; border-color: #d4c0a3; }

          .vault-cell-top { display: flex; align-items: center; gap: 7px; margin-bottom: 6px; min-width: 0; }
          .vault-cell-icon { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; flex-shrink: 0; }
          .vault-cell-icon.cash { background: #f1ede6; color: var(--brown); }
          .vault-cell-icon.crypto { background: #fff1dc; color: #c57c23; }
          .vault-cell-label { font-size: 10.5px; color: #5a606a; font-weight: 650; flex: 1; min-width: 0; }
          .vault-cell-pct { font-size: 10px; font-weight: 750; color: var(--muted); flex-shrink: 0; }
          .vault-cell-pct.gold { color: var(--brown); }

          .vault-cell-value {
            display: block;
            font-family: var(--font-ledger);
            font-size: 21px;
            font-weight: 800;
            color: #3d1f10;
            letter-spacing: -0.45px;
            line-height: 1.08;
          }
          .vault-cell-sub { display: block; margin-top: 5px; font-size: 9.5px; color: var(--muted); }

          .vault-mini-assets { display: flex; align-items: center; gap: 5px; margin-top: 7px; flex-wrap: wrap; }
          .vault-asset-chip {
            display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px;
            border-radius: 6px; background: #ffffff; border: 1px solid #e6dfd3;
            font-size: 9px; font-weight: 700; color: #3d1f10;
          }

          .balance-button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px; padding: 0 18px; border: 1px solid var(--border); border-radius: 10px; color: var(--brown); background: #faf9f6; font-size: 12px; font-weight: 600; transition: background .18s; cursor: pointer; }
          .balance-button:hover { background: #f3efe8; }

          .quick-section { min-width: 0; width: 100%; max-width: 100%; }
          .quick-section .section-heading { margin-bottom: 14px; }
          .quick-grid { display: grid; grid-template-columns: repeat(3, minmax(150px, 1fr)); gap: 20px; width: 100%; max-width: 900px; margin: 0; align-items: stretch; justify-content: start; }\n          @media (max-width: 520px) { .quick-grid { max-width: 100%; gap: 10px; } .quick-card { border-radius: 12px; } .quick-icon { width: 36px; height: 36px; } .quick-card-label { font-size: 11px; } }
          .quick-card { position: relative; display: flex; align-items: center; flex-direction: column; justify-content: center; gap: 10px; min-width: 0; min-height: 0; aspect-ratio: 1 / 1; padding: 12px 9px; border: 1px solid var(--border); border-radius: 15px; color: #3d1f10; background: white; box-shadow: var(--shadow); transition: transform .18s, box-shadow .18s, border-color .18s; width: 100%; cursor: pointer; }
          .quick-card:hover { transform: translateY(-2px); border-color: #d7c1a8; box-shadow: 0 10px 22px #2d21140c; }
          .quick-card-label { font-size: 12px; font-weight: 700; text-align: center; color: #3d1f10; }
          .quick-icon { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 12px; }
          .quick-icon.blue { color: #3b82f6; background: #e8f1ff; }
          .quick-icon.green { color: #169b6b; background: #e6f7ef; }
          .quick-icon.orange { color: #c57c23; background: #fff1dc; }
          .quick-icon.purple { color: #8160c7; background: #f0eaff; }
          .quick-arrow { position: absolute; top: 10px; right: 10px; color: #b9b6b0; opacity: 0; transition: opacity .18s; }
          .quick-card:hover .quick-arrow { opacity: 1; }

          @media (min-width: 901px) {
            .quick-section { width: 100%; }
            .quick-grid {
              display: grid;
              grid-template-columns: repeat(7, minmax(0, 112px));
              justify-content: space-between;
              align-items: start;
              column-gap: 12px;
              row-gap: 0;
              width: 100%;
              max-width: none;
              margin: 0;
            }
            .quick-card {
              width: 100%;
              max-width: 112px;
              aspect-ratio: 1 / 1;
              justify-self: center;
            }
          }

          .quick-card {
            transform: translateY(0) scale(1);
            transform-origin: center;
            transition:
              transform 220ms cubic-bezier(0.2, 0.75, 0.25, 1),
              box-shadow 220ms ease,
              border-color 220ms ease,
              background-color 220ms ease;
            will-change: transform;
          }
          .quick-card:hover {
            transform: translateY(-5px) scale(1.025);
            border-color: #cda982;
            box-shadow: 0 12px 26px rgba(61, 31, 16, 0.12);
            background-color: #fffefd;
            z-index: 1;
          }
          .quick-card:focus-visible {
            outline: 3px solid rgba(141, 82, 38, 0.28);
            outline-offset: 3px;
          }
          .quick-card:hover .quick-icon {
            transform: translateY(-1px) scale(1.06);
          }
          .quick-icon {
            transition: transform 220ms cubic-bezier(0.2, 0.75, 0.25, 1);
          }
          @media (prefers-reduced-motion: reduce) {
            .quick-card, .quick-icon {
              transition: none !important;
              transform: none !important;
            }
          }

          .quick-icon.neutral { color: #8b542c; background: #f8efe5; }
          .quick-services-backdrop {
            position: fixed; inset: 0; z-index: 2147483000; display: flex; align-items: center;
            justify-content: center; padding: 22px; background: rgba(25, 20, 15, .48);
            backdrop-filter: blur(5px); animation: quickServicesFade .18s ease-out;
          }
          .quick-services-modal {
            position: relative; z-index: 1; width: min(620px, 100%); max-height: 88vh; overflow-y: auto;
            padding: 25px; border: 1px solid #eadfd1; border-radius: 20px;
            background: #fffdfa; box-shadow: 0 24px 80px rgba(25, 20, 15, .24);
            animation: quickServicesPop .2s ease-out;
          }
          .quick-services-modal-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 22px; }
          .quick-services-kicker { color: #a16b3d; font-size: 9px; font-weight: 850; letter-spacing: 1.5px; }
          .quick-services-modal-header h2 { margin: 5px 0 4px; color: #3d1f10; font-size: 23px; font-weight: 850; letter-spacing: -.6px; }
          .quick-services-modal-header p { margin: 0; color: #858078; font-size: 12px; }
          .quick-services-close { display: grid; place-items: center; width: 36px; height: 36px; flex: 0 0 auto; border: 1px solid #eee7de; border-radius: 11px; color: #65594d; background: #fff; cursor: pointer; }
          .quick-services-close:hover { color: #3d1f10; background: #f7f1e9; }
          .quick-services-modal-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 11px; }
          .quick-services-modal-item { position: relative; display: flex; min-width: 0; min-height: 120px; flex-direction: column; align-items: center; justify-content: center; gap: 11px; padding: 15px 9px; border: 1px solid #eee7de; border-radius: 14px; color: #3d1f10; background: #fff; font-size: 11px; font-weight: 750; cursor: pointer; transition: transform .18s, border-color .18s, box-shadow .18s; }
          .quick-services-modal-item:hover { transform: translateY(-2px); border-color: #d7c1a8; box-shadow: 0 9px 22px rgba(61,31,16,.08); }
          .quick-services-modal-item .quick-icon { width: 48px; height: 48px; }
          .quick-services-modal-arrow { position: absolute; top: 10px; right: 10px; color: #b9b6b0; opacity: 0; }
          .quick-services-modal-item:hover .quick-services-modal-arrow { opacity: 1; }
          @keyframes quickServicesFade { from { opacity: 0; } to { opacity: 1; } }
          @keyframes quickServicesPop { from { opacity: 0; transform: translateY(8px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
          @media (max-width: 560px) {
            .quick-services-backdrop { padding: 13px; align-items: center; }
            .quick-services-modal { padding: 19px 15px; border-radius: 17px; }
            .quick-services-modal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
            .quick-services-modal-item { min-height: 105px; }
          }
          @media (prefers-reduced-motion: reduce) { .quick-services-backdrop, .quick-services-modal { animation: none; } }

          .transactions-card {
            padding: 20px 24px;
            border-radius: 16px;
            border: 1px solid var(--border);
            background: var(--card);
            box-shadow: var(--shadow);
            transition: border-color 0.25s ease, box-shadow 0.25s ease;
          }
          .transactions-card.is-open {
            border-color: #d6c3ab;
            box-shadow: 0 14px 32px rgba(45, 33, 20, 0.065);
          }
          .transaction-heading {
            margin-bottom: 0 !important;
            align-items: center;
            padding: 4px 2px;
            border-radius: 12px;
            cursor: pointer;
            user-select: none;
            transition: background 0.18s ease;
          }
          .transaction-heading:hover {
            background: rgba(113, 59, 23, 0.035);
          }
          .tx-heading-left { min-width: 0; }
          .tx-heading-title-row { display: flex; align-items: center; gap: 8px; }
          .tx-heading-right { display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; }
          .tx-count-pill {
            padding: 2px 8px;
            border-radius: 999px;
            background: #f6efe6;
            border: 1px solid #e6d8c6;
            color: var(--brown);
            font-size: 10px;
            font-weight: 800;
            line-height: 1.3;
          }
          .tx-dropdown-chip {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 6px 11px;
            border-radius: 9px;
            background: #f7f3ed;
            border: 1px solid #e7dfd3;
            color: var(--brown);
            font-size: 11px;
            font-weight: 750;
            white-space: nowrap;
            flex-shrink: 0;
            transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
          }
          .transaction-heading:hover .tx-dropdown-chip {
            background: #f0e8dc;
            border-color: #d4c0a5;
          }
          .tx-chevron-icon {
            transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
          }
          .tx-chevron-icon.is-rotated {
            transform: rotate(180deg);
          }

          .tx-collapse {
            display: grid;
            grid-template-rows: 0fr;
            opacity: 1;
            transition:
              grid-template-rows 0.36s cubic-bezier(0.22, 1, 0.36, 1);
          }
          .tx-collapse.is-open {
            grid-template-rows: 1fr;
            opacity: 1;
          }
          .tx-collapse-inner {
            overflow: hidden;
          }
          .tx-collapse.is-open .tx-collapse-inner {
            padding-top: 12px;
          }

          .transactions-list { display: flex; flex-direction: column; gap: 2px; }
          .tx-stagger-item {
            opacity: 1;
            transform: translateY(-4px);
            transition:
              transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
              background 0.14s ease;
          }
          .tx-collapse.is-open .tx-stagger-item {
            opacity: 1;
            transform: translateY(0);
          }
          .tx-expand-all-btn {
            width: 100%;
            margin-top: 12px;
            background: #f5f3ef;
            color: var(--brown);
            border: 1px solid #e7dfd3;
            font-weight: 750;
          }
          .tx-expand-all-btn:hover {
            background: #ede7dd;
          }

          .transaction { display: flex; align-items: center; gap: 14px; min-height: 60px; border-bottom: 1px solid #f0efec; padding: 6px 8px; border-radius: 10px; min-width: 0; cursor: pointer; }
          .transaction:hover { background: #f9f6f1; }
          .transaction:last-child { border-bottom: 0; }
          .transaction-icon { display: grid; place-items: center; flex: 0 0 auto; width: 40px; height: 40px; border-radius: 11px; }
          .transaction-icon.debit { color: #d7655e; background: #fff0ed; }
          .transaction-icon.credit { color: #149b6b; background: #e9f8f0; }
          .transaction-info { display: flex; flex: 1; flex-direction: column; gap: 3px; min-width: 0; }
          .transaction-info strong { overflow: hidden; color: #3d1f10; font-size: 12px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
          .transaction-info span { color: #989ca2; font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .transaction-info i { padding: 0 2px; font-style: normal; }
          .transaction-amount { flex: 0 0 auto; font-size: 12px; font-weight: 750; white-space: nowrap; }
          .transaction-amount.credit { color: var(--green); }
          .transaction-amount.debit { color: #3d1f10; }
          .transaction-more { display: grid; place-items: center; flex: 0 0 auto; width: 28px; height: 28px; color: #a4a6a7; background: transparent; border-radius: 7px; cursor: pointer; transition: background 0.14s ease, color 0.14s ease; }
          .transaction-more:hover { background: #efeae2; color: var(--brown); }
          .empty-state { padding: 20px 10px; color: var(--muted); font-size: 11.5px; text-align: center; }

          .app-footer { display: flex; justify-content: space-between; gap: 12px; margin-top: 32px; padding: 18px 0 0; border-top: 1px solid #e9e6df; color: #a0a19d; font-size: 10.5px; width: 100%; box-sizing: border-box; }
          .app-footer span:last-child { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; justify-content: center; }
          .app-footer i { width: 4px; height: 4px; border-radius: 50%; background: #c6a77e; }

          .modal-overlay { position: fixed; inset: 0; z-index: 400; display: flex; align-items: center; justify-content: center; padding: 18px; background: #17130fc4; backdrop-filter: blur(5px); }
          .modal-overlay.closing { opacity: 0; transition: opacity 0.2s ease; }
          .modal { position: relative; width: min(100%, 430px); max-height: min(88vh, 660px); overflow-y: auto; padding: 24px 26px; border: 1px solid #ebe6dd; border-radius: 18px; background: #fff; box-shadow: 0 24px 72px rgba(20, 14, 8, 0.22); }
          .modal-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 18px; }
          .modal-kicker { color: #8c522b; font-size: 9.5px; font-weight: 800; letter-spacing: 1.1px; display: block; }
          .modal-header h2 { margin: 5px 0 4px; color: #713b17; font-size: 20px; font-weight: 850; letter-spacing: -.4px; }
          .modal-header p { margin: 0; color: #858b95; font-size: 11.5px; line-height: 1.5; }
          .modal-close { display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 auto; border-radius: 10px; color: #666b72; background: #f5f3ef; cursor: pointer; transition: background 0.15s ease, color 0.15s ease; }
          .modal-close:hover { background: #eae5dc; color: #3d1f10; }
          .modal-submit { display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 44px; padding: 0 18px; border-radius: 11px; color: white; background: var(--brown); font-size: 12px; font-weight: 700; transition: .18s; cursor: pointer; }
          .modal-submit:hover:not(:disabled) { background: #582d11; }

          .fund-modal-body { display: flex; flex-direction: column; gap: 14px; text-align: center; }
          .fund-account-box { padding: 16px; background: #fdfbf7; border-radius: 14px; border: 1px solid #eae5de; }
          .fund-account-kicker { font-size: 9.5px; color: #8c522b; font-weight: 800; letter-spacing: 1px; display: block; margin-bottom: 6px; }
          .fund-account-number { font-size: 21px; font-family: monospace; color: #3d1f10; font-weight: 800; letter-spacing: 0.5px; }
          .fund-account-meta { font-size: 11.5px; color: #6b7280; display: block; margin-top: 6px; }

          .tx-receipt-card { background: #f9f6f0; border: 1px solid #ece6dc; padding: 15px 16px; border-radius: 13px; margin-bottom: 18px; display: flex; flex-direction: column; gap: 10px; }
          .tx-receipt-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
          .tx-receipt-row > span:first-child { color: #858b95; font-size: 11.5px; }

          .funds-arrival-toast {
            position: fixed;
            top: 22px;
            right: 24px;
            z-index: 9999;
            width: min(360px, calc(100vw - 32px));
            overflow: hidden;
            display: flex;
            align-items: center;
            gap: 13px;
            padding: 15px 17px;
            border: 1px solid rgba(34, 197, 94, 0.22);
            border-radius: 18px;
            color: #123d2a;
            background: rgba(248, 255, 250, 0.97);
            box-shadow: 0 18px 55px rgba(12, 68, 39, 0.18);
            backdrop-filter: blur(14px);
            animation: fundsToastEnter 480ms cubic-bezier(.2,.8,.2,1) both;
            pointer-events: none;
          }
          .funds-arrival-water {
            position: relative;
            flex: 0 0 48px;
            width: 48px;
            height: 48px;
            display: grid;
            place-items: center;
            border-radius: 15px;
            color: #fff;
            background: linear-gradient(145deg, #35c987, #087c52);
            box-shadow: 0 8px 20px rgba(13, 148, 89, .25);
          }
          .funds-arrival-water svg { position: relative; z-index: 2; }
          .funds-arrival-drop {
            position: absolute;
            top: -15px;
            width: 5px;
            height: 11px;
            border-radius: 8px 8px 8px 1px;
            background: #69e5b0;
            opacity: 0;
            transform: rotate(35deg);
            animation: fundsDropFall 850ms ease-in infinite;
            animation-delay: var(--drop-delay, 0ms);
          }
          .funds-arrival-copy { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
          .funds-arrival-copy strong { font-size: 13px; font-weight: 850; letter-spacing: -.2px; }
          .funds-arrival-copy span { font-size: 11px; color: #557364; }
          .funds-arrival-copy b { color: #07834f; font-size: 15px; font-weight: 900; font-variant-numeric: tabular-nums; }
          @keyframes fundsToastEnter {
            from { opacity: 0; transform: translate3d(0,-14px,0) scale(.97); }
            to { opacity: 1; transform: translate3d(0,0,0) scale(1); }
          }
          @keyframes fundsDropFall {
            0% { opacity: 0; transform: translateY(-8px) rotate(35deg) scale(.8); }
            20% { opacity: .95; }
            100% { opacity: 0; transform: translateY(58px) rotate(35deg) scale(.55); }
          }
          @media (prefers-reduced-motion: reduce) {
            .funds-arrival-toast, .funds-arrival-drop { animation: none !important; }
          }

          .coming-soon-modal { text-align: center; padding: 34px 26px 26px; }
          .coming-soon-modal .modal-close { position: absolute; top: 16px; right: 16px; }
          .coming-soon-icon-badge { display: grid; place-items: center; width: 56px; height: 56px; margin: 0 auto 16px; background: #f7eee3; color: var(--brown); border-radius: 16px; box-shadow: 0 8px 20px rgba(113, 59, 23, 0.1); }
          .coming-soon-modal h2 { margin: 6px 0 8px; font-size: 21px; font-weight: 850; color: #713b17; letter-spacing: -0.35px; }
          .coming-soon-modal p { color: var(--muted); font-size: 12px; line-height: 1.55; margin-bottom: 18px; }
          .notify-form { display: flex; flex-direction: column; gap: 10px; }
          .notify-form input { width: 100%; height: 44px; padding: 0 14px; border: 1px solid #dedbd4; border-radius: 10px; font-size: 12px; outline: 0; }
          .notify-form input:focus { border-color: var(--brown); box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.12); }
          .success-notify-box { display: flex; align-items: center; gap: 10px; padding: 13px 14px; background: #e9f8f0; color: #139768; border-radius: 11px; font-size: 11.5px; font-weight: 650; text-align: left; line-height: 1.45; }



        `}</style>

        <div
          className={`app ${mobileOpen ? "drawer-open" : ""} ${
            hasAnyModalOrPaneOpen ? "pane-or-modal-open" : ""
          }`}
        >
          <Sidebar
            activePage={activePage}
            setActivePage={(page) => {
              navigateSafe(page);
              triggerMobileFunctionLabel(page);
            }}
            onGoToCardGod={handleGoToCardGod}
            mobileOpen={mobileOpen && !hasAnyModalOrPaneOpen}
            closeMobile={() => {
              setMobileOpen(false);
              setMobileNavToastLabel("");
            }}
            collapsed={sidebarCollapsed}
            setCollapsed={setSidebarCollapsed}
            onSignOut={handleSignOut}
            currentUser={currentUser}
            onRequireAuth={handleGoToAuth}
          />

          {fundsArrival && (
            <div
              key={fundsArrival.id}
              className="funds-arrival-toast"
              role="status"
              aria-live="polite"
            >
              <div className="funds-arrival-water" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((drop) => (
                  <span
                    key={drop}
                    className="funds-arrival-drop"
                    style={{ left: `${8 + drop * 8}px`, "--drop-delay": `${drop * 110}ms` }}
                  />
                ))}
                <ArrowDownLeft size={23} strokeWidth={2.8} />
              </div>
              <div className="funds-arrival-copy">
                <strong>Funds received</strong>
                <span>Your CardNEXT wallet has been credited</span>
                <b>+₦{fundsArrival.amount.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}</b>
              </div>
            </div>
          )}

          <main className="main-content">
            <Header
              activePage={activePage}
              onAddMoney={handleAddMoneyClick}
              onSendMoney={handleSendMoneyClick}
              currentUser={currentUser}
              isSignedIn={isSignedIn}
              isVerifiedAdmin={isVerifiedAdmin}
              walletBalance={walletBalance}
              setActivePage={navigateSafe}
              mobileOpen={mobileOpen && !hasAnyModalOrPaneOpen}
              onToggleMobileNav={() => {
                if (hasAnyModalOrPaneOpen) return;
                setMobileOpen((v) => !v);
              }}
              onSignOut={handleSignOut}
              onRequireAuth={handleGoToAuth}
              mobileNavToastLabel={mobileNavToastLabel}
              notifications={notifications}
              unreadCount={unreadNotificationsCount}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            />

            <MobileGiftCardSubNav
              activePage={activePage}
              setActivePage={(page) => {
                setMobileOpen(false);
                navigateSafe(page);
                triggerMobileFunctionLabel(page);
              }}
            />

            <div className="content-container">
              {activePage === "Dashboard" && (
                <div className="dashboard-grid">
                  <div className="dashboard-balance-row">
                    <BalanceCard
                      balanceVisible={balanceVisible}
                      setBalanceVisible={setBalanceVisible}
                      walletBalance={walletBalance}
                      cryptoBalance={cryptoBalance}
                      cryptoRates={cryptoRates}
                      setActivePage={navigateSafe}
                      globalCurrency={globalCurrency}
                      setGlobalCurrency={setGlobalCurrency}
                      isSignedIn={isSignedIn}
                      onAddMoney={handleAddMoneyClick}
                      onSendMoney={handleSendMoneyClick}
                    />
                  </div>
                  <div className="dashboard-sub-grid">
                    <QuickAccess setActivePage={navigateSafe} />
                  </div>
                </div>
              )}

              {activePage === "Wallet & Cards" && (
                <WalletPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                  onAddMoney={handleAddMoneyClick}
                />
              )}
              {activePage === "Travel & Flights" && (
                <TravelPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                  setActivePage={navigateSafe}
                  onNavigateDashboard={() => navigateSafe("Dashboard")}
                  onBackToDashboard={() => navigateSafe("Dashboard")}
                />
              )}
              {activePage === "Global eSIMs" && (
                <EsimPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                  walletBalance={walletBalance}
                  setWalletBalance={handleSetWalletBalanceFromChild}
                />
              )}
              {activePage === "Bills & Utilities" && (
                <BillsPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                />
              )}
              {activePage === "Gift Cards" && (
                <GiftCardsPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                />
              )}
              {activePage === "Sell Gift Cards" && (
                <GiftCardSellPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                  walletBalance={walletBalance}
                  setWalletBalance={handleSetWalletBalanceFromChild}
                />
              )}
              {activePage === "Crypto & RWA" && (
                <CryptoRwaPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                />
              )}
              {activePage === "Tools" && (
                <ToolsPage
                  {...sharedCurrencyProps}
                  setActivePage={navigateSafe}
                  userId={loggedInUserId}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                  globalCurrency={globalCurrency}
                  cryptoBalance={cryptoBalance}
                  balanceVisible={balanceVisible}
                  activeEsims={activeEsims}
                />
              )}
              {activePage === "Settings" && (
                <SettingsPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                />
              )}
              {activePage === "Help & Support" && (
                <HelpAndSupportPage
                  {...sharedCurrencyProps}
                  currentUser={currentUser}
                  isGuestPreview={!isSignedIn}
                  onGuestAction={handleGuestAction}
                  onRequireAuth={handleGoToAuth}
                />
              )}


            </div>

            <footer className="app-footer">
              <span>© 2026 CardNext</span>
              <span>
                Modular Workspace Architecture <i /> Secure financial experience concept
              </span>
            </footer>
          </main>

          {liveAlertToast && (
            <div
              className="live-alert-toast"
              role="status"
              onClick={() => {
                if (liveAlertToast.actionPage && VALID_PAGES.has(liveAlertToast.actionPage)) {
                  navigateSafe(liveAlertToast.actionPage);
                }
                setLiveAlertToast(null);
              }}
            >
              <div className="live-alert-toast-icon">
                <Bell size={14} />
              </div>
              <div className="live-alert-toast-body">
                <strong>{liveAlertToast.title}</strong>
                <span>{liveAlertToast.message}</span>
              </div>
              <button
                type="button"
                className="live-alert-toast-close"
                aria-label="Dismiss notification toast"
                onClick={(e) => {
                  e.stopPropagation();
                  setLiveAlertToast(null);
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}

          {guestPromptAction && (
            <GuestAuthPromptModal
              actionLabel={guestPromptAction}
              onSignIn={handleGoToAuth}
              close={() => setGuestPromptAction(null)}
            />
          )}
          {showAddMoney && isSignedIn && (
            <AddMoneyModal
              userId={loggedInUserId}
              currentUser={currentUser}
              walletBalance={walletBalance}
              onWalletSynced={(nextBal, nextTxs) => {
                setWalletBalance(nextBal);
                if (Array.isArray(nextTxs)) {
                  setTransactions(nextTxs);
                }
              }}
              onNavigatePage={(page) => {
                navigateSafe(page);
                triggerMobileFunctionLabel(page);
              }}
              close={() => setShowAddMoney(false)}
            />
          )}
          {showSendMoney && isSignedIn && (
            <SendMoneyModal
              userId={loggedInUserId}
              walletBalance={walletBalance}
              onTransferCompleted={handleTransferCompleted}
              close={() => setShowSendMoney(false)}
            />
          )}
          {receiptModalTx && (
            <TransactionDetailModal
              transaction={receiptModalTx}
              close={() => setReceiptModalTx(null)}
            />
          )}
          {comingSoonFeature && <ComingSoonModal featureName={comingSoonFeature} close={() => setComingSoonFeature(null)} />}
        </div>
      </>
    </DashboardErrorBoundary>
  );
}