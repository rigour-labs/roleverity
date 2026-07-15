"use client";

import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { useClerk } from "@clerk/nextjs";
import { QuickThemeToggle } from "@/components/theme-control";

export function OnboardingHeader() {
  const {signOut}=useClerk();
  return <header className="onboarding-header"><Link href="/" className="brand" aria-label="Career Agent home"><span className="brand-mark">CA</span><span className="brand-copy"><span className="brand-name">Career Agent</span><span className="brand-caption">Application to interview</span></span></Link><nav aria-label="Onboarding account controls"><QuickThemeToggle/><Link className="topbar-button" href="/settings" aria-label="Account and privacy"><UserRound size={18}/></Link><button className="topbar-button" onClick={()=>signOut({redirectUrl:"/sign-in"})} aria-label="Sign out"><LogOut size={18}/></button></nav></header>;
}
