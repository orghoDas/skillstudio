import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/auth/session";
import { WishlistForm } from "@/components/learning-forms";
import { listSaved } from "@/learning/service";

export const metadata: Metadata = { title: "Saved learning" };

export default async function Saved() {
  const user = await requireUser();
  const { bookmarks, notes, wishlist } = await listSaved(user.id);
  return (
    <div className="shell workspace-page">
      <h1>Saved learning</h1>
      <section className="workspace-section">
        <h2>Bookmarks</h2>
        {bookmarks.length ? (
          <ul className="row-list">{bookmarks.map((item) => (
            <li key={item.lessonId}><Link href={`/courses/${item.slug}/lessons/${item.lessonId}`}>{item.lessonTitle}</Link><span>{item.courseTitle}</span></li>
          ))}</ul>
        ) : <p className="empty">Lessons you bookmark appear here.</p>}
      </section>
      <section className="workspace-section">
        <h2>Notes</h2>
        {notes.length ? (
          <ul className="row-list">{notes.map((item) => (
            <li key={item.lessonId} className="note-row"><Link href={`/courses/${item.slug}/lessons/${item.lessonId}`}>{item.lessonTitle}</Link><span>{item.courseTitle}</span><p>{item.body}</p></li>
          ))}</ul>
        ) : <p className="empty">Notes you write in lessons appear here.</p>}
      </section>
      <section className="workspace-section">
        <h2>Wishlist</h2>
        {wishlist.length ? (
          <ul className="row-list">{wishlist.map((item) => (
            <li key={item.slug}><Link href={`/courses/${item.slug}`}>{item.title}</Link><WishlistForm slug={item.slug} saved /></li>
          ))}</ul>
        ) : <p className="empty">Courses you want to take later appear here.</p>}
      </section>
    </div>
  );
}
