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

type Removal = { error?: string; removed: boolean };

/** Takes an article off the library's list. The row stays until the page is opened again, so it can be put back. */
export function RemoveSavedForm({ slug, title }: { slug: string; title: string }) {
  const [state, action] = useActionState(async (was: Removal, form: FormData): Promise<Removal> => {
    const { error } = await saveArticleAction({}, form);
    return error ? { ...was, error } : { removed: !was.removed };
  }, { removed: false });
  return (
    <form action={action} className="row-action remove-saved">
      <input type="hidden" name="article" value={slug} />
      <input type="hidden" name="saved" value={String(state.removed)} />
      <input type="hidden" name="stay" value="true" />
      <span role="status">{state.removed && "Removed from saved."}</span>
      <SubmitButton className="secondary-button">{state.removed ? "Undo" : "Remove"}<span className="visually-hidden">{state.removed ? `, save ${title} again` : ` ${title} from saved`}</span></SubmitButton>
      <FormMessage error={state.error} />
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
