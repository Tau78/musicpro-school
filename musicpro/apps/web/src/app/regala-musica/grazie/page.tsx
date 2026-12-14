import Link from "next/link";

import { BrandLogo } from "@/components/brand/brand-logo";
import {
  giftDeliveryUsesSedeTemplate,
  normalizeGiftDeliveryMode,
} from "@/lib/regalo-musica/delivery-mode";
import { loadMusicGiftOrder } from "@/lib/regalo-musica/gift-order-service";
import { formatScheduleDateItalian } from "@/lib/regalo-musica/rome-schedule";

type GraziePageProps = {
  searchParams: Promise<{
    ordine?: string;
    codice?: string;
    dopoPagamento?: string;
  }>;
};

export default async function RegalaMusicaGraziePage({
  searchParams,
}: GraziePageProps) {
  const params = await searchParams;
  const orderId = String(params.ordine ?? "").trim();
  const codice = String(params.codice ?? "").trim();
  const dopoPagamento = params.dopoPagamento === "1";

  const order = orderId ? await loadMusicGiftOrder(orderId) : null;
  const paid = order?.status === "paid";
  const sandboxDemo = Boolean(
    order?.nexi_cod_trans?.startsWith("SANDBOX-DEMO-"),
  );
  const deliveryMode = order?.delivery_mode
    ? normalizeGiftDeliveryMode(order.delivery_mode)
    : null;
  const sedePrint = deliveryMode
    ? giftDeliveryUsesSedeTemplate(deliveryMode)
    : false;

  return (
    <main className="min-h-screen bg-white">
      <header className="border-b border-neutral-200">
        <div className="mx-auto flex max-w-3xl min-w-0 items-center px-4 py-4 sm:px-6">
          <BrandLogo size="sm" />
        </div>
      </header>

      <div className="mx-auto max-w-lg min-w-0 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-bold text-[var(--brand)]">
          {paid
            ? sandboxDemo
              ? "Demo conclusa"
              : "Grazie per il regalo!"
            : "Pagamento in elaborazione"}
        </h1>

        {codice ? (
          <p className="mt-2 text-sm text-neutral-700">
            Codice ordine: <strong>{codice}</strong>
          </p>
        ) : null}

        {paid && sandboxDemo ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Ordine sandbox: nessun addebito reale. Ricevute in sezionale TEST se
            il beneficiario è account test.
          </p>
        ) : null}

        {dopoPagamento && !paid ? (
          <p className="mt-4 text-sm leading-relaxed text-neutral-700">
            Stiamo registrando il pagamento. Controlla la casella email tra
            qualche minuto; se non ricevi nulla, scrivi a segreteria.
          </p>
        ) : null}

        {paid ? (
          <div className="mt-4 space-y-3 text-sm leading-relaxed text-neutral-800">
            {sedePrint ? (
              <p>
                Hai scelto <strong>Lo stampa MusicPro</strong>: prepareremo il buono
                sulla pergamena. Potrai ritirarlo in sede.
              </p>
            ) : deliveryMode === "buyer_print" ? (
              <p>
                Ti abbiamo inviato il <strong>buono via email</strong>: puoi
                stamparlo e consegnarlo quando vuoi.
              </p>
            ) : deliveryMode === "email_recipient" ? (
              <p>
                Hai scelto <strong>Lo invii via email</strong>: il buono partirà al
                beneficiario alla data che hai scelto. Trovi in casella conferma e
                ricevute.
              </p>
            ) : null}
            {order?.beneficiary_notify_scheduled_at ? (
              <p>
                Invieremo a{" "}
                <strong>
                  {order.recipient_first_name} {order.recipient_last_name}
                </strong>{" "}
                l&apos;email il{" "}
                <strong>
                  {formatScheduleDateItalian(order.beneficiary_notify_scheduled_at)}
                </strong>
                .
              </p>
            ) : null}
            <p>
              Il beneficiario dovrà completare l&apos;iscrizione associativa prima di
              usare le ore in scuola.
            </p>
          </div>
        ) : null}

        <Link
          href="/regala-musica"
          className="btn-brand mt-8 inline-flex text-white"
        >
          Torna alla campagna
        </Link>
      </div>
    </main>
  );
}