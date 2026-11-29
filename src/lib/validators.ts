import { z } from "zod";

/** Zod schemas for every user input. Server actions parse FormData through these. */

const trimmed = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(min, min <= 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be at most ${max} characters.`);

const email = z.string().trim().toLowerCase().email("Enter a valid e-mail address.").max(254);

const password = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(128, "Password must be at most 128 characters.")
  .regex(/[A-Za-z]/, "Password must contain a letter.")
  .regex(/\d/, "Password must contain a number.");

/** Rupee amount entered in a form: accepts "12,00,000" or "1200000". */
const rupees = (label: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? Number(v.replace(/[,\s₹]/g, "")) : v),
    z
      .number({ error: `${label} must be a number.` })
      .int(`${label} must be a whole number of rupees.`)
      .min(0, `${label} cannot be negative.`)
      .max(1_000_000_000, `${label} is unrealistically large.`),
  );

const optionalDate = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.coerce.date({ error: "Enter a valid date." }).optional(),
);

const compensation = {
  ctc: rupees("CTC"),
  fixedPay: rupees("Fixed pay"),
  variablePay: rupees("Variable pay"),
};

const withCtcBreakdown = <T extends { ctc: number; fixedPay: number; variablePay: number }>(data: T, ctx: z.RefinementCtx) => {
  if (data.fixedPay + data.variablePay > data.ctc + 1000) {
    ctx.addIssue({ code: "custom", path: ["fixedPay"], message: "Fixed + variable pay cannot exceed the CTC." });
  }
};

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required.").max(128),
});

export const candidateRegistrationSchema = z.object({
  name: trimmed(2, 100, "Full name"),
  email,
  password,
  college: trimmed(2, 150, "College / university"),
});

export const organizationRegistrationSchema = z.object({
  name: trimmed(2, 100, "Full name"),
  email,
  password,
  // Only required when the e-mail domain does not belong to an existing organization.
  companyName: z.string().trim().max(150).optional().default(""),
  registrationNumber: z.string().trim().max(50).optional().default(""),
  website: z.union([z.literal(""), z.string().trim().url("Enter a full URL, e.g. https://acme.com").max(200)]).optional().default(""),
});

export const candidateOfferSchema = z
  .object({
    companyName: trimmed(2, 150, "Company name"),
    roleTitle: trimmed(2, 120, "Role"),
    location: z.string().trim().max(120).optional().default(""),
    ...compensation,
    joiningDate: optionalDate,
    validUntil: optionalDate,
  })
  .superRefine(withCtcBreakdown);

export const issueOfferSchema = z
  .object({
    candidateEmail: email,
    roleTitle: trimmed(2, 120, "Role"),
    location: z.string().trim().max(120).optional().default(""),
    ...compensation,
    joiningDate: optionalDate,
    validUntil: optionalDate,
  })
  .superRefine(withCtcBreakdown);

export const reviewOfferSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("VERIFY"), reason: z.string().trim().max(500).optional().default("") }),
  z.object({ decision: z.literal("REJECT"), reason: trimmed(10, 500, "Rejection reason") }),
]);

export const offerStatusSchema = z.object({
  status: z.enum(["OFFERED", "ACCEPTED", "DECLINED", "WITHDRAWN", "JOINED"]),
});

export const consentSchema = z.object({
  organizationId: z.string().min(1, "Choose an organization."),
  fields: z
    .array(z.enum(["COMPANY_ROLE", "CTC", "FIXED", "VARIABLE", "STATUS"]))
    .min(1, "Choose at least one item to share."),
  durationDays: z.coerce.number().int().refine((d) => [7, 30, 90, 0].includes(d), "Choose a valid duration."),
});

export const lookupSchema = z.object({ candidateEmail: email });

export const fraudReportSchema = z
  .object({
    target: z.enum(["OFFER", "ORGANIZATION"]),
    offerPublicId: z.string().trim().toUpperCase().optional().default(""),
    organizationId: z.string().optional().default(""),
    category: z.enum(["FAKE_OFFER", "MISLEADING_COMPENSATION", "IDENTITY_MISUSE", "DUPLICATE_OFFER", "OTHER"]),
    description: trimmed(20, 2000, "Description"),
    evidence: trimmed(10, 2000, "Evidence"),
  })
  .superRefine((data, ctx) => {
    if (data.target === "OFFER" && !data.offerPublicId) {
      ctx.addIssue({ code: "custom", path: ["offerPublicId"], message: "Enter the offer ID you are reporting." });
    }
    if (data.target === "ORGANIZATION" && !data.organizationId) {
      ctx.addIssue({ code: "custom", path: ["organizationId"], message: "Choose the organization you are reporting." });
    }
  });

export const reviewNotesSchema = z.object({ notes: trimmed(10, 2000, "Investigation notes") });

export const reportDecisionSchema = z.object({
  decision: z.enum(["UPHELD", "DISMISSED"]),
  reason: trimmed(20, 2000, "Decision reason"),
  blacklist: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});

export const appealSchema = z.object({
  blacklistEntryId: z.string().min(1),
  explanation: trimmed(30, 3000, "Explanation"),
});

export const appealDecisionSchema = z.object({
  decision: z.enum(["GRANTED", "DENIED"]),
  reason: trimmed(20, 2000, "Decision reason"),
});

export const orgReviewSchema = z.object({
  decision: z.enum(["VERIFIED", "REJECTED"]),
  note: trimmed(5, 500, "Review note"),
});

/** Converts FormData into a plain object, collecting repeated keys (checkbox groups) into arrays. */
export function formToObject(formData: FormData, arrayKeys: readonly string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith("$ACTION")) continue;
    const values = formData.getAll(key).filter((v): v is string => typeof v === "string");
    out[key] = arrayKeys.includes(key) ? values : values[0];
  }
  for (const key of arrayKeys) out[key] ??= [];
  return out;
}
