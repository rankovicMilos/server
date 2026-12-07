// Run: npx tsx lib/linking.check.ts
// Runs the real migrations and services against an in-memory Postgres. Touches nothing live.
import assert from "assert";
import express from "express";
import fs from "fs";
import { request } from "http";
import { AddressInfo } from "net";
import { PGlite } from "@electric-sql/pglite";
import EmailController from "../controllers/EmailController";
import { EmailTemplate } from "../lib/emailTemplate";
import setupEmailRoutes from "../routes/emailRoutes";
import DatabaseService from "../services/DatabaseService";
import MedicalService, { toMedicalData } from "../services/MedicalService";
import PatientService from "../services/PatientService";

const text = (...names: string[]) => names.map((n) => `"${n}" text not null default ''`).join(",");
const flag = (...names: string[]) => names.map((n) => `"${n}" boolean not null default false`).join(",");
// The tables as they were before the linking migrations; Supabase grants functions to everyone by default.
const BASE = `
create role anon; create role authenticated; create role service_role bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create table patients(id text primary key, "firstName" text not null, "lastName" text not null, email text, phone text,
  "dateOfBirth" timestamp, "createdAt" timestamp not null default current_timestamp, "updatedAt" timestamp not null,
  "isActive" boolean not null default true, city text not null, country text not null, "isHipaaConsent" boolean not null,
  "isTermsAccepted" boolean not null, "referralChannel" text not null, "referralChannelDetails" text not null,
  "streetAddress" text not null, "zipCode" text not null, "emergencyContactName" text not null,
  "emergencyContactPhone" text not null, "emergencyContactRelationship" text not null, gender text,
  "contactPersonName" text, "contactPersonRelationship" text, "contactPersonPhone" text, "contactPersonEmail" text);
create table patient_medical_data(id text primary key, "firstName" text not null, "lastName" text not null,
  "dateOfBirth" timestamp, phone text, email text,
  ${flag("epilepsy", "jaundice", "hypercoagulableState", "bronchialAsthma", "drinksAlcoholDaily", "usesDrugs", "hypertension")},
  ${text("pastIllnesses", "chronicDiseases", "implants", "infectionHistory", "bleedsLongerAfterCuts", "bleedingDisorders", "tuberculosisHistory", "pepticUlcerSites", "otherDiseases", "currentMedications", "surgeriesHistory")},
  "cigarettesPerDay" int not null default 0, "createdAt" timestamp not null default current_timestamp, "updatedAt" timestamp not null);
create table patient_documents(id text primary key, "patientId" text not null references patients(id), "fileName" text not null,
  "originalName" text not null, "fileType" text not null, "fileSize" int not null, "filePath" text not null, "documentType" text not null,
  "isEncrypted" boolean not null default false, "accessLevel" text not null default 'standard',
  "uploadedAt" timestamp not null default current_timestamp, "uploadedBy" text, description text);
create table patient_audit_logs(id text primary key, "patientId" text not null, action text not null, "tableName" text not null,
  "recordId" text, "userId" text, "userName" text, "ipAddress" text, "userAgent" text, "oldValues" jsonb, "newValues" jsonb,
  timestamp timestamp not null default current_timestamp, description text);
`;

async function main() {
  const pg = new PGlite();
  await pg.exec(BASE);
  // An intake patient saved the old way, before linking.
  await pg.exec(`insert into patients values ('legacy-1', 'Ana', 'Ilić', null, null, '1990-01-01', '2026-11-01 12:00', '2026-11-02',
    true, 'Beograd', 'RS', true, true, 'google', '', 'Ulica 1', '11000', 'Marko', '060', 'brother', 'female')`);
  for (const file of ["2026-12-04-medical-answers", "2026-12-05-patient-linking", "2026-12-06-linking-functions"]) {
    await pg.exec(fs.readFileSync(`migrations/${file}.sql`, "utf8"));
  }
  await pg.exec(fs.readFileSync("migrations/2026-12-06-linking-functions.sql", "utf8")); // safe to run twice

  // Switch over: copies old intake answers once; a medical-only patient gets no intake row.
  await pg.exec(`insert into patients (id, "firstName", "lastName", "updatedAt", city, country, "streetAddress", "zipCode",
    "emergencyContactName", "emergencyContactPhone", "emergencyContactRelationship") values
    ('medical-only', 'Ivo', 'Ivić', now(), '', '', '', '', '', '', '')`);
  const switchOver = fs.readFileSync("migrations/2026-12-07-switch-over.sql", "utf8");
  await pg.exec(switchOver);
  await pg.exec(switchOver);
  const copied = await pg.query<{ patientId: string; gender: string; referralChannel: string; createdAt: Date }>(
    `select "patientId", gender, "referralChannel", "createdAt" from patient_intake`);
  assert.deepStrictEqual(copied.rows.map((r) => [r.patientId, r.gender, r.referralChannel]), [["legacy-1", "female", "google"]]);
  assert.strictEqual(copied.rows[0].createdAt.toISOString().slice(0, 10), "2026-11-01");
  await pg.exec(`delete from patient_intake; delete from patients`);

  const uploads: string[] = [];
  let storageDown = false;
  // Stands in for the Supabase client, calling the same functions with the same argument names.
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      const keys = Object.keys(args);
      const values = keys.map((k) => (typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
      try {
        const result = await pg.query<{ r: unknown }>(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`)}) as r`, values);
        return { data: result.rows[0].r, error: null };
      } catch (error) {
        return { data: null, error: { message: (error as Error).message } };
      }
    },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          if (storageDown) return { error: new Error("storage down") };
          uploads.push(path);
          return { error: null };
        },
      }),
    },
  };
  const db = new DatabaseService(client as any);
  const patients = new PatientService(db);
  const medical = new MedicalService(db);

  const count = async (table: string) => (await pg.query<{ n: number }>(`select count(*)::int n from ${table}`)).rows[0].n;
  const one = async (sql: string) => (await pg.query<any>(sql)).rows[0];
  let n = 0;
  const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const adult = {
    firstName: "Đorđe", lastName: "Čolić", dateOfBirth: "1990-05-05", email: "d@example.com", phone: "0601", address: "Street 1",
    city: "Town", country: "RS", zipCode: "11000", emergencyContactName: "E", emergencyContactPhone: "0602",
    emergencyContactRelationship: "friend",
  };
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
  const intake = (extra: object = {}) => ({
    ...adult, gender: "male", hearAboutUs: "google", referralDetails: "", hipaaConsent: true, treatmentConsent: false,
    signature: png, submissionId: id(), ...extra,
  }) as any;
  const search = (firstName: string, lastName: string, dateOfBirth = "1990-05-05", ip = "1.1.1.1") =>
    patients.search(ip, { firstName, lastName, dateOfBirth }) as Promise<any>;
  const rejectsFields = (promise: Promise<unknown>, ...fields: string[]) =>
    assert.rejects(promise, (e: any) => {
      assert.strictEqual(e.status, 400);
      for (const field of fields) assert(e.body.fields.includes(field), `${field} in ${e.body.fields}`);
      return true;
    });

  // --- validation: nothing is uploaded or saved
  await rejectsFields(patients.processPatientRegistration(intake({ email: "", phone: "" })), "email", "phone");
  await rejectsFields(patients.processPatientRegistration(intake({ dateOfBirth: "2020-01-01" })), "contactPersonName", "contactPersonEmail");
  await rejectsFields(patients.processPatientRegistration(intake({ dateOfBirth: "1990-02-30" })), "dateOfBirth");
  await rejectsFields(patients.processPatientRegistration(intake({ signature: "data:text/html;base64,AAAA" })), "signature");
  await rejectsFields(patients.processPatientRegistration(intake({ submissionId: "" })), "submissionId");
  await rejectsFields(medical.processMedicalFormSubmission(intake({ consentAccepted: false })), "consentAccepted");
  await rejectsFields(patients.processPatientRegistration(intake({ signature: "data:image/png;base64,AAAA" })), "signature");
  await rejectsFields(patients.processPatientRegistration(intake({ hipaaConsent: false, gender: "", hearAboutUs: undefined })), "hipaaConsent", "gender", "hearAboutUs");
  await rejectsFields(patients.processPatientRegistration(intake({ zipCode: 11000 })), "zipCode");
  await rejectsFields(medical.processMedicalFormSubmission(intake({ consentAccepted: true, cigarettes: "ten" })), "cigarettes");
  assert.strictEqual(uploads.length + (await count("patients")), 0);

  // --- a failed signature upload saves nothing
  storageDown = true;
  await assert.rejects(patients.processPatientRegistration(intake()));
  assert.strictEqual(await count("patients"), 0);
  storageDown = false;

  // --- new patient, then the same submission again
  assert.strictEqual((await search("Đorđe", "Čolić")).status, "not_found");
  const first = intake();
  assert.strictEqual((await patients.processPatientRegistration(first)).duplicate, false);
  assert.strictEqual((await patients.processPatientRegistration(first)).duplicate, true);
  for (const table of ["patients", "patient_intake", "patient_documents", "patient_audit_logs"]) assert.strictEqual(await count(table), 1, table);

  // --- matching: case, diacritics, spaces and order; whole names only
  for (const [a, b] of [["djordje", "colic"], ["  COLIC ", "Djordje"], ["Čolić", "Đorđe"]]) {
    assert.strictEqual((await search(a, b)).status, "found", `${a} ${b}`);
  }
  for (const [a, b, dob] of [["djordj", "colic"], ["orđe", "Čolić"], ["djordje", "djordje"], ["djordje", "colic", "1990-05-06"]]) {
    assert.strictEqual((await search(a, b, dob, "2.2.2.2")).status, "not_found", `${a} ${b}`);
  }
  const found = (await search("colic", "djordje")).patient;
  assert.deepStrictEqual([found.firstName, found.lastName, found.dateOfBirth, found.address], ["Đorđe", "Čolić", "1990-05-05", "Street 1"]);
  assert(!("allergies" in found) && !("id" in found));

  // --- returning patient: details update, empty values keep, name stays, one row each
  await patients.processPatientRegistration(intake({ firstName: "colic", lastName: "DJORDJE", phone: "0999", country: "", zipCode: "" }));
  const row = await one(`select * from patients`);
  assert.deepStrictEqual([row.firstName, row.lastName, row.phone, row.country, row.zipCode], ["Đorđe", "Čolić", "0999", "RS", "11000"]);
  assert.strictEqual(await count("patients"), 1);
  assert.strictEqual(await count("patient_intake"), 1);
  assert.strictEqual(await count("patient_documents"), 2);

  // --- the earlier intake answers are kept in the audit log; an old retry changes nothing
  assert.strictEqual((await one(`select "oldValues"->>'referralChannel' v from patient_audit_logs where "tableName" = 'patient_intake'`)).v, "google");
  assert.strictEqual((await patients.processPatientRegistration(first)).duplicate, true);
  assert.strictEqual((await one(`select phone v from patients`)).v, "0999");
  // --- the same id with another person's details is refused, not reported as saved
  await assert.rejects(patients.processPatientRegistration({ ...first, firstName: "Someone" }), (e: any) => e.body.status === "resubmit");

  // --- curly and straight apostrophes are the same name
  assert.strictEqual((await one(`select name_key('O’Neil') = name_key('o''neil') v`)).v, true);

  // --- contact person is kept unless removal is asked for
  const contact = { contactPersonName: "C", contactPersonRelationship: "parent", contactPersonPhone: "1", contactPersonEmail: "c@example.com" };
  await patients.processPatientRegistration(intake(contact));
  await patients.processPatientRegistration(intake());
  assert.strictEqual((await one(`select "contactPersonName" v from patients`)).v, "C");
  await patients.processPatientRegistration(intake({ removeContactPerson: true }));
  assert.strictEqual((await one(`select "contactPersonName" v from patients`)).v, null);

  // --- medical record: every mapped answer reaches its column, linked with its signature
  const answers = {
    consentAccepted: true, prolongedBleeding: true, excessiveClotting: true, tuberculosis: ["lungTB"], ulcer: ["stomachUlcer"],
    stds: ["hiv"], viralInfections: ["herpesZoster"], allergies: ["food - nuts"], anesthesia: "fainted", epilepsy: true,
    hypertension: true, jaundice: true, asthma: true, alcohol: true, drugs: true, cigarettes: "7", otherDiseases: "x",
    medications: "y", surgeries: "z", pastIllnesses: ["a"], chronicDiseases: ["b"], implants: ["c"], bleedingDisorders: ["d"],
  };
  const form = intake(answers);
  await medical.processMedicalFormSubmission(form);
  await medical.processMedicalFormSubmission(form);
  assert.strictEqual(await count("patient_medical_data"), 1);
  await assert.rejects(medical.processMedicalFormSubmission({ ...form, lastName: "Other" }), (e: any) => e.body.status === "resubmit");
  const record = await one(`select * from patient_medical_data`);
  for (const [column, value] of Object.entries(toMedicalData(form))) {
    if (column === "consentAcceptedAt") assert(record[column]);
    else assert.deepStrictEqual(record[column], value, column);
  }
  assert.strictEqual(record.patientId, row.id);
  const document = await one(`select * from patient_documents where "medicalDataId" = '${record.id}'`);
  assert.strictEqual(document.filePath, `signatures/medical/${record.id}.png`);
  assert.strictEqual(await count("patients"), 1);

  // --- medical form first creates the patient; no intake row
  await medical.processMedicalFormSubmission(intake({ ...answers, firstName: "Ana", lastName: "Petrović" }));
  assert.strictEqual(await count("patients"), 2);
  assert.strictEqual(await count("patient_intake"), 1);
  assert.strictEqual((await search("petrovic", "ana")).status, "found");

  // --- all or nothing
  await assert.rejects(db.saveIntake({ p_submission_id: id(), p_patient: { ...adult, firstName: "New" }, p_intake: { isHipaaConsent: true, isTermsAccepted: false }, p_document: {} }));
  assert.strictEqual(await count("patients"), 2);

  // --- deactivated duplicates are ignored; two active ones go to reception
  const columns = (await pg.query<{ c: string }>(`select string_agg(quote_ident(column_name), ',') c from information_schema.columns
    where table_schema = 'public' and table_name = 'patients' and column_name not in ('id', 'isActive', 'searchName')`)).rows[0].c;
  await pg.exec(`insert into patients (id, "isActive", ${columns}) select 'twin', false, ${columns} from patients where "firstName" = 'Ana'`);
  assert.strictEqual((await search("ana", "petrovic")).status, "found");
  await pg.exec(`update patients set "isActive" = true where id = 'twin'`);
  const twins = await search("ana", "petrovic");
  assert.strictEqual(twins.status, "ambiguous");
  assert(!twins.patient);
  const before = await count("patient_medical_data");
  await assert.rejects(medical.processMedicalFormSubmission(intake({ ...answers, firstName: "Ana", lastName: "Petrović" })), (e: any) => e.status === 409);
  assert.strictEqual(await count("patient_medical_data"), before);

  // --- attempt limit per address; successful searches do not count
  await pg.exec(`delete from patient_lookup_attempts`);
  for (let i = 0; i < 25; i++) await search("djordje", "colic", "1990-05-05", "3.3.3.3");
  for (let i = 0; i < 20; i++) assert.strictEqual((await search("no", "body", "1990-05-05", "3.3.3.3")).status, "not_found");
  await assert.rejects(search("djordje", "colic", "1990-05-05", "3.3.3.3"), (e: any) => e.status === 429);
  assert.strictEqual((await search("djordje", "colic", "1990-05-05", "4.4.4.4")).status, "found");
  await pg.exec(`update patient_lookup_attempts set "createdAt" = now() - interval '16 minutes'`);
  assert.strictEqual((await search("djordje", "colic", "1990-05-05", "3.3.3.3")).status, "found");

  // --- only the backend may call the functions
  for (const signature of ["matching_patients(text,text,date)", "search_patient(text,text,text,date)", "save_patient(jsonb)", "save_intake(uuid,jsonb,jsonb,jsonb)", "save_medical(uuid,text,jsonb,jsonb,jsonb)"]) {
    for (const [role, allowed] of [["anon", false], ["authenticated", false], ["service_role", true]] as const) {
      assert.strictEqual((await one(`select has_function_privilege('${role}', 'public.${signature}', 'execute') p`)).p, allowed, `${role} ${signature}`);
    }
  }

  // --- the smoke test for the real database passes, leaves nothing behind
  const rows = (await count("patients")) + (await count("patient_medical_data")) + (await count("patient_audit_logs"));
  await assert.rejects(pg.exec(fs.readFileSync("migrations/2026-12-06-linking-smoke-test.sql", "utf8")), /SMOKE TEST PASSED/);
  assert.strictEqual((await count("patients")) + (await count("patient_medical_data")) + (await count("patient_audit_logs")), rows);

  // --- typed values reach the staff e-mail as text
  const html = EmailTemplate({ data: intake({ firstName: "<a href=x>", city: "<b>" }) });
  assert(!html.includes("<a href=x>") && !html.includes("<b>") && html.includes("&#60;a href=x&#62;"));

  const minor = EmailTemplate({ data: intake({ dateOfBirth: "2020-01-01", contactPersonName: "O'Neil", contactPersonRelationship: "parent" }) });
  assert(minor.includes("Signed by O&#39;Neil") && !minor.includes("&#38;"), "escaped once");

  // --- over HTTP: what the forms receive
  process.env.CLINIC_ALLOWED_IPS = "127.0.0.1";
  const app = express();
  app.use(express.json());
  app.use("/api", setupEmailRoutes(new EmailController({ sendMedicalFormEmail: (f: any) => medical.processMedicalFormSubmission(f) } as any, patients)));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const post = (path: string, body: object) =>
    new Promise<{ status?: number; body: any; cache?: string }>((resolve) => {
      const req = request({ host: "127.0.0.1", port: (server.address() as AddressInfo).port, method: "POST", path, headers: { "Content-Type": "application/json" } }, (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data), cache: res.headers["cache-control"] }));
      });
      req.end(JSON.stringify(body));
    });
  const ok = await post("/api/patient-search", { firstName: "djordje", lastName: "colic", dateOfBirth: "1990-05-05" });
  assert.deepStrictEqual([ok.status, ok.body.status, ok.cache], [200, "found", "no-store"]);
  const invalid = await post("/api/patient-search", {});
  assert.deepStrictEqual([invalid.status, invalid.body.fields], [400, ["firstName", "lastName", "dateOfBirth"]]);
  const reception = await post("/api/send-medical-form", { formData: intake({ ...answers, firstName: "Ana", lastName: "Petrović" }) });
  assert.deepStrictEqual([reception.status, reception.body.status], [409, "ambiguous"]);
  storageDown = true;
  const down = await post("/api/send-medical-form", { formData: intake(answers) });
  assert.strictEqual(down.status, 500);
  assert(!JSON.stringify(down.body).includes("storage down"));
  server.close();

  console.log("linking checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
