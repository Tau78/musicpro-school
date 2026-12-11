export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureGoogleSmtpEmailDeliverer } = await import(
      "@/lib/email/register-google-smtp-deliverer"
    );
    ensureGoogleSmtpEmailDeliverer();
  }
}
