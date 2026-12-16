-- Run once in the SQL Editor of the intended Supabase project.
-- This deliberately fails if member_applications already exists: inspect it first.
-- No existing data or tables are removed. A failure rolls back the whole transaction.
begin;

create table public.member_applications (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  email text not null,
  whatsapp text not null,
  linkedin text not null,
  github text,
  origen text check (origen in ('local', 'nacional', 'extranjero')),
  expertise text,
  referred_by text,
  motivacion text not null,
  acepta_contrato boolean not null check (acepta_contrato = true),
  codigo_conducta_version text not null,
  contrato_accepted_at timestamptz not null default now(),
  directorio_publico boolean not null default false,
  directorio_accepted_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  constraint directory_consent_timestamp check (
    (directorio_publico and directorio_accepted_at is not null)
    or (not directorio_publico and directorio_accepted_at is null)
  )
);

create unique index member_applications_email_unique on public.member_applications (lower(email));
create index member_applications_pending on public.member_applications (status, created_at desc);

-- No public access, even with the project's publishable key.
alter table public.member_applications enable row level security;
revoke all on table public.member_applications from public, anon, authenticated, service_role;
grant insert on table public.member_applications to service_role;

commit;
