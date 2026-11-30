import React, { useState, useEffect, useCallback, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import CardGod from './CardGod.jsx';
import Dashboard from './Dashboard.jsx';
import AuthPage from './Auth.jsx';

const USER_STORAGE_KEY = "cardnext_user";
const TOKEN_STORAGE_KEY = "cardnext_token";
const SESSION_TOKEN_STORAGE_KEY = "cardnext_session_token";
const SESSION_ACTIVE_STORAGE_KEY = "cardnext_has_session";
const LAST_SIGNED_IN_STORAGE_KEY = "cardnext_last_signed_in_at";
const ACTIVE_PAGE_STORAGE_KEY = "cardnext_active_page";

const DASHBOARD_PATHS = new Set([
  "/dashboard",
  "/wallet",
  "/cards",
  "/bills",
  "/crypto",
  "/esim",
  "/flights",
  "/transactions",
  "/settings",
  "/profile"
]);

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

function resolveInitialView(hasPersistedUser) {
  let pathname = "/";
  try {
    if (typeof window !== "undefined" && window.location) {
      pathname = (window.location.pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
    }
  } catch {
    pathname = "/";
  }

  if (pathname === "/auth" || pathname === "/login" || pathname === "/signup") {
    return "Auth";
  }

  if (pathname === "/cardgod") {
    return "CardGod";
  }

  if (DASHBOARD_PATHS.has(pathname)) {
    return hasPersistedUser ? "Dashboard" : "Auth";
  }

  try {
    const savedPage = localStorage.getItem(ACTIVE_PAGE_STORAGE_KEY);
    if (savedPage === "Auth") return "Auth";
    if (savedPage === "Dashboard" && hasPersistedUser) return "Dashboard";
    return "CardGod";
  } catch {
    return "CardGod";
  }
}

function RootApp() {
  const [user, setUser] = useState(() => readPersistedUser());

  const [publicView, setPublicView] = useState(() =>
    resolveInitialView(Boolean(readPersistedUser()))
  );

  useEffect(() => {
    const handlePopState = () => {
      const currentUser = user || readPersistedUser();
      if (currentUser && !user) {
        setUser(currentUser);
      }
      setPublicView(resolveInitialView(Boolean(currentUser)));
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [user]);

  useEffect(() => {
    try {
      if (user) {
        const nextPage = publicView === "CardGod" ? "CardGod" : "Dashboard";
        localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, nextPage);
      } else {
        const nextPage = publicView === "Auth" ? "Auth" : "CardGod";
        localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, nextPage);
      }
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [user, publicView]);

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
      localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, "Dashboard");
    } catch {
      // Ignore storage quota or private-mode errors
    }
  };

  const handleLogout = () => {
    setUser(null);
    setPublicView("CardGod");
    try {
      localStorage.removeItem(USER_STORAGE_KEY);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      localStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY);
      localStorage.removeItem(LAST_SIGNED_IN_STORAGE_KEY);
      localStorage.removeItem("userId");
      localStorage.removeItem("cardnext_user_email");
      localStorage.removeItem("cardnext_user_name");
      localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, "CardGod");
      sessionStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY);
      sessionStorage.removeItem(LAST_SIGNED_IN_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCardGodSignIn = useCallback(() => {
    const activeUser = user || readPersistedUser();
    if (activeUser) {
      if (!user) {
        setUser(activeUser);
      }
      setPublicView("Dashboard");
      try {
        localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, "Dashboard");
        localStorage.setItem(SESSION_ACTIVE_STORAGE_KEY, "true");
      } catch {
        // Ignore storage errors
      }
      return;
    }

    setPublicView("Auth");
    try {
      localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, "Auth");
    } catch {
      // Ignore storage errors
    }
  }, [user]);

  const handleSetPageFromCardGod = useCallback(
    (page) => {
      if (page === "Auth") {
        handleCardGodSignIn();
      } else if (page === "Dashboard" && (user || readPersistedUser())) {
        setPublicView("Dashboard");
      }
    },
    [handleCardGodSignIn, user]
  );

  if (publicView === "CardGod") {
    return (
      <CardGod
        setActivePage={handleSetPageFromCardGod}
        onNavigateAuth={handleCardGodSignIn}
      />
    );
  }

  if (user) {
    return <Dashboard currentUser={user} onLogout={handleLogout} />;
  }

  if (publicView === "Auth") {
    return (
      <AuthPage
        onLoginSuccess={handleLoginSuccess}
        onBackToCardGod={() => setPublicView("CardGod")}
      />
    );
  }

  return (
    <CardGod
      setActivePage={handleSetPageFromCardGod}
      onNavigateAuth={handleCardGodSignIn}
    />
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootApp />
  </StrictMode>
);