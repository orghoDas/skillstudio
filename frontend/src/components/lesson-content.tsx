import Markdown from "react-markdown";
import { videoEmbedUrl } from "@/learning/video";

type Content = { title: string; kind: "article" | "video"; videoUrl: string | null; body: string };

/** Lesson text is Markdown. Raw HTML shows as text, unsafe links are dropped, and images aren't loaded. */
export function LessonContent({ title, kind, videoUrl, body }: Content) {
  const embed = kind === "video" ? videoEmbedUrl(videoUrl) : null;
  return (
    <>
      {kind === "video" && (embed
        ? <iframe className="lesson-video" src={embed} title={`Video: ${title}`} allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen loading="lazy" />
        : <p className="empty">This video isn’t available right now.</p>)}
      <div className="lesson-body">
        <Markdown disallowedElements={["img"]} components={{
          h1: ({ children }) => <h2>{children}</h2>,
          // Unsafe addresses arrive here empty.
          a: ({ href, children }) => !href ? <>{children}</> : <a href={href} rel="noopener noreferrer nofollow" target="_blank">{children}</a>,
        }}>{body}</Markdown>
      </div>
    </>
  );
}

type Version = { title: string; summary: string; description: string };
type Module = { id: string; title: string; lessons: (Content & { id: string; isPreview: boolean; durationMinutes: number })[] };

/** A whole version on one page, for the instructor's preview and the reviewer. */
export function VersionContent({ version, modules }: { version: Version; modules: Module[] }) {
  return (
    <div className="version-content">
      <p>{version.summary}</p>
      <p className="preserve-lines">{version.description}</p>
      {modules.map((module) => (
        <section key={module.id}>
          <h2>{module.title}</h2>
          {module.lessons.map((lesson) => (
            <details key={lesson.id}>
              <summary>{lesson.title}<span>{lesson.isPreview && "Preview · "}{lesson.durationMinutes} min</span></summary>
              <div><LessonContent {...lesson} /></div>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
