import "server-only";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import { formatDate, formatInr } from "@/lib/format";

export interface OfficialLetterData {
  publicId: string;
  companyName: string;
  candidateName: string;
  roleTitle: string;
  location: string | null;
  ctc: number;
  fixedPay: number;
  variablePay: number;
  joiningDate: Date | null;
  validUntil: Date | null;
  issuedAt: Date;
  issuedBy: string | null;
  signature: string;
  verifyUrl: string;
}

/**
 * Renders the official, platform-issued offer letter. The QR code and offer ID let anyone
 * confirm authenticity at /verify/<id>; the HMAC signature binds the printed terms.
 */
export async function renderOfficialOfferLetter(data: OfficialLetterData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Offer letter ${data.publicId}`);
  pdf.setAuthor(data.companyName);
  pdf.setSubject(`Offer of employment – ${data.roleTitle}`);
  pdf.setLanguage("en-IN");

  const page = pdf.addPage([595, 842]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.12, 0.16);
  const muted = rgb(0.35, 0.38, 0.45);
  // pdf-lib's standard fonts are WinAnsi-encoded, which has no rupee glyph.
  const money = (value: number) => formatInr(value).replace("₹", "INR ");

  let y = 790;
  const line = (text: string, options: { size?: number; bold?: boolean; color?: typeof ink; gap?: number } = {}) => {
    page.drawText(text, { x: 56, y, size: options.size ?? 11, font: options.bold ? bold : font, color: options.color ?? ink });
    y -= options.gap ?? 18;
  };

  line(data.companyName, { size: 20, bold: true, gap: 26 });
  line(`Offer ID: ${data.publicId}`, { color: muted });
  line(`Issued: ${formatDate(data.issuedAt)}`, { color: muted, gap: 30 });
  line(`Dear ${data.candidateName},`, { gap: 24 });
  line(`We are pleased to offer you the position of ${data.roleTitle}${data.location ? ` in ${data.location}` : ""}.`, { gap: 30 });

  line("Compensation (annual)", { bold: true, size: 13, gap: 22 });
  line(`Total cost-to-company (CTC): ${money(data.ctc)}`);
  line(`Fixed pay: ${money(data.fixedPay)}`);
  line(`Variable pay: ${money(data.variablePay)}`, { gap: 30 });

  if (data.joiningDate) line(`Joining date: ${formatDate(data.joiningDate)}`);
  if (data.validUntil) line(`Please respond by: ${formatDate(data.validUntil)}`);
  y -= 12;
  line(`Issued by: ${data.issuedBy ?? data.companyName} on behalf of ${data.companyName}`, { gap: 40 });

  line("Authenticity", { bold: true, size: 13, gap: 22 });
  line("This letter was issued through OfferTrust. Scan the QR code or visit the link below", { color: muted });
  line("to confirm it is genuine. OfferTrust never asks candidates for any payment.", { color: muted, gap: 22 });
  line(data.verifyUrl, { size: 10 });
  line(`Signature: ${data.signature}`, { size: 8, color: muted });

  const qrPng = await QRCode.toBuffer(data.verifyUrl, { type: "png", margin: 1, width: 240 });
  const qr = await pdf.embedPng(qrPng);
  page.drawImage(qr, { x: 400, y: 70, width: 140, height: 140 });

  return pdf.save();
}
