// GiftCardAdmin.jsx: orders, simple rates and sell page settings
import React, { useCallback, useEffect, useState } from 'react';
import { normalizeSellConfig } from './giftcardsell';
import GiftCardOrders from './GiftCardOrders';
import GiftCardSellEditor from './GiftCardSellEditor';

const TABS = [['orders', 'Orders'], ['rates', 'Rates'], ['page', 'Sell page settings']];
const naira = (v) => `₦${Math.round(v || 0).toLocaleString()}`;

export default function GiftCardAdmin({ apiBase }) {
  const [tab, setTab] = useState('orders');
  return (
    <div className="gc">
      <div className="gc-tabs">
        {TABS.map(([id, name]) => (
          <button key={id} type="button" className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      {tab === 'orders' && <GiftCardOrders apiBase={apiBase} />}
      {tab === 'rates' && <Rates apiBase={apiBase} />}
      {tab === 'page' && <GiftCardSellEditor apiBase={apiBase} />}
    </div>
  );
}

function Rates({ apiBase }) {
  const [config, setConfig] = useState(null);
  const [prices, setPrices] = useState({});
  const [exact, setExact] = useState(false);
  const [status, setStatus] = useState('Loading rates...');

  const show = useCallback((server) => {
    const n = normalizeSellConfig(server);
    const countries = server.countries?.length ? server.countries : n.countries;
    const next = { ...server, brands: n.brands, tiers: n.tiers, countries, cardTypes: n.cardTypes,
      enabledMethods: n.enabledMethods, text: n.text, currencies: n.currencies, typeFactors: n.typeFactors };
    const base = Number(countries.find((c) => c.code === 'US')?.baseRate) || 0;
    setConfig(next);
    setPrices(Object.fromEntries(next.brands.map((b) => [b.id, Math.round(base * Number(b.multiplier || 1))])));
    setExact(next.tiers.every((t) => !Number(t.bonus)) && next.cardTypes.every((t) => Number(next.typeFactors?.[t]) === 1));
  }, []);

  useEffect(() => {
    fetch(`${apiBase}/api/gift-cards/sell-config`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!d.config || d.fallback) throw new Error();
        show(d.config);
        setStatus('');
      })
      .catch(() => setStatus('Could not load the rates. Check the server and reopen this tab.'));
  }, [apiBase, show]);

  if (!config) return <p>{status}</p>;

  const us = config.countries.find((c) => c.code === 'US');
  if (!us) return <p>Add the United States (code US) under Sell page settings first.</p>;

  const save = async () => {
    if (config.brands.some((b) => !(Number(prices[b.id]) > 0))) return setStatus('Enter a price above 0 for every card.');
    const token = localStorage.getItem('cardnext_admin_token') || localStorage.getItem('ztech_token');
    // Keep the US base rate and store each card price as a multiple of it.
    const base = Number(us.baseRate) || Number(prices[config.brands[0].id]);
    const body = {
      ...config,
      countries: config.countries.map((c) => (c.code === 'US' ? { ...c, baseRate: base } : c)),
      brands: config.brands.map((b) => ({ ...b, multiplier: Number(prices[b.id]) / base })),
      tiers: exact ? config.tiers.map((t) => ({ ...t, bonus: 0 })) : config.tiers,
      typeFactors: exact ? Object.fromEntries(config.cardTypes.map((t) => [t, 1])) : config.typeFactors,
      updatedAt: Date.now(),
    };
    setStatus('Saving...');
    try {
      const res = await fetch(`${apiBase}/api/gift-cards/sell-config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ config: body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setStatus(res.status === 401 ? 'Sign in as admin again.' : data.message || 'Save failed.');
      show(data.config);
      window.dispatchEvent(new CustomEvent('cardnext:sell-config-updated', { detail: normalizeSellConfig(data.config) }));
      setStatus('Saved. New orders use these rates.');
    } catch {
      setStatus('Could not reach the server. Nothing was saved.');
    }
  };

  return (
    <div className="gc-panel">
      <h3>What you pay per $1</h3>
      {config.brands.map((b) => (
        <label className="gc-rate" key={b.id}>
          <span>{b.name}</span>
          <span>₦ <input type="number" inputMode="decimal" min="0" value={prices[b.id] ?? ''}
            onChange={(e) => setPrices({ ...prices, [b.id]: e.target.value })} /></span>
          <small>$100 = {naira(prices[b.id] * 100)}</small>
        </label>
      ))}
      <label className="gc-check">
        <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} />
        Pay exactly these prices (no size bonuses or format discounts)
      </label>
      <button type="button" className="gc-main" onClick={save}>Save rates</button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
