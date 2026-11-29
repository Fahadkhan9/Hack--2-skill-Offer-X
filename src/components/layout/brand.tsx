import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="inline-flex items-center gap-2 text-lg font-bold text-brand-800">
      <span aria-hidden="true" className="grid size-8 place-items-center rounded-md bg-brand-700 text-white">
        ✔
      </span>
      OfferTrust
    </Link>
  );
}
