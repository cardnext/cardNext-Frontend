// GiftCardAdmin.jsx: orders, simple rates and sell page settings
import React, { useCallback, useEffect, useState } from 'react';
import { normalizeSellConfig, rangeText } from './giftcardsell';
import GiftCardOrders from './GiftCardOrders';
import GiftCardSellEditor from './GiftCardSellEditor';

const TABS = [['orders', 'Orders'], ['rates', 'Rates'], ['page', 'Sell page']];
const naira = (v) => `₦${Math.round(v || 0).toLocaleString()}`;

const CSS = `
.gc{max-width:760px;margin:0 auto;color:#3d1f10;text-align:left;font-size:14px}
.gc *{box-sizing:border-box}
.gc h3{margin:0;font-size:17px}
.gc p{margin:6px 0;color:#6b4a35}
.gc small{display:block;color:#7a5a44}
.gc button{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #d5c1a8;background:#fff;color:#3d1f10;font-weight:700;cursor:pointer}
.gc button:disabled{opacity:.5;cursor:not-allowed}
.gc button.gc-main,.gc .gc-chips button.on{background:#3d1f10;border-color:#3d1f10;color:#fff}
.gc input:not([type=checkbox]):not([type=color]):not([type=file]){width:100%;min-width:0;height:42px;padding:0 10px;border:1px solid #d5c1a8;border-radius:10px;background:#fff;color:#3d1f10;font-size:16px}
.gc input[type=color]{width:100%;height:42px}
.gc :focus-visible{outline:2px solid #8c522b;outline-offset:2px}
.gc .gc-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;background:#efe4d6;border-radius:14px;margin-bottom:14px}
.gc .gc-tabs button{border:0;background:transparent}
.gc .gc-tabs button.on{background:#fff;box-shadow:0 1px 4px #3d1f1022}
.gc-panel,.gc details.gc-sec{background:#fff;border:1px solid #e5d5c0;border-radius:14px;padding:14px;margin-bottom:12px}
.gc-head,.gc-actions,.gc-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px}
.gc-pay{font-size:20px}
.gc-secret{background:#faf7f2;border-radius:10px;padding:10px;margin:8px 0;overflow-wrap:anywhere}
.gc-secret img{display:block;max-width:100%;border-radius:8px}
.gc-actions{justify-content:flex-end;margin:10px 0 0}
.gc-chips{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.gc-rate{display:grid;grid-template-columns:1fr 170px 130px;gap:10px;align-items:center;padding:10px 0;border-top:1px solid #f0e6d8}
.gc .gc-step{margin:14px 0 4px;font-weight:800;color:#3d1f10}
.gc-range{display:grid;grid-template-columns:1fr 1fr 1.4fr 44px;gap:10px;align-items:end;padding:10px 0;border-bottom:1px solid #f0e6d8}
.gc-range label{font-size:12px;font-weight:700}
.gc-check{display:flex;align-items:center;gap:8px;min-height:40px}
.gc summary{cursor:pointer;font-weight:800;padding:6px 0}
.gc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;align-items:end;padding:10px 0;border-top:1px solid #f0e6d8}
.gc-grid label{font-size:12px;font-weight:700}
.gc .gc-bar{position:sticky;bottom:0;z-index:700;background:#fffdf9;border:1px solid #e5d5c0;border-radius:14px;padding:10px;margin:12px 0 0}
@media(max-width:600px){
.gc-rate{grid-template-columns:1fr 1fr}
.gc-rate small{grid-column:1/-1}
.gc-range{grid-template-columns:1fr 1fr}
.gc-range label:nth-of-type(3){grid-column:1}
.gc-chips{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}
.gc-chips button{flex:0 0 auto}
.gc .gc-tabs button{padding:0 4px;font-size:13px}
.gc-actions button,.gc-bar .gc-main{flex:1 1 100%}
}
`;

export default function GiftCardAdmin({ apiBase }) {
  const [tab, setTab] = useState('orders');
  return (
    <div className="gc">
      <style>{CSS}</style>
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

const EMPTY = { name: '', code: '', currency: '', symbol: '', flag: '', baseRate: '' };

function Rates({ apiBase }) {
  const [config, setConfig] = useState(null);
  const [open, setOpen] = useState('');
  const [place, setPlace] = useState('');
  const [fresh, setFresh] = useState(EMPTY);
  const [exact, setExact] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Loading rates...');

  const show = useCallback((server) => {
    const n = normalizeSellConfig(server);
    const countries = server.countries?.length ? server.countries : n.countries;
    setConfig({ ...server, brands: n.brands, tiers: [...n.tiers].sort((a, b) => a.from - b.from), countries, cardTypes: n.cardTypes,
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

  const card = config.brands.find((b) => b.id === open) || config.brands[0];

  const update = (code, patch) => {
    setConfig((cfg) => ({ ...cfg, countries: cfg.countries.map((c) => (c.code === code ? { ...c, ...patch } : c)) }));
    setStatus('Unsaved changes.');
  };

  const country = config.countries.find((x) => x.code === place) || config.countries[0];

  const setTiers = (tiers) => {
    setConfig((cfg) => ({ ...cfg, tiers }));
    setStatus('Unsaved changes.');
  };
  const digits = (v) => v.replace(/[^0-9]/g, '');
  const money = (v) => v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
  const editRange = (id, patch) => setTiers(config.tiers.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const addRange = () => {
    setTiers([...config.tiers, { id: `tier-${Date.now()}`, from: '', to: '', sampleAmount: '10', bonus: 0, label: '', tag: 'Base' }]);
  };
  const removeRange = (id) => {
    if (config.tiers.length <= 1) return setStatus('At least one range must remain.');
    setTiers(config.tiers.filter((t) => t.id !== id));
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
    const rows = config.tiers.map((t, i) => ({
      row: i + 1,
      tier: { ...t, from: t.from === '' ? NaN : Number(t.from), to: t.to === '' || t.to == null ? null : Number(t.to) },
    }));
    const wrong = rows.find(({ tier }) => !(tier.from >= 0) || (tier.to !== null && !(tier.to >= tier.from)));
    if (wrong) return setStatus(`Fix range ${wrong.row}: fill in From, and To must not be smaller.`);
    rows.sort((a, b) => a.tier.from - b.tier.from);
    const clash = rows.findIndex(({ tier }, i) => i > 0 && (rows[i - 1].tier.to === null || tier.from <= rows[i - 1].tier.to));
    if (clash > 0) {
      return setStatus(`Ranges ${rows[clash - 1].row} and ${rows[clash].row} overlap. Each amount can only be in one range.`);
    }
    const tiers = rows.map((r) => r.tier);
    const token = localStorage.getItem('cardnext_admin_token') || localStorage.getItem('ztech_token');
    const body = {
      ...config,
      countries: config.countries.map((c) => ({
        ...c,
        baseRate: Number(c.baseRate),
        prices: Object.fromEntries(Object.entries(c.prices || {}).filter(([, v]) => v !== '').map(([id, v]) => [id, Number(v)])),
      })),
      tiers: tiers.map((t) => ({ ...t, label: rangeText(tiers, t), bonus: exact ? 0 : t.bonus })),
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
      <p className="gc-step">1. Gift card</p>
      <div className="gc-chips">
        {config.brands.map((b) => (
          <button key={b.id} type="button" className={b.id === card.id ? 'on' : ''} onClick={() => setOpen(b.id)}>{b.name}</button>
        ))}
      </div>
      <p className="gc-step">2. Country</p>
      <div className="gc-chips">
        {config.countries.map((x) => (
          <button key={x.code} type="button" className={x.code === country.code ? 'on' : ''} onClick={() => setPlace(x.code)}>
            {x.flag} {x.name}{x.enabled === false ? ' (hidden)' : ''}
          </button>
        ))}
      </div>
      <p className="gc-step">3. {card.name} in {country.name}</p>
      <small>Type each range and the naira you pay per {country.symbol}1. A blank rate uses the grey one. From and To are the same for all cards and countries; the rate is only for {card.name} in {country.name}.</small>
      {config.tiers.map((t) => {
        const key = `${card.id}|${t.id}`;
        const own = country.prices?.[key] ?? '';
        const auto = Math.round((Number(country.prices?.[card.id]) || Number(country.baseRate || 0) * Number(card.multiplier || 1))
          * (1 + (exact ? 0 : Number(t.bonus) || 0)));
        return (
          <div className="gc-range" key={t.id}>
            <label>From ({country.symbol})
              <input inputMode="numeric" value={t.from}
                onChange={(e) => editRange(t.id, { from: digits(e.target.value), sampleAmount: digits(e.target.value) || '10' })} />
            </label>
            <label>To ({country.symbol})
              <input inputMode="numeric" placeholder="and above" value={t.to ?? ''}
                onChange={(e) => editRange(t.id, { to: digits(e.target.value) })} />
            </label>
            <label>Rate (₦)
              <input inputMode="decimal" value={own} placeholder={String(auto)}
                onChange={(e) => update(country.code, { prices: { ...country.prices, [key]: money(e.target.value) } })} />
            </label>
            <button type="button" aria-label="Remove range" onClick={() => removeRange(t.id)}>✕</button>
          </div>
        );
      })}
      <button type="button" onClick={addRange}>+ Add range</button>

      <details className="gc-sec">
        <summary>Countries and automatic rates</summary>
        {config.countries.map((c) => (
          <div className="gc-rate" key={c.code}>
            <span>{c.flag} {c.name}</span>
            <span>₦ <input type="number" inputMode="decimal" min="0" aria-label={`${c.name} base rate`}
              value={c.baseRate ?? ''} onChange={(e) => update(c.code, { baseRate: e.target.value })} /> per {c.symbol}1</span>
            <label><input type="checkbox" checked={c.enabled !== false} onChange={(e) => update(c.code, { enabled: e.target.checked })} /> Show</label>
            <button type="button" onClick={() => removeCountry(c)}>Remove</button>
          </div>
        ))}
      </details>

      <details className="gc-sec">
        <summary>Add a country</summary>
        {[['name', 'Country name'], ['code', 'Code, e.g. AU'], ['currency', 'Currency, e.g. AUD'],
          ['symbol', 'Symbol, e.g. A$'], ['flag', 'Flag emoji (optional)'], ['baseRate', 'Naira per 1 unit']].map(([key, label]) => (
          <label className="gc-rate" key={key}>
            <span>{label}</span>
            <input inputMode={key === 'baseRate' ? 'decimal' : 'text'} value={fresh[key]}
              onChange={(e) => setFresh({ ...fresh, [key]: e.target.value })} />
          </label>
        ))}
        <button type="button" onClick={addCountry}>Add country</button>
      </details>

      <label className="gc-check">
        <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} />
        Pay exactly these prices in every country (no size bonuses or format discounts)
      </label>
      <div className="gc-bar">
        <span role="status">{status}</span>
        <button type="button" className="gc-main" disabled={busy} onClick={save}>Save rates</button>
      </div>
    </div>
  );
}
