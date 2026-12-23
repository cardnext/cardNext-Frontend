// GiftCardSellEditor.jsx: the real sell page plus edit fields
import React, { useCallback, useEffect, useState } from 'react';
import GiftCardSellPage, { normalizeSellConfig } from './giftcardsell';

const KEY_STORAGE = 'cardnext_gift_admin_key';
const EVENTS = ['cardnext:giftcard-sell-config-updated', 'cardnext:sell-config-updated'];

const box = { border: '1px dashed #8c522b', borderRadius: 10, padding: 10, marginTop: 10, textAlign: 'left', background: '#fffdf9' };
const row = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'flex-end', marginBottom: 8 };
const btn = { padding: '7px 12px', borderRadius: 8, border: '1px solid #8c522b', background: '#f5ece0', color: '#3d1f10', fontWeight: 800, fontSize: 12, cursor: 'pointer' };
const input = { width: '100%', height: 34, padding: '0 8px', borderRadius: 7, border: '1px solid #cbb499', fontSize: 16, color: '#3d1f10', background: '#fff' };

function Field({ label, value, onChange, width = 100, type = 'text' }) {
  return (
    <label style={{ flex: `1 1 ${width}px`, fontSize: 10, fontWeight: 800, color: '#713b17' }}>
      {label}
      <input style={input} type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function fromServer(server) {
  const n = normalizeSellConfig(server);
  return {
    ...server,
    brands: n.brands,
    tiers: n.tiers,
    countries: server.countries?.length ? server.countries : n.countries,
    cardTypes: n.cardTypes,
    enabledMethods: n.enabledMethods,
    text: n.text,
    currencies: n.currencies,
    typeFactors: n.typeFactors,
  };
}

export default function GiftCardSellEditor({ apiBase }) {
  const [draft, setDraft] = useState(null);
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem(KEY_STORAGE) || '');
  const [status, setStatus] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newCurrency, setNewCurrency] = useState('');

  const load = useCallback(async () => {
    setStatus('Loading...');
    try {
      const res = await fetch(`${apiBase}/api/gift-cards/sell-config`, { cache: 'no-store' });
      const data = await res.json();
      // A fallback reply means the database read failed. Saving it would wipe the real settings.
      if (!res.ok || !data.config || data.fallback) throw new Error();
      setDraft(fromServer(data.config));
      setDirty(false);
      setStatus('');
    } catch {
      setStatus('Could not load the saved settings. Check the server, then press Reload.');
    }
  }, [apiBase]);

  useEffect(() => {
    load();
  }, [load]);

  if (!draft) {
    return (
      <div style={box}>
        <p>{status}</p>
        <button type="button" style={btn} onClick={load}>Reload</button>
      </div>
    );
  }

  const set = (patch) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };
  const edit = (list, i, patch) => set({ [list]: draft[list].map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  const remove = (list, i) => {
    if (draft[list].length <= 1) return setStatus('At least one item must remain.');
    set({ [list]: draft[list].filter((_, n) => n !== i) });
  };
  const add = (list, item) => set({ [list]: [...draft[list], item] });
  const label = (key, name) => (
    <Field key={key} label={name} width={150} value={draft.text[key]} onChange={(v) => set({ text: { ...draft.text, [key]: v } })} />
  );
  const removeBtn = (list, i) => (
    <button type="button" style={btn} onClick={() => remove(list, i)}>Remove</button>
  );

  const send = async (method) => {
    if (!adminKey) return setStatus('Enter your gift admin key first.');
    setBusy(true);
    setStatus(method === 'PUT' ? 'Saving...' : 'Resetting...');
    try {
      const res = await fetch(`${apiBase}/api/gift-cards/sell-config`, {
        method,
        headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
        body: method === 'PUT' ? JSON.stringify({ config: { ...draft, updatedAt: Date.now() } }) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(res.status === 401 ? 'Wrong admin key. Nothing was saved.' : data.message || 'Save failed.');
        return;
      }
      sessionStorage.setItem(KEY_STORAGE, adminKey);
      const next = fromServer(data.config);
      setDraft(next);
      setDirty(false);
      const published = { ...normalizeSellConfig(next), updatedAt: Date.now() };
      localStorage.setItem('cardnext_giftcard_sell_config_v1', JSON.stringify(published));
      EVENTS.forEach((n) => window.dispatchEvent(new CustomEvent(n, { detail: published })));
      setStatus(method === 'PUT' ? 'Saved. The sell page now uses these settings.' : 'Reset to defaults.');
    } catch {
      setStatus('Could not reach the server. Nothing was saved.');
    } finally {
      setBusy(false);
    }
  };

  const slots = {
    top: (
      <div style={{ ...box, maxWidth: 540, width: '100%', margin: '0 auto' }}>
        <div style={row}>
          <Field label="Gift admin key" type="password" width={180} value={adminKey} onChange={setAdminKey} />
          <button type="button" style={btn} disabled={busy} onClick={() => send('PUT')}>
            {dirty ? 'Save changes' : 'Save'}
          </button>
          <button type="button" style={btn} disabled={busy} onClick={load}>Discard</button>
          <button type="button" style={btn} disabled={busy} onClick={() => window.confirm('Reset all gift card settings to defaults?') && send('DELETE')}>
            Reset
          </button>
        </div>
        {status && <p role="status" style={{ fontSize: 12, fontWeight: 800 }}>{status}</p>}
        <details>
          <summary>Edit top bar and currencies</summary>
          <div style={row}>{label('currencyTitle', 'Currency menu title')}{label('wallet', 'Wallet label')}</div>
          {Object.entries(draft.currencies).map(([code, c]) => (
            <div style={row} key={code}>
              <strong>{code}</strong>
              {['symbol', 'label', 'name', 'rate'].map((f) => (
                <Field key={f} label={f === 'rate' ? 'Per 1 USD' : f} width={70} value={c[f]}
                  onChange={(v) => set({ currencies: { ...draft.currencies, [code]: { ...c, [f]: v } } })} />
              ))}
            </div>
          ))}
          <div style={row}>
            <Field label="New currency code" value={newCurrency} onChange={(v) => setNewCurrency(v.toUpperCase().slice(0, 3))} />
            <button type="button" style={btn} onClick={() => {
              if (newCurrency.length !== 3 || draft.currencies[newCurrency]) return;
              set({ currencies: { ...draft.currencies, [newCurrency]: { code: newCurrency, symbol: newCurrency, label: newCurrency, name: newCurrency, rate: 1 } } });
              setNewCurrency('');
            }}>Add currency</button>
          </div>
        </details>
      </div>
    ),
    brands: (
      <details style={box}>
        <summary>Edit gift cards ({draft.brands.length})</summary>
        <div style={row}>{label('step1', 'Section title')}{label('brandPlaceholder', 'Placeholder')}</div>
        {draft.brands.map((b, i) => (
          <div style={{ ...row, borderBottom: '1px solid #e5d5c0', paddingBottom: 8 }} key={b.id}>
            <Field label="Name" width={140} value={b.name} onChange={(v) => edit('brands', i, { name: v })} />
            <Field label="Category" width={130} value={b.category} onChange={(v) => edit('brands', i, { category: v })} />
            <Field label="Badge" width={60} value={b.badge} onChange={(v) => edit('brands', i, { badge: v.slice(0, 4) })} />
            <Field label="Rate multiplier" width={70} value={b.multiplier} onChange={(v) => edit('brands', i, { multiplier: v })} />
            <Field label="ETA minutes" width={60} value={b.etaMins} onChange={(v) => edit('brands', i, { etaMins: v })} />
            <Field label="Badge color" width={60} type="color" value={b.bg} onChange={(v) => edit('brands', i, { bg: v })} />
            <Field label="Text color" width={60} type="color" value={b.fg} onChange={(v) => edit('brands', i, { fg: v })} />
            {removeBtn('brands', i)}
          </div>
        ))}
        <button type="button" style={btn} onClick={() => add('brands', { id: `brand-${Date.now()}`, name: 'New card', category: 'Gift Card', badge: 'NEW', bg: '#3d1f10', fg: '#f3c77c', multiplier: 1, etaMins: 10 })}>
          Add gift card
        </button>
      </details>
    ),
    countries: (
      <details style={box}>
        <summary>Edit countries and rates ({draft.countries.length})</summary>
        <div style={row}>{label('step2', 'Section title')}{label('countryFirst', 'Locked text')}{label('countryPlaceholder', 'Placeholder')}</div>
        {draft.countries.map((c, i) => (
          <div style={{ ...row, borderBottom: '1px solid #e5d5c0', paddingBottom: 8 }} key={i}>
            <Field label="Flag" width={50} value={c.flag} onChange={(v) => edit('countries', i, { flag: v })} />
            <Field label="Name" width={130} value={c.name} onChange={(v) => edit('countries', i, { name: v })} />
            <Field label="Code" width={50} value={c.code} onChange={(v) => edit('countries', i, { code: v.toUpperCase() })} />
            <Field label="Currency" width={60} value={c.currency} onChange={(v) => edit('countries', i, { currency: v.toUpperCase(), defaultCurrency: v.toUpperCase() })} />
            <Field label="Symbol" width={50} value={c.symbol} onChange={(v) => edit('countries', i, { symbol: v })} />
            <Field label="Naira per unit" width={90} value={c.baseRate} onChange={(v) => edit('countries', i, { baseRate: v })} />
            <label style={{ fontSize: 12 }}>
              <input type="checkbox" checked={c.enabled !== false} onChange={(e) => edit('countries', i, { enabled: e.target.checked })} /> Show
            </label>
            {removeBtn('countries', i)}
          </div>
        ))}
        <button type="button" style={btn} onClick={() => add('countries', { code: `N${draft.countries.length}`, name: 'New country', flag: '🌍', currency: 'USD', defaultCurrency: 'USD', symbol: '$', baseRate: 1200, enabled: true })}>
          Add country
        </button>
      </details>
    ),
    details: (
      <details style={box}>
        <summary>Edit formats, tiers, methods and labels</summary>
        <div style={row}>
          {label('step3', 'Section title')}{label('format', 'Format label')}{label('amount', 'Amount label')}
          {label('tier', 'Tier label')}{label('payout', 'Payout label')}{label('method', 'Method label')}
          {label('code', 'Code label')}{label('codePlaceholder', 'Code placeholder')}{label('upload', 'Upload label')}
          {label('uploadButton', 'Upload button')}{label('sell', 'Sell button')}{label('footer', 'Footer text')}
        </div>
        <strong>Formats</strong>
        {draft.cardTypes.map((t, i) => (
          <div style={row} key={i}>
            <Field label="Name" width={160} value={t} onChange={(v) => {
              const factors = { ...draft.typeFactors };
              if (factors[t] !== undefined) {
                factors[v] = factors[t];
                delete factors[t];
              }
              set({ cardTypes: draft.cardTypes.map((x, n) => (n === i ? v : x)), typeFactors: factors });
            }} />
            <Field label="Rate multiplier" width={80} value={draft.typeFactors[t] ?? (t.toLowerCase().includes('physical') ? 0.97 : 1)}
              onChange={(v) => set({ typeFactors: { ...draft.typeFactors, [t]: v } })} />
            {removeBtn('cardTypes', i)}
          </div>
        ))}
        <button type="button" style={btn} onClick={() => add('cardTypes', `Format ${draft.cardTypes.length + 1}`)}>Add format</button>
        <p><strong>Value tiers</strong></p>
        {draft.tiers.map((t, i) => (
          <div style={row} key={t.id}>
            <Field label="Label" width={110} value={t.label} onChange={(v) => edit('tiers', i, { label: v })} />
            <Field label="Starts at" width={60} value={t.from} onChange={(v) => edit('tiers', i, { from: v })} />
            <Field label="Fills amount" width={60} value={t.sampleAmount} onChange={(v) => edit('tiers', i, { sampleAmount: v })} />
            <Field label="Bonus (0.025 = 2.5%)" width={90} value={t.bonus} onChange={(v) => edit('tiers', i, { bonus: v })} />
            <Field label="Tag" width={60} value={t.tag} onChange={(v) => edit('tiers', i, { tag: v })} />
            {removeBtn('tiers', i)}
          </div>
        ))}
        <button type="button" style={btn} onClick={() => add('tiers', { id: `tier-${Date.now()}`, label: 'New tier', from: 500, sampleAmount: '500', bonus: 0, tag: 'Base' })}>
          Add tier
        </button>
        <p><strong>Submission methods</strong></p>
        {[['code', 'methodCode'], ['upload', 'methodUpload']].map(([id, key]) => (
          <div style={row} key={id}>
            <label style={{ fontSize: 12 }}>
              <input type="checkbox" checked={draft.enabledMethods.includes(id)} onChange={(e) => {
                const next = e.target.checked
                  ? [...draft.enabledMethods, id]
                  : draft.enabledMethods.filter((m) => m !== id);
                if (next.some((m) => m === 'code' || m === 'upload')) set({ enabledMethods: next });
              }} /> Show
            </label>
            {label(key, 'Button name')}
          </div>
        ))}
      </details>
    ),
    history: (
      <details style={box}>
        <summary>Edit history labels</summary>
        <div style={row}>{label('history', 'Title')}{label('historyEmpty', 'Empty message')}</div>
      </details>
    ),
  };

  return <GiftCardSellPage editor={{ config: draft, slots }} />;
}
