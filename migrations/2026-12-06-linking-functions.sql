-- Step 3: functions the backend calls to find and save patients.
-- Adds and replaces functions. No details are changed or deleted.
begin;

-- Tablet keyboards type a curly apostrophe; match it with the straight one.
create or replace function public.name_key(value text) returns text
language sql immutable parallel safe as $$
  select btrim(regexp_replace(
    regexp_replace(
      normalize(lower(replace(replace(regexp_replace(coalesce(value, ''), '[\u2019\u2018\u02BC\u00B4`]', '''', 'g'), 'Đ', 'dj'), 'đ', 'dj')), NFD),
      '[̀-ͯ]', '', 'g'),
    '\s+', ' ', 'g'))
$$;

-- "searchName" is stored, so rows holding such a character have to be recalculated (none today).
update public.patients set "firstName" = "firstName"
where "firstName" || "lastName" ~ '[\u2019\u2018\u02BC\u00B4`]';

-- Active patients with that date of birth whose whole name matches, in either order.
-- "searchName" is first + last + first, so one of the two spellings below equals it exactly.
create or replace function public.matching_patients(p_first text, p_last text, p_dob date)
returns setof public.patients
language sql stable set search_path = public
as $$
  select * from public.patients p
  where public.name_key(p_first) <> '' and public.name_key(p_last) <> ''
    and p."dateOfBirth" >= p_dob and p."dateOfBirth" < p_dob + 1
    and p."isActive"
    and p."searchName" in (
      public.name_key(p_first || ' ' || p_last || ' ' || p_first),
      public.name_key(p_last || ' ' || p_first || ' ' || p_last))
$$;

-- Returns one patient's basic details or nothing. Never health data.
-- 20 failed searches per address per 15 minutes.
create or replace function public.search_patient(p_ip text, p_first text, p_last text, p_dob date)
returns jsonb
language plpgsql set search_path = public
as $$
declare
  v_count int;
  v public.patients;
begin
  -- one search at a time per address, so parallel requests cannot pass the limit
  perform pg_advisory_xact_lock(hashtextextended('lookup:' || p_ip, 0));
  delete from patient_lookup_attempts where "createdAt" < now() - interval '1 day';
  if (select count(*) from patient_lookup_attempts
      where ip = p_ip and "createdAt" > now() - interval '15 minutes') >= 20 then
    return jsonb_build_object('status', 'limited');
  end if;

  select count(*) into v_count from matching_patients(p_first, p_last, p_dob);
  if v_count <> 1 then
    insert into patient_lookup_attempts (ip) values (p_ip);
    return jsonb_build_object('status', case when v_count = 0 then 'not_found' else 'ambiguous' end);
  end if;

  select * into v from matching_patients(p_first, p_last, p_dob);
  return jsonb_build_object('status', 'found', 'patient', jsonb_build_object(
    'firstName', v."firstName", 'lastName', v."lastName",
    'dateOfBirth', to_char(v."dateOfBirth", 'YYYY-MM-DD'),
    'email', v.email, 'phone', v.phone,
    'address', v."streetAddress", 'city', v.city, 'country', v.country, 'zipCode', v."zipCode",
    'emergencyContactName', v."emergencyContactName",
    'emergencyContactPhone', v."emergencyContactPhone",
    'emergencyContactRelationship', v."emergencyContactRelationship",
    'contactPersonName', v."contactPersonName",
    'contactPersonRelationship', v."contactPersonRelationship",
    'contactPersonPhone', v."contactPersonPhone",
    'contactPersonEmail', v."contactPersonEmail"));
end $$;

-- Finds the patient and updates their basic details, or creates them.
-- Name and date of birth of an existing patient are never changed, and empty values never erase.
create or replace function public.save_patient(p jsonb)
returns public.patients
language plpgsql set search_path = public
as $$
declare
  v_first text := btrim(p->>'firstName');
  v_last text := btrim(p->>'lastName');
  v_dob date := (p->>'dateOfBirth')::date;
  v_remove boolean := coalesce((p->>'removeContactPerson')::boolean, false);
  v_now timestamp := now() at time zone 'utc';
  v_count int;
  v_old public.patients;
  v_new public.patients;
begin
  -- two submissions for the same new person must not both create them
  perform pg_advisory_xact_lock(hashtextextended(
    least(name_key(v_first || ' ' || v_last), name_key(v_last || ' ' || v_first)) || v_dob, 0));

  select count(*) into v_count from matching_patients(v_first, v_last, v_dob);
  if v_count > 1 then
    raise exception 'ambiguous_patient';
  end if;

  if v_count = 0 then
    insert into patients (
      id, "firstName", "lastName", "dateOfBirth", email, phone,
      "streetAddress", city, country, "zipCode",
      "emergencyContactName", "emergencyContactPhone", "emergencyContactRelationship",
      "contactPersonName", "contactPersonRelationship", "contactPersonPhone", "contactPersonEmail",
      "createdAt", "updatedAt")
    values (
      gen_random_uuid()::text, v_first, v_last, v_dob, nullif(p->>'email', ''), nullif(p->>'phone', ''),
      coalesce(p->>'address', ''), coalesce(p->>'city', ''), coalesce(p->>'country', ''), coalesce(p->>'zipCode', ''),
      coalesce(p->>'emergencyContactName', ''), coalesce(p->>'emergencyContactPhone', ''),
      coalesce(p->>'emergencyContactRelationship', ''),
      nullif(p->>'contactPersonName', ''), nullif(p->>'contactPersonRelationship', ''),
      nullif(p->>'contactPersonPhone', ''), nullif(p->>'contactPersonEmail', ''),
      v_now, v_now)
    returning * into v_new;
  else
    select * into v_old from matching_patients(v_first, v_last, v_dob);
    update patients set
      email = coalesce(nullif(p->>'email', ''), email),
      phone = coalesce(nullif(p->>'phone', ''), phone),
      "streetAddress" = coalesce(nullif(p->>'address', ''), "streetAddress"),
      city = coalesce(nullif(p->>'city', ''), city),
      country = coalesce(nullif(p->>'country', ''), country),
      "zipCode" = coalesce(nullif(p->>'zipCode', ''), "zipCode"),
      "emergencyContactName" = coalesce(nullif(p->>'emergencyContactName', ''), "emergencyContactName"),
      "emergencyContactPhone" = coalesce(nullif(p->>'emergencyContactPhone', ''), "emergencyContactPhone"),
      "emergencyContactRelationship" = coalesce(nullif(p->>'emergencyContactRelationship', ''), "emergencyContactRelationship"),
      -- removing a contact person has to be asked for
      "contactPersonName" = coalesce(nullif(p->>'contactPersonName', ''), case when not v_remove then "contactPersonName" end),
      "contactPersonRelationship" = coalesce(nullif(p->>'contactPersonRelationship', ''), case when not v_remove then "contactPersonRelationship" end),
      "contactPersonPhone" = coalesce(nullif(p->>'contactPersonPhone', ''), case when not v_remove then "contactPersonPhone" end),
      "contactPersonEmail" = coalesce(nullif(p->>'contactPersonEmail', ''), case when not v_remove then "contactPersonEmail" end),
      "updatedAt" = v_now
    where id = v_old.id
    returning * into v_new;
  end if;

  insert into patient_audit_logs (id, "patientId", action, "tableName", "recordId", "oldValues", "newValues", description)
  values (
    gen_random_uuid()::text, v_new.id,
    case when v_count = 0 then 'create' else 'update' end, 'patients', v_new.id,
    case when v_count = 0 then null else to_jsonb(v_old) end, to_jsonb(v_new),
    case when v_count = 0 then 'CREATE' else 'UPDATE' end || ' operation on patients');
  return v_new;
end $$;

-- Patient, intake answers and signature are saved together or not at all.
create or replace function public.save_intake(p_submission_id uuid, p_patient jsonb, p_intake jsonb, p_document jsonb)
returns jsonb
language plpgsql set search_path = public
as $$
declare
  v_patient public.patients;
  v_existing text;
  v_now timestamp := now() at time zone 'utc';
begin
  perform pg_advisory_xact_lock(hashtextextended('submission:' || p_submission_id, 0));
  -- Looked up on the signature documents, which are never overwritten, so an old retry is still recognised.
  select "patientId" into v_existing from patient_documents
  where description = 'submission:' || p_submission_id and "medicalDataId" is null;
  if found then
    -- the same id with someone else's details is not a retry, and must not pass as saved
    if v_existing not in (select m.id from matching_patients(
         p_patient->>'firstName', p_patient->>'lastName', (p_patient->>'dateOfBirth')::date) m) then
      raise exception 'submission_reused';
    end if;
    return jsonb_build_object('patientId', v_existing, 'duplicate', true);
  end if;

  v_patient := save_patient(p_patient);

  -- keep what an earlier intake said before it is replaced
  insert into patient_audit_logs (id, "patientId", action, "tableName", "recordId", "oldValues", "newValues", description)
  select gen_random_uuid()::text, i."patientId", 'update', 'patient_intake', i.id, to_jsonb(i), p_intake,
    'UPDATE operation on patient_intake'
  from patient_intake i where i."patientId" = v_patient.id;

  insert into patient_intake (
    id, "patientId", gender, "referralChannel", "referralChannelDetails",
    "isHipaaConsent", "isTermsAccepted", "submissionId", "createdAt", "updatedAt")
  values (
    gen_random_uuid()::text, v_patient.id, p_intake->>'gender',
    coalesce(p_intake->>'referralChannel', ''), coalesce(p_intake->>'referralChannelDetails', ''),
    (p_intake->>'isHipaaConsent')::boolean, (p_intake->>'isTermsAccepted')::boolean,
    p_submission_id, v_now, v_now)
  on conflict ("patientId") do update set
    gender = excluded.gender,
    "referralChannel" = excluded."referralChannel",
    "referralChannelDetails" = excluded."referralChannelDetails",
    "isHipaaConsent" = excluded."isHipaaConsent",
    "isTermsAccepted" = excluded."isTermsAccepted",
    "submissionId" = excluded."submissionId",
    "updatedAt" = excluded."updatedAt";

  insert into patient_documents (id, "patientId", "fileName", "originalName", "fileType", "fileSize", "filePath", "documentType", description)
  values (
    gen_random_uuid()::text, v_patient.id, p_document->>'fileName', p_document->>'fileName',
    p_document->>'fileType', (p_document->>'fileSize')::int, p_document->>'filePath', 'signature',
    'submission:' || p_submission_id);

  return jsonb_build_object('patientId', v_patient.id, 'duplicate', false);
end $$;

-- Patient, medical record and signature are saved together or not at all.
create or replace function public.save_medical(p_submission_id uuid, p_record_id text, p_patient jsonb, p_record jsonb, p_document jsonb)
returns jsonb
language plpgsql set search_path = public
as $$
declare
  v_patient public.patients;
  v_existing text;
  v_now timestamp := now() at time zone 'utc';
begin
  perform pg_advisory_xact_lock(hashtextextended('submission:' || p_submission_id, 0));
  select "patientId" into v_existing from patient_medical_data where "submissionId" = p_submission_id;
  if found then
    if v_existing not in (select m.id from matching_patients(
         p_patient->>'firstName', p_patient->>'lastName', (p_patient->>'dateOfBirth')::date) m) then
      raise exception 'submission_reused';
    end if;
    return jsonb_build_object('patientId', v_existing, 'duplicate', true);
  end if;

  v_patient := save_patient(p_patient);

  -- Columns are listed so that a missing one is an error, never a silently dropped answer.
  insert into patient_medical_data (
    id, "patientId", "submissionId", "firstName", "lastName", "dateOfBirth", email, phone, epilepsy,
    jaundice, hypertension, "pastIllnesses", "chronicDiseases", implants, "infectionHistory",
    "bleedsLongerAfterCuts", "bleedingDisorders", "hypercoagulableState", "bronchialAsthma",
    "tuberculosisHistory", "pepticUlcerSites", allergies, anesthesia, "otherDiseases",
    "currentMedications", "surgeriesHistory", "cigarettesPerDay", "drinksAlcoholDaily", "usesDrugs",
    "consentAcceptedAt", "createdAt", "updatedAt")
  select
    id, "patientId", "submissionId", "firstName", "lastName", "dateOfBirth", email, phone, epilepsy,
    jaundice, hypertension, "pastIllnesses", "chronicDiseases", implants, "infectionHistory",
    "bleedsLongerAfterCuts", "bleedingDisorders", "hypercoagulableState", "bronchialAsthma",
    "tuberculosisHistory", "pepticUlcerSites", allergies, anesthesia, "otherDiseases",
    "currentMedications", "surgeriesHistory", "cigarettesPerDay", "drinksAlcoholDaily", "usesDrugs",
    "consentAcceptedAt", "createdAt", "updatedAt"
  from jsonb_populate_record(null::patient_medical_data, p_record || jsonb_build_object(
    'id', p_record_id, 'patientId', v_patient.id, 'submissionId', p_submission_id,
    'firstName', v_patient."firstName", 'lastName', v_patient."lastName",
    'dateOfBirth', v_patient."dateOfBirth", 'email', v_patient.email, 'phone', v_patient.phone,
    'createdAt', v_now, 'updatedAt', v_now));

  insert into patient_documents (id, "patientId", "fileName", "originalName", "fileType", "fileSize", "filePath", "documentType", "medicalDataId")
  values (
    gen_random_uuid()::text, v_patient.id, p_document->>'fileName', p_document->>'fileName',
    p_document->>'fileType', (p_document->>'fileSize')::int, p_document->>'filePath', 'signature', p_record_id);

  return jsonb_build_object('patientId', v_patient.id, 'duplicate', false);
end $$;

-- Only the backend (service role) may call these. Functions are otherwise callable by everyone.
revoke execute on function
  public.matching_patients(text, text, date),
  public.search_patient(text, text, text, date),
  public.save_patient(jsonb),
  public.save_intake(uuid, jsonb, jsonb, jsonb),
  public.save_medical(uuid, text, jsonb, jsonb, jsonb)
from public, anon, authenticated;
grant execute on function
  public.matching_patients(text, text, date),
  public.search_patient(text, text, text, date),
  public.save_patient(jsonb),
  public.save_intake(uuid, jsonb, jsonb, jsonb),
  public.save_medical(uuid, text, jsonb, jsonb, jsonb)
to service_role;

commit;

notify pgrst, 'reload schema';
