"use client";

/** A side panel that opens as a sheet on small screens, and closes once a link in it is followed. */
export function CloseOnFollow({ id, className, label, children }: { id: string; className: string; label: string; children: React.ReactNode }) {
  return (
    <aside id={id} popover="auto" className={className} aria-label={label} onClick={(event) => {
      if ((event.target as Element).closest("a") && event.currentTarget.matches(":popover-open")) event.currentTarget.hidePopover();
    }}>{children}</aside>
  );
}
