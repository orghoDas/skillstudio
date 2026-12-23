"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Props = React.ComponentProps<typeof Link> & { href: string; /** Also current on every page below this one. */ section?: boolean; /** Also current below this address. */ below?: string };

/** A link that marks itself while its page is open. */
export function CurrentLink({ href, section, below, ...props }: Props) {
  const path = usePathname();
  const current = path === href ? "page" : section && path.startsWith(`${href}/`) || below && path.startsWith(`${below}/`) ? "true" : undefined;
  return <Link href={href} aria-current={current} {...props} />;
}
