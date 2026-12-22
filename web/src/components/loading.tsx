export function Loading({ label }: { label: string }) {
  return (
    <div className="shell message-page" role="status">
      <p className="visually-hidden">{label}</p>
      <div className="skeleton skeleton--title" aria-hidden />
      <div className="skeleton" aria-hidden />
      <div className="skeleton" aria-hidden />
    </div>
  );
}
