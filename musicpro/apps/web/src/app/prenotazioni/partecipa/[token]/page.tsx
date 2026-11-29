import { redirect } from "next/navigation";

import { getCurrentMemberWithRoles } from "@musicpro/database";

import { createClient } from "@/lib/supabase/server";

import { PartecipaClient } from "./partecipa-client";

interface PartecipaPageProps {
  params: Promise<{ token: string }>;
}

export default async function PartecipaPage({ params }: PartecipaPageProps) {
  const { token } = await params;
  const trimmed = token?.trim() ?? "";

  if (!trimmed) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect(
      `/login?redirect=${encodeURIComponent(`/prenotazioni/partecipa/${trimmed}`)}`,
    );
  }

  return <PartecipaClient token={trimmed} />;
}