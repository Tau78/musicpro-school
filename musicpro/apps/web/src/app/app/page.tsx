import { permanentRedirect } from "next/navigation";

import { SCHOOL_APP_LANDING_URL } from "@musicpro/shared";

/** Canonical landing store: www.musicproeventi.it/appmusicpro */
export default function SchoolAppLandingRedirectPage() {
  permanentRedirect(SCHOOL_APP_LANDING_URL);
}