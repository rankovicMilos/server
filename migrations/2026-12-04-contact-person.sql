-- Apply BEFORE deploying the backend.
begin;

alter table public.patients
  add column if not exists "contactPersonName" text,
  add column if not exists "contactPersonRelationship" text,
  add column if not exists "contactPersonPhone" text,
  add column if not exists "contactPersonEmail" text,
  alter column email drop not null;

-- Drop whatever makes patients.email unique (constraint or bare index).
do $$
declare r record;
begin
  for r in
    select i.indexrelid::regclass as idx, c.conname
    from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    left join pg_constraint c on c.conindid = i.indexrelid and c.conrelid = i.indrelid
    where i.indrelid = 'public.patients'::regclass
      and i.indisunique and i.indnatts = 1 and a.attname = 'email'
  loop
    if r.conname is not null then
      execute format('alter table public.patients drop constraint %I', r.conname);
    else
      execute format('drop index %s', r.idx);
    end if;
  end loop;
end $$;

create index if not exists patients_email_idx on public.patients (email);

commit;
