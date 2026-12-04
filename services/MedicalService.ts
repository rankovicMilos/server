import { randomUUID } from "crypto";
import DatabaseService from "./DatabaseService";
import {
  invalid,
  readPatient,
  readSignature,
  readSubmissionId,
} from "../lib/patientForm";

function toListString(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "string") return value;
  return "";
}

/** Maps the medical form's question ids (`formSchema.ts` in the frontend) to the health columns. */
export function toMedicalData(formData: any) {
  // "yes"/"no" rather than "", so that an empty column only ever means "never saved".
  const anesthesia =
    typeof formData.anesthesia === "string" && formData.anesthesia
      ? `yes - ${formData.anesthesia}`
      : formData.anesthesia
        ? "yes"
        : "no";

  return {
    epilepsy: !!formData.epilepsy,
    jaundice: !!formData.jaundice,
    hypertension: !!formData.hypertension,
    pastIllnesses: toListString(formData.pastIllnesses),
    chronicDiseases: toListString(formData.chronicDiseases),
    implants: toListString(formData.implants),
    infectionHistory: [formData.stds, formData.viralInfections]
      .map(toListString)
      .filter(Boolean)
      .join(", "),
    bleedsLongerAfterCuts: formData.prolongedBleeding ? "yes" : "no",
    bleedingDisorders: toListString(formData.bleedingDisorders),
    hypercoagulableState: !!formData.excessiveClotting,
    bronchialAsthma: !!formData.asthma,
    tuberculosisHistory: toListString(formData.tuberculosis),
    pepticUlcerSites: toListString(formData.ulcer),
    allergies: toListString(formData.allergies),
    anesthesia,
    otherDiseases: formData.otherDiseases || "",
    currentMedications: formData.medications || "",
    surgeriesHistory: formData.surgeries || "",
    cigarettesPerDay: Number(formData.cigarettes) || 0,
    drinksAlcoholDaily: !!formData.alcohol,
    usesDrugs: !!formData.drugs,
    consentAcceptedAt: formData.consentAccepted
      ? new Date().toISOString()
      : null,
  };
}

export default class MedicalService {
  constructor(private readonly db: DatabaseService) {}

  // Each submission is a new medical record, linked to the matched or newly created patient.
  async processMedicalFormSubmission(formData: any) {
    const patient = readPatient(formData);
    const submissionId = readSubmissionId(formData);
    if (formData.consentAccepted !== true) invalid(["consentAccepted"]);
    // otherwise an unreadable number would be stored as 0, which reads as "does not smoke"
    if (!/^\d{0,3}$/.test(String(formData.cigarettes ?? ""))) invalid(["cigarettes"]);
    const { buffer, contentType } = readSignature(formData);
    const record = toMedicalData(formData);

    // Signature first: if this fails nothing is saved, and the patient can resubmit.
    // shortcut: a failed or repeated save leaves an unused file in the bucket.
    const id = randomUUID();
    const fileName = `${id}.png`;
    const filePath = `signatures/medical/${fileName}`; // the dashboard looks here
    await this.db.uploadToBucket(filePath, buffer, contentType);

    return this.db.saveMedical({
      p_submission_id: submissionId,
      p_record_id: id,
      p_patient: patient,
      p_record: record,
      p_document: { fileName, filePath, fileType: contentType, fileSize: buffer.length },
    });
  }
}
