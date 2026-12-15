// CryptoRwa.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { TOOL_CURRENCIES } from "./Tools";
import {
  ShieldCheck,
  Check,
  X,
  Wallet,
  Network,
  ArrowUpRight,
  ArrowDownLeft,
  Search,
  Copy,
  Coins,
  ChevronDown,
  Loader2,
  AlertCircle,
  Sparkles,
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

const DISPLAY_CURRENCY_STORAGE_KEY = "cardnext_display_currency";
const DISPLAY_CURRENCY_CHANGED_EVENT = "cardnext:display-currency-changed";
const AVAILABLE_CURRENCIES = Array.isArray(TOOL_CURRENCIES)
  ? TOOL_CURRENCIES
  : [];
const FALLBACK_CURRENCY =
  AVAILABLE_CURRENCIES.find((item) => item.currency === "NGN") ||
  AVAILABLE_CURRENCIES[0];

function getCurrencyByCode(code) {
  return (
    AVAILABLE_CURRENCIES.find((item) => item.currency === code) ||
    FALLBACK_CURRENCY
  );
}

function readStoredDisplayCurrency() {
  if (typeof window === "undefined") return FALLBACK_CURRENCY;
  try {
    return getCurrencyByCode(
      window.localStorage.getItem(DISPLAY_CURRENCY_STORAGE_KEY)
    );
  } catch {
    return FALLBACK_CURRENCY;
  }
}



const QUICK_FIAT_AMOUNTS = [10000, 25000, 50000, 100000];

const NON_CRYPTO_KEYWORDS = [
  "airtime",
  "data",
  "electricity",
  "electric",
  "power",
  "cable",
  "tv",
  "betting",
  "flight",
  "esim",
  "gift card",
  "giftcard",
  "epin",
  "education",
  "bank transfer",
  "kuda",
  "cardnext transfer",
];

function isCryptoOrRwaTransaction(tx, assetSymbols = []) {
  if (!tx || typeof tx !== "object") return false;

  const combinedText = [
    tx.category,
    tx.service,
    tx.product,
    tx.type,
    tx.title,
    tx.description,
    tx.asset,
    tx.assetSymbol,
    tx.symbol,
    tx.network,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (!combinedText) return false;

  if (NON_CRYPTO_KEYWORDS.some((kw) => combinedText.includes(kw))) {
    return false;
  }

  if (
    combinedText.includes("crypto") ||
    combinedText.includes("rwa") ||
    combinedText.includes("token") ||
    combinedText.includes("usdt") ||
    combinedText.includes("usdc") ||
    combinedText.includes("btc") ||
    combinedText.includes("eth") ||
    combinedText.includes("sol") ||
    combinedText.includes("onchain") ||
    combinedText.includes("on-chain") ||
    combinedText.includes("vault")
  ) {
    return true;
  }

  const normalizedSymbols = assetSymbols
    .map((s) => String(s || "").trim().toLowerCase())
    .filter((s) => s.length >= 2);

  return normalizedSymbols.some((sym) => {
    const regex = new RegExp(`(^|[^a-z0-9])${sym}([^a-z0-9]|$)`, "i");
    return regex.test(combinedText);
  });
}

function resolveCurrentUserId(currentUser) {
  if (
    currentUser &&
    typeof currentUser === "object" &&
    currentUser.id != null &&
    currentUser.id !== ""
  ) {
    return String(currentUser.id);
  }
  try {
    const id = localStorage.getItem("userId");
    if (id && id !== "null" && id !== "undefined") return id;
  } catch {
    // Ignore storage errors
  }
  return null;
}

export default function CryptoRwaPage({
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth,
  globalCurrency,
  onGlobalCurrencyChange,
  convertFromUSD,
  convertFromNGN,
  convertToUSD,
  formatDisplayCurrencyFromUSD,
}) {
  const [userId, setUserId] = useState(() => resolveCurrentUserId(currentUser));
  const [cryptoAssets, setCryptoAssets] = useState([]);
  const [isLoadingAssets, setIsLoadingAssets] = useState(true);
  const [isServiceActive, setIsServiceActive] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [tradeType, setTradeType] = useState("Buy");
  const [selectedNetwork, setSelectedNetwork] = useState("");
  const [amount, setAmount] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState("");
  const [successModal, setSuccessModal] = useState(false);
  const [lastReceiptSummary, setLastReceiptSummary] = useState(null);
  const [depositAddressGenerated, setDepositAddressGenerated] = useState(false);
  const [generatedAddressData, setGeneratedAddressData] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const [fallbackCurrency, setFallbackCurrency] = useState(readStoredDisplayCurrency);
  const [isCurrencyDropdownOpen, setIsCurrencyDropdownOpen] = useState(false);
  const currencyDropdownRef = useRef(null);
  const focusPaneRef = useRef(null);

  const [baseNetWorthUSD, setBaseNetWorthUSD] = useState(0);
  const [baseLiquidityUSD, setBaseLiquidityUSD] = useState(0);
  const [recentTransactions, setRecentTransactions] = useState([]);

  const isControlledCurrency = Boolean(globalCurrency?.currency);
  const activeCurrencyConfig = isControlledCurrency
    ? getCurrencyByCode(globalCurrency.currency)
    : fallbackCurrency;
  const currentCurrency = activeCurrencyConfig.currency;

  useEffect(() => {
    if (isControlledCurrency || typeof window === "undefined") return undefined;

    const syncCurrency = (event) => {
      const nextCode =
        event?.detail?.currency ||
        (() => {
          try {
            return window.localStorage.getItem(DISPLAY_CURRENCY_STORAGE_KEY);
          } catch {
            return null;
          }
        })();
      setFallbackCurrency(getCurrencyByCode(nextCode));
    };

    window.addEventListener(DISPLAY_CURRENCY_CHANGED_EVENT, syncCurrency);
    window.addEventListener("storage", syncCurrency);
    syncCurrency();
    return () => {
      window.removeEventListener(DISPLAY_CURRENCY_CHANGED_EVENT, syncCurrency);
      window.removeEventListener("storage", syncCurrency);
    };
  }, [isControlledCurrency]);

  const handleCurrencyChange = useCallback((currency) => {
    const nextCurrency = getCurrencyByCode(currency);
    if (typeof onGlobalCurrencyChange === "function") {
      onGlobalCurrencyChange(nextCurrency);
    } else {
      setFallbackCurrency(nextCurrency);
      try {
        window.localStorage.setItem(
          DISPLAY_CURRENCY_STORAGE_KEY,
          nextCurrency.currency
        );
        window.dispatchEvent(
          new CustomEvent(DISPLAY_CURRENCY_CHANGED_EVENT, {
            detail: { currency: nextCurrency.currency },
          })
        );
      } catch {
        // The selected currency remains active for this mounted page.
      }
    }
    setIsCurrencyDropdownOpen(false);
  }, [onGlobalCurrencyChange]);

  const isSignedIn = Boolean(!isGuestPreview && userId);

  const promptSignIn = useCallback(
    (label = "Crypto & RWA transactions") => {
      if (typeof onGuestAction === "function") {
        onGuestAction(label);
        return;
      }
      if (typeof onRequireAuth === "function") {
        onRequireAuth();
        return;
      }
      setActionError("Please sign in or sign up to access transactions.");
    },
    [onGuestAction, onRequireAuth]
  );

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        currencyDropdownRef.current &&
        !currencyDropdownRef.current.contains(event.target)
      ) {
        setIsCurrencyDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isSignedIn && selectedAsset && focusPaneRef.current) {
      try {
        focusPaneRef.current.scrollIntoView({
          behavior: "smooth",
          block: "center",
          inline: "center",
        });
      } catch {
        // Ignore scroll errors in non-browser environments
      }
    }
  }, [isSignedIn, selectedAsset, tradeType]);

  useEffect(() => {
    const activeUserId = resolveCurrentUserId(currentUser);
    setUserId(activeUserId);

    let loadedSymbols = [];

    setIsLoadingAssets(true);
    fetch(`${API_BASE}/api/crypto/assets`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data.data) {
          const rawAssets = Array.isArray(data.data)
            ? data.data
            : data.data.data || [];
          if (rawAssets.length > 0) {
            const formattedAssets = rawAssets.map((item, idx) => {
              const sym = (item.symbol || "AST").toUpperCase();
              const parsedPrice = Number(item.price_usd ?? item.basePriceUSD);
              const fallbackFromMin = item.min_deposit_usd
                ? Number(item.min_deposit_usd) * 100
                : 1000;
              return {
                id: `${sym.toLowerCase()}-${idx}`,
                name: item.name || sym,
                symbol: sym,
                basePriceUSD:
                  Number.isFinite(parsedPrice) && parsedPrice > 0
                    ? parsedPrice
                    : fallbackFromMin,
                change: item.change_24h || item.change || "+0.0%",
                balance: `0.000 ${sym}`,
                icon: sym.slice(0, 1),
                networks: Array.isArray(item.networks)
                  ? item.networks.map((netSlug) => ({
                      label:
                        typeof netSlug === "string"
                          ? netSlug.toUpperCase()
                          : netSlug?.label || String(netSlug),
                      value:
                        typeof netSlug === "string"
                          ? netSlug
                          : netSlug?.value || String(netSlug),
                    }))
                  : [],
              };
            });
            loadedSymbols = formattedAssets.map((a) => a.symbol);
            setCryptoAssets(formattedAssets);
            setRecentTransactions((prev) =>
              prev.filter((tx) => isCryptoOrRwaTransaction(tx, loadedSymbols))
            );
            setIsServiceActive(true);
          } else {
            setIsServiceActive(false);
          }
        } else {
          setIsServiceActive(false);
        }
      })
      .catch((err) => {
        console.error("Gateway connection error:", err);
        setIsServiceActive(false);
      })
      .finally(() => {
        setIsLoadingAssets(false);
      });

    if (isGuestPreview || !activeUserId) {
      setBaseNetWorthUSD(0);
      setBaseLiquidityUSD(0);
      setRecentTransactions([]);
      return;
    }

    const encodedUserId = encodeURIComponent(activeUserId);

    fetch(`${API_BASE}/api/wallet/balance/${encodedUserId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.success) {
          const balance = Number(data.walletBalance || 0);
          setBaseNetWorthUSD(convertFromNGN(balance, getCurrencyByCode("USD")));
          setBaseLiquidityUSD(convertFromNGN(balance, getCurrencyByCode("USD")));
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/wallet/transactions/${encodedUserId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.transactions)) {
          const cryptoOnly = data.transactions.filter((tx) =>
            isCryptoOrRwaTransaction(tx, loadedSymbols)
          );
          setRecentTransactions(cryptoOnly);
        }
      })
      .catch(() => {});
  }, [currentUser, isGuestPreview]);

  const formatCurrencyValue = useCallback(
    (amountUSD) =>
      formatDisplayCurrencyFromUSD(amountUSD, activeCurrencyConfig),
    [formatDisplayCurrencyFromUSD, activeCurrencyConfig]
  );

  const tradeQuote = useMemo(() => {
    const numericAmt = Number(amount);
    if (!selectedAsset || !Number.isFinite(numericAmt) || numericAmt <= 0) {
      return {
        numericAmt: 0,
        estimatedAssetQty: 0,
        unitPriceInCurrency: 0,
        fiatEquivalent: 0,
      };
    }

    const unitPriceInCurrency =
      convertFromUSD(
        Number(selectedAsset.basePriceUSD || 1000),
        activeCurrencyConfig
      );
    const safeUnitPrice = unitPriceInCurrency > 0 ? unitPriceInCurrency : 1;

    if (tradeType === "Buy") {
      return {
        numericAmt,
        estimatedAssetQty: numericAmt / safeUnitPrice,
        unitPriceInCurrency: safeUnitPrice,
        fiatEquivalent: numericAmt,
      };
    }

    return {
      numericAmt,
      estimatedAssetQty: numericAmt,
      unitPriceInCurrency: safeUnitPrice,
      fiatEquivalent: numericAmt * safeUnitPrice,
    };
  }, [amount, selectedAsset, activeCurrencyConfig, convertFromUSD, tradeType]);

  const appendCryptoLedgerEntry = useCallback(
    (entry) => {
      setRecentTransactions((prev) => [entry, ...prev]);
    },
    []
  );

  const handleActionTrigger = async () => {
    setActionError("");

    if (!isSignedIn || !userId || userId === "null" || userId === "undefined") {
      promptSignIn(`${tradeType} ${selectedAsset?.symbol || "Crypto & RWA"}`);
      return;
    }
    if (!selectedAsset) return;

    if (tradeType === "Deposit") {
      if (!selectedNetwork) {
        setActionError("Select a network to generate a deposit address.");
        return;
      }
      setIsProcessing(true);
      try {
        const response = await fetch(`${API_BASE}/api/crypto/deposit-address`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: Number.isNaN(Number(userId)) ? userId : Number(userId),
            asset: selectedAsset.symbol.toLowerCase(),
            network: selectedNetwork,
          }),
        });
        const result = await response.json().catch(() => null);
        if (response.ok && result?.success) {
          setGeneratedAddressData(result.data || {});
          setDepositAddressGenerated(true);
        } else {
          setActionError(result?.message || "Failed to generate deposit address.");
        }
      } catch (err) {
        console.error("Backend Connection Error:", err);
        setActionError("Unable to reach backend server.");
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    const numericAmt = Number(amount);
    if (!numericAmt || numericAmt <= 0) return;
    setIsProcessing(true);

    try {
      if (tradeType === "Sell") {
        const response = await fetch(`${API_BASE}/api/crypto/sell`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: Number.isNaN(Number(userId)) ? userId : Number(userId),
            assetSymbol: selectedAsset.symbol,
            cryptoAmount: numericAmt,
            fiatCurrency: currentCurrency,
            exchangeRate: convertFromUSD(
              selectedAsset.basePriceUSD,
              activeCurrencyConfig
            ),
          }),
        });
        const result = await response.json().catch(() => null);
        if (response.ok && result?.success) {
          const fiatAmountNGN = convertFromUSD(
            convertToUSD(tradeQuote.fiatEquivalent, activeCurrencyConfig),
            getCurrencyByCode("NGN")
          );
          setLastReceiptSummary({
            mode: "Sell",
            assetSymbol: selectedAsset.symbol,
            assetName: selectedAsset.name,
            amountText: `${numericAmt.toLocaleString()} ${selectedAsset.symbol}`,
            payoutText: `${activeCurrencyConfig.symbol}${tradeQuote.fiatEquivalent.toLocaleString(
              undefined,
              { minimumFractionDigits: 2, maximumFractionDigits: 2 }
            )}`,
          });
          appendCryptoLedgerEntry({
            id: `crypto-sell-${Date.now()}`,
            category: "crypto",
            type: "crypto_sell",
            title: `Sold ${selectedAsset.symbol}`,
            amount: fiatAmountNGN,
            date: new Date().toLocaleDateString(),
          });
          setSuccessModal(true);
        } else {
          setActionError(result?.message || "Trade execution failed.");
        }
      } else {
        await new Promise((resolve) => setTimeout(resolve, 650));
        const paidInNGN = convertFromUSD(
          convertToUSD(numericAmt, activeCurrencyConfig),
          getCurrencyByCode("NGN")
        );
        setLastReceiptSummary({
          mode: "Buy",
          assetSymbol: selectedAsset.symbol,
          assetName: selectedAsset.name,
          amountText: `${activeCurrencyConfig.symbol}${numericAmt.toLocaleString(
            undefined,
            { minimumFractionDigits: 2, maximumFractionDigits: 2 }
          )}`,
          payoutText: `≈ ${tradeQuote.estimatedAssetQty.toLocaleString(
            undefined,
            { minimumFractionDigits: 4, maximumFractionDigits: 6 }
          )} ${selectedAsset.symbol}`,
        });
        appendCryptoLedgerEntry({
          id: `crypto-buy-${Date.now()}`,
          category: "crypto",
          type: "crypto_buy",
          title: `Bought ${selectedAsset.symbol}`,
          amount: paidInNGN,
          date: new Date().toLocaleDateString(),
        });
        setSuccessModal(true);
      }
    } catch (err) {
      console.error("Trade Execution Error:", err);
      setActionError("Network error connecting to trade engine.");
    } finally {
      setIsProcessing(false);
    }
  };

  const closeModal = () => {
    setSelectedAsset(null);
    setAmount("");
    setActionError("");
    setSuccessModal(false);
    setLastReceiptSummary(null);
    setDepositAddressGenerated(false);
    setSelectedNetwork("");
    setGeneratedAddressData(null);
    setCopied(false);
  };

  const filteredAssets = cryptoAssets.filter(
    (item) =>
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.symbol.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const openQuickAction = (type, asset = null) => {
    if (!isSignedIn) {
      const targetSym =
        asset?.symbol || cryptoAssets[0]?.symbol || "Crypto & RWA";
      promptSignIn(`${type} ${targetSym}`);
      return;
    }
    if (!isServiceActive || cryptoAssets.length === 0) return;
    const target = asset || cryptoAssets[0];
    setActionError("");
    setSuccessModal(false);
    setLastReceiptSummary(null);
    setDepositAddressGenerated(false);
    setSelectedAsset(target);
    setTradeType(type);
    setSelectedNetwork(
      type === "Deposit" ? target.networks[0]?.value || "" : ""
    );
  };

  const handleSelectAssetInPane = (asset) => {
    setActionError("");
    setAmount("");
    setDepositAddressGenerated(false);
    setGeneratedAddressData(null);
    setSelectedAsset(asset);
    if (tradeType === "Deposit") {
      setSelectedNetwork(asset.networks?.[0]?.value || "");
    }
  };

  const activeDepositAddress =
    generatedAddressData?.address ||
    generatedAddressData?.deposit_address ||
    "0x713b17849eF98230b412392dCardNextVault";

  return (
    <div className="crypto-workspace-container animate-fade-in">
      <div className="crypto-dashboard-inner">
        <div className="crypto-topbar-row">
          <div className="search-bar-wrap">
            <Search size={15} className="search-ico" />
            <input
              type="text"
              placeholder="Search assets..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="custom-dropdown-container" ref={currencyDropdownRef}>
            <button
              type="button"
              className={`currency-dropdown-toggle ${
                isCurrencyDropdownOpen ? "open" : ""
              }`}
              onClick={() => setIsCurrencyDropdownOpen((v) => !v)}
            >
              <Coins size={14} className="currency-toggle-icon" />
              <span className="currency-display-text">
                {currentCurrency}{" "}
                <small>({activeCurrencyConfig.symbol})</small>
              </span>
              <ChevronDown
                size={13}
                className={`chevron-icon ${
                  isCurrencyDropdownOpen ? "rotate" : ""
                }`}
              />
            </button>

            {isCurrencyDropdownOpen && (
              <div className="currency-dropdown-menu">
                <div className="dropdown-menu-header">Currency</div>
                {AVAILABLE_CURRENCIES.map((curr) => {
                  const code = curr.currency;
                  const isSelected = currentCurrency === code;
                  return (
                    <div
                      key={code}
                      role="button"
                      tabIndex={0}
                      className={`currency-dropdown-item ${
                        isSelected ? "selected" : ""
                      }`}
                      onClick={() => handleCurrencyChange(code)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleCurrencyChange(code);
                        }
                      }}
                    >
                      <div className="currency-info-meta">
                        <strong>{code}</strong>
                        <span>{curr.name}</span>
                      </div>
                      <span className="currency-symbol-tag">{curr.symbol}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="dashboard-grid-body">
          <div className="dashboard-primary-column">
            <div className="row-split-top">
              <div className="vault-glass-card">
                <div className="vault-mesh-glow" />
                <div className="floating-bubble bubble-1" />
                <div className="floating-bubble bubble-2" />

                <div className="card-top-row">
                  <div className="vault-currency-badge">
                    <span className="badge-currency-code">{currentCurrency}</span>
                  </div>
                  <div className="card-brand-emblem">
                    <span
                      className={`emblem-dot ${
                        isServiceActive ? "" : "inactive-dot"
                      }`}
                    />
                    <span className="emblem-text">
                      {isServiceActive ? "VAULT" : "OFFLINE"}
                    </span>
                  </div>
                </div>

                <div className="card-mid-row">
                  <small>Net Worth</small>
                  <h3 className="vault-balance-display">
                    {formatCurrencyValue(baseNetWorthUSD)}
                  </h3>
                </div>

                <div className="card-bot-row">
                  <div className="holder-meta">
                    <span>Holder</span>
                    <strong>
                      {isSignedIn ? "CARDNEXT USER" : "GUEST PREVIEW"}
                    </strong>
                  </div>
                  <div
                    className={`vault-status-badge ${
                      isServiceActive ? "" : "inactive-badge"
                    }`}
                  >
                    <ShieldCheck size={11} />{" "}
                    <span>{isServiceActive ? "Active" : "Offline"}</span>
                  </div>
                </div>
              </div>

              <div className="categories-card">
                <div className="card-section-title">
                  <span>Actions</span>
                </div>
                <div className="category-actions-grid">
                  <div
                    role="button"
                    tabIndex={0}
                    className="cat-item"
                    onClick={() => openQuickAction("Buy")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openQuickAction("Buy");
                      }
                    }}
                  >
                    <div className="cat-ico">
                      <ArrowDownLeft size={15} />
                    </div>
                    <span>Buy</span>
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    className="cat-item"
                    onClick={() => openQuickAction("Sell")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openQuickAction("Sell");
                      }
                    }}
                  >
                    <div className="cat-ico">
                      <ArrowUpRight size={15} />
                    </div>
                    <span>Sell</span>
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    className="cat-item"
                    onClick={() => openQuickAction("Deposit")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openQuickAction("Deposit");
                      }
                    }}
                  >
                    <div className="cat-ico">
                      <Wallet size={15} />
                    </div>
                    <span>Deposit</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="row-split-bottom">
              <div className="widget-card">
                <div className="card-section-title">
                  <span>Assets</span>
                  <span className="more-link">
                    {isServiceActive ? "Live" : "Offline"}
                  </span>
                </div>
                <div className="mini-asset-list no-scrollbar">
                  {isLoadingAssets ? (
                    <div className="empty-state-box">
                      <Loader2 size={15} className="spinning-loader" />{" "}
                      <span>Loading...</span>
                    </div>
                  ) : !isServiceActive ? (
                    <div className="service-inactive-box">
                      <AlertCircle size={18} className="inactive-warn-ico" />
                      <div>
                        <strong>Gateway Offline</strong>
                        <p>Crypto service is currently unavailable.</p>
                      </div>
                    </div>
                  ) : filteredAssets.length > 0 ? (
                    filteredAssets.map((item) => (
                      <div
                        role="button"
                        tabIndex={0}
                        className="mini-asset-row"
                        key={item.id}
                        onClick={() => openQuickAction("Buy", item)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openQuickAction("Buy", item);
                          }
                        }}
                      >
                        <div className="left-info">
                          <span className="symbol-badge">{item.icon}</span>
                          <div>
                            <strong>{item.name}</strong>
                            <small>
                              {item.symbol} · {(item.networks || []).length} nets
                            </small>
                          </div>
                        </div>
                        <div className="right-info">
                          <strong>{item.symbol}</strong>
                          <span className="pos-gain">{item.change}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="empty-state-box">No assets found.</div>
                  )}
                </div>
              </div>

              <div className="widget-card">
                <div className="card-section-title">
                  <span>Crypto Activity</span>
                  <span className="more-link">Crypto & RWA</span>
                </div>
                <div className="mini-tx-list no-scrollbar">
                  {recentTransactions.length > 0 ? (
                    recentTransactions.map((tx, idx) => {
                      const txType = (tx.type || "").toLowerCase();
                      const isCredit = [
                        "deposit",
                        "credit",
                        "crypto_deposit",
                        "crypto_sell",
                      ].includes(txType);
                      const Icon = isCredit ? ArrowDownLeft : ArrowUpRight;
                      return (
                        <div
                          className="mini-tx-row"
                          key={tx.id || tx.reference || idx}
                        >
                          <div className="tx-ico-wrap">
                            <Icon size={13} />
                          </div>
                          <div className="tx-info">
                            <strong>
                              {tx.title || tx.type || "Crypto Order"}
                            </strong>
                            <small>
                              {tx.date ||
                                (tx.created_at
                                  ? new Date(tx.created_at).toLocaleDateString()
                                  : "")}
                            </small>
                          </div>
                          <span
                            className={`tx-amt ${
                              isCredit ? "credit" : "neutral"
                            }`}
                          >
                            {isCredit ? "+" : "-"}
                            {formatCurrencyValue(
                              convertFromNGN(Number(tx.amount || 0), getCurrencyByCode("USD"))
                            )}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="empty-state-box">
                      {isSignedIn
                        ? "No crypto or RWA transactions yet."
                        : "Sign in to view your crypto & RWA activity."}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="dashboard-stats-column">
            <div className="stats-panel-card">
              <div className="card-section-title">
                <span>Liquidity</span>
              </div>
              <div className="stats-circle-wrap">
                <div className="circular-progress-ring">
                  <div className="ring-inner">
                    <small>Available</small>
                    <h3 className="liquidity-val-display">
                      {formatCurrencyValue(baseLiquidityUSD)}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="stats-chart-section">
                <div className="chart-header-row">
                  <span>Yield</span>
                  <span className="yield-tag">0.0% APY</span>
                </div>
                <div className="bar-graph-container">
                  <div className="bar-col" style={{ height: "20%" }} />
                  <div className="bar-col" style={{ height: "20%" }} />
                  <div className="bar-col" style={{ height: "20%" }} />
                  <div className="bar-col active" style={{ height: "25%" }} />
                  <div className="bar-col" style={{ height: "20%" }} />
                  <div className="bar-col" style={{ height: "20%" }} />
                </div>
                <div className="chart-months-row">
                  <span>Jan</span>
                  <span>Feb</span>
                  <span>Mar</span>
                  <span>Apr</span>
                  <span>May</span>
                  <span>Jun</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isSignedIn && selectedAsset && (
        <div
          className="modal-overlay center-focus-overlay animate-fade-in"
          onClick={closeModal}
        >
          <div
            ref={focusPaneRef}
            className="modal luxury-modal centered-focus-pane animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-title-group">
                <div className="modal-kicker-row">
                  <span className="modal-kicker">{currentCurrency} DESK</span>
                  <span className="modal-asset-chip">{selectedAsset.symbol}</span>
                </div>
                <h2>
                  {tradeType === "Deposit"
                    ? `Deposit ${selectedAsset.name}`
                    : `${tradeType} ${selectedAsset.name}`}
                </h2>
                <p>
                  {(selectedAsset.networks || []).length} supported networks ·
                  Focused order desk
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={closeModal}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-scrollable-body no-scrollbar">
              {successModal ? (
                <div className="success-state-container animate-pop">
                  <div className="success-icon-glow-ring">
                    <div className="success-icon-inner">
                      <Check size={28} strokeWidth={2.8} />
                    </div>
                  </div>
                  <div className="success-text-block">
                    <h3>
                      {lastReceiptSummary?.mode === "Sell"
                        ? "Sale Submitted"
                        : "Order Executed"}
                    </h3>
                    <p>
                      {lastReceiptSummary
                        ? `${lastReceiptSummary.amountText} → ${lastReceiptSummary.payoutText}`
                        : "Your crypto vault balances are up to date."}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="modal-submit premium-btn success-action-btn"
                    onClick={closeModal}
                  >
                    Done
                  </button>
                </div>
              ) : depositAddressGenerated ? (
                <div className="success-state-box animate-pop">
                  <div className="deposit-vault-card">
                    <div className="vault-glow-accent" />
                    <div className="deposit-header-tag">
                      <span className="asset-badge-mini">
                        {selectedAsset.symbol}
                      </span>
                      <span className="network-tag-badge">
                        Network: <b>{selectedNetwork.toUpperCase()}</b>
                      </span>
                    </div>

                    <div className="address-display-area">
                      <small>Dedicated Deposit Address</small>
                      <code>{activeDepositAddress}</code>
                    </div>

                    <button
                      type="button"
                      className={`copy-address-btn ${
                        copied ? "copied-state" : ""
                      }`}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            activeDepositAddress
                          );
                        } catch {}
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                    >
                      <Copy
                        size={13}
                        style={{
                          marginRight: "5px",
                          display: "inline",
                          verticalAlign: "middle",
                        }}
                      />
                      {copied ? "Copied to clipboard" : "Copy Deposit Address"}
                    </button>
                  </div>

                  <div className="vault-info-banner">
                    <ShieldCheck size={14} className="banner-ico" />
                    <span>
                      Send only <b>{selectedAsset.symbol}</b> over{" "}
                      <b>{selectedNetwork.toUpperCase()}</b> to avoid permanent
                      loss.
                    </span>
                  </div>

                  <button
                    type="button"
                    className="modal-submit premium-btn"
                    onClick={closeModal}
                    style={{ marginTop: "14px" }}
                  >
                    Done
                  </button>
                </div>
              ) : (
                <div className="trade-pane-stack">
                  <div className="trip-tabs" role="tablist" aria-label="Order side">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tradeType === "Buy"}
                      className={tradeType === "Buy" ? "active" : ""}
                      onClick={() => {
                        setActionError("");
                        setTradeType("Buy");
                      }}
                    >
                      Buy
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tradeType === "Sell"}
                      className={tradeType === "Sell" ? "active" : ""}
                      onClick={() => {
                        setActionError("");
                        setTradeType("Sell");
                      }}
                    >
                      Sell
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tradeType === "Deposit"}
                      className={tradeType === "Deposit" ? "active" : ""}
                      onClick={() => {
                        setActionError("");
                        setTradeType("Deposit");
                        if (selectedAsset.networks.length > 0) {
                          setSelectedNetwork(selectedAsset.networks[0].value);
                        }
                      }}
                    >
                      Deposit
                    </button>
                  </div>

                  {cryptoAssets.length > 1 && (
                    <div className="pane-asset-switcher">
                      <span className="field-sub-label">Asset</span>
                      <div className="pane-asset-pills no-scrollbar">
                        {cryptoAssets.slice(0, 6).map((asset) => {
                          const active = asset.id === selectedAsset.id;
                          return (
                            <button
                              key={asset.id}
                              type="button"
                              className={`pane-asset-pill ${
                                active ? "active" : ""
                              }`}
                              onClick={() => handleSelectAssetInPane(asset)}
                            >
                              <span className="pill-dot">{asset.icon}</span>
                              <span>{asset.symbol}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {tradeType === "Deposit" ? (
                    <div className="form-group">
                      <label className="dropdown-label">
                        <Network size={13} /> Select Network
                      </label>
                      <div className="network-grid-selector no-scrollbar">
                        {(selectedAsset.networks || []).length > 0 ? (
                          selectedAsset.networks.map((net) => (
                            <div
                              key={net.value}
                              role="button"
                              tabIndex={0}
                              className={`network-pill-card ${
                                selectedNetwork === net.value ? "active" : ""
                              }`}
                              onClick={() => setSelectedNetwork(net.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setSelectedNetwork(net.value);
                                }
                              }}
                            >
                              <span className="net-radio-dot" />
                              <span className="net-name">{net.label}</span>
                              <span className="net-tag-hint">Direct</span>
                            </div>
                          ))
                        ) : (
                          <div className="empty-state-box">
                            No networks available.
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="form-group">
                        <div className="field-label-row">
                          <label
                            className="field-sub-label"
                            htmlFor="trade-amount-input"
                          >
                            {tradeType === "Buy"
                              ? `You Pay (${currentCurrency})`
                              : `You Sell (${selectedAsset.symbol})`}
                          </label>
                          <span className="field-hint-badge">
                            {tradeType === "Buy"
                              ? `Wallet: ${formatCurrencyValue(baseLiquidityUSD)}`
                              : `Asset: ${selectedAsset.symbol}`}
                          </span>
                        </div>

                        <div className="bills-input-wrap">
                          <span>
                            {tradeType === "Buy"
                              ? activeCurrencyConfig.symbol
                              : selectedAsset.symbol}
                          </span>
                          <input
                            id="trade-amount-input"
                            type="text"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={amount}
                            onChange={(e) =>
                              setAmount(e.target.value.replace(/[^\d.]/g, ""))
                            }
                          />
                        </div>

                        {tradeType === "Buy" && currentCurrency === "NGN" && (
                          <div className="quick-preset-row">
                            {QUICK_FIAT_AMOUNTS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                className="quick-preset-btn"
                                onClick={() => setAmount(String(preset))}
                              >
                                ₦{(preset / 1000).toFixed(0)}k
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="order-quote-card">
                        <div className="quote-row">
                          <span>
                            {tradeType === "Buy"
                              ? "Estimated Receive"
                              : "Estimated Payout"}
                          </span>
                          <strong className="quote-highlight">
                            {tradeQuote.numericAmt > 0
                              ? tradeType === "Buy"
                                ? `≈ ${tradeQuote.estimatedAssetQty.toLocaleString(
                                    undefined,
                                    {
                                      minimumFractionDigits: 4,
                                      maximumFractionDigits: 6,
                                    }
                                  )} ${selectedAsset.symbol}`
                                : `${
                                    activeCurrencyConfig.symbol
                                  }${tradeQuote.fiatEquivalent.toLocaleString(
                                    undefined,
                                    {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    }
                                  )}`
                              : tradeType === "Buy"
                              ? `0.0000 ${selectedAsset.symbol}`
                              : `${activeCurrencyConfig.symbol}0.00`}
                          </strong>
                        </div>
                        <div className="quote-divider" />
                        <div className="quote-row subtle">
                          <span>Indicative Desk Rate</span>
                          <span>
                            1 {selectedAsset.symbol} ≈{" "}
                            {activeCurrencyConfig.symbol}
                            {tradeQuote.unitPriceInCurrency.toLocaleString(
                              undefined,
                              {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              }
                            )}
                          </span>
                        </div>
                      </div>
                    </>
                  )}

                  {actionError && (
                    <div className="modal-error-banner animate-pop">
                      <AlertCircle size={14} /> <span>{actionError}</span>
                    </div>
                  )}

                  <p className="secure-note">
                    <Sparkles size={13} className="note-gold-ico" />
                    <span>Protected execution · Transparent desk pricing</span>
                  </p>

                  <button
                    type="button"
                    className="modal-submit premium-btn"
                    onClick={handleActionTrigger}
                    disabled={
                      isProcessing ||
                      (tradeType !== "Deposit" &&
                        (!amount || Number(amount) <= 0)) ||
                      (tradeType === "Deposit" && !selectedNetwork)
                    }
                  >
                    {isProcessing
                      ? "Processing..."
                      : tradeType === "Deposit"
                      ? "Generate Deposit Address"
                      : `${tradeType} ${selectedAsset.symbol}`}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes scaleUp {
          from { opacity: 0; transform: scale(0.96); }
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
        .animate-scale-up { animation: scaleUp 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .animate-pop { animation: popIn 0.18s ease-out forwards; }
        .spinning-loader { animation: spin 1s linear infinite; display: inline-block; }

        .crypto-workspace-container { display: flex; flex-direction: column; width: 100%; box-sizing: border-box; }
        .crypto-dashboard-inner { display: flex; flex-direction: column; gap: 20px; width: 100%; }

        .crypto-topbar-row { display: flex; align-items: center; gap: 10px; width: 100%; flex-wrap: wrap; }
        .search-bar-wrap { display: flex; align-items: center; background: #16120e; border: 1px solid #28201a; border-radius: 13px; padding: 0 14px; gap: 10px; flex: 1; min-width: 200px; height: 44px; box-sizing: border-box; box-shadow: 0 4px 20px rgba(0,0,0,0.25); transition: all 0.25s ease; }
        .search-bar-wrap:focus-within { border-color: #8c4a1e; box-shadow: 0 0 0 3px rgba(113,59,23,0.22); }
        .search-ico { color: #8c7a6b; flex-shrink: 0; }
        .search-bar-wrap input { width: 100%; background: transparent; border: 0; padding: 8px 0; color: #fff; font-size: 16px; outline: none; font-family: inherit; }
        .search-bar-wrap input::placeholder { color: #8c7a6b; }

        .custom-dropdown-container { position: relative; user-select: none; }
        .currency-dropdown-toggle { display: inline-flex; align-items: center; gap: 8px; padding: 0 14px; background: linear-gradient(135deg, #221a14 0%, #16120e 100%); border: 1px solid #3d2416; border-radius: 13px; height: 44px; font-size: 12.5px; color: #f3dfc1; font-weight: 800; cursor: pointer; transition: all .2s ease; box-shadow: 0 6px 20px rgba(0,0,0,0.3); box-sizing: border-box; white-space: nowrap; }
        .currency-dropdown-toggle:hover, .currency-dropdown-toggle.open { border-color: #8c4a1e; background: linear-gradient(135deg, #2b2018 0%, #1c1713 100%); }
        .currency-toggle-icon { color: #f3dfc1; }
        .currency-display-text { font-weight: 800; }
        .currency-display-text small { color: #bca897; font-weight: 600; font-size: 11px; margin-left: 2px; }
        .chevron-icon { transition: transform .2s ease; color: #8c7a6b; }
        .chevron-icon.rotate { transform: rotate(180deg); color: #f3dfc1; }

        .currency-dropdown-menu { position: absolute; right: 0; top: calc(100% + 6px); width: 210px; background: #16120e; border: 1px solid #3d2416; border-radius: 14px; box-shadow: 0 20px 40px rgba(0,0,0,0.85); z-index: 100; overflow: hidden; animation: fadeInMenu 0.16s ease-out; }
        @keyframes fadeInMenu { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }

        .dropdown-menu-header { padding: 10px 14px; font-size: 9.5px; font-weight: 800; color: #8c7a6b; text-transform: uppercase; letter-spacing: 0.9px; border-bottom: 1px solid #28201a; background: #120e0b; }
        .currency-dropdown-item { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; cursor: pointer; transition: background .15s; border-bottom: 1px solid #28201a; }
        .currency-dropdown-item:last-child { border-bottom: 0; }
        .currency-dropdown-item:hover { background: #241d17; }
        .currency-dropdown-item.selected { background: #2c1e15; }

        .currency-info-meta { display: flex; flex-direction: column; gap: 1px; }
        .currency-info-meta strong { font-size: 12.5px; color: #fff; font-weight: 750; }
        .currency-info-meta span { font-size: 10px; color: #8c7a6b; font-weight: 500; }
        .currency-symbol-tag { font-size: 12px; font-weight: 800; color: #f3dfc1; background: rgba(140,74,30,0.3); padding: 2px 7px; border-radius: 6px; }

        .dashboard-grid-body { display: grid; grid-template-columns: 1fr 310px; gap: 20px; width: 100%; }
        @media (max-width: 1100px) { .dashboard-grid-body { grid-template-columns: 1fr; } }

        .dashboard-primary-column { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
        .row-split-top { display: grid; grid-template-columns: 1.2fr 1fr; gap: 20px; }
        @media (max-width: 700px) { .row-split-top { grid-template-columns: 1fr; } }

        .vault-glass-card { position: relative; overflow: hidden; background: linear-gradient(135deg, #2b170a 0%, #16120e 55%, #0f0b08 100%); border: 1px solid #4a2b16; border-radius: 20px; padding: 20px; display: flex; flex-direction: column; justify-content: space-between; min-height: 150px; box-shadow: 0 16px 40px rgba(0,0,0,0.55); }
        .vault-mesh-glow { position: absolute; inset: 0; background: radial-gradient(circle at 80% 20%, rgba(140,74,30,0.2) 0%, transparent 60%); pointer-events: none; }
        .floating-bubble { position: absolute; border-radius: 50%; background: radial-gradient(circle, rgba(243,223,193,0.18) 0%, rgba(113,59,23,0.04) 70%); pointer-events: none; }
        .bubble-1 { width: 100px; height: 100px; top: -35px; right: -25px; animation: floatBubble 6s ease-in-out infinite alternate; }
        .bubble-2 { width: 64px; height: 64px; bottom: -20px; left: 36px; animation: floatBubble 4s ease-in-out infinite alternate-reverse; }
        @keyframes floatBubble { 0% { transform: translateY(0) scale(1); } 100% { transform: translateY(-8px) scale(1.06); } }

        .card-top-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; z-index: 2; }
        .vault-currency-badge { background: rgba(140, 74, 30, 0.25); border: 1px solid rgba(140, 74, 30, 0.4); padding: 2px 9px; border-radius: 7px; }
        .badge-currency-code { font-size: 10px; font-weight: 850; color: #f3dfc1; letter-spacing: 0.9px; }

        .card-brand-emblem { display: flex; align-items: center; gap: 5px; background: rgba(255,255,255,0.06); padding: 3px 9px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.08); }
        .emblem-dot { width: 6px; height: 6px; border-radius: 50%; background: #4ade80; box-shadow: 0 0 8px #4ade80; }
        .emblem-dot.inactive-dot { background: #f87171; box-shadow: 0 0 8px #f87171; }
        .emblem-text { font-size: 8.5px; font-weight: 800; color: #ebd8c8; letter-spacing: 0.7px; }

        .card-mid-row { z-index: 2; margin: 10px 0; }
        .card-mid-row small { color: #a39081; font-size: 9.5px; display: block; margin-bottom: 3px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.9px; }

        .vault-balance-display { margin: 0; font-size: 24px; font-weight: 900; color: #fff; letter-spacing: -0.7px; font-variant-numeric: tabular-nums; background: linear-gradient(180deg, #ffffff 0%, #ebd8c8 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
        .liquidity-val-display { font-variant-numeric: tabular-nums; font-weight: 850; }

        .card-bot-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 10px; z-index: 2; }
        .holder-meta span { display: block; font-size: 9px; color: #8c7a6b; font-weight: 600; text-transform: uppercase; }
        .holder-meta strong { font-size: 10.5px; color: #fff; letter-spacing: 1px; font-weight: 800; }
        .vault-status-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 9.5px; color: #4ade80; background: rgba(74,222,128,0.1); padding: 3px 9px; border-radius: 7px; font-weight: 700; border: 1px solid rgba(74,222,128,0.2); white-space: nowrap; }
        .vault-status-badge.inactive-badge { color: #f87171; background: rgba(248,113,113,0.1); border-color: rgba(248,113,113,0.2); }

        .service-inactive-box { display: flex; align-items: center; gap: 10px; background: rgba(248, 113, 113, 0.08); border: 1px solid rgba(248, 113, 113, 0.25); padding: 14px; border-radius: 12px; text-align: left; }
        .inactive-warn-ico { color: #f87171; flex-shrink: 0; }
        .service-inactive-box strong { font-size: 11.5px; color: #fff; display: block; margin-bottom: 2px; font-weight: 800; }
        .service-inactive-box p { font-size: 10.5px; color: #bca897; margin: 0; }

        .empty-state-box { text-align: center; padding: 20px 12px; color: #8c7a6b; font-size: 11px; display: flex; align-items: center; justify-content: center; gap: 6px; }

        .categories-card { background: #16120e; border: 1px solid #28201a; border-radius: 20px; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; box-shadow: 0 8px 25px rgba(0,0,0,0.3); }
        .card-section-title { display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; font-weight: 800; color: #fff; margin-bottom: 10px; }
        .more-link { font-size: 10.5px; color: #f3dfc1; font-weight: 700; }
        .category-actions-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        .cat-item { background: #1c1713; border: 1px solid #2b221b; border-radius: 12px; padding: 10px 6px; display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; transition: all 0.2s ease; }
        .cat-item:hover { border-color: #8c4a1e; background: #241d17; transform: translateY(-1px); }
        .cat-ico { width: 32px; height: 32px; border-radius: 9px; background: rgba(113,59,23,0.3); color: #f3dfc1; display: grid; place-items: center; }
        .cat-item span { font-size: 10px; font-weight: 700; color: #c5b6a7; text-align: center; }

        .row-split-bottom { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
        @media (max-width: 700px) { .row-split-bottom { grid-template-columns: 1fr; } }
        .widget-card { background: #16120e; border: 1px solid #28201a; border-radius: 20px; padding: 18px; box-shadow: 0 8px 25px rgba(0,0,0,0.3); }

        .mini-asset-list { display: flex; flex-direction: column; gap: 7px; max-height: 250px; overflow-y: auto; }
        .mini-asset-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 11px; background: #1c1713; border: 1px solid #28201a; border-radius: 11px; cursor: pointer; transition: 0.2s; }
        .mini-asset-row:hover { border-color: #8c4a1e; background: #231b15; }
        .left-info { display: flex; align-items: center; gap: 9px; min-width: 0; }
        .symbol-badge { width: 30px; height: 30px; background: rgba(113,59,23,0.25); color: #f3dfc1; border-radius: 9px; display: grid; place-items: center; font-weight: 800; font-size: 12.5px; flex-shrink: 0; }
        .left-info strong { font-size: 11px; color: #fff; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .left-info small { font-size: 9.5px; color: #8c7a6b; }
        .right-info { text-align: right; flex-shrink: 0; }
        .right-info strong { font-size: 11px; color: #fff; display: block; }
        .pos-gain { font-size: 9.5px; color: #4ade80; font-weight: 750; }

        .mini-tx-list { display: flex; flex-direction: column; gap: 7px; max-height: 250px; overflow-y: auto; }
        .mini-tx-row { display: flex; align-items: center; justify-content: space-between; padding: 9px 11px; background: #1c1713; border: 1px solid #28201a; border-radius: 11px; gap: 8px; }
        .tx-ico-wrap { width: 26px; height: 26px; border-radius: 50%; background: #241d17; color: #f3dfc1; display: grid; place-items: center; flex-shrink: 0; }
        .tx-info { flex: 1; min-width: 0; }
        .tx-info strong { font-size: 11px; color: #fff; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .tx-info small { font-size: 9px; color: #8c7a6b; }
        .tx-amt { font-size: 10.5px; font-weight: 750; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .tx-amt.credit { color: #4ade80; }
        .tx-amt.neutral { color: #fff; }

        .dashboard-stats-column { display: flex; flex-direction: column; }
        .stats-panel-card { background: #16120e; border: 1px solid #28201a; border-radius: 20px; padding: 20px; display: flex; flex-direction: column; gap: 18px; height: 100%; box-sizing: border-box; box-shadow: 0 8px 25px rgba(0,0,0,0.3); }
        .stats-circle-wrap { display: flex; justify-content: center; align-items: center; padding: 6px 0; }
        .circular-progress-ring { width: 146px; height: 146px; border-radius: 50%; background: radial-gradient(circle, #16120e 60%, transparent 61%), conic-gradient(#8c4a1e 0deg, #3d1f10 360deg); display: grid; place-items: center; box-shadow: 0 0 25px rgba(113,59,23,0.2); }
        .ring-inner { text-align: center; padding: 0 8px; }
        .ring-inner small { color: #8c7a6b; font-size: 9px; display: block; margin-bottom: 2px; }
        .ring-inner h3 { margin: 0; font-size: 15.5px; font-weight: 800; color: #fff; }

        .stats-chart-section { display: flex; flex-direction: column; gap: 10px; flex: 1; justify-content: flex-end; }
        .chart-header-row { display: flex; justify-content: space-between; font-size: 10.5px; color: #8c7a6b; font-weight: 700; }
        .yield-tag { color: #4ade80; background: rgba(74,222,128,0.1); padding: 2px 7px; border-radius: 4px; font-size: 9px; }
        .bar-graph-container { display: flex; align-items: flex-end; justify-content: space-between; height: 96px; padding: 0 6px; border-bottom: 1px solid #28201a; gap: 8px; }
        .bar-col { width: 11px; background: #28201a; border-radius: 5px 5px 0 0; }
        .bar-col.active { background: linear-gradient(to top, #8c4a1e, #f3dfc1); box-shadow: 0 0 12px rgba(140,74,30,0.5); }
        .chart-months-row { display: flex; justify-content: space-between; font-size: 9px; color: #8c7a6b; padding: 0 4px; }

        .modal-overlay.center-focus-overlay { position: fixed; inset: 0; background: rgba(5,4,3,0.88); backdrop-filter: blur(12px); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 20px; box-sizing: border-box; overflow-y: auto; }
        .luxury-modal.centered-focus-pane { margin: auto; background: linear-gradient(165deg, #1b1510 0%, #120e0b 100%); border: 1px solid rgba(243, 223, 193, 0.2); border-radius: 24px; width: 100%; max-width: 440px; max-height: calc(100dvh - 40px); padding: 24px; box-shadow: 0 34px 84px rgba(0,0,0,0.92), inset 0 1px 0 rgba(255,255,255,0.08); position: relative; display: flex; flex-direction: column; box-sizing: border-box; }
        .modal-scrollable-body { overflow-y: auto; max-height: calc(100dvh - 140px); padding-right: 2px; }

        .modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid rgba(255,255,255,0.07); flex-shrink: 0; }
        .modal-title-group { min-width: 0; }
        .modal-kicker-row { display: flex; align-items: center; gap: 7px; margin-bottom: 4px; }
        .modal-kicker { font-size: 9px; font-weight: 800; color: #f3dfc1; letter-spacing: 1.2px; text-transform: uppercase; }
        .modal-asset-chip { font-size: 9.5px; font-weight: 800; color: #fff; background: rgba(140, 74, 30, 0.35); border: 1px solid rgba(243, 223, 193, 0.2); padding: 1.5px 7px; border-radius: 999px; }
        .modal-header h2 { margin: 0; font-size: 18px; font-weight: 850; color: #fff; letter-spacing: -0.3px; }
        .modal-header p { margin: 3px 0 0; font-size: 11px; color: #9c8a7b; }
        .modal-close { background: #241d17; border: 1px solid #3d2416; color: #f3dfc1; width: 34px; height: 34px; border-radius: 11px; display: grid; place-items: center; cursor: pointer; transition: 0.2s; flex-shrink: 0; }
        .modal-close:hover { background: #33271e; color: #fff; }

        .trade-pane-stack { display: flex; flex-direction: column; gap: 14px; }

        .trip-tabs { display: flex; gap: 4px; background: #17120e; padding: 4px; border-radius: 12px; border: 1px solid #2b2119; }
        .trip-tabs button { flex: 1; padding: 8px 10px; border-radius: 9px; background: transparent; border: 0; color: #8c7a6b; font-size: 11px; font-weight: 750; cursor: pointer; transition: all 0.2s ease; }
        .trip-tabs button.active { background: linear-gradient(135deg, #9c5222 0%, #713b17 100%); color: #fff; box-shadow: 0 4px 14px rgba(113,59,23,0.45); }

        .pane-asset-switcher { display: flex; flex-direction: column; gap: 6px; }
        .pane-asset-pills { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
        .pane-asset-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 999px; background: #1c1611; border: 1px solid #2d231b; color: #c7b6a6; font-size: 10.5px; font-weight: 750; cursor: pointer; white-space: nowrap; flex-shrink: 0; transition: all 0.16s ease; }
        .pane-asset-pill:hover { border-color: #6f3f1e; color: #fff; }
        .pane-asset-pill.active { background: rgba(140, 74, 30, 0.28); border-color: #c8864b; color: #fff; }
        .pill-dot { width: 16px; height: 16px; border-radius: 50%; background: rgba(243, 223, 193, 0.14); color: #f3dfc1; display: grid; place-items: center; font-size: 9px; font-weight: 850; }

        .field-label-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
        .field-hint-badge { font-size: 10px; font-weight: 700; color: #c9b5a4; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.07); padding: 2px 8px; border-radius: 999px; font-variant-numeric: tabular-nums; }

        .dropdown-label { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 750; color: #f3dfc1; margin-bottom: 8px; }
        .field-sub-label { font-size: 10.5px; color: #9c8a7b; font-weight: 750; }
        .network-grid-selector { display: flex; flex-direction: column; gap: 7px; max-height: 170px; overflow-y: auto; }

        .network-pill-card { display: flex; align-items: center; gap: 10px; padding: 11px 14px; background: #1b1510; border: 1px solid #2c221a; border-radius: 12px; cursor: pointer; transition: 0.2s; box-sizing: border-box; }
        .network-pill-card:hover { border-color: #6b4123; background: #211a14; }
        .network-pill-card.active { border-color: #c68247; background: rgba(140, 74, 30, 0.2); }
        .net-radio-dot { width: 10px; height: 10px; border-radius: 50%; border: 2px solid #8c7a6b; display: inline-block; flex-shrink: 0; }
        .network-pill-card.active .net-radio-dot { border-color: #f3dfc1; background: #c68247; }
        .net-name { font-size: 11.5px; font-weight: 800; color: #fff; flex: 1; }
        .net-tag-hint { font-size: 9.5px; font-weight: 700; color: #f3dfc1; opacity: 0.85; }

        .bills-input-wrap { display: flex; align-items: center; background: #120e0b; border: 1px solid #33271e; border-radius: 13px; padding: 0 14px; transition: 0.2s; box-sizing: border-box; }
        .bills-input-wrap:focus-within { border-color: #c68247; box-shadow: 0 0 0 3px rgba(140,74,30,0.24); }
        .bills-input-wrap span { color: #f3dfc1; font-weight: 850; font-size: 14px; }
        .bills-input-wrap input { width: 100%; background: transparent; border: 0; padding: 12px 10px; color: #fff; font-size: 16px; font-weight: 800; outline: none; box-sizing: border-box; font-variant-numeric: tabular-nums; }

        .quick-preset-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 8px; }
        .quick-preset-btn { padding: 6px 4px; border-radius: 8px; background: #1c1611; border: 1px solid #2d231b; color: #d5c4b4; font-size: 10.5px; font-weight: 750; cursor: pointer; transition: all 0.15s ease; font-variant-numeric: tabular-nums; }
        .quick-preset-btn:hover { border-color: #9c5222; background: rgba(140,74,30,0.22); color: #fff; }

        .order-quote-card { background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(243, 223, 193, 0.12); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
        .quote-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 11px; color: #cbb9a9; }
        .quote-row strong { color: #fff; font-weight: 800; font-variant-numeric: tabular-nums; }
        .quote-row strong.quote-highlight { color: #f3dfc1; font-size: 12.5px; }
        .quote-row.subtle { font-size: 10px; color: #8c7a6b; }
        .quote-divider { height: 1px; background: rgba(255, 255, 255, 0.07); }

        .modal-error-banner { display: flex; align-items: center; gap: 7px; background: rgba(248, 113, 113, 0.12); border: 1px solid rgba(248, 113, 113, 0.35); color: #fca5a5; padding: 9px 12px; border-radius: 10px; font-size: 11px; font-weight: 700; box-sizing: border-box; }
        .secure-note { display: flex; align-items: center; gap: 6px; font-size: 10.5px; color: #9c8a7b; margin: 0; }
        .note-gold-ico { color: #f3dfc1; flex-shrink: 0; }

        .premium-btn { width: 100%; padding: 13px; background: linear-gradient(135deg, #9c5222 0%, #713b17 100%); color: #fff; font-weight: 800; border-radius: 13px; border: 1px solid rgba(243,223,193,0.22); cursor: pointer; font-size: 12.5px; box-shadow: 0 8px 22px rgba(113,59,23,0.45); transition: all 0.2s ease; box-sizing: border-box; }
        .premium-btn:hover:not(:disabled) { background: linear-gradient(135deg, #b05e28, #85461c); transform: translateY(-1px); }
        .premium-btn:disabled { opacity: 0.55; cursor: not-allowed; transform: none; }

        .success-state-container { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 8px 0 4px; }
        .success-icon-glow-ring { width: 64px; height: 64px; border-radius: 50%; background: rgba(74,222,128,0.08); border: 1px solid rgba(74,222,128,0.25); display: grid; place-items: center; margin-bottom: 14px; }
        .success-icon-inner { width: 46px; height: 46px; border-radius: 50%; background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: #fff; display: grid; place-items: center; }
        .success-text-block h3 { margin: 0 0 6px; font-size: 18px; font-weight: 850; color: #fff; }
        .success-text-block p { margin: 0 0 18px; font-size: 12px; color: #b6a393; font-variant-numeric: tabular-nums; }
        .success-action-btn { margin-top: 2px; }

        .deposit-vault-card { position: relative; background: linear-gradient(135deg, #1c1713 0%, #120e0b 100%); border: 1px solid #3d2416; border-radius: 16px; padding: 16px; text-align: center; margin-bottom: 12px; overflow: hidden; box-sizing: border-box; }
        .vault-glow-accent { position: absolute; top: 0; left: 0; right: 0; height: 2px; background: linear-gradient(90deg, transparent, #c68247, transparent); }
        .deposit-header-tag { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 10.5px; }
        .asset-badge-mini { background: rgba(140,74,30,0.25); color: #f3dfc1; padding: 2px 8px; border-radius: 6px; font-weight: 800; border: 1px solid rgba(140,74,30,0.4); }
        .network-tag-badge { color: #bca897; }
        .network-tag-badge b { color: #fff; }
        .address-display-area { background: #0a0806; padding: 10px 12px; border-radius: 10px; border: 1px solid #28201a; margin-bottom: 12px; text-align: center; box-sizing: border-box; }
        .address-display-area small { display: block; color: #8c7a6b; font-size: 9px; text-transform: uppercase; letter-spacing: 0.7px; margin-bottom: 4px; }
        .address-display-area code { font-size: 11px; font-weight: 800; color: #f3dfc1; word-break: break-all; line-height: 1.35; }

        .copy-address-btn { background: #281e17; border: 1px solid #4a2e1d; color: #f3dfc1; width: 100%; padding: 9px; border-radius: 9px; font-weight: 750; font-size: 11px; cursor: pointer; transition: all 0.2s ease; box-sizing: border-box; }
        .copy-address-btn:hover { background: #3d2416; color: #fff; border-color: #8c4a1e; }
        .copy-address-btn.copied-state { background: rgba(74, 222, 128, 0.15); border-color: #4ade80; color: #4ade80; }

        .vault-info-banner { display: flex; align-items: center; gap: 7px; background: rgba(113,59,23,0.12); border: 1px solid rgba(113,59,23,0.3); padding: 10px 12px; border-radius: 10px; text-align: left; font-size: 10.5px; color: #bca897; line-height: 1.35; box-sizing: border-box; }
        .vault-info-banner .banner-ico { color: #f3dfc1; flex-shrink: 0; }
        .vault-info-banner b { color: #fff; }

        @media (max-width: 768px) {
          .crypto-dashboard-inner { gap: 8px; }
          .crypto-topbar-row { gap: 6px; }
          .search-bar-wrap { height: 42px; padding: 0 10px; gap: 7px; border-radius: 10px; min-width: 140px; }
          .search-bar-wrap input { font-size: 16px; }
          .currency-dropdown-toggle { height: 36px; padding: 0 10px; font-size: 10px; border-radius: 10px; gap: 5px; }
          .currency-display-text small { font-size: 9px; }

          .dashboard-grid-body, .dashboard-primary-column, .row-split-top, .row-split-bottom { gap: 8px; }

          .vault-glass-card { padding: 12px; min-height: 0; border-radius: 13px; }
          .vault-currency-badge { padding: 2px 7px; border-radius: 6px; }
          .badge-currency-code { font-size: 8.5px; }
          .card-brand-emblem { padding: 2px 7px; gap: 4px; }
          .emblem-text { font-size: 7.5px; }
          .card-mid-row { margin: 7px 0; }
          .card-mid-row small { font-size: 8px; margin-bottom: 2px; }
          .vault-balance-display { font-size: 18px; letter-spacing: -0.4px; }
          .card-bot-row { padding-top: 8px; }
          .holder-meta span { font-size: 7.5px; }
          .holder-meta strong { font-size: 9px; }
          .vault-status-badge { font-size: 8px; padding: 2px 7px; border-radius: 6px; }

          .categories-card, .widget-card, .stats-panel-card { padding: 11px; border-radius: 13px; gap: 10px; }
          .card-section-title { font-size: 11px; margin-bottom: 7px; }
          .more-link { font-size: 9px; }
          .category-actions-grid { gap: 6px; }
          .cat-item { padding: 8px 4px; border-radius: 10px; gap: 4px; }
          .cat-ico { width: 26px; height: 26px; border-radius: 8px; }
          .cat-item span { font-size: 8.5px; }

          .mini-asset-list, .mini-tx-list { gap: 5px; max-height: 200px; }
          .mini-asset-row, .mini-tx-row { padding: 7px 9px; border-radius: 9px; gap: 6px; }
          .left-info { gap: 7px; }
          .symbol-badge { width: 24px; height: 24px; border-radius: 7px; font-size: 10.5px; }
          .left-info strong, .right-info strong { font-size: 10px; }
          .left-info small, .pos-gain { font-size: 8px; }
          .tx-ico-wrap { width: 22px; height: 22px; }
          .tx-info strong, .tx-amt { font-size: 9.5px; }
          .tx-info small { font-size: 8px; }

          .circular-progress-ring { width: 118px; height: 118px; }
          .ring-inner small { font-size: 8px; }
          .ring-inner h3 { font-size: 13px; }
          .bar-graph-container { height: 72px; gap: 5px; }
          .bar-col { width: 8px; }
          .chart-header-row, .chart-months-row { font-size: 8px; }

          .luxury-modal.centered-focus-pane { padding: 18px 16px; border-radius: 20px; }
          .quick-preset-row { grid-template-columns: repeat(2, 1fr); }
        }
      `}</style>
    </div>
  );
}