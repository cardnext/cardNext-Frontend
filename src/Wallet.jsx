// Wallet.jsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  ArrowRight,
  ChevronLeft,
  Store,
  Smartphone,
  ShieldCheck,
  Sparkles,
  CreditCard,
  Coins,
  Globe,
  Plus,
  Lock,
  Unlock,
  Trash2,
  Copy,
  Check,
  Send,
  Wifi,
  ShoppingCart,
  User,
  Wallet as WalletIcon,
  Repeat,
  Zap,
  AlertCircle,
  Info
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000";
const DEFAULT_USD_TO_NGN = 1355;
const AMOUNT_PRESETS = [3, 5, 10, 25, 50];

function calculateCardPricing(cardType, initialFundingUsd) {
  const isLite = cardType === "NON_RELOADABLE";
  const amount = Math.max(0, Number(initialFundingUsd || 0));
  const feeUsd = isLite
    ? Number((2.0 + amount * 0.02).toFixed(2))
    : Number((2.5 + amount * 0.015).toFixed(2));
  const totalUsd = Number((amount + feeUsd).toFixed(2));
  return {
    isLite,
    label: isLite ? "Non-Reloadable (LITE)" : "Reloadable Card",
    shortLabel: isLite ? "LITE · One-Time" : "Reloadable",
    feeFormula: isLite ? "$2.00 + 2%" : "$2.50 + 1.5%",
    feeUsd,
    totalUsd,
    reloadable: !isLite,
    hasBrandSelector: isLite,
    note: isLite
      ? "One-time balance · Cannot be funded again"
      : "Fund multiple times · Built for recurring spend"
  };
}

const PREVIEW_PERKS = [
  {
    id: "merchants",
    icon: Store,
    text: "Pay across 200M+ global merchants & digital platforms",
    badges: ["Netflix", "Spotify", "Apple", "OpenAI", "AWS"]
  },
  {
    id: "apple-pay",
    icon: Smartphone,
    text: "Works seamlessly with Apple Pay and online checkouts"
  },
  {
    id: "control",
    icon: ShieldCheck,
    text: "Spend up to $20,000 a day with instant lock & unlock"
  },
  {
    id: "types",
    icon: Sparkles,
    text: "Reloadable cards for recurring spend or LITE cards for one-time checkout"
  }
];

function readStoredUser(currentUser) {
  if (currentUser && typeof currentUser === "object") return currentUser;
  try {
    const raw = localStorage.getItem("cardnext_user");
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

function readStoredUserId(currentUser) {
  const u = readStoredUser(currentUser);
  if (u?.id) return String(u.id);
  const legacy = localStorage.getItem("userId");
  return legacy ? String(legacy) : "";
}

function readCachedCards(uid) {
  if (!uid) return [];
  try {
    const raw = sessionStorage.getItem(`cnx_ziiro_cards_${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function writeCachedCards(uid, list) {
  if (!uid) return;
  try {
    sessionStorage.setItem(`cnx_ziiro_cards_${uid}`, JSON.stringify(list || []));
  } catch {}
}

function formatHolderName(currentUser) {
  const u = readStoredUser(currentUser);
  const full =
    u?.fullName ||
    u?.full_name ||
    u?.name ||
    [u?.firstName || u?.first_name, u?.lastName || u?.last_name]
      .filter(Boolean)
      .join(" ")
      .trim();
  return full ? full.toUpperCase() : "CARDNEXT MEMBER";
}

function formatDisplayName(currentUser) {
  const u = readStoredUser(currentUser);
  const full =
    u?.fullName ||
    u?.full_name ||
    u?.name ||
    [u?.firstName || u?.first_name, u?.lastName || u?.last_name]
      .filter(Boolean)
      .join(" ")
      .trim();
  return full || "CardNEXT Member";
}

function resolveCardType(card) {
  const raw = String(card?.cardType || card?.card_type || "RELOADABLE").toUpperCase();
  return raw === "NON_RELOADABLE" || raw === "LITE" ? "NON_RELOADABLE" : "RELOADABLE";
}

function resolveCardReloadable(card) {
  if (typeof card?.reloadable === "boolean") return card.reloadable;
  return resolveCardType(card) === "RELOADABLE";
}

function resolveCardBrand(card) {
  const raw = String(card?.brand || card?.cardBrand || "VISA").toUpperCase();
  return raw === "MASTERCARD" ? "MASTERCARD" : "VISA";
}

export default function WalletPage({
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth,
  globalCurrency = null,
  convertFromNGN: dashboardConvertFromNGN,
  formatDisplayCurrency: dashboardFormatDisplayCurrency
}) {
  const resolvedUser = readStoredUser(currentUser);
  const isGuest = Boolean(isGuestPreview || (!currentUser && !resolvedUser));
  const userId = isGuest ? "" : readStoredUserId(currentUser || resolvedUser);
  const defaultHolderName = isGuest
    ? "CARDNEXT PREVIEW"
    : formatHolderName(currentUser || resolvedUser);
  const defaultDisplayHolder = isGuest
    ? "CardNEXT Preview"
    : formatDisplayName(currentUser || resolvedUser);

  // Currency is controlled by Dashboard so this page always follows the
  // user's single, app-wide display-currency selection.
  const displayCurrency = globalCurrency || {
    currency: "NGN",
    name: "Nigerian Naira",
    symbol: "₦",
    rateToUSD: 1 / 1500
  };
  const formatNgnAmount = useCallback(
    (amount, options = {}) => {
      if (typeof dashboardFormatDisplayCurrency === "function") {
        return dashboardFormatDisplayCurrency(amount, displayCurrency, options);
      }
      const converted =
        displayCurrency.currency === "NGN" || typeof dashboardConvertFromNGN !== "function"
          ? Number(amount || 0)
          : dashboardConvertFromNGN(amount, displayCurrency);
      return `${displayCurrency.symbol || "₦"}${Number(converted || 0).toLocaleString(
        undefined,
        {
          minimumFractionDigits: options.minimumFractionDigits ?? 2,
          maximumFractionDigits: options.maximumFractionDigits ?? 2
        }
      )}`;
    },
    [dashboardFormatDisplayCurrency, dashboardConvertFromNGN, displayCurrency]
  );
  const initialCachedCards = useMemo(
    () => (isGuest ? [] : readCachedCards(userId)),
    [isGuest, userId]
  );

  // Flow: "preview" -> "setup" -> "confirm" -> "workspace"
  const [step, setStep] = useState(() => {
    if (isGuest) return "preview";
    return initialCachedCards.length > 0 ? "workspace" : "preview";
  });
  const hasAutoRoutedRef = useRef(initialCachedCards.length > 0);

  const [activeService, setActiveService] = useState("cards"); // "cards" | "stablecoins" | "remittance"
  const [setupTab, setSetupTab] = useState("type"); // "type" | "balance" | "holder"
  const autoAdvanceTimerRef = useRef(null);

  const [usdToNgn, setUsdToNgn] = useState(DEFAULT_USD_TO_NGN);
  const [walletBalanceNgn, setWalletBalanceNgn] = useState(0);

  // Card setup & management
  const [cardType, setCardType] = useState("RELOADABLE"); // "RELOADABLE" | "NON_RELOADABLE"
  const [cardBrand, setCardBrand] = useState("VISA"); // Only used for NON_RELOADABLE (LITE)
  const [cardLabel, setCardLabel] = useState("CardNEXT USD Card");
  const [cardholderInput, setCardholderInput] = useState(defaultDisplayHolder);
  const [startingBalanceUsd, setStartingBalanceUsd] = useState("3.00");
  const [cardCurrency] = useState("USD");

  // Helpful field-level guidance errors
  const [fieldErrors, setFieldErrors] = useState({});

  const [cards, setCards] = useState(() => initialCachedCards);
  const [loadingCards, setLoadingCards] = useState(
    () => !isGuest && Boolean(userId) && initialCachedCards.length === 0
  );
  const [fundInputs, setFundInputs] = useState({});

  // Slide-to-pay state on confirmation screen
  const [slideProgress, setSlideProgress] = useState(0);
  const [isDraggingThumb, setIsDraggingThumb] = useState(false);
  const [maxThumbOffset, setMaxThumbOffset] = useState(190);
  const isSlidingRef = useRef(false);
  const slideTrackRef = useRef(null);

  // 3-card fanned deck & spin state
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [spinDeg, setSpinDeg] = useState(0);

  // Stablecoins
  const [coinAsset, setCoinAsset] = useState("USDT");
  const [coinNetwork, setCoinNetwork] = useState("TRC20");
  const [depositAddress, setDepositAddress] = useState("");
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [sendAddress, setSendAddress] = useState("");
  const [sendAmount, setSendAmount] = useState("");

  // Global Payouts
  const [remitCountry, setRemitCountry] = useState("United Kingdom");
  const [remitMethod, setRemitMethod] = useState("Bank Transfer");
  const [remitAmountUsd, setRemitAmountUsd] = useState("");
  const [remitQuote, setRemitQuote] = useState(null);
  const [recipientName, setRecipientName] = useState("");
  const [recipientAccount, setRecipientAccount] = useState("");

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const scheduleSetupStep = useCallback(
    (targetTab, delayMs = 220) => {
      clearAutoAdvance();
      autoAdvanceTimerRef.current = setTimeout(() => {
        autoAdvanceTimerRef.current = null;
        setSetupTab((curr) => (step === "setup" ? targetTab : curr));
      }, delayMs);
    },
    [clearAutoAdvance, step]
  );

  useEffect(() => {
    return () => clearAutoAdvance();
  }, [clearAutoAdvance]);

  useEffect(() => {
    setCardholderInput(defaultDisplayHolder);
  }, [defaultDisplayHolder]);

  const parsedStartingUsd = Math.max(0, Number(startingBalanceUsd || 0));
  const pricing = useMemo(
    () => calculateCardPricing(cardType, parsedStartingUsd),
    [cardType, parsedStartingUsd]
  );

  const effectiveBrand = pricing.hasBrandSelector ? cardBrand : "VISA";
  const totalPayNgn = Math.round(
    pricing.totalUsd * Number(usdToNgn || DEFAULT_USD_TO_NGN)
  );
  const previewCardholder = (cardholderInput.trim() || defaultHolderName).toUpperCase();
  const previewCardTitle = (cardLabel.trim() || "USD Card").trim();
  const handleSelectCardType = (nextType) => {
    const normalized = nextType === "NON_RELOADABLE" ? "NON_RELOADABLE" : "RELOADABLE";
    setCardType(normalized);
    if (normalized === "RELOADABLE") {
      setCardBrand("VISA");
    }
    setCardLabel((prev) => {
      if (prev === "CardNEXT USD Card" || prev === "CardNEXT LITE Card") {
        return normalized === "NON_RELOADABLE"
          ? "CardNEXT LITE Card"
          : "CardNEXT USD Card";
      }
      return prev;
    });

    // Reloadable has no brand picker -> move straight to Funding; LITE lets user pick brand first
    if (normalized === "RELOADABLE") {
      scheduleSetupStep("balance", 200);
    }
  };

  const handleSelectLiteBrand = (nextBrand) => {
    setCardBrand(nextBrand);
    scheduleSetupStep("balance", 200);
  };

  const handleSelectFundingPreset = (amt) => {
    setStartingBalanceUsd(String(amt));
    setFieldErrors((prev) => ({ ...prev, balance: "" }));
    scheduleSetupStep("holder", 200);
  };

  const handleCustomFundingChange = (val) => {
    setStartingBalanceUsd(val);
    setFieldErrors((prev) => ({ ...prev, balance: "" }));
    const num = Number(val);
    if (Number.isFinite(num) && num >= 3) {
      scheduleSetupStep("holder", 650);
    } else {
      clearAutoAdvance();
    }
  };

  const requireAuth = useCallback(
    (label) => {
      if (typeof onGuestAction === "function") {
        onGuestAction(label);
        return true;
      }
      if (typeof onRequireAuth === "function") {
        onRequireAuth();
        return true;
      }
      return false;
    },
    [onGuestAction, onRequireAuth]
  );

  const syncFxAndBalance = useCallback(async () => {
    try {
      const fxRes = await fetch(`${API_BASE}/api/wallet/fx-rate`);
      const fxData = await fxRes.json();
      if (fxData?.success && Number(fxData.usdToNgn) > 100) {
        setUsdToNgn(Number(fxData.usdToNgn));
      }
    } catch {}

    if (!isGuest && userId) {
      try {
        const balRes = await fetch(
          `${API_BASE}/api/wallet/balance/${encodeURIComponent(userId)}`
        );
        const balData = await balRes.json();
        if (balData?.success) {
          setWalletBalanceNgn(Number(balData.walletBalance || 0));
          if (Number(balData.usdToNgnRate) > 100) {
            setUsdToNgn(Number(balData.usdToNgnRate));
          }
        }
      } catch {}
    }
  }, [isGuest, userId]);

  const loadCards = useCallback(async () => {
    if (isGuest || !userId) {
      setCards([]);
      setLoadingCards(false);
      return;
    }
    const cached = readCachedCards(userId);
    if (cached.length > 0) {
      setCards(cached);
      setLoadingCards(false);
    } else {
      setLoadingCards(true);
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/cards/${encodeURIComponent(userId)}`
      );
      const data = await res.json();
      if (data?.success && Array.isArray(data.cards)) {
        setCards(data.cards);
        writeCachedCards(userId, data.cards);
        if (data.cards.length > 0 && !hasAutoRoutedRef.current) {
          hasAutoRoutedRef.current = true;
          setStep((prev) => (prev === "preview" ? "workspace" : prev));
        }
      }
    } catch (err) {
      console.error("Failed to fetch cards:", err);
    } finally {
      setLoadingCards(false);
    }
  }, [isGuest, userId]);

  useEffect(() => {
    setNotice(null);
    setFieldErrors({});
    if (isGuest) {
      hasAutoRoutedRef.current = false;
      setStep("preview");
      setCards([]);
      setWalletBalanceNgn(0);
      setDepositAddress("");
      setRemitQuote(null);
      syncFxAndBalance();
      return;
    }
    const cached = readCachedCards(userId);
    if (cached.length > 0) {
      setCards(cached);
      if (!hasAutoRoutedRef.current) {
        hasAutoRoutedRef.current = true;
        setStep("workspace");
      }
    }
    syncFxAndBalance();
    loadCards();
  }, [isGuest, userId, syncFxAndBalance, loadCards]);

  useEffect(() => {
    setDepositAddress("");
    setCopiedAddr(false);
  }, [coinAsset, coinNetwork]);

  useEffect(() => {
    setRemitQuote(null);
  }, [remitCountry, remitMethod, remitAmountUsd]);

  const fanDeck = useMemo(() => {
    if (!isGuest && cards.length > 0) {
      return cards.slice(0, 3).map((c, idx) => {
        const cType = resolveCardType(c);
        const isReloadable = resolveCardReloadable(c);
        return {
          id: c.id || idx,
          label: c.label || "CardNEXT USD Card",
          pan: `4532 •••• •••• ${c.last4 || "4829"}`,
          brand: cType === "NON_RELOADABLE" ? resolveCardBrand(c) : "VISA",
          hasBrand: cType === "NON_RELOADABLE",
          holder: String(c.cardholderName || defaultHolderName).toUpperCase(),
          sub: `${c.currency || "USD"} · ${isReloadable ? "RELOADABLE" : "LITE"}`,
          balanceUsd: Number(c.balanceUsd || 0),
          isCreated: true
        };
      });
    }
    return [
      {
        id: "fan-left",
        label: "Reloadable USD",
        pan: "4532 •••• •••• 1094",
        brand: "VISA",
        hasBrand: false,
        holder: defaultHolderName,
        sub: "USD · RELOADABLE",
        balanceUsd: null,
        isCreated: false
      },
      {
        id: "fan-center",
        label: "Virtual USD Pass",
        pan: "4532 •••• •••• 4829",
        brand: "VISA",
        hasBrand: false,
        holder: defaultHolderName,
        sub: "USD · GLOBAL SPEND",
        balanceUsd: null,
        isCreated: false
      },
      {
        id: "fan-right",
        label: "LITE One-Time",
        pan: "5412 •••• •••• 7318",
        brand: "MASTERCARD",
        hasBrand: true,
        holder: defaultHolderName,
        sub: "USD · LITE",
        balanceUsd: null,
        isCreated: false
      }
    ];
  }, [isGuest, cards, defaultHolderName]);

  useEffect(() => {
    if (activeCardIndex >= fanDeck.length) {
      setActiveCardIndex(0);
    }
  }, [activeCardIndex, fanDeck.length]);

  const handleFanStageClick = () => {
    setSpinDeg((prev) => prev + 360);
    setActiveCardIndex((prev) => (prev + 1) % fanDeck.length);
  };

  const handleStartSetup = () => {
    clearAutoAdvance();
    setNotice(null);
    setFieldErrors({});
    if (isGuest && requireAuth("Set up your USD card")) return;
    if (!isGuest && cards.length > 0) {
      setActiveService("cards");
      setStep("workspace");
      return;
    }
    setSetupTab("type");
    setStep("setup");
  };

  const handleProceedToConfirm = (e) => {
    e.preventDefault();
    clearAutoAdvance();
    setNotice(null);
    if (isGuest && requireAuth("Create USD Card")) return;

    const nextErrors = {};
    const cleanLabel = cardLabel.trim();
    const cleanHolder = cardholderInput.trim();
    const hasTwoNames = cleanHolder.split(/\s+/).filter(Boolean).length >= 2;

    if (!Number.isFinite(parsedStartingUsd) || parsedStartingUsd < 3) {
      nextErrors.balance =
        "Enter at least $3.00 USD (or tap a preset like $5 or $10) to fund your card.";
    }

    if (!cleanLabel) {
      nextErrors.label =
        "Give your card a short name like 'Subscriptions' or 'Travel' so you can spot it easily.";
    }

    if (!cleanHolder) {
      nextErrors.holder =
        "Cardholder full name is required—enter your first and last name so online payments match your profile.";
    } else if (!hasTwoNames) {
      nextErrors.holder =
        "Please enter both your first and last name (e.g. 'Tunde Adeyemi') so merchant billing checks pass smoothly.";
    }

    setFieldErrors(nextErrors);

    if (nextErrors.balance) {
      setSetupTab("balance");
      setNotice({ type: "error", text: nextErrors.balance });
      return;
    }

    if (nextErrors.label || nextErrors.holder) {
      setSetupTab("holder");
      setNotice({
        type: "error",
        text:
          nextErrors.holder ||
          nextErrors.label ||
          "Please complete the required card details."
      });
      return;
    }

    setSlideProgress(0);
    setStep("confirm");
  };

  const handleCreateCard = useCallback(async () => {
    if (busy) return;
    if (isGuest && requireAuth("Create USD Card")) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE}/api/wallet/ziiropay/cards/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: Number(userId),
          label: cardLabel.trim() || "CardNEXT USD Card",
          currency: cardCurrency,
          cardType,
          brand: effectiveBrand,
          cardholderName: previewCardholder,
          cardFeeUsd: pricing.feeUsd,
          initialFundingUsd: parsedStartingUsd,
          chargeWallet: true
        })
      });
      const data = await res.json();
      if (res.ok && data?.success && data.card) {
        setCards((prev) => {
          const next = [data.card, ...prev];
          writeCachedCards(userId, next);
          return next;
        });
        hasAutoRoutedRef.current = true;
        if (typeof data.walletBalance === "number") {
          setWalletBalanceNgn(Number(data.walletBalance));
        } else {
          await syncFxAndBalance();
        }
        setActiveCardIndex(0);
        setSpinDeg((prev) => prev + 360);
        setSlideProgress(0);
        setActiveService("cards");
        setStep("workspace");

        setNotice({
          type: "success",
          text: `${pricing.isLite ? "LITE card" : "Reloadable card"} created`
        });
      } else {
        setSlideProgress(0);
        setNotice({
          type: "error",
          text:
            data?.message ||
            "Could not create your card. Check your wallet balance and try again."
        });
      }
    } catch {
      setSlideProgress(0);
      setNotice({
        type: "error",
        text: "Connection issue while creating your card. Please try again."
      });
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    isGuest,
    requireAuth,
    userId,
    cardLabel,
    cardCurrency,
    cardType,
    effectiveBrand,
    previewCardholder,
    pricing,
    parsedStartingUsd,
    syncFxAndBalance
  ]);

  const measureSlideRange = useCallback(() => {
    const track = slideTrackRef.current;
    if (!track) return 190;
    const rect = track.getBoundingClientRect();
    const thumbSize = 48;
    const usable = Math.max(0, rect.width - thumbSize - 8);
    setMaxThumbOffset(usable);
    return usable;
  }, []);

  useEffect(() => {
    if (step !== "confirm") return;
    measureSlideRange();
    window.addEventListener("resize", measureSlideRange);
    return () => window.removeEventListener("resize", measureSlideRange);
  }, [step, measureSlideRange]);

  const updateSlideFromClientX = useCallback(
    (clientX) => {
      const track = slideTrackRef.current;
      if (!track) return 0;
      const rect = track.getBoundingClientRect();
      const thumbSize = 48;
      const usableWidth = Math.max(1, rect.width - thumbSize - 8);
      setMaxThumbOffset(usableWidth);
      const raw = (clientX - rect.left - 4 - thumbSize / 2) / usableWidth;
      const clamped = Math.max(0, Math.min(1, raw));
      setSlideProgress(clamped);
      return clamped;
    },
    []
  );

  const handleSlidePointerDown = (e) => {
    if (busy) return;
    e.stopPropagation();
    isSlidingRef.current = true;
    setIsDraggingThumb(true);
    updateSlideFromClientX(e.clientX);
  };

  useEffect(() => {
    const onPointerMove = (e) => {
      if (!isSlidingRef.current) return;
      updateSlideFromClientX(e.clientX);
    };
    const onPointerUp = (e) => {
      if (!isSlidingRef.current) return;
      isSlidingRef.current = false;
      setIsDraggingThumb(false);
      const finalVal = updateSlideFromClientX(e.clientX);
      if (finalVal >= 0.78) {
        setSlideProgress(1);
        handleCreateCard();
      } else {
        setSlideProgress(0);
      }
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [updateSlideFromClientX, handleCreateCard]);

  const handleFundCard = async (card) => {
    if (isGuest && requireAuth("Fund USD Card")) return;
    if (!resolveCardReloadable(card)) {
      setNotice({
        type: "error",
        text: "LITE cards are one-time only and cannot be funded again."
      });
      return;
    }
    const amt = Number(fundInputs[card.id] || "");
    if (!amt || amt <= 0) {
      setNotice({
        type: "error",
        text: "Enter a USD amount above $0 to top up this card."
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/cards/${encodeURIComponent(card.id)}/fund`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: Number(userId), amountUsd: amt })
        }
      );
      const data = await res.json();
      if (res.ok && data?.success) {
        setCards((prev) => {
          const next = prev.map((c) =>
            c.id === card.id
              ? {
                  ...c,
                  balanceUsd: Number(
                    data.cardBalanceUsd ?? Number(c.balanceUsd || 0) + amt
                  )
                }
              : c
          );
          writeCachedCards(userId, next);
          return next;
        });
        if (typeof data.walletBalance === "number") {
          setWalletBalanceNgn(Number(data.walletBalance));
        } else {
          await syncFxAndBalance();
        }
        setFundInputs((prev) => ({ ...prev, [card.id]: "" }));
        setNotice({
          type: "success",
          text: `Added $${amt.toFixed(2)}.`
        });
      } else {
        setNotice({
          type: "error",
          text: data?.message || "Could not fund card."
        });
      }
    } catch {
      setNotice({ type: "error", text: "Network error funding card." });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFreeze = async (card) => {
    if (isGuest && requireAuth("Lock or Unlock Card")) return;
    setBusy(true);
    setNotice(null);
    try {
      const nextStatus = card.status === "ACTIVE" ? "FROZEN" : "ACTIVE";
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/cards/${encodeURIComponent(card.id)}/freeze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: Number(userId), status: nextStatus })
        }
      );
      const data = await res.json();
      if (res.ok && data?.success) {
        setCards((prev) => {
          const next = prev.map((c) =>
            c.id === card.id ? { ...c, status: data.status } : c
          );
          writeCachedCards(userId, next);
          return next;
        });
        setNotice({
          type: "success",
          text: data.status === "FROZEN" ? "Card locked" : "Card unlocked"
        });
      } else {
        setNotice({
          type: "error",
          text: data?.message || "Could not update card."
        });
      }
    } catch {
      setNotice({ type: "error", text: "Network error updating card." });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCard = async (card) => {
    if (isGuest && requireAuth("Delete Card")) return;
    setBusy(true);
    setNotice(null);
    const targetKey = card.recordId || card.id;
    try {
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/cards/${encodeURIComponent(targetKey)}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: Number(userId) })
        }
      );
      const data = await res.json().catch(() => ({}));

      if (res.ok && data?.success && Number(data.affectedRows || 0) > 0) {
        setCards((prev) => {
          const next = prev.filter(
            (c) =>
              c.id !== card.id &&
              (!c.recordId || c.recordId !== card.recordId)
          );
          writeCachedCards(userId, next);
          return next;
        });
        if (typeof data.walletBalance === "number") {
          setWalletBalanceNgn(Number(data.walletBalance));
        }
        await loadCards();
        setNotice({
          type: "success",
          text: "Card deleted"
        });
      } else {
        setNotice({
          type: "error",
          text: data?.message || "Could not delete card."
        });
      }
    } catch {
      setNotice({
        type: "error",
        text: "Network error deleting card."
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAddress = async () => {
    if (isGuest && requireAuth("Deposit Address")) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/coins/deposit-address`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: Number(userId),
            asset: coinAsset,
            network: coinNetwork
          })
        }
      );
      const data = await res.json();
      if (res.ok && data?.success && data.address) {
        setDepositAddress(data.address);
        setNotice({
          type: "success",
          text: `${coinAsset} (${coinNetwork}) address ready.`
        });
      } else {
        setNotice({
          type: "error",
          text: data?.message || "Could not get address."
        });
      }
    } catch {
      setNotice({ type: "error", text: "Network error getting address." });
    } finally {
      setBusy(false);
    }
  };

  const handleSendCoin = async (e) => {
    e.preventDefault();
    if (isGuest && requireAuth("Send Stablecoins")) return;
    const amt = Number(sendAmount);
    if (!sendAddress.trim() || !amt || amt <= 0) {
      setNotice({
        type: "error",
        text: "Paste a valid wallet address and enter an amount above 0."
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE}/api/wallet/ziiropay/coins/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: Number(userId),
          asset: coinAsset,
          network: coinNetwork,
          recipientAddress: sendAddress.trim(),
          amount: amt
        })
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        if (typeof data.walletBalance === "number") {
          setWalletBalanceNgn(Number(data.walletBalance));
        } else {
          await syncFxAndBalance();
        }
        setSendAddress("");
        setSendAmount("");
        setNotice({
          type: "success",
          text: `Sent ${amt} ${coinAsset} (${coinNetwork}).`
        });
      } else {
        setNotice({
          type: "error",
          text: data?.message || "Transfer failed."
        });
      }
    } catch {
      setNotice({ type: "error", text: "Network error sending coins." });
    } finally {
      setBusy(false);
    }
  };

  const handleQuote = async () => {
    const usd = Number(remitAmountUsd);
    if (!usd || usd <= 0) {
      setNotice({
        type: "error",
        text: "Enter a USD payout amount first to see the quote."
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/remittance/quote`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            country: remitCountry,
            method: remitMethod,
            amountUsd: usd
          })
        }
      );
      const data = await res.json();
      if (res.ok && data?.success && data.quote) {
        setRemitQuote(data.quote);
      } else {
        setNotice({
          type: "error",
          text: data?.message || "Could not get quote."
        });
      }
    } catch {
      setNotice({ type: "error", text: "Network error getting quote." });
    } finally {
      setBusy(false);
    }
  };

  const handleSendRemittance = async (e) => {
    e.preventDefault();
    if (isGuest && requireAuth("Global Payouts")) return;
    const usd = Number(remitAmountUsd);
    if (!usd || usd <= 0 || !recipientName.trim() || !recipientAccount.trim()) {
      setNotice({
        type: "error",
        text: "Enter the USD amount, recipient full name, and account or IBAN."
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/remittance/send`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: Number(userId),
            country: remitCountry,
            method: remitMethod,
            amountUsd: usd,
            recipientName: recipientName.trim(),
            recipientAccount: recipientAccount.trim()
          })
        }
      );
      const data = await res.json();
      if (res.ok && data?.success) {
        if (typeof data.walletBalance === "number") {
          setWalletBalanceNgn(Number(data.walletBalance));
        } else {
          await syncFxAndBalance();
        }
        setRemitAmountUsd("");
        setRecipientName("");
        setRecipientAccount("");
        setRemitQuote(null);
        setNotice({
          type: "success",
          text: `Sent $${usd.toFixed(2)} payout.`
        });
      } else {
        setNotice({
          type: "error",
          text: data?.message || "Payout failed."
        });
      }
    } catch {
      setNotice({ type: "error", text: "Network error sending payout." });
    } finally {
      setBusy(false);
    }
  };

  const copyDepositAddress = async () => {
    if (!depositAddress) return;
    try {
      await navigator.clipboard.writeText(depositAddress);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 1800);
    } catch {}
  };

  return (
    <div className="cnx-exotic-page">
      <style>{`
        @keyframes cnxToastEnter {
          0% { opacity: 0; transform: translateY(-10px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }

        @keyframes cnxStepEnter {
          0% { opacity: 0; transform: translateY(10px) scale(0.99); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }

        @keyframes cnxCardFloat {
          0%, 100% { translate: 0 0; }
          50% { translate: 0 -4px; }
        }

        .cnx-exotic-page {
          width: 100%;
          max-width: 720px;
          margin: 0 auto;
          background: #fffdf9;
          border: 1px solid #ead9c1;
          border-radius: 28px;
          padding: 24px 26px 40px;
          box-shadow: 0 20px 48px rgba(43, 20, 7, 0.08);
          color: #2b1407;
          display: flex;
          flex-direction: column;
          gap: 20px;
          box-sizing: border-box;
        }

        .cnx-step-anim {
          display: flex;
          flex-direction: column;
          gap: 18px;
          animation: cnxStepEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        /* 3-CARD FANNED STAGE (USED ON DESKTOP & MOBILE) */
        .cnx-fan-stage {
          position: relative;
          height: 256px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 4px 0;
          cursor: pointer;
          perspective: 1200px;
          user-select: none;
        }

        .cnx-fan-slot {
          position: absolute;
          transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease, z-index 0.2s ease;
          transform-style: preserve-3d;
        }

        .cnx-fan-slot.pos-0 {
          transform: translateX(-82px) translateY(8px) rotate(-11deg) scale(0.9);
          z-index: 1;
          opacity: 0.92;
        }

        .cnx-fan-slot.pos-1 {
          transform: translateX(0px) translateY(0px) rotate(0deg) scale(1.02);
          z-index: 3;
          opacity: 1;
          animation: cnxCardFloat 3.6s ease-in-out infinite;
        }

        .cnx-fan-slot.pos-2 {
          transform: translateX(82px) translateY(8px) rotate(11deg) scale(0.9);
          z-index: 2;
          opacity: 0.92;
        }

        .cnx-card-art {
          position: relative;
          width: 304px;
          height: 188px;
          border-radius: 22px;
          padding: 17px 19px;
          color: #fff8ec;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          box-sizing: border-box;
          border: 1px solid rgba(244, 199, 123, 0.52);
          box-shadow: 0 26px 52px rgba(43, 20, 7, 0.28);
          overflow: hidden;
          transform-style: preserve-3d;
          transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .cnx-card-art::before {
          content: "";
          position: absolute;
          width: 210px;
          height: 210px;
          border-radius: 50%;
          right: -45px;
          top: -55px;
          background: radial-gradient(circle, rgba(244, 199, 123, 0.34) 0%, transparent 72%);
          pointer-events: none;
        }

        .cnx-card-art::after {
          content: "";
          position: absolute;
          width: 180px;
          height: 180px;
          border-radius: 50%;
          left: -50px;
          bottom: -70px;
          border: 16px solid rgba(244, 199, 123, 0.1);
          pointer-events: none;
        }

        .cnx-card-art > * {
          position: relative;
          z-index: 2;
        }

        .cnx-card-art.theme-espresso {
          background:
            linear-gradient(160deg, rgba(255, 224, 168, 0.15) 0%, rgba(24, 10, 4, 0.86) 100%),
            linear-gradient(135deg, #8b4c1d 0%, #4b230c 55%, #1c0d06 100%);
        }

        .cnx-card-art.theme-bronze {
          background:
            linear-gradient(160deg, rgba(244, 199, 123, 0.18) 0%, rgba(28, 12, 5, 0.84) 100%),
            linear-gradient(135deg, #a66228 0%, #633011 58%, #281106 100%);
        }

        .cnx-card-art.theme-obsidian {
          background:
            linear-gradient(160deg, rgba(244, 199, 123, 0.14) 0%, rgba(14, 6, 3, 0.9) 100%),
            linear-gradient(135deg, #5e2d0f 0%, #2f1407 58%, #140803 100%);
        }

        .cnx-emv-chip {
          width: 36px;
          height: 27px;
          border-radius: 7px;
          border: 1.5px solid rgba(248, 222, 173, 0.7);
          background: linear-gradient(135deg, rgba(244, 199, 123, 0.52) 0%, rgba(158, 86, 32, 0.4) 100%);
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 3px;
          padding: 4px;
          box-sizing: border-box;
        }

        .cnx-emv-chip span {
          border: 0.8px solid rgba(255, 240, 210, 0.55);
          border-radius: 2px;
        }

        .cnx-card-pan {
          font-size: 13.5px;
          font-weight: 750;
          letter-spacing: 2.2px;
          color: #fff3de;
          margin-bottom: 6px;
        }

        .cnx-mc-circles {
          display: inline-flex;
          align-items: center;
          justify-content: flex-end;
        }

        .cnx-mc-circles span {
          width: 17px;
          height: 17px;
          border-radius: 50%;
          display: inline-block;
        }

        .cnx-mc-circles span:first-child {
          background: rgba(235, 118, 48, 0.94);
        }

        .cnx-mc-circles span:last-child {
          background: rgba(244, 199, 123, 0.9);
          margin-left: -7px;
        }

        .cnx-preview-heading {
          margin: 0 0 14px;
          font-size: 28px;
          font-weight: 900;
          letter-spacing: -0.6px;
          color: #2b1407;
        }

        .cnx-perk-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .cnx-perk-item {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          font-size: 14.5px;
          line-height: 1.42;
          color: #4b230c;
          font-weight: 650;
        }

        .cnx-perk-icon {
          width: 38px;
          height: 38px;
          border-radius: 12px;
          background: #faf2e4;
          border: 1px solid #e3cfb2;
          color: #6f3915;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .cnx-chip-row {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 8px;
        }

        .cnx-store-chip {
          font-size: 11px;
          font-weight: 800;
          padding: 4px 10px;
          border-radius: 999px;
          background: #faf2e4;
          border: 1px solid #dfc8a8;
          color: #4b230c;
        }

        .cnx-bottom-cta-group {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-top: 24px;
          padding-top: 10px;
          padding-bottom: 14px;
        }

        .cnx-primary-cta {
          width: 100%;
          height: 52px;
          border-radius: 16px;
          border: none;
          background: linear-gradient(135deg, #7c4018 0%, #3d1c09 100%);
          color: #fff8ec;
          font-size: 14.5px;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 20px;
          cursor: pointer;
          box-shadow: 0 14px 26px rgba(61, 28, 9, 0.24);
          transition: transform 0.16s ease, box-shadow 0.16s ease;
        }

        .cnx-primary-cta:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 18px 30px rgba(61, 28, 9, 0.3);
        }

        .cnx-primary-cta:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .cnx-text-link {
          background: transparent;
          border: none;
          color: #4b230c;
          font-size: 12.5px;
          font-weight: 800;
          cursor: pointer;
          text-align: center;
          padding: 4px;
        }

        .cnx-text-link:hover {
          text-decoration: underline;
        }

        /* EXOTIC CARD STUDIO (NO BACK BUTTON) */
        .cnx-studio-shell {
          background: linear-gradient(180deg, #fffdf9 0%, #faf2e4 100%);
          border: 1px solid #e6d4ba;
          border-radius: 24px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .cnx-studio-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .cnx-mini-pass {
          border-radius: 20px;
          padding: 18px 20px;
          color: #fff8ec;
          border: 1px solid rgba(244, 199, 123, 0.45);
          background:
            linear-gradient(145deg, rgba(244, 199, 123, 0.14) 0%, rgba(20, 9, 4, 0.88) 100%),
            linear-gradient(135deg, #8b4c1d 0%, #4b230c 55%, #1c0d06 100%);
          box-shadow: 0 18px 34px rgba(43, 20, 7, 0.22);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 132px;
          transition: all 0.25s ease;
        }

        .cnx-mini-pass.lite-mc {
          background:
            linear-gradient(145deg, rgba(244, 199, 123, 0.16) 0%, rgba(16, 7, 3, 0.9) 100%),
            linear-gradient(135deg, #693412 0%, #361707 58%, #160904 100%);
        }

        .cnx-stepper-pill {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 6px;
          background: #f3e6d3;
          padding: 5px;
          border-radius: 14px;
          border: 1px solid #e2ceb2;
        }

        .cnx-stepper-btn {
          border: 1px solid transparent;
          background: transparent;
          color: #6f3915;
          border-radius: 10px;
          padding: 8px 10px;
          font-size: 12px;
          font-weight: 850;
          cursor: pointer;
          transition: all 0.16s ease;
        }

        .cnx-stepper-btn.active {
          background: #fffdf9;
          color: #2b1407;
          border-color: #d9c09f;
          box-shadow: 0 4px 12px rgba(43, 20, 7, 0.08);
        }

        .cnx-panel-card {
          background: #ffffff;
          border: 1px solid #e6d4ba;
          border-radius: 18px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          animation: cnxStepEnter 0.22s ease both;
        }

        .cnx-choice-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }

        .cnx-choice-tile {
          border: 1.5px solid #e3cfb2;
          background: #fffdf9;
          border-radius: 15px;
          padding: 13px 14px;
          text-align: left;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 4px;
          color: #2b1407;
          transition: all 0.16s ease;
        }

        .cnx-choice-tile:hover {
          transform: translateY(-1px);
          border-color: #9e5c2c;
        }

        .cnx-choice-tile.active {
          background: #faf2e4;
          border-color: #4b230c;
          box-shadow: 0 8px 18px rgba(75, 35, 12, 0.09);
        }

        .cnx-preset-strip {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 7px;
        }

        .cnx-preset-pill {
          border: 1px solid #dec8a8;
          background: #fffdf9;
          color: #4b230c;
          border-radius: 11px;
          padding: 8px 4px;
          font-size: 12px;
          font-weight: 850;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .cnx-preset-pill.active {
          background: #3d1c09;
          border-color: #3d1c09;
          color: #fff8ec;
        }

        .cnx-importance-box {
          background: #faf2e4;
          border: 1px solid #dfc8a8;
          border-radius: 13px;
          padding: 11px 13px;
          display: flex;
          align-items: flex-start;
          gap: 10px;
          font-size: 12px;
          line-height: 1.45;
          color: #4b230c;
          font-weight: 650;
        }

        .cnx-field-error {
          margin-top: 5px;
          font-size: 11.5px;
          font-weight: 750;
          color: #8b1e1e;
          display: flex;
          align-items: flex-start;
          gap: 5px;
          line-height: 1.35;
        }

        .cnx-total-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 15px;
          border-radius: 15px;
          background: #f6ebd9;
          border: 1px solid #dfc8a8;
        }

        .cnx-confirm-wrap {
          background: linear-gradient(180deg, #fffdf9 0%, #faf2e4 100%);
          border: 1px solid #e6d4ba;
          border-radius: 24px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .cnx-confirm-top {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 14px;
        }

        .cnx-back-btn {
          width: 38px;
          height: 38px;
          border-radius: 999px;
          border: 1px solid #dec8a8;
          background: #ffffff;
          color: #2b1407;
          display: grid;
          place-items: center;
          cursor: pointer;
          flex-shrink: 0;
        }

        .cnx-confirm-title {
          margin: 12px 0 6px;
          font-size: 26px;
          line-height: 1.08;
          font-weight: 900;
          letter-spacing: -0.5px;
          color: #2b1407;
        }

        .cnx-pay-ngn {
          font-size: 28px;
          font-weight: 900;
          letter-spacing: -0.6px;
          color: #4b230c;
          line-height: 1.15;
        }

        .cnx-pay-sub {
          font-size: 12.5px;
          font-weight: 650;
          color: #7a4926;
          line-height: 1.45;
        }

        .cnx-cart-stage {
          position: relative;
          width: 176px;
          height: 144px;
          flex-shrink: 0;
          display: flex;
          align-items: flex-end;
          justify-content: center;
        }

        .cnx-cart-mini-card {
          position: absolute;
          top: 6px;
          left: 42px;
          width: 96px;
          height: 62px;
          border-radius: 9px;
          background: linear-gradient(135deg, #8b4c1d 0%, #4b230c 65%, #1c0d06 100%);
          border: 1px solid rgba(244, 199, 123, 0.55);
          box-shadow: 0 10px 18px rgba(43, 20, 7, 0.24);
          transform: rotate(-8deg);
          padding: 7px 8px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          color: #fff8ec;
          z-index: 1;
        }

        .cnx-cart-badge {
          position: absolute;
          border-radius: 999px;
          font-weight: 900;
          display: grid;
          place-items: center;
          box-shadow: 0 6px 14px rgba(43, 20, 7, 0.2);
          border: 1.5px solid #ffffff;
        }

        .cnx-cart-badge.b1 {
          width: 30px;
          height: 30px;
          top: 10px;
          left: 16px;
          background: #4b230c;
          color: #f8dfb0;
          font-size: 13px;
          transform: rotate(-10deg);
          z-index: 2;
        }

        .cnx-cart-badge.b2 {
          width: 28px;
          height: 28px;
          top: 4px;
          right: 12px;
          background: #8b4c1d;
          color: #ffffff;
          font-size: 9px;
          transform: rotate(10deg);
          z-index: 2;
        }

        .cnx-cart-badge.b3 {
          width: 28px;
          height: 28px;
          top: 34px;
          right: 4px;
          background: #2b1407;
          color: #f4c77b;
          font-size: 11px;
          transform: rotate(8deg);
          z-index: 3;
        }

        .cnx-cart-shell {
          position: relative;
          z-index: 4;
          width: 124px;
          height: 76px;
          border: 3.5px solid #4b230c;
          border-top: none;
          border-radius: 0 0 16px 16px;
          background: rgba(113, 59, 23, 0.12);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 8px 10px;
          box-sizing: border-box;
        }

        .cnx-cart-handle {
          position: absolute;
          top: -16px;
          right: -12px;
          width: 24px;
          height: 16px;
          border-top: 3.5px solid #4b230c;
          border-right: 3.5px solid #4b230c;
          border-radius: 0 8px 0 0;
        }

        .cnx-cart-grid-lines {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 6px;
          height: 100%;
          opacity: 0.45;
        }

        .cnx-cart-grid-lines span {
          border-left: 1.5px solid #4b230c;
        }

        .cnx-cart-wheels {
          position: absolute;
          bottom: -14px;
          left: 18px;
          right: 18px;
          display: flex;
          justify-content: space-between;
        }

        .cnx-cart-wheels span {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #2b1407;
          border: 2.5px solid #f4c77b;
        }

        .cnx-summary-rows {
          display: flex;
          flex-direction: column;
          gap: 14px;
          padding-top: 6px;
        }

        .cnx-summary-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }

        .cnx-summary-left {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .cnx-summary-icon {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          background: #ffffff;
          border: 1px solid #e3cfb2;
          color: #4b230c;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .cnx-summary-label {
          font-size: 13.5px;
          font-weight: 800;
          color: #2b1407;
        }

        .cnx-summary-hint {
          font-size: 11.5px;
          color: #7a4926;
          margin-top: 2px;
        }

        .cnx-summary-val {
          font-size: 13.5px;
          font-weight: 850;
          color: #2b1407;
          text-align: right;
        }

        .cnx-non-refundable {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 12px;
          font-weight: 700;
          color: #7a4926;
          margin-top: 8px;
        }

        /* PREMIUM SLIDE TO PAY */
        .cnx-slide-track {
          position: relative;
          width: 100%;
          height: 56px;
          border-radius: 18px;
          background:
            linear-gradient(180deg, rgba(255, 232, 190, 0.14) 0%, rgba(16, 7, 3, 0.25) 100%),
            linear-gradient(135deg, #8a491c 0%, #4b230c 52%, #261005 100%);
          border: 1px solid rgba(244, 199, 123, 0.42);
          padding: 4px;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
          user-select: none;
          touch-action: none;
          overflow: hidden;
          box-shadow:
            inset 0 1px 1px rgba(255, 240, 210, 0.22),
            0 16px 32px rgba(43, 20, 7, 0.26);
        }

        .cnx-slide-fill {
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          background: linear-gradient(90deg, rgba(244, 199, 123, 0.16) 0%, rgba(248, 223, 176, 0.34) 100%);
          pointer-events: none;
        }

        .cnx-slide-thumb {
          position: absolute;
          left: 4px;
          top: 4px;
          width: 48px;
          height: 48px;
          border-radius: 14px;
          background: linear-gradient(180deg, #ffffff 0%, #f8efe1 100%);
          color: #3d1c09;
          border: 1px solid rgba(244, 199, 123, 0.65);
          display: grid;
          place-items: center;
          cursor: grab;
          box-shadow:
            0 8px 18px rgba(18, 7, 2, 0.32),
            inset 0 1px 0 rgba(255, 255, 255, 0.9);
          z-index: 2;
        }

        .cnx-slide-thumb.snapping {
          transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .cnx-slide-thumb:active {
          cursor: grabbing;
          transform: scale(0.98);
        }

        .cnx-slide-label {
          position: relative;
          z-index: 1;
          color: #fff6e5;
          font-size: 13.5px;
          font-weight: 800;
          letter-spacing: 0.4px;
          pointer-events: none;
          padding-left: 34px;
          transition: opacity 0.16s ease;
        }

        /* CLEAN INPUTS & PLACEHOLDERS */
        .cnx-label {
          display: block;
          font-size: 11.5px;
          font-weight: 800;
          color: #4b230c;
          margin-bottom: 6px;
          letter-spacing: 0.1px;
        }

        .cnx-input {
          width: 100%;
          padding: 11px 14px;
          border-radius: 13px;
          border: 1px solid #e1ceb3;
          background: #ffffff;
          color: #2b1407;
          font-size: 13.5px;
          font-weight: 600;
          outline: none;
          box-sizing: border-box;
          transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
        }

        .cnx-input.has-error {
          border-color: #d65a5a;
          background: #fff9f9;
        }

        .cnx-input::placeholder {
          color: #a88a73;
          font-weight: 500;
          opacity: 1;
        }

        .cnx-input:focus {
          border-color: #6f3915;
          box-shadow: 0 0 0 3px rgba(111, 57, 21, 0.12);
        }

        .cnx-tabs {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          background: #f5ebdc;
          padding: 6px;
          border-radius: 16px;
          border: 1px solid #e3cfb2;
        }

        .cnx-tab {
          border: 1px solid transparent;
          background: transparent;
          color: #7a4926;
          padding: 10px 12px;
          border-radius: 11px;
          font-size: 12.5px;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          cursor: pointer;
        }

        .cnx-tab.active {
          background: #fffdf9;
          color: #2b1407;
          border-color: #d9c09f;
          box-shadow: 0 4px 12px rgba(43, 20, 7, 0.08);
        }

        .cnx-card-tile {
          background: #ffffff;
          border: 1px solid #e6d4ba;
          border-radius: 18px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 11px;
          color: #2b1407;
          transition: transform 0.16s ease, box-shadow 0.16s ease;
        }

        .cnx-card-tile:hover {
          transform: translateY(-1px);
          box-shadow: 0 10px 24px rgba(43, 20, 7, 0.07);
        }

        .cnx-pill-tag {
          font-size: 10px;
          font-weight: 800;
          padding: 3px 8px;
          border-radius: 999px;
          background: #faf2e4;
          color: #4b230c;
          border: 1px solid #dec8a8;
        }

        .cnx-btn-sm {
          border: 1px solid #d9c09f;
          background: #fffdf9;
          color: #3d1c09;
          border-radius: 11px;
          padding: 9px 13px;
          font-size: 12.5px;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
        }

        .cnx-btn-sm:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .cnx-btn-sm.solid {
          background: #3d1c09;
          border-color: #3d1c09;
          color: #fff8ec;
        }

        .cnx-btn-sm.danger {
          border-color: #e8b4b4;
          background: #fff7f7;
          color: #8b1e1e;
        }

        .cnx-alert {
          padding: 11px 14px;
          border-radius: 13px;
          font-size: 12.5px;
          font-weight: 800;
          display: flex;
          align-items: center;
          gap: 8px;
          animation: cnxToastEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .cnx-alert.success {
          background: #faf2e4;
          border: 1px solid #d4b68d;
          color: #2b1407;
        }

        .cnx-alert.error {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #8b1e1e;
        }

        @media (max-width: 640px) {
          .cnx-exotic-page {
            max-width: 100%;
            min-height: 100dvh;
            border-radius: 0;
            border: none;
            box-shadow: none;
            padding: 18px 16px 42px;
            justify-content: flex-start;
            gap: 16px;
          }
          .cnx-fan-stage {
            height: 224px;
          }
          .cnx-card-art {
            width: 242px;
            height: 152px;
            padding: 13px 15px;
            border-radius: 18px;
          }
          .cnx-fan-slot.pos-0 {
            transform: translateX(-56px) translateY(6px) rotate(-10deg) scale(0.88);
          }
          .cnx-fan-slot.pos-1 {
            transform: translateX(0px) translateY(0px) rotate(0deg) scale(1);
          }
          .cnx-fan-slot.pos-2 {
            transform: translateX(56px) translateY(6px) rotate(10deg) scale(0.88);
          }
          .cnx-emv-chip {
            width: 32px;
            height: 24px;
          }
          .cnx-card-pan {
            font-size: 11.5px;
            letter-spacing: 1.7px;
          }
          .cnx-preview-heading {
            font-size: 23px;
          }
          .cnx-perk-icon {
            width: 36px;
            height: 36px;
            border-radius: 11px;
          }
          .cnx-bottom-cta-group {
            margin-top: 32px;
            padding-top: 12px;
            padding-bottom: 24px;
          }
          .cnx-choice-grid {
            grid-template-columns: 1fr;
          }
          .cnx-preset-strip {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .cnx-confirm-top {
            flex-direction: column-reverse;
            align-items: center;
            text-align: center;
          }
          .cnx-confirm-top > div:first-child {
            width: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
          }
          .cnx-back-btn {
            align-self: flex-start;
          }
          .cnx-tabs {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 5px;
          }
          .cnx-tab {
            padding: 9px 6px;
            font-size: 11.5px;
          }
        }
      `}</style>

      {notice && (
        <div key={notice.text} className={`cnx-alert ${notice.type}`}>
          {notice.type === "error" ? (
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
          ) : (
            <Check size={15} style={{ flexShrink: 0 }} />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* STEP 1: 3-CARD FANNED DISPLAY */}
      {step === "preview" && (
        <div className="cnx-step-anim">
          <div
            className="cnx-fan-stage"
            onClick={handleFanStageClick}
            role="button"
            tabIndex={0}
            aria-label="Tap to spin and cycle cards"
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleFanStageClick();
              }
            }}
          >
            {fanDeck.map((card, idx) => {
              const relPos = (idx - activeCardIndex + fanDeck.length) % fanDeck.length;
              const slotClass =
                relPos === 0 ? "pos-1" : relPos === 1 ? "pos-2" : "pos-0";
              const themeClass =
                idx === 0
                  ? "theme-espresso"
                  : idx === 1
                  ? "theme-bronze"
                  : "theme-obsidian";

              return (
                <div key={card.id} className={`cnx-fan-slot ${slotClass}`}>
                  <div
                    className={`cnx-card-art ${themeClass}`}
                    style={{
                      transform: relPos === 0 ? `rotateY(${spinDeg}deg)` : "none"
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center"
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <div className="cnx-emv-chip">
                          <span />
                          <span />
                          <span />
                          <span />
                        </div>
                        <strong
                          style={{
                            fontSize: "14px",
                            fontWeight: 900,
                            color: "#f8dfb0"
                          }}
                        >
                          cardNEXT
                        </strong>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        {card.balanceUsd !== null && (
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 900,
                              background: "rgba(0,0,0,0.34)",
                              padding: "2px 7px",
                              borderRadius: "7px"
                            }}
                          >
                            ${Number(card.balanceUsd || 0).toFixed(2)}
                          </span>
                        )}
                        <Wifi size={17} style={{ color: "#f4c77b" }} />
                      </div>
                    </div>

                    <div>
                      <div className="cnx-card-pan">{card.pan}</div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-end"
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontSize: "9px",
                              opacity: 0.78,
                              textTransform: "uppercase"
                            }}
                          >
                            {card.sub}
                          </div>
                          <div
                            style={{
                              fontSize: "11px",
                              fontWeight: 800,
                              letterSpacing: "0.6px"
                            }}
                          >
                            {card.holder}
                          </div>
                        </div>

                        {card.hasBrand && (
                          <div style={{ textAlign: "right", lineHeight: 1.05 }}>
                            {card.brand === "MASTERCARD" ? (
                              <div className="cnx-mc-circles" aria-hidden="true">
                                <span />
                                <span />
                              </div>
                            ) : (
                              <strong style={{ fontSize: "14px", fontStyle: "italic" }}>
                                VISA
                              </strong>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <h1 className="cnx-preview-heading">
              {!isGuest && cards.length > 0 ? "Your USD cards" : "Get a virtual USD card"}
            </h1>

            <div className="cnx-perk-list">
              {PREVIEW_PERKS.map((perk) => {
                const IconComp = perk.icon;
                return (
                  <div key={perk.id} className="cnx-perk-item">
                    <span className="cnx-perk-icon">
                      <IconComp size={20} strokeWidth={2.2} />
                    </span>
                    <div>
                      <div>{perk.text}</div>
                      {perk.badges && (
                        <div className="cnx-chip-row">
                          {perk.badges.map((b) => (
                            <span key={b} className="cnx-store-chip">
                              {b}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="cnx-bottom-cta-group">
            <button
              type="button"
              className="cnx-primary-cta"
              onClick={handleStartSetup}
            >
              <span>
                {!isGuest && cards.length > 0 ? "Manage your card" : "Set up your card"}
              </span>
              <ArrowRight size={20} />
            </button>

            {!isGuest && (
              <button
                type="button"
                className="cnx-text-link"
                onClick={() => setStep("workspace")}
              >
                Go to USD Cards, Stablecoins & Payouts
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: CREATE USD CARD STUDIO (NO BACK BUTTON) */}
      {step === "setup" && (
        <form
          className="cnx-studio-shell cnx-step-anim"
          onSubmit={handleProceedToConfirm}
          noValidate
        >
          <div className="cnx-studio-topbar">
            <div>
              <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 900, color: "#2b1407" }}>
                Create your USD card
              </h2>
              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#7a4926" }}>
                Min. initial funding $3.00 · {pricing.feeFormula} fee
              </p>
            </div>
            <span className="cnx-pill-tag">{cardCurrency}</span>
          </div>

          {/* Live Card Pass */}
          <div
            className={`cnx-mini-pass ${
              pricing.isLite && effectiveBrand === "MASTERCARD" ? "lite-mc" : ""
            }`}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <strong style={{ fontSize: "14px", fontWeight: 900, color: "#f8dfb0" }}>
                  cardNEXT
                </strong>
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 800,
                    padding: "2px 8px",
                    borderRadius: "999px",
                    background: "rgba(255,248,236,0.14)",
                    color: "#f8dfb0"
                  }}
                >
                  {pricing.shortLabel}
                </span>
              </div>
              <span style={{ fontSize: "15px", fontWeight: 900, color: "#fff8ec" }}>
                ${parsedStartingUsd.toFixed(2)}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                marginTop: "14px"
              }}
            >
              <div>
                <div style={{ fontSize: "10px", color: "#f4c77b", fontWeight: 700 }}>
                  {previewCardTitle}
                </div>
                <div
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 800,
                    letterSpacing: "0.7px",
                    marginTop: "2px"
                  }}
                >
                  {previewCardholder}
                </div>
              </div>

              {pricing.hasBrandSelector && (
                <div style={{ textAlign: "right" }}>
                  {effectiveBrand === "MASTERCARD" ? (
                    <div className="cnx-mc-circles" aria-hidden="true">
                      <span />
                      <span />
                    </div>
                  ) : (
                    <strong style={{ fontSize: "14px", fontStyle: "italic", color: "#fff8ec" }}>
                      VISA
                    </strong>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 3-Step Switcher */}
          <div className="cnx-stepper-pill" role="tablist" aria-label="Card setup steps">
            <button
              type="button"
              role="tab"
              aria-selected={setupTab === "type"}
              className={`cnx-stepper-btn ${setupTab === "type" ? "active" : ""}`}
              onClick={() => {
                clearAutoAdvance();
                setSetupTab("type");
              }}
            >
              1. Card Type
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupTab === "balance"}
              className={`cnx-stepper-btn ${setupTab === "balance" ? "active" : ""}`}
              onClick={() => {
                clearAutoAdvance();
                setSetupTab("balance");
              }}
            >
              2. Funding
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupTab === "holder"}
              className={`cnx-stepper-btn ${setupTab === "holder" ? "active" : ""}`}
              onClick={() => {
                clearAutoAdvance();
                setSetupTab("holder");
              }}
            >
              3. Cardholder
            </button>
          </div>

          {/* TAB 1: CARD TYPE (+ BRAND ONLY FOR NON-RELOADABLE LITE) */}
          {setupTab === "type" && (
            <div className="cnx-panel-card">
              <div>
                <label className="cnx-label">Card Type</label>
                <div className="cnx-choice-grid">
                  <button
                    type="button"
                    className={`cnx-choice-tile ${
                      cardType === "RELOADABLE" ? "active" : ""
                    }`}
                    onClick={() => handleSelectCardType("RELOADABLE")}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span
                        style={{
                          fontSize: "13px",
                          fontWeight: 850,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px"
                        }}
                      >
                        <Repeat size={14} />
                        <span>Reloadable</span>
                      </span>
                      <strong style={{ fontSize: "11px", color: "#6f3915" }}>$2.50 + 1.5%</strong>
                    </div>
                    <span style={{ fontSize: "11px", color: "#7a4926", lineHeight: 1.35 }}>
                      Fund multiple times for recurring spend
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`cnx-choice-tile ${
                      cardType === "NON_RELOADABLE" ? "active" : ""
                    }`}
                    onClick={() => handleSelectCardType("NON_RELOADABLE")}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span
                        style={{
                          fontSize: "13px",
                          fontWeight: 850,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px"
                        }}
                      >
                        <Zap size={14} />
                        <span>Non-Reloadable (LITE)</span>
                      </span>
                      <strong style={{ fontSize: "11px", color: "#6f3915" }}>$2.00 + 2%</strong>
                    </div>
                    <span style={{ fontSize: "11px", color: "#7a4926", lineHeight: 1.35 }}>
                      One-time balance · Cannot be funded again
                    </span>
                  </button>
                </div>
              </div>

              {pricing.hasBrandSelector && (
                <div>
                  <label className="cnx-label">Card Brand (LITE)</label>
                  <div className="cnx-choice-grid">
                    <button
                      type="button"
                      className={`cnx-choice-tile ${cardBrand === "VISA" ? "active" : ""}`}
                      onClick={() => handleSelectLiteBrand("VISA")}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "14px", fontStyle: "italic" }}>VISA</strong>
                        <span className="cnx-pill-tag">USD Virtual</span>
                      </div>
                      <span style={{ fontSize: "11px", color: "#7a4926" }}>
                        Visa USD virtual card
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`cnx-choice-tile ${
                        cardBrand === "MASTERCARD" ? "active" : ""
                      }`}
                      onClick={() => handleSelectLiteBrand("MASTERCARD")}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "13.5px" }}>Mastercard</strong>
                        <span className="cnx-mc-circles" aria-hidden="true">
                          <span />
                          <span />
                        </span>
                      </div>
                      <span style={{ fontSize: "11px", color: "#7a4926" }}>
                        Mastercard USD virtual card
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: INITIAL FUNDING AMOUNT */}
          {setupTab === "balance" && (
            <div className="cnx-panel-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label className="cnx-label" style={{ marginBottom: 0 }}>
                  Initial Funding Amount (USD)
                </label>
                <span style={{ fontSize: "11.5px", fontWeight: 750, color: "#7a4926" }}>
                  Fee ({pricing.feeFormula}): ${pricing.feeUsd.toFixed(2)}
                </span>
              </div>

              <div className="cnx-preset-strip">
                {AMOUNT_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className={`cnx-preset-pill ${
                      Number(startingBalanceUsd) === amt ? "active" : ""
                    }`}
                    onClick={() => handleSelectFundingPreset(amt)}
                  >
                    ${amt}
                  </button>
                ))}
              </div>

              <div>
                <label className="cnx-label">Custom USD Amount (Min. $3.00)</label>
                <input
                  type="number"
                  min="3"
                  step="0.01"
                  className={`cnx-input ${fieldErrors.balance ? "has-error" : ""}`}
                  value={startingBalanceUsd}
                  onChange={(e) => handleCustomFundingChange(e.target.value)}
                  placeholder="3.00"
                />
                {fieldErrors.balance && (
                  <div className="cnx-field-error">
                    <AlertCircle size={13} style={{ flexShrink: 0, marginTop: "1px" }} />
                    <span>{fieldErrors.balance}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CARD LABEL & CARDHOLDER FULL NAME */}
          {setupTab === "holder" && (
            <div className="cnx-panel-card">
              <div className="cnx-importance-box">
                <Info size={16} style={{ flexShrink: 0, marginTop: "1px", color: "#6f3915" }} />
                <div>
                  <strong>Why Cardholder Name matters:</strong> Use your real first and last name. Global merchants and billing checks verify this name, and it cannot be edited after the card is created.
                </div>
              </div>

              <div>
                <label className="cnx-label">Card Label</label>
                <input
                  type="text"
                  className={`cnx-input ${fieldErrors.label ? "has-error" : ""}`}
                  value={cardLabel}
                  onChange={(e) => {
                    setCardLabel(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, label: "" }));
                  }}
                  placeholder="Subscriptions & AI"
                />
                {fieldErrors.label && (
                  <div className="cnx-field-error">
                    <AlertCircle size={13} style={{ flexShrink: 0, marginTop: "1px" }} />
                    <span>{fieldErrors.label}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="cnx-label">Cardholder Full Name (Required)</label>
                <input
                  type="text"
                  className={`cnx-input ${fieldErrors.holder ? "has-error" : ""}`}
                  value={cardholderInput}
                  onChange={(e) => {
                    setCardholderInput(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, holder: "" }));
                  }}
                  placeholder="Tunde Adeyemi"
                />
                {fieldErrors.holder && (
                  <div className="cnx-field-error">
                    <AlertCircle size={13} style={{ flexShrink: 0, marginTop: "1px" }} />
                    <span>{fieldErrors.holder}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Live Cost Summary Bar */}
          <div className="cnx-total-bar">
            <div>
              <div style={{ fontSize: "12.5px", fontWeight: 850, color: "#2b1407" }}>
                Total Debit: ${pricing.totalUsd.toFixed(2)} (${parsedStartingUsd.toFixed(2)} + ${pricing.feeUsd.toFixed(2)} fee)
              </div>
              <div style={{ fontSize: "11px", color: "#7a4926" }}>
                Rate: NGN {Number(usdToNgn || DEFAULT_USD_TO_NGN).toLocaleString()} / $1
              </div>
            </div>
            <div style={{ fontSize: "15.5px", fontWeight: 900, color: "#3d1c09" }}>
              {formatNgnAmount(totalPayNgn, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <button type="submit" className="cnx-primary-cta" disabled={busy}>
            <span>Review & Pay</span>
            <ArrowRight size={20} />
          </button>
        </form>
      )}

      {/* STEP 2B: CONFIRM AND PAY */}
      {step === "confirm" && (
        <div className="cnx-confirm-wrap cnx-step-anim">
          <div className="cnx-confirm-top">
            <div>
              <button
                type="button"
                className="cnx-back-btn"
                onClick={() => setStep("setup")}
                aria-label="Back to card setup"
              >
                <ChevronLeft size={19} />
              </button>

              <h2 className="cnx-confirm-title">
                Confirm
                <br />
                and pay
              </h2>

              <div className="cnx-pay-sub">You pay</div>
              <div className="cnx-pay-ngn">
                {formatNgnAmount(totalPayNgn, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="cnx-pay-sub">
                ${pricing.totalUsd.toFixed(2)} in total
                <br />
                at NGN {Number(usdToNgn || DEFAULT_USD_TO_NGN).toLocaleString()} per $1
              </div>
            </div>

            <div className="cnx-cart-stage" aria-hidden="true">
              <div className="cnx-cart-badge b1">N</div>
              <div className="cnx-cart-badge b2">AWS</div>
              <div className="cnx-cart-badge b3">✦</div>

              <div className="cnx-cart-mini-card">
                <span style={{ fontSize: "9px", fontWeight: 900, color: "#f8dfb0" }}>
                  cardNEXT
                </span>
                <span style={{ fontSize: "8px", letterSpacing: "0.8px", opacity: 0.9 }}>
                  {previewCardholder.split(" ")[0]}
                </span>
              </div>

              <div className="cnx-cart-shell">
                <div className="cnx-cart-handle" />
                <div className="cnx-cart-grid-lines">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <ShoppingCart
                  size={15}
                  style={{ color: "#4b230c", alignSelf: "flex-end", opacity: 0.7 }}
                />
                <div className="cnx-cart-wheels">
                  <span />
                  <span />
                </div>
              </div>
            </div>
          </div>

          <div className="cnx-summary-rows">
            <div className="cnx-summary-row">
              <div className="cnx-summary-left">
                <span className="cnx-summary-icon">
                  <CreditCard size={17} />
                </span>
                <div>
                  <div className="cnx-summary-label">Card type</div>
                  <div className="cnx-summary-hint">
                    {pricing.label}
                    {pricing.hasBrandSelector ? ` · ${effectiveBrand}` : ""}
                  </div>
                </div>
              </div>
              <div className="cnx-summary-val">
                ${pricing.feeUsd.toFixed(2)} ({pricing.feeFormula})
              </div>
            </div>

            <div className="cnx-summary-row">
              <div className="cnx-summary-left">
                <span className="cnx-summary-icon">
                  <Coins size={17} />
                </span>
                <div>
                  <div className="cnx-summary-label">Initial card funding</div>
                  <div className="cnx-summary-hint">{pricing.note}</div>
                </div>
              </div>
              <div className="cnx-summary-val">${parsedStartingUsd.toFixed(2)}</div>
            </div>

            <div className="cnx-summary-row">
              <div className="cnx-summary-left">
                <span className="cnx-summary-icon">
                  <User size={17} />
                </span>
                <div>
                  <div className="cnx-summary-label">Cardholder full name</div>
                </div>
              </div>
              <div className="cnx-summary-val">{previewCardholder}</div>
            </div>

            <div className="cnx-summary-row">
              <div className="cnx-summary-left">
                <span className="cnx-summary-icon">
                  <WalletIcon size={17} />
                </span>
                <div>
                  <div className="cnx-summary-label">Paid from</div>
                </div>
              </div>
              <div className="cnx-summary-val">cardNEXT wallet</div>
            </div>
          </div>

          <div className="cnx-non-refundable">
            <Lock size={13} />
            <span>The creation fee is not refundable.</span>
          </div>

          <div
            ref={slideTrackRef}
            className="cnx-slide-track"
            role="button"
            tabIndex={0}
            aria-label="Slide or press Enter to pay and create card"
            onClick={() => {
              if (!busy) {
                measureSlideRange();
                setSlideProgress(1);
                handleCreateCard();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (!busy) {
                  measureSlideRange();
                  setSlideProgress(1);
                  handleCreateCard();
                }
              }
            }}
          >
            <div
              className="cnx-slide-fill"
              style={{
                width: `${Math.min(100, Math.round(slideProgress * 100))}%`,
                transition: isDraggingThumb
                  ? "none"
                  : "width 0.28s cubic-bezier(0.22, 1, 0.36, 1)"
              }}
            />
            <button
              type="button"
              className={`cnx-slide-thumb ${isDraggingThumb ? "" : "snapping"}`}
              disabled={busy}
              onPointerDown={handleSlidePointerDown}
              onClick={(e) => e.stopPropagation()}
              style={{
                transform: `translate3d(${Math.round(
                  slideProgress * maxThumbOffset
                )}px, 0, 0)`
              }}
              aria-label="Drag handle to pay"
            >
              <ArrowRight size={19} strokeWidth={2.4} />
            </button>
            <span
              className="cnx-slide-label"
              style={{ opacity: slideProgress > 0.72 ? 0.35 : 1 }}
            >
              {busy ? "Creating card..." : "Slide to pay"}
            </span>
          </div>
        </div>
      )}

      {/* STEP 3: WORKSPACE (USD CARDS, STABLECOINS & PAYOUTS) */}
      {step === "workspace" && (
        <div className="cnx-step-anim">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              background: "#faf2e4",
              border: "1px solid #e3cfb2",
              borderRadius: "15px",
              padding: "11px 14px",
              fontSize: "12.5px",
              color: "#2b1407",
              gap: "8px"
            }}
          >
            <span style={{ color: "#4b230c", fontWeight: 700 }}>
              Balance: <strong>{formatNgnAmount(walletBalanceNgn, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </span>
            <button
              type="button"
              className="cnx-text-link"
              style={{ padding: 0 }}
              onClick={() => setStep("preview")}
            >
              Card display
            </button>
          </div>

          <div className="cnx-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeService === "cards"}
              className={`cnx-tab ${activeService === "cards" ? "active" : ""}`}
              onClick={() => setActiveService("cards")}
            >
              <CreditCard size={17} />
              <span>USD Cards</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeService === "stablecoins"}
              className={`cnx-tab ${activeService === "stablecoins" ? "active" : ""}`}
              onClick={() => setActiveService("stablecoins")}
            >
              <Coins size={17} />
              <span>Stablecoins</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeService === "remittance"}
              className={`cnx-tab ${activeService === "remittance" ? "active" : ""}`}
              onClick={() => setActiveService("remittance")}
            >
              <Globe size={17} />
              <span>Payouts</span>
            </button>
          </div>

          {activeService === "cards" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <button
                type="button"
                className="cnx-btn-sm solid"
                style={{ alignSelf: "flex-start" }}
                onClick={() => {
                  clearAutoAdvance();
                  setFieldErrors({});
                  setSetupTab("type");
                  setStep("setup");
                }}
              >
                <Plus size={16} />
                <span>Create USD Card</span>
              </button>

              {loadingCards ? (
                <p style={{ fontSize: "12.5px", color: "#7a4926", margin: 0 }}>
                  Loading cards...
                </p>
              ) : cards.length === 0 ? (
                <div className="cnx-panel-card">
                  <p style={{ margin: 0, fontSize: "13px", color: "#4b230c" }}>
                    No USD card yet. Tap <strong>Create USD Card</strong> above.
                  </p>
                </div>
              ) : (
                cards.map((card, idx) => {
                  const isFrozen = String(card.status).toUpperCase() === "FROZEN";
                  const isReloadable = resolveCardReloadable(card);
                  const brandName = isReloadable ? "VISA" : resolveCardBrand(card);
                  return (
                    <div
                      key={card.recordId || card.id}
                      className="cnx-card-tile"
                      onClick={() => {
                        setActiveCardIndex(idx % Math.max(1, fanDeck.length));
                        setSpinDeg((prev) => prev + 360);
                        setStep("preview");
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "8px"
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: "14.5px", fontWeight: 850, color: "#2b1407" }}>
                            {card.label || "CardNEXT USD Card"}
                          </strong>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                              flexWrap: "wrap",
                              marginTop: "3px"
                            }}
                          >
                            <span style={{ fontSize: "11.5px", color: "#7a4926" }}>
                              •••• {card.last4}
                              {!isReloadable ? ` · ${brandName}` : ""}
                            </span>
                            <span className="cnx-pill-tag">
                              {isReloadable ? "Reloadable" : "Non-Reloadable (LITE)"}
                            </span>
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: "10.5px",
                            fontWeight: 800,
                            padding: "4px 9px",
                            borderRadius: "999px",
                            background: isFrozen ? "#f7e7cf" : "#faf2e4",
                            color: "#4b230c",
                            border: "1px solid #dec8a8"
                          }}
                        >
                          {isFrozen ? "LOCKED" : "ACTIVE"}
                        </span>
                      </div>

                      <div style={{ fontSize: "22px", fontWeight: 900, color: "#3d1c09" }}>
                        ${Number(card.balanceUsd || 0).toFixed(2)}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: "8px",
                          flexWrap: "wrap",
                          alignItems: "center"
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isReloadable ? (
                          <>
                            <input
                              type="number"
                              min="1"
                              step="0.01"
                              placeholder="USD amount"
                              className="cnx-input"
                              style={{ flex: 1, minWidth: "100px" }}
                              value={fundInputs[card.id] || ""}
                              onChange={(e) =>
                                setFundInputs((prev) => ({
                                  ...prev,
                                  [card.id]: e.target.value
                                }))
                              }
                            />
                            <button
                              type="button"
                              className="cnx-btn-sm solid"
                              disabled={busy || isFrozen}
                              onClick={() => handleFundCard(card)}
                            >
                              Fund
                            </button>
                          </>
                        ) : (
                          <span
                            style={{
                              fontSize: "11.5px",
                              fontWeight: 700,
                              color: "#7a4926",
                              flex: 1
                            }}
                          >
                            One-time balance · Cannot be funded again
                          </span>
                        )}

                        <button
                          type="button"
                          className="cnx-btn-sm"
                          disabled={busy}
                          onClick={() => handleToggleFreeze(card)}
                        >
                          {isFrozen ? (
                            <>
                              <Unlock size={15} /> <span>Unlock</span>
                            </>
                          ) : (
                            <>
                              <Lock size={15} /> <span>Lock</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="cnx-btn-sm danger"
                          disabled={busy}
                          onClick={() => handleDeleteCard(card)}
                          aria-label={`Delete card ${card.label || card.last4}`}
                        >
                          <Trash2 size={15} />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeService === "stablecoins" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className="cnx-panel-card">
                <strong style={{ fontSize: "14px", fontWeight: 850, color: "#2b1407" }}>
                  Receive Stablecoins
                </strong>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <div>
                    <label className="cnx-label">Coin</label>
                    <select
                      className="cnx-input"
                      value={coinAsset}
                      onChange={(e) => setCoinAsset(e.target.value)}
                    >
                      <option value="USDT">USDT</option>
                      <option value="USDC">USDC</option>
                    </select>
                  </div>
                  <div>
                    <label className="cnx-label">Network</label>
                    <select
                      className="cnx-input"
                      value={coinNetwork}
                      onChange={(e) => setCoinNetwork(e.target.value)}
                    >
                      <option value="TRC20">TRC20</option>
                      <option value="ERC20">ERC20</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  className="cnx-btn-sm solid"
                  disabled={busy}
                  onClick={handleGenerateAddress}
                >
                  Get Deposit Address
                </button>

                {depositAddress && (
                  <div
                    style={{
                      background: "#faf2e4",
                      border: "1px solid #d9c09f",
                      borderRadius: "12px",
                      padding: "10px 12px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px"
                    }}
                  >
                    <code
                      style={{
                        fontSize: "11.5px",
                        wordBreak: "break-all",
                        color: "#2b1407"
                      }}
                    >
                      {depositAddress}
                    </code>
                    <button
                      type="button"
                      className="cnx-btn-sm"
                      onClick={copyDepositAddress}
                    >
                      {copiedAddr ? <Check size={15} /> : <Copy size={15} />}
                      <span>{copiedAddr ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                )}
              </div>

              <form className="cnx-panel-card" onSubmit={handleSendCoin}>
                <strong style={{ fontSize: "14px", fontWeight: 850, color: "#2b1407" }}>
                  Send {coinAsset}
                </strong>
                <div>
                  <label className="cnx-label">Wallet Address</label>
                  <input
                    type="text"
                    className="cnx-input"
                    placeholder="Paste recipient wallet address"
                    value={sendAddress}
                    onChange={(e) => setSendAddress(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="cnx-label">Amount ({coinAsset})</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    className="cnx-input"
                    placeholder="0.00"
                    value={sendAmount}
                    onChange={(e) => setSendAmount(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" className="cnx-primary-cta" disabled={busy}>
                  <span>Send {coinAsset}</span>
                  <Send size={17} />
                </button>
              </form>
            </div>
          )}

          {activeService === "remittance" && (
            <form className="cnx-panel-card" onSubmit={handleSendRemittance}>
              <strong style={{ fontSize: "14px", fontWeight: 850, color: "#2b1407" }}>
                Global Payouts
              </strong>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div>
                  <label className="cnx-label">Country</label>
                  <select
                    className="cnx-input"
                    value={remitCountry}
                    onChange={(e) => setRemitCountry(e.target.value)}
                  >
                    <option value="United Kingdom">United Kingdom</option>
                    <option value="United States">United States</option>
                    <option value="Eurozone">Eurozone</option>
                    <option value="Kenya">Kenya</option>
                  </select>
                </div>
                <div>
                  <label className="cnx-label">Method</label>
                  <select
                    className="cnx-input"
                    value={remitMethod}
                    onChange={(e) => setRemitMethod(e.target.value)}
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Mobile Money">Mobile Money</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="cnx-label">Amount (USD)</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    className="cnx-input"
                    placeholder="100.00"
                    value={remitAmountUsd}
                    onChange={(e) => setRemitAmountUsd(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="cnx-btn-sm"
                    disabled={busy}
                    onClick={handleQuote}
                  >
                    Quote
                  </button>
                </div>
              </div>

              {remitQuote && (
                <div
                  style={{
                    background: "#faf2e4",
                    border: "1px solid #d9c09f",
                    borderRadius: "12px",
                    padding: "10px 12px",
                    fontSize: "12.5px",
                    color: "#2b1407"
                  }}
                >
                  <div>
                    Gets:{" "}
                    <strong>
                      {remitQuote.payoutAmount} {remitQuote.payoutCurrency}
                    </strong>{" "}
                    (Fee: ${remitQuote.feeUsd})
                  </div>
                  <div>
                    Debit:{" "}
                    <strong>{formatNgnAmount(remitQuote.debitNgn, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                  </div>
                </div>
              )}

              <div>
                <label className="cnx-label">Recipient Name</label>
                <input
                  type="text"
                  className="cnx-input"
                  placeholder="Recipient full name"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="cnx-label">Account / IBAN / Phone</label>
                <input
                  type="text"
                  className="cnx-input"
                  placeholder="IBAN, routing/account, or mobile number"
                  value={recipientAccount}
                  onChange={(e) => setRecipientAccount(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="cnx-primary-cta" disabled={busy}>
                <span>Send Payout</span>
                <Send size={17} />
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}