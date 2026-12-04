export interface EmailFormData {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  zipCode: string;
  contactPersonName?: string;
  contactPersonRelationship?: string;
  contactPersonPhone?: string;
  contactPersonEmail?: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelationship: string;
  hearAboutUs: string;
  referralDetails?: string;
  hipaaConsent: boolean;
  treatmentConsent: boolean;
  signature: string; // PNG data URL
  submissionId: string; // one UUID per filled-in form
  removeContactPerson?: boolean;
}
