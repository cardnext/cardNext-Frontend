import React, { useState, useEffect, useCallback } from "react";

// Country: [code, name, dial code, accepted IDs]
const COUNTRIES = [
  ["NGA", "Nigeria", "+234", ["nin", "bvn", "vnin", "passport", "drivers_license", "voters_card"]],
  ["GHA", "Ghana", "+233", ["ghana_card", "passport", "drivers_license", "voters_card"]],
  ["KEN", "Kenya", "+254", ["national_id", "passport", "drivers_license"]],
  ["ZAF", "South Africa", "+27", ["national_id", "passport", "drivers_license"]]
];
const ID_NAMES = { nin: "NIN", bvn: "BVN", vnin: "Virtual NIN", passport: "Passport", drivers_license: "Driver's licence", national_id: "National ID", voters_card: "Voter's card", ghana_card: "Ghana Card" };
const STEPS = [
  ["About you", "Use your name exactly as it appears on your ID.", ["first_name", "last_name", "date_of_birth", "place_of_birth", "phone_number"]],
  ["Your address", "Where you live now.", ["line1", "city", "state", "postal_code"]],
  ["Work and card use", "A few quick questions required for card accounts.", ["employment_status", "occupation", "account_purpose", "annual_salary", "expected_monthly_volume"]],
  ["Your ID", "A clear photo of the front, with all four corners showing.", ["id_type", "id_number", "id_front_image"]]
];
const EMPLOYMENT = [["employed", "Employed"], ["self_employed", "Self-employed"], ["student", "Student"], ["unemployed", "Unemployed"]];
const PURPOSES = ["Online shopping", "Subscriptions", "Business expenses", "Travel", "Advertising"];

const CSS = `
.kyc { background:#fffdf9; border:1px solid #e9dac2; border-radius:24px; padding:22px; color:#2b1407; display:flex; flex-direction:column; gap:18px; }
.kyc h2 { margin:0; font-size:22px; letter-spacing:-.3px; }
.kyc p { margin:4px 0 0; font-size:13.5px; color:#7a4926; line-height:1.45; }
.kyc-bar { display:flex; gap:6px; }
.kyc-bar i { flex:1; height:4px; border-radius:4px; background:#eee0c9; }
.kyc-bar i.on { background:#4b230c; }
.kyc-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:14px; }
.kyc label { display:flex; flex-direction:column; gap:6px; font-size:12.5px; font-weight:700; color:#4b230c; }
.kyc input,.kyc select { width:100%; height:50px; box-sizing:border-box; padding:0 14px; font-size:16px; color:#2b1407; background:#fff; border:1px solid #e1ceb3; border-radius:14px; }
.kyc input:focus,.kyc select:focus { outline:none; border-color:#4b230c; box-shadow:0 0 0 3px rgba(124,64,24,.15); }
.kyc-phone { display:flex; gap:8px; align-items:center; }
.kyc-chips { display:flex; flex-wrap:wrap; gap:8px; }
.kyc button { font:inherit; cursor:pointer; }
.kyc-chip { padding:10px 14px; border-radius:999px; border:1px solid #e1ceb3; background:#fff; color:#4b230c; font-size:13px !important; }
.kyc-chip.on { background:#4b230c; border-color:#4b230c; color:#fff8ec; }
.kyc-drop { border:1.5px dashed #cfae82; border-radius:18px; padding:22px; text-align:center; background:#faf2e4; cursor:pointer; align-items:center; }
.kyc-drop img { max-width:100%; max-height:180px; border-radius:12px; }
.kyc-drop input { position:absolute; opacity:0; width:1px; height:1px; }
.kyc-drop:focus-within { outline:2px solid #4b230c; }
.kyc-main { height:52px; border:0; border-radius:16px; background:#4b230c; color:#fff8ec; font-weight:800 !important; }
.kyc-main:disabled { opacity:.5; cursor:not-allowed; }
.kyc-link { background:none; border:0; color:#4b230c; font-weight:700 !important; padding:6px; }
.kyc small { color:#8b1e1e; font-size:12px; font-weight:600; }
.kyc-check { flex-direction:row !important; align-items:flex-start; gap:10px !important; font-weight:500 !important; }
.kyc .kyc-check input { width:20px; height:20px; flex-shrink:0; accent-color:#4b230c; }
.kyc-done { overflow:hidden; min-height:380px; justify-content:center; }
.kyc-burst { position:relative; height:130px; display:grid; place-items:center; }
.kyc-burst b { font-size:84px; color:#d99a2b; animation:kycPop .7s cubic-bezier(.2,1.6,.4,1) both; }
.kyc-burst span { position:absolute; left:50%; top:50%; color:#e3a63a; font-size:20px; opacity:0; animation:kycFly 1.3s ease-out forwards; }
@keyframes kycPop { from { transform:scale(0) rotate(-90deg); } to { transform:scale(1) rotate(0); } }
@keyframes kycFly { 0% { opacity:1; transform:translate(-50%,-50%) scale(.3); } 100% { opacity:0; transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(1.3) rotate(160deg); } }
@media (prefers-reduced-motion: reduce) { .kyc-burst b { animation:none; } .kyc-burst span { display:none; } }
.kyc-error { padding:12px 14px; border-radius:14px; background:#fef2f2; color:#8b1e1e; font-size:13px; }
`;

// Shrinks any phone photo so users never have to resize it themselves.
function compress(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

// Returns what is wrong with a field, or "" when it is fine.
function problem(k, v) {
  const x = String(v[k] || "").trim();
  if (!x) return k === "id_front_image" ? "Add a photo of your ID." : "This is required.";
  if (["first_name", "last_name"].includes(k) && !/^[\p{L}' -]{2,}$/u.test(x)) return "Use letters only, as written on your ID.";
  if (k === "date_of_birth" && x > adultDate()) return "You must be 18 or older.";
  if (k === "phone_number") {
    const n = localPhone(v);
    if (v.country === "NGA" ? n.length !== 10 : n.length < 9) return v.country === "NGA" ? "Enter 11 digits, like 08012345678." : "Enter your full phone number.";
  }
  if (k === "postal_code" && v.country === "NGA" && !/^\d{6}$/.test(x)) return "Nigerian postal codes have 6 digits.";
  if (k === "id_number" && ["nin", "bvn"].includes(v.id_type) && !/^\d{11}$/.test(x)) return `Your ${ID_NAMES[v.id_type]} has 11 digits.`;
  if (["annual_salary", "expected_monthly_volume"].includes(k) && !(Number(x) > 0)) return "Enter an amount above 0.";
  return "";
}
// ZiiroPay wants values like "business_expenses".
const snake = (s) => String(s || "").trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
const localPhone = (v) => {
  const dial = v.dial_code.slice(1);
  let n = String(v.phone_number || "").replace(/\D/g, "");
  if (n.startsWith(dial) && n.length > 10) n = n.slice(dial.length);
  return n.replace(/^0+/, "");
};

function Celebration() {
  return (
    <div className="kyc-burst" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => {
        const angle = (i / 28) * Math.PI * 2;
        const far = i % 2 ? 150 : 95;
        return <span key={i} style={{ "--x": `${Math.cos(angle) * far}px`, "--y": `${Math.sin(angle) * far}px`, animationDelay: `${(i % 4) * 60}ms` }}>★</span>;
      })}
      <b>★</b>
    </div>
  );
}

const adultDate = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return d.toISOString().slice(0, 10);
};

export default function KycForm({ apiBase, headers, defaultName = "", onBack, onApproved }) {
  const [first = "", ...rest] = defaultName.trim().split(/\s+/);
  const [v, setV] = useState({ first_name: first, last_name: rest.join(" "), country: "NGA", dial_code: "+234", id_type: "nin", employment_status: "employed" });
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState("loading");
  const [note, setNote] = useState(""); // what the server says about the status
  const [wait, setWait] = useState(0); // seconds before another request is allowed
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState({});
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState({});
  const touch = (k) => setTouched((p) => ({ ...p, [k]: true }));
  // Shows a box's error as soon as the user leaves it, before anything is submitted.
  const errorFor = (k) => bad[k] || (touched[k] ? problem(k, v) : "");
  const url = `${apiBase}/api/wallet/ziiropay/kyc`;
  const set = (k, val) => { setV((p) => ({ ...p, [k]: val })); setBad((p) => ({ ...p, [k]: "" })); setError(""); };
  const country = COUNTRIES.find((c) => c[0] === v.country);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch(url, { headers });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw Object.assign(new Error(d.message), { retryAfter: d.retryAfter });
      const next = String(d.status).toLowerCase();
      setStatus(next);
      setNote(d.message || "");
      setWait(next === "pending" ? 60 : 0);
    } catch (e) {
      // A failed check must not send someone under review back to the form.
      setStatus((s) => (s === "pending" ? s : "unavailable"));
      setNote(e.message || "We could not check your status. Check your connection and try again.");
      setWait(e.retryAfter || 60);
    }
    setCheckedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    setChecking(false);
  }, [url, headers]);
  useEffect(() => { check(); }, []);
  // Count down, then look again on our own only while under review.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => {
      setWait(wait - 1);
      if (wait === 1 && status === "pending") check();
    }, 1000);
    return () => clearTimeout(timer);
  }, [wait, status, check]);
  const clock = `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}`;

  const pickImage = async (file) => {
    if (!file) return;
    setError("");
    try { set("id_front_image", await compress(file)); }
    catch { setError("We could not read that photo. Try a JPG or PNG."); }
  };

  const next = async (e) => {
    e.preventDefault();
    if (busy || wait > 0) return;
    const found = Object.fromEntries(STEPS[step][2].map((k) => [k, problem(k, v)]).filter(([, m]) => m));
    setBad(found);
    if (Object.keys(found).length) return setError("Please fix the highlighted details.");
    if (step === STEPS.length - 1 && !consent) return setError("Tick the box to agree before submitting.");
    setError("");
    if (step < STEPS.length - 1) return setStep(step + 1);
    setBusy(true);
    try {
      const body = { ...v, id_front_image: v.id_front_image.split(",")[1], phone_number: v.dial_code.slice(1) + localPhone(v), occupation: snake(v.occupation), account_purpose: snake(v.account_purpose) };
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!d.success) {
        // Take the user to the first field our partner rejected.
        const keys = d.errors && !Array.isArray(d.errors) && typeof d.errors === "object" ? Object.keys(d.errors) : [];
        const at = STEPS.findIndex((s) => s[2].some((k) => keys.includes(k)));
        if (at >= 0) {
          setStep(at);
          setBad(Object.fromEntries(keys.map((k) => [k, [].concat(d.errors[k]).join(" ")])));
        }
        const reasons = keys.map((k) => `${k.replace(/_/g, " ")}: ${[].concat(d.errors[k]).join(" ")}`).join(" | ");
        if (d.retryAfter) setWait(d.retryAfter);
        throw new Error(reasons || d.message);
      }
      setNote("");
      setStatus("pending");
      setWait(60);
    } catch (err) {
      setError(err.message || "Could not submit. Please try again.");
    }
    setBusy(false);
  };

  const field = (name, label, props = {}) => (
    <label>{label}
      <input id={`kyc-${name}`} name={name} value={v[name] || ""} aria-invalid={Boolean(errorFor(name))} onChange={(e) => set(name, e.target.value)} onBlur={() => touch(name)} {...props} />
      {errorFor(name) && <small>{errorFor(name)}</small>}
    </label>
  );
  const chips = (name, label, options) => (
    <div>
      <p style={{ margin: "0 0 8px", fontWeight: 700 }}>{label}</p>
      <div className="kyc-chips">
        {options.map(([value, text]) => (
          <button key={value} type="button" aria-pressed={v[name] === value} className={`kyc-chip ${v[name] === value ? "on" : ""}`} onClick={() => set(name, value)}>{text}</button>
        ))}
      </div>
      {bad[name] && <small>{bad[name]}</small>}
    </div>
  );

  if (status !== "none") {
    const approved = status === "approved";
    const resend = status === "rejected" || status === "missing";
    const canCheck = ["pending", "unavailable", "problem"].includes(status);
    const [heading, text] = {
      loading: ["Checking your status...", ""],
      approved: ["KYC verified", "You can now pay for your card."],
      pending: ["We're reviewing your details", "You don't need to send anything again. We check every minute."],
      rejected: ["Your verification was not approved", ""],
      missing: ["We need your details again", ""],
      unavailable: ["We can't check your status right now", ""],
      problem: ["Your card isn't ready yet", ""]
    }[status] || ["We're reviewing your details", ""];
    return (
      <div className={`kyc ${approved ? "kyc-done" : ""}`} style={{ textAlign: "center" }}>
        <style>{CSS}</style>
        {approved && <Celebration />}
        <div role="status">
          <h2>{heading}</h2>
          {text && <p>{text}</p>}
        </div>
        {note && <div className="kyc-error">{note}</div>}
        {approved && <button type="button" className="kyc-main" onClick={onApproved || onBack}>Continue to payment</button>}
        {resend && <button type="button" className="kyc-main" onClick={() => { setNote(""); setError(""); setStep(0); setStatus("none"); }}>Edit and send again</button>}
        {canCheck && (
          <button type="button" className="kyc-main" onClick={check} disabled={checking || wait > 0}>
            {checking ? "Checking..." : wait > 0 ? `Check again in ${clock}` : "Check status"}
          </button>
        )}
        {canCheck && checkedAt && <p>Last checked at {checkedAt}</p>}
        <button type="button" className="kyc-link" onClick={onBack}>Back</button>
      </div>
    );
  }

  const [title, hint] = STEPS[step];
  return (
    <form className="kyc" onSubmit={next} autoComplete="on" noValidate>
      <style>{CSS}</style>
      <div className="kyc-bar" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => <i key={s[0]} className={i <= step ? "on" : ""} />)}
      </div>
      <div><h2>{title}</h2><p>{hint}</p></div>

      {step === 0 && (
        <div className="kyc-grid">
          {field("first_name", "First name", { autoComplete: "given-name" })}
          {field("last_name", "Last name", { autoComplete: "family-name" })}
          {field("date_of_birth", "Date of birth", { type: "date", max: adultDate(), autoComplete: "bday" })}
          {field("place_of_birth", "Place of birth", { placeholder: "e.g. Ibadan", autoComplete: "on" })}
          <label>Country
            <select name="country" autoComplete="country-name" value={v.country} onChange={(e) => {
              const c = COUNTRIES.find((x) => x[0] === e.target.value);
              setV((p) => ({ ...p, country: c[0], dial_code: c[2], id_type: c[3][0], id_number: "" }));
            }}>
              {COUNTRIES.map((c) => <option key={c[0]} value={c[0]}>{c[1]}</option>)}
            </select>
          </label>
          <label>Phone number
            <span className="kyc-phone"><b>{v.dial_code}</b>
              <input id="kyc-phone_number" name="phone_number" type="tel" inputMode="numeric" autoComplete="tel-national" onBlur={() => touch("phone_number")} value={v.phone_number || ""} onChange={(e) => set("phone_number", e.target.value.replace(/\D/g, ""))} />
            </span>
            {errorFor("phone_number") && <small>{errorFor("phone_number")}</small>}
          </label>
        </div>
      )}

      {step === 1 && (
        <div className="kyc-grid">
          {field("line1", "Street address", { autoComplete: "address-line1" })}
          {field("city", "City", { autoComplete: "address-level2" })}
          {field("state", "State or region", { autoComplete: "address-level1" })}
          {field("postal_code", "Postal code", { autoComplete: "postal-code", inputMode: "numeric" })}
        </div>
      )}

      {step === 2 && (
        <>
          {chips("employment_status", "Employment", EMPLOYMENT)}
          {chips("account_purpose", "Main use for your card", PURPOSES.map((p) => [p, p]))}
          <div className="kyc-grid">
            {field("occupation", "Occupation", { placeholder: "e.g. Software developer", autoComplete: "organization-title" })}
            {field("annual_salary", "Yearly income", { type: "number", inputMode: "numeric", min: 0, autoComplete: "on" })}
            {field("expected_monthly_volume", "Monthly card spend (USD)", { type: "number", inputMode: "numeric", min: 0, autoComplete: "on" })}
          </div>
        </>
      )}

      {step === 3 && (
        <>
          {chips("id_type", "ID type", country[3].map((id) => [id, ID_NAMES[id]]))}
          {field("id_number", `${ID_NAMES[v.id_type]} number`, { autoComplete: "on" })}
          <label className="kyc-drop">
            {v.id_front_image ? <img src={v.id_front_image} alt="Your ID preview" /> : <span>Tap to take or upload a photo</span>}
            {v.id_front_image && <span>Tap to change</span>}
            <input type="file" accept="image/*" onChange={(e) => pickImage(e.target.files[0])} />
          </label>
          {bad.id_front_image && <div className="kyc-error">{bad.id_front_image}</div>}
          <label className="kyc-check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>I agree that my details and ID photo will be sent to ZiiroPay to verify my identity.</span>
          </label>
        </>
      )}

      {error && <div className="kyc-error" role="alert">{error}</div>}
      <button type="submit" className="kyc-main" disabled={busy || wait > 0}>{busy ? "Sending..." : wait > 0 ? `Try again in ${clock}` : step === 3 ? "Submit for review" : "Continue"}</button>
      <button type="button" className="kyc-link" onClick={() => { setError(""); step ? setStep(step - 1) : onBack(); }}>Back</button>
    </form>
  );
}
