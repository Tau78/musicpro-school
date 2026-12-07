import { Suspense } from "react";

import { ProveWorkspaceNav } from "@/components/admin/prove-workspace-nav";

export default function AdminProveLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 sm:space-y-4">
      <Suspense fallback={null}>
        <ProveWorkspaceNav />
      </Suspense>
      <div className="min-w-0">{children}</div>
    </div>
  );
}