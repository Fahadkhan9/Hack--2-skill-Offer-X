import { buttonClass } from "@/components/ui/styles";

/** Plain GET form → works without JavaScript and produces a shareable URL. */
export function VerifyLookupForm({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <form action="/verify" method="get" className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="flex-1">
        <label htmlFor="offer-id" className="block text-sm font-medium text-slate-800">
          Offer ID
        </label>
        <input
          id="offer-id"
          name="id"
          required
          defaultValue={defaultValue}
          placeholder="OT-2026-XXXXXXXX"
          autoComplete="off"
          spellCheck={false}
          className="mt-1 block w-full rounded-md border border-slate-400 bg-white px-3 py-2 font-mono uppercase placeholder:text-slate-500"
        />
      </div>
      <button type="submit" className={buttonClass("primary")}>
        Verify
      </button>
    </form>
  );
}
