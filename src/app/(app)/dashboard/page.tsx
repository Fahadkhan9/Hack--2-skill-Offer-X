import { redirect } from "next/navigation";
import { dashboardPathFor, requirePageUser } from "@/server/auth/session";

export default async function DashboardRedirect() {
  const user = await requirePageUser();
  redirect(dashboardPathFor(user.role));
}
