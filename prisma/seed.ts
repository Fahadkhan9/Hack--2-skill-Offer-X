/**
 * Demo data: one account per role, verified organizations, signed offers (enough to form
 * k-anonymous compensation groups), a suspicious candidate upload and an open fraud report.
 * Run with `npm run db:seed`. All demo accounts use the password in DEMO_PASSWORD.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { computeEntryHash, GENESIS_HASH } from "../src/server/domain/audit-chain";
import { offerFingerprint, sha256Hex } from "../src/server/domain/duplicate-detection";
import { combineRiskScore, evaluateFraudRules } from "../src/server/domain/fraud-rules";
import { generatePublicOfferId } from "../src/server/domain/public-id";
import { encryptDocument } from "../src/server/security/document-cipher";
import { signOffer } from "../src/server/security/offer-signature";

export const DEMO_PASSWORD = "Demo@12345";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  transactionOptions: { maxWait: 15_000, timeout: 30_000 },
});
const signingSecret = process.env.OFFER_SIGNING_SECRET!;
const encryptionKey = Buffer.from(process.env.DOCUMENT_ENCRYPTION_KEY!, "base64");

let lastHash = GENESIS_HASH;
async function audit(actorId: string | null, action: string, entityType: string, entityId: string, metadata: Prisma.InputJsonObject = {}) {
  const createdAt = new Date();
  const hash = computeEntryHash(lastHash, { actorId, action, entityType, entityId, metadata, createdAt });
  await prisma.auditLog.create({ data: { actorId, action, entityType, entityId, metadata, prevHash: lastHash, hash, createdAt } });
  lastHash = hash;
}

async function suspiciousLetterPdf(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const lines = [
    "Acme Technologies Pvt Ltd - OFFER LETTER",
    "Dear Kabir Mehta,",
    "Congratulations! You are selected for Senior Software Engineer.",
    "CTC: INR 45,00,000 per annum. Fixed: INR 20,00,000. Variable: INR 25,00,000.",
    "To confirm your joining, pay a refundable security deposit of INR 15,000",
    "via UPI within 24 hours. Contact: hr.acme.careers@gmail.com",
  ];
  lines.forEach((text, i) => page.drawText(text, { x: 50, y: 780 - i * 22, size: 11, font }));
  return pdf.save();
}

async function main() {
  console.log("Clearing existing data…");
  await prisma.$transaction([
    prisma.appeal.deleteMany(),
    prisma.blacklistEntry.deleteMany(),
    prisma.fraudReport.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.consent.deleteMany(),
    prisma.offerDocument.deleteMany(),
    prisma.offer.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.user.deleteMany(),
    prisma.organization.deleteMany(),
  ]);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const acme = await prisma.organization.create({
    data: { name: "Acme Technologies", domain: "acme.example.com", registrationNumber: "U72900KA2015PTC082345", website: "https://acme.example.com", verificationStatus: "VERIFIED", reviewNote: "CIN verified against MCA records." },
  });
  const nimbus = await prisma.organization.create({
    data: { name: "Nimbus Analytics", domain: "nimbus.example.com", registrationNumber: "U74999MH2018PTC309876", website: "https://nimbus.example.com", verificationStatus: "VERIFIED", reviewNote: "CIN verified." },
  });
  const quickhire = await prisma.organization.create({
    data: { name: "QuickHire Global", domain: "quickhire.example.com", registrationNumber: "U00000DL2026PTC000001", verificationStatus: "PENDING" },
  });

  const mk = (email: string, name: string, role: "CANDIDATE" | "HR" | "COMPANY_ADMIN" | "COORDINATOR" | "ADMIN", extra: Partial<Prisma.UserUncheckedCreateInput> = {}) =>
    prisma.user.create({ data: { email, name, role, passwordHash, ...extra } });

  const admin = await mk("admin@offertrust.example.com", "Asha Admin", "ADMIN");
  await mk("coordinator@college.example.com", "Prof. Ravi Iyer", "COORDINATOR");
  const acmeAdmin = await mk("admin@acme.example.com", "Meera Kapoor", "COMPANY_ADMIN", { organizationId: acme.id });
  const acmeHr = await mk("hr@acme.example.com", "Arjun Rao", "HR", { organizationId: acme.id });
  const nimbusHr = await mk("hr@nimbus.example.com", "Sara Thomas", "COMPANY_ADMIN", { organizationId: nimbus.id });
  await mk("founder@quickhire.example.com", "Vikram Shah", "COMPANY_ADMIN", { organizationId: quickhire.id });

  const candidateNames = ["Riya Sharma", "Kabir Mehta", "Ananya Gupta", "Rohan Verma", "Priya Nair", "Aditya Singh", "Neha Joshi"];
  const candidates = [];
  for (const name of candidateNames) {
    const email = `${name.split(" ")[0].toLowerCase()}@student.example.com`;
    candidates.push(await mk(email, name, "CANDIDATE", { college: "National Institute of Technology" }));
  }
  for (const user of [admin, acmeAdmin, acmeHr, nimbusHr, ...candidates]) {
    await audit(user.id, "USER_REGISTERED", "USER", user.id, { role: user.role });
  }
  await audit(admin.id, "ORGANIZATION_VERIFIED", "ORGANIZATION", acme.id, { note: "CIN verified against MCA records." });
  await audit(admin.id, "ORGANIZATION_VERIFIED", "ORGANIZATION", nimbus.id, { note: "CIN verified." });

  // Company-issued, signed offers.
  const issued: [number, typeof acme, string, number, number, "OFFERED" | "ACCEPTED" | "JOINED" | "DECLINED", string][] = [
    [0, acme, "Software Engineer", 1_800_000, 1_600_000, "ACCEPTED", acmeHr.id],
    [2, acme, "Software Engineer", 1_650_000, 1_500_000, "OFFERED", acmeHr.id],
    [3, acme, "Software Engineer", 1_700_000, 1_550_000, "JOINED", acmeAdmin.id],
    [4, acme, "Software Engineer", 1_900_000, 1_650_000, "ACCEPTED", acmeHr.id],
    [0, nimbus, "Data Analyst", 1_200_000, 1_100_000, "OFFERED", nimbusHr.id],
    [5, nimbus, "Data Analyst", 1_100_000, 1_000_000, "ACCEPTED", nimbusHr.id],
    [6, nimbus, "Data Analyst", 1_250_000, 1_150_000, "DECLINED", nimbusHr.id],
    [1, nimbus, "Data Analyst", 1_150_000, 1_050_000, "OFFERED", nimbusHr.id],
  ];
  for (const [ci, org, roleTitle, ctc, fixedPay, status, issuerId] of issued) {
    const candidate = candidates[ci];
    const publicId = generatePublicOfferId();
    const variablePay = ctc - fixedPay;
    const terms = { publicId, organizationId: org.id, candidateId: candidate.id, roleTitle, ctc, fixedPay, variablePay };
    const offer = await prisma.offer.create({
      data: {
        ...terms,
        companyName: org.name,
        location: "Bengaluru",
        joiningDate: new Date("2027-07-01"),
        validUntil: new Date("2027-01-15"),
        source: "COMPANY_ISSUED",
        verificationStatus: "VERIFIED",
        status,
        fingerprint: offerFingerprint({ candidateId: candidate.id, companyName: org.name, roleTitle, ctc, joiningDate: new Date("2027-07-01") }),
        signature: signOffer(terms, signingSecret),
        aiRiskScore: 0,
        issuedById: issuerId,
        reviewedById: issuerId,
        reviewedAt: new Date(),
      },
    });
    await audit(issuerId, "OFFER_ISSUED", "OFFER", offer.id, { publicId, organizationId: org.id });
    if (status !== "OFFERED") await audit(candidate.id, "OFFER_STATUS_CHANGED", "OFFER", offer.id, { from: "OFFERED", to: status });
  }

  // A suspicious candidate upload: scam language, free-mail domain and CTC/role mismatch.
  const kabir = candidates[1];
  const pdf = await suspiciousLetterPdf();
  const input = { companyName: "Acme Technologies", roleTitle: "Senior Software Engineer", ctc: 4_500_000, fixedPay: 2_000_000, variablePay: 2_500_000 };
  const flags = evaluateFraudRules({
    ...input,
    contactDomain: "gmail.com",
    companyVerifiedOnPlatform: true,
    registeredDomain: acme.domain,
    letterText: "pay a refundable security deposit of INR 15,000 via UPI within 24 hours",
  });
  const suspicious = await prisma.offer.create({
    data: {
      ...input,
      publicId: generatePublicOfferId(),
      candidateId: kabir.id,
      organizationId: acme.id,
      source: "CANDIDATE_UPLOADED",
      fingerprint: offerFingerprint({ candidateId: kabir.id, ...input }),
      aiRiskScore: combineRiskScore(flags, 92),
      aiSummary: "Letter requests a security deposit via UPI and uses a Gmail contact address; strong indicators of a fake offer.",
      riskFlags: flags as unknown as Prisma.InputJsonArray,
      document: {
        create: {
          fileName: "acme-offer.pdf",
          mimeType: "application/pdf",
          sizeBytes: pdf.length,
          sha256: sha256Hex(pdf),
          ...encryptDocument(pdf, encryptionKey),
          extractedText: "Acme Technologies offer letter ... pay a refundable security deposit of INR 15,000 via UPI within 24 hours",
        },
      },
    },
  });
  await audit(kabir.id, "OFFER_UPLOADED", "OFFER", suspicious.id, { publicId: suspicious.publicId, flags: flags.map((f) => f.code) });
  await prisma.notification.createMany({
    data: [acmeAdmin, acmeHr].map((u) => ({
      userId: u.id,
      title: "Offer letter awaiting verification",
      body: `A candidate submitted ${suspicious.publicId} claiming to be issued by your organization.`,
      link: `/offers/${suspicious.id}`,
    })),
  });

  // Consent: Riya shares company/role + CTC with Nimbus for 30 days.
  const consent = await prisma.consent.create({
    data: { candidateId: candidates[0].id, organizationId: nimbus.id, fields: ["COMPANY_ROLE", "STATUS", "CTC"], expiresAt: new Date(Date.now() + 30 * 864e5) },
  });
  await audit(candidates[0].id, "CONSENT_GRANTED", "CONSENT", consent.id, { organizationId: nimbus.id, fields: ["COMPANY_ROLE", "STATUS", "CTC"] });

  // An open fraud report about the suspicious upload, filed by Acme HR.
  const report = await prisma.fraudReport.create({
    data: {
      reporterId: acmeHr.id,
      offerId: suspicious.id,
      subjectType: "USER",
      subjectUserId: kabir.id,
      category: "FAKE_OFFER",
      description: "We never issued this offer. The letter asks for a security deposit, which Acme never does.",
      evidence: "Our HRMS has no record of this candidate; the contact e-mail is a Gmail address not owned by Acme.",
    },
  });
  await audit(acmeHr.id, "FRAUD_REPORTED", "FRAUD_REPORT", report.id, { category: "FAKE_OFFER" });
  await prisma.notification.create({ data: { userId: admin.id, title: "New fraud report", body: "Category: FAKE_OFFER", link: `/admin/reports/${report.id}` } });

  console.log(`Seeded. Demo password for every account: ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
