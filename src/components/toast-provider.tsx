"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type ToastKind="success"|"error"|"info";
interface Toast {id:string;kind:ToastKind;title:string;message?:string}
interface ToastApi {notify:(toast:Omit<Toast,"id">)=>void}
const ToastContext=createContext<ToastApi|null>(null);

export function ToastProvider({children}:{children:ReactNode}){
  const [toasts,setToasts]=useState<Toast[]>([]);
  const dismiss=useCallback((id:string)=>setToasts(current=>current.filter(toast=>toast.id!==id)),[]);
  const notify=useCallback((toast:Omit<Toast,"id">)=>{
    const id=crypto.randomUUID(); setToasts(current=>[...current.slice(-2),{...toast,id}]);
    window.setTimeout(()=>dismiss(id),toast.kind==="error"?8_000:4_500);
  },[dismiss]);
  const value=useMemo(()=>({notify}),[notify]);
  return <ToastContext.Provider value={value}>{children}<div className="toast-region" aria-live="polite" aria-label="Notifications">{toasts.map(toast=>{const Icon=toast.kind==="success"?CheckCircle2:toast.kind==="error"?AlertCircle:Info;return <div className={`toast toast-${toast.kind}`} role={toast.kind==="error"?"alert":"status"} key={toast.id}><Icon aria-hidden="true"/><span><strong>{toast.title}</strong>{toast.message&&<small>{toast.message}</small>}</span><button onClick={()=>dismiss(toast.id)} aria-label="Dismiss notification"><X/></button></div>})}</div></ToastContext.Provider>;
}

export function useToast(){const context=useContext(ToastContext);if(!context)throw new Error("useToast must be used inside ToastProvider.");return context;}
