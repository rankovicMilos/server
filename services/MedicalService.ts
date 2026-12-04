import { randomUUID } from "crypto";
import { Tables } from "../types/supabase";
import DatabaseService from "./DatabaseService";
import { decodeBase64DataUrl } from "../lib/utils";

type PatientMedicalData = Tables<"patient_medical_data">;

interface MedicalFormSubmissionResult {
  record: PatientMedicalData;
  isNewRecord: boolean;
}

function toListString(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "string") return value;
  return "";
}

/** Maps the medical form's question ids (`formSchema.ts` in the frontend) to table columns. */
export function toMedicalData(formData: any) {
  // "yes"/"no" rather than "", so that an empty column only ever means "never saved".
  const anesthesia =
    typeof formData.anesthesia === "string" && formData.anesthesia
      ? `yes - ${formData.anesthesia}`
      : formData.anesthesia
        ? "yes"
        : "no";

  return {
    firstName: formData.firstName || "",
    lastName: formData.lastName || "",
    dateOfBirth: formData.dateOfBirth
      ? new Date(formData.dateOfBirth).toISOString()
      : undefined,
    phone: formData.phone || "",
    email: (formData.email || undefined) as string | undefined,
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
  private readonly db: DatabaseService;

  constructor(databaseService: DatabaseService) {
    this.db = databaseService;
  }

  // Persist a medical questionnaire submission
  async processMedicalFormSubmission(
    formData: any,
  ): Promise<MedicalFormSubmissionResult> {
    const id = randomUUID();
    // Map first: input it cannot read must fail before anything is uploaded.
    const data = toMedicalData(formData);

    // Signature first, and let a failure through: nothing is saved yet, so the patient can resubmit.
    // shortcut: a failed insert leaves an unused file in the bucket.
    if (formData.signature) {
      const { buffer, contentType } = decodeBase64DataUrl(formData.signature);
      const extension = contentType.split("/")[1] || "png";
      // There is no `patients` row behind a medical-only submission, so no patient_documents record.
      await this.db.uploadToBucket(
        `signatures/medical/${id}.${extension}`,
        buffer,
        contentType,
      );
    }

    const record = await this.db.createMedicalData({ id, ...data });

    return { record, isNewRecord: true };
  }
}
