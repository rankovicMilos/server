// Run: npx tsx services/MedicalService.check.ts
import assert from "assert";
import MedicalService, { toMedicalData } from "./MedicalService";

// Keys are the question ids the medical form sends.
const filled = toMedicalData({
  prolongedBleeding: true,
  excessiveClotting: true,
  tuberculosis: ["lungTB"],
  ulcer: ["stomachUlcer", "duodenalUlcer"],
  stds: ["hiv", "hepatitisB"],
  viralInfections: ["herpesZoster"],
  allergies: ["medications - penicillin", "food"],
  anesthesia: "fainted",
  asthma: true,
  otherDiseases: "migraine",
  consentAccepted: true,
});
assert.strictEqual(filled.bleedsLongerAfterCuts, "yes");
assert.strictEqual(filled.hypercoagulableState, true);
assert.strictEqual(filled.tuberculosisHistory, "lungTB");
assert.strictEqual(filled.pepticUlcerSites, "stomachUlcer, duodenalUlcer");
assert.strictEqual(filled.infectionHistory, "hiv, hepatitisB, herpesZoster");
assert.strictEqual(filled.allergies, "medications - penicillin, food");
assert.strictEqual(filled.anesthesia, "yes - fainted");
assert.strictEqual(filled.bronchialAsthma, true);
assert.strictEqual(filled.otherDiseases, "migraine");
assert(filled.consentAcceptedAt);

// An untouched checkbox group arrives as false.
const empty = toMedicalData({ allergies: false, stds: false, anesthesia: false });
assert.strictEqual(empty.allergies, "");
assert.strictEqual(empty.infectionHistory, "");
assert.strictEqual(empty.anesthesia, "no");
assert.strictEqual(empty.bleedsLongerAfterCuts, "no");
assert.strictEqual(toMedicalData({ anesthesia: true }).anesthesia, "yes");
// A failed signature upload must fail the submission before anything is saved.
async function checkSaving() {
  const saved: any[] = [];
  const paths: string[] = [];
  let storageDown = true;
  const service = new MedicalService({
    uploadToBucket: async (path: string) => {
      if (storageDown) throw new Error("storage down");
      paths.push(path);
    },
    createMedicalData: async (data: any) => (saved.push(data), data),
  } as any);
  const form = { signature: "data:image/png;base64,AAAA" };

  await assert.rejects(service.processMedicalFormSubmission(form));
  assert.strictEqual(saved.length, 0);

  storageDown = false;
  await assert.rejects(
    service.processMedicalFormSubmission({ ...form, dateOfBirth: "not a date" }),
  );
  assert.strictEqual(paths.length, 0);

  await service.processMedicalFormSubmission(form);
  assert.deepStrictEqual(paths, [`signatures/medical/${saved[0].id}.png`]);
  console.log("medical mapping and saving checks passed");
}
checkSaving();
