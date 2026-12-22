import { Field } from "./form";

export function VerifyCertificateForm() {
  return (
    <form action="/verify" className="stack">
      <Field label="Certificate code" name="code" maxLength={40} autoComplete="off" required />
      <button className="primary-button">Verify</button>
    </form>
  );
}
