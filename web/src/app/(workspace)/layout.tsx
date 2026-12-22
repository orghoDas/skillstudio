import { requireUser } from "@/auth/session";

/** Turns guests away before the loading state is sent, so they get a real redirect. */
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
