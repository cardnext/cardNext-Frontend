// Wallet.jsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Plus,
  Check,
  Copy,
  ArrowDownLeft,
  ArrowUpRight,
  Send,
  RefreshCcw,
  Search,
  ChevronDown,
  Activity,
  Sparkles,
  Coins,
  Eye,
  EyeOff,
  FileText,
  UserCheck,
  ShieldAlert,
  X,
  Download,
  CheckCircle2,
  CreditCard,
  Globe,
  Wallet as WalletIcon,
  Lock,
  Unlock,
  ArrowRight
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000";
const DEFAULT_USD_TO_NGN = 1355;

const buildCurrencies = (usdToNgn = DEFAULT_USD_TO_NGN) => ({
  NGN: {
    symbol: "₦",
    rate: Number(usdToNgn) > 100 ? Number(usdToNgn) : DEFAULT_USD_TO_NGN,
    label: "NGN (₦)",
    name: "Nigerian Naira"
  },
  USD: { symbol: "$", rate: 1, label: "USD ($)", name: "US Dollar" },
  EUR: { symbol: "€", rate: 0.92, label: "EUR (€)", name: "Euro" },
  GBP: { symbol: "£", rate: 0.79, label: "GBP (£)", name: "British Pound" }
});

const WALLET_CACHE_KEY = "cardnext_wallet_cache";
const WALLET_UPDATED_EVENT = "cardnext:wallet-updated";

const EMPTY_BALANCE_DATA = {
  walletBalance: 0,
  netWorthUSD: 0,
  usdToNgnRate: DEFAULT_USD_TO_NGN,
  liquidity: "₦0.00",
  accountNumber: null,
  accountName: ""
};

const ZIIROPAY_SERVICES = [
  {
    id: "cards",
    title: "Virtual USD Cards",
    tag: "CARDS",
    description: "Issue cards, fund in USD, and freeze or unfreeze.",
    cta: "Cards",
    icon: CreditCard
  },
  {
    id: "stablecoins",
    title: "Stablecoins",
    tag: "COINS",
    description: "Get deposit addresses and send USDT or USDC.",
    cta: "Coins",
    icon: WalletIcon
  },
  {
    id: "remittance",
    title: "Global Payouts",
    tag: "FX PAYOUT",
    description: "Check FX quotes and send international transfers.",
    cta: "Payouts",
    icon: Globe
  }
];

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getTxKey(tx, idx) {
  return String(tx?.id ?? tx?.reference ?? `tx-${idx}`);
}

function formatTxLabel(tx) {
  const rawType = String(tx?.type || "transaction").toLowerCase();
  if (rawType === "bill_payment") {
    let meta = tx?.metadata;
    if (typeof meta === "string") {
      try {
        meta = JSON.parse(meta);
      } catch {
        meta = {};
      }
    }
    const provider = meta?.provider ? String(meta.provider).toUpperCase() : "";
    const service = meta?.serviceType
      ? String(meta.serviceType).replace(/_/g, " ").toUpperCase()
      : "BILL PAYMENT";
    return provider ? `${provider} · ${service}` : service;
  }
  return rawType.replace(/_/g, " ").toUpperCase();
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
  const legacyId = localStorage.getItem("userId");
  return legacyId ? String(legacyId) : "";
}

export default function WalletPage({
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth
}) {
  const isGuest = Boolean(isGuestPreview || !currentUser);
  const resolvedUserId = isGuest ? "" : readStoredUserId(currentUser);
  const [userId, setUserId] = useState(() =>
    isGuestPreview || !currentUser ? "" : readStoredUserId(currentUser)
  );

  const [usdToNgnRate, setUsdToNgnRate] = useState(DEFAULT_USD_TO_NGN);
  const fxRateRef = useRef(DEFAULT_USD_TO_NGN);
  fxRateRef.current = usdToNgnRate;
  const currencies = buildCurrencies(usdToNgnRate);

  const triggerAuthPrompt = useCallback(
    (actionLabel = "wallet actions") => {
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

  const [balanceData, setBalanceData] = useState(() => {
    if (isGuestPreview || !currentUser) return EMPTY_BALANCE_DATA;
    try {
      const cached = localStorage.getItem(WALLET_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        return parsed.balanceData || EMPTY_BALANCE_DATA;
      }
    } catch {}
    return EMPTY_BALANCE_DATA;
  });

  const [transactions, setTransactions] = useState(() => {
    if (isGuestPreview || !currentUser) return [];
    try {
      const cached = localStorage.getItem(WALLET_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        return Array.isArray(parsed.transactions) ? parsed.transactions : [];
      }
    } catch {}
    return [];
  });

  const [provisioningAccount, setProvisioningAccount] = useState(false);
  const [isBalanceHidden, setIsBalanceHidden] = useState(() => {
    try {
      return localStorage.getItem("cardnext_balance_hidden") === "true";
    } catch {
      return false;
    }
  });

  const [animatingDrop, setAnimatingDrop] = useState(false);
  const [latestCreditNotification, setLatestCreditNotification] = useState(null);
  const balanceDataRef = useRef(balanceData);
  balanceDataRef.current = balanceData;
  const previousBalanceRef = useRef(Number(balanceData.walletBalance || 0));
  const transactionsRef = useRef(transactions);
  transactionsRef.current = transactions;
  const provisioningRef = useRef(false);
  provisioningRef.current = provisioningAccount;

  const [currentCurrency, setCurrentCurrency] = useState("NGN");
  const [isCurrencyDropdownOpen, setIsCurrencyDropdownOpen] = useState(false);
  const currencyDropdownRef = useRef(null);

  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [isClosingTopUpModal, setIsClosingTopUpModal] = useState(false);
  const [copiedAcc, setCopiedAcc] = useState(false);

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [isClosingTransferModal, setIsClosingTransferModal] = useState(false);
  const [transferSuccessState, setTransferSuccessState] = useState(false);
  const [transferReceiptDetails, setTransferReceiptDetails] = useState(null);
  const [banks, setBanks] = useState([]);
  const [filteredBanks, setFilteredBanks] = useState([]);
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBank, setSelectedBank] = useState(null);
  const [isBankDropdownOpen, setIsBankDropdownOpen] = useState(false);
  const bankDropdownRef = useRef(null);

  const [transferForm, setTransferForm] = useState({
    accountNumber: "",
    amount: "",
    narration: ""
  });
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [verifyingName, setVerifyingName] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [transferSuccess, setTransferSuccess] = useState("");

  // ZiiroPay State
  const [activeZiiroService, setActiveZiiroService] = useState(null);
  const [ziiroCards, setZiiroCards] = useState([]);
  const [cardFundAmounts, setCardFundAmounts] = useState({});
  const [coinAsset, setCoinAsset] = useState("USDT");
  const [coinNetwork, setCoinNetwork] = useState("TRC20");
  const [coinDepositAddress, setCoinDepositAddress] = useState("");
  const [coinSendAddress, setCoinSendAddress] = useState("");
  const [coinSendAmount, setCoinSendAmount] = useState("");
  const [remitCountry, setRemitCountry] = useState("United Kingdom");
  const [remitMethod, setRemitMethod] = useState("Bank Transfer");
  const [remitAmountUsd, setRemitAmountUsd] = useState("");
  const [remitRecipientName, setRemitRecipientName] = useState("");
  const [remitRecipientAccount, setRemitRecipientAccount] = useState("");
  const [remitQuote, setRemitQuote] = useState(null);
  const [ziiroStatusNote, setZiiroStatusNote] = useState("");
  const [ziiroLoading, setZiiroLoading] = useState(false);

  const storageKeyBeneficiaries = `cardnext_saved_beneficiaries_${userId || "guest"}`;
  const [savedBeneficiaries, setSavedBeneficiaries] = useState(() => {
    if (isGuestPreview || !currentUser) return [];
    const activeId = readStoredUserId(currentUser);
    if (!activeId) return [];
    try {
      const cached =
        localStorage.getItem(`cardnext_saved_beneficiaries_${activeId}`) ||
        localStorage.getItem("cardnext_saved_beneficiaries");
      if (cached) {
        const parsed = JSON.parse(cached);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {}
    return [];
  });

  const [selectedReceiptTx, setSelectedReceiptTx] = useState(null);
  const [openSummaryKey, setOpenSummaryKey] = useState(null);
  const [downloadedInvoiceRef, setDownloadedInvoiceRef] = useState("");

  const [showTsqModal, setShowTsqModal] = useState(false);
  const [tsqRef, setTsqRef] = useState("");
  const [tsqResult, setTsqResult] = useState(null);
  const [checkingTsq, setCheckingTsq] = useState(false);

  const fetchLiveFxRate = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/wallet/fx-rate`);
      const data = await res.json();
      if (data?.success && Number(data.usdToNgn) > 100) {
        setUsdToNgnRate(Number(data.usdToNgn));
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchLiveFxRate();
    const timer = setInterval(fetchLiveFxRate, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [fetchLiveFxRate]);

  const broadcastWalletState = useCallback(
    (nextBalData, nextTxs, extraDetail = {}) => {
      if (isGuest) return;

      let existingCache = {};
      try {
        const raw = localStorage.getItem(WALLET_CACHE_KEY);
        if (raw) existingCache = JSON.parse(raw) || {};
      } catch {}

      const resolvedBal =
        nextBalData || existingCache.balanceData || balanceDataRef.current;
      const resolvedTxs = Array.isArray(nextTxs)
        ? nextTxs
        : Array.isArray(existingCache.transactions)
        ? existingCache.transactions
        : transactionsRef.current;

      const payloadToStore = {
        ...existingCache,
        balanceData: resolvedBal,
        transactions: resolvedTxs,
        updatedAt: Date.now()
      };

      try {
        localStorage.setItem(WALLET_CACHE_KEY, JSON.stringify(payloadToStore));
      } catch {}

      window.dispatchEvent(
        new CustomEvent(WALLET_UPDATED_EVENT, {
          detail: {
            balanceData: resolvedBal,
            transactions: resolvedTxs,
            walletBalance: Number(resolvedBal?.walletBalance || 0),
            ...extraDetail
          }
        })
      );
    },
    [isGuest]
  );

  const closeTopUpModalSleekly = useCallback(() => {
    setIsClosingTopUpModal(true);
    setTimeout(() => {
      setShowTopUpModal(false);
      setIsClosingTopUpModal(false);
    }, 280);
  }, []);

  const closeTransferModalSleekly = useCallback(() => {
    setIsClosingTransferModal(true);
    setTimeout(() => {
      setShowTransferModal(false);
      setIsClosingTransferModal(false);
      setTransferSuccessState(false);
      setTransferReceiptDetails(null);
      setTransferSuccess("");
      setTransferForm({ accountNumber: "", amount: "", narration: "" });
      setSelectedBank(null);
      setBeneficiaryName("");
      setTransferError("");
    }, 280);
  }, []);

  const triggerWaterDropAnimation = useCallback((amountAdded) => {
    setAnimatingDrop(true);
    setLatestCreditNotification(
      `+₦${Number(amountAdded).toLocaleString()} Received`
    );
    setTimeout(() => {
      setAnimatingDrop(false);
    }, 3200);
  }, []);

  const provisionVirtualAccountQuietly = useCallback(
    async (targetUserId, currentBal, currentTxs) => {
      if (isGuest || !targetUserId) return;
      setProvisioningAccount(true);
      try {
        const res = await fetch(`${API_BASE}/api/wallet/virtual-account`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: Number(targetUserId) })
        });
        const data = await res.json();
        if (data?.success) {
          const updatedBal = {
            ...currentBal,
            accountNumber: data.accountNumber,
            accountName: data.accountName
          };
          setBalanceData(updatedBal);
          broadcastWalletState(updatedBal, currentTxs);
        }
      } catch (err) {
        console.error("Virtual account error:", err);
      } finally {
        setProvisioningAccount(false);
      }
    },
    [broadcastWalletState, isGuest]
  );

  const fetchWalletData = useCallback(
    async (targetUserId, isInitial = false) => {
      if (isGuest) return;
      const activeId = targetUserId || readStoredUserId(currentUser) || userId;
      if (!activeId) return;

      try {
        try {
          await fetch(`${API_BASE}/api/wallet/sync-dva`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: Number(activeId) })
          });
        } catch {}

        const [balRes, txRes] = await Promise.all([
          fetch(`${API_BASE}/api/wallet/balance/${activeId}`),
          fetch(`${API_BASE}/api/wallet/transactions/${activeId}`)
        ]);
        const balData = await balRes.json();
        const txData = await txRes.json();

        if (balData?.success) {
          if (Number(balData.usdToNgnRate) > 100) {
            setUsdToNgnRate(Number(balData.usdToNgnRate));
          }

          const newBal = Number(balData.walletBalance || 0);
          const oldBal = Number(previousBalanceRef.current || 0);

          if (!isInitial && newBal > oldBal) {
            const diff = newBal - oldBal;
            triggerWaterDropAnimation(diff);
            closeTopUpModalSleekly();
          }

          previousBalanceRef.current = newBal;
          setBalanceData(balData);

          let newTransactions = transactionsRef.current;
          if (txData?.success && Array.isArray(txData.transactions)) {
            newTransactions = txData.transactions;
            setTransactions(newTransactions);
          }

          broadcastWalletState(balData, newTransactions);

          if (!balData.accountNumber && !provisioningRef.current) {
            provisionVirtualAccountQuietly(activeId, balData, newTransactions);
          }
        }
      } catch (err) {
        console.error("Error fetching wallet data:", err);
      }
    },
    [
      userId,
      currentUser,
      isGuest,
      triggerWaterDropAnimation,
      closeTopUpModalSleekly,
      broadcastWalletState,
      provisionVirtualAccountQuietly
    ]
  );

  const loadCachedOrFetchBanks = useCallback(async () => {
    try {
      const cachedBanks = localStorage.getItem("cardnext_banks_cache");
      if (cachedBanks) {
        const parsed = JSON.parse(cachedBanks);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setBanks(parsed);
          setFilteredBanks(parsed);
        }
      }
    } catch {}

    try {
      const res = await fetch(`${API_BASE}/api/wallet/banks`);
      const data = await res.json();
      if (data?.success) {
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
                ""
            }))
            .filter((b) => b.bankCode);

          setBanks(formatted);
          setFilteredBanks(formatted);
          try {
            localStorage.setItem("cardnext_banks_cache", JSON.stringify(formatted));
          } catch {}
        }
      }
    } catch (err) {
      console.error("Failed to load banks:", err);
    }
  }, []);

  const fetchZiiroCards = useCallback(
    async (targetUserId) => {
      if (isGuest || !targetUserId) return;
      try {
        const res = await fetch(
          `${API_BASE}/api/wallet/ziiropay/cards/${targetUserId}`
        );
        const data = await res.json();
        if (data?.success && Array.isArray(data.cards)) {
          setZiiroCards(data.cards);
        }
      } catch {}
    },
    [isGuest]
  );

  useEffect(() => {
    if (isGuest) {
      setUserId("");
      setBalanceData(EMPTY_BALANCE_DATA);
      setTransactions([]);
      setSavedBeneficiaries([]);
      setZiiroCards([]);
      previousBalanceRef.current = 0;
      setShowTopUpModal(false);
      setShowTransferModal(false);
      setShowTsqModal(false);
      setSelectedReceiptTx(null);
      setActiveZiiroService(null);
      return;
    }

    const activeUserId = resolvedUserId;
    setUserId(activeUserId);

    try {
      const cachedBen =
        localStorage.getItem(`cardnext_saved_beneficiaries_${activeUserId}`) ||
        localStorage.getItem("cardnext_saved_beneficiaries");
      if (cachedBen) {
        const parsedBen = JSON.parse(cachedBen);
        setSavedBeneficiaries(Array.isArray(parsedBen) ? parsedBen : []);
      }
    } catch {}

    fetchWalletData(activeUserId, true);
    loadCachedOrFetchBanks();
    fetchZiiroCards(activeUserId);

    const applyExternalWalletUpdate = (detail) => {
      const activeRate = fxRateRef.current;
      const nextBalObj =
        detail?.balanceData ||
        (typeof detail?.walletBalance === "number"
          ? {
              ...balanceDataRef.current,
              walletBalance: detail.walletBalance,
              netWorthUSD: detail.walletBalance / activeRate,
              liquidity: `₦${Number(detail.walletBalance).toLocaleString()}`
            }
          : null);

      if (nextBalObj && typeof nextBalObj.walletBalance !== "undefined") {
        const nextNumericBal = Number(nextBalObj.walletBalance || 0);
        const prevNumericBal = Number(previousBalanceRef.current || 0);
        if (nextNumericBal > prevNumericBal && prevNumericBal > 0) {
          triggerWaterDropAnimation(nextNumericBal - prevNumericBal);
          closeTopUpModalSleekly();
        }
        previousBalanceRef.current = nextNumericBal;
        setBalanceData((prev) => ({ ...prev, ...nextBalObj }));
      }

      if (Array.isArray(detail?.transactions)) {
        setTransactions(detail.transactions);
      }
    };

    const handleWalletUpdatedEvent = (event) => {
      applyExternalWalletUpdate(event?.detail || {});
      const latestId = readStoredUserId(currentUser);
      if (latestId) fetchWalletData(latestId, false);
    };

    const handleStorageEvent = (event) => {
      if (event.key === WALLET_CACHE_KEY && event.newValue) {
        try {
          applyExternalWalletUpdate(JSON.parse(event.newValue));
        } catch {}
      } else if (event.key === "userId" && event.newValue) {
        setUserId(event.newValue);
        fetchWalletData(event.newValue, true);
      }
    };

    const pollInterval = setInterval(() => {
      const currentActiveId = readStoredUserId(currentUser);
      if (!currentActiveId) return;
      setUserId(currentActiveId);
      fetchWalletData(currentActiveId, false);
    }, 6000);

    const handleFocus = () => {
      const currentActiveId = readStoredUserId(currentUser);
      if (!currentActiveId) return;
      setUserId(currentActiveId);
      fetchWalletData(currentActiveId, false);
    };

    window.addEventListener(WALLET_UPDATED_EVENT, handleWalletUpdatedEvent);
    window.addEventListener("storage", handleStorageEvent);
    window.addEventListener("focus", handleFocus);

    const handleClickOutside = (event) => {
      if (
        currencyDropdownRef.current &&
        !currencyDropdownRef.current.contains(event.target)
      ) {
        setIsCurrencyDropdownOpen(false);
      }
      if (
        bankDropdownRef.current &&
        !bankDropdownRef.current.contains(event.target)
      ) {
        setIsBankDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener(WALLET_UPDATED_EVENT, handleWalletUpdatedEvent);
      window.removeEventListener("storage", handleStorageEvent);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [
    isGuest,
    resolvedUserId,
    currentUser,
    fetchWalletData,
    loadCachedOrFetchBanks,
    fetchZiiroCards,
    triggerWaterDropAnimation,
    closeTopUpModalSleekly
  ]);

  const togglePrivacyMode = () => {
    const nextVal = !isBalanceHidden;
    setIsBalanceHidden(nextVal);
    try {
      localStorage.setItem("cardnext_balance_hidden", String(nextVal));
    } catch {}
  };

  const formatCurrencyValue = useCallback(
    (amountInNGN, ignorePrivacy = false) => {
      if (isBalanceHidden && !ignorePrivacy) return "••••••••";
      const numericNGN = Number(amountInNGN || 0);
      const curr = currencies[currentCurrency] || currencies.NGN;
      const amountInUSD = numericNGN / currencies.NGN.rate;
      const converted = amountInUSD * curr.rate;
      return `${curr.symbol}${converted.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
    },
    [currentCurrency, isBalanceHidden, currencies]
  );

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
      const res = await fetch(`${API_BASE}/api/wallet/name-enquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber: accNum, bankCode: bCode })
      });
      const data = await res.json();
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
    if (isGuest || !accNum || !bName || !bankObj) return;
    const existing = savedBeneficiaries.filter(
      (b) =>
        !(b.accountNumber === accNum && b.bank?.bankCode === bankObj.bankCode)
    );
    const updated = [
      {
        accountNumber: accNum,
        beneficiaryName: bName,
        bank: bankObj,
        lastUsed: Date.now()
      },
      ...existing
    ].slice(0, 6);
    setSavedBeneficiaries(updated);
    try {
      localStorage.setItem(storageKeyBeneficiaries, JSON.stringify(updated));
    } catch {}
  };

  const removeSavedBeneficiary = (e, accNum, bankCode) => {
    e.stopPropagation();
    const updated = savedBeneficiaries.filter(
      (b) => !(b.accountNumber === accNum && b.bank?.bankCode === bankCode)
    );
    setSavedBeneficiaries(updated);
    if (!isGuest) {
      try {
        localStorage.setItem(storageKeyBeneficiaries, JSON.stringify(updated));
      } catch {}
    }
  };

  const handleQuickSelectBeneficiary = (ben) => {
    setSelectedBank(ben.bank);
    setTransferForm((prev) => ({ ...prev, accountNumber: ben.accountNumber }));
    setBeneficiaryName(ben.beneficiaryName);
    setTransferError("");
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (isGuest) {
      triggerAuthPrompt("Send Money");
      return;
    }

    setTransferError("");
    setTransferSuccess("");

    const transferAmt = Number(transferForm.amount);
    if (
      !transferForm.accountNumber ||
      !selectedBank ||
      !transferAmt ||
      transferAmt <= 0
    ) {
      setTransferError("Select a bank, account number, and valid amount.");
      return;
    }

    if (transferAmt > Number(balanceData.walletBalance || 0)) {
      setTransferError("Insufficient wallet balance.");
      return;
    }

    setTransferring(true);
    try {
      const res = await fetch(`${API_BASE}/api/wallet/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: Number(userId),
          beneficiaryAccount: transferForm.accountNumber,
          beneficiaryBankCode: selectedBank.bankCode,
          amountInNaira: transferAmt,
          beneficiaryName: beneficiaryName || "Verified Recipient",
          narration: transferForm.narration || "CardNext Payout"
        })
      });
      const data = await res.json();

      if (data?.success) {
        saveBeneficiaryToList(
          transferForm.accountNumber,
          beneficiaryName,
          selectedBank
        );
        const resolvedRecipient = beneficiaryName || "Verified Recipient";
        const txReference = data.requestRef || `tf_${Date.now()}`;
        const createdAt = new Date().toISOString();

        const optimisticTx = {
          id: txReference,
          reference: txReference,
          type: "transfer",
          amount: transferAmt,
          currency: "NGN",
          status: "success",
          created_at: createdAt
        };

        setTransferReceiptDetails({
          amount: transferAmt,
          recipientName: resolvedRecipient,
          bankName: selectedBank.bankName,
          accountNumber: transferForm.accountNumber,
          narration: transferForm.narration || "CardNext Payout",
          reference: txReference,
          date: createdAt,
          txRecord: optimisticTx
        });
        setTransferSuccess(
          `₦${transferAmt.toLocaleString()} sent to ${resolvedRecipient}.`
        );
        setTransferSuccessState(true);

        const nextNumericBal =
          typeof data.newBalance === "number"
            ? Number(data.newBalance)
            : Math.max(
                0,
                Number(balanceDataRef.current.walletBalance || 0) - transferAmt
              );

        const optimisticBal = {
          ...balanceDataRef.current,
          walletBalance: nextNumericBal,
          netWorthUSD: nextNumericBal / usdToNgnRate,
          liquidity: `₦${nextNumericBal.toLocaleString()}`
        };

        const optimisticTxs = [optimisticTx, ...transactionsRef.current];
        previousBalanceRef.current = nextNumericBal;
        setBalanceData(optimisticBal);
        setTransactions(optimisticTxs);
        broadcastWalletState(optimisticBal, optimisticTxs, {
          action: "transfer",
          amount: transferAmt
        });

        fetchWalletData(userId, false);
      } else {
        setTransferError(data?.message || "Transfer failed.");
      }
    } catch {
      setTransferError("Network error during transfer.");
    } finally {
      setTransferring(false);
    }
  };

  // ZiiroPay Handlers
  const handleOpenZiiroService = (serviceId) => {
    if (isGuest) {
      triggerAuthPrompt("ZiiroPay Services");
      return;
    }
    setZiiroStatusNote("");
    setRemitQuote(null);
    setActiveZiiroService(serviceId);
    if (serviceId === "cards" && userId) {
      fetchZiiroCards(userId);
    }
  };

  const handleCreateZiiroCard = async () => {
    setZiiroLoading(true);
    setZiiroStatusNote("");
    try {
      const res = await fetch(`${API_BASE}/api/wallet/ziiropay/cards/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: Number(userId),
          currency: "USD"
        })
      });
      const data = await res.json();
      if (data?.success && data.card) {
        setZiiroCards((prev) => [data.card, ...prev]);
        setZiiroStatusNote(`Issued ${data.card.label} (•••• ${data.card.last4}).`);
      } else {
        setZiiroStatusNote(data?.message || "Could not issue card.");
      }
    } catch {
      setZiiroStatusNote("Network error issuing card.");
    } finally {
      setZiiroLoading(false);
    }
  };

  const handleToggleZiiroCardFreeze = async (card) => {
    setZiiroLoading(true);
    setZiiroStatusNote("");
    try {
      const nextStatus = card.status === "ACTIVE" ? "FROZEN" : "ACTIVE";
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/cards/${encodeURIComponent(
          card.id
        )}/freeze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: Number(userId),
            status: nextStatus
          })
        }
      );
      const data = await res.json();
      if (data?.success) {
        setZiiroCards((prev) =>
          prev.map((c) =>
            c.id === card.id ? { ...c, status: data.status } : c
          )
        );
        setZiiroStatusNote(`Card ${data.status.toLowerCase()}.`);
      }
    } catch {
      setZiiroStatusNote("Network error updating card.");
    } finally {
      setZiiroLoading(false);
    }
  };

  const handleFundZiiroCard = async (card) => {
    const amt = Number(cardFundAmounts[card.id] || "");
    if (!amt || amt <= 0) return;
    setZiiroLoading(true);
    setZiiroStatusNote("");
    try {
      const res = await fetch(
        `${API_BASE}/api/wallet/ziiropay/cards/${encodeURIComponent(
          card.id
        )}/fund`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: Number(userId),
            amountUsd: amt
          })
        }
      );
      const data = await res.json();
      if (data?.success) {
        setZiiroCards((prev) =>
          prev.map((c) =>
            c.id === card.id
              ? {
                  ...c,
                  balanceUsd: Number(data.cardBalanceUsd ?? c.balanceUsd + amt)
                }
              : c
          )
        );
        setCardFundAmounts((prev) => ({ ...prev, [card.id]: "" }));
        setZiiroStatusNote(
          `Funded $${amt.toFixed(2)} at ₦${Number(
            data.rateUsed || usdToNgnRate
          ).toLocaleString()}/$.`
        );
        fetchWalletData(userId, false);
      } else {
        setZiiroStatusNote(data?.message || "Failed to fund card.");
      }
    } catch {
      setZiiroStatusNote("Network error funding card.");
    } finally {
      setZiiroLoading(false);
    }
  };

  const handleGenerateCoinAddress = async () => {
    setZiiroLoading(true);
    setZiiroStatusNote("");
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
      if (data?.success && data.address) {
        setCoinDepositAddress(data.address);
        setZiiroStatusNote(`${data.asset} (${data.network}) address ready.`);
      } else {
        setZiiroStatusNote(data?.message || "Could not generate address.");
      }
    } catch {
      setZiiroStatusNote("Network error generating address.");
    } finally {
      setZiiroLoading(false);
    }
  };

  const handleSendCoin = async (e) => {
    e.preventDefault();
    const amt = Number(coinSendAmount);
    if (!coinSendAddress.trim() || !amt || amt <= 0) return;
    setZiiroLoading(true);
    setZiiroStatusNote("");
    try {
      const res = await fetch(`${API_BASE}/api/wallet/ziiropay/coins/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: Number(userId),
          asset: coinAsset,
          network: coinNetwork,
          recipientAddress: coinSendAddress.trim(),
          amount: amt
        })
      });
      const data = await res.json();
      if (data?.success) {
        setZiiroStatusNote(`Sent ${amt} ${coinAsset} (${coinNetwork}).`);
        setCoinSendAddress("");
        setCoinSendAmount("");
        fetchWalletData(userId, false);
      } else {
        setZiiroStatusNote(data?.message || "Failed to send coins.");
      }
    } catch {
      setZiiroStatusNote("Network error sending coins.");
    } finally {
      setZiiroLoading(false);
    }
  };

  const handleRemittanceQuote = async () => {
    const usd = Number(remitAmountUsd);
    if (!usd || usd <= 0) return;
    setZiiroLoading(true);
    setZiiroStatusNote("");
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
      if (data?.success && data.quote) {
        setRemitQuote(data.quote);
      } else {
        setZiiroStatusNote(data?.message || "Failed to get quote.");
      }
    } catch {
      setZiiroStatusNote("Network error fetching quote.");
    } finally {
      setZiiroLoading(false);
    }
  };

  const handleRemittanceSend = async (e) => {
    e.preventDefault();
    const usd = Number(remitAmountUsd);
    if (!usd || usd <= 0) return;
    if (!remitRecipientName.trim() || !remitRecipientAccount.trim()) {
      await handleRemittanceQuote();
      setZiiroStatusNote("Quote updated. Enter recipient details to send.");
      return;
    }

    setZiiroLoading(true);
    setZiiroStatusNote("");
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
            recipientName: remitRecipientName.trim(),
            recipientAccount: remitRecipientAccount.trim()
          })
        }
      );
      const data = await res.json();
      if (data?.success) {
        setZiiroStatusNote(
          `Sent $${usd.toFixed(2)} to ${remitRecipientName.trim()}.`
        );
        setRemitAmountUsd("");
        setRemitRecipientName("");
        setRemitRecipientAccount("");
        setRemitQuote(null);
        fetchWalletData(userId, false);
      } else {
        setZiiroStatusNote(data?.message || "Payout failed.");
      }
    } catch {
      setZiiroStatusNote("Network error sending payout.");
    } finally {
      setZiiroLoading(false);
    }
  };

  const handleTsqCheck = async (e) => {
    e.preventDefault();
    if (isGuest) {
      triggerAuthPrompt("Transaction Status Query");
      return;
    }
    if (!tsqRef) return;
    setCheckingTsq(true);
    setTsqResult(null);

    try {
      const res = await fetch(`${API_BASE}/api/wallet/tsq`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ originalRequestRef: tsqRef })
      });
      const data = await res.json();
      setTsqResult(data);
    } catch {
      setTsqResult({
        success: false,
        message: "Network error checking status."
      });
    } finally {
      setCheckingTsq(false);
    }
  };

  const handleCopy = async (text, type = "card") => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {}
    if (type === "acc") {
      setCopiedAcc(true);
      setTimeout(() => setCopiedAcc(false), 2000);
    }
  };

  const isCreditTx = (type) =>
    ["deposit", "credit", "bank_deposit"].includes(type);

  const handleDownloadCardNextInvoice = useCallback(
    (tx) => {
      if (!tx) return;

      const refCode = String(tx.reference || tx.id || `CNX-${Date.now()}`);
      const safeRefFilename = refCode.replace(/[^a-zA-Z0-9_-]/g, "_");
      const isCredit = isCreditTx(tx.type);
      const txTypeLabel = formatTxLabel(tx);
      const formattedAmount = `${isCredit ? "+" : "-"}${formatCurrencyValue(
        Number(tx.amount),
        true
      )}`;
      const txDateString = new Date(
        tx.created_at || Date.now()
      ).toLocaleString();
      const statusLabel = (tx.status || "SUCCESSFUL").toUpperCase();
      const holderName =
        balanceData.accountName || `CardNEXT User #${userId || "Account"}`;
      const accountLine = balanceData.accountNumber
        ? `Kuda Bank · ${balanceData.accountNumber}`
        : "CardNEXT Wallet Ledger";

      const invoiceHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CardNEXT Invoice - ${escapeHtml(refCode)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f5f3ef;
      color: #19110d;
      padding: 32px 16px;
    }
    .invoice-shell {
      max-width: 600px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e6e0d6;
      border-radius: 20px;
      overflow: hidden;
      box-shadow: 0 20px 50px rgba(25, 17, 13, 0.08);
    }
    .invoice-header {
      background: linear-gradient(145deg, #19110d 0%, #371d10 60%, #22120a 100%);
      color: #ffffff;
      padding: 28px 32px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .brand-mark {
      font-size: 20px;
      font-weight: 900;
      letter-spacing: -0.5px;
      color: #f3c77c;
    }
    .brand-sub {
      font-size: 11px;
      color: #d8c7b4;
      margin-top: 4px;
    }
    .invoice-tag { text-align: right; }
    .invoice-tag span {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(243, 199, 124, 0.16);
      border: 1px solid rgba(243, 199, 124, 0.35);
      color: #f3c77c;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
      text-transform: uppercase;
    }
    .invoice-tag p {
      font-size: 11px;
      color: #d8c7b4;
      margin-top: 8px;
      font-family: monospace;
    }
    .invoice-body { padding: 28px 32px; }
    .amount-banner {
      background: #faf8f5;
      border: 1px solid #ece6dc;
      border-radius: 14px;
      padding: 20px;
      text-align: center;
      margin-bottom: 24px;
    }
    .amount-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: #6b7280;
    }
    .amount-value {
      font-size: 32px;
      font-weight: 900;
      margin-top: 6px;
      color: ${isCredit ? "#059669" : "#111827"};
    }
    .status-pill {
      display: inline-block;
      margin-top: 8px;
      padding: 4px 12px;
      border-radius: 999px;
      background: #d1fae5;
      color: #065f46;
      font-size: 11px;
      font-weight: 800;
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    .meta-table tr { border-bottom: 1px solid #f0ece6; }
    .meta-table tr:last-child { border-bottom: 0; }
    .meta-table td {
      padding: 12px 4px;
      vertical-align: top;
    }
    .meta-key {
      color: #6b7280;
      font-weight: 600;
      width: 38%;
    }
    .meta-val {
      color: #111827;
      font-weight: 700;
      text-align: right;
      word-break: break-all;
    }
    .mono {
      font-family: monospace;
      font-size: 12px;
    }
    .invoice-footer {
      background: #faf8f5;
      border-top: 1px solid #ece6dc;
      padding: 18px 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      font-size: 11px;
      color: #6b7280;
    }
    .print-btn {
      background: #19110d;
      color: #ffffff;
      border: 0;
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .invoice-shell { box-shadow: none; border: 0; border-radius: 0; }
      .print-btn { display: none; }
    }
  </style>
</head>
<body>
  <div class="invoice-shell">
    <div class="invoice-header">
      <div>
        <div class="brand-mark">CardNEXT INVOICE</div>
        <div class="brand-sub">Official Wallet Receipt</div>
      </div>
      <div class="invoice-tag">
        <span>Verified</span>
        <p>${escapeHtml(refCode)}</p>
      </div>
    </div>
    <div class="invoice-body">
      <div class="amount-banner">
        <div class="amount-label">Amount (${escapeHtml(currentCurrency)})</div>
        <div class="amount-value">${escapeHtml(formattedAmount)}</div>
        <div class="status-pill">${escapeHtml(statusLabel)}</div>
      </div>
      <table class="meta-table">
        <tr>
          <td class="meta-key">Type</td>
          <td class="meta-val">${escapeHtml(txTypeLabel)}</td>
        </tr>
        <tr>
          <td class="meta-key">Reference</td>
          <td class="meta-val mono">${escapeHtml(refCode)}</td>
        </tr>
        <tr>
          <td class="meta-key">Date</td>
          <td class="meta-val">${escapeHtml(txDateString)}</td>
        </tr>
        <tr>
          <td class="meta-key">Account Holder</td>
          <td class="meta-val">${escapeHtml(holderName)}</td>
        </tr>
        <tr>
          <td class="meta-key">Rail</td>
          <td class="meta-val">${escapeHtml(accountLine)}</td>
        </tr>
      </table>
    </div>
    <div class="invoice-footer">
      <span>CardNEXT · support@cardnext.ng</span>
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
        link.download = `CardNEXT-Invoice-${safeRefFilename}.html`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (err) {
        console.error("Failed to download invoice:", err);
      }

      setDownloadedInvoiceRef(refCode);
      setTimeout(() => {
        setDownloadedInvoiceRef((prev) => (prev === refCode ? "" : prev));
      }, 2500);
    },
    [
      balanceData.accountName,
      balanceData.accountNumber,
      currentCurrency,
      formatCurrencyValue,
      userId
    ]
  );

  const handleOpenTopUp = () => {
    if (isGuest) {
      triggerAuthPrompt("Top Up Wallet");
      return;
    }
    setShowTopUpModal(true);
  };

  const handleOpenTransfer = () => {
    if (isGuest) {
      triggerAuthPrompt("Send Money");
      return;
    }
    setTransferSuccessState(false);
    setTransferReceiptDetails(null);
    setTransferError("");
    setTransferSuccess("");
    setShowTransferModal(true);
  };

  const handleOpenTsq = () => {
    if (isGuest) {
      triggerAuthPrompt("Transaction Status Query");
      return;
    }
    setShowTsqModal(true);
  };

  const handleRefreshClick = () => {
    if (isGuest) {
      triggerAuthPrompt("Refresh Ledger");
      return;
    }
    fetchLiveFxRate();
    fetchWalletData(userId, true);
  };

  const displayedWalletBalance = isGuest ? 0 : balanceData.walletBalance;
  const displayedNetWorthUSD = isGuest
    ? 0
    : Number(displayedWalletBalance || 0) / usdToNgnRate;
  const displayedAccountNumber = isGuest ? null : balanceData.accountNumber;
  const displayedTransactions = isGuest ? [] : transactions;

  return (
    <div className="elite-wallet-wrapper">
      <style>{`
        .elite-wallet-wrapper {
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 16px;
          font-family: inherit;
          overflow: visible;
        }

        .elite-wallet-wrapper input,
        .elite-wallet-wrapper textarea,
        .elite-wallet-wrapper select {
          font-size: 15px;
        }

        .elite-top-full {
          width: 100%;
          position: relative;
          z-index: 60;
          overflow: visible;
        }

        .wallet-hero-pane {
          padding: 26px 28px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          border-radius: 18px;
          background: linear-gradient(135deg, #ffffff 0%, #fcfbf9 100%);
          color: #202633;
          box-shadow: 0 10px 28px rgba(45, 33, 20, 0.05);
          border: 1px solid #e6e1d7;
          position: relative;
        }

        .wallet-hero-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
        }

        .wallet-rail-label-row {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        .wallet-rail-kicker {
          font-size: 10px;
          color: #713b17;
          font-weight: 800;
          letter-spacing: 1.2px;
          text-transform: uppercase;
          background: #f6efe6;
          border: 1px solid #e6d8c6;
          padding: 4px 10px;
          border-radius: 999px;
        }

        .wallet-eye-toggle {
          background: #faf9f6;
          border: 1px solid #e9e7e2;
          border-radius: 8px;
          cursor: pointer;
          color: #555b63;
          display: grid;
          place-items: center;
          width: 30px;
          height: 30px;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .wallet-eye-toggle:hover {
          background: #f3efe8;
          color: #713b17;
        }

        .wallet-balance-hero-wrap {
          margin: 14px 0 10px;
          padding-bottom: 12px;
          border-bottom: 1px solid #f0ece4;
        }

        .wallet-meta-badges {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .wallet-meta-badge {
          font-size: 11px;
          color: #5a606a;
          font-weight: 650;
          background: #faf9f6;
          padding: 4px 10px;
          border-radius: 8px;
          border: 1px solid #e9e7e2;
        }

        .wallet-meta-badge.gold {
          color: #713b17;
          background: #fcfaf6;
          border: 1px solid #e7dfd1;
          font-weight: 700;
        }

        .wallet-actions-row {
          display: flex;
          gap: 10px;
          margin-top: 18px;
          flex-wrap: wrap;
        }

        .elite-action-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 10px 16px;
          border-radius: 11px;
          font-weight: 700;
          font-size: 12px;
          cursor: pointer;
          transition: all 0.18s ease;
          border: none;
          white-space: nowrap;
        }

        .elite-action-btn:hover:not(:disabled) {
          transform: translateY(-1px);
        }

        .elite-action-btn:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .elite-action-btn.primary {
          background: #713b17;
          color: #fff;
          box-shadow: 0 4px 12px rgba(113, 59, 23, 0.18);
        }
        .elite-action-btn.primary:hover:not(:disabled) {
          background: #542a12;
        }

        .elite-action-btn.dark {
          background: #202633;
          color: #fff;
        }

        .elite-action-btn.light {
          background: #faf9f6;
          color: #713b17;
          border: 1px solid #e9e7e2;
        }

        .elite-action-btn.glass-send {
          background: #f6efe6;
          border: 1px solid #e5d8c7;
          color: #713b17;
        }

        .elite-action-btn.glass-tsq {
          background: #faf9f6;
          color: #4b5563;
          border: 1px solid #e9e7e2;
        }

        .ziiro-hub-card {
          padding: 18px 22px;
          border-radius: 16px;
          background: linear-gradient(135deg, #ffffff 0%, #fcfaf6 100%);
          border: 1px solid #e6dfd3;
          box-shadow: 0 6px 20px rgba(37, 30, 22, 0.03);
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .ziiro-hub-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }

        .ziiro-hub-title {
          font-size: 14px;
          font-weight: 850;
          color: #202633;
          margin: 0;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .ziiro-hub-pill {
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.8px;
          text-transform: uppercase;
          color: #713b17;
          background: #f6efe6;
          border: 1px solid #e5d8c7;
          padding: 3px 9px;
          border-radius: 999px;
        }

        .ziiro-hub-sub {
          font-size: 11px;
          color: #7a808a;
          margin: 2px 0 0;
        }

        .ziiro-services-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }

        .ziiro-service-tile {
          background: #faf9f6;
          border: 1px solid #ebe5db;
          border-radius: 13px;
          padding: 13px 14px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 10px;
          transition: border-color 0.16s ease, background 0.16s ease;
        }

        .ziiro-service-tile:hover {
          background: #fdfbf7;
          border-color: #d6c3a9;
        }

        .ziiro-tile-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .ziiro-tile-icon {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          background: #f6efe6;
          border: 1px solid #e5d8c7;
          color: #713b17;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .ziiro-tile-tag {
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 0.7px;
          color: #713b17;
          text-transform: uppercase;
        }

        .ziiro-tile-name {
          font-size: 13px;
          font-weight: 800;
          color: #202633;
          margin: 8px 0 2px;
        }

        .ziiro-tile-desc {
          font-size: 11px;
          color: #6b7280;
          line-height: 1.35;
          margin: 0;
        }

        .ziiro-tile-btn {
          display: inline-flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          width: 100%;
          padding: 7px 11px;
          border-radius: 9px;
          border: 1px solid #e5dfd5;
          background: #ffffff;
          color: #713b17;
          font-size: 11px;
          font-weight: 750;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }

        .ziiro-tile-btn:hover {
          background: #713b17;
          border-color: #713b17;
          color: #ffffff;
        }

        .wallet-ledger-card {
          display: flex;
          flex-direction: column;
          gap: 14px;
          padding: 22px 24px;
          border-radius: 16px;
          border: 1px solid #e9e7e2;
          background: #fff;
          box-shadow: 0 6px 20px rgba(37, 30, 22, 0.03);
        }

        .wallet-ledger-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
        }

        .wallet-ledger-title {
          font-size: 15px;
          font-weight: 800;
          color: #202633;
          margin: 0;
        }

        .wallet-ledger-sub {
          font-size: 11px;
          color: #858b95;
          margin: 2px 0 0;
        }

        .wallet-ledger-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: 360px;
          overflow-y: auto;
        }

        .wallet-tx-item {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 12px 14px;
          background: #faf9f6;
          border-radius: 12px;
          border: 1px solid #f0ece6;
          transition: background 0.15s;
        }

        .wallet-tx-item:hover {
          background: #f5f1ea;
        }

        .wallet-tx-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          cursor: pointer;
        }

        .wallet-tx-left {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
          flex: 1;
        }

        .wallet-tx-icon {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .wallet-tx-icon.credit {
          background: #e9f8f0;
          color: #139768;
        }

        .wallet-tx-icon.debit {
          background: #fff0ed;
          color: #d7655e;
        }

        .wallet-tx-meta {
          min-width: 0;
        }

        .wallet-tx-type {
          font-size: 12.5px;
          display: block;
          color: #202633;
          font-weight: 700;
        }

        .wallet-tx-sub {
          font-size: 11px;
          color: #858b95;
          display: block;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .wallet-tx-right {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }

        .wallet-tx-amount {
          font-size: 12.5px;
          font-weight: 750;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }

        .wallet-tx-amount.credit {
          color: #139768;
        }

        .wallet-tx-amount.debit {
          color: #202633;
        }

        .wallet-tx-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          border-top: 1px dashed #e6e0d6;
          padding-top: 7px;
        }

        .wallet-tx-action-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 9px;
          border-radius: 8px;
          font-size: 10.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
          border: 1px solid #e5dfd5;
        }

        .wallet-tx-action-btn.summary {
          background: #ffffff;
          color: #374151;
        }

        .wallet-tx-action-btn.summary:hover,
        .wallet-tx-action-btn.summary.active {
          background: #fdf5ef;
          border-color: #713b17;
          color: #713b17;
        }

        .wallet-tx-action-btn.invoice {
          background: #f6efe6;
          border-color: #e2cbb5;
          color: #713b17;
        }

        .wallet-tx-action-btn.invoice:hover {
          background: #713b17;
          border-color: #713b17;
          color: #ffffff;
        }

        .wallet-tx-summary-box {
          background: #ffffff;
          border: 1px solid #e6e0d6;
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .wallet-tx-summary-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 9.5px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #713b17;
        }

        .wallet-tx-summary-top code {
          background: #faf8f5;
          border: 1px solid #ece6dc;
          padding: 1px 6px;
          border-radius: 5px;
          font-size: 10px;
          color: #374151;
          text-transform: none;
        }

        .wallet-tx-summary-box p {
          margin: 0;
          font-size: 11px;
          line-height: 1.4;
          color: #374151;
        }

        @keyframes cardNextBrownGlow {
          0%, 100% {
            text-shadow: 0 0 8px rgba(113, 59, 23, 0.2);
          }
          50% {
            text-shadow: 0 0 14px rgba(113, 59, 23, 0.36);
          }
        }

        .wallet-dashboard-balance-num {
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          font-size: clamp(30px, 3.4vw, 42px);
          font-weight: 900;
          letter-spacing: -1px;
          line-height: 1.05;
          color: #713b17;
          margin: 0;
          font-variant-numeric: tabular-nums lining-nums;
          display: inline-block;
          animation: cardNextBrownGlow 3s ease-in-out infinite;
        }

        .water-drop-card {
          position: relative;
          overflow: visible;
          transition: border-color 0.35s ease, box-shadow 0.35s ease;
        }

        .water-drop-card-bg {
          position: absolute;
          inset: 0;
          border-radius: inherit;
          overflow: hidden;
          pointer-events: none;
          z-index: 0;
        }

        .water-drop-card-content {
          position: relative;
          z-index: 2;
        }

        .water-drop-card.dropping {
          border-color: #139768 !important;
          box-shadow: 0 0 24px rgba(19, 151, 104, 0.25) !important;
        }

        .elite-ambient-glow {
          position: absolute;
          top: -60px;
          right: -60px;
          width: 200px;
          height: 200px;
          background: radial-gradient(circle, rgba(113, 59, 23, 0.12) 0%, rgba(243, 199, 124, 0.1) 45%, transparent 72%);
          border-radius: 50%;
          pointer-events: none;
        }

        .water-ripple-effect {
          position: absolute;
          top: 30px;
          right: 60px;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: rgba(19, 151, 104, 0.7);
          pointer-events: none;
          z-index: 10;
        }

        .water-drop-card.dropping .water-ripple-effect {
          animation: waterRippleExpand 1.5s cubic-bezier(0, 0.2, 0.8, 1) forwards;
        }

        @keyframes waterRippleExpand {
          0% { transform: scale(1); opacity: 1; }
          100% { transform: scale(40); opacity: 0; }
        }

        .floating-credit-pill {
          position: absolute;
          top: 16px;
          right: 20px;
          background: linear-gradient(135deg, #139768 0%, #059669 100%);
          color: #fff;
          padding: 5px 12px;
          border-radius: 20px;
          font-size: 11.5px;
          font-weight: 800;
          box-shadow: 0 8px 20px rgba(19, 151, 104, 0.28);
          z-index: 20;
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .transfer-confirmation-pane {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: 4px 2px;
        }

        .confirmation-badge-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 999px;
          background: #ecfdf5;
          border: 1px solid #a7f3d0;
          color: #065f46;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.7px;
          text-transform: uppercase;
          margin-bottom: 12px;
        }

        .confirmation-icon-ring {
          width: 64px;
          height: 64px;
          border-radius: 50%;
          background: linear-gradient(135deg, #10b981 0%, #059669 100%);
          display: grid;
          place-items: center;
          color: #ffffff;
          margin-bottom: 14px;
        }

        .confirmation-title {
          font-size: 20px;
          font-weight: 900;
          color: #111827;
          margin: 0 0 4px;
        }

        .confirmation-subtitle {
          font-size: 12.5px;
          color: #6b7280;
          margin: 0 0 16px;
        }

        .confirmation-amount-card {
          width: 100%;
          background: linear-gradient(145deg, #22140c 0%, #3b2011 55%, #1d110a 100%);
          color: #ffffff;
          border-radius: 14px;
          padding: 16px;
          margin-bottom: 12px;
        }

        .confirmation-amount-kicker {
          display: block;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
          color: #e6c38d;
          margin-bottom: 4px;
        }

        .confirmation-amount-value {
          font-size: 28px;
          font-weight: 900;
          font-variant-numeric: tabular-nums;
        }

        .confirmation-summary-box {
          width: 100%;
          background: #faf8f5;
          border: 1px solid #eae4da;
          border-radius: 12px;
          padding: 12px 14px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-bottom: 16px;
          text-align: left;
        }

        .confirmation-summary-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          font-size: 12px;
        }

        .confirmation-summary-row span {
          color: #6b7280;
          font-weight: 600;
        }

        .confirmation-summary-row strong {
          color: #111827;
          font-weight: 750;
          text-align: right;
          word-break: break-word;
        }

        .confirmation-actions {
          width: 100%;
          display: flex;
          gap: 10px;
        }

        .elite-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(23, 19, 15, 0.62);
          backdrop-filter: blur(5px);
          display: grid;
          place-items: center;
          z-index: 1000;
          padding: 16px;
        }

        .elite-modal {
          background: #fff;
          border-radius: 18px;
          padding: 24px;
          width: 100%;
          max-width: 460px;
          max-height: 90vh;
          overflow-y: auto;
          box-shadow: 0 24px 48px rgba(0, 0, 0, 0.2);
        }

        .custom-dropdown-container {
          position: relative;
          user-select: none;
          z-index: 300;
        }

        .currency-dropdown-toggle {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 10px;
          background: #faf9f6;
          border: 1px solid #e9e7e2;
          border-radius: 10px;
          font-size: 11px;
          color: #333842;
          font-weight: 700;
          cursor: pointer;
        }

        .currency-dropdown-toggle:hover,
        .currency-dropdown-toggle.open {
          border-color: #d6c8b6;
          background: #f3efe8;
          color: #713b17;
        }

        .chevron-icon {
          transition: transform 0.2s ease;
          color: #6b7280;
        }

        .chevron-icon.rotate {
          transform: rotate(180deg);
          color: #713b17;
        }

        .currency-dropdown-menu {
          position: absolute;
          right: 0;
          top: calc(100% + 8px);
          width: min(220px, calc(100vw - 32px));
          background: #ffffff;
          border: 1px solid #dfd7cb;
          border-radius: 12px;
          box-shadow: 0 16px 36px rgba(37, 30, 22, 0.14);
          z-index: 9999;
        }

        .dropdown-menu-header {
          padding: 8px 12px;
          font-size: 9.5px;
          font-weight: 800;
          color: #858b95;
          text-transform: uppercase;
          letter-spacing: 0.8px;
          border-bottom: 1px solid #f0ece4;
          background: #faf9f6;
          border-radius: 12px 12px 0 0;
        }

        .currency-dropdown-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 9px 12px;
          cursor: pointer;
          border-bottom: 1px solid #f5f2ec;
        }

        .currency-dropdown-item:last-child {
          border-bottom: 0;
          border-radius: 0 0 12px 12px;
        }

        .currency-dropdown-item:hover {
          background: #faf8f4;
        }

        .currency-dropdown-item.selected {
          background: #f6efe6;
        }

        .currency-info-meta {
          display: flex;
          flex-direction: column;
        }

        .currency-info-meta strong {
          font-size: 12px;
          color: #202633;
          font-weight: 750;
        }

        .currency-info-meta span {
          font-size: 10px;
          color: #858b95;
        }

        .currency-symbol-tag {
          font-size: 11px;
          font-weight: 800;
          color: #713b17;
          background: #f6efe6;
          padding: 2px 7px;
          border-radius: 6px;
        }

        .ben-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 10px;
          background: #f3f0ea;
          border: 1px solid #e5e0d8;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          color: #1f2937;
          cursor: pointer;
          white-space: nowrap;
        }

        .ben-chip.active {
          background: #d1fae5;
          border-color: #34d399;
          color: #065f46;
        }

        .ben-chip-remove {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.08);
          color: #4b5563;
        }

        .ben-chip-remove:hover {
          background: #ef4444;
          color: #fff;
        }

        .ziiro-mini-card {
          background: linear-gradient(145deg, #22140c 0%, #3b2011 60%, #1d110a 100%);
          color: #ffffff;
          border-radius: 14px;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .ziiro-mini-card-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 11px;
          color: #e6c38d;
          font-weight: 750;
        }

        .ziiro-status-chip {
          font-size: 9px;
          font-weight: 800;
          padding: 2px 8px;
          border-radius: 999px;
        }

        .ziiro-status-chip.active {
          background: rgba(16, 185, 129, 0.22);
          color: #6ee7b7;
        }

        .ziiro-status-chip.frozen {
          background: rgba(251, 191, 36, 0.22);
          color: #fcd34d;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .spin {
          animation: spin 1s linear infinite;
        }

        @media (max-width: 768px) {
          .elite-wallet-wrapper { gap: 10px; }
          .wallet-hero-pane { padding: 16px; border-radius: 14px; }
          .wallet-dashboard-balance-num { font-size: clamp(28px, 8vw, 36px); }
          .wallet-actions-row {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px;
          }
          .elite-action-btn { padding: 8px 6px; font-size: 10.5px; }
          .ziiro-services-grid { grid-template-columns: 1fr; }
          .wallet-ledger-card { padding: 14px; border-radius: 14px; }
          .elite-modal { padding: 18px 16px; border-radius: 16px; }
        }
      `}</style>

      {/* Balance Hero */}
      <div className="elite-top-full">
        <div
          className={`water-drop-card wallet-hero-pane ${
            animatingDrop ? "dropping" : ""
          }`}
        >
          <div className="water-drop-card-bg" aria-hidden="true">
            <div className="water-ripple-effect" />
            <div className="elite-ambient-glow" />
          </div>

          {animatingDrop && (
            <div className="floating-credit-pill">
              <Sparkles size={13} /> {latestCreditNotification}
            </div>
          )}

          <div className="water-drop-card-content">
            <div className="wallet-hero-top">
              <div className="wallet-rail-label-row">
                <span className="wallet-rail-kicker">
                  BALANCE · {currentCurrency}
                  {isGuest ? " · PREVIEW" : ""}
                </span>
                <button
                  type="button"
                  onClick={togglePrivacyMode}
                  title={isBalanceHidden ? "Show balance" : "Hide balance"}
                  aria-label={isBalanceHidden ? "Show balance" : "Hide balance"}
                  className="wallet-eye-toggle"
                >
                  {isBalanceHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              <div
                className="custom-dropdown-container"
                ref={currencyDropdownRef}
              >
                <button
                  type="button"
                  className={`currency-dropdown-toggle ${
                    isCurrencyDropdownOpen ? "open" : ""
                  }`}
                  onClick={() => setIsCurrencyDropdownOpen((v) => !v)}
                >
                  <Coins size={13} />
                  <span>
                    {currentCurrency} ({currencies[currentCurrency].symbol})
                  </span>
                  <ChevronDown
                    size={12}
                    className={`chevron-icon ${
                      isCurrencyDropdownOpen ? "rotate" : ""
                    }`}
                  />
                </button>

                {isCurrencyDropdownOpen && (
                  <div className="currency-dropdown-menu">
                    <div className="dropdown-menu-header">Currency</div>
                    {Object.keys(currencies).map((code) => {
                      const curr = currencies[code];
                      const isSelected = currentCurrency === code;
                      return (
                        <div
                          key={code}
                          role="button"
                          tabIndex={0}
                          className={`currency-dropdown-item ${
                            isSelected ? "selected" : ""
                          }`}
                          onClick={() => {
                            setCurrentCurrency(code);
                            setIsCurrencyDropdownOpen(false);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setCurrentCurrency(code);
                              setIsCurrencyDropdownOpen(false);
                            }
                          }}
                        >
                          <div className="currency-info-meta">
                            <strong>{code}</strong>
                            <span>{curr.name}</span>
                          </div>
                          <span className="currency-symbol-tag">
                            {curr.symbol}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="wallet-balance-hero-wrap">
              <h3 className="wallet-dashboard-balance-num">
                {formatCurrencyValue(displayedWalletBalance)}
              </h3>
            </div>

            <div className="wallet-meta-badges">
              <span className="wallet-meta-badge">
                ≈{" "}
                {isBalanceHidden
                  ? "$••••"
                  : `$${Number(displayedNetWorthUSD || 0).toLocaleString(
                      undefined,
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      }
                    )}`}{" "}
                · ₦{Number(usdToNgnRate).toLocaleString()}/$
              </span>
              {displayedAccountNumber ? (
                <span className="wallet-meta-badge gold">
                  Kuda · {displayedAccountNumber}
                </span>
              ) : (
                <span className="wallet-meta-badge">
                  {isGuest
                    ? "Sign in for Kuda account"
                    : provisioningAccount
                    ? "Setting up account..."
                    : "Kuda Rail"}
                </span>
              )}
            </div>

            <div className="wallet-actions-row">
              <button
                type="button"
                className="elite-action-btn primary"
                onClick={handleOpenTopUp}
              >
                <ArrowDownLeft size={14} /> <span>Top Up</span>
              </button>
              <button
                type="button"
                className="elite-action-btn glass-send"
                onClick={handleOpenTransfer}
              >
                <Send size={14} /> <span>Send</span>
              </button>
              <button
                type="button"
                className="elite-action-btn glass-tsq"
                onClick={handleOpenTsq}
              >
                <Activity size={14} /> <span>TSQ</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ZiiroPay Services */}
      <div className="ziiro-hub-card">
        <div className="ziiro-hub-header">
          <div>
            <h3 className="ziiro-hub-title">
              <span>ZiiroPay</span>
              <span className="ziiro-hub-pill">
                ₦{Number(usdToNgnRate).toLocaleString()}/$
              </span>
            </h3>
            <p className="ziiro-hub-sub">Cards, stablecoins, and global payouts</p>
          </div>
        </div>

        <div className="ziiro-services-grid">
          {ZIIROPAY_SERVICES.map((svc) => {
            const IconComponent = svc.icon;
            return (
              <div key={svc.id} className="ziiro-service-tile">
                <div>
                  <div className="ziiro-tile-top">
                    <div className="ziiro-tile-icon">
                      <IconComponent size={15} />
                    </div>
                    <span className="ziiro-tile-tag">{svc.tag}</span>
                  </div>
                  <h4 className="ziiro-tile-name">{svc.title}</h4>
                  <p className="ziiro-tile-desc">{svc.description}</p>
                </div>

                <button
                  type="button"
                  className="ziiro-tile-btn"
                  onClick={() => handleOpenZiiroService(svc.id)}
                >
                  <span>{svc.cta}</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Ledger */}
      <div className="wallet-ledger-card">
        <div className="wallet-ledger-header">
          <div>
            <h3 className="wallet-ledger-title">Transactions</h3>
            <p className="wallet-ledger-sub">
              {isGuest
                ? "Sign in to view history and invoices"
                : "Recent activity, summaries, and invoices"}
            </p>
          </div>
          <button
            type="button"
            className="elite-action-btn light"
            style={{ height: "32px", padding: "0 12px" }}
            onClick={handleRefreshClick}
          >
            <RefreshCcw size={13} /> <span>Refresh</span>
          </button>
        </div>

        <div className="wallet-ledger-list no-scrollbar">
          {displayedTransactions.length === 0 ? (
            <p
              style={{
                fontSize: "12px",
                color: "#6b7280",
                textAlign: "center",
                padding: "24px 12px",
                margin: 0
              }}
            >
              {isGuest ? "Sign in to view transactions." : "No transactions yet."}
            </p>
          ) : (
            displayedTransactions.map((tx, idx) => {
              const txKey = getTxKey(tx, idx);
              const isCredit = isCreditTx(tx.type);
              const txLabel = formatTxLabel(tx);
              const txRef = tx.reference || tx.id || `TX-${idx}`;
              const txDate = new Date(
                tx.created_at || Date.now()
              ).toLocaleDateString();
              const formattedAmt = formatCurrencyValue(Number(tx.amount));
              const isSummaryOpen = openSummaryKey === txKey;

              return (
                <div key={txKey} className="wallet-tx-item">
                  <div
                    className="wallet-tx-row"
                    onClick={() => setSelectedReceiptTx(tx)}
                  >
                    <div className="wallet-tx-left">
                      <div
                        className={`wallet-tx-icon ${
                          isCredit ? "credit" : "debit"
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft size={15} />
                        ) : (
                          <ArrowUpRight size={15} />
                        )}
                      </div>
                      <div className="wallet-tx-meta">
                        <strong className="wallet-tx-type">{txLabel}</strong>
                        <span className="wallet-tx-sub">
                          {txRef} · {txDate}
                        </span>
                      </div>
                    </div>
                    <div className="wallet-tx-right">
                      <strong
                        className={`wallet-tx-amount ${
                          isCredit ? "credit" : "debit"
                        }`}
                      >
                        {isCredit ? "+" : "-"}
                        {formattedAmt}
                      </strong>
                      <FileText
                        size={14}
                        style={{ color: "#9ca3af", flexShrink: 0 }}
                      />
                    </div>
                  </div>

                  <div className="wallet-tx-actions">
                    <button
                      type="button"
                      className={`wallet-tx-action-btn summary ${
                        isSummaryOpen ? "active" : ""
                      }`}
                      onClick={() =>
                        setOpenSummaryKey((prev) =>
                          prev === txKey ? null : txKey
                        )
                      }
                    >
                      <FileText size={11} /> <span>Summary</span>
                    </button>
                    <button
                      type="button"
                      className="wallet-tx-action-btn invoice"
                      onClick={() => handleDownloadCardNextInvoice(tx)}
                    >
                      {downloadedInvoiceRef === txRef ? (
                        <>
                          <Check size={11} /> <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Download size={11} /> <span>Invoice</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isSummaryOpen && (
                    <div className="wallet-tx-summary-box">
                      <div className="wallet-tx-summary-top">
                        <span>Summary</span>
                        <code>{txRef}</code>
                      </div>
                      <p>
                        <strong>{txLabel}</strong> · {tx.status || "completed"} ·{" "}
                        {txDate} · <strong>{formattedAmt}</strong>
                      </p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ZiiroPay Modal */}
      {!isGuest && activeZiiroService && (
        <div
          className="elite-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setActiveZiiroService(null);
          }}
        >
          <div className="elite-modal">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "14px"
              }}
            >
              <div>
                <h2
                  style={{
                    fontSize: "18px",
                    fontWeight: "900",
                    color: "#111827",
                    margin: 0
                  }}
                >
                  {activeZiiroService === "cards" && "Virtual USD Cards"}
                  {activeZiiroService === "stablecoins" && "Stablecoins"}
                  {activeZiiroService === "remittance" && "Global Payouts"}
                </h2>
                <p
                  style={{
                    fontSize: "11px",
                    color: "#6b7280",
                    margin: "2px 0 0"
                  }}
                >
                  Rate: ₦{Number(usdToNgnRate).toLocaleString()} / $1
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveZiiroService(null)}
                aria-label="Close"
                style={{
                  background: "#f3f0ea",
                  border: 0,
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer"
                }}
              >
                <X size={16} style={{ color: "#111" }} />
              </button>
            </div>

            {activeZiiroService === "cards" && (
              <div
                style={{ display: "flex", flexDirection: "column", gap: "10px" }}
              >
                <button
                  type="button"
                  className="elite-action-btn primary"
                  style={{ height: "40px" }}
                  onClick={handleCreateZiiroCard}
                  disabled={ziiroLoading}
                >
                  <Plus size={14} />
                  <span>{ziiroLoading ? "Issuing..." : "Issue USD Card"}</span>
                </button>

                {ziiroCards.length === 0 ? (
                  <div
                    style={{
                      padding: "16px",
                      borderRadius: "12px",
                      background: "#faf8f5",
                      border: "1px solid #ece6dc",
                      textAlign: "center",
                      fontSize: "12px",
                      color: "#6b7280"
                    }}
                  >
                    No cards yet.
                  </div>
                ) : (
                  ziiroCards.map((card) => (
                    <div key={card.id} className="ziiro-mini-card">
                      <div className="ziiro-mini-card-top">
                        <span>
                          {card.label} · •••• {card.last4}
                        </span>
                        <span
                          className={`ziiro-status-chip ${
                            card.status === "ACTIVE" ? "active" : "frozen"
                          }`}
                        >
                          {card.status}
                        </span>
                      </div>
                      <div style={{ fontSize: "20px", fontWeight: "900" }}>
                        ${Number(card.balanceUsd || 0).toFixed(2)}
                      </div>
                      <div
                        style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
                      >
                        <input
                          type="number"
                          placeholder="USD"
                          value={cardFundAmounts[card.id] || ""}
                          onChange={(e) =>
                            setCardFundAmounts((prev) => ({
                              ...prev,
                              [card.id]: e.target.value
                            }))
                          }
                          style={{
                            flex: 1,
                            minWidth: "90px",
                            padding: "7px 10px",
                            borderRadius: "9px",
                            border: "1px solid rgba(255,255,255,0.2)",
                            background: "rgba(255,255,255,0.1)",
                            color: "#fff",
                            fontSize: "14px",
                            outline: "none"
                          }}
                        />
                        <button
                          type="button"
                          className="elite-action-btn light"
                          style={{ padding: "7px 12px" }}
                          onClick={() => handleFundZiiroCard(card)}
                          disabled={ziiroLoading}
                        >
                          Fund
                        </button>
                        <button
                          type="button"
                          className="elite-action-btn glass-send"
                          style={{ padding: "7px 12px" }}
                          onClick={() => handleToggleZiiroCardFreeze(card)}
                          disabled={ziiroLoading}
                        >
                          {card.status === "ACTIVE" ? (
                            <>
                              <Lock size={13} /> <span>Freeze</span>
                            </>
                          ) : (
                            <>
                              <Unlock size={13} /> <span>Unfreeze</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeZiiroService === "stablecoins" && (
              <div
                style={{ display: "flex", flexDirection: "column", gap: "12px" }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "10px"
                  }}
                >
                  <div>
                    <label
                      style={{
                        fontSize: "11px",
                        fontWeight: "700",
                        display: "block",
                        marginBottom: "4px",
                        color: "#374151"
                      }}
                    >
                      Asset
                    </label>
                    <select
                      value={coinAsset}
                      onChange={(e) => setCoinAsset(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: "10px",
                        border: "1px solid #dcd6cd",
                        background: "#fff"
                      }}
                    >
                      <option value="USDT">USDT</option>
                      <option value="USDC">USDC</option>
                    </select>
                  </div>
                  <div>
                    <label
                      style={{
                        fontSize: "11px",
                        fontWeight: "700",
                        display: "block",
                        marginBottom: "4px",
                        color: "#374151"
                      }}
                    >
                      Network
                    </label>
                    <select
                      value={coinNetwork}
                      onChange={(e) => setCoinNetwork(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: "10px",
                        border: "1px solid #dcd6cd",
                        background: "#fff"
                      }}
                    >
                      <option value="TRC20">TRC20</option>
                      <option value="ERC20">ERC20</option>
                      <option value="BEP20">BEP20</option>
                    </select>
                  </div>
                </div>

                <div
                  style={{
                    padding: "12px",
                    borderRadius: "12px",
                    background: "#faf8f5",
                    border: "1px solid #eae4da"
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "8px"
                    }}
                  >
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: "700",
                        color: "#6b7280"
                      }}
                    >
                      Deposit Address
                    </span>
                    <button
                      type="button"
                      className="elite-action-btn light"
                      style={{ padding: "5px 10px", fontSize: "11px" }}
                      onClick={handleGenerateCoinAddress}
                      disabled={ziiroLoading}
                    >
                      {ziiroLoading ? "Generating..." : "Generate"}
                    </button>
                  </div>
                  <div
                    style={{
                      marginTop: "8px",
                      fontFamily: "monospace",
                      fontSize: "12px",
                      fontWeight: "700",
                      color: "#111827",
                      wordBreak: "break-all"
                    }}
                  >
                    {coinDepositAddress || "Tap Generate for deposit address"}
                  </div>
                </div>

                <form
                  onSubmit={handleSendCoin}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px"
                  }}
                >
                  <input
                    type="text"
                    placeholder="Recipient address"
                    value={coinSendAddress}
                    onChange={(e) => setCoinSendAddress(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: "1px solid #dcd6cd",
                      boxSizing: "border-box"
                    }}
                  />
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input
                      type="number"
                      placeholder={`Amount (${coinAsset})`}
                      value={coinSendAmount}
                      onChange={(e) => setCoinSendAmount(e.target.value)}
                      style={{
                        flex: 1,
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: "1px solid #dcd6cd"
                      }}
                    />
                    <button
                      type="submit"
                      className="elite-action-btn dark"
                      style={{ padding: "0 16px" }}
                      disabled={ziiroLoading}
                    >
                      Send
                    </button>
                  </div>
                </form>
              </div>
            )}

            {activeZiiroService === "remittance" && (
              <form
                onSubmit={handleRemittanceSend}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px"
                }}
              >
                <div>
                  <label
                    style={{
                      fontSize: "11px",
                      fontWeight: "700",
                      display: "block",
                      marginBottom: "4px",
                      color: "#374151"
                    }}
                  >
                    Destination
                  </label>
                  <select
                    value={remitCountry}
                    onChange={(e) => setRemitCountry(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: "1px solid #dcd6cd",
                      background: "#fff"
                    }}
                  >
                    <option value="United Kingdom">United Kingdom (GBP)</option>
                    <option value="United States">United States (USD)</option>
                    <option value="Eurozone">Eurozone (EUR)</option>
                    <option value="Kenya">Kenya (KES)</option>
                  </select>
                </div>

                <div>
                  <label
                    style={{
                      fontSize: "11px",
                      fontWeight: "700",
                      display: "block",
                      marginBottom: "4px",
                      color: "#374151"
                    }}
                  >
                    Method
                  </label>
                  <select
                    value={remitMethod}
                    onChange={(e) => setRemitMethod(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: "1px solid #dcd6cd",
                      background: "#fff"
                    }}
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Mobile Money">Mobile Money</option>
                  </select>
                </div>

                <div>
                  <label
                    style={{
                      fontSize: "11px",
                      fontWeight: "700",
                      display: "block",
                      marginBottom: "4px",
                      color: "#374151"
                    }}
                  >
                    Amount (USD)
                  </label>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input
                      type="number"
                      placeholder="100.00"
                      value={remitAmountUsd}
                      onChange={(e) => setRemitAmountUsd(e.target.value)}
                      style={{
                        flex: 1,
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: "1px solid #dcd6cd"
                      }}
                    />
                    <button
                      type="button"
                      className="elite-action-btn light"
                      style={{ padding: "0 12px" }}
                      onClick={handleRemittanceQuote}
                      disabled={ziiroLoading}
                    >
                      Quote
                    </button>
                  </div>
                </div>

                {remitQuote && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: "10px",
                      background: "#faf8f5",
                      border: "1px solid #eae4da",
                      fontSize: "11.5px",
                      color: "#374151"
                    }}
                  >
                    <div>
                      Payout:{" "}
                      <strong>
                        {remitQuote.payoutAmount} {remitQuote.payoutCurrency}
                      </strong>{" "}
                      (Fee: ${remitQuote.feeUsd})
                    </div>
                    <div>
                      Debit:{" "}
                      <strong>
                        ₦{Number(remitQuote.debitNgn).toLocaleString()}
                      </strong>
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  placeholder="Recipient name"
                  value={remitRecipientName}
                  onChange={(e) => setRemitRecipientName(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid #dcd6cd",
                    boxSizing: "border-box"
                  }}
                />

                <input
                  type="text"
                  placeholder="IBAN / account / phone"
                  value={remitRecipientAccount}
                  onChange={(e) => setRemitRecipientAccount(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid #dcd6cd",
                    boxSizing: "border-box"
                  }}
                />

                <button
                  type="submit"
                  className="elite-action-btn primary"
                  style={{ height: "42px" }}
                  disabled={ziiroLoading}
                >
                  {ziiroLoading ? "Sending..." : "Send Payout"}
                </button>
              </form>
            )}

            {ziiroStatusNote && (
              <div
                style={{
                  marginTop: "12px",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "#f6efe6",
                  border: "1px solid #e5d8c7",
                  fontSize: "11.5px",
                  fontWeight: "650",
                  color: "#713b17"
                }}
              >
                {ziiroStatusNote}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top Up Modal */}
      {!isGuest && showTopUpModal && (
        <div
          className="elite-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeTopUpModalSleekly();
          }}
        >
          <div className="elite-modal">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "16px"
              }}
            >
              <div>
                <h2
                  style={{
                    fontSize: "18px",
                    fontWeight: "900",
                    color: "#111827",
                    margin: 0
                  }}
                >
                  Top Up Wallet
                </h2>
                <p
                  style={{
                    fontSize: "11.5px",
                    color: "#6b7280",
                    margin: "2px 0 0"
                  }}
                >
                  Transfer to your account below
                </p>
              </div>
              <button
                type="button"
                onClick={closeTopUpModalSleekly}
                aria-label="Close"
                style={{
                  background: "#f3f0ea",
                  border: 0,
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer"
                }}
              >
                <X size={16} style={{ color: "#111" }} />
              </button>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                textAlign: "center"
              }}
            >
              <div
                style={{
                  padding: "18px",
                  background: "#fdfbf7",
                  borderRadius: "14px",
                  border: "1px solid #eae5de"
                }}
              >
                <span
                  style={{
                    fontSize: "10px",
                    color: "#b45309",
                    fontWeight: "800",
                    letterSpacing: "1px",
                    display: "block",
                    marginBottom: "6px"
                  }}
                >
                  ACCOUNT NUMBER
                </span>
                <strong
                  style={{
                    fontSize: "22px",
                    fontFamily: "monospace",
                    color: "#111827"
                  }}
                >
                  {balanceData.accountNumber || "Provisioning..."}
                </strong>
                <span
                  style={{
                    fontSize: "12px",
                    color: "#6b7280",
                    display: "block",
                    marginTop: "6px"
                  }}
                >
                  Kuda Bank · {balanceData.accountName || "Account Holder"}
                </span>
              </div>

              <button
                type="button"
                className="elite-action-btn dark"
                style={{ height: "42px" }}
                onClick={() => handleCopy(balanceData.accountNumber, "acc")}
                disabled={!balanceData.accountNumber}
              >
                <Copy size={15} />{" "}
                {copiedAcc ? "Copied!" : "Copy Account Number"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Money Modal */}
      {!isGuest && showTransferModal && (
        <div
          className="elite-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeTransferModalSleekly();
          }}
        >
          <div className="elite-modal">
            {transferSuccessState && transferReceiptDetails ? (
              <div className="transfer-confirmation-pane">
                <div
                  style={{
                    width: "100%",
                    display: "flex",
                    justifyContent: "flex-end",
                    marginBottom: "4px"
                  }}
                >
                  <button
                    type="button"
                    onClick={closeTransferModalSleekly}
                    aria-label="Close"
                    style={{
                      background: "#f3f0ea",
                      border: 0,
                      width: "32px",
                      height: "32px",
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      cursor: "pointer"
                    }}
                  >
                    <X size={16} style={{ color: "#111827" }} />
                  </button>
                </div>

                <div className="confirmation-badge-pill">
                  <CheckCircle2 size={13} />
                  <span>Sent</span>
                </div>

                <div className="confirmation-icon-ring">
                  <Check size={32} strokeWidth={3} />
                </div>

                <h3 className="confirmation-title">Transfer Complete</h3>
                <p className="confirmation-subtitle">
                  Sent to{" "}
                  <strong style={{ color: "#111827" }}>
                    {transferReceiptDetails.recipientName}
                  </strong>
                </p>

                <div className="confirmation-amount-card">
                  <span className="confirmation-amount-kicker">Amount</span>
                  <div className="confirmation-amount-value">
                    ₦
                    {Number(transferReceiptDetails.amount).toLocaleString(
                      undefined,
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      }
                    )}
                  </div>
                </div>

                <div className="confirmation-summary-box">
                  <div className="confirmation-summary-row">
                    <span>Recipient</span>
                    <strong>{transferReceiptDetails.recipientName}</strong>
                  </div>
                  <div className="confirmation-summary-row">
                    <span>Bank</span>
                    <strong>{transferReceiptDetails.bankName}</strong>
                  </div>
                  <div className="confirmation-summary-row">
                    <span>Account</span>
                    <strong style={{ fontFamily: "monospace" }}>
                      {transferReceiptDetails.accountNumber}
                    </strong>
                  </div>
                  <div className="confirmation-summary-row">
                    <span>Reference</span>
                    <strong
                      style={{ fontFamily: "monospace", fontSize: "11px" }}
                    >
                      {transferReceiptDetails.reference}
                    </strong>
                  </div>
                </div>

                <div className="confirmation-actions">
                  <button
                    type="button"
                    className="elite-action-btn light"
                    style={{ flex: 1, height: "42px" }}
                    onClick={() => {
                      const receiptTx = transferReceiptDetails.txRecord;
                      closeTransferModalSleekly();
                      if (receiptTx) {
                        setTimeout(() => setSelectedReceiptTx(receiptTx), 290);
                      }
                    }}
                  >
                    <FileText size={14} /> <span>Receipt</span>
                  </button>
                  <button
                    type="button"
                    className="elite-action-btn primary"
                    style={{ flex: 1, height: "42px" }}
                    onClick={closeTransferModalSleekly}
                  >
                    <span>Done</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "16px"
                  }}
                >
                  <div>
                    <h2
                      style={{
                        fontSize: "18px",
                        fontWeight: "900",
                        color: "#111827",
                        margin: 0
                      }}
                    >
                      Send Money
                    </h2>
                    <p
                      style={{
                        fontSize: "11.5px",
                        color: "#6b7280",
                        margin: "2px 0 0"
                      }}
                    >
                      Bank transfer via Kuda
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeTransferModalSleekly}
                    aria-label="Close"
                    style={{
                      background: "#f3f0ea",
                      border: 0,
                      width: "32px",
                      height: "32px",
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      cursor: "pointer"
                    }}
                  >
                    <X size={16} style={{ color: "#111" }} />
                  </button>
                </div>

                <form
                  onSubmit={handleTransferSubmit}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px"
                  }}
                >
                  {savedBeneficiaries.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px"
                      }}
                    >
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: "800",
                          color: "#6b7280",
                          textTransform: "uppercase"
                        }}
                      >
                        Saved
                      </span>
                      <div
                        style={{
                          display: "flex",
                          gap: "6px",
                          overflowX: "auto",
                          paddingBottom: "2px"
                        }}
                      >
                        {savedBeneficiaries.map((ben, idx) => {
                          const isSelected =
                            transferForm.accountNumber === ben.accountNumber &&
                            selectedBank?.bankCode === ben.bank?.bankCode;
                          return (
                            <div
                              key={`${ben.accountNumber}-${
                                ben.bank?.bankCode || idx
                              }-${idx}`}
                              onClick={() => handleQuickSelectBeneficiary(ben)}
                              className={`ben-chip ${
                                isSelected ? "active" : ""
                              }`}
                            >
                              <UserCheck
                                size={12}
                                style={{ color: "#059669" }}
                              />
                              <span>{ben.beneficiaryName.split(" ")[0]}</span>
                              <span
                                className="ben-chip-remove"
                                onClick={(e) =>
                                  removeSavedBeneficiary(
                                    e,
                                    ben.accountNumber,
                                    ben.bank?.bankCode
                                  )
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

                  <div style={{ position: "relative" }} ref={bankDropdownRef}>
                    <label
                      style={{
                        fontSize: "12px",
                        fontWeight: "700",
                        marginBottom: "4px",
                        display: "block",
                        color: "#374151"
                      }}
                    >
                      Bank
                    </label>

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
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: "11px",
                        border: "1px solid #dcd6cd",
                        background: "#fff",
                        cursor: "pointer",
                        fontSize: "13px"
                      }}
                    >
                      <span
                        style={{
                          color: selectedBank ? "#111" : "#9ca3af",
                          fontWeight: selectedBank ? "600" : "400"
                        }}
                      >
                        {selectedBank ? selectedBank.bankName : "Select bank"}
                      </span>
                      <ChevronDown size={16} style={{ color: "#666" }} />
                    </div>

                    {isBankDropdownOpen && (
                      <div
                        style={{
                          position: "absolute",
                          top: "calc(100% + 6px)",
                          left: 0,
                          right: 0,
                          background: "#fff",
                          border: "1px solid #dcd6cd",
                          borderRadius: "12px",
                          boxShadow: "0 12px 30px rgba(0, 0, 0, 0.14)",
                          zIndex: 50,
                          maxHeight: "220px",
                          display: "flex",
                          flexDirection: "column",
                          overflow: "hidden"
                        }}
                      >
                        <div
                          style={{
                            padding: "8px 10px",
                            borderBottom: "1px solid #eee",
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            background: "#faf8f5"
                          }}
                        >
                          <Search size={15} style={{ color: "#888" }} />
                          <input
                            type="text"
                            placeholder="Search bank..."
                            value={bankSearch}
                            onChange={(e) => handleBankSearch(e.target.value)}
                            autoFocus
                            style={{
                              border: "none",
                              outline: "none",
                              background: "transparent",
                              width: "100%",
                              fontSize: "15px"
                            }}
                          />
                        </div>

                        <div style={{ overflowY: "auto", maxHeight: "165px" }}>
                          {filteredBanks.length === 0 ? (
                            <div
                              style={{
                                padding: "12px",
                                textAlign: "center",
                                fontSize: "12px",
                                color: "#6b7280"
                              }}
                            >
                              No banks found
                            </div>
                          ) : (
                            filteredBanks.map((b, i) => (
                              <div
                                key={`${b.bankCode}-${i}`}
                                onClick={() => selectBank(b)}
                                style={{
                                  padding: "9px 12px",
                                  fontSize: "12px",
                                  cursor: "pointer",
                                  borderBottom: "1px solid #f5f3ef",
                                  background:
                                    selectedBank?.bankCode === b.bankCode
                                      ? "#f7f2ed"
                                      : "transparent",
                                  fontWeight:
                                    selectedBank?.bankCode === b.bankCode
                                      ? "700"
                                      : "400"
                                }}
                              >
                                {b.bankName}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      style={{
                        fontSize: "12px",
                        fontWeight: "700",
                        marginBottom: "4px",
                        display: "block",
                        color: "#374151"
                      }}
                    >
                      Account Number
                    </label>
                    <input
                      type="text"
                      maxLength="10"
                      placeholder="10 digits"
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "11px",
                        border: "1px solid #dcd6cd",
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                      value={transferForm.accountNumber}
                      onChange={(e) =>
                        handleAccountNumberChange(e.target.value)
                      }
                      required
                    />
                  </div>

                  {verifyingName && (
                    <div
                      style={{
                        fontSize: "12px",
                        color: "#6b7280",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                    >
                      <RefreshCcw size={13} className="spin" /> Verifying...
                    </div>
                  )}

                  {beneficiaryName && (
                    <div
                      style={{
                        padding: "9px 12px",
                        background: "#d1fae5",
                        borderRadius: "10px",
                        color: "#065f46",
                        fontSize: "12px",
                        fontWeight: "700",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                    >
                      <Check size={14} /> {beneficiaryName}
                    </div>
                  )}

                  <div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "4px"
                      }}
                    >
                      <label
                        style={{
                          fontSize: "12px",
                          fontWeight: "700",
                          color: "#374151"
                        }}
                      >
                        Amount (₦)
                      </label>
                      <span
                        style={{
                          fontSize: "11px",
                          color: "#6b7280",
                          fontWeight: "600"
                        }}
                      >
                        Bal: ₦
                        {Number(
                          balanceData.walletBalance || 0
                        ).toLocaleString()}
                      </span>
                    </div>

                    <input
                      type="number"
                      placeholder="0.00"
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "11px",
                        border: "1px solid #dcd6cd",
                        outline: "none",
                        marginBottom: "8px",
                        boxSizing: "border-box"
                      }}
                      value={transferForm.amount}
                      onChange={(e) =>
                        setTransferForm({
                          ...transferForm,
                          amount: e.target.value
                        })
                      }
                      required
                    />

                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {[5000, 10000, 25000, 50000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() =>
                            setTransferForm((prev) => ({
                              ...prev,
                              amount: String(amt)
                            }))
                          }
                          style={{
                            padding: "4px 9px",
                            background: "#f3f0ea",
                            border: "1px solid #e5e0d8",
                            borderRadius: "8px",
                            fontSize: "11px",
                            fontWeight: "700",
                            color: "#374151",
                            cursor: "pointer"
                          }}
                        >
                          ₦{amt.toLocaleString()}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setTransferForm((prev) => ({
                            ...prev,
                            amount: String(balanceData.walletBalance || 0)
                          }))
                        }
                        style={{
                          padding: "4px 9px",
                          background: "#202633",
                          border: "none",
                          borderRadius: "8px",
                          fontSize: "11px",
                          fontWeight: "700",
                          color: "#fff",
                          cursor: "pointer"
                        }}
                      >
                        Max
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      style={{
                        fontSize: "12px",
                        fontWeight: "700",
                        marginBottom: "4px",
                        display: "block",
                        color: "#374151"
                      }}
                    >
                      Note (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="CardNext Payout"
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "11px",
                        border: "1px solid #dcd6cd",
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                      value={transferForm.narration}
                      onChange={(e) =>
                        setTransferForm({
                          ...transferForm,
                          narration: e.target.value
                        })
                      }
                    />
                  </div>

                  {transferError && (
                    <div
                      style={{
                        padding: "9px 12px",
                        background: "#fee2e2",
                        color: "#991b1b",
                        borderRadius: "10px",
                        fontSize: "12px",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        fontWeight: "600"
                      }}
                    >
                      <ShieldAlert size={15} /> {transferError}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="elite-action-btn primary"
                    disabled={transferring || !beneficiaryName}
                    style={{ height: "42px", marginTop: "2px" }}
                  >
                    {transferring ? "Sending..." : "Send Money"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {!isGuest && selectedReceiptTx && (
        <div
          className="elite-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedReceiptTx(null);
          }}
        >
          <div className="elite-modal" style={{ maxWidth: "400px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "16px"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "10px",
                    background: isCreditTx(selectedReceiptTx.type)
                      ? "#d1fae5"
                      : "#fee2e2",
                    display: "grid",
                    placeItems: "center",
                    color: isCreditTx(selectedReceiptTx.type)
                      ? "#065f46"
                      : "#991b1b"
                  }}
                >
                  {isCreditTx(selectedReceiptTx.type) ? (
                    <ArrowDownLeft size={17} />
                  ) : (
                    <ArrowUpRight size={17} />
                  )}
                </div>
                <div>
                  <h3
                    style={{
                      fontSize: "15px",
                      fontWeight: "900",
                      color: "#111827",
                      margin: 0
                    }}
                  >
                    CardNEXT Invoice
                  </h3>
                  <span style={{ fontSize: "11px", color: "#6b7280" }}>
                    Receipt
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceiptTx(null)}
                aria-label="Close"
                style={{
                  background: "#f3f0ea",
                  border: 0,
                  width: "30px",
                  height: "30px",
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer"
                }}
              >
                <X size={15} style={{ color: "#111" }} />
              </button>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                padding: "14px",
                background: "#fcfbf9",
                borderRadius: "12px",
                border: "1px solid #eae5de"
              }}
            >
              <div
                style={{
                  textAlign: "center",
                  paddingBottom: "10px",
                  borderBottom: "1px dashed #dcd6cd"
                }}
              >
                <h2
                  style={{
                    fontSize: "24px",
                    fontWeight: "900",
                    color: isCreditTx(selectedReceiptTx.type)
                      ? "#059669"
                      : "#111827",
                    margin: 0
                  }}
                >
                  {isCreditTx(selectedReceiptTx.type) ? "+" : "-"}
                  {formatCurrencyValue(Number(selectedReceiptTx.amount))}
                </h2>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "7px",
                  fontSize: "12px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#6b7280" }}>Type</span>
                  <strong style={{ color: "#111827" }}>
                    {formatTxLabel(selectedReceiptTx)}
                  </strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "10px"
                  }}
                >
                  <span style={{ color: "#6b7280" }}>Ref</span>
                  <strong
                    style={{
                      fontFamily: "monospace",
                      color: "#111827",
                      wordBreak: "break-all",
                      textAlign: "right"
                    }}
                  >
                    {selectedReceiptTx.reference}
                  </strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "10px"
                  }}
                >
                  <span style={{ color: "#6b7280" }}>Date</span>
                  <strong style={{ color: "#111827", textAlign: "right" }}>
                    {new Date(
                      selectedReceiptTx.created_at || Date.now()
                    ).toLocaleString()}
                  </strong>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="elite-action-btn dark"
              style={{ width: "100%", height: "40px", marginTop: "12px" }}
              onClick={() => handleDownloadCardNextInvoice(selectedReceiptTx)}
            >
              {downloadedInvoiceRef ===
              (selectedReceiptTx.reference || selectedReceiptTx.id) ? (
                <>
                  <Check size={14} /> <span>Saved</span>
                </>
              ) : (
                <>
                  <Download size={14} /> <span>Download Invoice</span>
                </>
              )}
            </button>

            <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
              <button
                type="button"
                className="elite-action-btn light"
                style={{ flex: 1, height: "40px" }}
                onClick={() => handleCopy(selectedReceiptTx.reference)}
              >
                <Copy size={14} /> <span>Copy Ref</span>
              </button>
              <button
                type="button"
                className="elite-action-btn primary"
                style={{ flex: 1, height: "40px" }}
                onClick={() => {
                  setTsqRef(selectedReceiptTx.reference);
                  setSelectedReceiptTx(null);
                  setShowTsqModal(true);
                }}
              >
                <Activity size={14} /> <span>TSQ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TSQ Modal */}
      {!isGuest && showTsqModal && (
        <div
          className="elite-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowTsqModal(false);
          }}
        >
          <div className="elite-modal">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "16px"
              }}
            >
              <div>
                <h2
                  style={{
                    fontSize: "18px",
                    fontWeight: "900",
                    color: "#111827",
                    margin: 0
                  }}
                >
                  Transaction Status
                </h2>
                <p
                  style={{
                    fontSize: "11.5px",
                    color: "#6b7280",
                    margin: "2px 0 0"
                  }}
                >
                  Query Kuda status by reference
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTsqModal(false)}
                aria-label="Close"
                style={{
                  background: "#f3f0ea",
                  border: 0,
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer"
                }}
              >
                <X size={16} style={{ color: "#111" }} />
              </button>
            </div>

            <form
              onSubmit={handleTsqCheck}
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <div>
                <label
                  style={{
                    fontSize: "12px",
                    fontWeight: "700",
                    marginBottom: "4px",
                    display: "block",
                    color: "#374151"
                  }}
                >
                  Reference
                </label>
                <input
                  type="text"
                  placeholder="e.g. tf_170923849"
                  style={{
                    width: "100%",
                    padding: "11px 12px",
                    borderRadius: "11px",
                    border: "1px solid #dcd6cd",
                    outline: "none",
                    boxSizing: "border-box"
                  }}
                  value={tsqRef}
                  onChange={(e) => setTsqRef(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                className="elite-action-btn dark"
                style={{ height: "42px" }}
                disabled={checkingTsq}
              >
                {checkingTsq ? "Checking..." : "Check Status"}
              </button>
            </form>

            {tsqResult && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "12px",
                  background: "#f8fafc",
                  borderRadius: "10px",
                  fontSize: "11px",
                  fontFamily: "monospace",
                  maxHeight: "180px",
                  overflowY: "auto",
                  border: "1px solid #e2e8f0"
                }}
              >
                <pre style={{ margin: 0 }}>
                  {JSON.stringify(tsqResult, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}