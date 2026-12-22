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
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `${apiBase}/api/wallet/ziiropay/kyc`;
  const set = (k, val) => setV((p) => ({ ...p, [k]: val }));
  const country = COUNTRIES.find((c) => c[0] === v.country);

  const check = useCallback(async () => {
    setError("");
    try {
      const res = await fetch(url, { headers });
      const d = await res.json();
      if (!d.success) throw new Error(d.message);
      setStatus(String(d.status).toLowerCase());
    } catch (e) {
      setStatus("none");
      setError(e.message || "Could not check your verification.");
    }
  }, [url, headers]);
  useEffect(() => { check(); }, []);

  const pickImage = async (file) => {
    if (!file) return;
    setError("");
    try { set("id_front_image", await compress(file)); }
    catch { setError("We could not read that photo. Try a JPG or PNG."); }
  };

  const next = async (e) => {
    e.preventDefault();
    if (STEPS[step][2].some((k) => !String(v[k] || "").trim())) return setError("Please complete every field to continue.");
    setError("");
    if (step < STEPS.length - 1) return setStep(step + 1);
    setBusy(true);
    try {
      const body = { ...v, id_front_image: v.id_front_image.split(",")[1], phone_number: v.phone_number.replace(/^0+/, ""), occupation: v.occupation.trim().toLowerCase().replace(/\s+/g, "_") };
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!d.success) throw new Error(d.message);
      setStatus("pending");
    } catch (err) {
      setError(err.message || "Could not submit. Please try again.");
    }
    setBusy(false);
  };

  const field = (name, label, props = {}) => (
    <label>{label}
      <input required value={v[name] || ""} onChange={(e) => set(name, e.target.value)} {...props} />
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
    </div>
  );

  const approved = status === "approved";
  const waiting = !["loading", "none", "rejected", "declined", "failed", "approved"].includes(status);

  if (status === "loading" || approved || waiting) {
    return (
      <div className="kyc" style={{ textAlign: "center" }}>
        <style>{CSS}</style>
        <div>
          <h2>{approved ? "You're verified" : waiting ? "We're reviewing your details" : "Checking your status..."}</h2>
          {waiting && <p>You don't need to send anything again. Check back shortly.</p>}
        </div>
        {approved && <button type="button" className="kyc-main" onClick={onApproved || onBack}>Continue</button>}
        {waiting && <button type="button" className="kyc-main" onClick={check}>Check status</button>}
        <button type="button" className="kyc-link" onClick={onBack}>Back</button>
      </div>
    );
  }

  const [title, hint] = STEPS[step];
  return (
    <form className="kyc" onSubmit={next} noValidate>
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
          {field("place_of_birth", "Place of birth", { placeholder: "e.g. Ibadan" })}
          <label>Country
            <select value={v.country} onChange={(e) => {
              const c = COUNTRIES.find((x) => x[0] === e.target.value);
              setV((p) => ({ ...p, country: c[0], dial_code: c[2], id_type: c[3][0], id_number: "" }));
            }}>
              {COUNTRIES.map((c) => <option key={c[0]} value={c[0]}>{c[1]}</option>)}
            </select>
          </label>
          <label>Phone number
            <span className="kyc-phone"><b>{v.dial_code}</b>
              <input type="tel" inputMode="numeric" autoComplete="tel-national" value={v.phone_number || ""} onChange={(e) => set("phone_number", e.target.value.replace(/\D/g, ""))} />
            </span>
          </label>
        </div>
      )}

      {step === 1 && (
        <div className="kyc-grid">
          {field("line1", "Street address", { autoComplete: "street-address" })}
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
            {field("occupation", "Occupation", { placeholder: "e.g. Software developer" })}
            {field("annual_salary", "Yearly income", { type: "number", inputMode: "numeric", min: 0 })}
            {field("expected_monthly_volume", "Monthly card spend (USD)", { type: "number", inputMode: "numeric", min: 0 })}
          </div>
        </>
      )}

      {step === 3 && (
        <>
          {chips("id_type", "ID type", country[3].map((id) => [id, ID_NAMES[id]]))}
          {field("id_number", `${ID_NAMES[v.id_type]} number`, { autoComplete: "off" })}
          <label className="kyc-drop">
            {v.id_front_image ? <img src={v.id_front_image} alt="Your ID preview" /> : <span>Tap to take or upload a photo</span>}
            {v.id_front_image && <span>Tap to change</span>}
            <input type="file" accept="image/*" onChange={(e) => pickImage(e.target.files[0])} />
          </label>
          <p>Your details are sent to our card partner to verify your identity.</p>
        </>
      )}

      {error && <div className="kyc-error" role="alert">{error}</div>}
      <button type="submit" className="kyc-main" disabled={busy}>{busy ? "Sending..." : step === 3 ? "Submit for review" : "Continue"}</button>
      <button type="button" className="kyc-link" onClick={() => { setError(""); step ? setStep(step - 1) : onBack(); }}>Back</button>
    </form>
  );
}
