/**
 * Generates sample offer letters for manual testing (docs/sample-letters):
 *   genuine-nimbus-offer.pdf  – consistent letter from a verified company
 *   fake-acme-offer.pdf       – scam letter: deposit request, Gmail contact, impossible pay split
 * Run: npx tsx scripts/generate-sample-letters.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";

async function letter(lines: string[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  lines.forEach((text, i) => page.drawText(text, { x: 56, y: 780 - i * 22, size: i === 0 ? 16 : 11, font: i === 0 ? bold : font }));
  return pdf.save();
}

async function main() {
  mkdirSync("docs/sample-letters", { recursive: true });
  writeFileSync(
    "docs/sample-letters/genuine-nimbus-offer.pdf",
    await letter([
      "Nimbus Analytics",
      "Registered office: 4th Floor, Tech Park, Mumbai 400076 | CIN U74999MH2018PTC309876",
      "Date: 20 November 2026",
      "",
      "Dear Aditya Singh,",
      "We are pleased to offer you the position of Data Engineer at our Mumbai office.",
      "Your annual compensation (CTC) will be INR 10,00,000, comprising:",
      "  - Fixed pay: INR 9,00,000 per annum",
      "  - Variable pay: INR 1,00,000 per annum (performance linked)",
      "Joining date: 1 July 2027. Please confirm your acceptance by 15 January 2027.",
      "",
      "For any questions contact careers@nimbus.example.com.",
      "",
      "Sincerely,",
      "Sara Thomas, Head of Talent, Nimbus Analytics",
    ]),
  );
  writeFileSync(
    "docs/sample-letters/fake-acme-offer.pdf",
    await letter([
      "ACME TECHNOLOGIES - OFFER LETTER",
      "Dear Candidate,",
      "Congratulations!! You are selected for the post of Senior Software Engineer.",
      "Your CTC is INR 45,00,000 per annum. Fixed INR 20,00,000 + Variable INR 40,00,000.",
      "To confirm your seat you must pay a refundable security deposit of INR 15,000",
      "and laptop deposit via UPI within 24 hours, otherwise the offer will be cancelled.",
      "Send the payment screenshot to hr.acme.careers@gmail.com",
      "",
      "HR Team",
    ]),
  );
  console.log("Sample letters written to docs/sample-letters/");
}

main();
