import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/contact";

export const metadata: Metadata = { title: "Terms", description: "The terms for reading and writing on SkillStudio.", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <>
      <h1>Terms</h1>
      <p>By using SkillStudio you agree to these terms. Reading is free and needs no account.</p>
      <h2>Your account</h2>
      <p>Keep your password to yourself, and use an email address that is yours. You are responsible for what happens in your account. We can deactivate an account that breaks these terms.</p>
      <h2>What you write</h2>
      <ul>
        <li>Your articles stay yours.</li>
        <li>You let us store and show them on SkillStudio, in its feed and in link previews, for as long as they are published here, and keep copies in backups.</li>
        <li>You confirm that you have the right to publish them, and that they follow the <Link href="/rules">content rules</Link>.</li>
        <li>You can take an article down at any time under <Link href="/write">Write</Link>.</li>
      </ul>
      <h2>What you read</h2>
      <p>Articles are their authors’ views, not ours. They can be wrong or out of date, so test code and advice before you rely on them. Ask the author before you republish an article.</p>
      <h2>The service</h2>
      <p>We offer SkillStudio as it is, without a promise that it is always available or free of mistakes. As far as the law allows, we aren’t liable for losses from using it. We may change the site or these terms, and the current terms are always on this page.</p>
      <Contact about="Questions about these terms?" />
    </>
  );
}
