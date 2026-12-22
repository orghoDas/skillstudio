import { requireUser } from "@/auth/session";

/** Kept apart from the workspace's loading screen, which would send a 200 before a page could answer 404. */
export default async function WritingLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
