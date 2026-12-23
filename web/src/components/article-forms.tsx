import { createArticleAction, saveProfileAction, updateArticleAction } from "@/articles/actions";
import { ActionForm } from "./action-form";
import { AutosaveForm } from "./autosave-form";
import { Field, Select, TextArea } from "./form";

type Profile = { handle: string; publicName: string; bio: string; website: string | null };
type Topic = { id: string; name: string };

const topicOptions = (topics: Topic[]) => topics.map(({ id, name }) => [id, name] as const);

export function PublicProfileForm({ profile, handleFixed, submit }: { profile: Profile; handleFixed?: boolean; submit: string }) {
  return (
    <ActionForm action={saveProfileAction} submit={submit} guard>
      <Field label="Name" name="publicName" defaultValue={profile.publicName} maxLength={80} required autoComplete="name" hint="Shown on your articles." />
      <Field label="Handle" name="handle" defaultValue={profile.handle} minLength={3} maxLength={30} required readOnly={handleFixed} autoCapitalize="none" spellCheck={false}
        hint={handleFixed ? "This can’t change after you publish, because links to your page use it." : "The address of your page. Use lowercase letters, numbers and single hyphens. You can change it until you publish."} />
      <TextArea label="About you (optional)" name="bio" defaultValue={profile.bio} rows={3} maxLength={500} hint="What you work on, and why readers can trust you on it." />
      <Field label="Website (optional)" name="website" type="url" defaultValue={profile.website ?? ""} maxLength={200} placeholder="https://" />
    </ActionForm>
  );
}

export function NewArticleForm({ topics }: { topics: Topic[] }) {
  return (
    <ActionForm action={createArticleAction} submit="Create draft" guard>
      <Field label="Title" name="title" maxLength={140} required hint="You can change this later." />
      <Select label="Topic" name="topicId" placeholder="Choose a topic" options={topicOptions(topics)} />
    </ActionForm>
  );
}

export function ArticleDetailsForm({ articleId, article, topics, addressFixed }: {
  articleId: string; article: { title: string; summary: string; topicId: string; slug: string }; topics: Topic[]; addressFixed: boolean;
}) {
  return (
    <AutosaveForm action={updateArticleAction} values={{ articleId }} label="Details">
      <Field label="Title" name="title" defaultValue={article.title} maxLength={140} required />
      <TextArea label="Summary" name="summary" defaultValue={article.summary} rows={3} maxLength={320} hint="One or two sentences. Readers see it in lists and search results." />
      <Select label="Topic" name="topicId" defaultValue={article.topicId} options={topicOptions(topics)} />
      <Field label="Address" name="slug" defaultValue={article.slug} maxLength={120} required readOnly={addressFixed} autoCapitalize="none" spellCheck={false}
        hint={addressFixed ? "This can’t change after an article is published." : "The end of the article’s link. It’s fixed once you publish."} />
    </AutosaveForm>
  );
}
