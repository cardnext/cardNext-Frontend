import React, { useState, useEffect, useCallback } from "react";
import {
  Search, MessageSquare, PhoneCall, Mail,
  ChevronDown, ChevronUp, Check, Send, LifeBuoy, ArrowUp, X, Clock
} from "lucide-react";

const SUPPORT_EMAIL = "support@cardnext.ng";
const SUPPORT_PHONE_DISPLAY = "08081142390";
const SUPPORT_PHONE_TEL = "+2348081142390";
const DEFAULT_API_BASE_URL =
  (typeof import.meta !== "undefined" &&
    import.meta.env &&
    (import.meta.env.VITE_API_URL || import.meta.env.VITE_BACKEND_URL)) ||
  "http://localhost:5000";

const faqData = [
  {
    category: "Virtual Cards",
    question: "Where can I use my CardNext virtual USD card?",
    answer: "You can use your virtual card for online subscriptions, global checkouts, and digital services that accept virtual cards."
  },
  {
    category: "Crypto",
    question: "How do I buy, sell, or track crypto on CardNext?",
    answer: "Select Crypto from your dashboard to view live rates, place an order, or check your transaction status."
  },
  {
    category: "eSIM",
    question: "How do I activate my eSIM after purchase?",
    answer: "Open your device cellular/mobile settings, choose Add eSIM, and scan the QR code or enter activation details from your order."
  },
  {
    category: "Pay Bills",
    question: "How long does utility or bill payment confirmation take?",
    answer: "Most bill payments process within minutes. If a token or receipt is delayed, share your reference ID with support."
  },
  {
    category: "Airtime",
    question: "What should I do if airtime top-up does not arrive immediately?",
    answer: "Confirm the phone number and network entered, then contact support with your transaction reference so we can check it."
  },
  {
    category: "Gift Cards",
    question: "How are gift card payouts and trade rates calculated?",
    answer: "Payouts depend on the card brand, region, card format, and active rate tier shown before you submit."
  }
];

const categories = [
  "All",
  "Virtual Cards",
  "Crypto",
  "eSIM",
  "Pay Bills",
  "Airtime",
  "Gift Cards"
];

const quickChatPrompts = [
  { label: "Virtual card issue", category: "Virtual Cards", subject: "Virtual card funding or usage help" },
  { label: "Crypto order status", category: "Crypto", subject: "Crypto transaction inquiry" },
  { label: "eSIM QR / activation", category: "eSIM", subject: "Help activating my eSIM" },
  { label: "Bill / airtime / gift card", category: "Gift Cards", subject: "Bill, airtime, or gift card inquiry" }
];

function buildApiUrl(apiBaseUrl, path) {
  const base = String(apiBaseUrl || DEFAULT_API_BASE_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}

async function parseJsonSafely(res) {
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return await res.json();
  }
  const text = await res.text();
  throw new Error(
    `Expected JSON from server (HTTP ${res.status}), got: ${text.slice(0, 80)}`
  );
}

export default function HelpAndSupportPage({
  currentUser = null,
  isGuestPreview = false,
  onGuestAction,
  onRequireAuth,
  apiBaseUrl = DEFAULT_API_BASE_URL
}) {
  const isGuest = Boolean(isGuestPreview || !currentUser);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [openIndex, setOpenIndex] = useState(0);

  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [ticketCategory, setTicketCategory] = useState("Virtual Cards");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [ticketRef, setTicketRef] = useState("");

  const [recentTickets, setRecentTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [closingTicketId, setClosingTicketId] = useState(null);

  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const triggerAuthPrompt = useCallback(
    (actionLabel = "Support Ticket") => {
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

  const fetchUserTickets = useCallback(async () => {
    if (isGuest || !currentUser) {
      setRecentTickets([]);
      return;
    }

    const params = new URLSearchParams();
    if (currentUser.id) params.set("userId", String(currentUser.id));
    if (currentUser.email) params.set("email", String(currentUser.email));
    if (!params.toString()) return;

    setLoadingTickets(true);
    try {
      const url = buildApiUrl(apiBaseUrl, `/api/support/tickets?${params.toString()}`);
      const res = await fetch(url);
      const data = await parseJsonSafely(res);
      if (res.ok && data.success && Array.isArray(data.tickets)) {
        setRecentTickets(data.tickets);
      }
    } catch (err) {
      console.warn("[Support Tickets Fetch]:", err?.message || err);
    } finally {
      setLoadingTickets(false);
    }
  }, [apiBaseUrl, currentUser, isGuest]);

  useEffect(() => {
    fetchUserTickets();
  }, [fetchUserTickets]);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 240);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filteredFaqs = faqData.filter(item => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      item.question.toLowerCase().includes(q) ||
      item.answer.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q);
    const matchesCategory = selectedCategory === "All" || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const handleOpenQuickChat = () => {
    if (isGuest) {
      triggerAuthPrompt("Live Support Chat");
      return;
    }
    setChatDrawerOpen(true);
  };

  const handleSelectQuickTopic = (topic) => {
    setTicketCategory(topic.category);
    setTicketSubject(topic.subject);
    setSubmitError("");
    setChatDrawerOpen(false);
    const subjInput = document.getElementById("ticket-subj");
    if (subjInput) subjInput.focus();
  };

  const handleTicketSubmit = async (e) => {
    e.preventDefault();
    if (isGuest) {
      triggerAuthPrompt("Submit Support Ticket");
      return;
    }

    const cleanSubject = ticketSubject.trim();
    const cleanMessage = ticketMessage.trim();
    if (!cleanSubject || !cleanMessage || submitting) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      const url = buildApiUrl(apiBaseUrl, "/api/support/tickets");
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: currentUser?.id || null,
          fullName: currentUser?.fullName || currentUser?.name || "",
          email: currentUser?.email || "",
          category: ticketCategory,
          subject: cleanSubject,
          message: cleanMessage
        })
      });

      const data = await parseJsonSafely(response);
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not submit your support ticket.");
      }

      const refCode = data.ticketCode || data.ticket?.ticketCode || `#CN-${Date.now().toString().slice(-6)}`;
      setTicketRef(refCode.startsWith("#") ? refCode : `#${refCode}`);
      setSubmitted(true);
      setTicketSubject("");
      setTicketMessage("");
      fetchUserTickets();

      setTimeout(() => {
        setSubmitted(false);
        setTicketRef("");
      }, 5000);
    } catch (err) {
      setSubmitError(err?.message || "Failed to send ticket. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseTicket = async (ticketId) => {
    if (!ticketId || closingTicketId) return;
    setClosingTicketId(ticketId);
    try {
      const url = buildApiUrl(apiBaseUrl, `/api/support/tickets/${ticketId}/close`);
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: currentUser?.id || null,
          email: currentUser?.email || ""
        })
      });
      const data = await parseJsonSafely(res);
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Could not close ticket.");
      }
      setRecentTickets(prev =>
        prev.map(item =>
          item.id === ticketId ? { ...item, status: "closed" } : item
        )
      );
    } catch (err) {
      console.warn("[Close Ticket]:", err?.message || err);
    } finally {
      setClosingTicketId(null);
    }
  };

  return (
    <div className="support-container animate-fade-in">
      <section className="support-hero">
        <div className="support-hero-content">
          <span className="banner-pill"><LifeBuoy size={12} /> <span>24/7 SUPPORT</span></span>
          <h2>How can we help?</h2>
          <p>Get help with virtual cards, crypto, eSIMs, bills, airtime, and gift cards.</p>
          <div className="support-search-bar">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search virtual cards, crypto, eSIM, bills, airtime, gift cards..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </section>

      <div className="support-quick-grid">
        <div className="support-quick-card">
          <div className="quick-icon-wrap blue"><MessageSquare size={17} /></div>
          <div className="quick-meta">
            <h3>Live Chat</h3>
            <p>&lt; 2 min reply</p>
          </div>
          <button
            type="button"
            className="quick-action-btn"
            onClick={handleOpenQuickChat}
          >
            Chat
          </button>
        </div>

        <div className="support-quick-card">
          <div className="quick-icon-wrap green"><Mail size={17} /></div>
          <div className="quick-meta">
            <h3>Email</h3>
            <p>{SUPPORT_EMAIL}</p>
          </div>
          <a className="quick-action-btn" href={`mailto:${SUPPORT_EMAIL}`}>Email</a>
        </div>

        <div className="support-quick-card">
          <div className="quick-icon-wrap orange"><PhoneCall size={17} /></div>
          <div className="quick-meta">
            <h3>Phone</h3>
            <p>{SUPPORT_PHONE_DISPLAY}</p>
          </div>
          <a className="quick-action-btn" href={`tel:${SUPPORT_PHONE_TEL}`}>Call</a>
        </div>
      </div>

      {chatDrawerOpen && !isGuest && (
        <div className="card support-quick-drawer animate-pop">
          <div className="drawer-head">
            <div>
              <h3>Quick Support Topics</h3>
              <p>Pick a service topic to pre-fill your ticket or reach us at {SUPPORT_EMAIL}.</p>
            </div>
            <button
              type="button"
              className="drawer-close-btn"
              onClick={() => setChatDrawerOpen(false)}
              aria-label="Close quick topics"
            >
              <X size={15} />
            </button>
          </div>
          <div className="drawer-topics">
            {quickChatPrompts.map(item => (
              <button
                type="button"
                key={item.label}
                className="drawer-topic-btn"
                onClick={() => handleSelectQuickTopic(item)}
              >
                <span>{item.label}</span>
                <small>{item.category}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="support-main-grid">
        <div className="card support-card">
          <div className="section-heading">
            <div>
              <h3>FAQs</h3>
              <p>Answers across your active services</p>
            </div>
          </div>

          <div className="faq-category-scroll no-scrollbar">
            {categories.map(cat => (
              <button
                type="button"
                key={cat}
                className={`category-pill ${selectedCategory === cat ? "active" : ""}`}
                onClick={() => {
                  setSelectedCategory(cat);
                  setOpenIndex(0);
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="faq-list">
            {filteredFaqs.map((faq, index) => {
              const isOpen = openIndex === index;
              return (
                <div key={`${faq.category}-${faq.question}`} className={`faq-item ${isOpen ? "open" : ""}`}>
                  <button
                    type="button"
                    className="faq-question-btn"
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                  >
                    <div className="faq-q-copy">
                      <span className="faq-tag">{faq.category}</span>
                      <strong>{faq.question}</strong>
                    </div>
                    <div className="faq-chevron-wrap">
                      {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </div>
                  </button>
                  {isOpen && (
                    <div className="faq-answer">
                      <p>{faq.answer}</p>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredFaqs.length === 0 && (
              <div className="empty-state">No matching FAQs. Submit a ticket.</div>
            )}
          </div>
        </div>

        <div className="support-right-col">
          <div className="card support-card">
            <div className="section-heading">
              <div>
                <h3>Support Ticket</h3>
                <p>Send details to our team</p>
              </div>
            </div>

            {!isGuest && submitted ? (
              <div className="ticket-success-box animate-pop">
                <div className="success-icon"><Check size={22} /></div>
                <h3>Ticket Sent</h3>
                <p>Ref: <b>{ticketRef}</b></p>
                <p>We&apos;ve sent a confirmation to <b>{currentUser?.email}</b> and notified support.</p>
              </div>
            ) : (
              <form onSubmit={handleTicketSubmit} className="ticket-form">
                <div className="form-group">
                  <label htmlFor="ticket-cat">Category</label>
                  <div className="input-field-wrap">
                    <select
                      id="ticket-cat"
                      value={ticketCategory}
                      onChange={e => setTicketCategory(e.target.value)}
                    >
                      <option>Virtual Cards</option>
                      <option>Crypto</option>
                      <option>eSIM</option>
                      <option>Pay Bills</option>
                      <option>Airtime</option>
                      <option>Gift Cards</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="ticket-subj">Subject</label>
                  <div className="input-field-wrap">
                    <input
                      id="ticket-subj"
                      type="text"
                      placeholder="Short subject"
                      value={isGuest ? "" : ticketSubject}
                      onChange={e => setTicketSubject(e.target.value)}
                      required={!isGuest}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="ticket-msg">Message</label>
                  <div className="textarea-wrap">
                    <textarea
                      id="ticket-msg"
                      rows={3}
                      placeholder="Reference ID or issue details..."
                      value={isGuest ? "" : ticketMessage}
                      onChange={e => setTicketMessage(e.target.value)}
                      required={!isGuest}
                    />
                  </div>
                </div>

                {submitError && !isGuest && (
                  <div className="ticket-error-box">{submitError}</div>
                )}

                <div className="panel-action-row">
                  <button type="submit" className="save-btn-primary" disabled={submitting}>
                    <Send size={13} />
                    <span>{submitting ? "Sending..." : "Submit"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {!isGuest && (loadingTickets || recentTickets.length > 0) && (
            <div className="card support-card">
              <div className="section-heading">
                <div>
                  <h3>My Tickets</h3>
                  <p>Recent requests, replies &amp; status</p>
                </div>
              </div>

              {loadingTickets ? (
                <div className="empty-state">Loading tickets...</div>
              ) : (
                <div className="ticket-history-list">
                  {recentTickets.slice(0, 4).map(t => {
                    const code = t.ticketCode || t.ticket_code || `#CN-${t.id}`;
                    const status = String(t.status || "open").toLowerCase();
                    const replyText = t.adminReply || t.admin_reply || "";
                    const canClose = status !== "closed";
                    return (
                      <div key={t.id || code} className="ticket-history-item">
                        <div className="ticket-history-top">
                          <span className="ticket-ref-badge">
                            {code.startsWith("#") ? code : `#${code}`}
                          </span>
                          <span className={`ticket-status-badge ${status}`}>
                            {status.replace("_", " ")}
                          </span>
                        </div>
                        <strong className="ticket-history-subj">{t.subject}</strong>
                        {replyText && (
                          <div className="ticket-reply-note">
                            <b>Support:</b> {replyText}
                          </div>
                        )}
                        <div className="ticket-history-meta">
                          <span>{t.category}</span>
                          <div className="ticket-history-actions">
                            {(t.createdAt || t.created_at) && (
                              <span>
                                <Clock size={10} />{" "}
                                {new Date(t.createdAt || t.created_at).toLocaleDateString()}
                              </span>
                            )}
                            {canClose && t.id && (
                              <button
                                type="button"
                                className="ticket-close-btn"
                                disabled={closingTicketId === t.id}
                                onClick={() => handleCloseTicket(t.id)}
                              >
                                {closingTicketId === t.id ? "Closing..." : "Close Ticket"}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-btn animate-pop"
          onClick={scrollToTop}
          aria-label="Scroll to top"
          title="Scroll to top"
        >
          <ArrowUp size={18} />
        </button>
      )}

      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes popIn { 0% { opacity: 0; transform: scale(0.95); } 100% { opacity: 1; transform: scale(1); } }

        .animate-fade-in { animation: fadeIn 0.25s ease forwards; }
        .animate-pop { animation: popIn 0.2s ease-out forwards; }

        .support-container { display: flex; flex-direction: column; gap: 18px; width: 100%; box-sizing: border-box; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }

        .support-hero { border-radius: 16px; color: #fff; background: radial-gradient(circle at top right, #3d1f10 0%, #17130f 75%); padding: 26px 26px; border: 1px solid #3d2416; box-shadow: 0 10px 30px rgba(23, 19, 15, 0.12); box-sizing: border-box; }
        .support-hero-content { max-width: 640px; display: flex; flex-direction: column; gap: 8px; }
        .banner-pill { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 6px; font-size: 9px; font-weight: 800; letter-spacing: 0.08em; background: #ffffff18; color: #f3c77c; border: 1px solid #ffffff24; width: fit-content; }
        .support-hero-content h2 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.025em; color: #fff; }
        .support-hero-content p { margin: 0; color: #c7b4a9; font-size: 11.5px; line-height: 1.4; }

        .support-search-bar { display: flex; align-items: center; gap: 10px; margin-top: 6px; background: #ffffff16; border: 1px solid #ffffff28; border-radius: 11px; padding: 0 14px; height: 44px; box-sizing: border-box; }
        .support-search-bar svg { color: #f3c77c; flex: 0 0 auto; }
        .support-search-bar input { width: 100%; border: 0; outline: 0; background: transparent; color: #fff; font-size: 12px; font-weight: 500; }
        .support-search-bar input::placeholder { color: #c4b5ac; }

        .support-quick-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
        @media (max-width: 900px) { .support-quick-grid { grid-template-columns: 1fr; } }
        .support-quick-card { display: flex; align-items: center; gap: 12px; padding: 15px 16px; border-radius: 13px; background: var(--card, #fff); border: 1px solid var(--border, #e5e7eb); box-shadow: var(--shadow, 0 4px 16px rgba(0,0,0,0.03)); transition: transform 0.18s ease, border-color 0.18s ease; box-sizing: border-box; min-width: 0; }
        .support-quick-card:hover { transform: translateY(-1px); border-color: #d7c1a8; }
        .quick-icon-wrap { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; flex: 0 0 auto; }
        .quick-icon-wrap.blue { background: #eaf3ff; color: #2563eb; }
        .quick-icon-wrap.green { background: #eaf8f1; color: #139768; }
        .quick-icon-wrap.orange { background: #fdf3e6; color: #d97706; }
        .quick-meta { min-width: 0; }
        .support-quick-card h3 { margin: 0 0 2px; font-size: 12px; font-weight: 750; color: var(--text, #111827); }
        .support-quick-card p { margin: 0; font-size: 10px; color: var(--muted, #6b7280); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .quick-action-btn { margin-left: auto; padding: 6px 12px; border-radius: 8px; background: #f4f1ec; color: var(--brown, #8c4a1e); font-size: 10.5px; font-weight: 700; white-space: nowrap; border: 1px solid var(--border, #e5e7eb); text-decoration: none; cursor: pointer; transition: background 0.18s; flex-shrink: 0; touch-action: manipulation; }
        .quick-action-btn:hover { background: #eae6df; }

        .support-quick-drawer { padding: 14px 16px; border-radius: 13px; background: #fdfcfb; border: 1px solid #d7c1a8; display: flex; flex-direction: column; gap: 10px; }
        .drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
        .drawer-head h3 { margin: 0; font-size: 12.5px; font-weight: 800; color: var(--text, #111827); }
        .drawer-head p { margin: 2px 0 0; font-size: 10.5px; color: var(--muted, #6b7280); }
        .drawer-close-btn { width: 28px; height: 28px; border-radius: 8px; border: 1px solid #e5e7eb; background: #fff; color: #5a6069; display: grid; place-items: center; cursor: pointer; flex-shrink: 0; touch-action: manipulation; }
        .drawer-topics { display: flex; flex-wrap: wrap; gap: 8px; }
        .drawer-topic-btn { display: flex; align-items: center; gap: 8px; padding: 7px 11px; border-radius: 8px; border: 1px solid #dedbd4; background: #fff; color: var(--text, #111827); font-size: 11px; font-weight: 650; cursor: pointer; transition: border-color 0.15s, background 0.15s; touch-action: manipulation; }
        .drawer-topic-btn:hover { border-color: var(--brown, #8c4a1e); background: #faf6f1; }
        .drawer-topic-btn small { font-size: 9px; font-weight: 700; color: var(--brown, #8c4a1e); background: #f5eee6; padding: 2px 6px; border-radius: 5px; }

        .support-main-grid { display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 18px; align-items: start; }
        @media (max-width: 1000px) { .support-main-grid { grid-template-columns: 1fr; } }
        .support-right-col { display: flex; flex-direction: column; gap: 14px; }
        .support-card { display: flex; flex-direction: column; gap: 12px; padding: 18px; border-radius: 14px; background: var(--card, #fff); border: 1px solid var(--border, #e5e7eb); box-sizing: border-box; }
        .section-heading h3 { margin: 0; font-size: 14.5px; font-weight: 800; letter-spacing: -0.02em; color: var(--text, #111827); }
        .section-heading p { margin: 2px 0 0; font-size: 10.5px; color: var(--muted, #6b7280); }

        .faq-category-scroll { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
        .category-pill { padding: 5px 10px; border-radius: 7px; font-size: 10px; font-weight: 650; background: #f4f1ec; color: var(--muted, #6b7280); border: 1px solid var(--border, #e5e7eb); white-space: nowrap; transition: all 0.18s ease; cursor: pointer; touch-action: manipulation; }
        .category-pill:hover { color: var(--text, #111827); background: #eae6df; }
        .category-pill.active { background: var(--brown, #8c4a1e); color: #fff; border-color: var(--brown, #8c4a1e); box-shadow: 0 4px 10px rgba(113, 59, 23, 0.18); }

        .faq-list { display: flex; flex-direction: column; gap: 8px; }
        .faq-item { border: 1px solid #eae8e3; border-radius: 10px; background: #fdfcfb; overflow: hidden; transition: all 0.18s ease; }
        .faq-item.open { border-color: var(--brown, #8c4a1e); background: #fff; box-shadow: 0 4px 14px rgba(0,0,0,0.03); }
        .faq-question-btn { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 12px 14px; background: transparent; border: 0; text-align: left; cursor: pointer; gap: 10px; touch-action: manipulation; }
        .faq-q-copy { min-width: 0; }
        .faq-tag { display: inline-block; font-size: 8.5px; font-weight: 800; color: var(--brown, #8c4a1e); background: #f5eee6; padding: 2px 6px; border-radius: 4px; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.06em; }
        .faq-question-btn strong { display: block; font-size: 11.5px; color: var(--text, #111827); font-weight: 700; line-height: 1.35; }
        .faq-chevron-wrap { width: 22px; height: 22px; border-radius: 50%; background: #f4f1ec; display: grid; place-items: center; color: var(--muted, #6b7280); flex: 0 0 auto; }
        .faq-item.open .faq-chevron-wrap { background: #f5eee6; color: var(--brown, #8c4a1e); }
        .faq-answer { padding: 10px 14px 13px; color: #5a6069; font-size: 11px; line-height: 1.5; border-top: 1px solid #f4f1ec; }
        .faq-answer p { margin: 0; }
        .empty-state { text-align: center; padding: 20px 12px; font-size: 11px; color: var(--muted, #6b7280); }

        .ticket-form { display: flex; flex-direction: column; gap: 12px; }
        .form-group { display: flex; flex-direction: column; gap: 5px; }
        .form-group label { font-size: 10.5px; font-weight: 700; color: #383e47; }

        .input-field-wrap { position: relative; display: flex; align-items: center; width: 100%; min-height: 38px; padding: 0 12px; border-radius: 9px; border: 1px solid #dedbd4; background: #fdfcfb; transition: border-color 0.18s, box-shadow 0.18s; box-sizing: border-box; }
        .input-field-wrap:focus-within { border-color: var(--brown, #8c4a1e); box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.1); background: #fff; }
        .input-field-wrap input, .input-field-wrap select { width: 100%; border: 0; outline: 0; background: transparent; font-size: 11.5px; font-weight: 600; color: var(--text, #111827); }

        .textarea-wrap { position: relative; display: flex; width: 100%; padding: 10px 12px; border-radius: 9px; border: 1px solid #dedbd4; background: #fdfcfb; transition: border-color 0.18s, box-shadow 0.18s; box-sizing: border-box; }
        .textarea-wrap:focus-within { border-color: var(--brown, #8c4a1e); background: #fff; box-shadow: 0 0 0 3px rgba(113, 59, 23, 0.1); }
        .textarea-wrap textarea { width: 100%; border: 0; outline: 0; background: transparent; font-size: 11.5px; font-weight: 500; color: var(--text, #111827); resize: vertical; font-family: inherit; line-height: 1.45; }

        .ticket-error-box { padding: 8px 10px; border-radius: 8px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 10.5px; font-weight: 600; }

        .panel-action-row { margin-top: 4px; }
        .save-btn-primary { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 100%; padding: 10px 16px; border-radius: 9px; color: #fff; background: var(--brown, #8c4a1e); font-size: 11.5px; font-weight: 700; border: 0; transition: background 0.18s; cursor: pointer; touch-action: manipulation; }
        .save-btn-primary:hover:not(:disabled) { background: var(--brown-dark, #6d3412); }
        .save-btn-primary:disabled { opacity: 0.65; cursor: not-allowed; }

        .ticket-success-box { padding: 22px 16px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 6px; background: #fdfcfb; border-radius: 10px; border: 1px solid var(--border, #e5e7eb); }
        .success-icon { width: 44px; height: 44px; border-radius: 50%; background: #dcfce7; color: #166534; display: grid; place-items: center; }
        .ticket-success-box h3 { margin: 0; font-size: 14px; font-weight: 750; color: var(--text, #111827); }
        .ticket-success-box p { margin: 0; font-size: 11px; color: var(--muted, #6b7280); line-height: 1.4; }

        .ticket-history-list { display: flex; flex-direction: column; gap: 8px; }
        .ticket-history-item { padding: 10px 12px; border-radius: 9px; border: 1px solid #eae8e3; background: #fdfcfb; display: flex; flex-direction: column; gap: 5px; }
        .ticket-history-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .ticket-ref-badge { font-size: 9.5px; font-weight: 800; color: var(--brown, #8c4a1e); }
        .ticket-status-badge { font-size: 8.5px; font-weight: 700; text-transform: capitalize; padding: 2px 7px; border-radius: 999px; background: #fef3c7; color: #92400e; }
        .ticket-status-badge.resolved, .ticket-status-badge.closed { background: #dcfce7; color: #166534; }
        .ticket-status-badge.in_progress { background: #dbeafe; color: #1e40af; }
        .ticket-history-subj { font-size: 11px; font-weight: 700; color: var(--text, #111827); }
        .ticket-reply-note { font-size: 10px; line-height: 1.4; color: #3d1f10; background: #faf6f1; border-left: 2px solid var(--brown, #8c4a1e); padding: 5px 8px; border-radius: 4px; }
        .ticket-history-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 9.5px; color: var(--muted, #6b7280); }
        .ticket-history-meta span { display: inline-flex; align-items: center; gap: 3px; }
        .ticket-history-actions { display: inline-flex; align-items: center; gap: 8px; }
        .ticket-close-btn { padding: 3px 8px; border-radius: 6px; border: 1px solid #dedbd4; background: #fff; color: #3d1f10; font-size: 9px; font-weight: 700; cursor: pointer; transition: background 0.15s, border-color 0.15s; touch-action: manipulation; }
        .ticket-close-btn:hover:not(:disabled) { background: #f4f1ec; border-color: var(--brown, #8c4a1e); }
        .ticket-close-btn:disabled { opacity: 0.6; cursor: not-allowed; }

        .scroll-top-btn { position: fixed; right: 20px; bottom: 22px; width: 42px; height: 42px; border-radius: 50%; background: linear-gradient(135deg, #8c4a1e 0%, #3d1f10 100%); color: #fff; border: 1px solid rgba(255, 255, 255, 0.18); display: grid; place-items: center; cursor: pointer; box-shadow: 0 10px 24px rgba(61, 31, 16, 0.35); z-index: 900; transition: transform 0.2s ease, box-shadow 0.2s ease; touch-action: manipulation; }
        .scroll-top-btn:hover { transform: translateY(-2px); box-shadow: 0 14px 28px rgba(61, 31, 16, 0.45); }

        @media (max-width: 768px) {
          .support-container { gap: 8px; }
          .support-hero { padding: 14px; border-radius: 12px; }
          .support-hero-content { gap: 5px; }
          .banner-pill { font-size: 8px; padding: 3px 7px; }
          .support-hero-content h2 { font-size: 16px; }
          .support-hero-content p { font-size: 9.5px; }
          .support-search-bar { height: 42px; padding: 0 12px; gap: 8px; border-radius: 10px; margin-top: 3px; }
          .support-search-bar input { font-size: 16px; }

          .support-quick-grid { gap: 7px; }
          .support-quick-card { padding: 10px 11px; border-radius: 10px; gap: 9px; }
          .quick-icon-wrap { width: 30px; height: 30px; border-radius: 8px; }
          .support-quick-card h3 { font-size: 10.5px; }
          .support-quick-card p { font-size: 8.5px; }
          .quick-action-btn { padding: 5px 9px; font-size: 9px; border-radius: 7px; }

          .support-main-grid { gap: 8px; }
          .support-card { padding: 11px; border-radius: 11px; gap: 8px; }
          .section-heading h3 { font-size: 12px; }
          .section-heading p { font-size: 8.5px; }

          .faq-category-scroll { gap: 4px; }
          .category-pill { padding: 4px 8px; font-size: 8.5px; border-radius: 6px; }

          .faq-list { gap: 6px; }
          .faq-item { border-radius: 8px; }
          .faq-question-btn { padding: 9px 11px; gap: 8px; }
          .faq-tag { font-size: 7.5px; padding: 1.5px 5px; margin-bottom: 2px; }
          .faq-question-btn strong { font-size: 10px; }
          .faq-chevron-wrap { width: 18px; height: 18px; }
          .faq-answer { padding: 8px 11px 10px; font-size: 9.5px; }

          .ticket-form { gap: 8px; }
          .form-group { gap: 3px; }
          .form-group label { font-size: 9px; }
          .input-field-wrap { min-height: 42px; padding: 0 11px; border-radius: 8px; }
          .input-field-wrap input, .input-field-wrap select { font-size: 16px; }
          .textarea-wrap { padding: 9px 11px; border-radius: 8px; }
          .textarea-wrap textarea { font-size: 16px; }
          .save-btn-primary { padding: 9px 12px; font-size: 11px; border-radius: 8px; }

          .scroll-top-btn { right: 14px; bottom: 16px; width: 36px; height: 36px; }
        }
      `}</style>
    </div>
  );
}
