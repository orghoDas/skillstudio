import { artworkOptions } from "@/authoring/labels";
import { levelLabels } from "@/catalog/filters";
import { Field, Select, TextArea } from "./form";

type Values = { title: string; summary: string; description: string; level: string; artwork: string; categoryId: string };

export function CourseFields({ categories, values, topicLocked }: { categories: { id: string; name: string }[]; values?: Values; topicLocked?: boolean }) {
  return (
    <>
      <Field label="Title" name="title" maxLength={140} defaultValue={values?.title} required />
      <TextArea label="Summary" name="summary" rows={2} maxLength={320} defaultValue={values?.summary} hint="One or two sentences for the course card." />
      <TextArea label="Description" name="description" rows={6} maxLength={5000} defaultValue={values?.description} />
      <div className="field-row">
        {topicLocked
          ? <><input type="hidden" name="categoryId" value={values?.categoryId} /><div className="field"><span className="field-label">Topic</span><p>{categories.find((category) => category.id === values?.categoryId)?.name}</p></div></>
          : <Select label="Topic" name="categoryId" defaultValue={values?.categoryId} options={categories.map(({ id, name }) => [id, name])} />}
        <Select label="Level" name="level" defaultValue={values?.level} options={Object.entries(levelLabels)} />
        <Select label="Cover" name="artwork" defaultValue={values?.artwork} options={artworkOptions} />
      </div>
    </>
  );
}
