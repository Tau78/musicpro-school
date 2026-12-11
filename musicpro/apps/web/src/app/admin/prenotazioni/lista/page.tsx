import { redirect } from "next/navigation";

/** Compat: liste prenotazioni → workspace Prove. */
export default async function AdminPrenotazioniListaRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ lista?: string }>;
}) {
  const { lista } = await searchParams;
  if (lista === "prossime" || lista === "cestino" || lista === "passate") {
    redirect(`/admin/prove?lista=${lista}`);
  }
  // Compat: Tutte → Passate
  if (lista === "tutte") {
    redirect("/admin/prove?lista=passate");
  }
  redirect("/admin/prove");
}