import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  LayoutDashboard,
  Plane,
  Smartphone,
  Wallet,
  Gift,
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
  Upload,
  Check,
  XCircle,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE ||
  import.meta.env.VITE_API_URL ||
  'http://localhost:5000';

const ADMIN_TOKEN_KEYS = ['cardnext_admin_token', 'ztech_token'];
const ADMIN_NAME_KEYS = ['cardnext_admin_name', 'ztech_admin'];
const USER_ID_KEYS = ['cardnext_user_id', 'userId', 'ztech_user_id'];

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

function formatClockTime(dateInput = Date.now()) {
  return new Date(dateInput).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function normalizeManualOrder(row) {
  if (!row || typeof row !== 'object') return null;
  const rawStatus = String(row.status || 'pending_review').toLowerCase();
  const normalizedStatus = ['pending_review', 'approved', 'rejected'].includes(rawStatus)
    ? rawStatus
    : 'pending_review';

  return {
    id: String(row.id || `GC-MAN-${Date.now()}`),
    clientName: row.clientName ?? row.client_name ?? 'Client',
    clientEmail: row.clientEmail ?? row.client_email ?? 'client@cardnext.ng',
    cardBrand: row.cardBrand ?? row.card_brand ?? 'Gift Card',
    faceValue: row.faceValue ?? row.face_value ?? '$100',
    payoutAmount: row.payoutAmount ?? row.payout_amount ?? 'Pending Admin Rate',
    cardCodeMasked: row.cardCodeMasked ?? row.card_code_masked ?? 'MANUAL-ENTRY',
    proofName: row.proofName ?? row.proof_name ?? 'No file uploaded',
    proofUrl: row.proofUrl ?? row.proof_url ?? '',
    notes:
      row.notes ??
      'Submitted for manual gift card sale & product verification.',
    status: normalizedStatus,
    submittedAt:
      row.submittedAt ??
      row.submitted_at ??
      row.created_at ??
      new Date().toISOString(),
  };
}

function buildProductDefinitions() {
  const storedUserId = readStoredUserId();
  const walletBalanceRoute = storedUserId
    ? `/api/wallet/balance/${encodeURIComponent(storedUserId)}`
    : null;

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
      id: 'giftcard',
      keyName: 'Gift Cards',
      subtitle: 'Manual Gift Card Sales & Verification',
      routePath: '/api/gift-cards',
      candidateRoutes: [
        '/api/gift-cards',
        '/api/gift-cards/manual-orders',
        '/api/giftcards',
        '/api/gift-card/orders',
      ],
      icon: Gift,
      accentGradient: 'linear-gradient(135deg, #542a12 0%, #8c522b 100%)',
    },
  ];
}

const PRODUCT_DEFINITIONS = buildProductDefinitions();

function createInitialProductState() {
  return PRODUCT_DEFINITIONS.map((def) => ({
    ...def,
    status: 'idle', // 'loading' | 'connected' | 'unconfigured' | 'error' | 'idle'
    percent: 0,
    matchedRoute: def.routePath,
    latencyMs: null,
    httpCode: null,
    detail: 'Ready to run live API check.',
    lastResponseNote: 'No probe executed yet.',
    checkedAt: null,
  }));
}

const INITIAL_MANUAL_ORDERS = [
  {
    id: 'GC-MAN-1041',
    clientName: 'Tunde Adeyemi',
    clientEmail: 'tunde.adeyemi@example.com',
    cardBrand: 'Apple Gift Card (US)',
    faceValue: '$100',
    payoutAmount: '₦158,000',
    cardCodeMasked: 'XXXX-XXXX-8842',
    proofName: 'apple_receipt_1041.png',
    proofUrl: '',
    notes: 'Physical card bought at retail store; receipt & card back uploaded.',
    status: 'pending_review', // 'pending_review' | 'approved' | 'rejected'
    submittedAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
  },
  {
    id: 'GC-MAN-1040',
    clientName: 'Chidinma Okafor',
    clientEmail: 'chidinma.o@example.com',
    cardBrand: 'Steam Wallet Code',
    faceValue: '$50',
    payoutAmount: '₦78,500',
    cardCodeMasked: 'XXXX-XXXX-3190',
    proofName: 'steam_code_proof.jpg',
    proofUrl: '',
    notes: 'E-code screenshot attached for manual rate verification.',
    status: 'approved',
    submittedAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
  },
];

export default function AdminDashboard({ onLogout, onNavigateStore }) {
  const [contacts, setContacts] = useState([]);
  // Tabs: 'overview' | 'products' | 'giftcard-manual' | 'messages'
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedProductView, setSelectedProductView] = useState('all');
  const [productMenuExpanded, setProductMenuExpanded] = useState(true);
  const [loadingInbox, setLoadingInbox] = useState(true);

  // Separate Product API States: Travel, eSIM, Wallet, Gift Cards
  const [products, setProducts] = useState(createInitialProductState);
  const [lastFullScan, setLastFullScan] = useState(null);

  // Client Product Verification & Manual Gift Card Sale Queue (Admin-managed)
  const [manualOrders, setManualOrders] = useState(INITIAL_MANUAL_ORDERS);
  const [loadingManualOrders, setLoadingManualOrders] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [cardBrand, setCardBrand] = useState('Apple Gift Card');
  const [faceValue, setFaceValue] = useState('$100');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [cardCode, setCardCode] = useState('');
  const [clientNotes, setClientNotes] = useState('');
  const [verificationProof, setVerificationProof] = useState(null);
  const [orderFeedback, setOrderFeedback] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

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

  // Accurately probe candidate routes for a product; only mark 100% when a live 2xx route responds cleanly
  const verifyProductApi = useCallback(
    async (productId) => {
      const targetDef = PRODUCT_DEFINITIONS.find((p) => p.id === productId);
      if (!targetDef) return;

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
                clearInterval(progressTimer);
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

        clearInterval(progressTimer);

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
        clearInterval(progressTimer);
        setLastFullScan(nowIso);
      }
    },
    [token]
  );

  const verifyAllProducts = useCallback(async () => {
    await Promise.all(PRODUCT_DEFINITIONS.map((p) => verifyProductApi(p.id)));
  }, [verifyProductApi]);

  const fetchManualGiftCardOrders = useCallback(async () => {
    setLoadingManualOrders(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/gift-cards/manual-orders`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data?.orders)
        ? data.orders
        : null;

      if (rawList) {
        const normalized = rawList
          .map(normalizeManualOrder)
          .filter(Boolean);
        setManualOrders(normalized.length > 0 ? normalized : INITIAL_MANUAL_ORDERS);
      }
    } catch {
      // Keep current manual orders if offline or backend route is unreachable
    } finally {
      setLoadingManualOrders(false);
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
    fetchManualGiftCardOrders();
    verifyAllProducts();
  }, [fetchContacts, fetchManualGiftCardOrders, verifyAllProducts]);

  // Handle client product verification & manual gift card sale submission
  const handleProofFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setVerificationProof({
        name: file.name,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
        url: typeof reader.result === 'string' ? reader.result : '',
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmitManualGiftCardOrder = async (e) => {
    e.preventDefault();
    if (!clientName.trim() || !cardBrand.trim() || !faceValue.trim()) {
      setOrderFeedback('Please enter client name, gift card brand, and face value.');
      return;
    }

    setIsSubmittingOrder(true);
    setOrderFeedback('');

    const cleanCode = cardCode.trim();
    const maskedCode = cleanCode
      ? `XXXX-XXXX-${cleanCode.slice(-4).toUpperCase()}`
      : 'MANUAL-ENTRY';

    const newOrder = {
      id: `GC-MAN-${Math.floor(1050 + Math.random() * 8900)}`,
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim() || 'client@cardnext.ng',
      cardBrand: cardBrand.trim(),
      faceValue: faceValue.trim(),
      payoutAmount: payoutAmount.trim() || 'Pending Admin Rate',
      cardCodeMasked: maskedCode,
      proofName: verificationProof?.name || 'No file uploaded',
      proofUrl: verificationProof?.url || '',
      notes:
        clientNotes.trim() ||
        'Submitted for manual gift card sale & product verification.',
      status: 'pending_review',
      submittedAt: new Date().toISOString(),
    };

    let syncedWithBackend = false;
    try {
      const res = await fetch(`${API_BASE_URL}/api/gift-cards/manual-orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...newOrder, cardCode: cleanCode || undefined }),
      });
      syncedWithBackend = res.ok;
    } catch {
      syncedWithBackend = false;
    }

    setManualOrders((prev) => [newOrder, ...prev]);
    setClientName('');
    setClientEmail('');
    setFaceValue('$100');
    setPayoutAmount('');
    setCardCode('');
    setClientNotes('');
    setVerificationProof(null);
    setIsSubmittingOrder(false);
    setOrderFeedback(
      syncedWithBackend
        ? `Submitted & synced ${newOrder.id} (${newOrder.cardBrand} · ${newOrder.faceValue}) for manual admin review.`
        : `Queued ${newOrder.id} (${newOrder.cardBrand} · ${newOrder.faceValue}) locally for manual admin review (backend route not reachable).`
    );
  };

  const handleUpdateManualOrderStatus = async (orderId, nextStatus) => {
    let syncedWithBackend = false;
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/gift-cards/manual-orders/${encodeURIComponent(orderId)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      syncedWithBackend = res.ok;
    } catch {
      syncedWithBackend = false;
    }

    setManualOrders((prev) =>
      prev.map((ord) => (ord.id === orderId ? { ...ord, status: nextStatus } : ord))
    );
    setOrderFeedback(
      `Order ${orderId} marked as ${
        nextStatus === 'approved' ? 'APPROVED (Manual Sale Completed)' : 'REJECTED'
      }${syncedWithBackend ? ' and synced with server.' : ' (local queue updated).'}`
    );
  };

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

  const pendingManualCount = useMemo(
    () => manualOrders.filter((o) => o.status === 'pending_review').length,
    [manualOrders]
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
      : activeTab === 'giftcard-manual'
      ? 'Product · Manual Gift Card & Verification'
      : activeTab === 'products'
      ? 'Travel · eSIM · Wallet · Gift Cards'
      : 'Inbox';

  const pageSubtitle =
    activeTab === 'messages'
      ? 'Conversations grouped by visitor or session. New messages refresh automatically.'
      : activeTab === 'giftcard-manual'
      ? 'Upload client product verification proof and process manual gift card sales as admin.'
      : 'Separate product views with accurate live API connection checks and loading telemetry.';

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

        .cn-success-btn {
          height: 32px;
          padding: 0 11px;
          border-radius: 9px;
          background: #e9f8f0;
          border: 1px solid #bcead3;
          color: #139768;
          font-size: 11px;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .cn-success-btn:hover {
          background: #d4f2e2;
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

        /* Manual Gift Card & Verification Layout */
        .cn-manual-grid {
          display: grid;
          grid-template-columns: repeat(1, minmax(0, 1fr));
          gap: 18px;
        }

        @media (min-width: 960px) {
          .cn-manual-grid {
            grid-template-columns: 420px minmax(0, 1fr);
            align-items: start;
          }
        }

        .cn-panel {
          background: #ffffff;
          border: 1px solid var(--cn-border);
          border-radius: 18px;
          padding: 20px;
          box-shadow: var(--cn-shadow);
        }

        .cn-field-label {
          display: block;
          font-size: 11px;
          font-weight: 800;
          color: #3d1f10;
          margin-bottom: 5px;
        }

        .cn-field-input {
          width: 100%;
          padding: 9px 12px;
          font-size: 12.5px;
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

            {/* Product Sidebar Section with Gift Card Manual Workflow */}
            <button
              type="button"
              onClick={() => setProductMenuExpanded((prev) => !prev)}
              className={`cn-nav-btn ${
                activeTab === 'giftcard-manual' ? 'is-active' : ''
              }`}
            >
              <span className="cn-nav-left">
                <Package size={16} />
                <span>Product</span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                {pendingManualCount > 0 && (
                  <span className="cn-nav-pill tabular-nums">
                    {pendingManualCount}
                  </span>
                )}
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
                  onClick={() => setActiveTab('giftcard-manual')}
                  className={`cn-subnav-btn ${
                    activeTab === 'giftcard-manual' ? 'is-active' : ''
                  }`}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Gift size={13} />
                    <span>Gift Card</span>
                  </span>
                  <span className="cn-nav-pill tabular-nums">
                    {manualOrders.length}
                  </span>
                </button>
              </div>
            )}

            {/* Separate Product API Views */}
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
                    setActiveTab('giftcard-manual');
                    setMobileSidebarOpen(false);
                  }}
                  className={`cn-nav-btn ${
                    activeTab === 'giftcard-manual' ? 'is-active' : ''
                  }`}
                >
                  <span className="cn-nav-left">
                    <Package size={16} />
                    <span>Product · Gift Card</span>
                  </span>
                  <span className="cn-nav-pill tabular-nums">
                    {pendingManualCount}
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
                onClick={() => setActiveTab('giftcard-manual')}
                className="cn-icon-btn"
              >
                <Gift size={14} />
                <span>Gift Card</span>
                {pendingManualCount > 0 && (
                  <span className="cn-badge-dot tabular-nums">
                    {pendingManualCount}
                  </span>
                )}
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
                  fetchManualGiftCardOrders();
                  verifyAllProducts();
                }}
                disabled={anyLoading || loadingManualOrders}
                className="cn-icon-btn"
              >
                <RefreshCw
                  size={14}
                  className={anyLoading || loadingManualOrders ? 'cn-spin' : ''}
                />
                <span>
                  {anyLoading || loadingManualOrders
                    ? 'Checking...'
                    : 'Check All APIs'}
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
                      : 'Verify All 4 Products'}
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
                  All 4 Products ({products.length})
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

          {/* Product -> Gift Card: Client Verification Upload & Manual Gift Card Sale (Admin) */}
          {activeTab === 'giftcard-manual' && (
            <div className="cn-manual-grid">
              {/* Left: Client Product Verification Upload & Manual Gift Card Entry */}
              <section className="cn-panel">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    marginBottom: 14,
                  }}
                >
                  <div
                    className="cn-product-icon"
                    style={{
                      background:
                        'linear-gradient(135deg, #542a12 0%, #8c522b 100%)',
                    }}
                  >
                    <Upload size={18} />
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 850 }}>
                      Product Verification & Manual Gift Card
                    </h2>
                    <p
                      style={{
                        margin: '2px 0 0',
                        fontSize: 11.5,
                        color: '#858b95',
                      }}
                    >
                      Upload verification proof for a client and queue a manual
                      gift card sale for admin completion.
                    </p>
                  </div>
                </div>

                {orderFeedback && (
                  <div
                    style={{
                      marginBottom: 14,
                      padding: '10px 12px',
                      borderRadius: 11,
                      background: '#faf5eb',
                      border: '1px solid #e7d5b2',
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#713b17',
                    }}
                  >
                    {orderFeedback}
                  </div>
                )}

                <form
                  onSubmit={handleSubmitManualGiftCardOrder}
                  style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
                >
                  <div>
                    <label
                      className="cn-field-label"
                      htmlFor="cn-gc-client-name"
                    >
                      Client Name
                    </label>
                    <input
                      id="cn-gc-client-name"
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g. Tunde Adeyemi"
                      className="cn-field-input"
                    />
                  </div>

                  <div>
                    <label
                      className="cn-field-label"
                      htmlFor="cn-gc-client-email"
                    >
                      Client Email
                    </label>
                    <input
                      id="cn-gc-client-email"
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="client@example.com"
                      className="cn-field-input"
                    />
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: 10,
                    }}
                  >
                    <div>
                      <label
                        className="cn-field-label"
                        htmlFor="cn-gc-brand"
                      >
                        Gift Card Brand
                      </label>
                      <select
                        id="cn-gc-brand"
                        value={cardBrand}
                        onChange={(e) => setCardBrand(e.target.value)}
                        className="cn-field-input"
                      >
                        <option value="Apple Gift Card">Apple Gift Card</option>
                        <option value="Amazon Gift Card">
                          Amazon Gift Card
                        </option>
                        <option value="Steam Wallet Code">
                          Steam Wallet Code
                        </option>
                        <option value="Google Play Card">
                          Google Play Card
                        </option>
                        <option value="Xbox / PlayStation">
                          Xbox / PlayStation
                        </option>
                      </select>
                    </div>

                    <div>
                      <label
                        className="cn-field-label"
                        htmlFor="cn-gc-value"
                      >
                        Card Value
                      </label>
                      <input
                        id="cn-gc-value"
                        type="text"
                        value={faceValue}
                        onChange={(e) => setFaceValue(e.target.value)}
                        placeholder="$100"
                        className="cn-field-input"
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: 10,
                    }}
                  >
                    <div>
                      <label className="cn-field-label" htmlFor="cn-gc-code">
                        Gift Card Code / Serial
                      </label>
                      <input
                        id="cn-gc-code"
                        type="text"
                        value={cardCode}
                        onChange={(e) => setCardCode(e.target.value)}
                        placeholder="Optional for manual check"
                        className="cn-field-input"
                      />
                    </div>

                    <div>
                      <label
                        className="cn-field-label"
                        htmlFor="cn-gc-payout"
                      >
                        Manual Payout / Rate
                      </label>
                      <input
                        id="cn-gc-payout"
                        type="text"
                        value={payoutAmount}
                        onChange={(e) => setPayoutAmount(e.target.value)}
                        placeholder="e.g. ₦158,000"
                        className="cn-field-input"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="cn-field-label">
                      Upload Client Product Verification (Receipt / ID / Card
                      Photo)
                    </span>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 11,
                        border: '1px dashed #c8b59b',
                        background: '#fcfaf6',
                        cursor: 'pointer',
                        fontSize: 12,
                        color: '#713b17',
                        fontWeight: 700,
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {verificationProof
                          ? `${verificationProof.name} (${verificationProof.sizeKb} KB)`
                          : 'Choose verification image or document...'}
                      </span>
                      <Upload size={15} style={{ flexShrink: 0 }} />
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleProofFileChange}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="cn-field-label" htmlFor="cn-gc-notes">
                      Verification / Manual Sale Notes
                    </label>
                    <textarea
                      id="cn-gc-notes"
                      rows={3}
                      value={clientNotes}
                      onChange={(e) => setClientNotes(e.target.value)}
                      placeholder="Add instructions or verification details for admin..."
                      className="cn-field-input"
                      style={{ resize: 'vertical' }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingOrder}
                    className="cn-primary-btn"
                    style={{
                      width: '100%',
                      justifyContent: 'center',
                      height: 42,
                    }}
                  >
                    <ShieldCheck size={15} />
                    <span>
                      {isSubmittingOrder
                        ? 'Submitting...'
                        : 'Submit Verification & Manual Gift Card Sale'}
                    </span>
                  </button>
                </form>
              </section>

              {/* Right: Admin Manual Gift Card Sales & Verification Queue */}
              <section className="cn-panel">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 850 }}>
                      Admin Manual Gift Card Queue
                    </h2>
                    <p
                      style={{
                        margin: '2px 0 0',
                        fontSize: 11.5,
                        color: '#858b95',
                      }}
                    >
                      Manual gift card sales are processed directly by admin after
                      verifying uploaded client proof.
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      onClick={fetchManualGiftCardOrders}
                      disabled={loadingManualOrders}
                      className="cn-secondary-btn"
                      style={{ height: 28, padding: '0 9px', fontSize: 10.5 }}
                    >
                      <RefreshCw
                        size={11}
                        className={loadingManualOrders ? 'cn-spin' : ''}
                      />
                      <span>Sync</span>
                    </button>
                    <span className="cn-pill cn-pill-gold tabular-nums">
                      {pendingManualCount} Pending
                    </span>
                    <span className="cn-pill cn-pill-green tabular-nums">
                      {manualOrders.filter((o) => o.status === 'approved').length}{' '}
                      Completed
                    </span>
                  </div>
                </div>

                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
                >
                  {manualOrders.map((ord) => {
                    const statusBadge =
                      ord.status === 'approved'
                        ? { cls: 'cn-pill-green', label: 'APPROVED · MANUAL SALE DONE' }
                        : ord.status === 'rejected'
                        ? { cls: 'cn-pill-red', label: 'REJECTED' }
                        : { cls: 'cn-pill-gold', label: 'PENDING ADMIN ACTION' };

                    return (
                      <article
                        key={ord.id}
                        style={{
                          padding: 16,
                          borderRadius: 14,
                          background: '#faf9f6',
                          border: '1px solid #e9e2d5',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 10,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <div>
                            <strong style={{ fontSize: 13.5, fontWeight: 850 }}>
                              {ord.cardBrand} · {ord.faceValue}
                            </strong>
                            <span
                              style={{
                                marginLeft: 8,
                                fontSize: 11,
                                fontFamily: 'monospace',
                                color: '#713b17',
                                fontWeight: 700,
                              }}
                            >
                              {ord.id}
                            </span>
                          </div>

                          <span className={`cn-pill ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 14,
                            fontSize: 12,
                            color: '#3f4654',
                          }}
                        >
                          <span>
                            <strong>Client:</strong> {ord.clientName} (
                            {ord.clientEmail})
                          </span>
                          <span>
                            <strong>Payout:</strong> {ord.payoutAmount}
                          </span>
                          <span>
                            <strong>Code:</strong> <code>{ord.cardCodeMasked}</code>
                          </span>
                        </div>

                        <p
                          style={{
                            margin: 0,
                            fontSize: 12,
                            color: '#5b626d',
                            lineHeight: 1.45,
                          }}
                        >
                          {ord.notes}
                        </p>

                        <div
                          style={{
                            paddingTop: 10,
                            borderTop: '1px solid #ece5d8',
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              fontSize: 11.5,
                            }}
                          >
                            <span style={{ color: '#713b17', fontWeight: 700 }}>
                              Proof: {ord.proofName}
                            </span>
                            {ord.proofUrl &&
                              ord.proofUrl.startsWith('data:image') && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxImg(ord.proofUrl)}
                                  className="cn-secondary-btn"
                                  style={{
                                    height: 28,
                                    padding: '0 9px',
                                    fontSize: 10.5,
                                  }}
                                >
                                  Preview Proof
                                </button>
                              )}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateManualOrderStatus(ord.id, 'approved')
                              }
                              disabled={ord.status === 'approved'}
                              className="cn-success-btn"
                            >
                              <Check size={13} />
                              <span>Approve Sale</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateManualOrderStatus(ord.id, 'rejected')
                              }
                              disabled={ord.status === 'rejected'}
                              className="cn-danger-btn"
                              style={{ height: 32 }}
                            >
                              <XCircle size={13} />
                              <span>Reject</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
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