import React, { useState, useEffect } from "react";

const TEXT = [
  ["first_name", "First name"], ["last_name", "Last name"], ["date_of_birth", "Date of birth", "date"],
  ["place_of_birth", "Place of birth"], ["dial_code", "Dial code (+234)"], ["phone_number", "Phone number without the leading 0"],
  ["line1", "Street address"], ["city", "City"], ["state", "State"], ["postal_code", "Postal code"],
  ["country", "Country code (NGA)"], ["id_number", "ID number"], ["occupation", "Occupation"],
  ["account_purpose", "What will you use the card for?"], ["annual_salary", "Annual salary", "number"],
  ["expected_monthly_volume", "Expected monthly spend (USD)", "number"]
];
const SELECT = [
  ["id_type", "ID type", ["nin", "bvn", "vnin", "passport", "drivers_license", "national_id", "voters_card", "ghana_card"]],
  ["employment_status", "Employment status", ["employed", "self_employed", "unemployed", "student"]]
];

export default function KycForm({ apiBase, headers, onBack }) {
  const [v, setV] = useState({ dial_code: "+234", country: "NGA", id_type: "nin", employment_status: "employed" });
  const [status, setStatus] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `${apiBase}/api/wallet/ziiropay/kyc`;
  const set = (k, val) => setV((p) => ({ ...p, [k]: val }));

  const check = async () => {
    try {
      const d = await (await fetch(url, { headers })).json();
      if (d.success) setStatus(String(d.status).toLowerCase());
      else setMsg(d.message);
    } catch { setMsg("Could not check verification."); }
  };
  useEffect(() => { check(); }, []);

  const pickImage = (file) => {
    set("id_front_image", "");
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setMsg("Choose an image under 2 MB.");
    const reader = new FileReader();
    reader.onload = () => set("id_front_image", String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const body = { ...v, occupation: String(v.occupation || "").trim().toLowerCase().replace(/\s+/g, "_") };
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
      const d = await res.json();
      if (d.success) setStatus("pending");
      else setMsg(d.message);
    } catch { setMsg("Could not submit. Please try again."); }
    setBusy(false);
  };

  const done = status === "approved";
  const waiting = status && !["none", "rejected", "declined", "failed", "approved"].includes(status);

  return (
    <form className="cnx-studio-shell" onSubmit={submit}>
      <strong>Verify your identity</strong>
      {msg && <div className="cnx-alert error">{msg}</div>}
      {done && <div className="cnx-alert success">Verified. Go back and pay for your card.</div>}
      {waiting && <button type="button" className="cnx-btn-sm" onClick={check}>Under review. Check again</button>}
      {!done && !waiting && (
        <>
          {TEXT.map(([k, label, type = "text"]) => (
            <label key={k} className="cnx-label">{label}
              <input className="cnx-input" type={type} required value={v[k] || ""} onChange={(e) => set(k, e.target.value)} />
            </label>
          ))}
          {SELECT.map(([k, label, options]) => (
            <label key={k} className="cnx-label">{label}
              <select className="cnx-input" value={v[k]} onChange={(e) => set(k, e.target.value)}>
                {options.map((o) => <option key={o} value={o}>{o.replace(/_/g, " ")}</option>)}
              </select>
            </label>
          ))}
          <label className="cnx-label">Photo of the front of your ID
            <input className="cnx-input" type="file" accept="image/jpeg,image/png" required onChange={(e) => pickImage(e.target.files[0])} />
          </label>
          <button type="submit" className="cnx-primary-cta" disabled={busy || !v.id_front_image}>{busy ? "Sending..." : "Submit for review"}</button>
        </>
      )}
      <button type="button" className="cnx-text-link" onClick={onBack}>Back</button>
    </form>
  );
}
