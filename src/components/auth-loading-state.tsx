"use client";
import { RotateCcw } from "lucide-react";
export function AuthLoadingState({verb}:{verb:"sign in"|"sign up"}){return <div className="auth-loading" role="status"><span/><span/><span/><span className="sr-only">Loading {verb}</span><div className="auth-slow"><strong>Authentication is taking longer than expected.</strong><span>Clerk has not loaded. Check your connection or development instance, then retry.</span><button className="btn btn-secondary" onClick={()=>window.location.reload()}><RotateCcw/>Retry</button></div></div>}
