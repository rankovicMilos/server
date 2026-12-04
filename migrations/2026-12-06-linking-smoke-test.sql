-- Run after 2026-12-06-linking-functions.sql. Saves made-up data as the backend would, then
-- raises an error on purpose so that all of it is rolled back. Success looks like:
--   ERROR: SMOKE TEST PASSED, nothing was saved
do $$
declare
  patient jsonb := '{"firstName":"Smoke","lastName":"Test","dateOfBirth":"1901-01-01","email":"smoke@example.com","phone":"0","address":"x","city":"x","emergencyContactName":"x","emergencyContactPhone":"0","emergencyContactRelationship":"x"}';
  document jsonb := '{"fileName":"smoke.png","filePath":"signatures/smoke.png","fileType":"image/png","fileSize":1}';
  record jsonb := '{"epilepsy":false,"jaundice":false,"hypertension":false,"pastIllnesses":"","chronicDiseases":"","implants":"","infectionHistory":"hiv","bleedsLongerAfterCuts":"no","bleedingDisorders":"","hypercoagulableState":false,"bronchialAsthma":false,"tuberculosisHistory":"","pepticUlcerSites":"","allergies":"food","anesthesia":"no","otherDiseases":"","currentMedications":"","surgeriesHistory":"","cigarettesPerDay":0,"drinksAlcoholDaily":false,"usesDrugs":false,"consentAcceptedAt":"2026-01-01T00:00:00Z"}';
begin
  set local role service_role;
  perform public.save_intake(gen_random_uuid(), patient, '{"gender":"x","referralChannel":"x","isHipaaConsent":true,"isTermsAccepted":false}', document);
  perform public.save_intake(gen_random_uuid(), patient, '{"gender":"y","referralChannel":"x","isHipaaConsent":true,"isTermsAccepted":false}', document);
  perform public.save_medical(gen_random_uuid(), gen_random_uuid()::text, patient, record, document);
  if public.search_patient('smoke', 'Test', 'Smoke', '1901-01-01')->>'status' <> 'found' then
    raise exception 'search did not find the patient';
  end if;
  perform public.search_patient('smoke', 'No', 'Body', '1901-01-01');
  if (select allergies from public.patient_medical_data where "firstName" = 'Smoke' and "lastName" = 'Test') is distinct from 'food' then
    raise exception 'medical answers were not stored';
  end if;
  raise exception 'SMOKE TEST PASSED, nothing was saved';
end $$;
