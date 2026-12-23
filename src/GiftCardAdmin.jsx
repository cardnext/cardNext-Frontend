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

const big = { fontSize: 16 }; // 16px stops phones zooming into inputs
const EMPTY = { name: '', code: '', currency: '', symbol: '', flag: '', baseRate: '' };

function Rates({ apiBase }) {
  const [config, setConfig] = useState(null);
  const [open, setOpen] = useState('');
  const [fresh, setFresh] = useState(EMPTY);
  const [exact, setExact] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Loading rates...');

  const show = useCallback((server) => {
    const n = normalizeSellConfig(server);
    const countries = server.countries?.length ? server.countries : n.countries;
    setConfig({ ...server, brands: n.brands, tiers: n.tiers, countries, cardTypes: n.cardTypes,
      enabledMethods: n.enabledMethods, text: n.text, currencies: n.currencies, typeFactors: n.typeFactors });
    setExact(n.tiers.every((t) => !Number(t.bonus)) && n.cardTypes.every((t) => Number(n.typeFactors?.[t]) === 1));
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

  const update = (code, patch) => {
    setConfig((cfg) => ({ ...cfg, countries: cfg.countries.map((c) => (c.code === code ? { ...c, ...patch } : c)) }));
    setStatus('Unsaved changes.');
  };

  const addCountry = () => {
    const next = {
      name: fresh.name.trim(),
      code: fresh.code.trim().toUpperCase(),
      currency: fresh.currency.trim().toUpperCase(),
      symbol: fresh.symbol.trim(),
      flag: fresh.flag.trim() || '🌍',
      baseRate: Number(fresh.baseRate),
    };
    if (!next.name || next.code.length !== 2 || next.currency.length !== 3 || !next.symbol || !(next.baseRate > 0)) {
      return setStatus('Fill in the name, 2-letter code, 3-letter currency, symbol and rate.');
    }
    if (config.countries.some((c) => c.code === next.code)) return setStatus(`${next.code} is already in the list.`);
    setConfig({ ...config, countries: [...config.countries, { ...next, defaultCurrency: next.currency, enabled: true, prices: {} }] });
    setFresh(EMPTY);
    setStatus(`${next.name} added. Press Save rates to publish it.`);
  };

  const removeCountry = (country) => {
    if (config.countries.length <= 1) return setStatus('At least one country must remain.');
    if (!window.confirm(`Remove ${country.name} from every gift card?`)) return;
    setConfig({ ...config, countries: config.countries.filter((c) => c.code !== country.code) });
    setStatus('Removed. Press Save rates to publish the change.');
  };

  const save = async () => {
    const bad = config.countries.find((c) => !(Number(c.baseRate) > 0)
      || Object.values(c.prices || {}).some((v) => v !== '' && !(Number(v) > 0)));
    if (bad) {
      return setStatus(`Check ${bad.name}: rates must be above 0. Leave a price blank to use the automatic one.`);
    }
    const token = localStorage.getItem('cardnext_admin_token') || localStorage.getItem('ztech_token');
    const body = {
      ...config,
      countries: config.countries.map((c) => ({
        ...c,
        baseRate: Number(c.baseRate),
        prices: Object.fromEntries(Object.entries(c.prices || {}).filter(([, v]) => v !== '').map(([id, v]) => [id, Number(v)])),
      })),
      tiers: exact ? config.tiers.map((t) => ({ ...t, bonus: 0 })) : config.tiers,
      typeFactors: exact ? Object.fromEntries(config.cardTypes.map((t) => [t, 1])) : config.typeFactors,
      updatedAt: Date.now(),
    };
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gc-panel">
      <h3>Gift card rates by country</h3>
      <p>Open a card and type what you pay per 1 unit in each country. Blank uses the automatic price shown in grey.</p>
      {config.brands.map((b) => (
        <details key={b.id} open={open === b.id}>
          <summary onClick={(e) => { e.preventDefault(); setOpen(open === b.id ? '' : b.id); }}>{b.name}</summary>
          {config.countries.map((c) => {
            const auto = Math.round(Number(c.baseRate || 0) * Number(b.multiplier || 1));
            const own = c.prices?.[b.id] ?? '';
            return (
              <label className="gc-rate" key={c.code}>
                <span>{c.flag} {c.name}{c.enabled === false ? ' (hidden)' : ''}</span>
                <span>₦ <input style={big} type="number" inputMode="decimal" min="0" value={own} placeholder={String(auto)}
                  onChange={(e) => update(c.code, { prices: { ...c.prices, [b.id]: e.target.value } })} /> per {c.symbol}1</span>
                <small>{c.symbol}100 = {naira((Number(own) || auto) * 100)}</small>
              </label>
            );
          })}
        </details>
      ))}

      <details>
        <summary>Countries and automatic rates</summary>
        {config.countries.map((c) => (
          <div className="gc-rate" key={c.code}>
            <span>{c.flag} {c.name}</span>
            <span>₦ <input style={big} type="number" inputMode="decimal" min="0" aria-label={`${c.name} base rate`}
              value={c.baseRate ?? ''} onChange={(e) => update(c.code, { baseRate: e.target.value })} /> per {c.symbol}1</span>
            <label><input type="checkbox" checked={c.enabled !== false} onChange={(e) => update(c.code, { enabled: e.target.checked })} /> Show</label>
            <button type="button" onClick={() => removeCountry(c)}>Remove</button>
          </div>
        ))}
      </details>

      <details>
        <summary>Add a country</summary>
        {[['name', 'Country name'], ['code', 'Code, e.g. AU'], ['currency', 'Currency, e.g. AUD'],
          ['symbol', 'Symbol, e.g. A$'], ['flag', 'Flag emoji (optional)'], ['baseRate', 'Naira per 1 unit']].map(([key, label]) => (
          <label className="gc-rate" key={key}>
            <span>{label}</span>
            <input style={big} inputMode={key === 'baseRate' ? 'decimal' : 'text'} value={fresh[key]}
              onChange={(e) => setFresh({ ...fresh, [key]: e.target.value })} />
          </label>
        ))}
        <button type="button" onClick={addCountry}>Add country</button>
      </details>

      <label className="gc-check">
        <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} />
        Pay exactly these prices in every country (no size bonuses or format discounts)
      </label>
      <button type="button" className="gc-main" disabled={busy} onClick={save}>Save rates</button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
