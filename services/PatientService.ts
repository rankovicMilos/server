import { randomUUID } from "crypto";
import { EmailFormData } from "../models/EmailFormData";
import DatabaseService from "./DatabaseService";
import {
  FormError,
  readIdentity,
  readPatient,
  readSignature,
  readSubmissionId,
} from "../lib/patientForm";

export default class PatientService {
  constructor(private readonly db: DatabaseService) {}

  /** One patient's basic details, or only a status. */
  async search(ip: string, input: unknown) {
    const result = await this.db.searchPatient(ip, readIdentity(input));
    if (result.status === "limited") {
      throw new FormError(429, {
        status: "limited",
        message: "Too many searches. Please go to the reception.",
      });
    }
    return result;
  }

  async processPatientRegistration(formData: EmailFormData) {
    const patient = readPatient(formData);
    const submissionId = readSubmissionId(formData);
    const { buffer, contentType } = readSignature(formData);

    // Signature first: if this fails nothing is saved, and the patient can resubmit.
    // shortcut: a failed or repeated save leaves an unused file in the bucket.
    const fileName = `${randomUUID()}.png`;
    const filePath = `signatures/intake/${fileName}`;
    await this.db.uploadToBucket(filePath, buffer, contentType);

    return this.db.saveIntake({
      p_submission_id: submissionId,
      p_patient: patient,
      p_intake: {
        gender: formData.gender || null,
        referralChannel: formData.hearAboutUs || "",
        referralChannelDetails: formData.referralDetails || "",
        isHipaaConsent: formData.hipaaConsent === true,
        isTermsAccepted: formData.treatmentConsent === true,
      },
      p_document: { fileName, filePath, fileType: contentType, fileSize: buffer.length },
    });
  }
}
