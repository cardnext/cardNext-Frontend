// GiftCardSellEditor.jsx: the real sell page plus edit fields
import React, { useCallback, useEffect, useState } from 'react';
import GiftCardSellPage, { normalizeSellConfig } from './giftcardsell';

const EVENTS = ['cardnext:giftcard-sell-config-updated', 'cardnext:sell-config-updated'];

function Field({ label, value, onChange, type = 'text' }) {
  return (
    <label>
      {label}
      <input type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Section({ title, children }) {
  return (
    <details className="gc-sec">
      <summary>{title}</summary>
      {children}
    </details>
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
  const [status, setStatus] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newCurrency, setNewCurrency] = useState('');
  const [preview, setPreview] = useState(false);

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
      <div className="gc-panel">
        <p>{status}</p>
        <button type="button" onClick={load}>Reload</button>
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
    <Field key={key} label={name} value={draft.text[key]} onChange={(v) => set({ text: { ...draft.text, [key]: v } })} />
  );
  const removeBtn = (list, i) => (
    <button type="button" onClick={() => remove(list, i)}>Remove</button>
  );

  const send = async (method) => {
    const token = localStorage.getItem('cardnext_admin_token') || localStorage.getItem('ztech_token');
    if (!token) return setStatus('Sign in as admin first.');
    setBusy(true);
    setStatus(method === 'PUT' ? 'Saving...' : 'Resetting...');
    try {
      const res = await fetch(`${apiBase}/api/gift-cards/sell-config`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: method === 'PUT' ? JSON.stringify({ config: { ...draft, updatedAt: Date.now() } }) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(res.status === 401 ? 'Admin session expired. Sign in again.' : data.message || 'Save failed.');
        return;
      }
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
        <Section title="Top bar and currencies">
          <div className="gc-grid">{label('currencyTitle', 'Currency menu title')}{label('wallet', 'Wallet label')}</div>
          {Object.entries(draft.currencies).map(([code, c]) => (
            <div className="gc-grid" key={code}>
              <strong>{code}</strong>
              {['symbol', 'label', 'name', 'rate'].map((f) => (
                <Field key={f} label={f === 'rate' ? 'Per 1 USD' : f} value={c[f]}
                  onChange={(v) => set({ currencies: { ...draft.currencies, [code]: { ...c, [f]: v } } })} />
              ))}
            </div>
          ))}
          <div className="gc-grid">
            <Field label="New currency code" value={newCurrency} onChange={(v) => setNewCurrency(v.toUpperCase().slice(0, 3))} />
            <button type="button" onClick={() => {
              if (newCurrency.length !== 3 || draft.currencies[newCurrency]) return;
              set({ currencies: { ...draft.currencies, [newCurrency]: { code: newCurrency, symbol: newCurrency, label: newCurrency, name: newCurrency, rate: 1 } } });
              setNewCurrency('');
            }}>Add currency</button>
          </div>
        </Section>
    ),
    brands: (
      <Section title={`Gift cards (${draft.brands.length})`}>
        <div className="gc-grid">{label('step1', 'Section title')}{label('brandPlaceholder', 'Placeholder')}</div>
        {draft.brands.map((b, i) => (
          <div className="gc-grid" key={b.id}>
            <Field label="Name" value={b.name} onChange={(v) => edit('brands', i, { name: v })} />
            <Field label="Category" value={b.category} onChange={(v) => edit('brands', i, { category: v })} />
            <Field label="Badge" value={b.badge} onChange={(v) => edit('brands', i, { badge: v.slice(0, 4) })} />
            <Field label="Rate multiplier" value={b.multiplier} onChange={(v) => edit('brands', i, { multiplier: v })} />
            <Field label="ETA minutes" value={b.etaMins} onChange={(v) => edit('brands', i, { etaMins: v })} />
            <Field label="Badge color" type="color" value={b.bg} onChange={(v) => edit('brands', i, { bg: v })} />
            <Field label="Text color" type="color" value={b.fg} onChange={(v) => edit('brands', i, { fg: v })} />
            {removeBtn('brands', i)}
          </div>
        ))}
        <button type="button" onClick={() => add('brands', { id: `brand-${Date.now()}`, name: 'New card', category: 'Gift Card', badge: 'NEW', bg: '#3d1f10', fg: '#f3c77c', multiplier: 1, etaMins: 10 })}>
          Add gift card
        </button>
      </Section>
    ),
    countries: (
      <Section title={`Countries (${draft.countries.length})`}>
        <div className="gc-grid">{label('step2', 'Section title')}{label('countryFirst', 'Locked text')}{label('countryPlaceholder', 'Placeholder')}</div>
        {draft.countries.map((c, i) => (
          <div className="gc-grid" key={i}>
            <Field label="Flag" value={c.flag} onChange={(v) => edit('countries', i, { flag: v })} />
            <Field label="Name" value={c.name} onChange={(v) => edit('countries', i, { name: v })} />
            <Field label="Code" value={c.code} onChange={(v) => edit('countries', i, { code: v.toUpperCase() })} />
            <Field label="Currency" value={c.currency} onChange={(v) => edit('countries', i, { currency: v.toUpperCase(), defaultCurrency: v.toUpperCase() })} />
            <Field label="Symbol" value={c.symbol} onChange={(v) => edit('countries', i, { symbol: v })} />
            <Field label="Naira per unit" value={c.baseRate} onChange={(v) => edit('countries', i, { baseRate: v })} />
            <label className="gc-check">
              <input type="checkbox" checked={c.enabled !== false} onChange={(e) => edit('countries', i, { enabled: e.target.checked })} /> Show
            </label>
            {removeBtn('countries', i)}
          </div>
        ))}
        <button type="button" onClick={() => add('countries', { code: `N${draft.countries.length}`, name: 'New country', flag: '🌍', currency: 'USD', defaultCurrency: 'USD', symbol: '$', baseRate: 1200, enabled: true })}>
          Add country
        </button>
      </Section>
    ),
    details: (
      <Section title={"Formats, value tiers and wording"}>
        <div className="gc-grid">
          {label('step3', 'Section title')}{label('format', 'Format label')}{label('amount', 'Amount label')}
          {label('tier', 'Tier label')}{label('payout', 'Payout label')}{label('method', 'Method label')}
          {label('code', 'Code label')}{label('codePlaceholder', 'Code placeholder')}{label('upload', 'Upload label')}
          {label('uploadButton', 'Upload button')}{label('sell', 'Sell button')}{label('footer', 'Footer text')}
        </div>
        <strong>Formats</strong>
        {draft.cardTypes.map((t, i) => (
          <div className="gc-grid" key={i}>
            <Field label="Name" value={t} onChange={(v) => {
              const factors = { ...draft.typeFactors };
              if (factors[t] !== undefined) {
                factors[v] = factors[t];
                delete factors[t];
              }
              set({ cardTypes: draft.cardTypes.map((x, n) => (n === i ? v : x)), typeFactors: factors });
            }} />
            <Field label="Rate multiplier" value={draft.typeFactors[t] ?? (t.toLowerCase().includes('physical') ? 0.97 : 1)}
              onChange={(v) => set({ typeFactors: { ...draft.typeFactors, [t]: v } })} />
            {removeBtn('cardTypes', i)}
          </div>
        ))}
        <button type="button" onClick={() => add('cardTypes', `Format ${draft.cardTypes.length + 1}`)}>Add format</button>
        <p><strong>Value tiers</strong></p>
        {draft.tiers.map((t, i) => (
          <div className="gc-grid" key={t.id}>
            <Field label="Label" value={t.label} onChange={(v) => edit('tiers', i, { label: v })} />
            <Field label="Starts at" value={t.from} onChange={(v) => edit('tiers', i, { from: v })} />
            <Field label="Fills amount" value={t.sampleAmount} onChange={(v) => edit('tiers', i, { sampleAmount: v })} />
            <Field label="Bonus (0.025 = 2.5%)" value={t.bonus} onChange={(v) => edit('tiers', i, { bonus: v })} />
            <Field label="Tag" value={t.tag} onChange={(v) => edit('tiers', i, { tag: v })} />
            {removeBtn('tiers', i)}
          </div>
        ))}
        <button type="button" onClick={() => add('tiers', { id: `tier-${Date.now()}`, label: 'New tier', from: 500, sampleAmount: '500', bonus: 0, tag: 'Base' })}>
          Add tier
        </button>
        <p><strong>Submission methods</strong></p>
        {[['code', 'methodCode'], ['upload', 'methodUpload']].map(([id, key]) => (
          <div className="gc-grid" key={id}>
            <label className="gc-check">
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
      </Section>
    ),
    history: (
      <Section title={"History wording"}>
        <div className="gc-grid">{label('history', 'Title')}{label('historyEmpty', 'Empty message')}</div>
      </Section>
    ),
  };

  return (
    <div>
      <div className="gc-head">
        <h3>Sell page</h3>
        <button type="button" onClick={() => setPreview(!preview)}>{preview ? 'Back to settings' : 'Preview customer page'}</button>
      </div>
      {preview ? <GiftCardSellPage editor={{ config: draft, slots: {} }} /> : Object.entries(slots).map(([k, v]) => <div key={k}>{v}</div>)}
      <div className="gc-bar">
        <span role="status">{status || (dirty ? 'Unsaved changes.' : '')}</span>
        <button type="button" disabled={busy} onClick={load}>Discard</button>
        <button type="button" disabled={busy} onClick={() => window.confirm('Reset all gift card settings to defaults?') && send('DELETE')}>Reset</button>
        <button type="button" className="gc-main" disabled={busy} onClick={() => send('PUT')}>Save changes</button>
      </div>
    </div>
  );
}
