import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/contact";

export const metadata: Metadata = { title: "Content rules", description: "What an article on SkillStudio must and must not be.", alternates: { canonical: "/rules" } };

export default function Rules() {
  return (
    <>
      <h1>Content rules</h1>
      <p>SkillStudio is for teaching something you know. These rules cover articles, images and author pages.</p>
      <h2>Every article</h2>
      <ul>
        <li><strong>Teaches one topic.</strong> A reader should finish it knowing something new.</li>
        <li><strong>Is your own work.</strong> Quote and link to what you build on. Don’t copy text, code or images you have no right to use.</li>
        <li><strong>Is checked.</strong> You are responsible for what it says, including any part a tool wrote for you. Run your code and verify your facts.</li>
        <li><strong>Is honest about interests.</strong> If you work on the product you write about, say so.</li>
      </ul>
      <h2>Not allowed</h2>
      <ul>
        <li>Spam, advertising, or pages written to place links</li>
        <li>Attacks on people for who they are, threats or harassment</li>
        <li>Someone’s private information, passwords or keys</li>
        <li>Pretending to be another person or company</li>
        <li>Working malware, or instructions meant for breaking into systems without permission. Teaching how attacks work, so people can defend against them, is welcome.</li>
        <li>Sexual content, or anything illegal</li>
      </ul>
      <h2>How we apply them</h2>
      <p>Staff review an author’s first article. After it’s approved, that author publishes directly. Any signed-in reader can report an article, and staff read every report.</p>
      <p>Staff can remove an article, which takes it away from readers at once. Its author gets an email and sees the reason on the article’s page under <Link href="/write">Write</Link>. Authors who break the rules again can lose the right to publish.</p>
      <Contact about="Think we got a decision wrong?" />
    </>
  );
}
