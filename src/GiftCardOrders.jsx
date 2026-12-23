// GiftCardOrders.jsx: pending gift card orders for the admin
import React, { useCallback, useEffect, useState } from 'react';

const card = { border: '1px solid #cbb499', borderRadius: 10, padding: 12, marginTop: 8, background: '#fff', color: '#3d1f10', fontSize: 13 };
const btn = { padding: '9px 12px', borderRadius: 8, border: '1px solid #8c522b', background: '#f5ece0', color: '#3d1f10', fontWeight: 800, fontSize: 12, cursor: 'pointer', marginRight: 6, marginTop: 6 };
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
    <section style={{ maxWidth: 540, margin: '0 auto 16px', width: '100%' }}>
      <h3 style={{ margin: '0 0 4px' }}>Pending gift card orders ({orders.length})</h3>
      <button type="button" style={btn} onClick={load}>Refresh</button>
      {message && <p role="status">{message}</p>}
      {orders.map((o) => {
        const d = details(o);
        const secret = cards[o.reference];
        return (
          <div style={card} key={o.reference}>
            <strong>{d.brand} {d.symbol}{d.amount}</strong> ({d.country}, {d.cardType})
            <div>Pay user {o.user_id}: <strong>{naira(o.amount)}</strong> at ₦{d.ratePerUnit} per unit</div>
            <div style={{ fontSize: 11 }}>{o.reference} · {new Date(o.created_at).toLocaleString()}</div>
            {secret && (
              <div style={{ wordBreak: 'break-all', marginTop: 6 }}>
                {secret.code && <div>Code: <code>{secret.code}</code></div>}
                {secret.pin && <div>PIN: <code>{secret.pin}</code></div>}
                {secret.image && <img src={secret.image} alt="Submitted gift card" style={{ maxWidth: '100%' }} />}
              </div>
            )}
            <button type="button" style={btn} onClick={() => reveal(o.reference)}>View card</button>
            <button type="button" style={btn} disabled={busy === o.reference} onClick={() => decide(o, 'APPROVED')}>Approve and credit</button>
            <button type="button" style={btn} disabled={busy === o.reference} onClick={() => decide(o, 'REJECTED')}>Reject</button>
          </div>
        );
      })}
      {!orders.length && !message && <p>No pending orders.</p>}
    </section>
  );
}
