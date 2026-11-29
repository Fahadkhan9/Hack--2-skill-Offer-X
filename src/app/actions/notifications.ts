"use server";

import { refresh } from "next/cache";
import { requireActionUser } from "@/server/auth/session";
import { markAllRead } from "@/server/services/notification.service";

export async function markAllReadAction() {
  const user = await requireActionUser();
  await markAllRead(user.id);
  refresh();
}
