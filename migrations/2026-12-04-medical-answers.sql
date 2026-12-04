-- Run BEFORE deploying the code that writes these columns.
-- Nullable on purpose: NULL marks records saved before these answers were stored.
alter table public.patient_medical_data
  add column if not exists allergies text,
  add column if not exists anesthesia text;
