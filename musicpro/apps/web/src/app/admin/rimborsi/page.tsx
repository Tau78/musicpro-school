import { redirect } from "next/navigation";

import { DOCUMENTI_SUBSECTION_HREFS } from "@/lib/admin/documenti-paths";

/** Compat: rimborsi vivono sotto Documenti. */
export default function AdminRimborsiRedirectPage() {
  redirect(DOCUMENTI_SUBSECTION_HREFS.rimborsi);
}