import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { Brand } from "@/components/layout/brand";
import { NAV_BY_ROLE, ROLE_LABEL } from "@/components/layout/nav-config";
import { NavLinks } from "@/components/layout/nav-links";
import { Notice } from "@/components/ui/primitives";
import { buttonClass } from "@/components/ui/styles";
import { requirePageUser } from "@/server/auth/session";
import { countUnread } from "@/server/services/notification.service";

/** Authenticated application shell. Every page below is rendered per request for the signed-in user. */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requirePageUser();
  const unread = await countUnread(user.id);
  return (
    <div className="min-h-screen md:grid md:grid-cols-[16rem_1fr]">
      <header className="border-b border-slate-200 bg-white p-4 md:min-h-screen md:border-b-0 md:border-r">
        <Brand />
        <p className="mt-3 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">{user.name}</span>
          <br />
          {ROLE_LABEL[user.role]}
        </p>
        <nav aria-label="Main" className="mt-4">
          <NavLinks items={NAV_BY_ROLE[user.role]} unread={unread} />
        </nav>
        <form action={logoutAction} className="mt-4">
          <button type="submit" className={`${buttonClass("secondary")} w-full`}>
            Sign out
          </button>
        </form>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl p-4 md:p-8">
        {user.blacklisted && (
          <div className="mb-6">
            <Notice tone="danger" title="Account restricted">
              This account (or its organization) is blacklisted after a verified fraud investigation. You can still sign in to
              read the decision and file an appeal from <Link className="underline" href="/appeals">Blacklist &amp; appeals</Link>.
            </Notice>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
