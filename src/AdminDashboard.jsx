// AdminDashboard.jsx
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  LayoutDashboard,
  Plane,
  Smartphone,
  Wallet,
  CreditCard,
  Gift,
  Receipt,
  Coins,
  Package,
  Mail,
  RefreshCw,
  ExternalLink,
  LogOut,
  Menu,
  X,
  Send,
  Image as ImageIcon,
  Video,
  Smile,
  CornerUpLeft,
  Trash2,
  Download,
  CheckCircle2,
  AlertTriangle,
  Play,
  Sparkles,
  Plus,
  Minus,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Globe,
  SlidersHorizontal,
} from 'lucide-react';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE ||
  import.meta.env.VITE_API_URL ||
  'http://localhost:5000';

const ADMIN_TOKEN_KEYS = ['cardnext_admin_token', 'ztech_token'];
const ADMIN_NAME_KEYS = ['cardnext_admin_name', 'ztech_admin'];
const USER_ID_KEYS = ['cardnext_user_id', 'userId', 'ztech_user_id'];
const CATALOG_CACHE_PREFIX = 'cardnext_giftcards_catalog_v2_';
const SELL_CONFIG_STORAGE_KEY = 'cardnext_giftcard_sell_config_v1';
const SELL_CONFIG_UPDATED_EVENT = 'cardnext:giftcard-sell-config-updated';

const ADMIN_VIEW_STORAGE_KEY = 'cardnext_admin_dashboard_view_v1';
const VALID_ADMIN_TABS = new Set([
  'overview',
  'products',
  'giftcard-sell-config',
  'messages',
]);

const DEFAULT_SELL_BRANDS = [
  { id: 'apple', name: 'Apple / iTunes', multiplier: 1.04, etaMins: 5, badge: 'Top Demand' },
  { id: 'amazon', name: 'Amazon', multiplier: 1.02, etaMins: 7, badge: 'Fast Payout' },
  { id: 'steam', name: 'Steam Wallet', multiplier: 1.0, etaMins: 8, badge: 'Gaming' },
  { id: 'google-play', name: 'Google Play', multiplier: 0.98, etaMins: 10, badge: 'Instant' },
  { id: 'xbox', name: 'Xbox / PlayStation', multiplier: 0.99, etaMins: 10, badge: 'Console' },
  { id: 'vanilla', name: 'Vanilla / Visa Debit', multiplier: 0.96, etaMins: 15, badge: 'Verified' },
];

const DEFAULT_SELL_COUNTRIES = [
  { code: 'US', name: 'United States', flag: '🇺🇸', symbol: '$', baseRate: 1480, defaultCurrency: 'USD', enabled: true },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', symbol: '₦', baseRate: 1, defaultCurrency: 'NGN', enabled: true },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', symbol: '£', baseRate: 1865, defaultCurrency: 'GBP', enabled: true },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', symbol: 'C$', baseRate: 1075, defaultCurrency: 'CAD', enabled: true },
  { code: 'DE', name: 'Germany', flag: '🇩🇪', symbol: '€', baseRate: 1595, defaultCurrency: 'EUR', enabled: true },
  { code: 'FR', name: 'France', flag: '🇫🇷', symbol: '€', baseRate: 1595, defaultCurrency: 'EUR', enabled: true },
];

const DEFAULT_SELL_CURRENCIES = {
  NGN: { symbol: '₦', rate: 1500, label: 'NGN (₦)', name: 'Nigerian Naira' },
  USD: { symbol: '$', rate: 1, label: 'USD ($)', name: 'US Dollar' },
  EUR: { symbol: '€', rate: 0.92, label: 'EUR (€)', name: 'Euro' },
  GBP: { symbol: '£', rate: 0.79, label: 'GBP (£)', name: 'British Pound' },
  CAD: { symbol: 'C$', rate: 1.38, label: 'CAD (C$)', name: 'Canadian Dollar' },
};

const DEFAULT_SELL_CARD_TYPES = [
  { id: 'ecode', name: 'E-Code / Digital', factor: 1.0 },
  { id: 'physical', name: 'Physical Card + Receipt', factor: 1.03 },
  { id: 'cash-receipt', name: 'Cash Receipt Only', factor: 0.97 },
];

const DEFAULT_SELL_METHODS = [
  { id: 'wallet', label: 'cardNEXT Wallet (Instant)', eta: 'Instant' },
  { id: 'bank', label: 'Bank Transfer (NGN)', eta: 'Under 5 mins' },
  { id: 'crypto', label: 'USDT / Crypto Payout', eta: 'Under 10 mins' },
];

const DEFAULT_SELL_TIERS = [
  { min: 25, max: 99, bonus: 0, label: 'Starter ($25–$99)' },
  { min: 100, max: 299, bonus: 0.015, label: 'Standard (+1.5%)' },
  { min: 300, max: 10000, bonus: 0.03, label: 'High Value (+3.0%)' },
];

function normalizeGiftCardSellConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};

  const brands =
    Array.isArray(src.brands) && src.brands.length > 0
      ? src.brands
          .filter((b) => b && (b.id || b.name))
          .map((b, idx) => {
            const mult = Number(b.multiplier);
            const eta = Number(b.etaMins);
            return {
              id: String(b.id || `brand_${idx + 1}`).trim(),
              name: String(b.name || b.id || 'Gift Card').trim(),
              multiplier: Number.isFinite(mult) && mult > 0 ? mult : 1,
              etaMins: Number.isFinite(eta) && eta > 0 ? eta : 10,
              badge: String(b.badge || 'Active').trim(),
            };
          })
      : DEFAULT_SELL_BRANDS.map((b) => ({ ...b }));

  const countries =
    Array.isArray(src.countries) && src.countries.length > 0
      ? src.countries
          .filter((c) => c && c.code && c.name)
          .map((c) => {
            const rate = Number(c.baseRate);
            return {
              code: String(c.code).trim().toUpperCase(),
              name: String(c.name).trim(),
              flag: String(c.flag || '🌍').trim(),
              symbol: String(c.symbol || '$').trim(),
              baseRate: Number.isFinite(rate) && rate > 0 ? rate : 1480,
              defaultCurrency: String(c.defaultCurrency || 'USD').trim().toUpperCase(),
              enabled: c.enabled !== false,
            };
          })
      : DEFAULT_SELL_COUNTRIES.map((c) => ({ ...c }));

  const rawCurrencies =
    src.currencies && typeof src.currencies === 'object' ? src.currencies : {};
  const currencies = { ...DEFAULT_SELL_CURRENCIES };
  Object.entries(rawCurrencies).forEach(([code, meta]) => {
    if (!code || !meta || typeof meta !== 'object') return;
    const normCode = String(code).trim().toUpperCase();
    const symbol = String(meta.symbol || normCode).trim();
    const rate = Number(meta.rate);
    currencies[normCode] = {
      symbol,
      rate: Number.isFinite(rate) && rate > 0 ? rate : 1,
      label: String(meta.label || `${normCode} (${symbol})`).trim(),
      name: String(meta.name || normCode).trim(),
    };
  });

  const customProducts = Array.isArray(src.customProducts)
    ? src.customProducts
        .filter((item) => item && (item.name || item.brand))
        .map((item, idx) => {
          const minVal = Math.max(1, Number(item.min ?? 10) || 10);
          const rawMax = Number(item.max ?? 500);
          const maxVal = Math.max(minVal, Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 500);
          const fixedDenominations = Array.isArray(item.fixedDenominations)
            ? item.fixedDenominations
                .map(Number)
                .filter((n) => Number.isFinite(n) && n > 0)
            : [];
          return {
            id: String(item.id || `custom_gc_${idx + 1}`),
            name: String(item.name || item.brand || 'Gift Card').trim(),
            brand: String(item.brand || item.name || 'Global').trim(),
            category: String(item.category || 'Admin Configured').trim(),
            countryCode: String(item.countryCode || 'US').trim().toUpperCase(),
            logo: String(item.logo || '🎁').trim(),
            currency: String(item.currency || 'USD').trim().toUpperCase(),
            min: minVal,
            max: maxVal,
            fixedDenominations,
            desc: String(
              item.desc ||
                `Digital gift card for ${String(item.name || item.brand || 'brand').trim()}.`
            ).trim(),
            isCustom: true,
          };
        })
    : [];

  const hiddenProductIds = Array.isArray(src.hiddenProductIds)
    ? Array.from(new Set(src.hiddenProductIds.map((id) => String(id).trim()).filter(Boolean)))
    : [];

  const cardTypes =
    Array.isArray(src.cardTypes) && src.cardTypes.length > 0
      ? src.cardTypes
          .filter((t) => t && (t.id || t.name))
          .map((t, idx) => ({
            id: String(t.id || `type_${idx + 1}`).trim(),
            name: String(t.name || t.id || 'Card Type').trim(),
            factor: Number.isFinite(Number(t.factor)) && Number(t.factor) > 0 ? Number(t.factor) : 1,
          }))
      : DEFAULT_SELL_CARD_TYPES.map((t) => ({ ...t }));

  const enabledMethods =
    Array.isArray(src.enabledMethods) && src.enabledMethods.length > 0
      ? src.enabledMethods
          .filter((m) => m && (m.id || m.label))
          .map((m, idx) => ({
            id: String(m.id || `method_${idx + 1}`).trim(),
            label: String(m.label || m.id || 'Payout').trim(),
            eta: String(m.eta || 'Instant').trim(),
          }))
      : DEFAULT_SELL_METHODS.map((m) => ({ ...m }));

  const tiers =
    Array.isArray(src.tiers) && src.tiers.length > 0
      ? src.tiers.map((tier, idx) => ({
          min: Math.max(0, Number(tier.min ?? 0) || 0),
          max: Math.max(0, Number(tier.max ?? 10000) || 10000),
          bonus: Number.isFinite(Number(tier.bonus)) ? Number(tier.bonus) : 0,
          label: String(tier.label || `Tier ${idx + 1}`).trim(),
        }))
      : DEFAULT_SELL_TIERS.map((t) => ({ ...t }));

  const feePercent = Number(src.feePercent ?? 0);

  return {
    brands,
    countries,
    currencies,
    customProducts,
    hiddenProductIds,
    cardTypes,
    enabledMethods,
    tiers,
    feePercent: Number.isFinite(feePercent) ? feePercent : 0,
    allowCustomAmount: src.allowCustomAmount !== false,
    promoBadge: String(src.promoBadge || 'Instant Settlement').trim(),
    deliverySubtitle: String(
      src.deliverySubtitle || 'Direct payout after card verification'
    ).trim(),
    shieldText: String(
      src.shieldText || '256-bit encrypted · Instant settlement'
    ).trim(),
  };
}

function readGiftCardSellConfig() {
  try {
    const raw = localStorage.getItem(SELL_CONFIG_STORAGE_KEY);
    if (!raw) return normalizeGiftCardSellConfig({});
    return normalizeGiftCardSellConfig(JSON.parse(raw));
  } catch {
    return normalizeGiftCardSellConfig({});
  }
}

function saveGiftCardSellConfig(nextConfig) {
  const normalized = normalizeGiftCardSellConfig(nextConfig);
  try {
    localStorage.setItem(SELL_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SELL_CONFIG_UPDATED_EVENT, { detail: normalized })
    );
  }
  return normalized;
}

function readAdminToken() {
  try {
    for (const key of ADMIN_TOKEN_KEYS) {
      const val = localStorage.getItem(key);
      if (val && val !== 'null' && val !== 'undefined') return val;
    }
  } catch {}
  return '';
}

function readAdminName() {
  try {
    for (const key of ADMIN_NAME_KEYS) {
      const val = localStorage.getItem(key);
      if (val && val !== 'null' && val !== 'undefined') return val;
    }
  } catch {}
  return 'CardNext Admin';
}

function readStoredUserId() {
  try {
    for (const key of USER_ID_KEYS) {
      const val = localStorage.getItem(key);
      if (val && val !== 'null' && val !== 'undefined' && val.trim()) {
        return val.trim();
      }
    }
  } catch {}
  return '';
}

function clearAdminSession() {
  try {
    ADMIN_TOKEN_KEYS.forEach((k) => localStorage.removeItem(k));
    ADMIN_NAME_KEYS.forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem(ADMIN_VIEW_STORAGE_KEY);
  } catch {}
}

function navigateApp(path) {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } catch {
    window.location.href = path;
  }
}

function readPersistedAdminView() {
  let stored = null;
  try {
    const raw = localStorage.getItem(ADMIN_VIEW_STORAGE_KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {}

  let urlTab = '';
  let urlProduct = '';
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      urlTab = String(params.get('adminTab') || params.get('tab') || '').trim();
      urlProduct = String(params.get('product') || '').trim();

      if (!urlTab && window.location.hash) {
        const hashClean = window.location.hash.replace(/^#/, '');
        const hashParams = new URLSearchParams(hashClean);
        urlTab = String(hashParams.get('adminTab') || hashParams.get('tab') || '').trim();
        if (!urlProduct) urlProduct = String(hashParams.get('product') || '').trim();
      }
    } catch {}
  }

  const candidateTab = VALID_ADMIN_TABS.has(urlTab)
    ? urlTab
    : VALID_ADMIN_TABS.has(stored?.activeTab)
    ? stored.activeTab
    : 'overview';

  const candidateProduct =
    urlProduct ||
    (typeof stored?.selectedProductView === 'string' && stored.selectedProductView.trim()
      ? stored.selectedProductView.trim()
      : 'all');

  return {
    activeTab: candidateTab,
    selectedProductView: candidateProduct,
  };
}

function persistAdminView(activeTab, selectedProductView) {
  const safeTab = VALID_ADMIN_TABS.has(activeTab) ? activeTab : 'overview';
  const safeProduct = selectedProductView || 'all';
  try {
    localStorage.setItem(
      ADMIN_VIEW_STORAGE_KEY,
      JSON.stringify({ activeTab: safeTab, selectedProductView: safeProduct })
    );
  } catch {}

  if (typeof window !== 'undefined') {
    try {
      const url = new URL(window.location.href);
      if (url.pathname === '/' || url.pathname === '') {
        url.pathname = '/admin';
      }
      url.searchParams.set('tab', safeTab);
      if (safeTab === 'products' && safeProduct && safeProduct !== 'all') {
        url.searchParams.set('product', safeProduct);
      } else {
        url.searchParams.delete('product');
      }
      window.history.replaceState(
        { ...(window.history.state || {}), adminTab: safeTab, selectedProductView: safeProduct },
        '',
        url.toString()
      );
    } catch {}
  }
}

function formatClockTime(dateInput = Date.now()) {
  return new Date(dateInput).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function parseNumberList(input) {
  return String(input || '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function readCachedCatalogProducts(countryCode) {
  try {
    const raw = localStorage.getItem(`${CATALOG_CACHE_PREFIX}${countryCode}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

function buildProductDefinitions() {
  const storedUserId = readStoredUserId();
  const walletBalanceRoute = storedUserId
    ? `/api/wallet/balance/${encodeURIComponent(storedUserId)}`
    : null;
  const ziiropayCardsRoute = storedUserId
    ? `/api/wallet/ziiropay/cards/${encodeURIComponent(storedUserId)}`
    : null;
  const billsHistoryRoute = storedUserId
    ? `/api/bills/history/${encodeURIComponent(storedUserId)}`
    : '/api/bills/history/1';

  return [
    {
      id: 'travel',
      keyName: 'Travel',
      subtitle: 'Flight & Travel Bookings Module',
      routePath: '/api/travel',
      candidateRoutes: ['/api/travel', '/api/travel/health', '/api/flights'],
      icon: Plane,
      accentGradient: 'linear-gradient(135deg, #713b17 0%, #9b5a2c 100%)',
    },
    {
      id: 'esim',
      keyName: 'eSIM',
      subtitle: 'Global eSIM Provisioning & Webhooks',
      routePath: '/api/esim',
      candidateRoutes: ['/api/esim', '/api/esim/packages', '/api/esims'],
      icon: Smartphone,
      accentGradient: 'linear-gradient(135deg, #3d1f10 0%, #713b17 100%)',
    },
    {
      id: 'wallet',
      keyName: 'Wallet',
      subtitle: 'Wallet FX, Kuda Rails & Balances',
      routePath: '/api/wallet/fx-rate',
      candidateRoutes: [
        '/api/wallet/fx-rate',
        '/api/wallet/banks',
        ...(walletBalanceRoute ? [walletBalanceRoute] : []),
        '/api/kuda/banks',
        '/api/wallet',
      ],
      icon: Wallet,
      accentGradient: 'linear-gradient(135deg, #8c522b 0%, #b5733e 100%)',
    },
    {
      id: 'cards',
      keyName: 'Cards',
      subtitle: 'ZiiroPay Virtual USD Cards, Funding & Freeze',
      routePath: ziiropayCardsRoute || '/api/wallet/fx-rate',
      candidateRoutes: [
        ...(ziiropayCardsRoute ? [ziiropayCardsRoute] : []),
        '/api/wallet/fx-rate',
      ],
      icon: CreditCard,
      accentGradient: 'linear-gradient(135deg, #4b2410 0%, #9b5a2c 100%)',
    },
    {
      id: 'giftcard',
      keyName: 'Gift Cards',
      subtitle: 'Gift Card Sell Catalog, Rates & Orders',
      routePath: '/api/gift-cards/buy/products?country_code=US',
      candidateRoutes: [
        '/api/gift-cards/buy/products?country_code=US',
        '/api/gift-cards',
        '/api/giftcards',
      ],
      icon: Gift,
      accentGradient: 'linear-gradient(135deg, #542a12 0%, #8c522b 100%)',
    },
    {
      id: 'bills',
      keyName: 'Bills & Utilities',
      subtitle: 'Airtime, Data, Electricity, TV & Bills',
      routePath: billsHistoryRoute,
      candidateRoutes: Array.from(new Set([billsHistoryRoute, '/api/bills/history/1'])),
      icon: Receipt,
      accentGradient: 'linear-gradient(135deg, #633315 0%, #9b5a2c 100%)',
    },
    {
      id: 'crypto',
      keyName: 'Crypto',
      subtitle: 'Crypto Assets, Rates & Deposit Webhooks',
      routePath: '/api/crypto/health',
      candidateRoutes: ['/api/crypto/health', '/api/crypto/assets'],
      icon: Coins,
      accentGradient: 'linear-gradient(135deg, #3a1d0f 0%, #8c522b 100%)',
    },
  ];
}

const PRODUCT_DEFINITIONS = buildProductDefinitions();

function createInitialProductState() {
  return PRODUCT_DEFINITIONS.map((def) => ({
    ...def,
    status: 'idle',
    percent: 0,
    matchedRoute: def.routePath,
    latencyMs: null,
    httpCode: null,
    detail: 'Ready to run live API check.',
    lastResponseNote: 'No probe executed yet.',
    checkedAt: null,
  }));
}

export default function AdminDashboard({ onLogout, onNavigateStore }) {
  const initialView = useMemo(() => readPersistedAdminView(), []);
  const [contacts, setContacts] = useState([]);
  // Tabs: 'overview' | 'products' | 'giftcard-sell-config' | 'messages'
  const [activeTab, setActiveTab] = useState(initialView.activeTab);
  const [selectedProductView, setSelectedProductView] = useState(
    initialView.selectedProductView
  );
  const [productMenuExpanded, setProductMenuExpanded] = useState(true);
  const [loadingInbox, setLoadingInbox] = useState(true);

  useEffect(() => {
    persistAdminView(activeTab, selectedProductView);
  }, [activeTab, selectedProductView]);

  // Product API States
  const [products, setProducts] = useState(createInitialProductState);
  const [lastFullScan, setLastFullScan] = useState(null);
  const probeTimersRef = useRef(new Map());

  // Gift Card Sell Page User-Mirrored Step-by-Step Dropdown Editor State
  const [sellConfig, setSellConfig] = useState(() => readGiftCardSellConfig());
  const [configFeedback, setConfigFeedback] = useState('');
  const [openStepDrawer, setOpenStepDrawer] = useState('step1');
  const [previewAmount, setPreviewAmount] = useState(100);
  const [previewCountry, setPreviewCountry] = useState('US');
  const [previewCurrency, setPreviewCurrency] = useState('NGN');
  const [previewFormat, setPreviewFormat] = useState('E-Code');
  const [previewMethod, setPreviewMethod] = useState('Instant Wallet');
  const [selectedEditableCardId, setSelectedEditableCardId] = useState('');
  const [catalogProducts, setCatalogProducts] = useState(() =>
    readCachedCatalogProducts('US')
  );
  const [catalogSearch, setCatalogSearch] = useState('');
  const [showAddCardInline, setShowAddCardInline] = useState(false);
  const [showAddCountryInline, setShowAddCountryInline] = useState(false);

  // Quick-add forms inside Gift Card Sell Step Dropdowns
  const [newCountryCode, setNewCountryCode] = useState('');
  const [newCountryName, setNewCountryName] = useState('');
  const [newCountryFlag, setNewCountryFlag] = useState('🌍');
  const [newCountryCurr, setNewCountryCurr] = useState('USD');
  const [newCountryBaseRate, setNewCountryBaseRate] = useState('1480');

  const [newCardName, setNewCardName] = useState('');
  const [newCardBrand, setNewCardBrand] = useState('');
  const [newCardCategory, setNewCardCategory] = useState('Gift Cards');
  const [newCardCountry, setNewCardCountry] = useState('US');
  const [newCardCurr, setNewCardCurr] = useState('USD');
  const [newCardMin, setNewCardMin] = useState('10');
  const [newCardMax, setNewCardMax] = useState('500');
  const [newCardFixedList, setNewCardFixedList] = useState('25, 50, 100');
  const [newCardEmoji, setNewCardEmoji] = useState('🎁');
  const [newCardDesc, setNewCardDesc] = useState('');

  const [newCurrCode, setNewCurrCode] = useState('');
  const [newCurrSymbol, setNewCurrSymbol] = useState('');
  const [newCurrRate, setNewCurrRate] = useState('1');
  const [newCurrName, setNewCurrName] = useState('');

  // Mobile sidebar drawer state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Bulk-selection state for inbox conversations
  const [selectedChatIds, setSelectedChatIds] = useState([]);
  const [bulkActionMessage, setBulkActionMessage] = useState('');

  // Interactive Chat Modal State & Lightbox
  const [activeChatModalUser, setActiveChatModalUser] = useState(null);
  const [modalMessages, setModalMessages] = useState([]);
  const [modalInputText, setModalInputText] = useState('');
  const [modalMediaFile, setModalMediaFile] = useState(null);
  const [modalMediaType, setModalMediaType] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isSendingModalMsg, setIsSendingModalMsg] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [lightboxImg, setLightboxImg] = useState(null);
  const modalScrollRef = useRef(null);

  // In-app confirmation pane
  const [confirmDialog, setConfirmDialog] = useState(null);
  const confirmResolverRef = useRef(null);

  const clearProbeTimer = useCallback((productId) => {
    const existing = probeTimersRef.current.get(productId);
    if (existing) {
      clearInterval(existing);
      probeTimersRef.current.delete(productId);
    }
  }, []);

  useEffect(() => {
    const timersMap = probeTimersRef.current;
    return () => {
      timersMap.forEach((timerId) => clearInterval(timerId));
      timersMap.clear();
    };
  }, []);

  const requestConfirmation = (title, message, confirmLabel = 'Confirm deletion') =>
    new Promise((resolve) => {
      confirmResolverRef.current = resolve;
      setConfirmDialog({ title, message, confirmLabel });
    });

  const closeConfirmation = (confirmed) => {
    setConfirmDialog(null);
    if (confirmResolverRef.current) {
      confirmResolverRef.current(confirmed);
      confirmResolverRef.current = null;
    }
  };

  const token = readAdminToken();
  const adminName = readAdminName();

  const handleLogout = useCallback(() => {
    clearAdminSession();
    if (typeof onLogout === 'function') {
      onLogout();
      return;
    }
    navigateApp('/admin/login');
  }, [onLogout]);

  const verifyProductApi = useCallback(
    async (productId) => {
      const targetDef = PRODUCT_DEFINITIONS.find((p) => p.id === productId);
      if (!targetDef) return;

      clearProbeTimer(productId);

      setProducts((prev) =>
        prev.map((item) =>
          item.id === productId
            ? {
                ...item,
                status: 'loading',
                percent: 28,
                detail: `Probing ${targetDef.candidateRoutes.join(', ')}...`,
              }
            : item
        )
      );

      const progressTimer = setInterval(() => {
        setProducts((prev) =>
          prev.map((item) => {
            if (item.id !== productId || item.status !== 'loading') return item;
            return { ...item, percent: Math.min(86, item.percent + 19) };
          })
        );
      }, 110);
      probeTimersRef.current.set(productId, progressTimer);

      const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
      const nowIso = new Date().toISOString();
      let lastHttpCode = null;
      let lastLatency = 0;
      let lastErrNote = '';
      let saw401Or403 = false;

      try {
        for (const route of targetDef.candidateRoutes) {
          const startTime = performance.now();
          try {
            const res = await fetch(`${API_BASE_URL}${route}`, {
              method: 'GET',
              headers: authHeaders,
            });
            const latency = Math.round(performance.now() - startTime);
            lastHttpCode = res.status;
            lastLatency = latency;

            const contentType = res.headers.get('content-type') || '';
            let parsed = null;
            let rawText = '';

            if (contentType.includes('application/json')) {
              parsed = await res.json().catch(() => null);
            } else {
              rawText = await res.text().catch(() => '');
            }

            const looksLikeSpaHtml =
              typeof rawText === 'string' &&
              (rawText.trim().startsWith('<!doctype html') ||
                rawText.trim().startsWith('<html'));

            if (res.ok && !looksLikeSpaHtml) {
              const explicitFailure =
                parsed && (parsed.success === false || parsed.ok === false || parsed.error);

              if (!explicitFailure) {
                clearProbeTimer(productId);
                setProducts((prev) =>
                  prev.map((item) =>
                    item.id === productId
                      ? {
                          ...item,
                          status: 'connected',
                          percent: 100,
                          matchedRoute: route,
                          latencyMs: latency,
                          httpCode: res.status,
                          detail:
                            parsed?.message ||
                            `Live endpoint ${route} responded with HTTP ${res.status} (${latency}ms).`,
                          lastResponseNote: `HTTP ${res.status} on ${route} (${latency}ms)`,
                          checkedAt: nowIso,
                        }
                      : item
                  )
                );
                setLastFullScan(nowIso);
                return;
              }

              lastErrNote =
                parsed?.message ||
                parsed?.error ||
                `Route ${route} reported an error payload`;
            } else if (res.status === 401 || res.status === 403) {
              saw401Or403 = true;
              lastErrNote = `HTTP ${res.status} (auth required or token lacks permission on ${route})`;
            } else if (res.status === 404 || looksLikeSpaHtml) {
              lastErrNote = `HTTP 404 / route not mounted at ${route}`;
            } else {
              lastErrNote = `HTTP ${res.status} on ${route}`;
            }
          } catch (routeErr) {
            lastLatency = Math.round(performance.now() - startTime);
            lastErrNote = routeErr?.message || 'Network request failed';
          }
        }

        clearProbeTimer(productId);

        if (saw401Or403) {
          setProducts((prev) =>
            prev.map((item) =>
              item.id === productId
                ? {
                    ...item,
                    status: 'error',
                    percent: 0,
                    matchedRoute: targetDef.routePath,
                    latencyMs: lastLatency,
                    httpCode: lastHttpCode,
                    detail: `Endpoint exists but rejected credentials (${lastErrNote}). Sign in with a valid admin token to verify.`,
                    lastResponseNote: `${lastErrNote} (${lastLatency}ms)`,
                    checkedAt: nowIso,
                  }
                : item
            )
          );
        } else {
          setProducts((prev) =>
            prev.map((item) =>
              item.id === productId
                ? {
                    ...item,
                    status: 'unconfigured',
                    percent: 0,
                    matchedRoute: targetDef.routePath,
                    latencyMs: lastLatency,
                    httpCode: lastHttpCode,
                    detail: `No live 2xx API route found yet for ${targetDef.keyName} (${lastErrNote}). Will automatically reach 100% once the backend route responds.`,
                    lastResponseNote: `${lastErrNote || 'Endpoint not found'} (${lastLatency}ms)`,
                    checkedAt: nowIso,
                  }
                : item
            )
          );
        }
      } finally {
        clearProbeTimer(productId);
        setLastFullScan(nowIso);
      }
    },
    [clearProbeTimer, token]
  );

  const verifyAllProducts = useCallback(async () => {
    await Promise.all(PRODUCT_DEFINITIONS.map((p) => verifyProductApi(p.id)));
  }, [verifyProductApi]);

  const fetchContacts = useCallback(async () => {
    try {
      setLoadingInbox(true);
      const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
      const contRes = await fetch(`${API_BASE_URL}/api/admin/contacts`, {
        headers: authHeaders,
      });
      if (contRes.status === 401 || contRes.status === 403) {
        handleLogout();
        return;
      }
      if (contRes.ok) {
        const contData = await contRes.json();
        setContacts(Array.isArray(contData) ? contData : []);
      }
    } catch (err) {
      console.error('Failed to load inbox messages', err);
    } finally {
      setLoadingInbox(false);
    }
  }, [handleLogout, token]);

  useEffect(() => {
    fetchContacts();
    verifyAllProducts();
  }, [fetchContacts, verifyAllProducts]);

  // Load remote sell config override if present
  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/gift-cards/sell-config`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const remote = data.config || data.data || data;
        if (remote && typeof remote === 'object' && Object.keys(remote).length > 0) {
          const merged = normalizeGiftCardSellConfig({
            ...readGiftCardSellConfig(),
            ...remote,
          });
          setSellConfig(merged);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Load catalog products for the preview country
  useEffect(() => {
    if (!previewCountry) return;
    const cached = readCachedCatalogProducts(previewCountry);
    if (cached.length > 0) setCatalogProducts(cached);

    let active = true;
    fetch(
      `${API_BASE_URL}/api/gift-cards/buy/products?country_code=${encodeURIComponent(
        previewCountry
      )}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list = Array.isArray(data) ? data : data?.data || data?.products || [];
        if (Array.isArray(list) && list.length > 0) {
          setCatalogProducts(
            list.map((item, idx) => ({
              id: String(item.product_id || `${item.product_name || 'gc'}-${idx}`),
              name: item.product_name || item.brand_name || 'Gift Card',
              brand: item.brand_name || 'Global',
              category: item.category_name || 'Entertainment',
              countryCode: previewCountry,
              logo: item.logo_urls?.[0] || '🎁',
              currency: item.currency_code || 'USD',
              min: Number(item.min_recipient_denomination ?? 10),
              max: Number(item.max_recipient_denomination ?? 500),
              fixedDenominations: Array.isArray(item.fixed_recipient_denominations)
                ? item.fixed_recipient_denominations
                    .map(Number)
                    .filter((n) => Number.isFinite(n) && n > 0)
                : [],
            }))
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [previewCountry]);

  // Gift Card Sell page configurator handlers
  const persistSellConfig = async (nextRaw, messageText = '') => {
    const saved = saveGiftCardSellConfig(nextRaw);
    setSellConfig(saved);
    try {
      await fetch(`${API_BASE_URL}/api/gift-cards/sell-config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ config: saved }),
      });
    } catch {
      // LocalStorage & custom event propagate immediately
    }
    if (messageText) setConfigFeedback(messageText);
  };

  const toggleStepDrawer = (stepKey) => {
    setOpenStepDrawer((prev) => (prev === stepKey ? null : stepKey));
  };

  const handleAddCountryOption = (e) => {
    e.preventDefault();
    const code = newCountryCode.trim().toUpperCase();
    const name = newCountryName.trim();
    if (!code || !name) {
      setConfigFeedback('Enter both a country code and name to add an option.');
      return;
    }
    const currMeta = (sellConfig.currencies || {})[(newCountryCurr || 'USD').toUpperCase()];
    const nextCountries = [
      ...(sellConfig.countries || []).filter((c) => c.code !== code),
      {
        code,
        name,
        flag: newCountryFlag.trim() || '🌍',
        symbol: currMeta?.symbol || '$',
        baseRate: Math.max(0.01, Number(newCountryBaseRate) || 1480),
        defaultCurrency: (newCountryCurr || 'USD').toUpperCase(),
        enabled: true,
      },
    ];
    setNewCountryCode('');
    setNewCountryName('');
    setPreviewCountry(code);
    setShowAddCountryInline(false);
    persistSellConfig(
      { ...sellConfig, countries: nextCountries },
      `Added ${name} (${code}) to Step 02 Country dropdown.`
    );
  };

  const handleRemoveCountryOption = (code) => {
    const filtered = (sellConfig.countries || []).filter((c) => c.code !== code);
    persistSellConfig(
      { ...sellConfig, countries: filtered },
      `Removed country ${code} from Step 02 dropdown.`
    );
  };

  const handleAddGiftCardOption = (e) => {
    e.preventDefault();
    if (!newCardName.trim()) {
      setConfigFeedback('Enter a gift card name to add to Step 01 dropdown.');
      return;
    }
    const fixedNums = parseNumberList(newCardFixedList);
    const cardId = `custom_gc_${Date.now()}`;

    const cardObj = {
      id: cardId,
      name: newCardName.trim(),
      brand: (newCardBrand || newCardName).trim(),
      category: newCardCategory.trim() || 'Admin Configured',
      countryCode: (newCardCountry || previewCountry || 'US').toUpperCase(),
      logo: newCardEmoji.trim() || '🎁',
      currency: (newCardCurr || 'USD').toUpperCase(),
      min: Math.max(1, Number(newCardMin) || 10),
      max: Math.max(1, Number(newCardMax) || 500),
      fixedDenominations: fixedNums,
      desc:
        newCardDesc.trim() ||
        `Digital gift card for ${newCardName.trim()} configured via Admin.`,
      isCustom: true,
    };

    const brandObj = {
      id: cardId,
      name: cardObj.name,
      multiplier: 1.0,
      etaMins: 8,
      badge: cardObj.category,
    };

    setNewCardName('');
    setNewCardBrand('');
    setNewCardDesc('');
    setSelectedEditableCardId(cardObj.id);
    setShowAddCardInline(false);
    persistSellConfig(
      {
        ...sellConfig,
        customProducts: [cardObj, ...(sellConfig.customProducts || [])],
        brands: [brandObj, ...(sellConfig.brands || [])],
      },
      `Added "${cardObj.name}" to Step 01 Gift Card dropdown.`
    );
  };

  const handleUpdateCustomCard = (cardId, patch) => {
    const nextCards = (sellConfig.customProducts || []).map((cp) =>
      cp.id === cardId ? { ...cp, ...patch } : cp
    );
    const nextBrands = (sellConfig.brands || []).map((b) =>
      b.id === cardId
        ? {
            ...b,
            name: patch.name !== undefined ? patch.name : b.name,
            badge: patch.category !== undefined ? patch.category : b.badge,
          }
        : b
    );
    persistSellConfig({ ...sellConfig, customProducts: nextCards, brands: nextBrands });
  };

  const handleRemoveCustomCard = (cardId, cardName) => {
    const nextCards = (sellConfig.customProducts || []).filter((cp) => cp.id !== cardId);
    const nextBrands = (sellConfig.brands || []).filter((b) => b.id !== cardId);
    if (selectedEditableCardId === cardId) setSelectedEditableCardId('');
    persistSellConfig(
      { ...sellConfig, customProducts: nextCards, brands: nextBrands },
      `Removed "${cardName}" from Step 01 Gift Card dropdown.`
    );
  };

  const handleToggleHideProduct = (productId) => {
    const idStr = String(productId);
    const hidden = new Set((sellConfig.hiddenProductIds || []).map(String));
    if (hidden.has(idStr)) {
      hidden.delete(idStr);
    } else {
      hidden.add(idStr);
    }
    persistSellConfig(
      { ...sellConfig, hiddenProductIds: Array.from(hidden) },
      'Updated Step 01 gift card dropdown visibility.'
    );
  };

  const handleAddCurrency = (e) => {
    e.preventDefault();
    const code = newCurrCode.trim().toUpperCase();
    if (!code) {
      setConfigFeedback('Enter a currency code (e.g. CAD, GHS).');
      return;
    }
    const symbol = newCurrSymbol.trim() || code;
    const rate = Math.max(0.0001, Number(newCurrRate) || 1);
    const label = `${code} (${symbol})`;
    const name = newCurrName.trim() || code;

    setNewCurrCode('');
    setNewCurrSymbol('');
    setNewCurrRate('1');
    setNewCurrName('');
    setPreviewCurrency(code);
    persistSellConfig(
      {
        ...sellConfig,
        currencies: {
          ...(sellConfig.currencies || {}),
          [code]: { symbol, rate, label, name },
        },
      },
      `Saved ${label} exchange rate.`
    );
  };

  const activeCustomCard = useMemo(() => {
    const list = sellConfig.customProducts || [];
    if (!list.length) return null;
    return list.find((c) => c.id === selectedEditableCardId) || list[0];
  }, [sellConfig.customProducts, selectedEditableCardId]);

  const activeCountryObj = useMemo(() => {
    const list = sellConfig.countries || [];
    return (
      list.find((c) => c.code === previewCountry) ||
      list[0] || {
        code: 'US',
        name: 'United States',
        flag: '🇺🇸',
        symbol: '$',
        baseRate: 1480,
        defaultCurrency: 'USD',
      }
    );
  }, [sellConfig.countries, previewCountry]);

  const activeCurrencyObj = useMemo(() => {
    const map = sellConfig.currencies || {};
    return (
      map[previewCurrency] ||
      map.NGN || { symbol: '₦', rate: 1500, label: 'NGN (₦)', name: 'Nigerian Naira' }
    );
  }, [sellConfig.currencies, previewCurrency]);

  const previewPayoutAmount = useMemo(() => {
    const rate = Number(activeCurrencyObj.rate || 1500);
    const feeMultiplier = 1 + Number(sellConfig.feePercent || 0) / 100;
    const amt = Math.max(0, Number(previewAmount) || 0);
    return amt * rate * feeMultiplier;
  }, [activeCurrencyObj, sellConfig.feePercent, previewAmount]);

  const filteredCatalogForCountry = useMemo(() => {
    const customForCountry = (sellConfig.customProducts || []).filter(
      (c) => !previewCountry || c.countryCode === previewCountry
    );
    const combined = [...customForCountry, ...catalogProducts];
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return combined;
    return combined.filter(
      (item) =>
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.brand || '').toLowerCase().includes(q)
    );
  }, [sellConfig.customProducts, catalogProducts, previewCountry, catalogSearch]);

  const activeQuickDenominations = useMemo(() => {
    if (
      activeCustomCard &&
      Array.isArray(activeCustomCard.fixedDenominations) &&
      activeCustomCard.fixedDenominations.length > 0
    ) {
      return activeCustomCard.fixedDenominations;
    }
    return [25, 50, 100, 200];
  }, [activeCustomCard]);

  const extractSessionId = (contactMsg) => {
    if (!contactMsg) return null;
    const match = contactMsg.match(/\[Session:\s*([^\]]+)\]/);
    return match ? match[1].trim() : null;
  };

  const fetchModalChatHistory = useCallback(async (contact, isPolling = false) => {
    if (!contact) return;
    const sessionId = extractSessionId(contact.message) || `cn_user_${contact.id}`;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/messages/${encodeURIComponent(sessionId)}`
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const nextMessages = data.map((m, index) => ({
            id: m.id || `${m.sender || 'message'}-${m.timestamp || index}`,
            sender: m.sender,
            text: m.text || m.message,
            timestamp: new Date(m.timestamp || Date.now()).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          }));
          setModalMessages((previous) =>
            JSON.stringify(previous) === JSON.stringify(nextMessages)
              ? previous
              : nextMessages
          );
        }
      }
    } catch (err) {
      if (!isPolling) console.error('Failed to load modal chat history', err);
    }
  }, []);

  useEffect(() => {
    let interval = null;
    if (activeChatModalUser) {
      fetchModalChatHistory(activeChatModalUser);
      interval = setInterval(() => {
        fetchModalChatHistory(activeChatModalUser, true);
      }, 1500);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeChatModalUser, fetchModalChatHistory]);

  useEffect(() => {
    if (activeTab !== 'messages') return undefined;
    let cancelled = false;
    const refreshContacts = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/admin/contacts`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data)) setContacts(data);
      } catch {
        // Keep existing contacts on transient network errors
      }
    };
    refreshContacts();
    const interval = setInterval(refreshContacts, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeTab, token]);

  useEffect(() => {
    modalScrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [modalMessages]);

  const handleOpenChatModal = (contact) => {
    setActiveChatModalUser(contact);
    setModalMessages([
      {
        id: 1,
        sender: 'user',
        text: contact.message,
        timestamp: new Date(contact.created_at || Date.now()).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    ]);
    setModalInputText('');
    setModalMediaFile(null);
    setModalMediaType(null);
    setReplyingTo(null);
    setShowEmojiPicker(false);
    fetchModalChatHistory(contact);
  };

  const handleCloseChatModal = () => {
    setActiveChatModalUser(null);
    setModalMessages([]);
    setReplyingTo(null);
    setLightboxImg(null);
  };

  const handleSendModalMessage = async () => {
    if ((!modalInputText.trim() && !modalMediaFile) || !activeChatModalUser) return;

    setIsSendingModalMsg(true);
    const sessionId =
      extractSessionId(activeChatModalUser.message) ||
      `cn_user_${activeChatModalUser.id}`;

    let messageContent = modalInputText;

    if (replyingTo) {
      const snippet =
        replyingTo.text.length > 60
          ? `${replyingTo.text.substring(0, 60)}...`
          : replyingTo.text;
      const replyAuthor =
        replyingTo.sender === 'admin'
          ? 'CardNext Admin'
          : activeChatModalUser.name || 'Visitor';
      messageContent = `[QUOTED_REPLY(${replyAuthor})]: ${snippet}\n${messageContent}`;
      setReplyingTo(null);
    }

    if (modalMediaFile) {
      const prefix =
        modalMediaType === 'video'
          ? '[VIDEO_ATTACHMENT]: '
          : '[IMAGE_ATTACHMENT]: ';
      messageContent = `${prefix}${modalMediaFile.url}\n${messageContent}`;
    }

    const newMsg = {
      id: Date.now(),
      sender: 'admin',
      text: messageContent,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setModalMessages((prev) => [...prev, newMsg]);
    setModalInputText('');
    setModalMediaFile(null);
    setModalMediaType(null);
    setShowEmojiPicker(false);

    try {
      await fetch(`${API_BASE_URL}/api/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          sessionId,
          userId: activeChatModalUser.id,
          sender: 'admin',
          text: messageContent,
        }),
      });
    } catch (err) {
      console.error('Failed to send admin chat message', err);
    } finally {
      setIsSendingModalMsg(false);
    }
  };

  const handleDeleteMessage = async (msgId) => {
    if (
      !(await requestConfirmation(
        'Delete message?',
        'This message will be removed from the conversation. This action cannot be undone.',
        'Delete message'
      ))
    ) {
      return;
    }
    try {
      await fetch(`${API_BASE_URL}/api/admin/messages/${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch {
      // Optimistic removal
    } finally {
      setModalMessages((prev) => prev.filter((m) => m.id !== msgId));
    }
  };

  const handleMediaAttach = (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setModalMediaFile({
        name: file.name,
        type,
        url: typeof reader.result === 'string' ? reader.result : '',
      });
      setModalMediaType(type);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addEmoji = (emoji) => {
    setModalInputText((prev) => prev + emoji);
    setShowEmojiPicker(false);
  };

  const connectedCount = useMemo(
    () => products.filter((p) => p.status === 'connected').length,
    [products]
  );

  const anyLoading = useMemo(
    () => products.some((p) => p.status === 'loading'),
    [products]
  );

  const visibleProducts = useMemo(() => {
    if (selectedProductView === 'all') return products;
    return products.filter((p) => p.id === selectedProductView);
  }, [products, selectedProductView]);

  const chatContacts = useMemo(() => {
    const groups = new Map();
    contacts.forEach((contact) => {
      const sessionId = extractSessionId(contact.message);
      const key =
        sessionId ||
        (contact.email
          ? `email:${contact.email.trim().toLowerCase()}`
          : `contact:${contact.id}`);
      const existing = groups.get(key);
      const contactTime = new Date(contact.created_at || 0).getTime() || 0;
      const existingTime = existing
        ? new Date(existing.created_at || 0).getTime() || 0
        : -1;
      if (!existing) {
        groups.set(key, {
          ...contact,
          _chatKey: key,
          _messageCount: 1,
          _latestMessage: contact.message || '',
        });
      } else {
        existing._messageCount += 1;
        if (contactTime >= existingTime) {
          existing._latestMessage = contact.message || existing._latestMessage;
          existing._latestContactId = contact.id;
          groups.set(key, {
            ...existing,
            ...contact,
            _chatKey: key,
            _messageCount: existing._messageCount,
            _latestMessage: contact.message || existing._latestMessage,
          });
        }
      }
    });
    return Array.from(groups.values()).sort((a, b) => {
      const aTime = new Date(a.created_at || 0).getTime() || 0;
      const bTime = new Date(b.created_at || 0).getTime() || 0;
      return bTime - aTime;
    });
  }, [contacts]);

  const handleBulkDeleteContacts = async () => {
    const ids = selectedChatIds.filter((id) =>
      chatContacts.some((item) => String(item.id) === String(id))
    );
    if (!ids.length) return;
    if (
      !(await requestConfirmation(
        `Remove ${ids.length} selected inbox entr${ids.length === 1 ? 'y' : 'ies'}?`,
        'The selected entries will be removed from your inbox. Associated chat history may remain available.',
        `Remove ${ids.length} entr${ids.length === 1 ? 'y' : 'ies'}`
      ))
    ) {
      return;
    }

    const failedIds = [];
    for (const id of ids) {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/admin/contacts/${encodeURIComponent(id)}`,
          {
            method: 'DELETE',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }
        );
        if (!res.ok) failedIds.push(id);
      } catch {
        failedIds.push(id);
      }
    }

    setSelectedChatIds(failedIds);
    setBulkActionMessage(
      failedIds.length
        ? `${ids.length - failedIds.length} inbox entr${
            ids.length - failedIds.length === 1 ? 'y' : 'ies'
          } removed. ${failedIds.length} could not be removed.`
        : `${ids.length} inbox entr${ids.length === 1 ? 'y' : 'ies'} removed successfully.`
    );
    await fetchContacts();
  };

  const handleDeleteContact = async (id) => {
    if (
      !(await requestConfirmation(
        'Remove inbox entry?',
        'This entry will be removed from your inbox. The associated chat history may remain available.',
        'Remove entry'
      ))
    ) {
      return;
    }
    try {
      await fetch(`${API_BASE_URL}/api/admin/contacts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      setSelectedChatIds((prev) =>
        prev.filter((selectedId) => String(selectedId) !== String(id))
      );
      fetchContacts();
    } catch {
      setContacts((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const handleOpenStore = () => {
    if (typeof onNavigateStore === 'function') {
      onNavigateStore();
      return;
    }
    navigateApp('/');
  };

  const pageHeading =
    activeTab === 'overview'
      ? 'Product API Overview'
      : activeTab === 'giftcard-sell-config'
      ? 'Gift Card Sell · Step-by-Step Studio'
      : activeTab === 'products'
      ? 'Travel · eSIM · Wallet · Cards · Gift Cards · Bills · Crypto'
      : 'Inbox';

  const pageSubtitle =
    activeTab === 'messages'
      ? 'Conversations grouped by visitor or session. New messages refresh automatically.'
      : activeTab === 'giftcard-sell-config'
      ? 'Mirrors the user Gift Card Sell step-by-step dropdown flow — click any step to expand and edit options live.'
      : 'Separate product views with accurate live API connection checks and loading telemetry.';

  const hiddenProductSet = useMemo(
    () => new Set((sellConfig.hiddenProductIds || []).map(String)),
    [sellConfig.hiddenProductIds]
  );

  return (
    <div className="cn-admin-shell">
      <style>{`
        :root {
          --cn-brown: #713b17;
          --cn-brown-dark: #3d1f10;
          --cn-brown-mid: #8c522b;
          --cn-gold: #f3c77c;
          --cn-gold-soft: #f7e6c4;
          --cn-bg: #f7f6f3;
          --cn-card: #ffffff;
          --cn-surface-soft: #faf9f6;
          --cn-surface-warm: #fcfaf6;
          --cn-text: #202633;
          --cn-muted: #858b95;
          --cn-border: #e9e7e2;
          --cn-green: #139768;
          --cn-red: #df5c57;
          --cn-shadow: 0 7px 24px rgba(37, 30, 22, 0.04);
        }

        .cn-admin-shell, .cn-admin-shell * {
          box-sizing: border-box;
        }

        .cn-admin-shell {
          min-height: 100vh;
          display: flex;
          width: 100%;
          background: var(--cn-bg);
          color: var(--cn-text);
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          position: relative;
        }

        .cn-admin-shell button,
        .cn-admin-shell a,
        .cn-admin-shell label {
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;
        }

        .cn-admin-shell button {
          border: 0;
          cursor: pointer;
          font: inherit;
        }

        .cn-admin-shell input,
        .cn-admin-shell select,
        .cn-admin-shell textarea {
          font: inherit;
          color: var(--cn-text);
          background: #ffffff;
          border: 1px solid var(--cn-border);
          border-radius: 11px;
          max-width: 100%;
        }

        .cn-admin-shell input:focus,
        .cn-admin-shell select:focus,
        .cn-admin-shell textarea:focus {
          outline: none;
          border-color: var(--cn-brown-mid);
          box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.12);
        }

        .cn-admin-shell button:focus-visible,
        .cn-admin-shell a:focus-visible {
          outline: 3px solid rgba(140, 82, 43, 0.28);
          outline-offset: 2px;
        }

        .cn-admin-shell button:disabled {
          opacity: 0.48;
          cursor: not-allowed;
        }

        @keyframes cnShimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(220%); }
        }

        @keyframes cnPulseGlow {
          0%, 100% { opacity: 0.65; }
          50% { opacity: 1; }
        }

        @keyframes cnSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .cn-spin {
          animation: cnSpin 1s linear infinite;
        }

        .tabular-nums {
          font-variant-numeric: tabular-nums lining-nums;
        }

        /* Sidebar */
        .cn-sidebar-desktop {
          width: 254px;
          flex-shrink: 0;
          background: #ffffff;
          border-right: 1px solid var(--cn-border);
          padding: 20px 16px;
          display: none;
          flex-direction: column;
          justify-content: space-between;
          position: sticky;
          top: 0;
          height: 100vh;
          z-index: 20;
          overflow-y: auto;
        }

        @media (min-width: 1024px) {
          .cn-sidebar-desktop {
            display: flex;
          }
        }

        .cn-brand-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 22px;
          padding: 0 6px;
        }

        .cn-brand-mark {
          font-size: 20px;
          font-weight: 900;
          letter-spacing: -0.6px;
          color: var(--cn-brown);
        }

        .cn-brand-mark span {
          color: var(--cn-brown-dark);
        }

        .cn-brand-badge {
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
          padding: 3px 8px;
          border-radius: 999px;
          background: #f6efe6;
          color: var(--cn-brown);
          border: 1px solid #e6d8c6;
        }

        .cn-nav-list {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .cn-nav-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 12px;
          border-radius: 12px;
          background: transparent;
          color: #4b5260;
          font-size: 12.5px;
          font-weight: 700;
          text-align: left;
          transition: background 0.16s ease, color 0.16s ease;
        }

        .cn-nav-btn:hover {
          background: #f6f2ea;
          color: var(--cn-brown);
        }

        .cn-nav-btn.is-active {
          background: linear-gradient(145deg, #8c522b 0%, #713b17 65%, #3d1f10 100%);
          color: #ffffff;
          box-shadow: 0 6px 16px rgba(61, 31, 16, 0.18);
        }

        .cn-subnav-box {
          margin: 2px 0 6px 14px;
          padding-left: 10px;
          border-left: 2px solid #ece5d8;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .cn-subnav-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 10px;
          border-radius: 10px;
          background: transparent;
          color: #5b626d;
          font-size: 11.5px;
          font-weight: 700;
          text-align: left;
        }

        .cn-subnav-btn:hover {
          background: #f7f3eb;
          color: var(--cn-brown);
        }

        .cn-subnav-btn.is-active {
          background: #f6efe6;
          color: var(--cn-brown);
          font-weight: 850;
        }

        .cn-nav-left {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .cn-nav-pill {
          font-size: 10px;
          font-weight: 800;
          padding: 2px 7px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.18);
          color: inherit;
        }

        .cn-nav-btn:not(.is-active) .cn-nav-pill {
          background: #f4efe6;
          color: var(--cn-brown);
        }

        .cn-sidebar-footer {
          border-top: 1px solid var(--cn-border);
          padding-top: 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .cn-admin-profile {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 0 4px;
        }

        .cn-admin-avatar {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          background: linear-gradient(145deg, #8c522b, #3d1f10);
          color: #ffffff;
          font-size: 12px;
          font-weight: 800;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .cn-logout-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 9px 12px;
          border-radius: 11px;
          background: #fff3f2;
          border: 1px solid #f7d4d1;
          color: #c53030;
          font-size: 11.5px;
          font-weight: 750;
        }

        .cn-logout-btn:hover {
          background: #ffe4e2;
        }

        /* Mobile Drawer */
        .cn-mobile-drawer-backdrop {
          position: fixed;
          inset: 0;
          z-index: 60;
          background: rgba(23, 19, 15, 0.58);
          backdrop-filter: blur(4px);
          display: flex;
        }

        .cn-mobile-drawer {
          width: 280px;
          max-width: 85vw;
          height: 100%;
          background: #ffffff;
          border-right: 1px solid var(--cn-border);
          padding: 20px 16px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          overflow-y: auto;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
        }

        /* Main Area */
        .cn-main {
          flex: 1;
          min-width: 0;
          padding: 24px 28px 40px;
        }

        @media (max-width: 639px) {
          .cn-main {
            padding: 12px 12px 28px;
          }
        }

        .cn-container {
          max-width: 1160px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .cn-header {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding-bottom: 16px;
          border-bottom: 1px solid var(--cn-border);
        }

        .cn-header-left {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }

        .cn-mobile-menu-btn {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: #ffffff;
          border: 1px solid var(--cn-border);
          color: var(--cn-brown);
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        @media (min-width: 1024px) {
          .cn-mobile-menu-btn {
            display: none;
          }
        }

        .cn-header h1 {
          margin: 0;
          font-size: 21px;
          font-weight: 850;
          letter-spacing: -0.4px;
          color: var(--cn-text);
        }

        .cn-header p {
          margin: 3px 0 0;
          font-size: 12px;
          color: var(--cn-muted);
        }

        .cn-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .cn-icon-btn {
          position: relative;
          height: 38px;
          padding: 0 12px;
          border-radius: 11px;
          background: #ffffff;
          border: 1px solid var(--cn-border);
          color: var(--cn-brown);
          font-size: 12px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          box-shadow: var(--cn-shadow);
        }

        .cn-icon-btn:hover {
          background: #f9f5f0;
          border-color: #d6c3ab;
        }

        .cn-badge-dot {
          min-width: 18px;
          height: 18px;
          padding: 0 5px;
          border-radius: 999px;
          background: var(--cn-red);
          color: #ffffff;
          font-size: 10px;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .cn-primary-btn {
          height: 38px;
          padding: 0 15px;
          border-radius: 11px;
          background: var(--cn-brown);
          color: #ffffff;
          font-size: 12px;
          font-weight: 750;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          box-shadow: 0 4px 12px rgba(113, 59, 23, 0.18);
        }

        .cn-primary-btn:hover {
          background: #542a12;
        }

        .cn-secondary-btn {
          height: 34px;
          padding: 0 12px;
          border-radius: 10px;
          background: var(--cn-surface-soft);
          border: 1px solid var(--cn-border);
          color: var(--cn-brown);
          font-size: 11.5px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .cn-secondary-btn:hover {
          background: #f3efe8;
        }

        .cn-danger-btn {
          height: 34px;
          padding: 0 11px;
          border-radius: 9px;
          background: #fff3f2;
          border: 1px solid #f7d4d1;
          color: #c53030;
          font-size: 11px;
          font-weight: 750;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .cn-danger-btn:hover {
          background: #ffe4e2;
        }

        .cn-minus-btn {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          background: #fdf6ec;
          border: 1px solid #e7d4b3;
          color: var(--cn-brown);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: all 0.15s ease;
        }

        .cn-minus-btn:hover {
          background: #f7e6c4;
          border-color: var(--cn-brown-mid);
          color: var(--cn-brown-dark);
        }

        .cn-minus-btn.is-danger:hover {
          background: #ffe4e2;
          border-color: #f3b5b0;
          color: #c53030;
        }

        /* Banner & Product Grid */
        .cn-banner {
          background: linear-gradient(135deg, #3d1f10 0%, #713b17 58%, #8c522b 100%);
          color: #ffffff;
          border-radius: 18px;
          padding: 22px 24px;
          border: 1px solid rgba(243, 199, 124, 0.35);
          box-shadow: 0 12px 30px rgba(61, 31, 16, 0.16);
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }

        .cn-product-switcher {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          background: #ffffff;
          padding: 10px 12px;
          border-radius: 14px;
          border: 1px solid var(--cn-border);
          box-shadow: var(--cn-shadow);
        }

        .cn-products-grid {
          display: grid;
          grid-template-columns: repeat(1, minmax(0, 1fr));
          gap: 16px;
        }

        @media (min-width: 768px) {
          .cn-products-grid.is-multi {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        .cn-product-card {
          background: #ffffff;
          border: 1px solid var(--cn-border);
          border-radius: 18px;
          padding: 20px;
          box-shadow: var(--cn-shadow);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 14px;
        }

        .cn-product-icon {
          width: 42px;
          height: 42px;
          border-radius: 12px;
          color: #ffffff;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .cn-meter-wrap {
          background: #faf9f6;
          border: 1px solid #ece6da;
          border-radius: 13px;
          padding: 12px 14px;
        }

        .cn-meter-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 8px;
          font-size: 11px;
          font-weight: 800;
        }

        .cn-meter-track {
          position: relative;
          width: 100%;
          height: 8px;
          border-radius: 999px;
          background: #e9e3d7;
          overflow: hidden;
        }

        .cn-meter-fill {
          height: 100%;
          border-radius: 999px;
          transition: width 0.25s ease, background-color 0.25s ease;
          position: relative;
        }

        .cn-meter-shimmer {
          position: absolute;
          inset: 0;
          width: 45%;
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 255, 255, 0.55) 50%,
            transparent 100%
          );
          animation: cnShimmer 1.15s infinite;
        }

        .cn-pill {
          font-size: 9.5px;
          font-weight: 800;
          padding: 3px 9px;
          border-radius: 999px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .cn-pill-green {
          background: #e9f8f0;
          color: var(--cn-green);
          border: 1px solid #bcead3;
        }

        .cn-pill-gold {
          background: #fff2d6;
          color: #8c522b;
          border: 1px solid #edd39c;
        }

        .cn-pill-red {
          background: #fff3f2;
          color: #c53030;
          border: 1px solid #f7d4d1;
        }

        .cn-pill-neutral {
          background: #f3f1ed;
          color: #5b626d;
          border: 1px solid #e2ddd4;
        }

        /* Exact User-Mirrored Single-Column Step-by-Step Dropdown Flow */
        .cn-wizard-stage {
          max-width: 580px;
          width: 100%;
          margin: 6px auto 24px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .cn-wizard-pillbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .cn-wizard-currency-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 13px;
          border-radius: 12px;
          background: #ffffff;
          border: 1px solid #e6ddd0;
          box-shadow: 0 4px 14px rgba(37, 30, 22, 0.04);
          font-size: 12px;
          font-weight: 800;
          color: #202633;
        }

        .cn-wizard-rate-pill {
          flex: 1;
          padding: 9px 16px;
          border-radius: 12px;
          background: linear-gradient(135deg, #5a2c12 0%, #3d1f10 100%);
          color: #f3c77c;
          font-size: 12px;
          font-weight: 800;
          text-align: right;
          box-shadow: 0 6px 18px rgba(61, 31, 16, 0.16);
          border: 1px solid rgba(243, 199, 124, 0.25);
        }

        .cn-step-box {
          background: #ffffff;
          border: 1px solid #e7dfd1;
          border-radius: 18px;
          padding: 16px 18px;
          box-shadow: 0 6px 20px rgba(61, 31, 16, 0.04);
          transition: border-color 0.16s ease, box-shadow 0.16s ease;
        }

        .cn-step-box.is-open {
          border-color: #c8a87e;
          box-shadow: 0 12px 28px rgba(61, 31, 16, 0.08);
        }

        .cn-step-label-center {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 800;
          color: #5b626d;
          margin-bottom: 10px;
          text-align: center;
        }

        .cn-dropdown-trigger {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 11px 14px;
          border-radius: 12px;
          background: #fcfbf9;
          border: 1px solid #e4dccf;
          color: #202633;
          text-align: left;
          transition: all 0.15s ease;
        }

        .cn-dropdown-trigger:hover {
          border-color: var(--cn-brown-mid);
          background: #faf6ef;
        }

        .cn-dropdown-badge {
          width: 26px;
          height: 26px;
          border-radius: 7px;
          background: #3d1f10;
          color: #f3c77c;
          font-size: 12px;
          font-weight: 900;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .cn-step-drawer {
          margin-top: 12px;
          padding-top: 12px;
          border-top: 1px dashed #e6ddd0;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .cn-choice-chip {
          flex: 1;
          min-width: 64px;
          padding: 8px 10px;
          border-radius: 10px;
          background: #f9f7f3;
          border: 1px solid #e5ddd0;
          color: #3f4654;
          font-size: 11.5px;
          font-weight: 750;
          text-align: center;
          transition: all 0.14s ease;
        }

        .cn-choice-chip.is-selected {
          background: linear-gradient(135deg, #713b17 0%, #3d1f10 100%);
          color: #ffffff;
          border-color: #3d1f10;
          box-shadow: 0 4px 12px rgba(61, 31, 16, 0.16);
        }

        .cn-payout-bar {
          background: linear-gradient(135deg, #5c2d12 0%, #3d1f10 100%);
          color: #ffffff;
          border-radius: 13px;
          padding: 13px 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          border: 1px solid rgba(243, 199, 124, 0.3);
        }

        .cn-field-label {
          display: block;
          font-size: 10.5px;
          font-weight: 800;
          color: #5b626d;
          margin-bottom: 4px;
        }

        .cn-field-input {
          width: 100%;
          padding: 8px 11px;
          font-size: 12px;
        }

        .cn-option-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 11px;
          border-radius: 11px;
          background: #faf8f4;
          border: 1px solid #ece4d6;
          font-size: 12px;
        }

        /* Inbox & Chat Modal */
        .cn-inbox-card {
          background: var(--cn-card);
          border: 1px solid var(--cn-border);
          border-radius: 16px;
          overflow: hidden;
          box-shadow: var(--cn-shadow);
        }

        .cn-inbox-header {
          padding: 18px 20px;
          background: var(--cn-surface-warm);
          border-bottom: 1px solid var(--cn-border);
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .cn-chat-row {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 14px 18px;
          background: #ffffff;
          border-bottom: 1px solid #f0ece4;
          text-align: left;
        }

        .cn-chat-row:hover {
          background: #faf7f2;
        }

        .cn-chat-row:last-child {
          border-bottom: 0;
        }

        .cn-avatar-circle {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: linear-gradient(145deg, #8c522b, #3d1f10);
          color: #ffffff;
          font-size: 13px;
          font-weight: 800;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .cn-modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 70;
          background: rgba(23, 19, 15, 0.68);
          backdrop-filter: blur(5px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
        }

        .cn-chat-modal {
          width: 100%;
          max-width: 760px;
          height: 86vh;
          min-height: 500px;
          background: #ffffff;
          border: 1px solid var(--cn-border);
          border-radius: 18px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 24px 72px rgba(20, 14, 8, 0.28);
        }

        @media (max-width: 639px) {
          .cn-chat-modal {
            height: 100dvh;
            border-radius: 0;
          }
          .cn-modal-backdrop {
            padding: 0;
          }
        }

        .cn-confirm-card {
          width: 100%;
          max-width: 430px;
          background: #ffffff;
          border: 1px solid var(--cn-border);
          border-radius: 18px;
          overflow: hidden;
          box-shadow: 0 24px 72px rgba(20, 14, 8, 0.25);
        }
      `}</style>

      {/* In-app Confirmation Modal */}
      {confirmDialog && (
        <div
          className="cn-modal-backdrop"
          style={{ zIndex: 100 }}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeConfirmation(false);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cn-admin-confirm-title"
            aria-describedby="cn-admin-confirm-desc"
            className="cn-confirm-card"
          >
            <div
              style={{
                height: 4,
                width: '100%',
                background: 'linear-gradient(90deg, #8c522b, #713b17, #f3c77c)',
              }}
            />
            <div style={{ padding: 24 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: '#fff3f2',
                  border: '1px solid #f7d4d1',
                  color: '#c53030',
                  display: 'grid',
                  placeItems: 'center',
                  marginBottom: 14,
                }}
              >
                <AlertTriangle size={22} />
              </div>
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 800,
                  letterSpacing: 1.2,
                  textTransform: 'uppercase',
                  color: '#8c522b',
                }}
              >
                CARDNEXT ADMIN CONFIRMATION
              </span>
              <h2
                id="cn-admin-confirm-title"
                style={{ margin: '6px 0 8px', fontSize: 19, fontWeight: 850 }}
              >
                {confirmDialog.title}
              </h2>
              <p
                id="cn-admin-confirm-desc"
                style={{
                  margin: 0,
                  fontSize: 12.5,
                  lineHeight: 1.55,
                  color: '#6b7280',
                }}
              >
                {confirmDialog.message}
              </p>
              <div
                style={{
                  marginTop: 22,
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 10,
                }}
              >
                <button
                  type="button"
                  className="cn-secondary-btn"
                  onClick={() => closeConfirmation(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="cn-danger-btn"
                  style={{ height: 38, padding: '0 16px' }}
                  onClick={() => closeConfirmation(true)}
                >
                  {confirmDialog.confirmLabel}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Image Lightbox Modal */}
      {lightboxImg && (
        <div
          className="cn-modal-backdrop"
          style={{ zIndex: 90, background: 'rgba(20, 14, 8, 0.9)' }}
          onClick={() => setLightboxImg(null)}
        >
          <div
            style={{
              position: 'relative',
              maxWidth: 960,
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              aria-label="Close image preview"
              style={{
                position: 'absolute',
                top: -44,
                right: 0,
                width: 36,
                height: 36,
                borderRadius: 999,
                background: '#ffffff',
                color: '#202633',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <X size={18} />
            </button>
            <img
              src={lightboxImg}
              alt="Enlarged attachment"
              style={{
                maxHeight: '78vh',
                maxWidth: '100%',
                borderRadius: 16,
                objectFit: 'contain',
                border: '2px solid rgba(243,199,124,0.4)',
              }}
            />
            <a
              href={lightboxImg}
              download={`cardnext-admin-image-${Date.now()}.png`}
              className="cn-primary-btn"
              style={{ marginTop: 14, textDecoration: 'none' }}
            >
              <Download size={15} />
              <span>Download Image</span>
            </a>
          </div>
        </div>
      )}

      {/* Interactive Chat Modal */}
      {activeChatModalUser && (
        <div className="cn-modal-backdrop">
          <div className="cn-chat-modal">
            <div
              style={{
                padding: '14px 18px',
                background: 'var(--cn-surface-warm)',
                borderBottom: '1px solid var(--cn-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div className="cn-avatar-circle">
                  {(activeChatModalUser.name || activeChatModalUser.email || 'V')
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p.charAt(0))
                    .join('')
                    .toUpperCase()}
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: 14,
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {activeChatModalUser.name ||
                        activeChatModalUser.email ||
                        'Site Visitor'}
                    </span>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: 'var(--cn-green)',
                        display: 'inline-block',
                      }}
                    />
                  </h3>
                  <p
                    style={{
                      margin: '2px 0 0',
                      fontSize: 11,
                      color: '#8c522b',
                      fontWeight: 600,
                    }}
                  >
                    {activeChatModalUser.email || 'Website visitor'} · Client inquiry
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseChatModal}
                aria-label="Close conversation"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: '#ffffff',
                  border: '1px solid var(--cn-border)',
                  color: '#202633',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div
              style={{
                flex: 1,
                minHeight: 0,
                padding: 18,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                background: '#f7f6f3',
              }}
            >
              {modalMessages.map((msg, idx) => {
                const isAdmin = msg.sender === 'admin';
                return (
                  <div
                    key={msg.id || idx}
                    style={{
                      display: 'flex',
                      justifyContent: isAdmin ? 'flex-end' : 'flex-start',
                      position: 'relative',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: '78%',
                        padding: '10px 14px',
                        borderRadius: 14,
                        borderBottomRightRadius: isAdmin ? 4 : 14,
                        borderBottomLeftRadius: isAdmin ? 14 : 4,
                        background: isAdmin
                          ? 'linear-gradient(145deg, #8c522b 0%, #713b17 75%, #3d1f10 100%)'
                          : '#ffffff',
                        color: isAdmin ? '#ffffff' : '#202633',
                        border: isAdmin ? 'none' : '1px solid var(--cn-border)',
                        boxShadow: '0 4px 14px rgba(37, 30, 22, 0.05)',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10,
                          opacity: 0.75,
                          marginBottom: 4,
                          textAlign: 'right',
                        }}
                      >
                        {msg.timestamp || 'Just now'}
                      </div>

                      {msg.text && msg.text.startsWith('[QUOTED_REPLY') ? (
                        (() => {
                          const match = msg.text.match(
                            /\[QUOTED_REPLY\((.*?)\)\]: (.*?)(?:\n|$)/
                          );
                          if (!match) {
                            return (
                              <p style={{ margin: 0, fontSize: 13 }}>{msg.text}</p>
                            );
                          }
                          const cleanBody = msg.text
                            .replace(/\[QUOTED_REPLY.*?\]:.*?\n?/, '')
                            .trim();
                          return (
                            <div>
                              <div
                                style={{
                                  marginBottom: 8,
                                  padding: '6px 10px',
                                  borderRadius: 8,
                                  background: isAdmin
                                    ? 'rgba(255,255,255,0.14)'
                                    : '#faf6ef',
                                  borderLeft: '3px solid #f3c77c',
                                  fontSize: 11,
                                  fontStyle: 'italic',
                                }}
                              >
                                <strong
                                  style={{
                                    fontStyle: 'normal',
                                    display: 'block',
                                    fontSize: 9.5,
                                    textTransform: 'uppercase',
                                  }}
                                >
                                  Replying to {match[1]}
                                </strong>
                                {match[2]}
                              </div>
                              <p
                                style={{
                                  margin: 0,
                                  fontSize: 13,
                                  lineHeight: 1.5,
                                  whiteSpace: 'pre-wrap',
                                }}
                              >
                                {cleanBody}
                              </p>
                            </div>
                          );
                        })()
                      ) : msg.text &&
                        (msg.text.startsWith('[IMAGE_ATTACHMENT]:') ||
                          msg.text.startsWith('[FILE_ATTACHMENT')) ? (
                        (() => {
                          const isImg = msg.text.startsWith('[IMAGE_ATTACHMENT]:');
                          const parts = msg.text
                            .replace(
                              isImg ? '[IMAGE_ATTACHMENT]:' : /\[FILE_ATTACHMENT.*?\]:/,
                              ''
                            )
                            .split('\n');
                          const mediaUrl = parts[0]?.trim();
                          const caption = parts.slice(1).join('\n').trim();
                          return (
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                              }}
                            >
                              {isImg && mediaUrl && (
                                <img
                                  src={mediaUrl}
                                  alt="Attached media"
                                  onClick={() => setLightboxImg(mediaUrl)}
                                  style={{
                                    maxHeight: 220,
                                    width: '100%',
                                    objectFit: 'contain',
                                    borderRadius: 10,
                                    cursor: 'pointer',
                                  }}
                                />
                              )}
                              {caption && (
                                <p
                                  style={{
                                    margin: 0,
                                    fontSize: 13,
                                    lineHeight: 1.5,
                                  }}
                                >
                                  {caption}
                                </p>
                              )}
                            </div>
                          );
                        })()
                      ) : msg.text && msg.text.startsWith('[VIDEO_ATTACHMENT]:') ? (
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                          }}
                        >
                          {msg.text.split('\n')[1] && (
                            <p
                              style={{
                                margin: 0,
                                fontSize: 12,
                                fontStyle: 'italic',
                              }}
                            >
                              {msg.text.split('\n')[1]}
                            </p>
                          )}
                          <video
                            controls
                            style={{
                              maxHeight: 220,
                              width: '100%',
                              borderRadius: 10,
                            }}
                          >
                            <source
                              src={msg.text
                                .replace('[VIDEO_ATTACHMENT]:', '')
                                .split('\n')[0]
                                .trim()}
                            />
                          </video>
                        </div>
                      ) : (
                        <p
                          style={{
                            margin: 0,
                            fontSize: 13,
                            lineHeight: 1.5,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {msg.text}
                        </p>
                      )}

                      <div
                        style={{
                          marginTop: 6,
                          display: 'flex',
                          justifyContent: 'flex-end',
                          gap: 8,
                          fontSize: 10.5,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setReplyingTo(msg)}
                          style={{
                            background: 'transparent',
                            color: isAdmin ? '#f3c77c' : '#713b17',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: 0,
                          }}
                        >
                          <CornerUpLeft size={11} /> Reply
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          style={{
                            background: 'transparent',
                            color: isAdmin ? '#ffd4d1' : '#c53030',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: 0,
                          }}
                        >
                          <Trash2 size={11} /> Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={modalScrollRef} />
            </div>

            {replyingTo && (
              <div
                style={{
                  padding: '8px 16px',
                  background: '#fcfaf6',
                  borderTop: '1px solid #e7dfd1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  fontSize: 11.5,
                }}
              >
                <div
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <strong style={{ color: '#713b17' }}>Replying to:</strong>{' '}
                  <span style={{ color: '#5b626d' }}>{replyingTo.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  style={{
                    background: 'transparent',
                    color: '#c53030',
                    fontWeight: 700,
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {modalMediaFile && (
              <div
                style={{
                  padding: '8px 16px',
                  background: '#f6efe6',
                  borderTop: '1px solid #e6d8c6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  fontSize: 11.5,
                  color: '#713b17',
                  fontWeight: 700,
                }}
              >
                <span>
                  Attached {modalMediaType}: {modalMediaFile.name}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setModalMediaFile(null);
                    setModalMediaType(null);
                  }}
                  style={{
                    background: 'transparent',
                    color: '#c53030',
                    fontWeight: 700,
                  }}
                >
                  Remove
                </button>
              </div>
            )}

            {showEmojiPicker && (
              <div
                style={{
                  position: 'absolute',
                  bottom: 84,
                  left: 20,
                  background: '#ffffff',
                  border: '1px solid var(--cn-border)',
                  borderRadius: 14,
                  padding: 10,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(6, 1fr)',
                  gap: 6,
                  boxShadow: '0 16px 36px rgba(37, 30, 22, 0.18)',
                  zIndex: 80,
                }}
              >
                {[
                  '😊',
                  '🚀',
                  '🔥',
                  '💡',
                  '👍',
                  '🎉',
                  '💻',
                  '⚡',
                  '🛠️',
                  '⭐',
                  '❤️',
                  '🙌',
                ].map((emoji, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={() => addEmoji(emoji)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 8,
                      background: '#faf9f6',
                      fontSize: 16,
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            <div
              style={{
                padding: '12px 16px',
                background: '#ffffff',
                borderTop: '1px solid var(--cn-border)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                className="cn-secondary-btn"
                style={{
                  width: 38,
                  height: 38,
                  padding: 0,
                  justifyContent: 'center',
                }}
                title="Insert Emoji"
              >
                <Smile size={16} />
              </button>

              <label
                className="cn-secondary-btn"
                style={{
                  width: 38,
                  height: 38,
                  padding: 0,
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
                title="Attach Image"
              >
                <ImageIcon size={16} />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleMediaAttach(e, 'image')}
                  style={{ display: 'none' }}
                />
              </label>

              <label
                className="cn-secondary-btn"
                style={{
                  width: 38,
                  height: 38,
                  padding: 0,
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
                title="Attach Video"
              >
                <Video size={16} />
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => handleMediaAttach(e, 'video')}
                  style={{ display: 'none' }}
                />
              </label>

              <input
                type="text"
                value={modalInputText}
                onChange={(e) => setModalInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendModalMessage();
                }}
                placeholder={`Message ${
                  activeChatModalUser.name ||
                  activeChatModalUser.email ||
                  'Site Visitor'
                }...`}
                style={{ flex: 1, height: 40, padding: '0 12px', fontSize: 12.5 }}
              />

              <button
                type="button"
                onClick={handleSendModalMessage}
                disabled={
                  isSendingModalMsg || (!modalInputText.trim() && !modalMediaFile)
                }
                className="cn-primary-btn"
                style={{ height: 40 }}
              >
                <Send size={14} />
                <span>{isSendingModalMsg ? 'Sending...' : 'Send'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="cn-sidebar-desktop">
        <div>
          <div className="cn-brand-row">
            <span className="cn-brand-mark">
              card<span>NEXT</span>
            </span>
            <span className="cn-brand-badge">Admin</span>
          </div>

          <nav className="cn-nav-list" aria-label="Admin navigation">
            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                setSelectedProductView('all');
              }}
              className={`cn-nav-btn ${
                activeTab === 'overview' ? 'is-active' : ''
              }`}
            >
              <span className="cn-nav-left">
                <LayoutDashboard size={16} />
                <span>Overview</span>
              </span>
              <span className="cn-nav-pill tabular-nums">
                {connectedCount}/{products.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setProductMenuExpanded((prev) => !prev)}
              className={`cn-nav-btn ${
                activeTab === 'giftcard-sell-config' ? 'is-active' : ''
              }`}
            >
              <span className="cn-nav-left">
                <Package size={16} />
                <span>Product</span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span className="cn-nav-pill tabular-nums">
                  {(sellConfig.customProducts || []).length}
                </span>
                {productMenuExpanded ? (
                  <ChevronDown size={14} />
                ) : (
                  <ChevronRight size={14} />
                )}
              </span>
            </button>

            {productMenuExpanded && (
              <div className="cn-subnav-box">
                <button
                  type="button"
                  onClick={() => setActiveTab('giftcard-sell-config')}
                  className={`cn-subnav-btn ${
                    activeTab === 'giftcard-sell-config' ? 'is-active' : ''
                  }`}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Gift size={13} />
                    <span>Gift Card Sell</span>
                  </span>
                  <span className="cn-nav-pill tabular-nums">
                    {(sellConfig.customProducts || []).length}
                  </span>
                </button>
              </div>
            )}

            {PRODUCT_DEFINITIONS.map((prod) => {
              const IconComp = prod.icon;
              const liveState = products.find((p) => p.id === prod.id);
              const isSelected =
                activeTab === 'products' && selectedProductView === prod.id;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => {
                    setActiveTab('products');
                    setSelectedProductView(prod.id);
                  }}
                  className={`cn-nav-btn ${isSelected ? 'is-active' : ''}`}
                >
                  <span className="cn-nav-left">
                    <IconComp size={16} />
                    <span>{prod.keyName}</span>
                  </span>
                  <span className="cn-nav-pill tabular-nums">
                    {liveState?.status === 'loading'
                      ? '...'
                      : `${liveState?.percent ?? 0}%`}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={`cn-nav-btn ${
                activeTab === 'messages' ? 'is-active' : ''
              }`}
            >
              <span className="cn-nav-left">
                <Mail size={16} />
                <span>Inbox</span>
              </span>
              {contacts.length > 0 && (
                <span className="cn-nav-pill tabular-nums">
                  {contacts.length}
                </span>
              )}
            </button>
          </nav>
        </div>

        <div className="cn-sidebar-footer">
          <div className="cn-admin-profile">
            <div className="cn-admin-avatar">
              {adminName.charAt(0).toUpperCase()}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 9.5,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  color: '#858b95',
                }}
              >
                Workspace
              </div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 750,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {adminName}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="cn-logout-btn"
          >
            <LogOut size={14} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div
          className="cn-mobile-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileSidebarOpen(false);
          }}
        >
          <div className="cn-mobile-drawer">
            <div>
              <div className="cn-brand-row">
                <span className="cn-brand-mark">
                  card<span>NEXT</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close navigation menu"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    background: '#f5f3ef',
                    color: '#202633',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              <nav className="cn-nav-list">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('overview');
                    setSelectedProductView('all');
                    setMobileSidebarOpen(false);
                  }}
                  className={`cn-nav-btn ${
                    activeTab === 'overview' ? 'is-active' : ''
                  }`}
                >
                  <span className="cn-nav-left">
                    <LayoutDashboard size={16} />
                    <span>Overview</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('giftcard-sell-config');
                    setMobileSidebarOpen(false);
                  }}
                  className={`cn-nav-btn ${
                    activeTab === 'giftcard-sell-config' ? 'is-active' : ''
                  }`}
                >
                  <span className="cn-nav-left">
                    <Package size={16} />
                    <span>Product · Gift Card Sell</span>
                  </span>
                  <span className="cn-nav-pill tabular-nums">
                    {(sellConfig.customProducts || []).length}
                  </span>
                </button>

                {PRODUCT_DEFINITIONS.map((prod) => {
                  const IconComp = prod.icon;
                  const liveState = products.find((p) => p.id === prod.id);
                  const isSelected =
                    activeTab === 'products' && selectedProductView === prod.id;
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => {
                        setActiveTab('products');
                        setSelectedProductView(prod.id);
                        setMobileSidebarOpen(false);
                      }}
                      className={`cn-nav-btn ${isSelected ? 'is-active' : ''}`}
                    >
                      <span className="cn-nav-left">
                        <IconComp size={16} />
                        <span>{prod.keyName}</span>
                      </span>
                      <span className="cn-nav-pill tabular-nums">
                        {liveState?.percent ?? 0}%
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('messages');
                    setMobileSidebarOpen(false);
                  }}
                  className={`cn-nav-btn ${
                    activeTab === 'messages' ? 'is-active' : ''
                  }`}
                >
                  <span className="cn-nav-left">
                    <Mail size={16} />
                    <span>Inbox</span>
                  </span>
                  {contacts.length > 0 && (
                    <span className="cn-nav-pill tabular-nums">
                      {contacts.length}
                    </span>
                  )}
                </button>
              </nav>
            </div>

            <div className="cn-sidebar-footer">
              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  handleLogout();
                }}
                className="cn-logout-btn"
              >
                <LogOut size={14} />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="cn-main">
        <div className="cn-container">
          <header className="cn-header">
            <div className="cn-header-left">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="cn-mobile-menu-btn"
                aria-label="Open navigation menu"
              >
                <Menu size={18} />
              </button>
              <div>
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 800,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                    color: '#8c522b',
                    display: 'block',
                  }}
                >
                  CARDNEXT ADMIN WORKSPACE
                </span>
                <h1>{pageHeading}</h1>
                <p>{pageSubtitle}</p>
              </div>
            </div>

            <div className="cn-header-actions">
              <button
                type="button"
                onClick={() => setActiveTab('giftcard-sell-config')}
                className="cn-icon-btn"
              >
                <Gift size={14} />
                <span>Gift Card Sell</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('messages')}
                className="cn-icon-btn"
                aria-label={`Open messages, ${chatContacts.length} conversations`}
              >
                <Mail size={15} />
                <span>Inbox</span>
                {chatContacts.length > 0 && (
                  <span className="cn-badge-dot tabular-nums">
                    {chatContacts.length > 99 ? '99+' : chatContacts.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  fetchContacts();
                  verifyAllProducts();
                }}
                disabled={anyLoading}
                className="cn-icon-btn"
              >
                <RefreshCw
                  size={14}
                  className={anyLoading ? 'cn-spin' : ''}
                />
                <span>
                  {anyLoading ? 'Checking...' : 'Check All APIs'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleOpenStore}
                className="cn-primary-btn"
              >
                <span>Live Store</span>
                <ExternalLink size={14} />
              </button>
            </div>
          </header>

          {/* Overview & Individual Product API Views */}
          {(activeTab === 'overview' || activeTab === 'products') && (
            <>
              <section className="cn-banner">
                <div>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      letterSpacing: 1.2,
                      textTransform: 'uppercase',
                      color: '#f3c77c',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      marginBottom: 4,
                    }}
                  >
                    <Sparkles size={12} /> LIVE ENDPOINT READINESS CHECK
                  </span>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 19,
                      fontWeight: 850,
                      color: '#ffffff',
                    }}
                  >
                    {connectedCount === products.length
                      ? '100% of Product APIs Connected'
                      : `${connectedCount} of ${products.length} Product APIs Verified 100% Connected`}
                  </h2>
                  <p
                    style={{
                      margin: '5px 0 0',
                      fontSize: 12,
                      color: 'rgba(255,255,255,0.82)',
                    }}
                  >
                    Host:{' '}
                    <strong style={{ color: '#f3c77c' }}>{API_BASE_URL}</strong>
                    {lastFullScan
                      ? ` · Last updated at ${formatClockTime(lastFullScan)}`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={verifyAllProducts}
                  disabled={anyLoading}
                  style={{
                    height: 40,
                    padding: '0 16px',
                    borderRadius: 11,
                    background: '#f3c77c',
                    color: '#23150d',
                    fontSize: 12,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                  }}
                >
                  <RefreshCw
                    size={14}
                    className={anyLoading ? 'cn-spin' : ''}
                  />
                  <span>
                    {anyLoading
                      ? 'Running Live Probes...'
                      : `Verify All ${products.length} Products`}
                  </span>
                </button>
              </section>

              <div
                className="cn-product-switcher"
                role="tablist"
                aria-label="Select product view"
              >
                <button
                  type="button"
                  onClick={() => setSelectedProductView('all')}
                  className={
                    selectedProductView === 'all'
                      ? 'cn-primary-btn'
                      : 'cn-secondary-btn'
                  }
                >
                  All {products.length} Products ({products.length})
                </button>

                {products.map((prod) => {
                  const IconComp = prod.icon;
                  const active = selectedProductView === prod.id;
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => setSelectedProductView(prod.id)}
                      className={active ? 'cn-primary-btn' : 'cn-secondary-btn'}
                    >
                      <IconComp size={13} />
                      <span>{prod.keyName}</span>
                      <span className="tabular-nums">
                        {prod.status === 'loading' ? '...' : `${prod.percent}%`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                className={`cn-products-grid ${
                  visibleProducts.length > 1 ? 'is-multi' : ''
                }`}
              >
                {visibleProducts.map((prod) => {
                  const IconComp = prod.icon;
                  const isLoading = prod.status === 'loading';
                  const isConnected = prod.status === 'connected';
                  const isError = prod.status === 'error';

                  const badgeClass = isLoading
                    ? 'cn-pill-gold'
                    : isConnected
                    ? 'cn-pill-green'
                    : isError
                    ? 'cn-pill-red'
                    : 'cn-pill-neutral';

                  const badgeText = isLoading
                    ? `VERIFYING · ${prod.percent}%`
                    : isConnected
                    ? '100% API CONNECTED'
                    : isError
                    ? 'AUTH / API ERROR'
                    : '0% · ENDPOINT NOT LIVE';

                  const barColor = isConnected
                    ? '#139768'
                    : isError
                    ? '#df5c57'
                    : '#8c522b';

                  return (
                    <article key={prod.id} className="cn-product-card">
                      <div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            gap: 12,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 12,
                              minWidth: 0,
                            }}
                          >
                            <div
                              className="cn-product-icon"
                              style={{ background: prod.accentGradient }}
                            >
                              <IconComp size={20} />
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <h3
                                style={{
                                  margin: 0,
                                  fontSize: 16,
                                  fontWeight: 850,
                                }}
                              >
                                {prod.keyName}
                              </h3>
                              <p
                                style={{
                                  margin: '2px 0 0',
                                  fontSize: 11.5,
                                  color: '#858b95',
                                }}
                              >
                                {prod.subtitle}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`cn-pill ${badgeClass}`}
                            style={{ flexShrink: 0 }}
                          >
                            <CheckCircle2 size={11} />
                            {badgeText}
                          </span>
                        </div>

                        <div className="cn-meter-wrap" style={{ marginTop: 14 }}>
                          <div className="cn-meter-header">
                            <span
                              style={{
                                color: isConnected
                                  ? '#139768'
                                  : isError
                                  ? '#c53030'
                                  : '#713b17',
                                animation: isLoading
                                  ? 'cnPulseGlow 1s infinite'
                                  : 'none',
                              }}
                            >
                              {isLoading
                                ? `Probing ${prod.matchedRoute}...`
                                : isConnected
                                ? '100% API Connection Verified'
                                : isError
                                ? 'API Check Rejected / Failed'
                                : 'Awaiting Live 2xx Endpoint'}
                            </span>
                            <span
                              className="tabular-nums"
                              style={{ color: '#202633' }}
                            >
                              {prod.percent}%
                            </span>
                          </div>

                          <div className="cn-meter-track">
                            <div
                              className="cn-meter-fill"
                              style={{
                                width: `${
                                  isLoading
                                    ? Math.max(24, prod.percent)
                                    : prod.percent
                                }%`,
                                backgroundColor: barColor,
                              }}
                            >
                              {isLoading && (
                                <div className="cn-meter-shimmer" />
                              )}
                            </div>
                          </div>
                        </div>

                        <p
                          style={{
                            margin: '12px 0 0',
                            fontSize: 12.5,
                            color: '#3f4654',
                            lineHeight: 1.5,
                          }}
                        >
                          {prod.detail}
                        </p>

                        <div
                          style={{
                            marginTop: 10,
                            padding: '8px 11px',
                            borderRadius: 10,
                            background: '#fcfaf6',
                            border: '1px solid #ece6da',
                            fontFamily:
                              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                            fontSize: 11,
                            color: '#3d1f10',
                          }}
                        >
                          {prod.lastResponseNote}
                        </div>
                      </div>

                      <div
                        style={{
                          paddingTop: 12,
                          borderTop: '1px solid #f0ece4',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: 11,
                          color: '#858b95',
                        }}
                      >
                        <span
                          style={{ fontFamily: 'monospace', color: '#5b626d' }}
                        >
                          {prod.matchedRoute}
                        </span>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <span className="tabular-nums">
                            {typeof prod.latencyMs === 'number'
                              ? `${prod.latencyMs}ms · `
                              : ''}
                            {prod.checkedAt
                              ? formatClockTime(prod.checkedAt)
                              : 'Not checked'}
                          </span>

                          <button
                            type="button"
                            onClick={() => verifyProductApi(prod.id)}
                            disabled={isLoading}
                            className="cn-secondary-btn"
                          >
                            <Play size={12} />
                            <span>
                              {isLoading ? 'Loading...' : 'Verify API'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}

          {/* Product -> Gift Card Sell Exact Single-Column Step-by-Step Dropdown Studio */}
          {activeTab === 'giftcard-sell-config' && (
            <div className="cn-wizard-stage">
              {configFeedback && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: '#fff8eb',
                    border: '1px solid #e7d5b2',
                    fontSize: 12,
                    fontWeight: 750,
                    color: '#713b17',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <span>{configFeedback}</span>
                  <button
                    type="button"
                    className="cn-minus-btn"
                    title="Dismiss notice"
                    aria-label="Dismiss notice"
                    onClick={() => setConfigFeedback('')}
                  >
                    <Minus size={13} />
                  </button>
                </div>
              )}

              {/* Top Currency & Rate Bar */}
              <div className="cn-wizard-pillbar">
                <div className="cn-wizard-currency-pill">
                  <select
                    aria-label="Preview payout currency"
                    value={previewCurrency}
                    onChange={(e) => setPreviewCurrency(e.target.value)}
                    style={{
                      border: 'none',
                      padding: 0,
                      fontWeight: 800,
                      fontSize: 12,
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    {Object.entries(sellConfig.currencies || {}).map(([code, meta]) => (
                      <option key={code} value={code}>
                        {meta?.label || `${code} (${meta?.symbol || code})`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="cn-wizard-rate-pill tabular-nums">
                  1 USD = {activeCurrencyObj.symbol}
                  {Number(activeCurrencyObj.rate || 1500).toLocaleString()}
                </div>

                <button
                  type="button"
                  title="Reset Gift Card Sell page to defaults"
                  aria-label="Reset Gift Card Sell page to defaults"
                  onClick={() =>
                    persistSellConfig(
                      normalizeGiftCardSellConfig({}),
                      'Reset Gift Card Sell page configuration to defaults.'
                    )
                  }
                  className="cn-secondary-btn"
                  style={{ height: 36, padding: '0 10px' }}
                >
                  <RotateCcw size={13} />
                </button>
              </div>

              {/* STEP 01 · Select Gift Card */}
              <section
                className={`cn-step-box ${openStepDrawer === 'step1' ? 'is-open' : ''}`}
              >
                <div className="cn-step-label-center">
                  <Gift size={13} style={{ color: '#713b17' }} />
                  <span>Step 01 · Select Gift Card</span>
                </div>

                <button
                  type="button"
                  className="cn-dropdown-trigger"
                  onClick={() => toggleStepDrawer('step1')}
                  aria-expanded={openStepDrawer === 'step1'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span className="cn-dropdown-badge">
                      {activeCustomCard?.logo || 'GC'}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13.5,
                          fontWeight: 800,
                          color: '#202633',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {activeCustomCard
                          ? activeCustomCard.name
                          : `Select Gift Card (${filteredCatalogForCountry.length} options)`}
                      </div>
                      <div style={{ fontSize: 11, color: '#858b95' }}>
                        {activeCustomCard
                          ? `${activeCustomCard.brand} · ${activeCustomCard.currency} ${activeCustomCard.min}–${activeCustomCard.max}`
                          : 'Click to add, edit, or hide dropdown gift cards'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 750,
                        color: '#8c522b',
                      }}
                    >
                      {(sellConfig.customProducts || []).length} custom
                    </span>
                    <ChevronDown
                      size={16}
                      style={{
                        color: '#713b17',
                        transform:
                          openStepDrawer === 'step1' ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.16s ease',
                      }}
                    />
                  </div>
                </button>

                {openStepDrawer === 'step1' && (
                  <div className="cn-step-drawer">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#3d1f10' }}>
                        Custom &amp; Active Dropdown Cards
                      </span>
                      <button
                        type="button"
                        className="cn-primary-btn"
                        style={{ height: 30, padding: '0 11px', fontSize: 11 }}
                        onClick={() => setShowAddCardInline((v) => !v)}
                      >
                        {showAddCardInline ? <Minus size={12} /> : <Plus size={12} />}
                        <span>{showAddCardInline ? 'Close Form' : 'New Card'}</span>
                      </button>
                    </div>

                    {showAddCardInline && (
                      <form
                        onSubmit={handleAddGiftCardOption}
                        style={{
                          padding: 12,
                          borderRadius: 13,
                          background: '#faf8f4',
                          border: '1px solid #e6ddd0',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'grid', gridTemplateColumns: '56px 1fr 1fr', gap: 7 }}>
                          <div>
                            <label className="cn-field-label">Icon</label>
                            <input
                              type="text"
                              className="cn-field-input"
                              value={newCardEmoji}
                              onChange={(e) => setNewCardEmoji(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="cn-field-label">Card Name</label>
                            <input
                              type="text"
                              placeholder="Apple Gift Card US"
                              className="cn-field-input"
                              value={newCardName}
                              onChange={(e) => setNewCardName(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="cn-field-label">Brand</label>
                            <input
                              type="text"
                              placeholder="Apple"
                              className="cn-field-input"
                              value={newCardBrand}
                              onChange={(e) => {
                                setNewCardBrand(e.target.value);
                                setNewCardCategory(e.target.value || 'Gift Cards');
                              }}
                            />
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 84px', gap: 7 }}>
                          <div>
                            <label className="cn-field-label">Country</label>
                            <select
                              className="cn-field-input"
                              value={newCardCountry}
                              onChange={(e) => setNewCardCountry(e.target.value)}
                            >
                              {(sellConfig.countries || []).map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.flag} {c.name} ({c.code})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="cn-field-label">Currency</label>
                            <select
                              className="cn-field-input"
                              value={newCardCurr}
                              onChange={(e) => setNewCardCurr(e.target.value)}
                            >
                              <option value="USD">USD</option>
                              <option value="NGN">NGN</option>
                              <option value="EUR">EUR</option>
                              <option value="GBP">GBP</option>
                              <option value="CAD">CAD</option>
                            </select>
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.3fr', gap: 7 }}>
                          <div>
                            <label className="cn-field-label">Min</label>
                            <input
                              type="number"
                              className="cn-field-input"
                              value={newCardMin}
                              onChange={(e) => setNewCardMin(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="cn-field-label">Max</label>
                            <input
                              type="number"
                              className="cn-field-input"
                              value={newCardMax}
                              onChange={(e) => setNewCardMax(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="cn-field-label">Quick Values</label>
                            <input
                              type="text"
                              placeholder="25, 50, 100"
                              className="cn-field-input"
                              value={newCardFixedList}
                              onChange={(e) => setNewCardFixedList(e.target.value)}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="cn-field-label">Description</label>
                          <input
                            type="text"
                            placeholder="Optional note shown under card details"
                            className="cn-field-input"
                            value={newCardDesc}
                            onChange={(e) => setNewCardDesc(e.target.value)}
                          />
                        </div>

                        <button
                          type="submit"
                          className="cn-primary-btn"
                          style={{ height: 34, justifyContent: 'center' }}
                        >
                          <Plus size={13} />
                          <span>Add to Step 01 Dropdown</span>
                        </button>
                      </form>
                    )}

                    {(sellConfig.customProducts || []).length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {sellConfig.customProducts.map((cp) => {
                          const isSelected = activeCustomCard?.id === cp.id;
                          return (
                            <div
                              key={cp.id}
                              className="cn-option-row"
                              style={{
                                borderColor: isSelected ? '#8c522b' : '#ece4d6',
                                background: isSelected ? '#f8f2e8' : '#faf8f4',
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedEditableCardId(cp.id)}
                                style={{
                                  flex: 1,
                                  textAlign: 'left',
                                  background: 'transparent',
                                  color: '#202633',
                                  fontWeight: 750,
                                  padding: 0,
                                }}
                              >
                                {cp.logo} {cp.name}{' '}
                                <span style={{ color: '#858b95', fontWeight: 600 }}>
                                  ({cp.countryCode} · {cp.currency} {cp.min}–{cp.max})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="cn-minus-btn is-danger"
                                style={{ width: 26, height: 26 }}
                                title={`Remove ${cp.name}`}
                                aria-label={`Remove ${cp.name}`}
                                onClick={() => handleRemoveCustomCard(cp.id, cp.name)}
                              >
                                <Minus size={12} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {activeCustomCard && (
                      <div
                        style={{
                          padding: 11,
                          borderRadius: 12,
                          background: '#fcfbf9',
                          border: '1px solid #e7dfd1',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ fontSize: 10.5, fontWeight: 800, color: '#8c522b' }}>
                          EDITING SELECTED CARD: {activeCustomCard.name}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '52px 1fr 1fr', gap: 7 }}>
                          <input
                            type="text"
                            aria-label="Card icon"
                            className="cn-field-input"
                            value={activeCustomCard.logo || '🎁'}
                            onChange={(e) =>
                              handleUpdateCustomCard(activeCustomCard.id, {
                                logo: e.target.value,
                              })
                            }
                          />
                          <input
                            type="text"
                            aria-label="Card name"
                            className="cn-field-input"
                            value={activeCustomCard.name || ''}
                            onChange={(e) =>
                              handleUpdateCustomCard(activeCustomCard.id, {
                                name: e.target.value,
                              })
                            }
                          />
                          <input
                            type="text"
                            aria-label="Quick values"
                            placeholder="25, 50, 100"
                            className="cn-field-input"
                            value={(activeCustomCard.fixedDenominations || []).join(', ')}
                            onChange={(e) =>
                              handleUpdateCustomCard(activeCustomCard.id, {
                                fixedDenominations: parseNumberList(e.target.value),
                              })
                            }
                          />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 2fr', gap: 7 }}>
                          <input
                            type="number"
                            aria-label="Min value"
                            className="cn-field-input"
                            value={activeCustomCard.min ?? 10}
                            onChange={(e) =>
                              handleUpdateCustomCard(activeCustomCard.id, {
                                min: Math.max(1, Number(e.target.value) || 10),
                              })
                            }
                          />
                          <input
                            type="number"
                            aria-label="Max value"
                            className="cn-field-input"
                            value={activeCustomCard.max ?? 500}
                            onChange={(e) =>
                              handleUpdateCustomCard(activeCustomCard.id, {
                                max: Math.max(1, Number(e.target.value) || 500),
                              })
                            }
                          />
                          <input
                            type="text"
                            aria-label="Card description"
                            placeholder="Description"
                            className="cn-field-input"
                            value={activeCustomCard.desc || ''}
                            onChange={(e) =>
                              handleUpdateCustomCard(activeCustomCard.id, {
                                desc: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <input
                        type="text"
                        className="cn-field-input"
                        placeholder={`Filter ${previewCountry} catalog cards to show/hide...`}
                        style={{ marginBottom: 6 }}
                        value={catalogSearch}
                        onChange={(e) => setCatalogSearch(e.target.value)}
                      />
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 5,
                          maxHeight: 150,
                          overflowY: 'auto',
                        }}
                      >
                        {filteredCatalogForCountry.slice(0, 18).map((item) => {
                          const idStr = String(item.id);
                          const isHidden = hiddenProductSet.has(idStr);
                          return (
                            <div key={idStr} className="cn-option-row" style={{ padding: '6px 10px' }}>
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.name} ({item.currency})
                              </span>
                              <button
                                type="button"
                                className="cn-secondary-btn"
                                style={{ height: 24, padding: '0 8px', fontSize: 10 }}
                                onClick={() => handleToggleHideProduct(idStr)}
                              >
                                {isHidden ? 'Hidden' : 'Visible'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* STEP 02 · Select Country */}
              <section
                className={`cn-step-box ${openStepDrawer === 'step2' ? 'is-open' : ''}`}
              >
                <div className="cn-step-label-center">
                  <Globe size={13} style={{ color: '#713b17' }} />
                  <span>Step 02 · Select Country</span>
                </div>

                <button
                  type="button"
                  className="cn-dropdown-trigger"
                  onClick={() => toggleStepDrawer('step2')}
                  aria-expanded={openStepDrawer === 'step2'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 16 }}>{activeCountryObj.flag}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 800 }}>
                      {activeCountryObj.name}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 800, color: '#858b95' }}>
                      {activeCountryObj.code}
                    </span>
                    <ChevronDown
                      size={16}
                      style={{
                        color: '#713b17',
                        transform:
                          openStepDrawer === 'step2' ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.16s ease',
                      }}
                    />
                  </div>
                </button>

                {openStepDrawer === 'step2' && (
                  <div className="cn-step-drawer">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#3d1f10' }}>
                        Available Countries ({(sellConfig.countries || []).length})
                      </span>
                      <button
                        type="button"
                        className="cn-primary-btn"
                        style={{ height: 28, padding: '0 10px', fontSize: 11 }}
                        onClick={() => setShowAddCountryInline((v) => !v)}
                      >
                        {showAddCountryInline ? <Minus size={12} /> : <Plus size={12} />}
                        <span>{showAddCountryInline ? 'Close' : 'Add Country'}</span>
                      </button>
                    </div>

                    {showAddCountryInline && (
                      <form
                        onSubmit={handleAddCountryOption}
                        style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
                      >
                        <input
                          type="text"
                          placeholder="Flag"
                          style={{ width: 50, padding: '7px 8px', fontSize: 12 }}
                          value={newCountryFlag}
                          onChange={(e) => setNewCountryFlag(e.target.value)}
                        />
                        <input
                          type="text"
                          placeholder="Code"
                          style={{ width: 64, padding: '7px 8px', fontSize: 12 }}
                          value={newCountryCode}
                          onChange={(e) => setNewCountryCode(e.target.value)}
                        />
                        <input
                          type="text"
                          placeholder="Country name"
                          style={{ flex: 1, minWidth: 110, padding: '7px 9px', fontSize: 12 }}
                          value={newCountryName}
                          onChange={(e) => setNewCountryName(e.target.value)}
                        />
                        <select
                          style={{ width: 74, padding: '7px 6px', fontSize: 12 }}
                          value={newCountryCurr}
                          onChange={(e) => setNewCountryCurr(e.target.value)}
                        >
                          <option value="USD">USD</option>
                          <option value="NGN">NGN</option>
                          <option value="EUR">EUR</option>
                          <option value="GBP">GBP</option>
                          <option value="CAD">CAD</option>
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Base rate"
                          style={{ width: 84, padding: '7px 8px', fontSize: 12 }}
                          value={newCountryBaseRate}
                          onChange={(e) => setNewCountryBaseRate(e.target.value)}
                        />
                        <button type="submit" className="cn-primary-btn" style={{ height: 33 }}>
                          <Plus size={13} /> Save
                        </button>
                      </form>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        maxHeight: 200,
                        overflowY: 'auto',
                      }}
                    >
                      {(sellConfig.countries || []).map((c) => (
                        <div key={c.code} className="cn-option-row">
                          <button
                            type="button"
                            onClick={() => setPreviewCountry(c.code)}
                            style={{
                              flex: 1,
                              textAlign: 'left',
                              background: 'transparent',
                              color: '#202633',
                              fontWeight: previewCountry === c.code ? 850 : 650,
                              padding: 0,
                            }}
                          >
                            {c.flag} {c.name}{' '}
                            <span style={{ color: '#858b95' }}>
                              ({c.code} · {c.defaultCurrency})
                            </span>
                          </button>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              className="cn-secondary-btn"
                              style={{ height: 24, padding: '0 8px', fontSize: 10 }}
                              onClick={() =>
                                persistSellConfig({
                                  ...sellConfig,
                                  countries: sellConfig.countries.map((item) =>
                                    item.code === c.code
                                      ? { ...item, enabled: item.enabled === false }
                                      : item
                                  ),
                                })
                              }
                            >
                              {c.enabled === false ? 'Hidden' : 'Active'}
                            </button>
                            <button
                              type="button"
                              className="cn-minus-btn is-danger"
                              style={{ width: 24, height: 24 }}
                              title={`Remove ${c.name}`}
                              aria-label={`Remove ${c.name}`}
                              onClick={() => handleRemoveCountryOption(c.code)}
                            >
                              <Minus size={11} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* STEP 03 · Card & Redemption Details */}
              <section className="cn-step-box is-open">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 12,
                  }}
                >
                  <div style={{ width: 28 }} />
                  <div className="cn-step-label-center" style={{ marginBottom: 0 }}>
                    <CreditCard size={13} style={{ color: '#713b17' }} />
                    <span>Step 03 · Card &amp; Redemption Details</span>
                  </div>
                  <button
                    type="button"
                    className="cn-minus-btn"
                    title="Toggle rate, fee & copy settings"
                    aria-label="Toggle rate, fee & copy settings"
                    onClick={() => toggleStepDrawer('step3')}
                  >
                    <SlidersHorizontal size={13} />
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  <div>
                    <label className="cn-field-label">Format</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {['E-Code', 'Physical Card'].map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setPreviewFormat(fmt)}
                          className={`cn-choice-chip ${
                            previewFormat === fmt ? 'is-selected' : ''
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="cn-field-label" htmlFor="step3-amount-input">
                      Amount (USD)
                    </label>
                    <input
                      id="step3-amount-input"
                      type="number"
                      min="1"
                      className="cn-field-input tabular-nums"
                      style={{ fontWeight: 800, height: 35 }}
                      value={previewAmount}
                      onChange={(e) =>
                        setPreviewAmount(Math.max(0, Number(e.target.value) || 0))
                      }
                    />
                  </div>
                </div>

                <div style={{ marginBottom: 12 }}>
                  <label className="cn-field-label">Quick Amount</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {activeQuickDenominations.map((amt) => {
                      const isPicked = Number(previewAmount) === Number(amt);
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setPreviewAmount(amt)}
                          className={`cn-choice-chip tabular-nums ${
                            isPicked ? 'is-selected' : ''
                          }`}
                        >
                          <div>${amt}</div>
                          <div style={{ fontSize: 9.5, opacity: 0.8 }}>
                            {activeCurrencyObj.symbol}
                            {(
                              amt *
                              Number(activeCurrencyObj.rate || 1500) *
                              (1 + Number(sellConfig.feePercent || 0) / 100)
                            ).toLocaleString()}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="cn-payout-bar" style={{ marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 750, color: '#f3c77c' }}>
                      Estimated Payout ({activeCurrencyObj.label})
                    </div>
                    <div style={{ fontSize: 10.5, opacity: 0.8, marginTop: 2 }}>
                      {sellConfig.promoBadge || 'Instant Settlement'}
                    </div>
                  </div>
                  <div
                    className="tabular-nums"
                    style={{ fontSize: 16, fontWeight: 900, color: '#ffffff' }}
                  >
                    {activeCurrencyObj.symbol}
                    {previewPayoutAmount.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </div>
                </div>

                <div style={{ marginBottom: 12 }}>
                  <label className="cn-field-label">Redemption Method</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {['Instant Wallet', 'Bank Transfer', 'Crypto Payout'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPreviewMethod(m)}
                        className={`cn-choice-chip ${
                          previewMethod === m ? 'is-selected' : ''
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {openStepDrawer === 'step3' && (
                  <div className="cn-step-drawer">
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 8,
                      }}
                    >
                      <div>
                        <label className="cn-field-label" htmlFor="step3-ngn-rate">
                          {previewCurrency} Rate (per 1 USD)
                        </label>
                        <input
                          id="step3-ngn-rate"
                          type="number"
                          step="0.01"
                          className="cn-field-input"
                          value={activeCurrencyObj.rate ?? 1500}
                          onChange={(e) => {
                            const rate = Math.max(0.0001, Number(e.target.value) || 1);
                            persistSellConfig({
                              ...sellConfig,
                              currencies: {
                                ...sellConfig.currencies,
                                [previewCurrency]: {
                                  ...activeCurrencyObj,
                                  rate,
                                },
                              },
                            });
                          }}
                        />
                      </div>
                      <div>
                        <label className="cn-field-label" htmlFor="step3-fee-pct">
                          Markup / Fee (%)
                        </label>
                        <input
                          id="step3-fee-pct"
                          type="number"
                          step="0.1"
                          min="0"
                          className="cn-field-input"
                          value={sellConfig.feePercent ?? 0}
                          onChange={(e) =>
                            persistSellConfig({
                              ...sellConfig,
                              feePercent: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 8,
                      }}
                    >
                      <div>
                        <label className="cn-field-label" htmlFor="step3-badge-input">
                          Settlement Badge
                        </label>
                        <input
                          id="step3-badge-input"
                          type="text"
                          className="cn-field-input"
                          value={sellConfig.promoBadge || ''}
                          onChange={(e) =>
                            persistSellConfig({
                              ...sellConfig,
                              promoBadge: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className="cn-field-label" htmlFor="step3-sub-input">
                          Delivery Note
                        </label>
                        <input
                          id="step3-sub-input"
                          type="text"
                          className="cn-field-input"
                          value={sellConfig.deliverySubtitle || ''}
                          onChange={(e) =>
                            persistSellConfig({
                              ...sellConfig,
                              deliverySubtitle: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>

                    <div>
                      <label className="cn-field-label" htmlFor="step3-shield-input">
                        Footer Assurance Copy
                      </label>
                      <input
                        id="step3-shield-input"
                        type="text"
                        className="cn-field-input"
                        value={sellConfig.shieldText || ''}
                        onChange={(e) =>
                          persistSellConfig({
                            ...sellConfig,
                            shieldText: e.target.value,
                          })
                        }
                      />
                    </div>

                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 7,
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: '#3d1f10',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={sellConfig.allowCustomAmount !== false}
                        onChange={(e) =>
                          persistSellConfig({
                            ...sellConfig,
                            allowCustomAmount: e.target.checked,
                          })
                        }
                      />
                      <span>Allow custom face-value input on user page</span>
                    </label>

                    <form
                      onSubmit={handleAddCurrency}
                      style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
                    >
                      <input
                        type="text"
                        placeholder="CAD"
                        style={{ width: 64, padding: '7px 8px', fontSize: 12 }}
                        value={newCurrCode}
                        onChange={(e) => setNewCurrCode(e.target.value)}
                      />
                      <input
                        type="text"
                        placeholder="C$"
                        style={{ width: 56, padding: '7px 8px', fontSize: 12 }}
                        value={newCurrSymbol}
                        onChange={(e) => setNewCurrSymbol(e.target.value)}
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Rate"
                        style={{ width: 88, padding: '7px 8px', fontSize: 12 }}
                        value={newCurrRate}
                        onChange={(e) => setNewCurrRate(e.target.value)}
                      />
                      <input
                        type="text"
                        placeholder="Currency name"
                        style={{ flex: 1, minWidth: 100, padding: '7px 8px', fontSize: 12 }}
                        value={newCurrName}
                        onChange={(e) => setNewCurrName(e.target.value)}
                      />
                      <button type="submit" className="cn-secondary-btn" style={{ height: 33 }}>
                        <Plus size={12} /> Rate
                      </button>
                    </form>
                  </div>
                )}

                <div
                  style={{
                    marginTop: 12,
                    padding: '11px 14px',
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, #713b17 0%, #3d1f10 100%)',
                    color: '#ffffff',
                    fontSize: 12.5,
                    fontWeight: 800,
                    textAlign: 'center',
                  }}
                >
                  Live User View · {sellConfig.promoBadge || 'Sell Gift Card Now'}
                </div>

                <div
                  style={{
                    marginTop: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    fontSize: 10.5,
                    color: '#858b95',
                  }}
                >
                  <ShieldCheck size={12} style={{ color: '#713b17' }} />
                  <span>{sellConfig.shieldText || '256-bit encrypted · Instant settlement'}</span>
                </div>
              </section>
            </div>
          )}

          {/* Inbox Tab */}
          {activeTab === 'messages' && (
            <section className="cn-inbox-card">
              <div className="cn-inbox-header">
                <div>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 850 }}>
                    Messages
                  </h2>
                  <p style={{ margin: '3px 0 0', fontSize: 12, color: '#858b95' }}>
                    Conversations grouped by visitor or session. New messages
                    refresh automatically.
                  </p>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedChatIds(
                        chatContacts.every((item) =>
                          selectedChatIds.some(
                            (id) => String(id) === String(item.id)
                          )
                        )
                          ? selectedChatIds.filter(
                              (id) =>
                                !chatContacts.some(
                                  (item) => String(item.id) === String(id)
                                )
                            )
                          : Array.from(
                              new Set([
                                ...selectedChatIds,
                                ...chatContacts.map((item) => item.id),
                              ])
                            )
                      )
                    }
                    className="cn-secondary-btn"
                  >
                    {chatContacts.length > 0 &&
                    chatContacts.every((item) =>
                      selectedChatIds.some((id) => String(id) === String(item.id))
                    )
                      ? 'Deselect all'
                      : 'Select all'}
                  </button>

                  {selectedChatIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBulkDeleteContacts}
                      className="cn-danger-btn"
                    >
                      Remove selected ({selectedChatIds.length})
                    </button>
                  )}

                  <span className="cn-pill cn-pill-green">
                    <CheckCircle2 size={12} /> Live inbox
                  </span>
                  <span className="cn-pill cn-pill-gold tabular-nums">
                    {chatContacts.length} chats
                  </span>
                </div>
              </div>

              {bulkActionMessage && (
                <div
                  style={{
                    padding: '10px 18px',
                    background: '#fcfaf6',
                    borderBottom: '1px solid var(--cn-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 12,
                  }}
                >
                  <span>{bulkActionMessage}</span>
                  <button
                    type="button"
                    onClick={() => setBulkActionMessage('')}
                    style={{
                      background: 'transparent',
                      color: '#713b17',
                      fontWeight: 700,
                    }}
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {loadingInbox && chatContacts.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '44px 20px',
                    color: '#858b95',
                    fontSize: 12.5,
                  }}
                >
                  Loading inbox threads...
                </div>
              ) : chatContacts.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '56px 20px',
                    color: '#858b95',
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontSize: 14,
                      fontWeight: 800,
                      color: '#202633',
                    }}
                  >
                    No conversations yet
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: 12 }}>
                    Visitor inquiries and chat sessions will appear here
                    automatically.
                  </p>
                </div>
              ) : (
                <div>
                  {chatContacts.map((c) => (
                    <div
                      key={c._chatKey}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenChatModal(c)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenChatModal(c);
                        }
                      }}
                      className="cn-chat-row"
                    >
                      <input
                        type="checkbox"
                        aria-label={`Select conversation with ${
                          c.name || c.email || 'Site Visitor'
                        }`}
                        checked={selectedChatIds.some(
                          (id) => String(id) === String(c.id)
                        )}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          setSelectedChatIds((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, c.id]))
                              : prev.filter(
                                  (id) => String(id) !== String(c.id)
                                )
                          )
                        }
                      />

                      <div className="cn-avatar-circle">
                        {(c.name || c.email || 'V')
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part.charAt(0))
                          .join('')
                          .toUpperCase()}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <strong
                            style={{
                              fontSize: 13.5,
                              fontWeight: 800,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {c.name || c.email || 'Site Visitor'}
                          </strong>
                          <span
                            style={{
                              fontSize: 10.5,
                              color: '#858b95',
                              flexShrink: 0,
                            }}
                          >
                            {c.created_at
                              ? new Date(c.created_at).toLocaleDateString() ===
                                new Date().toLocaleDateString()
                                ? new Date(c.created_at).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : new Date(c.created_at).toLocaleDateString()
                              : 'Just now'}
                          </span>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            marginTop: 3,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 12,
                              color: '#5b626d',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {c._latestMessage ||
                              c.message ||
                              'Open conversation to view messages'}
                          </span>
                          {c._messageCount > 1 && (
                            <span className="cn-pill cn-pill-gold tabular-nums">
                              {c._messageCount}
                            </span>
                          )}
                        </div>

                        <div
                          style={{
                            fontSize: 10.5,
                            color: '#858b95',
                            marginTop: 4,
                          }}
                        >
                          {c.email || 'Visitor'} ·{' '}
                          {extractSessionId(c.message) || `cn_user_${c.id}`}
                        </div>
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{ flexShrink: 0 }}
                      >
                        <button
                          type="button"
                          onClick={() => handleDeleteContact(c.id)}
                          className="cn-danger-btn"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}