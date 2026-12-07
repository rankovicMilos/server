-- Step 6 switch over. Run after the form submissions are paused, before deploying.
-- Safe to run twice: patients that already have an intake row are skipped.

-- 1. Duplicate check (read-only). Expect no rows; if there are any, stop and merge them by hand first.
select "searchName", "dateOfBirth", count(*), array_agg(id) as ids
from public.patients
group by "searchName", "dateOfBirth"
having count(*) > 1;

-- 2. Copy intake answers from patients into patient_intake. Patients created from the
--    medical form have no consent values and get no intake row.
begin;

insert into public.patient_intake (
  id, "patientId", gender, "referralChannel", "referralChannelDetails",
  "isHipaaConsent", "isTermsAccepted", "createdAt", "updatedAt")
select gen_random_uuid()::text, p.id, p.gender,
  coalesce(p."referralChannel", ''), coalesce(p."referralChannelDetails", ''),
  p."isHipaaConsent", p."isTermsAccepted", p."createdAt", p."updatedAt"
from public.patients p
where p."isHipaaConsent" is not null and p."isTermsAccepted" is not null
on conflict ("patientId") do nothing;

-- 3. Check: every patient with consent values now has exactly one intake row. Expect 0.
select count(*) as patients_missing_intake
from public.patients p
where p."isHipaaConsent" is not null and p."isTermsAccepted" is not null
  and not exists (select 1 from public.patient_intake i where i."patientId" = p.id);

commit;
