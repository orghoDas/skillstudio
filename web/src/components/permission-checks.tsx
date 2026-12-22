"use client";

import { useState } from "react";
import type { Permission } from "@/staff/permissions";

/** Deciding reviews includes seeing them, so that box stays ticked. The server applies the same rule. */
export function PermissionChecks({ options, granted }: { options: [Permission, string][]; granted: Permission[] }) {
  const [ticked, setTicked] = useState(() => new Set(granted));
  return (
    <fieldset className="checks">
      <legend className="visually-hidden">Permissions</legend>
      {options.map(([permission, label]) => {
        const included = permission === "reviews_view" && ticked.has("reviews_decide");
        return (
          <label key={permission} className="check">
            <input type="checkbox" name="permission" value={permission} checked={included || ticked.has(permission)} disabled={included}
              onChange={(event) => {
                const next = new Set(ticked);
                if (event.target.checked) next.add(permission); else next.delete(permission);
                setTicked(next);
              }} /> {label}
          </label>
        );
      })}
    </fieldset>
  );
}
