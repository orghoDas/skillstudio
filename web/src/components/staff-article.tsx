import type { Change } from "@/articles/changes";
import { trustLabels } from "@/articles/text";
import { renderArticle } from "@/content/article-content";
import { database } from "@/db/client";
import type { trustLevels } from "@/db/schema";
import { setAuthorTrustAction } from "@/staff/actions";
import { ActionForm } from "./action-form";
import { Select } from "./form";

type Section = { id: string; title: string; body: string };

/** Every section of an article on one page, drawn the way readers see it. */
export async function WholeArticle({ articleId, summary, sections }: { articleId: string; summary: string; sections: Section[] }) {
  const drawn: { id: string; title: string; content: React.ReactNode }[] = [];
  for (const { id, title, body } of sections) drawn.push({ id, title, content: (await renderArticle(database(), articleId, body)).content });
  return (
    <div className="whole-article">
      <p className="article-lead">{summary}</p>
      {drawn.map(({ id, title, content }) => <section key={id} aria-labelledby={id}><h2 id={id}>{title}</h2><div className="prose article-body">{content}</div></section>)}
    </div>
  );
}

const marks = { added: "+", removed: "-", same: " " } as const;
const words = { added: "Added: ", removed: "Removed: ", same: "" } as const;

export function Changes({ changes }: { changes: Change[] }) {
  if (!changes.length) return <p>Nothing changed.</p>;
  return changes.map((change, index) => (
    <div key={index} className="change">
      <h3>{change.title} <small>{change.note}</small></h3>
      {!change.hunks ? <p>Rewritten. Read the section below.</p> : change.hunks.map((lines, hunk) => (
        <pre key={hunk} tabIndex={0} aria-label={`Changes in ${change.title}`}>{lines.map(({ kind, text }, line) => (
          <span key={line} className={`change-line change-line--${kind}`}><span aria-hidden>{marks[kind]} </span><span className="visually-hidden">{words[kind]}</span>{text}{"\n"}</span>
        ))}</pre>
      ))}
    </div>
  ));
}

/** What the public sees of an author. */
export function AuthorDetails({ author }: { author: { publicName: string; handle: string; bio: string; website: string | null } }) {
  return (
    <>
      <p><strong>{author.publicName}</strong> · {author.handle}{author.website && <> · {author.website}</>}</p>
      {author.bio && <p className="preserve-lines">{author.bio}</p>}
    </>
  );
}

export function AuthorTrustForm({ author }: { author: { userId: string; publicName: string; trust: typeof trustLevels[number] } }) {
  return (
    <ActionForm guard action={setAuthorTrustAction} values={{ authorId: author.userId }} submit="Save publishing rights" buttonClass="secondary-button" confirm={`Change what ${author.publicName} can publish?`}>
      <Select label="Publishing rights" name="trust" defaultValue={author.trust} options={Object.entries(trustLabels)} />
      <p className="hint">Blocking stops new articles and updates. Articles that are already up stay until someone removes them.</p>
    </ActionForm>
  );
}
