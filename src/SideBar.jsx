// SideBar.jsx
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Settings,
  CircleHelp,
  MoreHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  LogIn,
  ShieldCheck,
  LayoutDashboard,
  WalletCards,
  Plane,
  Smartphone,
  ReceiptText,
  Gift,
  Bitcoin,
  Wrench,
} from "lucide-react";
import cardNextLogo from "./assets/cardnext.png";

const ADMIN_EMAILS = [
  "support@cardnext.ng",
  "cardnext.mts@gmail.com",
];

const USER_STORAGE_KEY = "cardnext_user";
const USER_AVATAR_STORAGE_KEY = "cardnext_user_avatar";
const SESSION_TOKEN_STORAGE_KEY = "cardnext_session_token";
const TOKEN_STORAGE_KEY = "cardnext_token";
const SESSION_ACTIVE_STORAGE_KEY = "cardnext_has_session";

const GIFT_CARD_BUY_PAGE = "Gift Cards";
const GIFT_CARD_SELL_PAGE = "Sell Gift Cards";

const BOTTOM_NAV_ITEMS = [
  { key: "Dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "Wallet & Cards", label: "Wallet", icon: WalletCards },
  { key: "Global eSIMs", label: "eSIMs", icon: Smartphone },
  { key: "Gift Cards", label: "Gift Cards", icon: Gift, isGiftCard: true },
];

const navigation = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Wallet & Cards", icon: WalletCards },
  { label: "Global eSIMs", icon: Smartphone },
  { label: "Bills & Utilities", icon: ReceiptText },
  {
    label: "Gift Cards",
    icon: Gift,
    children: [
      { label: "Buy", page: GIFT_CARD_BUY_PAGE },
      { label: "Sell", page: GIFT_CARD_SELL_PAGE },
    ],
  },
  { label: "Crypto & RWA", icon: Bitcoin },
  { label: "Tools", icon: Wrench },
  { label: "Travel & Flights", icon: Plane },
];

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isAdminEmail(value) {
  const normalized = normalizeEmail(value);
  return Boolean(normalized && ADMIN_EMAILS.includes(normalized));
}

function isGiftCardRoute(page) {
  return page === GIFT_CARD_BUY_PAGE || page === GIFT_CARD_SELL_PAGE;
}

function isAdminRoute(page) {
  return page === "AdminLogin" || page === "AdminDashboard";
}

function normalizeAvatarUrl(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") return "";
  return trimmed;
}

function readSessionState(propUser = null) {
  let hasSessionFlag = false;
  let hasToken = false;
  let storedUser = null;

  try {
    hasSessionFlag =
      localStorage.getItem(SESSION_ACTIVE_STORAGE_KEY) === "true" ||
      sessionStorage.getItem(SESSION_ACTIVE_STORAGE_KEY) === "true";
  } catch {
    hasSessionFlag = false;
  }

  try {
    const t1 = localStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
    const t2 = localStorage.getItem(TOKEN_STORAGE_KEY);
    hasToken = Boolean(
      (t1 && t1 !== "null" && t1 !== "undefined") ||
        (t2 && t2 !== "null" && t2 !== "undefined")
    );
  } catch {
    hasToken = false;
  }

  try {
    const rawUser = localStorage.getItem(USER_STORAGE_KEY);
    if (rawUser && rawUser !== "null" && rawUser !== "undefined") {
      const parsed = JSON.parse(rawUser);
      if (parsed && typeof parsed === "object") {
        storedUser =
          parsed.user && typeof parsed.user === "object" ? parsed.user : parsed;
      }
    }
  } catch {
    storedUser = null;
  }

  const candidate =
    propUser && typeof propUser === "object"
      ? propUser.user && typeof propUser.user === "object"
        ? propUser.user
        : propUser
      : storedUser;

  const hasValidIdentity = Boolean(
    candidate &&
      typeof candidate === "object" &&
      (candidate.id || candidate.email || candidate.name || candidate.fullName)
  );

  const isSignedIn = Boolean(
    hasValidIdentity && (hasSessionFlag || hasToken || propUser)
  );

  if (!isSignedIn) {
    return {
      isSignedIn: false,
      fullName: "Guest Preview",
      email: "",
      initials: "GP",
      avatarUrl: "",
      tierLabel: "Preview Mode",
      isSupportAccount: false,
    };
  }

  let email = normalizeEmail(candidate.email || storedUser?.email || "");
  try {
    if (!email) {
      email = normalizeEmail(localStorage.getItem("cardnext_user_email") || "");
    }
  } catch {
    // Ignore storage read errors
  }

  let resolvedName = candidate.name || candidate.fullName || "";
  try {
    if (!resolvedName) {
      resolvedName = localStorage.getItem("cardnext_user_name") || "";
    }
  } catch {
    // Ignore storage read errors
  }

  if (!resolvedName) {
    resolvedName = email ? email.split("@")[0] : "Member";
  }

  let resolvedAvatar =
    normalizeAvatarUrl(candidate.avatarUrl) ||
    normalizeAvatarUrl(candidate.avatar_url) ||
    normalizeAvatarUrl(storedUser?.avatarUrl) ||
    normalizeAvatarUrl(storedUser?.avatar_url);

  try {
    if (!resolvedAvatar) {
      resolvedAvatar = normalizeAvatarUrl(
        localStorage.getItem(USER_AVATAR_STORAGE_KEY)
      );
    }
  } catch {
    // Ignore storage read errors
  }

  const initials =
    resolvedName
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase() || "CN";

  const isSupportAccount = isAdminEmail(email);

  return {
    isSignedIn: true,
    fullName: resolvedName,
    email,
    initials,
    avatarUrl: resolvedAvatar,
    tierLabel: isSupportAccount ? "Support Admin" : "Premium Tier 3",
    isSupportAccount,
  };
}

export default function Sidebar({
  activePage,
  setActivePage,
  onGoToCardGod,
  mobileOpen,
  closeMobile,
  collapsed,
  setCollapsed,
  onSignOut,
  currentUser = null,
  onRequireAuth,
  isVerifiedAdmin = false,
  onNavigateAdmin,
}) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [giftCardsExpanded, setGiftCardsExpanded] = useState(() =>
    isGiftCardRoute(activePage)
  );
  const [collapsedGiftMenuOpen, setCollapsedGiftMenuOpen] = useState(false);
  const [bottomGiftPickerOpen, setBottomGiftPickerOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 900 : false
  );
  const [sessionInfo, setSessionInfo] = useState(() =>
    readSessionState(currentUser)
  );
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const popoverRef = useRef(null);
  const giftSubmenuRef = useRef(null);
  const bottomNavRef = useRef(null);

  const isCompactRail = Boolean(collapsed || (isMobileViewport && mobileOpen));
  const isSupportAccount = Boolean(
    sessionInfo.isSignedIn && sessionInfo.isSupportAccount
  );
  const targetAdminPage = isVerifiedAdmin ? "AdminDashboard" : "AdminLogin";

  const refreshSession = useCallback(() => {
    setAvatarLoadFailed(false);
    setSessionInfo(readSessionState(currentUser));
  }, [currentUser]);

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth <= 900);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession, activePage]);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [sessionInfo.avatarUrl]);

  useEffect(() => {
    if (isGiftCardRoute(activePage)) {
      setGiftCardsExpanded(true);
    }
  }, [activePage]);

  useEffect(() => {
    if (!isCompactRail) {
      setCollapsedGiftMenuOpen(false);
    }
  }, [isCompactRail]);

  useEffect(() => {
    if (!mobileOpen) {
      setCollapsedGiftMenuOpen(false);
      setProfileMenuOpen(false);
    }
  }, [mobileOpen]);

  useEffect(() => {
    setBottomGiftPickerOpen(false);
  }, [activePage]);

  useEffect(() => {
    const handleStorageChange = () => {
      refreshSession();
    };
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("cardnext:signin", handleStorageChange);
    window.addEventListener("cardnext:sign-out", handleStorageChange);
    window.addEventListener("cardnext:profile-updated", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("cardnext:signin", handleStorageChange);
      window.removeEventListener("cardnext:sign-out", handleStorageChange);
      window.removeEventListener("cardnext:profile-updated", handleStorageChange);
    };
  }, [refreshSession]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        setProfileMenuOpen(false);
      }
      if (
        giftSubmenuRef.current &&
        !giftSubmenuRef.current.contains(event.target)
      ) {
        setCollapsedGiftMenuOpen(false);
      }
      if (bottomNavRef.current && !bottomNavRef.current.contains(event.target)) {
        setBottomGiftPickerOpen(false);
      }
    };
    if (profileMenuOpen || collapsedGiftMenuOpen || bottomGiftPickerOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [profileMenuOpen, collapsedGiftMenuOpen, bottomGiftPickerOpen]);

  const handleNavigate = useCallback(
    (page) => {
      setProfileMenuOpen(false);
      setCollapsedGiftMenuOpen(false);
      setBottomGiftPickerOpen(false);

      if (isAdminRoute(page) && !isSupportAccount) {
        if (typeof closeMobile === "function") {
          closeMobile();
        }
        return;
      }

      if (page === "CardGod") {
        if (typeof closeMobile === "function") {
          closeMobile();
        }
        if (typeof onGoToCardGod === "function") {
          onGoToCardGod();
          return;
        }
        if (typeof setActivePage === "function") {
          setActivePage("CardGod");
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("cardnext:navigate-cardgod", {
              detail: { from: activePage, target: "CardGod" },
            })
          );
        }
        return;
      }

      if (typeof setActivePage === "function") {
        setActivePage(page);
      }
      if (typeof closeMobile === "function") {
        closeMobile();
      }
      if (page === "Dashboard" && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("cardnext:navigate-dashboard", {
            detail: { from: activePage, target: "Dashboard" },
          })
        );
      }
    },
    [activePage, closeMobile, isSupportAccount, onGoToCardGod, setActivePage]
  );

  const handleAdminNavClick = useCallback(() => {
    setProfileMenuOpen(false);
    setCollapsedGiftMenuOpen(false);
    setBottomGiftPickerOpen(false);

    if (!isSupportAccount) {
      if (typeof closeMobile === "function") {
        closeMobile();
      }
      return;
    }

    if (typeof closeMobile === "function") {
      closeMobile();
    }

    if (typeof onNavigateAdmin === "function") {
      onNavigateAdmin(targetAdminPage);
      return;
    }

    if (typeof setActivePage === "function") {
      setActivePage(targetAdminPage);
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cardnext:navigate-admin", {
          detail: { from: activePage, page: targetAdminPage },
        })
      );
    }
  }, [
    activePage,
    closeMobile,
    isSupportAccount,
    onNavigateAdmin,
    setActivePage,
    targetAdminPage,
  ]);

  const handleGiftCardParentClick = () => {
    setProfileMenuOpen(false);
    if (isCompactRail) {
      setCollapsedGiftMenuOpen((prev) => !prev);
      return;
    }
    setGiftCardsExpanded((prev) => {
      if (isGiftCardRoute(activePage)) {
        return true;
      }
      return !prev;
    });
  };

  const handleBottomTabClick = (item) => {
    if (item.isGiftCard) {
      if (isGiftCardRoute(activePage)) {
        setBottomGiftPickerOpen((prev) => !prev);
      } else {
        handleNavigate(GIFT_CARD_BUY_PAGE);
      }
      return;
    }
    setBottomGiftPickerOpen(false);
    handleNavigate(item.key);
  };

  const handleAuthAction = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setProfileMenuOpen(false);
    setBottomGiftPickerOpen(false);
    if (typeof closeMobile === "function") {
      closeMobile();
    }
    if (typeof onRequireAuth === "function") {
      onRequireAuth();
      return;
    }
    if (typeof setActivePage === "function") {
      setActivePage("Auth");
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("cardnext:navigate-auth"));
    }
  };

  const handleSignOut = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setProfileMenuOpen(false);
    setBottomGiftPickerOpen(false);
    if (typeof closeMobile === "function") {
      closeMobile();
    }
    if (typeof onSignOut === "function") {
      onSignOut();
      return;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("cardnext:sign-out"));
    }
    if (typeof setActivePage === "function") {
      setActivePage("CardGod");
    }
  };

  const showProfileImage = Boolean(
    sessionInfo.isSignedIn && sessionInfo.avatarUrl && !avatarLoadFailed
  );

  const isAdminActive = useMemo(
    () => isSupportAccount && isAdminRoute(activePage),
    [activePage, isSupportAccount]
  );

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Close navigation rail"
          onClick={closeMobile}
        />
      )}

      <aside
        aria-label="Primary sidebar"
        className={`sidebar ${mobileOpen ? "sidebar-open mobile-rail-active" : ""} ${
          collapsed ? "collapsed" : ""
        }`}
      >
        <button
          type="button"
          className="collapse-toggle-embedded"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => {
            if (typeof setCollapsed === "function") setCollapsed(!collapsed);
          }}
        >
          {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>

        <div className="brand">
          <button
            type="button"
            className="brand-logo-btn"
            onClick={() => handleNavigate("CardGod")}
            title="Go to CardGod"
            aria-label="Go to CardGod"
          >
            <div className="brand-svg-container">
              <img
                src={cardNextLogo}
                alt="CardNext Logo"
                className="brand-svg-logo"
              />
            </div>
          </button>

          <button
            type="button"
            className="mobile-close"
            aria-label="Close navigation"
            onClick={closeMobile}
          >
            <X size={17} />
          </button>
        </div>

        {!isCompactRail && <p className="nav-caption">WORKSPACE</p>}

        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map(({ label, icon: Icon, children }) => {
            if (Array.isArray(children) && children.length > 0) {
              const isParentActive = isGiftCardRoute(activePage);
              const isOpen = !isCompactRail && giftCardsExpanded;

              return (
                <div
                  key={label}
                  className={`nav-group ${isOpen ? "is-open" : ""}`}
                  ref={giftSubmenuRef}
                >
                  <button
                    type="button"
                    className={`nav-item nav-group-trigger ${
                      isParentActive ? "active" : ""
                    }`}
                    onClick={handleGiftCardParentClick}
                    aria-expanded={isCompactRail ? collapsedGiftMenuOpen : isOpen}
                    title={isCompactRail ? label : undefined}
                    aria-label={isCompactRail ? label : undefined}
                  >
                    <Icon size={17} strokeWidth={1.9} />
                    {!isCompactRail && (
                      <>
                        <span className="nav-group-label">{label}</span>
                        <ChevronDown
                          size={14}
                          className={`nav-group-chevron ${
                            isOpen ? "rotated" : ""
                          }`}
                        />
                      </>
                    )}
                    {isParentActive && !isOpen && (
                      <span className="active-indicator" />
                    )}
                  </button>

                  {!isCompactRail && (
                    <div className={`nav-submenu ${isOpen ? "open" : ""}`}>
                      <div className="nav-submenu-inner">
                        {children.map((sub) => {
                          const isSubActive = activePage === sub.page;
                          return (
                            <button
                              key={sub.page}
                              type="button"
                              className={`nav-subitem ${
                                isSubActive ? "active" : ""
                              }`}
                              onClick={() => handleNavigate(sub.page)}
                              aria-current={isSubActive ? "page" : undefined}
                            >
                              <span className="nav-subitem-dot" />
                              <span>{sub.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {isCompactRail && collapsedGiftMenuOpen && (
                    <div
                      className="collapsed-submenu-popover"
                      role="menu"
                      aria-label="Gift Cards options"
                    >
                      <span className="collapsed-submenu-title">{label}</span>
                      {children.map((sub) => {
                        const isSubActive = activePage === sub.page;
                        return (
                          <button
                            key={sub.page}
                            type="button"
                            role="menuitem"
                            className={`collapsed-submenu-btn ${
                              isSubActive ? "active" : ""
                            }`}
                            onClick={() => handleNavigate(sub.page)}
                          >
                            {sub.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            const isActive = activePage === label;
            return (
              <button
                key={label}
                type="button"
                className={`nav-item ${isActive ? "active" : ""}`}
                onClick={() => handleNavigate(label)}
                aria-current={isActive ? "page" : undefined}
                title={isCompactRail ? label : undefined}
                aria-label={isCompactRail ? label : undefined}
              >
                <Icon size={17} strokeWidth={1.9} />
                {!isCompactRail && <span>{label}</span>}
                {isActive && <span className="active-indicator" />}
              </button>
            );
          })}

          {isSupportAccount && (
            <button
              type="button"
              className={`nav-item admin-nav-item ${
                isAdminActive ? "active" : ""
              }`}
              onClick={handleAdminNavClick}
              aria-current={isAdminActive ? "page" : undefined}
              title={isCompactRail ? "Admin" : undefined}
              aria-label={isCompactRail ? "Admin" : undefined}
            >
              <ShieldCheck size={17} strokeWidth={1.9} />
              {!isCompactRail && <span>Admin</span>}
              {isAdminActive && <span className="active-indicator" />}
            </button>
          )}
        </nav>

        <div className="sidebar-bottom">
          {!isCompactRail && <p className="nav-caption">PREFERENCES</p>}

          <button
            type="button"
            className={`nav-item ${activePage === "Settings" ? "active" : ""}`}
            onClick={() => handleNavigate("Settings")}
            title={isCompactRail ? "Settings" : undefined}
            aria-label={isCompactRail ? "Settings" : undefined}
          >
            <Settings size={17} strokeWidth={1.9} />
            {!isCompactRail && <span>Settings</span>}
            {activePage === "Settings" && <span className="active-indicator" />}
          </button>

          <button
            type="button"
            className={`nav-item ${
              activePage === "Help & Support" ? "active" : ""
            }`}
            onClick={() => handleNavigate("Help & Support")}
            title={isCompactRail ? "Help & Support" : undefined}
            aria-label={isCompactRail ? "Help & Support" : undefined}
          >
            <CircleHelp size={17} strokeWidth={1.9} />
            {!isCompactRail && <span>Help &amp; Support</span>}
            {activePage === "Help & Support" && (
              <span className="active-indicator" />
            )}
          </button>

          <div className="profile-container" ref={popoverRef}>
            {profileMenuOpen && (
              <div className="profile-popover">
                <div className="popover-user-info">
                  <strong>{sessionInfo.fullName}</strong>
                  {sessionInfo.isSignedIn ? (
                    <>
                      {sessionInfo.email && <span>{sessionInfo.email}</span>}
                      <span className="popover-badge">
                        <ShieldCheck size={12} /> {sessionInfo.tierLabel}
                      </span>
                    </>
                  ) : (
                    <span>Sign in to access your account</span>
                  )}
                </div>
                <div className="popover-divider" />
                {sessionInfo.isSignedIn ? (
                  <button
                    type="button"
                    className="popover-action-btn logout"
                    onClick={handleSignOut}
                  >
                    <LogOut size={15} /> Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    className="popover-action-btn signin"
                    onClick={handleAuthAction}
                  >
                    <LogIn size={15} /> Sign In / Sign Up
                  </button>
                )}
              </div>
            )}

            <div
              className="profile"
              onClick={(e) => {
                e.stopPropagation();
                setProfileMenuOpen((prev) => !prev);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  setProfileMenuOpen((prev) => !prev);
                }
              }}
              title={sessionInfo.isSignedIn ? "Account Menu" : "Guest Preview"}
              role="button"
              tabIndex={0}
            >
              <div className="profile-image">
                {showProfileImage ? (
                  <img
                    src={sessionInfo.avatarUrl}
                    alt={sessionInfo.fullName}
                    className="profile-avatar-img"
                    onError={() => setAvatarLoadFailed(true)}
                  />
                ) : (
                  sessionInfo.initials
                )}
              </div>
              {!isCompactRail && (
                <>
                  <div className="profile-details">
                    <strong>{sessionInfo.fullName}</strong>
                    <span className="premium-label">
                      {sessionInfo.isSignedIn
                        ? isSupportAccount
                          ? "Support Admin"
                          : "Premium Member"
                        : "Guest Preview"}
                    </span>
                  </div>
                  <MoreHorizontal size={17} className="profile-more" />
                </>
              )}
            </div>
          </div>
        </div>
      </aside>

      <nav
        ref={bottomNavRef}
        className="mobile-bottom-nav"
        aria-label="Quick bottom navigation"
      >
        {bottomGiftPickerOpen && (
          <div className="bottom-gc-sheet" role="menu" aria-label="Gift card actions">
            <button
              type="button"
              role="menuitem"
              className={`bottom-gc-option ${
                activePage === GIFT_CARD_BUY_PAGE ? "active" : ""
              }`}
              onClick={() => handleNavigate(GIFT_CARD_BUY_PAGE)}
            >
              Buy Gift Cards
            </button>
            <button
              type="button"
              role="menuitem"
              className={`bottom-gc-option ${
                activePage === GIFT_CARD_SELL_PAGE ? "active" : ""
              }`}
              onClick={() => handleNavigate(GIFT_CARD_SELL_PAGE)}
            >
              Sell Gift Cards
            </button>
          </div>
        )}

        <div className="mobile-bottom-nav-inner">
          {BOTTOM_NAV_ITEMS.map(({ key, label, icon: Icon, isGiftCard }) => {
            const isActive = isGiftCard
              ? isGiftCardRoute(activePage)
              : activePage === key;

            return (
              <button
                key={key}
                type="button"
                className={`mobile-bottom-tab ${isActive ? "active" : ""}`}
                onClick={() =>
                  handleBottomTabClick({ key, label, isGiftCard })
                }
                aria-current={isActive ? "page" : undefined}
                aria-expanded={isGiftCard ? bottomGiftPickerOpen : undefined}
              >
                <span className="mobile-bottom-icon-wrap">
                  <Icon size={17} strokeWidth={isActive ? 2.3 : 1.9} />
                </span>
                <span className="mobile-bottom-label">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <style>{`
        .sidebar {
          width: 260px;
          min-width: 260px;
          position: fixed;
          inset: 0 auto 0 0;
          z-index: 100;
          display: flex;
          flex-direction: column;
          padding: 28px 16px 20px;
          color: #202633;
          background: #f7f6f3;
          border-right: 1px solid #e9e7e2;
          overflow: visible !important;
          transition: width .28s cubic-bezier(0.4, 0, 0.2, 1), transform .28s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .sidebar.collapsed {
          width: 80px;
          min-width: 80px;
          padding: 28px 10px 20px;
          align-items: center;
        }

        .collapse-toggle-embedded {
          position: absolute;
          top: 50%;
          right: -12px;
          transform: translateY(-50%);
          width: 24px;
          height: 44px;
          background: #ffffff;
          border: 1px solid #e5e1d8;
          border-radius: 6px;
          color: #713b17;
          display: grid;
          place-items: center;
          cursor: pointer;
          z-index: 120;
          box-shadow: 0 4px 12px rgba(37, 30, 22, 0.08);
          transition: background 0.2s, color 0.2s, transform 0.2s, border-color 0.2s;
        }
        .collapse-toggle-embedded:hover {
          background: #f4f1ec;
          color: #4a240c;
          border-color: #d2c2ac;
          transform: translateY(-50%) scale(1.05);
        }

        .brand {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 0 12px 0;
          width: 100%;
          color: #202633;
        }
        .sidebar.collapsed .brand {
          justify-content: center;
          padding: 0 0 20px;
        }

        .brand-logo-btn {
          background: transparent;
          border: 0;
          padding: 0;
          cursor: pointer;
          display: flex;
          align-items: center;
          width: 100%;
          text-align: left;
          outline: none;
        }

        .brand-logo-btn:focus-visible {
          outline: 2px solid rgba(113, 59, 23, 0.45);
          border-radius: 6px;
        }

        .brand-svg-container {
          display: flex;
          align-items: center;
          overflow: visible;
          width: 100%;
          height: 72px;
          padding-left: 2px;
        }

        .sidebar.collapsed .brand-svg-container {
          width: 100%;
          height: 52px;
          padding-left: 0;
          justify-content: center;
        }

        .brand-svg-logo {
          height: 118px;
          width: auto;
          max-width: none;
          object-fit: contain;
          object-position: left center;
          margin-left: 0px;
          margin-right: -10px;
          filter: drop-shadow(0 3px 10px rgba(37, 30, 22, 0.12));
          transition: transform 0.18s ease;
        }

        .brand-logo-btn:hover .brand-svg-logo {
          transform: scale(1.02);
        }

        .sidebar.collapsed .brand-svg-logo {
          height: 76px;
          margin-left: 0;
          object-position: center;
        }

        .nav-caption {
          margin: 0 10px 10px;
          color: #8c857b;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1.5px;
          white-space: nowrap;
        }

        .sidebar-nav {
          display: flex;
          flex-direction: column;
          gap: 6px;
          width: 100%;
        }

        .nav-group {
          position: relative;
          display: flex;
          flex-direction: column;
          width: 100%;
        }

        .nav-group-label {
          flex: 1;
          text-align: left;
        }

        .nav-group-chevron {
          color: #7c7469;
          transition: transform 0.22s ease, color 0.2s ease;
          flex-shrink: 0;
        }

        .nav-group-chevron.rotated {
          transform: rotate(180deg);
        }

        .nav-item.active .nav-group-chevron {
          color: #f3c77c;
        }

        .nav-submenu {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows 0.25s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .nav-submenu.open {
          grid-template-rows: 1fr;
        }

        .nav-submenu-inner {
          overflow: hidden;
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding-left: 22px;
        }

        .nav-submenu.open .nav-submenu-inner {
          padding-top: 5px;
          padding-bottom: 2px;
        }

        .nav-subitem {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          min-height: 36px;
          padding: 0 12px;
          border-radius: 8px;
          background: transparent;
          color: #5a564f;
          font-size: 11.5px;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
          transition: background 0.16s ease, color 0.16s ease;
          border: 0;
        }

        .nav-subitem:hover {
          background: rgba(113, 59, 23, 0.06);
          color: #202633;
        }

        .nav-subitem.active {
          background: rgba(113, 59, 23, 0.12);
          color: #713b17;
          font-weight: 750;
        }

        .nav-subitem-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #b8aa98;
          flex-shrink: 0;
          transition: background 0.16s ease, transform 0.16s ease;
        }

        .nav-subitem.active .nav-subitem-dot {
          background: #713b17;
          transform: scale(1.2);
        }

        .collapsed-submenu-popover {
          position: absolute;
          top: 0;
          left: calc(100% + 10px);
          z-index: 150;
          min-width: 156px;
          padding: 8px;
          border-radius: 12px;
          background: #ffffff;
          border: 1px solid #e5e1d8;
          box-shadow: 0 14px 32px rgba(37, 30, 22, 0.15);
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .collapsed-submenu-title {
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
          color: #8c857b;
          padding: 4px 8px 2px;
        }

        .collapsed-submenu-btn {
          width: 100%;
          padding: 8px 10px;
          border-radius: 8px;
          border: 0;
          background: transparent;
          color: #333842;
          font-size: 12px;
          font-weight: 650;
          text-align: left;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease;
        }

        .collapsed-submenu-btn:hover {
          background: #f6efe6;
          color: #713b17;
        }

        .collapsed-submenu-btn.active {
          background: #713b17;
          color: #ffffff;
          font-weight: 700;
        }

        .nav-item {
          position: relative;
          display: flex;
          align-items: center;
          gap: 14px;
          width: 100%;
          min-height: 46px;
          padding: 0 14px;
          border-radius: 10px;
          color: #5a564f;
          background: transparent;
          text-align: left;
          font-size: 12.5px;
          font-weight: 600;
          transition: color .2s, background .2s, transform .15s;
          white-space: nowrap;
          border: 0;
          cursor: pointer;
        }
        .sidebar.collapsed .nav-item {
          justify-content: center;
          padding: 0;
        }
        .nav-item:hover {
          color: #202633;
          background: rgba(113, 59, 23, 0.06);
        }
        .nav-item.active {
          color: #ffffff;
          background: linear-gradient(135deg, #713b17 0%, #4b240d 100%);
          box-shadow: inset 0 0 0 1px rgba(243, 199, 124, 0.25), 0 6px 14px rgba(113, 59, 23, 0.18);
          font-weight: 700;
        }
        .nav-item.active > svg {
          color: #f3c77c;
        }
        .nav-item.admin-nav-item:not(.active) {
          color: #713b17;
          background: rgba(113, 59, 23, 0.08);
          font-weight: 700;
        }
        .nav-item.admin-nav-item:not(.active):hover {
          background: rgba(113, 59, 23, 0.14);
          color: #4b240d;
        }
        .active-indicator {
          width: 3.5px;
          height: 22px;
          position: absolute;
          right: -16px;
          border-radius: 4px 0 0 4px;
          background: #713b17;
        }
        .sidebar.collapsed .active-indicator {
          right: -10px;
        }

        .sidebar-bottom {
          margin-top: auto;
          padding-top: 24px;
          width: 100%;
          border-top: 1px solid #e9e7e2;
        }
        .sidebar-bottom .nav-caption {
          margin-bottom: 8px;
        }

        .profile-container {
          position: relative;
          width: 100%;
          margin-top: 14px;
        }
        .profile {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 8px;
          cursor: pointer;
          border-radius: 10px;
          transition: background 0.2s, border-color 0.2s;
          background: #ffffff;
          border: 1px solid #e9e7e2;
          box-shadow: 0 4px 14px rgba(37, 30, 22, 0.03);
        }
        .profile:hover {
          background: #faf9f6;
          border-color: #d8cfc2;
        }
        .sidebar.collapsed .profile {
          justify-content: center;
          padding: 8px 0;
          border: none;
          background: transparent;
          box-shadow: none;
        }

        .profile-image {
          display: grid;
          place-items: center;
          flex: 0 0 auto;
          width: 36px;
          height: 36px;
          border-radius: 50%;
          overflow: hidden;
          color: #fff;
          background: linear-gradient(135deg, #8c522b 0%, #4b240d 100%);
          font-size: 11px;
          font-weight: 800;
          box-shadow: 0 2px 8px rgba(75, 36, 13, 0.2);
        }
        .profile-avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .profile-details {
          display: flex;
          flex: 1;
          min-width: 0;
          flex-direction: column;
          gap: 2px;
        }
        .profile-details strong {
          font-size: 11.5px;
          font-weight: 700;
          color: #202633;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .premium-label {
          color: #8c522b;
          font-size: 9.5px;
          font-weight: 700;
          letter-spacing: 0.3px;
          white-space: nowrap;
        }
        .profile-more {
          color: #858b95;
          flex: 0 0 auto;
        }

        .profile-popover {
          position: absolute;
          bottom: calc(100% + 12px);
          left: 0;
          z-index: 9999;
          width: 230px;
          background: #ffffff;
          border: 1px solid #e5e1d8;
          border-radius: 12px;
          box-shadow: 0 18px 42px rgba(37, 30, 22, 0.14);
          padding: 14px;
          pointer-events: auto !important;
        }

        .popover-user-info {
          display: flex;
          flex-direction: column;
          gap: 3px;
          padding-bottom: 6px;
        }
        .popover-user-info strong {
          font-size: 12.5px;
          color: #202633;
          font-weight: 750;
        }
        .popover-user-info span {
          font-size: 10px;
          color: #858b95;
          word-break: break-word;
        }
        .popover-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          margin-top: 6px;
          width: fit-content;
          padding: 3px 8px;
          background: #f6efe6;
          color: #713b17;
          border: 1px solid #e5d6c3;
          border-radius: 5px;
          font-size: 9.5px;
          font-weight: 750;
        }
        .popover-divider {
          height: 1px;
          background: #e9e7e2;
          margin: 10px 0;
        }
        .popover-action-btn {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 10px 12px;
          font-size: 12px;
          font-weight: 700;
          border-radius: 8px;
          cursor: pointer;
          transition: background 0.15s;
          text-align: left;
          outline: none;
          pointer-events: auto !important;
        }
        .popover-action-btn.logout {
          background: #fff4f3;
          color: #c53030;
          border: 1px solid #f7d6d3;
        }
        .popover-action-btn.logout:hover {
          background: #ffe5e2;
        }
        .popover-action-btn.signin {
          background: #713b17;
          color: #ffffff;
          border: 1px solid #5c2f12;
        }
        .popover-action-btn.signin:hover {
          background: #542a12;
        }

        .mobile-close {
          display: none;
          background: transparent;
          border: 0;
          color: #202633;
          cursor: pointer;
        }
        .sidebar-scrim {
          display: none;
        }

        .mobile-bottom-nav {
          display: none;
        }

        @media (max-width: 900px) {
          .sidebar {
            transform: translateX(-120%);
            top: 6px;
            bottom: 72px;
            left: 6px;
            height: calc(100vh - 78px);
            width: 50px !important;
            min-width: 50px !important;
            padding: 10px 4px !important;
            align-items: center !important;
            border-radius: 15px;
            border: 1px solid #e6e2da;
            background: rgba(247, 246, 243, 0.96);
            backdrop-filter: blur(10px);
            box-shadow: 0 12px 28px rgba(25, 17, 13, 0.12);
            z-index: 95;
            overflow-y: auto !important;
            overflow-x: visible !important;
            scrollbar-width: none;
          }

          .sidebar::-webkit-scrollbar {
            display: none;
          }

          .sidebar.sidebar-open,
          .sidebar.mobile-rail-active {
            transform: translateX(0);
          }

          .sidebar .nav-caption,
          .sidebar .nav-item > span:not(.active-indicator),
          .sidebar .nav-group-label,
          .sidebar .nav-group-chevron,
          .sidebar .nav-submenu,
          .sidebar .profile-details,
          .sidebar .profile-more,
          .sidebar .mobile-close {
            display: none !important;
          }

          .sidebar .brand {
            padding: 0 0 8px 0;
            justify-content: center;
          }

          .sidebar .brand-svg-container {
            width: 36px;
            height: 36px;
            padding-left: 0;
            justify-content: center;
            overflow: hidden;
            border-radius: 10px;
          }

          .sidebar .brand-svg-logo {
            height: 38px;
            margin: 0;
            object-position: center;
          }

          .sidebar .sidebar-nav {
            gap: 4px;
            align-items: center;
            width: 100%;
          }

          .sidebar .nav-group {
            align-items: center;
          }

          .sidebar .nav-item {
            justify-content: center;
            width: 36px;
            min-height: 36px;
            padding: 0;
            border-radius: 9px;
          }

          .sidebar .active-indicator {
            display: none;
          }

          .sidebar .collapsed-submenu-popover {
            left: calc(100% + 8px);
            top: 0;
            z-index: 160;
          }

          .sidebar .sidebar-bottom {
            margin-top: auto;
            padding-top: 8px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
          }

          .sidebar .profile-container {
            margin-top: 6px;
            width: auto;
          }

          .sidebar .profile {
            padding: 0;
            border: 0;
            background: transparent;
            box-shadow: none;
          }

          .sidebar .profile-image {
            width: 32px;
            height: 32px;
            font-size: 10px;
          }

          .sidebar .profile-popover {
            left: calc(100% + 8px);
            bottom: 0;
            width: 210px;
            z-index: 9999;
          }

          .sidebar-scrim {
            display: block;
            position: fixed;
            inset: 0;
            background: rgba(32, 24, 16, 0.16);
            z-index: 80;
          }

          .collapse-toggle-embedded {
            display: none;
          }

          .mobile-bottom-nav {
            display: block;
            position: fixed;
            left: 8px;
            right: 8px;
            bottom: 8px;
            z-index: 220;
            padding-bottom: env(safe-area-inset-bottom, 0px);
          }

          .mobile-bottom-nav-inner {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 4px;
            padding: 5px;
            border-radius: 16px;
            background: rgba(255, 253, 250, 0.96);
            border: 1px solid #e4dcd0;
            box-shadow: 0 12px 28px rgba(37, 22, 12, 0.14);
            backdrop-filter: blur(12px);
          }

          .mobile-bottom-tab {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 2px;
            min-height: 46px;
            padding: 4px 2px;
            border-radius: 12px;
            background: transparent;
            color: #6c6358;
            transition: background 0.16s ease, color 0.16s ease, transform 0.14s ease;
          }

          .mobile-bottom-tab:active {
            transform: scale(0.97);
          }

          .mobile-bottom-tab.active {
            background: linear-gradient(135deg, #713b17 0%, #3d1f10 100%);
            color: #ffffff;
            box-shadow: 0 4px 12px rgba(61, 31, 16, 0.22);
          }

          .mobile-bottom-icon-wrap {
            display: grid;
            place-items: center;
            height: 20px;
          }

          .mobile-bottom-tab.active .mobile-bottom-icon-wrap svg {
            color: #f3c77c;
          }

          .mobile-bottom-label {
            font-size: 9.5px;
            font-weight: 750;
            letter-spacing: -0.1px;
            line-height: 1.1;
            white-space: nowrap;
          }

          .bottom-gc-sheet {
            position: absolute;
            right: 4px;
            bottom: calc(100% + 8px);
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-width: 148px;
            padding: 6px;
            border-radius: 13px;
            background: #ffffff;
            border: 1px solid #e4dcd0;
            box-shadow: 0 14px 30px rgba(37, 22, 12, 0.18);
          }

          .bottom-gc-option {
            padding: 9px 12px;
            border-radius: 9px;
            background: #faf8f4;
            color: #3d1f10;
            font-size: 11px;
            font-weight: 750;
            text-align: left;
          }

          .bottom-gc-option.active {
            background: #713b17;
            color: #ffffff;
          }
        }
      `}</style>
    </>
  );
}