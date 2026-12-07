import { redirect } from "next/navigation";

import { DOCUMENTI_ACCESS_SETTINGS_HREF } from "@/lib/admin/settings-nav";

export default function DocumentiPermessiRedirectPage() {
  redirect(DOCUMENTI_ACCESS_SETTINGS_HREF);
}