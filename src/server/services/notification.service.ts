import "server-only";
import { db, type Tx } from "@/server/db";

export interface NewNotification {
  userId: string;
  title: string;
  body: string;
  link?: string;
}

export async function notify(tx: Tx, notifications: NewNotification | NewNotification[]) {
  const data = Array.isArray(notifications) ? notifications : [notifications];
  if (data.length > 0) await tx.notification.createMany({ data });
}

/** Notifies every HR / company admin of an organization. */
export async function notifyOrganization(tx: Tx, organizationId: string, message: Omit<NewNotification, "userId">) {
  const members = await tx.user.findMany({ where: { organizationId }, select: { id: true } });
  await notify(tx, members.map((m) => ({ ...message, userId: m.id })));
}

export async function notifyAdmins(tx: Tx, message: Omit<NewNotification, "userId">) {
  const admins = await tx.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
  await notify(tx, admins.map((a) => ({ ...message, userId: a.id })));
}

export function listNotifications(userId: string, take = 50) {
  return db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
}

export function countUnread(userId: string) {
  return db.notification.count({ where: { userId, readAt: null } });
}

export function markAllRead(userId: string) {
  return db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}
