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
  Ticket,
  Lock,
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
  KeyRound,
  Upload,
  History,
  ArrowRight,
  Edit3,
  Check,
} from 'lucide-react';
import GiftCardAdmin from './GiftCardAdmin';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE ||
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_BACKEND_URL ||
  'http://localhost:5000';

const ADMIN_TOKEN_KEYS = ['cardnext_admin_token', 'ztech_token'];
const ADMIN_NAME_KEYS = ['cardnext_admin_name', 'ztech_admin'];
const USER_ID_KEYS = ['cardnext_user_id', 'userId', 'ztech_user_id'];
const SELL_CONFIG_STORAGE_KEY = 'cardnext_giftcard_sell_config_v1';
const SELL_CONFIG_EVENTS = [
  'cardnext:giftcard-sell-config-updated',
  'cardnext:sell-config-updated',
];

const ADMIN_VIEW_STORAGE_KEY = 'cardnext_admin_dashboard_view_v1';
const VALID_ADMIN_TABS = new Set([
  'overview',
  'products',
  'giftcard-sell-config',
  'messages',
]);

const CURRENCIES = {
  NGN: { symbol: '₦', rate: 1500, label: 'NGN (₦)', name: 'Nigerian Naira' },
  USD: { symbol: '$', rate: 1, label: 'USD ($)', name: 'US Dollar' },
  EUR: { symbol: '€', rate: 0.92, label: 'EUR (€)', name: 'Euro' },
  GBP: { symbol: '£', rate: 0.79, label: 'GBP (£)', name: 'British Pound' },
};

const DEFAULT_SELL_COUNTRIES = [
  { code: 'US', name: 'United States', flag: '🇺🇸', currency: 'USD', symbol: '$', baseRate: 1240 },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', currency: 'GBP', symbol: '£', baseRate: 1560 },
  { code: 'EU', name: 'Europe (EUR)', flag: '🇪🇺', currency: 'EUR', symbol: '€', baseRate: 1330 },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', currency: 'CAD', symbol: 'C$', baseRate: 890 },
];

const DEFAULT_GIFT_CARD_CATALOG = [
  {
    id: 'apple',
    name: 'Apple / iTunes',
    category: 'Digital & App Store',
    badge: 'APL',
    bg: '#1b140f',
    fg: '#f3c77c',
    multiplier: 1.0,
    etaMins: 10,
  },
  {
    id: 'amazon',
    name: 'Amazon',
    category: 'E-Commerce & Retail',
    badge: 'AMZ',
    bg: '#713b17',
    fg: '#ffffff',
    multiplier: 0.94,
    etaMins: 15,
  },
  {
    id: 'steam',
    name: 'Steam Wallet',
    category: 'Gaming',
    badge: 'STM',
    bg: '#2b190e',
    fg: '#f3c77c',
    multiplier: 0.97,
    etaMins: 10,
  },
  {
    id: 'google-play',
    name: 'Google Play',
    category: 'Digital & App Store',
    badge: 'GP',
    bg: '#8c522b',
    fg: '#ffffff',
    multiplier: 0.92,
    etaMins: 12,
  },
  {
    id: 'xbox',
    name: 'Xbox',
    category: 'Gaming',
    badge: 'XBX',
    bg: '#3d1f10',
    fg: '#f3c77c',
    multiplier: 0.91,
    etaMins: 15,
  },
  {
    id: 'sephora',
    name: 'Sephora',
    category: 'Lifestyle',
    badge: 'SPH',
    bg: '#542c13',
    fg: '#f3c77c',
    multiplier: 0.89,
    etaMins: 20,
  },
];

const DEFAULT_CARD_TYPES = ['E-Code', 'Physical Card'];

const DELIVERY_METHOD_OPTIONS = [
  { id: 'code', label: 'Code & Upload' },
  { id: 'upload', label: 'Photo Only' },
];

const DEFAULT_RANGE_TIERS = [
  { id: 'r1', label: '$10 – $49', sampleAmount: '25', bonus: -0.03, tag: '-3%' },
  { id: 'r2', label: '$50 – $99', sampleAmount: '75', bonus: 0.0, tag: 'Base' },
  { id: 'r3', label: '$100 – $249', sampleAmount: '150', bonus: 0.025, tag: '+2.5%' },
  { id: 'r4', label: '$250+', sampleAmount: '300', bonus: 0.045, tag: '+4.5%' },
];

const DEFAULT_SELL_CONFIG = {
  brands: DEFAULT_GIFT_CARD_CATALOG,
  countries: DEFAULT_SELL_COUNTRIES,
  cardTypes: DEFAULT_CARD_TYPES,
  enabledMethods: ['code', 'upload'],
  tiers: DEFAULT_RANGE_TIERS,
  updatedAt: 0,
};

function slugifyId(text, fallback = 'item') {
  const clean = String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || `${fallback}-${Math.floor(100 + Math.random() * 900)}`;
}

function makeBadge(name) {
  const words = String(name || 'GC')
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] || ''}${words[1][0] || ''}${words[2]?.[0] || ''}`
      .toUpperCase()
      .slice(0, 3);
  }
  return (
    String(name || 'GC')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 3) || 'GC'
  );
}

function normalizeSellConfig(raw) {
  const source = raw?.config || raw?.data || raw;
  if (!source || typeof source !== 'object') {
    return {
      ...DEFAULT_SELL_CONFIG,
      brands: [...DEFAULT_GIFT_CARD_CATALOG],
      countries: [...DEFAULT_SELL_COUNTRIES],
      cardTypes: [...DEFAULT_CARD_TYPES],
      enabledMethods: [...DEFAULT_SELL_CONFIG.enabledMethods],
      tiers: [...DEFAULT_RANGE_TIERS],
    };
  }

  const rawBrands =
    Array.isArray(source.brands) && source.brands.length > 0
      ? source.brands
      : DEFAULT_GIFT_CARD_CATALOG;
  const brands = rawBrands.map((b, idx) => {
    const name = String(b?.name || `Card ${idx + 1}`).trim() || `Card ${idx + 1}`;
    const mult = Number(b?.multiplier);
    const eta = Number(b?.etaMins);
    return {
      id: String(b?.id || slugifyId(name, 'brand')),
      name,
      category: String(b?.category || 'Gift Card').trim() || 'Gift Card',
      badge:
        String(b?.badge || makeBadge(name))
          .trim()
          .toUpperCase()
          .slice(0, 4) || 'GC',
      bg: String(b?.bg || (idx % 2 === 0 ? '#3d1f10' : '#713b17')),
      fg: String(b?.fg || (idx % 2 === 0 ? '#f3c77c' : '#ffffff')),
      multiplier: Number.isFinite(mult) && mult > 0 ? mult : 1.0,
      etaMins: Number.isFinite(eta) && eta > 0 ? Math.round(eta) : 12,
    };
  });

  const rawCountries =
    Array.isArray(source.countries) && source.countries.length > 0
      ? source.countries
      : DEFAULT_SELL_COUNTRIES;
  const countries = rawCountries.map((c, idx) => {
    const name =
      String(c?.name || `Region ${idx + 1}`).trim() || `Region ${idx + 1}`;
    const code = (
      String(c?.code || makeBadge(name) || `R${idx + 1}`).trim() || `R${idx + 1}`
    ).toUpperCase();
    const currency = String(c?.currency || 'USD').trim().toUpperCase();
    const rate = Number(c?.baseRate);
    return {
      code,
      name,
      flag: String(c?.flag || '🌍').trim() || '🌍',
      currency,
      symbol: String(c?.symbol || '$').trim() || '$',
      baseRate: Number.isFinite(rate) && rate > 0 ? rate : 1200,
    };
  });

  const rawTypes =
    Array.isArray(source.cardTypes) && source.cardTypes.length > 0
      ? source.cardTypes.map((t) => String(t || '').trim()).filter(Boolean)
      : DEFAULT_CARD_TYPES;
  const cardTypes = Array.from(
    new Set(rawTypes.length > 0 ? rawTypes : DEFAULT_CARD_TYPES)
  );

  const validMethodIds = DELIVERY_METHOD_OPTIONS.map((m) => m.id);
  const rawMethods = Array.isArray(source.enabledMethods)
    ? source.enabledMethods
        .map((m) => String(m || '').trim().toLowerCase())
        .filter((m) => validMethodIds.includes(m))
    : DEFAULT_SELL_CONFIG.enabledMethods;
  const enabledMethods =
    rawMethods.length > 0 ? Array.from(new Set(rawMethods)) : ['code'];

  const rawTiers =
    Array.isArray(source.tiers) && source.tiers.length > 0
      ? source.tiers
      : DEFAULT_RANGE_TIERS;
  const tiers = rawTiers.map((t, idx) => {
    const bonus = Number(t?.bonus);
    const safeBonus = Number.isFinite(bonus) ? bonus : 0;
    const pct = Math.round(safeBonus * 1000) / 10;
    const autoTag = pct > 0 ? `+${pct}%` : pct < 0 ? `${pct}%` : 'Base';
    const label = String(t?.label || `Tier ${idx + 1}`).trim() || `Tier ${idx + 1}`;
    return {
      id: String(t?.id || `tier-${idx + 1}`),
      label,
      sampleAmount: String(t?.sampleAmount || '100').trim() || '100',
      bonus: safeBonus,
      tag: String(t?.tag || autoTag).trim() || autoTag,
    };
  });

  const parsedUpdatedAt =
    typeof source.updatedAt === 'number'
      ? source.updatedAt
      : Date.parse(source.updatedAt || '') || 0;

  return {
    brands,
    countries,
    cardTypes,
    enabledMethods,
    tiers,
    updatedAt: parsedUpdatedAt,
  };
}

function readSellConfig() {
  try {
    const raw = localStorage.getItem(SELL_CONFIG_STORAGE_KEY);
    if (!raw) return normalizeSellConfig(DEFAULT_SELL_CONFIG);
    return normalizeSellConfig(JSON.parse(raw));
  } catch {
    return normalizeSellConfig(DEFAULT_SELL_CONFIG);
  }
}

function saveSellConfig(nextRaw) {
  const normalized = normalizeSellConfig({
    ...nextRaw,
    updatedAt: Date.now(),
  });
  try {
    localStorage.setItem(SELL_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  if (typeof window !== 'undefined') {
    SELL_CONFIG_EVENTS.forEach((evtName) => {
      window.dispatchEvent(new CustomEvent(evtName, { detail: normalized }));
    });
  }
  return normalized;
}

function getRangeTierForAmount(amount, tiers) {
  const list =
    Array.isArray(tiers) && tiers.length > 0
      ? tiers
      : [...DEFAULT_RANGE_TIERS];
  const val = Number(amount) || 0;
  if (val >= 250 && list[3]) return list[3];
  if (val >= 100 && list[2]) return list[2];
  if (val >= 50 && list[1]) return list[1];
  return list[0];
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
        urlTab = String(
          hashParams.get('adminTab') || hashParams.get('tab') || ''
        ).trim();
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
    (typeof stored?.selectedProductView === 'string' &&
    stored.selectedProductView.trim()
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
        {
          ...(window.history.state || {}),
          adminTab: safeTab,
          selectedProductView: safeProduct,
        },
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

function formatShortTime(dateInput = Date.now()) {
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return 'Just now';
  return parsed.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildProductDefinitions() {
  const storedUserId = readStoredUserId();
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
      routePath: '/api/gift-cards/sell-config',
      candidateRoutes: [
        '/api/gift-cards/sell-config',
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
      candidateRoutes: Array.from(
        new Set([billsHistoryRoute, '/api/bills/history/1'])
      ),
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

function normalizeTicketMessages(ticket) {
  if (!ticket) return [];
  const rawList = Array.isArray(ticket.replies) ? ticket.replies : [];
  if (rawList.length > 0) {
    return rawList.map((entry, idx) => ({
      id: entry.id || `tmsg-${ticket.id}-${idx}`,
      sender: entry.sender === 'support' || entry.sender === 'admin' ? 'admin' : 'user',
      senderLabel:
        entry.senderName ||
        (entry.sender === 'support' || entry.sender === 'admin'
          ? 'CardNext Support'
          : ticket.fullName || ticket.email || 'User'),
      text: entry.text || entry.message || '',
      timestamp: formatShortTime(entry.createdAt || ticket.updatedAt || Date.now()),
    }));
  }

  const fallback = [];
  if (ticket.message) {
    fallback.push({
      id: `tinit-${ticket.id}`,
      sender: 'user',
      senderLabel: ticket.fullName || ticket.email || 'User',
      text: ticket.message,
      timestamp: formatShortTime(ticket.createdAt || Date.now()),
    });
  }
  const latestReply = ticket.adminReply || ticket.admin_reply;
  if (latestReply) {
    fallback.push({
      id: `treply-${ticket.id}`,
      sender: 'admin',
      senderLabel: 'CardNext Support',
      text: latestReply,
      timestamp: formatShortTime(ticket.updatedAt || Date.now()),
    });
  }
  return fallback;
}

export default function AdminDashboard({ onLogout, onNavigateStore }) {
  const initialView = useMemo(() => readPersistedAdminView(), []);
  const [contacts, setContacts] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [inboxSection, setInboxSection] = useState('all'); // 'all' | 'tickets' | 'chats'
  const [ticketStatusFilter, setTicketStatusFilter] = useState('active'); // 'active' | 'all' | 'open' | 'in_progress' | 'resolved' | 'closed'
  const [loadingTickets, setLoadingTickets] = useState(false);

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

  // Gift Card Sell exact UI state + direct inline editing
  const [sellConfig, setSellConfig] = useState(() => readSellConfig());
  // Mobile sidebar drawer state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Bulk-selection state for inbox conversations
  const [selectedChatIds, setSelectedChatIds] = useState([]);
  const [bulkActionMessage, setBulkActionMessage] = useState('');

  // Interactive Chat / Ticket Attention Modal State & Lightbox
  const [activeChatModalUser, setActiveChatModalUser] = useState(null);
  const [modalMessages, setModalMessages] = useState([]);
  const [modalInputText, setModalInputText] = useState('');
  const [modalMediaFile, setModalMediaFile] = useState(null);
  const [modalMediaType, setModalMediaType] = useState(null);
  const [modalTicketStatus, setModalTicketStatus] = useState('in_progress');
  const [closeAfterSend, setCloseAfterSend] = useState(false);
  const [isUpdatingTicketStatus, setIsUpdatingTicketStatus] = useState(false);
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

  const requestConfirmation = (
    title,
    message,
    confirmLabel = 'Confirm deletion'
  ) =>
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
                parsed &&
                (parsed.success === false || parsed.ok === false || parsed.error);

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

  const fetchSupportTickets = useCallback(async (isPolling = false) => {
    try {
      if (!isPolling) setLoadingTickets(true);
      const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${API_BASE_URL}/api/support/tickets?all=true`, {
        headers: authHeaders,
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      const list = Array.isArray(data?.tickets)
        ? data.tickets
        : Array.isArray(data)
        ? data
        : [];
      setTickets(list);
      setActiveChatModalUser((prev) => {
        if (!prev || prev._kind !== 'ticket') return prev;
        const fresh = list.find((t) => String(t.id) === String(prev.id));
        if (!fresh) return prev;
        const nextTicketModal = {
          ...fresh,
          _kind: 'ticket',
          name: fresh.fullName || fresh.email || 'CardNext User',
        };
        setModalTicketStatus(
          String(fresh.status || 'open').toLowerCase() === 'closed'
            ? 'closed'
            : String(fresh.status || 'in_progress').toLowerCase()
        );
        setModalMessages(normalizeTicketMessages(fresh));
        return nextTicketModal;
      });
    } catch (err) {
      if (!isPolling) console.error('Failed to load support tickets', err);
    } finally {
      if (!isPolling) setLoadingTickets(false);
    }
  }, [token]);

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
    fetchSupportTickets();
    verifyAllProducts();
  }, [fetchContacts, fetchSupportTickets, verifyAllProducts]);

  useEffect(() => {
    const onSaved = (e) => e?.detail && setSellConfig(normalizeSellConfig(e.detail));
    SELL_CONFIG_EVENTS.forEach((n) => window.addEventListener(n, onSaved));
    return () =>
      SELL_CONFIG_EVENTS.forEach((n) => window.removeEventListener(n, onSaved));
  }, []);

  // Fetch remote sell config if available
  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/gift-cards/sell-config`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const remote = data.config || data.data || data;
        if (
          remote &&
          typeof remote === 'object' &&
          Object.keys(remote).length > 0
        ) {
          const merged = normalizeSellConfig({
            ...readSellConfig(),
            ...remote,
          });
          setSellConfig(merged);
          try {
            localStorage.setItem(
              SELL_CONFIG_STORAGE_KEY,
              JSON.stringify(merged)
            );
          } catch {}
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const extractSessionId = (contactMsg) => {
    if (!contactMsg) return null;
    const match = contactMsg.match(/\[Session:\s*([^\]]+)\]/);
    return match ? match[1].trim() : null;
  };

  const fetchModalChatHistory = useCallback(
    async (target, isPolling = false) => {
      if (!target || target._kind === 'ticket') return;
      const sessionId =
        extractSessionId(target.message) || `cn_user_${target.id}`;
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
              timestamp: new Date(m.timestamp || Date.now()).toLocaleTimeString(
                [],
                {
                  hour: '2-digit',
                  minute: '2-digit',
                }
              ),
            }));
            setModalMessages((previous) =>
              JSON.stringify(previous) === JSON.stringify(nextMessages)
                ? previous
                : nextMessages
            );
          }
        }
      } catch (err) {
        if (!isPolling)
          console.error('Failed to load modal chat history', err);
      }
    },
    []
  );

  useEffect(() => {
    let interval = null;
    if (activeChatModalUser) {
      if (activeChatModalUser._kind === 'ticket') {
        fetchSupportTickets(true);
        interval = setInterval(() => {
          fetchSupportTickets(true);
        }, 2500);
      } else {
        fetchModalChatHistory(activeChatModalUser);
        interval = setInterval(() => {
          fetchModalChatHistory(activeChatModalUser, true);
        }, 1500);
      }
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeChatModalUser, fetchModalChatHistory, fetchSupportTickets]);

  useEffect(() => {
    if (activeTab !== 'messages') return undefined;
    let cancelled = false;
    const refreshInboxData = async () => {
      try {
        const [contRes, tickRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/admin/contacts`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }),
          fetch(`${API_BASE_URL}/api/support/tickets?all=true`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }),
        ]);
        if (contRes.ok) {
          const data = await contRes.json();
          if (!cancelled && Array.isArray(data)) setContacts(data);
        }
        if (tickRes.ok) {
          const tData = await tickRes.json().catch(() => null);
          const list = Array.isArray(tData?.tickets)
            ? tData.tickets
            : Array.isArray(tData)
            ? tData
            : [];
          if (!cancelled) setTickets(list);
        }
      } catch {}
    };
    refreshInboxData();
    const interval = setInterval(refreshInboxData, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeTab, token]);

  useEffect(() => {
    modalScrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [modalMessages]);

  const handleOpenChatModal = (contact) => {
    setActiveChatModalUser({ ...contact, _kind: 'visitor' });
    setCloseAfterSend(false);
    setModalMessages([
      {
        id: 1,
        sender: 'user',
        text: contact.message,
        timestamp: new Date(contact.created_at || Date.now()).toLocaleTimeString(
          [],
          {
            hour: '2-digit',
            minute: '2-digit',
          }
        ),
      },
    ]);
    setModalInputText('');
    setModalMediaFile(null);
    setModalMediaType(null);
    setReplyingTo(null);
    setShowEmojiPicker(false);
    fetchModalChatHistory(contact);
  };

  const handleOpenTicketModal = async (ticket) => {
    const currentStatus = String(ticket.status || 'open').toLowerCase();
    const nextStatus = currentStatus === 'open' ? 'in_progress' : currentStatus;

    setActiveChatModalUser({
      ...ticket,
      _kind: 'ticket',
      name: ticket.fullName || ticket.email || 'CardNext User',
      status: nextStatus,
    });
    setModalTicketStatus(nextStatus);
    setCloseAfterSend(currentStatus === 'closed');
    setModalMessages(normalizeTicketMessages(ticket));
    setModalInputText('');
    setModalMediaFile(null);
    setModalMediaType(null);
    setReplyingTo(null);
    setShowEmojiPicker(false);

    if (currentStatus === 'open' && ticket.id) {
      try {
        await fetch(
          `${API_BASE_URL}/api/support/tickets/${encodeURIComponent(ticket.id)}/status`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              status: 'in_progress',
              senderName: adminName,
            }),
          }
        );
        fetchSupportTickets(true);
      } catch {}
    }
  };

  const handleCloseChatModal = () => {
    setActiveChatModalUser(null);
    setModalMessages([]);
    setReplyingTo(null);
    setLightboxImg(null);
    setCloseAfterSend(false);
  };

  const handleUpdateModalTicketStatus = async (targetStatus) => {
    if (!activeChatModalUser || activeChatModalUser._kind !== 'ticket' || !activeChatModalUser.id) {
      return;
    }
    setIsUpdatingTicketStatus(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/support/tickets/${encodeURIComponent(activeChatModalUser.id)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            status: targetStatus,
            senderName: adminName,
          }),
        }
      );
      if (res.ok) {
        setModalTicketStatus(targetStatus);
        setCloseAfterSend(targetStatus === 'closed');
        setActiveChatModalUser((prev) =>
          prev ? { ...prev, status: targetStatus } : prev
        );
        setTickets((prev) =>
          prev.map((item) =>
            String(item.id) === String(activeChatModalUser.id)
              ? { ...item, status: targetStatus }
              : item
          )
        );
      }
    } catch (err) {
      console.error('Failed to update ticket status', err);
    } finally {
      setIsUpdatingTicketStatus(false);
    }
  };

  const handleSendModalMessage = async () => {
    if ((!modalInputText.trim() && !modalMediaFile && !closeAfterSend) || !activeChatModalUser)
      return;

    setIsSendingModalMsg(true);

    let messageContent = modalInputText.trim();

    if (replyingTo && messageContent) {
      const snippet =
        replyingTo.text.length > 60
          ? `${replyingTo.text.substring(0, 60)}...`
          : replyingTo.text;
      const replyAuthor =
        replyingTo.sender === 'admin'
          ? adminName || 'CardNext Support'
          : activeChatModalUser.name || activeChatModalUser.email || 'User';
      messageContent = `[QUOTED_REPLY(${replyAuthor})]: ${snippet}\n${messageContent}`;
      setReplyingTo(null);
    }

    if (modalMediaFile) {
      const prefix =
        modalMediaType === 'video'
          ? '[VIDEO_ATTACHMENT]: '
          : '[IMAGE_ATTACHMENT]: ';
      messageContent = `${prefix}${modalMediaFile.url}${
        messageContent ? `\n${messageContent}` : ''
      }`;
    }

    const finalStatus = closeAfterSend
      ? 'closed'
      : modalTicketStatus === 'open'
      ? 'in_progress'
      : modalTicketStatus;

    if (activeChatModalUser._kind === 'ticket') {
      const optimisticMsg = {
        id: `t-optimistic-${Date.now()}`,
        sender: 'admin',
        senderLabel: adminName || 'CardNext Support',
        text: messageContent || 'Ticket status updated.',
        timestamp: formatShortTime(Date.now()),
      };
      if (messageContent) {
        setModalMessages((prev) => [...prev, optimisticMsg]);
      }
      setModalInputText('');
      setModalMediaFile(null);
      setModalMediaType(null);
      setShowEmojiPicker(false);

      try {
        const res = await fetch(
          `${API_BASE_URL}/api/support/tickets/${encodeURIComponent(activeChatModalUser.id)}/reply`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              reply: messageContent,
              status: finalStatus,
              closeTicket: closeAfterSend,
              senderName: adminName || 'CardNext Support',
            }),
          }
        );
        if (res.ok) {
          const data = await res.json().catch(() => null);
          const updatedTicket = data?.ticket;
          setModalTicketStatus(updatedTicket?.status || finalStatus);
          setActiveChatModalUser((prev) =>
            prev
              ? {
                  ...prev,
                  status: updatedTicket?.status || finalStatus,
                  adminReply: messageContent || prev.adminReply,
                  replies: updatedTicket?.replies || prev.replies,
                }
              : prev
          );
          await fetchSupportTickets(true);
        }
      } catch (err) {
        console.error('Failed to send ticket reply', err);
      } finally {
        setIsSendingModalMsg(false);
      }
      return;
    }

    const sessionId =
      extractSessionId(activeChatModalUser.message) ||
      `cn_user_${activeChatModalUser.id}`;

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
      await fetch(
        `${API_BASE_URL}/api/admin/messages/${encodeURIComponent(msgId)}`,
        {
          method: 'DELETE',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
    } catch {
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

  const openTicketCount = useMemo(
    () =>
      tickets.filter(
        (t) => String(t.status || 'open').toLowerCase() !== 'closed'
      ).length,
    [tickets]
  );

  const filteredTickets = useMemo(() => {
    if (ticketStatusFilter === 'all') return tickets;
    if (ticketStatusFilter === 'active') {
      return tickets.filter(
        (t) => String(t.status || 'open').toLowerCase() !== 'closed'
      );
    }
    return tickets.filter(
      (t) => String(t.status || 'open').toLowerCase() === ticketStatusFilter
    );
  }, [ticketStatusFilter, tickets]);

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
        `Remove ${ids.length} selected inbox entr${
          ids.length === 1 ? 'y' : 'ies'
        }?`,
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
        : `${ids.length} inbox entr${
            ids.length === 1 ? 'y' : 'ies'
          } removed successfully.`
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
      await fetch(
        `${API_BASE_URL}/api/admin/contacts/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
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
      ? 'Gift Card Sell · Live UI Editor'
      : activeTab === 'products'
      ? 'Travel · eSIM · Wallet · Cards · Gift Cards · Bills · Crypto'
      : 'Inbox & Support Tickets';

  const pageSubtitle =
    activeTab === 'messages'
      ? 'Attend support tickets, reply in-thread, close tickets, and chat with visitors in real time.'
      : activeTab === 'giftcard-sell-config'
      ? 'The live sell pane with edit fields under each section. Press Save to publish.'
      : 'Separate product views with accurate live API connection checks and loading telemetry.';

  const isTicketModal = activeChatModalUser?._kind === 'ticket';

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
          min-height: 100dvh;
          display: flex;
          width: 100%;
          background: var(--cn-bg);
          color: var(--cn-text);
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          position: relative;
          overscroll-behavior-y: contain;
          -webkit-text-size-adjust: 100%;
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
          font-size: 16px;
          color: var(--cn-text);
          background: #ffffff;
          border: 1px solid var(--cn-border);
          border-radius: 12px;
          max-width: 100%;
        }

        @media (min-width: 768px) {
          .cn-admin-shell input,
          .cn-admin-shell select,
          .cn-admin-shell textarea {
            font-size: 13px;
            border-radius: 10px;
          }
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
          height: 100dvh;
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
          padding: 11px 12px;
          border-radius: 12px;
          background: transparent;
          color: #4b5260;
          font-size: 13px;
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
          padding: 9px 10px;
          border-radius: 10px;
          background: transparent;
          color: #5b626d;
          font-size: 12px;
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
          padding: 10px 12px;
          border-radius: 11px;
          background: #fff3f2;
          border: 1px solid #f7d4d1;
          color: #c53030;
          font-size: 12px;
          font-weight: 750;
        }

        .cn-logout-btn:hover {
          background: #ffe4e2;
        }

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
          height: 100dvh;
          background: #ffffff;
          border-right: 1px solid var(--cn-border);
          padding: 20px 16px calc(20px + env(safe-area-inset-bottom));
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          overflow-y: auto;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
        }

        .cn-main {
          flex: 1;
          min-width: 0;
          padding: 24px 28px 40px;
        }

        @media (max-width: 1023px) {
          .cn-main {
            padding: 0 12px calc(32px + env(safe-area-inset-bottom));
          }
        }

        .cn-container {
          max-width: 1160px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        @media (max-width: 1023px) {
          .cn-container {
            gap: 12px;
          }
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

        @media (max-width: 1023px) {
          .cn-header {
            position: sticky;
            top: 0;
            z-index: 30;
            margin: 0 -12px;
            padding: calc(10px + env(safe-area-inset-top)) 12px 10px;
            background: rgba(255, 255, 255, 0.94);
            backdrop-filter: blur(12px);
            border-bottom: 1px solid var(--cn-border);
            gap: 8px;
          }
        }

        .cn-header-left {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
          flex: 1 1 auto;
        }

        .cn-mobile-menu-btn {
          width: 40px;
          height: 40px;
          border-radius: 12px;
          background: #f6efe6;
          border: 1px solid #e4d4be;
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

        .cn-header-kicker {
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 1.1px;
          text-transform: uppercase;
          color: #8c522b;
          display: block;
        }

        .cn-header h1 {
          margin: 1px 0 0;
          font-size: 21px;
          font-weight: 850;
          letter-spacing: -0.4px;
          color: var(--cn-text);
          line-height: 1.2;
        }

        .cn-header p {
          margin: 3px 0 0;
          font-size: 12px;
          color: var(--cn-muted);
          line-height: 1.4;
        }

        @media (max-width: 1023px) {
          .cn-header-kicker {
            display: none;
          }
          .cn-header h1 {
            font-size: 16px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .cn-header p {
            display: none;
          }
        }

        .cn-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        @media (max-width: 1023px) {
          .cn-header-actions {
            flex-wrap: nowrap;
            gap: 6px;
          }
          .cn-btn-label {
            display: none;
          }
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
          flex-shrink: 0;
        }

        @media (max-width: 1023px) {
          .cn-icon-btn {
            width: 38px;
            height: 38px;
            padding: 0;
            justify-content: center;
            border-radius: 12px;
            box-shadow: none;
          }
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

        @media (max-width: 1023px) {
          .cn-badge-dot {
            position: absolute;
            top: -4px;
            right: -4px;
            min-width: 16px;
            height: 16px;
            font-size: 9px;
          }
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
          justify-content: center;
          gap: 6px;
          box-shadow: 0 4px 12px rgba(113, 59, 23, 0.18);
          white-space: nowrap;
          flex-shrink: 0;
        }

        @media (max-width: 1023px) {
          .cn-primary-btn {
            height: 38px;
            padding: 0 11px;
            border-radius: 12px;
            box-shadow: none;
          }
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
          font-size: 12px;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          white-space: nowrap;
          flex-shrink: 0;
        }

        @media (max-width: 1023px) {
          .cn-secondary-btn {
            height: 36px;
            padding: 0 12px;
            border-radius: 999px;
          }
        }

        .cn-secondary-btn:hover {
          background: #f3efe8;
        }

        .cn-secondary-btn.is-selected {
          background: #3d1f10;
          color: #f3c77c;
          border-color: #3d1f10;
        }

        .cn-danger-btn {
          height: 34px;
          padding: 0 11px;
          border-radius: 9px;
          background: #fff3f2;
          border: 1px solid #f7d4d1;
          color: #c53030;
          font-size: 11.5px;
          font-weight: 750;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .cn-danger-btn:hover {
          background: #ffe4e2;
        }

        .cn-edit-pencil {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          background: #f5ece0;
          border: 1px solid #d5b998;
          color: #3d1f10;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .cn-edit-pencil:hover,
        .cn-edit-pencil.is-active {
          background: #3d1f10;
          color: #f3c77c;
          border-color: #3d1f10;
        }

        .cn-mini-del {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          background: #fff3f2;
          border: 1px solid #f7d4d1;
          color: #c53030;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .cn-mini-del:hover {
          background: #ffe4e2;
        }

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

        @media (max-width: 1023px) {
          .cn-banner {
            padding: 16px;
            border-radius: 16px;
            gap: 12px;
          }
          .cn-banner h2 {
            font-size: 16px !important;
          }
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

        @media (max-width: 1023px) {
          .cn-product-switcher {
            flex-wrap: nowrap;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
            scrollbar-width: none;
            padding: 8px 10px;
            border-radius: 14px;
            gap: 6px;
          }
          .cn-product-switcher::-webkit-scrollbar {
            display: none;
          }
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

        @media (max-width: 1023px) {
          .cn-products-grid {
            gap: 12px;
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

        @media (max-width: 1023px) {
          .cn-product-card {
            padding: 15px;
            border-radius: 16px;
            gap: 12px;
          }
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

        /* Inbox, Tickets & Chat Modal */
        .cn-inbox-card {
          background: var(--cn-card);
          border: 1px solid var(--cn-border);
          border-radius: 18px;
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

        @media (max-width: 1023px) {
          .cn-inbox-header {
            padding: 14px;
            gap: 10px;
          }
        }

        .cn-filter-strip {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }

        @media (max-width: 1023px) {
          .cn-filter-strip {
            width: 100%;
            flex-wrap: nowrap;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
            scrollbar-width: none;
            padding-bottom: 2px;
            gap: 6px;
          }
          .cn-filter-strip::-webkit-scrollbar {
            display: none;
          }
        }

        .cn-section-label-bar {
          padding: 10px 18px;
          background: #faf7f2;
          border-bottom: 1px solid var(--cn-border);
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 11.5px;
          font-weight: 800;
          color: #3d1f10;
        }

        @media (max-width: 1023px) {
          .cn-section-label-bar {
            padding: 10px 14px;
          }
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

        @media (max-width: 1023px) {
          .cn-chat-row {
            padding: 13px 14px;
            gap: 10px;
          }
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

        @media (max-width: 1023px) {
          .cn-avatar-circle {
            width: 40px;
            height: 40px;
            font-size: 12px;
          }
        }

        .cn-avatar-circle.ticket-av {
          border-radius: 13px;
          background: linear-gradient(145deg, #713b17, #2b150b);
          color: #f3c77c;
        }

        .cn-status-chip {
          font-size: 9.5px;
          font-weight: 800;
          text-transform: uppercase;
          padding: 2px 8px;
          border-radius: 999px;
          letter-spacing: 0.4px;
          white-space: nowrap;
        }

        .cn-status-chip.open {
          background: #fff2d6;
          color: #8c522b;
          border: 1px solid #edd39c;
        }

        .cn-status-chip.in_progress {
          background: #e6f0ff;
          color: #1d4ed8;
          border: 1px solid #bfd7fe;
        }

        .cn-status-chip.resolved,
        .cn-status-chip.closed {
          background: #e9f8f0;
          color: #139768;
          border: 1px solid #bcead3;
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
          max-width: 780px;
          height: 88vh;
          min-height: 520px;
          background: #ffffff;
          border: 1px solid var(--cn-border);
          border-radius: 18px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 24px 72px rgba(20, 14, 8, 0.28);
          position: relative;
        }

        @media (max-width: 767px) {
          .cn-chat-modal {
            height: 92dvh;
            min-height: 0;
            border-radius: 22px 22px 0 0;
            align-self: flex-end;
            padding-bottom: env(safe-area-inset-bottom);
          }
          .cn-modal-backdrop {
            padding: 0;
            align-items: flex-end;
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

        /* Cleaner look: flat surfaces, larger text, one accent */
        .cn-admin-shell { --cn-bg: #f6f6f5; --cn-muted: #5f6673; --cn-shadow: none; }
        .cn-admin-shell .cn-header-kicker { display: none; }
        .cn-header h1 { font-size: 22px; }
        .cn-header p { font-size: 13px; }
        .cn-nav-btn { min-height: 42px; font-size: 13.5px; }
        .cn-product-card, .cn-inbox-card { box-shadow: none; border-radius: 12px; }
        .gc { width: 100%; max-width: 760px; margin: 0 auto; font-size: 14px; }
        .gc-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--cn-border); margin-bottom: 16px; overflow-x: auto; }
        .cn-admin-shell .gc-tabs button { background: none; padding: 12px 14px; white-space: nowrap; color: var(--cn-muted); border-bottom: 3px solid transparent; }
        .cn-admin-shell .gc-tabs button.on { color: var(--cn-brown-dark); font-weight: 700; border-bottom-color: var(--cn-brown); }
        .gc-panel { background: #fff; border: 1px solid var(--cn-border); border-radius: 12px; padding: 16px; margin-bottom: 12px; }
        .gc h3 { margin: 0 0 10px; font-size: 16px; }
        .gc small { display: block; color: var(--cn-muted); overflow-wrap: anywhere; }
        .gc-head, .gc-actions, .gc-rate { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
        .gc-pay { font-size: 20px; color: var(--cn-green); }
        .gc-secret { margin-top: 10px; overflow-wrap: anywhere; }
        .gc-secret img { max-width: 100%; }
        .gc-actions { justify-content: flex-end; margin-top: 12px; }
        .cn-admin-shell .gc-actions button, .cn-admin-shell .gc-head button { padding: 10px 14px; border-radius: 8px; background: #fff; border: 1px solid var(--cn-border); }
        .cn-admin-shell .gc button.gc-main { background: var(--cn-brown); color: #fff; border: 0; border-radius: 8px; padding: 11px 18px; font-weight: 700; }
        .gc-rate { padding: 10px 0; border-bottom: 1px solid var(--cn-border); }
        .gc-rate > span:first-child { flex: 1 1 140px; font-weight: 600; }
        .gc-rate input { width: 110px; padding: 8px; }
        .gc-rate small { min-width: 130px; text-align: right; }
        .gc-check { display: flex; gap: 8px; margin: 14px 0; }
      `}</style>

      {/* In-app Confirmation Modal */}
      {confirmDialog && (
        <div
          className="cn-modal-backdrop"
          style={{ zIndex: 100, alignItems: 'center', padding: 16 }}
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
            <div style={{ padding: 22 }}>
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
                style={{ margin: '6px 0 8px', fontSize: 18, fontWeight: 850 }}
              >
                {confirmDialog.title}
              </h2>
              <p
                id="cn-admin-confirm-desc"
                style={{
                  margin: 0,
                  fontSize: 13,
                  lineHeight: 1.55,
                  color: '#6b7280',
                }}
              >
                {confirmDialog.message}
              </p>
              <div
                style={{
                  marginTop: 20,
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
          style={{
            zIndex: 90,
            background: 'rgba(20, 14, 8, 0.9)',
            alignItems: 'center',
            padding: 16,
          }}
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

      {/* Interactive Chat & Ticket Attention Modal */}
      {activeChatModalUser && (
        <div className="cn-modal-backdrop">
          <div className="cn-chat-modal">
            <div
              style={{
                padding: '12px 16px',
                background: 'var(--cn-surface-warm)',
                borderBottom: '1px solid var(--cn-border)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  minWidth: 0,
                  flex: 1,
                }}
              >
                <div
                  className={`cn-avatar-circle ${
                    isTicketModal ? 'ticket-av' : ''
                  }`}
                >
                  {isTicketModal ? (
                    <Ticket size={17} />
                  ) : (
                    (activeChatModalUser.name ||
                      activeChatModalUser.email ||
                      'V')
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p.charAt(0))
                      .join('')
                      .toUpperCase()
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      flexWrap: 'wrap',
                    }}
                  >
                    <h3
                      style={{
                        margin: 0,
                        fontSize: 14,
                        fontWeight: 850,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isTicketModal
                        ? `${
                            activeChatModalUser.ticketCode ||
                            activeChatModalUser.ticket_code ||
                            `#CN-${activeChatModalUser.id}`
                          } · ${activeChatModalUser.subject || 'Support Ticket'}`
                        : activeChatModalUser.name ||
                          activeChatModalUser.email ||
                          'Site Visitor'}
                    </h3>
                    {isTicketModal && (
                      <span
                        className={`cn-status-chip ${String(
                          modalTicketStatus || 'open'
                        ).toLowerCase()}`}
                      >
                        {String(modalTicketStatus || 'open').replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  <p
                    style={{
                      margin: '2px 0 0',
                      fontSize: 11,
                      color: '#8c522b',
                      fontWeight: 650,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isTicketModal
                      ? `${
                          activeChatModalUser.fullName || 'CardNext User'
                        } (${activeChatModalUser.email || 'No email'}) · ${
                          activeChatModalUser.category || 'General'
                        }`
                      : `${
                          activeChatModalUser.email || 'Website visitor'
                        } · Client inquiry`}
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  flexWrap: 'wrap',
                }}
              >
                {isTicketModal && (
                  <>
                    <select
                      aria-label="Ticket status"
                      value={modalTicketStatus}
                      disabled={isUpdatingTicketStatus}
                      onChange={(e) =>
                        handleUpdateModalTicketStatus(e.target.value)
                      }
                      style={{
                        height: 36,
                        padding: '0 8px',
                        fontWeight: 750,
                      }}
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>

                    {modalTicketStatus !== 'closed' && (
                      <button
                        type="button"
                        disabled={isUpdatingTicketStatus}
                        onClick={() => handleUpdateModalTicketStatus('closed')}
                        className="cn-secondary-btn"
                      >
                        <Lock size={12} />
                        <span>Close</span>
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={handleCloseChatModal}
                  aria-label="Close conversation"
                  style={{
                    width: 36,
                    height: 36,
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
            </div>

            <div
              style={{
                flex: 1,
                minHeight: 0,
                padding: 14,
                overflowY: 'auto',
                WebkitOverflowScrolling: 'touch',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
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
                        maxWidth: '84%',
                        padding: '10px 13px',
                        borderRadius: 15,
                        borderBottomRightRadius: isAdmin ? 4 : 15,
                        borderBottomLeftRadius: isAdmin ? 15 : 4,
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
                          opacity: 0.78,
                          marginBottom: 4,
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <span>
                          {msg.senderLabel ||
                            (isAdmin ? 'CardNext Admin' : 'User')}
                        </span>
                        <span>{msg.timestamp || 'Just now'}</span>
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 13.5,
                          lineHeight: 1.5,
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                        }}
                      >
                        {msg.text}
                      </p>
                      <div
                        style={{
                          marginTop: 6,
                          display: 'flex',
                          justifyContent: 'flex-end',
                          gap: 10,
                          fontSize: 11,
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
                        {!isTicketModal && (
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
                        )}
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
                  padding: '8px 14px',
                  background: '#fcfaf6',
                  borderTop: '1px solid #e7dfd1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  fontSize: 12,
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
                  <X size={15} />
                </button>
              </div>
            )}

            {modalMediaFile && (
              <div
                style={{
                  padding: '8px 14px',
                  background: '#f6efe6',
                  borderTop: '1px solid #e6d8c6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  fontSize: 12,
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
                  left: 16,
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
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      background: '#faf9f6',
                      fontSize: 17,
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {isTicketModal && (
              <div
                style={{
                  padding: '8px 14px',
                  background: '#faf7f2',
                  borderTop: '1px solid var(--cn-border)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: 11.5,
                }}
              >
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: 750,
                    color: '#3d1f10',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={closeAfterSend}
                    onChange={(e) => setCloseAfterSend(e.target.checked)}
                  />
                  <span>Close ticket after sending response</span>
                </label>
                <span style={{ color: '#858b95', fontSize: 11 }}>
                  Syncs to ticket thread
                </span>
              </div>
            )}

            <div
              style={{
                padding: '10px 12px',
                background: '#ffffff',
                borderTop: '1px solid var(--cn-border)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                className="cn-secondary-btn"
                style={{
                  width: 38,
                  height: 40,
                  padding: 0,
                  borderRadius: 11,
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
                  height: 40,
                  padding: 0,
                  borderRadius: 11,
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
                  height: 40,
                  padding: 0,
                  borderRadius: 11,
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
                placeholder="Write a reply..."
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 42,
                  padding: '0 12px',
                }}
              />

              <button
                type="button"
                onClick={handleSendModalMessage}
                disabled={
                  isSendingModalMsg ||
                  (!modalInputText.trim() &&
                    !modalMediaFile &&
                    !(isTicketModal && closeAfterSend))
                }
                className="cn-primary-btn"
                style={{ height: 42 }}
              >
                <Send size={14} />
                <span>
                  {isSendingModalMsg
                    ? '...'
                    : isTicketModal && closeAfterSend && !modalInputText.trim()
                    ? 'Close'
                    : 'Send'}
                </span>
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
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <span className="cn-nav-pill tabular-nums">
                  {sellConfig.brands.length}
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
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                    }}
                  >
                    <Gift size={13} />
                    <span>Gift Card Sell</span>
                  </span>
                  <span className="cn-nav-pill tabular-nums">
                    {sellConfig.brands.length}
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
                <span>Inbox &amp; Tickets</span>
              </span>
              {(openTicketCount > 0 || chatContacts.length > 0) && (
                <span className="cn-nav-pill tabular-nums">
                  {openTicketCount + chatContacts.length}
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
                    width: 34,
                    height: 34,
                    borderRadius: 10,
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
                    {sellConfig.brands.length}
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
                    <span>Inbox &amp; Tickets</span>
                  </span>
                  {(openTicketCount > 0 || chatContacts.length > 0) && (
                    <span className="cn-nav-pill tabular-nums">
                      {openTicketCount + chatContacts.length}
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
              <div style={{ minWidth: 0 }}>
                <span className="cn-header-kicker">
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
                title="Gift Card Sell"
              >
                <Gift size={15} />
                <span className="cn-btn-label">Gift Card Sell</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('messages')}
                className="cn-icon-btn"
                aria-label={`Open messages and tickets, ${
                  openTicketCount + chatContacts.length
                } active items`}
                title="Inbox"
              >
                <Mail size={15} />
                <span className="cn-btn-label">Inbox</span>
                {openTicketCount + chatContacts.length > 0 && (
                  <span className="cn-badge-dot tabular-nums">
                    {openTicketCount + chatContacts.length > 99
                      ? '99+'
                      : openTicketCount + chatContacts.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  fetchContacts();
                  fetchSupportTickets();
                  verifyAllProducts();
                }}
                disabled={anyLoading}
                className="cn-icon-btn"
                title="Check All APIs"
              >
                <RefreshCw
                  size={15}
                  className={anyLoading ? 'cn-spin' : ''}
                />
                <span className="cn-btn-label">
                  {anyLoading ? 'Checking...' : 'Check All APIs'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleOpenStore}
                className="cn-primary-btn"
              >
                <span className="cn-btn-label">Live Store</span>
                <ExternalLink size={14} />
              </button>
            </div>
          </header>

          {/* Overview & Product API Probes */}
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
                      wordBreak: 'break-all',
                    }}
                  >
                    Host:{' '}
                    <strong style={{ color: '#f3c77c' }}>{API_BASE_URL}</strong>
                    {lastFullScan
                      ? ` · Updated ${formatClockTime(lastFullScan)}`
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
                    borderRadius: 12,
                    background: '#f3c77c',
                    color: '#23150d',
                    fontSize: 12.5,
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
                  All ({products.length})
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
                    ? '100% CONNECTED'
                    : isError
                    ? 'API ERROR'
                    : '0% · NOT LIVE';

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
                            gap: 10,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 11,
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
                            wordBreak: 'break-word',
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

          {/* Live Gift Card Sell pane with inline editing */}
          {activeTab === 'giftcard-sell-config' && (
            <GiftCardAdmin apiBase={API_BASE_URL} />
          )}

          {/* Inbox & Support Tickets Tab */}
          {activeTab === 'messages' && (
            <section className="cn-inbox-card">
              <div className="cn-inbox-header">
                <div>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 850 }}>
                    Support Tickets &amp; Visitor Chats
                  </h2>
                  <p
                    style={{
                      margin: '3px 0 0',
                      fontSize: 12,
                      color: '#858b95',
                    }}
                  >
                    Tap any ticket or visitor chat to open the thread, reply to
                    users, update status, or close tickets.
                  </p>
                </div>

                <div className="cn-filter-strip">
                  <button
                    type="button"
                    onClick={() => setInboxSection('all')}
                    className={`cn-secondary-btn ${
                      inboxSection === 'all' ? 'is-selected' : ''
                    }`}
                  >
                    All ({tickets.length + chatContacts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInboxSection('tickets')}
                    className={`cn-secondary-btn ${
                      inboxSection === 'tickets' ? 'is-selected' : ''
                    }`}
                  >
                    <Ticket size={13} />
                    <span>Tickets ({tickets.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInboxSection('chats')}
                    className={`cn-secondary-btn ${
                      inboxSection === 'chats' ? 'is-selected' : ''
                    }`}
                  >
                    <Mail size={13} />
                    <span>Visitor Chats ({chatContacts.length})</span>
                  </button>
                </div>
              </div>

              {/* Support Tickets Queue */}
              {(inboxSection === 'all' || inboxSection === 'tickets') && (
                <>
                  <div className="cn-section-label-bar">
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Ticket size={14} />
                      <span>
                        Tickets ({filteredTickets.length} · {openTicketCount} open)
                      </span>
                    </span>

                    <div className="cn-filter-strip" style={{ width: 'auto' }}>
                      {[
                        { id: 'active', label: 'Active' },
                        { id: 'open', label: 'Open' },
                        { id: 'in_progress', label: 'In Progress' },
                        { id: 'resolved', label: 'Resolved' },
                        { id: 'closed', label: 'Closed' },
                        { id: 'all', label: 'All' },
                      ].map((flt) => (
                        <button
                          key={flt.id}
                          type="button"
                          onClick={() => setTicketStatusFilter(flt.id)}
                          className={`cn-secondary-btn ${
                            ticketStatusFilter === flt.id ? 'is-selected' : ''
                          }`}
                          style={{ height: 30, padding: '0 10px', fontSize: 11 }}
                        >
                          {flt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {loadingTickets && tickets.length === 0 ? (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '28px 20px',
                        color: '#858b95',
                        fontSize: 12.5,
                        borderBottom: '1px solid var(--cn-border)',
                      }}
                    >
                      Loading support tickets...
                    </div>
                  ) : filteredTickets.length === 0 ? (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '28px 20px',
                        color: '#858b95',
                        fontSize: 12,
                        borderBottom: '1px solid var(--cn-border)',
                      }}
                    >
                      No tickets match the selected filter.
                    </div>
                  ) : (
                    <div style={{ borderBottom: '1px solid var(--cn-border)' }}>
                      {filteredTickets.map((t) => {
                        const code =
                          t.ticketCode || t.ticket_code || `#CN-${t.id}`;
                        const status = String(t.status || 'open').toLowerCase();
                        const replyCount = Array.isArray(t.replies)
                          ? t.replies.length
                          : t.adminReply || t.admin_reply
                          ? 2
                          : 1;
                        return (
                          <div
                            key={t.id || code}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleOpenTicketModal(t)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleOpenTicketModal(t);
                              }
                            }}
                            className="cn-chat-row"
                          >
                            <div className="cn-avatar-circle ticket-av">
                              <Ticket size={18} />
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    minWidth: 0,
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <strong
                                    style={{
                                      fontSize: 13,
                                      fontWeight: 850,
                                      color: '#713b17',
                                    }}
                                  >
                                    {code.startsWith('#') ? code : `#${code}`}
                                  </strong>
                                  <strong
                                    style={{
                                      fontSize: 13.5,
                                      fontWeight: 800,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {t.subject || 'Support Request'}
                                  </strong>
                                  <span className={`cn-status-chip ${status}`}>
                                    {status.replace('_', ' ')}
                                  </span>
                                </div>

                                <span
                                  style={{
                                    fontSize: 10.5,
                                    color: '#858b95',
                                    flexShrink: 0,
                                  }}
                                >
                                  {formatShortTime(
                                    t.updatedAt || t.createdAt || Date.now()
                                  )}
                                </span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 10,
                                  marginTop: 4,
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
                                  {t.adminReply ||
                                    t.admin_reply ||
                                    t.message ||
                                    'Open ticket to reply'}
                                </span>
                                <span className="cn-pill cn-pill-gold tabular-nums">
                                  {replyCount} msg
                                </span>
                              </div>

                              <div
                                style={{
                                  fontSize: 11,
                                  color: '#858b95',
                                  marginTop: 4,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {t.fullName || 'CardNext User'} ({t.email}) ·{' '}
                                {t.category || 'General'}
                              </div>
                            </div>

                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                flexShrink: 0,
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenTicketModal(t)}
                                className="cn-secondary-btn"
                              >
                                <Send size={12} />
                                <span>Attend</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Visitor Live Chat Queue */}
              {(inboxSection === 'all' || inboxSection === 'chats') && (
                <>
                  <div className="cn-section-label-bar">
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Mail size={14} />
                      <span>Visitor Chat Threads ({chatContacts.length})</span>
                    </span>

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
                        style={{ height: 30, padding: '0 10px', fontSize: 11 }}
                      >
                        {chatContacts.length > 0 &&
                        chatContacts.every((item) =>
                          selectedChatIds.some(
                            (id) => String(id) === String(item.id)
                          )
                        )
                          ? 'Deselect all'
                          : 'Select all'}
                      </button>

                      {selectedChatIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleBulkDeleteContacts}
                          className="cn-danger-btn"
                          style={{
                            height: 30,
                            padding: '0 10px',
                            fontSize: 11,
                          }}
                        >
                          Remove ({selectedChatIds.length})
                        </button>
                      )}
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
                        padding: '36px 20px',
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
                        padding: '44px 20px',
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
                        No visitor chat conversations yet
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
                                    ? new Date(
                                        c.created_at
                                      ).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })
                                    : new Date(
                                        c.created_at
                                      ).toLocaleDateString()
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
                                fontSize: 11,
                                color: '#858b95',
                                marginTop: 4,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {c.email || 'Visitor'} ·{' '}
                              {extractSessionId(c.message) ||
                                `cn_user_${c.id}`}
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
                </>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}