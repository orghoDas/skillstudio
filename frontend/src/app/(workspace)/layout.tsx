import { WorkspaceNav } from "@/components/workspace-nav";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <WorkspaceNav />
      {children}
    </>
  );
}
