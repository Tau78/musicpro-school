import { redirect } from "next/navigation";

/** Compat: liste prenotazioni → workspace Prove. */
export default async function AdminPrenotazioniListaRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ lista?: string }>;
}) {
  const { lista } = await searchParams;
  if (lista === "prossime" || lista === "tutte" || lista === "cestino") {
    redirect(`/admin/prove?lista=${lista}`);
  }
  redirect("/admin/prove");
}