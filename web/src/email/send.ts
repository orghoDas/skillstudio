import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { consumeRateLimit } from "@/security/rate-limit";
import type { Email } from "./messages";

const hour = 60 * 60 * 1000;

async function sendWithMailjet(email: Email) {
  const { MAILJET_API_KEY: key, MAILJET_SECRET_KEY: secret, EMAIL_FROM: from } = process.env;
  if (!key || !secret || !from) throw new Error("MAILJET_API_KEY, MAILJET_SECRET_KEY and EMAIL_FROM are required to send email.");
  const response = await fetch("https://api.mailjet.com/v3.1/send", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      Messages: [{
        From: { Email: from, Name: "SkillStudio" },
        To: [{ Email: email.to }],
        Subject: email.subject,
        TextPart: email.text,
        HTMLPart: email.html,
        // Click tracking would rewrite the links and pass their tokens through another host.
        TrackClicks: "disabled",
        TrackOpens: "disabled",
      }],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Mailjet responded with ${response.status}`);
}

async function saveToOutbox(email: Email, directory: string) {
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, `${Date.now()}-${randomUUID()}.json`), JSON.stringify(email, null, 2));
}

/** Sends an email. Failures are logged without the address, link, or token. Each kind has its own limit, so news about articles can't use up someone's password resets. */
export async function sendEmail(email: Email, kind: "account" | "article" = "account") {
  try {
    if (!await consumeRateLimit(`${kind === "account" ? "email" : "article-email"}:${email.to}`, kind === "account" ? 5 : 20, hour)) {
      console.warn("Email skipped: too many messages to one address.");
      return;
    }
    // For local development and tests. A deployment always uses Mailjet.
    const outbox = process.env.EMAIL_OUTBOX;
    if (outbox && !process.env.VERCEL) await saveToOutbox(email, outbox);
    else await sendWithMailjet(email);
  } catch (error) {
    console.error(`Email failed (${email.subject}):`, error instanceof Error ? error.message : "unknown error");
  }
}
