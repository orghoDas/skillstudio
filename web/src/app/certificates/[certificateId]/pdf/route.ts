import { redirect } from "next/navigation";
import { currentUser } from "@/auth/session";
import { certificatePdf } from "@/certificates/pdf";
import { getOwnCertificate, verifyUrl } from "@/certificates/service";
import { consumeRateLimit } from "@/security/rate-limit";

const refuse = (status: number, message: string) => new Response(message, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(_: Request, { params }: { params: Promise<{ certificateId: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/sign-in?next=%2Fcertificates");
  if (!await consumeRateLimit(`certificate-pdf:${user.id}`, 20, 60_000)) return refuse(429, "Too many downloads. Wait a minute and try again.");
  const certificate = await getOwnCertificate(user.id, (await params).certificateId);
  if (!certificate) return refuse(404, "This certificate isn’t available.");
  const pdf = await certificatePdf({ ...certificate, url: verifyUrl(certificate.code) });
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="skillstudio-${certificate.code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
