import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';

import { htmlPaymentResult } from '../_shared/nexi-xpay.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function serviceClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  return createClient(url, key);
}

function extractCodTrans(url: URL, postBody: string): string {
  let codTrans = (url.searchParams.get('codTrans') ?? '').trim();
  if (postBody) {
    const params = new URLSearchParams(postBody);
    codTrans = (params.get('codTrans') ?? codTrans).trim();
  }
  return codTrans;
}

function bookingIdFromReturnUrl(returnUrl: string | null | undefined): string {
  const raw = String(returnUrl ?? '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return (u.searchParams.get('bookingId') ?? '').trim();
  } catch {
    return '';
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const url = new URL(req.url);
  let esito = (url.searchParams.get('esito') ?? '').trim().toUpperCase();
  let postBody = '';

  if (req.method === 'POST') {
    postBody = await req.text();
    const params = new URLSearchParams(postBody);
    esito = (params.get('esito') ?? esito).trim().toUpperCase();
  }

  const ok = esito === 'OK';
  const webBase = (
    Deno.env.get('PUBLIC_WEB_URL') ??
    Deno.env.get('NEXT_PUBLIC_APP_URL') ??
    'https://school.musicproeventi.it'
  ).replace(/\/$/, '');

  let bookingId = '';
  const codTrans = extractCodTrans(url, postBody);
  if (codTrans) {
    try {
      const service = serviceClient();
      const { data: order } = await service
        .from('nexi_payment_orders')
        .select('booking_id, return_url')
        .eq('provider_payment_id', codTrans)
        .maybeSingle();
      bookingId =
        String(order?.booking_id ?? '').trim() ||
        bookingIdFromReturnUrl(order?.return_url ?? null);
    } catch (err) {
      console.error('[nexi-xpay-return] lookup', err);
    }
  }

  const mieQuery = new URLSearchParams();
  if (ok) {
    mieQuery.set('dopoPagamento', '1');
  } else {
    mieQuery.set('pagamentoAnnullato', '1');
  }
  if (bookingId) mieQuery.set('bookingId', bookingId);

  const message = ok
    ? 'Se il pagamento è andato a buon fine, la prenotazione risulta confermata entro pochi secondi. Apri le tue prenotazioni per lo stato aggiornato e controlla l’email di riepilogo.'
    : esito === 'ANNULLO'
      ? 'Hai annullato il pagamento. La prenotazione resta in attesa: puoi pagare di nuovo da «Le mie prenotazioni».'
      : 'Il pagamento non è stato completato. La prenotazione non risulta pagata: riprova da «Le mie prenotazioni» o contatta la segreteria.';

  const continueHref = `${webBase}/prenotazioni/mie?${mieQuery.toString()}`;
  const continueLabel = ok ? 'Verifica prenotazione' : 'Riprova dalla lista';

  return new Response(htmlPaymentResult(ok, message, { continueHref, continueLabel }), {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
});