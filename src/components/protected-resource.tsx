import { requireWorkspaceAccount } from "@/lib/repository";

export async function ProtectedResource({ children }: { children: React.ReactNode }) {
  await requireWorkspaceAccount();
  return children;
}
