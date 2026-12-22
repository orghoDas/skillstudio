"use client";

import { useActionState } from "react";
import { ArrowRight, Bookmark, Check } from "lucide-react";
import { readSectionAction, saveArticleAction } from "@/articles/reader-actions";
import { FormMessage, SubmitButton } from "./form";

export function SaveForm({ slug, title, saved }: { slug: string; title: string; saved: boolean }) {
  const [state, action] = useActionState(saveArticleAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="article" value={slug} />
      <input type="hidden" name="saved" value={String(!saved)} />
      <SubmitButton className="secondary-button"><Bookmark size={16} aria-hidden fill={saved ? "currentColor" : "none"} /> {saved ? "Saved" : "Save"}<span className="visually-hidden">{saved ? `. Remove ${title} from your library` : ` ${title}`}</span></SubmitButton>
      <FormMessage {...state} />
    </form>
  );
}

/** Marks the section as read on the way to the next one, so the site knows where someone stopped. */
export function NextSectionForm({ slug, section, next }: { slug: string; section: string; next?: string }) {
  const [state, action] = useActionState(readSectionAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="article" value={slug} />
      <input type="hidden" name="section" value={section} />
      <SubmitButton>{next ? <>Next: {next} <ArrowRight size={16} aria-hidden /></> : <><Check size={16} aria-hidden /> Finish article</>}</SubmitButton>
      <FormMessage {...state} />
    </form>
  );
}
