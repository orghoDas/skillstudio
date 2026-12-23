import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/contact";

export const metadata: Metadata = { title: "Privacy", description: "What SkillStudio stores about you, and who sees it.", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <>
      <h1>Privacy</h1>
      <p>SkillStudio has no advertising, no analytics and no tracking. You can read everything without an account.</p>
      <h2>What we store if you have an account</h2>
      <ul>
        <li><strong>Your account:</strong> name, email address, and a scrambled form of your password. If you sign in with Google, we store your Google account’s ID and encrypted sign-in tokens instead of a password.</li>
        <li><strong>Your sign-ins:</strong> the network address and browser of each session, so you can sign other devices out. A session lasts up to 30 days.</li>
        <li><strong>Your reading:</strong> the articles you save and the sections you finish.</li>
        <li><strong>Your writing:</strong> your public profile, articles, drafts and images. We remove the location and camera details from images.</li>
        <li><strong>Your reports:</strong> what you report, and why.</li>
      </ul>
      <p>We also count recent requests by network address, account or email address, to stop abuse.</p>
      <h2>Who sees it</h2>
      <ul>
        <li><strong>Everyone</strong> sees your public profile and published articles. Your account name and email address are never shown.</li>
        <li><strong>Staff</strong> can see your account details, your articles in review, and your reports when their work needs it. What they change is recorded.</li>
        <li><strong>Companies that run parts of the site for us</strong> process what they need: Vercel hosts it, our database provider stores the data, Mailjet delivers email, and Google handles Google sign-in if you choose it.</li>
      </ul>
      <p>We don’t sell your data.</p>
      <h2>Cookies</h2>
      <p>We set only the cookies that sign-in needs. The tabs you have open are remembered in your browser until you close it, and aren’t sent to us. Feedback a reviewer is still writing is kept in their browser until the review is decided or they sign out.</p>
      <h2>Your choices</h2>
      <p>You can change your name, public profile and password under <Link href="/account">Account</Link>, and delete drafts or take articles down under <Link href="/write">Write</Link>.</p>
      <Contact about="Want a copy of your data, or your account deleted?" />
    </>
  );
}
