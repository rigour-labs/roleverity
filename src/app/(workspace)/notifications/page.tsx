import { NotificationCenter } from "@/components/notification-center";
import { listNotifications } from "@/lib/repository";
export const dynamic="force-dynamic";
export default async function NotificationsPage(){const items=await listNotifications();return <div className="page"><div className="page-header"><div><div className="eyebrow">Notification center</div><h1>Only signals that need attention.</h1><p className="lede">Matches are digested. Deadlines, interview actions, failures, and capacity limits stay immediate.</p></div></div><NotificationCenter initial={items}/></div>}
