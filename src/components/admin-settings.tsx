"use client";
import { useState } from "react";

type Setting = { key:"beta_invitations"|"nonessential_ai"|"broad_ingestion"|"external_email"; name:string; help:string; defaultValue:boolean };
const settings: Setting[] = [
  { key:"beta_invitations", name:"New beta invitations", help:"Disable automatically at 90% of any hard free-tier limit.", defaultValue:true },
  { key:"nonessential_ai", name:"Nonessential AI generation", help:"Cosmetic rewrites pause before interview and application work.", defaultValue:true },
  { key:"broad_ingestion", name:"Broad job ingestion", help:"Expand connector coverage only when the configured infrastructure has capacity.", defaultValue:true },
  { key:"external_email", name:"External email notifications", help:"Locked off until a verified sending domain is configured.", defaultValue:false },
];

export function AdminSettings({initial}:{initial:Record<string,boolean>}) {
  const [values, setValues] = useState(settings.map((item) => initial[item.key]??item.defaultValue));
  const [error, setError] = useState("");
  async function toggle(index: number) {
    const enabled = !values[index];
    const previous = values;
    setValues((current) => current.map((value, position) => position === index ? enabled : value));
    setError("");
    const response = await fetch("/api/admin/settings", { method:"PATCH", headers:{ "content-type":"application/json" }, body:JSON.stringify({ key:settings[index].key, enabled }) }).catch(() => null);
    if (!response?.ok) {
      setValues(previous);
      const body = response ? await response.json().catch(() => ({})) : {};
      setError(body.error ?? "The control was not changed.");
    }
  }
  return <>{error && <div className="capacity-notice" role="alert">{error}</div>}{settings.map((setting, index) => <div className="setting-row" key={setting.name}><div><div className="setting-label">{setting.name}</div><div className="setting-help">{setting.help}</div></div><button className={`toggle ${values[index] ? "on" : ""}`} onClick={() => toggle(index)} aria-label={`${values[index] ? "Disable" : "Enable"} ${setting.name}`} aria-pressed={values[index]}/></div>)}</>;
}
