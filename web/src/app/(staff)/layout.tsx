import { WorkspaceNav } from "@/components/workspace-nav";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <WorkspaceNav />
      {children}
    </>
  );
}
