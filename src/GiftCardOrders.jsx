// GiftCardOrders.jsx: pending gift card orders for the admin
import React, { useCallback, useEffect, useState } from 'react';

const naira = (v) => `₦${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

function details(order) {
  try {
    return JSON.parse(order.gateway_response) || {};
  } catch {
    return {};
  }
}

export default function GiftCardOrders({ apiBase }) {
  const [orders, setOrders] = useState([]);
  const [cards, setCards] = useState({});
  const [message, setMessage] = useState('Loading orders...');
  const [busy, setBusy] = useState('');

  const call = useCallback(async (path, options = {}) => {
    const token = localStorage.getItem('cardnext_admin_token') || localStorage.getItem('ztech_token');
    const res = await fetch(`${apiBase}/api/gift-cards${path}`, {
      ...options,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || data.error || 'Request failed.');
    return data;
  }, [apiBase]);

  const load = useCallback(async () => {
    try {
      const data = await call('/sell/admin/pending');
      setOrders(data.orders || []);
      setMessage((m) => (m === 'Loading orders...' ? '' : m));
    } catch (err) {
      setMessage(err.message);
    }
  }, [call]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const reveal = async (reference) => {
    try {
      const data = await call(`/sell/admin/orders/${reference}/card`);
      setCards((c) => ({ ...c, [reference]: data.card }));
    } catch (err) {
      setMessage(err.message);
    }
  };

  const decide = async (order, status) => {
    const question = status === 'APPROVED'
      ? `Credit ${naira(order.amount)} to user ${order.user_id}? This cannot be undone here.`
      : `Reject ${order.reference}?`;
    if (!window.confirm(question)) return;
    setBusy(order.reference);
    try {
      await call(`/sell/${order.reference}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setMessage(status === 'APPROVED' ? `${naira(order.amount)} credited.` : 'Order rejected.');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy('');
      load();
    }
  };

  return (
    <section>
      <div className="gc-head">
        <h3>Waiting for you ({orders.length})</h3>
        <button type="button" onClick={load}>Refresh</button>
      </div>
      {message && <p role="status">{message}</p>}
      {orders.map((o) => {
        const d = details(o);
        const secret = cards[o.reference];
        return (
          <article className="gc-panel" key={o.reference}>
            <div className="gc-head">
              <strong>{d.brand} {d.symbol}{d.amount}</strong>
              <strong className="gc-pay">{naira(o.amount)}</strong>
            </div>
            <small>User {o.user_id}, {d.country}, {d.cardType}, ₦{d.ratePerUnit} per unit</small>
            <small>{o.reference}, {new Date(o.created_at).toLocaleString()}</small>
            {secret && (
              <div className="gc-secret">
                {secret.code && <div>Code: <code>{secret.code}</code></div>}
                {secret.pin && <div>PIN: <code>{secret.pin}</code></div>}
                {secret.image && <img src={secret.image} alt="Submitted gift card" />}
              </div>
            )}
            <div className="gc-actions">
              <button type="button" onClick={() => reveal(o.reference)}>View card</button>
              <button type="button" disabled={busy === o.reference} onClick={() => decide(o, 'REJECTED')}>Reject</button>
              <button type="button" className="gc-main" disabled={busy === o.reference} onClick={() => decide(o, 'APPROVED')}>Approve and credit</button>
            </div>
          </article>
        );
      })}
      {!orders.length && !message && <p>No pending orders. New ones appear here automatically.</p>}
    </section>
  );
}
