/** A table that scrolls sideways when it doesn't fit. Focusable, so the keyboard can scroll it too. */
export function TableScroll({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>{children}</div>;
}
