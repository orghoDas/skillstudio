"use client";

import { Bookmark, Check, Heart } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { bookmarkAction, completeLessonAction, enrollAction, saveNoteAction, wishlistAction } from "@/learning/actions";
import { FormMessage, SubmitButton } from "./form";
import { saveKey, useUnsavedForm } from "./unsaved";

export function EnrollForm({ slug }: { slug: string }) {
  const [state, action] = useActionState(enrollAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <SubmitButton>Enroll for free</SubmitButton>
      <FormMessage {...state} />
    </form>
  );
}

export function WishlistForm({ slug, saved }: { slug: string; saved: boolean }) {
  const [state, action] = useActionState(wishlistAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="saved" value={String(!saved)} />
      <SubmitButton className="secondary-button"><Heart size={16} aria-hidden fill={saved ? "currentColor" : "none"} /> {saved ? "Remove from wishlist" : "Add to wishlist"}</SubmitButton>
      <FormMessage {...state} />
    </form>
  );
}

export function BookmarkForm({ lessonId, saved }: { lessonId: string; saved: boolean }) {
  const [state, action] = useActionState(bookmarkAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="lessonId" value={lessonId} />
      <input type="hidden" name="saved" value={String(!saved)} />
      <SubmitButton className="secondary-button"><Bookmark size={16} aria-hidden fill={saved ? "currentColor" : "none"} /> {saved ? "Remove bookmark" : "Bookmark"}</SubmitButton>
      <FormMessage {...state} />
    </form>
  );
}

export function CompleteForm({ lessonId }: { lessonId: string }) {
  const [state, action] = useActionState(completeLessonAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="lessonId" value={lessonId} />
      <SubmitButton><Check size={17} aria-hidden /> Complete and continue</SubmitButton>
      <FormMessage {...state} />
    </form>
  );
}

export function NoteForm({ lessonId, note }: { lessonId: string; note: string }) {
  const [state, action] = useActionState(saveNoteAction, {});
  // Controlled, because React resets uncontrolled fields after an action.
  const [body, setBody] = useState(note);
  const form = useRef<HTMLFormElement>(null);
  const dirty = useUnsavedForm(form, true, state.ok ? state : null);
  return (
    <form ref={form} action={action} className="stack" onKeyDown={saveKey}>
      <input type="hidden" name="lessonId" value={lessonId} />
      <div className="field">
        <label htmlFor="lesson-note">Your notes</label>
        <textarea id="lesson-note" name="body" rows={6} maxLength={5000} value={body} onChange={(event) => setBody(event.target.value)} aria-describedby="lesson-note-hint" />
        <p id="lesson-note-hint" className="hint">Only you can see these.</p>
      </div>
      <SubmitButton className="secondary-button">Save note</SubmitButton>
      {dirty && <p className="unsaved">Unsaved changes</p>}
      <FormMessage {...(dirty && state.ok ? {} : state)} />
    </form>
  );
}
