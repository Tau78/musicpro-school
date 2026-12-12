-- Audit invii email School (Google SMTP / Resend) — finestra quota Google (America/Los_Angeles).
-- Handoff: docs/handoff/GOOGLE_SMTP_QUOTA_9_9_LOGGING.md

begin;

-- Allineato a APP Eventi: reset Workspace ≈ mezzanotte Pacific = ~09:00 Europe/Rome (inverno).
create or replace function public._google_workspace_quota_window_start(p_ts timestamptz default now())
returns timestamptz
language sql
stable
set search_path = public
as $$
  select (
    date_trunc('day', p_ts at time zone 'America/Los_Angeles')::timestamp
    at time zone 'America/Los_Angeles'
  );
$$;

create or replace function public._google_workspace_quota_window_end(p_ts timestamptz default now())
returns timestamptz
language sql
stable
set search_path = public
as $$
  select public._google_workspace_quota_window_start(p_ts) + interval '1 day';
$$;

create table if not exists public.outbound_email_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  provider text not null check (provider in ('google_smtp', 'resend', 'skipped')),
  status text not null check (status in ('sent', 'failed')),
  kind text not null default 'unknown',
  recipient_email text not null,
  cc_count integer not null default 0 check (cc_count >= 0),
  subject text not null,
  error_code text,
  error_message text,
  smtp_mode text check (smtp_mode is null or smtp_mode in ('oauth', 'password')),
  metadata jsonb not null default '{}'::jsonb
);

comment on table public.outbound_email_log is
  'Ogni tentativo sendEnrollmentEmail / deliverer (e campagne): quota Google + debug 550.';

create index if not exists idx_outbound_email_log_created
  on public.outbound_email_log (created_at desc);

create index if not exists idx_outbound_email_log_sent_window
  on public.outbound_email_log (sent_at desc)
  where status = 'sent' and sent_at is not null;

create index if not exists idx_outbound_email_log_kind_sent
  on public.outbound_email_log (kind, sent_at desc)
  where status = 'sent';

alter table public.outbound_email_log enable row level security;

create policy outbound_email_log_staff_read
  on public.outbound_email_log
  for select
  to authenticated
  using (public.is_admin_or_segreteria());

revoke insert, update, delete on table public.outbound_email_log from anon, authenticated;
grant select on table public.outbound_email_log to authenticated;
grant select, insert on table public.outbound_email_log to service_role;

create or replace function public.admin_outbound_email_google_window_stats(
  p_ref timestamptz default now()
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select
      public._google_workspace_quota_window_start(p_ref) as window_start,
      public._google_workspace_quota_window_end(p_ref) as window_end
  ),
  rows_in_window as (
    select l.*
    from public.outbound_email_log l
    cross join bounds b
    where l.created_at >= b.window_start
      and l.created_at < b.window_end
      and l.provider in ('google_smtp', 'resend')
  ),
  by_kind as (
    select kind, count(*)::integer as cnt
    from rows_in_window
    where status = 'sent'
    group by kind
  )
  select jsonb_build_object(
    'window_start', (select window_start from bounds),
    'window_end', (select window_end from bounds),
    'total_sent', (
      select count(*)::integer
      from rows_in_window
      where status = 'sent'
    ),
    'total_sent_google_smtp', (
      select count(*)::integer
      from rows_in_window
      where status = 'sent' and provider = 'google_smtp'
    ),
    'total_failed', (
      select count(*)::integer from rows_in_window where status = 'failed'
    ),
    'failed_550_count', (
      select count(*)::integer
      from rows_in_window
      where status = 'failed'
        and (
          error_code like '550%'
          or coalesce(error_message, '') ~ '550-5\.4\.5'
        )
    ),
    'by_kind', coalesce(
      (select jsonb_object_agg(kind, cnt) from by_kind),
      '{}'::jsonb
    )
  );
$$;

revoke all on function public.admin_outbound_email_google_window_stats(timestamptz)
  from public, anon, authenticated;
grant execute on function public.admin_outbound_email_google_window_stats(timestamptz)
  to service_role;

commit;