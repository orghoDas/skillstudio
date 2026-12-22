import type { Metadata } from "next";
import { create } from "qrcode";
import { VerifyForm } from "@/components/verify-form";
import { requireStaffAccount } from "@/staff/access";
import { hasAuthenticator, pendingAuthenticator } from "@/staff/mfa";

export const metadata: Metadata = { title: "Verify it’s you" };

function QrCode({ value }: { value: string }) {
  const { size, data } = create(value).modules;
  const path = Array.from(data, (dark, index) => dark ? `M${index % size} ${Math.floor(index / size)}h1v1h-1z` : "").join("");
  return <svg className="qr" viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label="QR code for your authenticator app"><path d={path} /></svg>;
}

export default async function Verify() {
  const staff = await requireStaffAccount();
  const setup = await hasAuthenticator(staff.id) ? null : await pendingAuthenticator(staff.id, staff.email);
  return (
    <div className="shell auth-page">
      <div className="auth-panel">
        <h1>{setup ? "Set up your authenticator" : "Verify it’s you"}</h1>
        <VerifyForm>
          {setup ? (
            <>
              <p>Operations needs a second step. Scan this with an authenticator app, then enter the code it shows.</p>
              <QrCode value={setup.uri} />
              <p>Can’t scan it? Enter this key: <strong className="secret">{setup.secret.match(/.{4}/g)?.join(" ")}</strong></p>
            </>
          ) : <p>Enter the code from your authenticator app, or a recovery code. This lasts 12 hours on this device.</p>}
        </VerifyForm>
      </div>
    </div>
  );
}
