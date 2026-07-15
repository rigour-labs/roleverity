"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BriefcaseBusiness, Compass, Gauge, KanbanSquare, LogOut, Settings2, ShieldCheck, UserRound, Waypoints } from "lucide-react";
import type { ReactNode } from "react";
import { useClerk } from "@clerk/nextjs";
import { QuickThemeToggle } from "@/components/theme-control";

const primaryNavigation = [
  { href: "/", label: "Today", icon: Compass },
  { href: "/opportunities", label: "Opportunities", icon: BriefcaseBusiness },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
];
const adminNavigation = [
  { href:"/admin", label:"Admin overview", icon:Gauge },
  { href:"/admin/sources", label:"Crawlers & APIs", icon:Waypoints },
  { href:"/admin/settings", label:"Platform settings", icon:Settings2 },
];

function planLabel(plan:string|null) {
  if (!plan) return "Core access";
  const name=plan.replaceAll(/[-_]+/g," ").replace(/\b\w/g,letter=>letter.toUpperCase());
  return `${name} plan`;
}

function routeIsActive(pathname:string,href:string) {
  if (href==="/"||href==="/admin") return pathname===href;
  return pathname.startsWith(href);
}

function NavLinks({ mobile = false, isPlatformAdmin = false }: { mobile?: boolean; isPlatformAdmin?: boolean }) {
  const pathname = usePathname();
  const navigation = mobile
    ? [...primaryNavigation, ...(isPlatformAdmin ? [{ href:"/admin", label:"Admin", icon:ShieldCheck }] : []), { href:"/settings", label:"Account", icon:UserRound }]
    : primaryNavigation;
  return (
    <nav className={`${mobile ? "mobile-nav" : "nav"} ${mobile && isPlatformAdmin ? "mobile-nav-admin" : ""}`} aria-label={mobile ? "Mobile navigation" : "Primary navigation"}>
      {navigation.map(({ href, label, icon: Icon }) => {
        const active = routeIsActive(pathname,href);
        return (
          <Link key={href} href={href} className={`nav-link ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
            <Icon aria-hidden="true" /><span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children, user, account }: { children: ReactNode; user:{name:string}; account:{role:"user"|"platform_admin";plan:string|null;features:string[]} }) {
  const pathname = usePathname();
  const { signOut } = useClerk();
  if (pathname.startsWith("/sign-in")) return children;
  const name = user.name;
  const accessLabel=planLabel(account.plan);
  const initials = name.split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase() || "U";
  return (
    <div className="app-layout">
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="Career Agent home">
          <span className="brand-mark"><Compass size={19} aria-hidden="true" /></span>
          <span className="brand-copy"><span className="brand-name">Career Agent</span><span className="brand-caption">Application to interview</span></span>
        </Link>
        <div className="nav-section-label">Workspace</div>
        <NavLinks />
        <div className="sidebar-bottom">
          {account.role === "platform_admin"&&<section className="sidebar-role-section" aria-labelledby="administration-label"><div id="administration-label" className="nav-section-label">Administration</div><nav className="nav" aria-label="Platform administration">{adminNavigation.map(({href,label,icon:Icon})=>{const active=routeIsActive(pathname,href);return <Link key={href} href={href} className={`nav-link ${active?"active":""}`} aria-current={active?"page":undefined}><Icon aria-hidden="true"/><span>{label}</span></Link>;})}</nav></section>}
          <div className="sidebar-account"><Link href="/settings" className={`nav-link ${pathname.startsWith("/settings")||pathname.startsWith("/account")||pathname.startsWith("/plans")?"active":""}`} aria-current={pathname.startsWith("/settings")?"page":undefined}><UserRound aria-hidden="true"/><span className="nav-link-copy"><span>Account</span><small>{accessLabel}</small></span></Link></div>
        </div>
      </aside>
      <main className="main-shell">
        <header className="topbar">
          <QuickThemeToggle />
          <Link href="/notifications" className="topbar-button" aria-label="Notifications"><Bell size={17} /></Link>
          <div className="user-chip" aria-label="Current account">
            <span className="avatar">{initials}</span>
            <span className="user-copy"><span className="user-name">{name}</span><span className="user-plan">{accessLabel}</span></span>
          </div>
          <button className="topbar-button" aria-label="Sign out" onClick={()=>signOut({redirectUrl:"/sign-in"})}><LogOut size={17}/></button>
        </header>
        {children}
      </main>
      <NavLinks mobile isPlatformAdmin={account.role === "platform_admin"} />
    </div>
  );
}
