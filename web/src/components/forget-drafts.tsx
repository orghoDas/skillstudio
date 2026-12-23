"use client";

import { useEffect } from "react";
import { forgetDrafts } from "./unsaved";

/** Clears one person's drafts for reviews that no longer wait for a decision. */
export function ForgetDrafts({ start, except }: { start: string; except: string[] }) {
  useEffect(() => forgetDrafts(start, except), [start, except]);
  return null;
}
