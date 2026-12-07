import type { MemberRoleValue } from "@musicpro/shared";

import {
  canAccessDocumentiRicevute,
  canAccessDocumentiSubsection,
  type DocumentiSegreteriaFlags,
} from "@/lib/admin/documenti-permissions-core";
import { canManageReimbursements } from "@/lib/admin/roles";
import {
  DOCUMENTI_PATH_PREFIX,
  DOCUMENTI_SUBSECTION_HREFS,
  isDocumentiPath,
} from "@/lib/admin/documenti-paths";

export {
  DOCUMENTI_PATH_PREFIX,
  DOCUMENTI_SUBSECTION_HREFS,
  isDocumentiPath,
};

export function buildDocumentiNavFlags(
  roles: MemberRoleValue[],
  flags: DocumentiSegreteriaFlags,
) {
  return {
    showRimborsi: canManageReimbursements(roles),
    showAssociati: canAccessDocumentiSubsection(
      roles,
      "libro_associati",
      flags,
    ),
    showRicevute: canAccessDocumentiRicevute(roles),
    showVerbali: canAccessDocumentiSubsection(roles, "verbali", flags),
    showCespiti: canAccessDocumentiSubsection(roles, "libro_cespiti", flags),
  };
}

export function firstDocumentiHref(flags: {
  showRimborsi?: boolean;
  showAssociati: boolean;
  showRicevute: boolean;
  showVerbali: boolean;
  showCespiti: boolean;
}): string {
  if (flags.showRimborsi) return DOCUMENTI_SUBSECTION_HREFS.rimborsi;
  if (flags.showAssociati) return DOCUMENTI_SUBSECTION_HREFS.associati;
  if (flags.showRicevute) return DOCUMENTI_SUBSECTION_HREFS.ricevute;
  if (flags.showVerbali) return DOCUMENTI_SUBSECTION_HREFS.verbali;
  if (flags.showCespiti) return DOCUMENTI_SUBSECTION_HREFS.cespiti;
  return DOCUMENTI_SUBSECTION_HREFS.associati;
}
