"use client";

import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don’t match.",
  // Sent only after the right password, mostly because the account is deactivated.
  FAILED_TO_CREATE_SESSION: "We couldn’t sign you in. Your account may be deactivated.",
  INVALID_PASSWORD: "Your current password isn’t right.",
  INVALID_EMAIL: "Enter a valid email address.",
  INVALID_TOKEN: "This link has expired or was already used. Request a new one.",
  PASSWORD_TOO_SHORT: "Use at least 10 characters.",
  PASSWORD_TOO_LONG: "Use 128 characters or fewer.",
};

export function authMessage(error: { code?: string; status: number }) {
  if (error.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  return (error.code && messages[error.code]) || "Something went wrong. Please try again.";
}
