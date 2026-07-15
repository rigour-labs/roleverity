import { Compass, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { CompactThemeControl } from "@/components/theme-control";

export function AuthScreen({children}:{children:ReactNode}){
  return <main className="auth-page"><div className="auth-theme"><CompactThemeControl /></div><section className="auth-story"><div className="auth-brand"><span className="brand-mark"><Compass size={20}/></span><span><strong>Career Agent</strong><small>Application to interview</small></span></div><div><div className="eyebrow">A precise way to reach your next interview</div><h1>Apply less. Convert more.</h1><p>Use verified evidence to find qualified roles, prepare truthful applications, reach legitimate contacts, and learn from every outcome.</p></div><div className="auth-trust"><ShieldCheck size={18}/><span><strong>Your career data stays yours.</strong><small>Original documents remain on your device in the zero-cost setup.</small></span></div></section><section className="auth-panel"><div className="auth-mobile-brand"><Compass size={20}/><strong>Career Agent</strong></div>{children}</section></main>;
}
