// main.jsx
import React, { useState, useEffect, useCallback, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import CardGod from './CardGod.jsx';
import Dashboard from './Dashboard.jsx';
import AuthPage from './Auth.jsx';

const USER_STORAGE_KEY = "cardnext_user";
const TOKEN_STORAGE_KEY = "cardnext_token";
const SESSION_TOKEN_STORAGE_KEY = "cardnext_session_token";
const ADMIN_TOKEN_STORAGE_KEY = "cardnext_admin_token";
const SESSION_ACTIVE_STORAGE_KEY = "cardnext_has_session";
const LAST_SIGNED_IN_STORAGE_KEY = "cardnext_last_signed_in_at";
const ACTIVE_PAGE_STORAGE_KEY = "cardnext_active_page";
const GUEST_BILL_TAB_STORAGE_KEY = "cardnext_guest_bill_tab";
const RECENT_SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;

const SUB_PAGES = [
  "Dashboard",
  "Wallet & Cards",
  "Global eSIMs",
  "Bills & Utilities",
  "Gift Cards",
  "Sell Gift Cards",
  "Crypto & RWA",
  "Tools",
  "Travel & Flights",
  "Settings",
  "Help & Support",
  "AdminLogin",
  "AdminDashboard",
];

function pageToSlugPath(pageName) {
  if (!pageName || pageName === "Dashboard") return "/dashboard";
  if (pageName === "AdminLogin") return "/admin";
  if (pageName === "AdminDashboard") return "/admin-dashboard";
  if (pageName === "CardGod") return "/cardgod";
  if (pageName === "Auth") return "/signup";
  const slug = String(pageName)
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `/${slug || "dashboard"}`;
}

const SLUG_TO_PAGE = SUB_PAGES.reduce((map, page) => {
  map[pageToSlugPath(page)] = page;
  return map;
}, {
  "/dashboard": "Dashboard",
  "/wallet": "Wallet & Cards",
  "/wallet-and-cards": "Wallet & Cards",
  "/cards": "Wallet & Cards",
  "/global-esims": "Global eSIMs",
  "/esim": "Global eSIMs",
  "/bills": "Bills & Utilities",
  "/bills-and-utilities": "Bills & Utilities",
  "/gift-cards": "Gift Cards",
  "/sell-gift-cards": "Sell Gift Cards",
  "/crypto": "Crypto & RWA",
  "/crypto-and-rwa": "Crypto & RWA",
  "/tools": "Tools",
  "/travel": "Travel & Flights",
  "/travel-and-flights": "Travel & Flights",
  "/flights": "Travel & Flights",
  "/settings": "Settings",
  "/help-and-support": "Help & Support",
  "/admin": "AdminLogin",
  "/admin-dashboard": "AdminDashboard",
});

function getNormalizedPathname() {
  try {
    if (typeof window !== "undefined" && window.location) {
      return (window.location.pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
    }
  } catch {
    // Ignore location access errors
  }
  return "/";
}

function syncBrowserPath(targetPath) {
  try {
    if (typeof window !== "undefined" && window.history && window.location) {
      const current = getNormalizedPathname();
      const normalizedTarget = (targetPath || "/").toLowerCase().replace(/\/+$/, "") || "/";
      if (current !== normalizedTarget) {
        window.history.pushState({ path: normalizedTarget }, "", normalizedTarget);
      }
    }
  } catch {
    // Ignore history API errors
  }
}

function readPersistedUser() {
  try {
    const savedUser = localStorage.getItem(USER_STORAGE_KEY);
    if (!savedUser) return null;
    const parsed = JSON.parse(savedUser);
    return parsed && typeof parsed === "object" ? (parsed.user || parsed) : null;
  } catch {
    try {
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    return null;
  }
}

function readPersistedPage() {
  try {
    const saved = localStorage.getItem(ACTIVE_PAGE_STORAGE_KEY);
    if (saved === "Auth" || saved === "CardGod" || SUB_PAGES.includes(saved)) {
      return saved;
    }
    const sessionSaved = sessionStorage.getItem(ACTIVE_PAGE_STORAGE_KEY);
    if (sessionSaved === "Auth" || sessionSaved === "CardGod" || SUB_PAGES.includes(sessionSaved)) {
      return sessionSaved;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writePersistedPage(page) {
  try {
    localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, page);
    sessionStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, page);
  } catch {
    // Ignore storage errors
  }
}

function hasAdminToken() {
  try {
    const token = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    return Boolean(token && token !== "null" && token !== "undefined");
  } catch {
    return false;
  }
}

function hasRecentActiveSession() {
  try {
    const activeFlag =
      localStorage.getItem(SESSION_ACTIVE_STORAGE_KEY) === "true" ||
      sessionStorage.getItem(SESSION_ACTIVE_STORAGE_KEY) === "true";
    const localTs = Number(localStorage.getItem(LAST_SIGNED_IN_STORAGE_KEY) || 0);
    const sessionTs = Number(sessionStorage.getItem(LAST_SIGNED_IN_STORAGE_KEY) || 0);
    const latestTs = Math.max(localTs, sessionTs);
    const withinWindow = latestTs > 0 && Date.now() - latestTs <= RECENT_SESSION_WINDOW_MS;
    return Boolean(activeFlag || withinWindow || readPersistedUser() || hasAdminToken());
  } catch {
    return Boolean(readPersistedUser() || hasAdminToken());
  }
}

function resolveInitialView() {
  const pathname = getNormalizedPathname();
  const savedPage = readPersistedPage();

  if (pathname === "/auth" || pathname === "/login" || pathname === "/signup") {
    writePersistedPage("Auth");
    return "Auth";
  }

  if (pathname === "/cardgod" || pathname === "/cardnext") {
    writePersistedPage("CardGod");
    return "CardGod";
  }

  if (Object.prototype.hasOwnProperty.call(SLUG_TO_PAGE, pathname)) {
    const matchedSubPage = SLUG_TO_PAGE[pathname];
    writePersistedPage(matchedSubPage);
    return "Dashboard";
  }

  if (pathname === "/") {
    if (savedPage && savedPage !== "CardGod" && savedPage !== "Auth" && SUB_PAGES.includes(savedPage)) {
      return "Dashboard";
    }
    if (hasAdminToken()) {
      writePersistedPage("AdminDashboard");
      return "Dashboard";
    }
    if (hasRecentActiveSession()) {
      writePersistedPage("Dashboard");
      return "Dashboard";
    }
    writePersistedPage("CardGod");
    return "CardGod";
  }

  if (savedPage === "Auth") return "Auth";
  if (savedPage && SUB_PAGES.includes(savedPage)) return "Dashboard";

  return "CardGod";
}

function GuestAuthPromptModal({ productLabel, onClose, onGoAuth }) {
  if (!productLabel) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(23, 19, 15, 0.62)",
        backdropFilter: "blur(5px)",
        display: "grid",
        placeItems: "center",
        padding: "16px",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "#ffffff",
          border: "1px solid #e8e3d9",
          borderRadius: "20px",
          padding: "24px",
          boxShadow: "0 24px 56px rgba(23, 19, 15, 0.24)",
          color: "#202633",
          fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            fontSize: "10.5px",
            fontWeight: 800,
            letterSpacing: "0.9px",
            textTransform: "uppercase",
            color: "#713b17",
            marginBottom: "6px",
          }}
        >
          Account Required
        </div>
        <h3
          style={{
            margin: "0 0 8px",
            fontSize: "20px",
            fontWeight: 900,
            color: "#3d1f10",
          }}
        >
          Sign In or Sign Up to Continue
        </h3>
        <p
          style={{
            margin: "0 0 20px",
            fontSize: "13px",
            lineHeight: 1.6,
            color: "#6f7582",
          }}
        >
          You are viewing <strong>{productLabel}</strong> in preview mode. Please sign in
          or sign up to use this feature and complete transactions.
        </p>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              height: "40px",
              padding: "0 16px",
              borderRadius: "11px",
              border: "1px solid #e8e3d9",
              background: "#fbf9f5",
              color: "#3d1f10",
              fontSize: "12.5px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Keep Browsing
          </button>
          <button
            type="button"
            onClick={onGoAuth}
            style={{
              height: "40px",
              padding: "0 18px",
              borderRadius: "11px",
              border: 0,
              background: "linear-gradient(145deg, #8c522b 0%, #713b17 55%, #3d1f10 100%)",
              color: "#ffffff",
              fontSize: "12.5px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            Sign In / Sign Up
          </button>
        </div>
      </div>
    </div>
  );
}

function RootApp() {
  const [user, setUser] = useState(() => readPersistedUser());
  const [publicView, setPublicView] = useState(() => resolveInitialView());
  const [guestPromptFeature, setGuestPromptFeature] = useState("");

  useEffect(() => {
    const handlePopState = () => {
      const currentUser = user || readPersistedUser();
      if (currentUser && !user) {
        setUser(currentUser);
      }
      setPublicView(resolveInitialView());
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [user]);

  const handleOpenProductPage = useCallback((pageName, meta = {}) => {
    const resolvedPage = SUB_PAGES.includes(pageName) ? pageName : "Dashboard";
    writePersistedPage(resolvedPage);
    try {
      if (meta && meta.billTab) {
        localStorage.setItem(GUEST_BILL_TAB_STORAGE_KEY, String(meta.billTab));
      }
    } catch {
      // Ignore storage errors
    }
    syncBrowserPath(pageToSlugPath(resolvedPage));
    setPublicView(resolvedPage === "CardGod" ? "CardGod" : "Dashboard");
  }, []);

  const handleGuestBlockedAction = useCallback((actionLabel = "this feature") => {
    setGuestPromptFeature(actionLabel);
  }, []);

  const handleLoginSuccess = (userData) => {
    const normalizedUser =
      userData && typeof userData === "object" && userData.user
        ? userData.user
        : userData;
    const token =
      userData && typeof userData === "object"
        ? (userData.sessionToken || userData.token)
        : null;

    setUser(normalizedUser);
    setGuestPromptFeature("");
    setPublicView("Dashboard");

    try {
      if (normalizedUser) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(normalizedUser));
        if (normalizedUser.id !== undefined && normalizedUser.id !== null) {
          localStorage.setItem("userId", String(normalizedUser.id));
        }
        if (normalizedUser.email) {
          localStorage.setItem("cardnext_user_email", String(normalizedUser.email));
        }
        if (normalizedUser.name) {
          localStorage.setItem("cardnext_user_name", String(normalizedUser.name));
        }
      }
      if (token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, String(token));
        localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, String(token));
      }
      localStorage.setItem(SESSION_ACTIVE_STORAGE_KEY, "true");
      localStorage.setItem(LAST_SIGNED_IN_STORAGE_KEY, String(Date.now()));
      const currentSaved = readPersistedPage();
      const targetPage =
        currentSaved && currentSaved !== "CardGod" && currentSaved !== "Auth"
          ? currentSaved
          : "Dashboard";
      writePersistedPage(targetPage);
      syncBrowserPath(pageToSlugPath(targetPage));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  };

  const handleLogout = () => {
    setUser(null);
    setGuestPromptFeature("");
    setPublicView("CardGod");
    try {
      localStorage.removeItem(USER_STORAGE_KEY);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
      localStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY);
      localStorage.removeItem(LAST_SIGNED_IN_STORAGE_KEY);
      localStorage.removeItem("userId");
      localStorage.removeItem("cardnext_user_email");
      localStorage.removeItem("cardnext_user_name");
      localStorage.removeItem(GUEST_BILL_TAB_STORAGE_KEY);
      writePersistedPage("CardGod");
      sessionStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY);
      sessionStorage.removeItem(LAST_SIGNED_IN_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    syncBrowserPath("/");
  };

  const handleCardGodSignIn = useCallback(() => {
    const activeUser = user || readPersistedUser();
    if (activeUser || hasAdminToken()) {
      if (activeUser && !user) {
        setUser(activeUser);
      }
      setPublicView("Dashboard");
      try {
        const currentSaved = readPersistedPage();
        const targetPage =
          currentSaved && currentSaved !== "CardGod" && currentSaved !== "Auth"
            ? currentSaved
            : hasAdminToken()
            ? "AdminDashboard"
            : "Dashboard";
        writePersistedPage(targetPage);
        localStorage.setItem(SESSION_ACTIVE_STORAGE_KEY, "true");
        syncBrowserPath(pageToSlugPath(targetPage));
      } catch {
        // Ignore storage errors
      }
      return;
    }

    setPublicView("Auth");
    writePersistedPage("Auth");
    syncBrowserPath("/signup");
  }, [user]);

  const handleSetPageFromCardGod = useCallback(
    (page) => {
      if (page === "Auth") {
        handleCardGodSignIn();
      } else if (SUB_PAGES.includes(page)) {
        handleOpenProductPage(page);
      }
    },
    [handleCardGodSignIn, handleOpenProductPage]
  );

  const renderContent = () => {
    if (publicView === "Auth" && !user && !hasAdminToken()) {
      return (
        <AuthPage
          onLoginSuccess={handleLoginSuccess}
          onBackToCardGod={() => {
            writePersistedPage("CardGod");
            syncBrowserPath("/");
            setPublicView("CardGod");
          }}
        />
      );
    }

    if (publicView === "CardGod") {
      return (
        <CardGod
          setActivePage={handleSetPageFromCardGod}
          onNavigateAuth={handleCardGodSignIn}
          onOpenProductPage={handleOpenProductPage}
        />
      );
    }

    if (user || hasAdminToken() || publicView === "Dashboard") {
      return (
        <Dashboard
          currentUser={user}
          isGuestPreview={!user && !hasAdminToken()}
          onGuestAction={handleGuestBlockedAction}
          onRequireAuth={handleCardGodSignIn}
          setActivePage={handleOpenProductPage}
          onLogout={handleLogout}
        />
      );
    }

    return (
      <CardGod
        setActivePage={handleSetPageFromCardGod}
        onNavigateAuth={handleCardGodSignIn}
        onOpenProductPage={handleOpenProductPage}
      />
    );
  };

  return (
    <>
      {renderContent()}
      <GuestAuthPromptModal
        productLabel={guestPromptFeature}
        onClose={() => setGuestPromptFeature("")}
        onGoAuth={() => {
          setGuestPromptFeature("");
          handleCardGodSignIn();
        }}
      />
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootApp />
  </StrictMode>
);