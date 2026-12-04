-- Step 2: adds tables and columns and relaxes constraints. No rows are moved, changed or deleted.
begin;

-- 1. Snapshot of current data, in a schema the API does not expose. Drop it after switch over.
create schema if not exists backup_pre_linking;
revoke all on schema backup_pre_linking from public, anon, authenticated;
create table if not exists backup_pre_linking.patients as table public.patients;
create table if not exists backup_pre_linking.patient_medical_data as table public.patient_medical_data;
create table if not exists backup_pre_linking.patient_documents as table public.patient_documents;
create table if not exists backup_pre_linking.patient_audit_logs as table public.patient_audit_logs;

-- 2. Name matching: ignore case, diacritics (đ = dj) and extra spaces.
create or replace function public.name_key(value text) returns text
language sql immutable parallel safe as $$
  select btrim(regexp_replace(
    regexp_replace(
      normalize(lower(replace(replace(coalesce(value, ''), 'Đ', 'dj'), 'đ', 'dj')), NFD),
      '[̀-ͯ]', '', 'g'),
    '\s+', ' ', 'g'))
$$;

-- first + last + first, so both name orders are contained. Generated: filled now and kept current.
alter table public.patients
  add column if not exists "searchName" text generated always as
    (public.name_key("firstName" || ' ' || "lastName" || ' ' || "firstName")) stored;
create index if not exists "patients_dateOfBirth_idx" on public.patients ("dateOfBirth");

-- A patient created from the medical form has no intake answers.
alter table public.patients
  alter column "referralChannel" drop not null,
  alter column "referralChannelDetails" drop not null,
  alter column "isHipaaConsent" drop not null,
  alter column "isTermsAccepted" drop not null;

-- 3. Intake: one row per patient.
create table if not exists public.patient_intake (
  id text primary key,
  "patientId" text not null unique references public.patients (id) on delete cascade,
  gender text,
  "referralChannel" text not null default '',
  "referralChannelDetails" text not null default '',
  "isHipaaConsent" boolean not null,
  "isTermsAccepted" boolean not null,
  "submissionId" uuid unique,
  "createdAt" timestamp(3) not null default current_timestamp,
  "updatedAt" timestamp(3) not null default current_timestamp
);

-- 4. Medical records: link, consent time, double-submit guard.
alter table public.patient_medical_data
  add column if not exists "patientId" text references public.patients (id) on delete restrict,
  add column if not exists "consentAcceptedAt" timestamp(3),
  add column if not exists "submissionId" uuid unique,
  alter column "firstName" drop not null,
  alter column "lastName" drop not null;
create index if not exists "patient_medical_data_patientId_idx"
  on public.patient_medical_data ("patientId");

-- One patient has many records, so e-mail must not be unique here.
do $$
declare r record;
begin
  for r in
    select i.indexrelid::regclass as idx, c.conname
    from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    left join pg_constraint c on c.conindid = i.indexrelid and c.conrelid = i.indrelid
    where i.indrelid = 'public.patient_medical_data'::regclass
      and i.indisunique and i.indnatts = 1 and a.attname = 'email'
  loop
    if r.conname is not null then
      execute format('alter table public.patient_medical_data drop constraint %I', r.conname);
    else
      execute format('drop index %s', r.idx);
    end if;
  end loop;
end $$;

-- 5. Lets a signature belong to one medical record.
alter table public.patient_documents
  add column if not exists "medicalDataId" text
    references public.patient_medical_data (id) on delete set null;

-- 6. Failed searches, for the attempt limit.
create table if not exists public.patient_lookup_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  "createdAt" timestamptz not null default now()
);
create index if not exists "patient_lookup_attempts_ip_idx"
  on public.patient_lookup_attempts (ip, "createdAt");

-- 7. New tables: backend and dashboard (service role) only.
alter table public.patient_intake enable row level security;
alter table public.patient_lookup_attempts enable row level security;
revoke all on public.patient_intake, public.patient_lookup_attempts from anon, authenticated;
grant all on public.patient_intake, public.patient_lookup_attempts to service_role;

commit;

notify pgrst, 'reload schema';
