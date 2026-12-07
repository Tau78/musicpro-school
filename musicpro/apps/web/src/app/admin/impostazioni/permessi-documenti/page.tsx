import { redirect } from "next/navigation";

import { DocumentiPermessiPanel } from "@/components/admin/documenti-permessi-panel";
import { getAdminMember } from "@/lib/admin/current-member";
import {
  canManageDocumentiPermissions,
  getDocumentiSegreteriaFlags,
} from "@/lib/admin/documenti-permissions";

export default async function DocumentiAccessSettingsPage() {
  const member = await getAdminMember();
  const flags = await getDocumentiSegreteriaFlags();

  if (!member || !canManageDocumentiPermissions(member.roles)) {
    redirect("/dashboard?error=unauthorized");
  }

  return <DocumentiPermessiPanel initialFlags={flags} />;
}