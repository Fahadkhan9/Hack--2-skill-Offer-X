/**
 * Generates the manual-testing documents in docs/sample-letters/ (see TEST_DATA.md there).
 * Run: npx tsx scripts/generate-sample-letters.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";

const OUT = "docs/sample-letters";

async function letter(lines: string[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  lines.forEach((text, i) =>
    page.drawText(text, { x: 56, y: 780 - i * 22, size: i === 0 ? 16 : 11, font: i === 0 ? bold : font }),
  );
  return pdf.save();
}

const documents: Record<string, string[]> = {
  // 1. Genuine letter from a verified company (Aditya).
  "1-genuine-nimbus-aditya.pdf": [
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
  ],
  // 2. Genuine letter from Acme (Ananya) – also exported as PNG to test OCR on images.
  "2-genuine-acme-ananya.pdf": [
    "Acme Technologies",
    "No. 12, Outer Ring Road, Bengaluru 560103 | CIN U72900KA2015PTC082345",
    "Date: 18 November 2026",
    "",
    "Dear Ananya Gupta,",
    "We are delighted to offer you the role of Data Scientist in our Bengaluru office.",
    "Annual cost-to-company (CTC): INR 20,00,000",
    "  - Fixed pay: INR 17,00,000 per annum",
    "  - Variable pay: INR 3,00,000 per annum",
    "Joining date: 1 August 2027. This offer is valid until 31 January 2027.",
    "",
    "Please reply to talent@acme.example.com to accept this offer.",
    "",
    "Warm regards,",
    "Meera Kapoor, Director - People, Acme Technologies",
  ],
  // 3. Scam letter: deposit request, Gmail contact, pay split that does not add up.
  "3-fake-acme-kabir.pdf": [
    "ACME TECHNOLOGIES - OFFER LETTER",
    "Dear Candidate,",
    "Congratulations!! You are selected for the post of Senior Software Engineer.",
    "Your CTC is INR 45,00,000 per annum. Fixed INR 20,00,000 + Variable INR 40,00,000.",
    "To confirm your seat you must pay a refundable security deposit of INR 15,000",
    "and laptop deposit via UPI within 24 hours, otherwise the offer will be cancelled.",
    "Send the payment screenshot to hr.acme.careers@gmail.com",
    "",
    "HR Team",
  ],
  // 4. Company that is not registered on OfferTrust (goes to admin review).
  "4-unregistered-zenith-rohan.pdf": [
    "Zenith Softworks LLP",
    "Plot 7, HITEC City, Hyderabad 500081",
    "Date: 22 November 2026",
    "",
    "Dear Rohan Verma,",
    "We are happy to offer you the position of Backend Developer.",
    "Total CTC: INR 12,00,000 per annum (Fixed INR 11,00,000, Variable INR 1,00,000).",
    "Expected joining: 15 July 2027.",
    "Contact: hr@zenithsoftworks.example.in",
    "",
    "Regards, Human Resources, Zenith Softworks",
  ],
  // 5. A real PDF that is not an offer letter at all.
  "5-not-an-offer-restaurant-bill.pdf": [
    "Spice Garden Restaurant - TAX INVOICE",
    "Table 12 | 21 November 2026 | 8:42 PM",
    "",
    "2 x Paneer Butter Masala ........ INR 640",
    "4 x Butter Naan .................. INR 240",
    "2 x Sweet Lassi .................. INR 180",
    "",
    "Subtotal INR 1,060 | GST 5% INR 53 | Total INR 1,113",
    "Thank you for dining with us!",
  ],
};

async function main() {
  mkdirSync(OUT, { recursive: true });
  for (const [name, lines] of Object.entries(documents)) {
    writeFileSync(`${OUT}/${name}`, await letter(lines));
  }
  // 6. A text file disguised as a PDF – must be rejected by magic-byte validation.
  writeFileSync(`${OUT}/6-disguised-text-file.pdf`, "This is plain text renamed to .pdf, not a real PDF document.\n");
  console.log(`Sample documents written to ${OUT}/`);
}

main();
