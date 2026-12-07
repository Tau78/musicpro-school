import { redirect } from "next/navigation";

export default function AdminRichiesteIscrizioneLezioniPage() {
  redirect("/admin/lezioni/corsi#richieste");
}