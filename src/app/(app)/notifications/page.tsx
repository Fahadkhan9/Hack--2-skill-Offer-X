import type { Metadata } from "next";
import Link from "next/link";
import { markAllReadAction } from "@/app/actions/notifications";
import { EmptyState, PageHeader } from "@/components/ui/primitives";
import { buttonClass } from "@/components/ui/styles";
import { formatDateTime } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { listNotifications } from "@/server/services/notification.service";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requirePageUser();
  const notifications = await listNotifications(user.id);
  const hasUnread = notifications.some((n) => !n.readAt);
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Verification results, status changes, consent requests and investigation updates."
        actions={
          hasUnread ? (
            <form action={markAllReadAction}>
              <button type="submit" className={buttonClass("secondary")}>
                Mark all as read
              </button>
            </form>
          ) : undefined
        }
      />
      {notifications.length === 0 ? (
        <EmptyState>You have no notifications.</EmptyState>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {notifications.map((n) => (
            <li key={n.id} className={`p-4 ${n.readAt ? "" : "bg-brand-50"}`}>
              <p className="font-semibold text-slate-900">
                {!n.readAt && <span className="sr-only">Unread: </span>}
                {n.link ? (
                  <Link href={n.link} className="underline">
                    {n.title}
                  </Link>
                ) : (
                  n.title
                )}
              </p>
              <p className="text-sm text-slate-800">{n.body}</p>
              <p className="mt-1 text-xs text-slate-600">{formatDateTime(n.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
