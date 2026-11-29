import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-2 text-slate-700">The page does not exist, or you do not have access to it.</p>
      <Link href="/" className="mt-6 inline-block font-semibold text-brand-700 underline">
        Go to the home page
      </Link>
    </main>
  );
}
