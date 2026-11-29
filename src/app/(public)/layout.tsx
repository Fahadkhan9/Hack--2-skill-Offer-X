import Link from "next/link";
import { Brand } from "@/components/layout/brand";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Brand />
          <nav aria-label="Main">
            <ul className="flex flex-wrap items-center gap-4 text-sm font-medium">
              <li>
                <Link className="text-slate-800 hover:underline" href="/verify">
                  Verify an offer
                </Link>
              </li>
              <li>
                <Link className="text-slate-800 hover:underline" href="/login">
                  Sign in
                </Link>
              </li>
              <li>
                <Link className="rounded-md bg-brand-700 px-3 py-2 text-white hover:bg-brand-800" href="/register">
                  Create account
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {children}
      </main>
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-sm text-slate-600">
        OfferTrust · Every offer verifiable, every stakeholder accountable. OfferTrust never asks candidates for payment.
      </footer>
    </div>
  );
}
