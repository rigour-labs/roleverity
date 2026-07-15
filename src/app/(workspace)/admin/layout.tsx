import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Gauge, Settings2, Waypoints } from "lucide-react";
import { currentAccount } from "@/lib/repository";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const account = await currentAccount();
  if (!account) redirect("/sign-in");
  if (account.identity.role !== "platform_admin") notFound();
  return <><nav className="admin-subnav" aria-label="Platform administration"><Link href="/admin"><Gauge/>Overview</Link><Link href="/admin/sources"><Waypoints/>Crawlers &amp; APIs</Link><Link href="/admin/settings"><Settings2/>Platform settings</Link></nav>{children}</>;
}
