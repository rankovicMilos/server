/** The shared first step of both forms, validated here because the browser cannot be trusted. */

export class FormError extends Error {
  constructor(
    readonly status: number,
    readonly body: { message: string; status?: string; fields?: string[] },
  ) {
    super(body.message);
  }
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const MAX_LENGTH = 200;

/** "YYYY-MM-DD", a real calendar day, not in the future. */
function isDateOfBirth(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().startsWith(value) &&
    date.getUTCFullYear() >= 1900 &&
    // a day of slack, since the server clock is UTC
    date.getTime() <= Date.now() + 86_400_000
  );
}

export function isMinor(dateOfBirth: string, today = new Date()) {
  const [y, m, d] = dateOfBirth.split("-").map(Number);
  return today < new Date(y + 18, m - 1, d);
}

export function readIdentity(input: any) {
  const identity = {
    firstName: text(input?.firstName),
    lastName: text(input?.lastName),
    dateOfBirth: text(input?.dateOfBirth),
  };
  const bad = (["firstName", "lastName"] as const).filter(
    (key) => !identity[key] || identity[key].length > MAX_LENGTH,
  ) as string[];
  if (!isDateOfBirth(identity.dateOfBirth)) bad.push("dateOfBirth");
  if (bad.length) invalid(bad);
  return identity;
}

export function readPatient(input: any) {
  const identity = readIdentity(input);
  const wrongType: string[] = [];
  // a value of the wrong type must not quietly become an empty one
  const optional = (key: string) => {
    if (input?.[key] != null && typeof input[key] !== "string") wrongType.push(key);
    return text(input?.[key]);
  };
  const patient = {
    ...identity,
    email: optional("email"),
    phone: optional("phone"),
    address: optional("address"),
    city: optional("city"),
    country: optional("country"),
    zipCode: optional("zipCode"),
    emergencyContactName: optional("emergencyContactName"),
    emergencyContactPhone: optional("emergencyContactPhone"),
    emergencyContactRelationship: optional("emergencyContactRelationship"),
    contactPersonName: optional("contactPersonName"),
    contactPersonRelationship: optional("contactPersonRelationship"),
    contactPersonPhone: optional("contactPersonPhone"),
    contactPersonEmail: optional("contactPersonEmail"),
    removeContactPerson: input?.removeContactPerson === true,
  };

  const contactFields = [
    "contactPersonName",
    "contactPersonRelationship",
    "contactPersonPhone",
    "contactPersonEmail",
  ] as const;
  // Under 18 a guardian is required. An adult may name a contact person instead of own phone and e-mail.
  const needsContact =
    isMinor(patient.dateOfBirth) || contactFields.some((key) => patient[key]);
  const required = [
    "address",
    "city",
    "emergencyContactName",
    "emergencyContactPhone",
    "emergencyContactRelationship",
    ...(needsContact ? contactFields : (["phone", "email"] as const)),
  ] as const;

  const bad = new Set<string>([...wrongType, ...required.filter((key) => !patient[key])]);
  for (const [key, value] of Object.entries(patient)) {
    if (typeof value === "string" && value.length > MAX_LENGTH) bad.add(key);
  }
  for (const key of ["email", "contactPersonEmail"] as const) {
    if (patient[key] && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(patient[key])) bad.add(key);
  }
  if (bad.size) invalid([...bad]);
  return patient;
}

/** One id per filled-in form, so a double tap or a retry saves once. */
export function readSubmissionId(input: any): string {
  const id = text(input?.submissionId);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    invalid(["submissionId"]);
  }
  return id;
}

/** The intake-only answers, held to the same requirements as the intake form. */
export function readIntake(input: any) {
  const gender = text(input?.gender);
  const referralChannel = text(input?.hearAboutUs);
  const referralChannelDetails = text(input?.referralDetails);
  const bad: string[] = [];
  if (!gender || gender.length > MAX_LENGTH) bad.push("gender");
  if (!referralChannel || referralChannel.length > MAX_LENGTH) bad.push("hearAboutUs");
  if (
    (input?.referralDetails != null && typeof input.referralDetails !== "string") ||
    referralChannelDetails.length > 1000
  ) {
    bad.push("referralDetails");
  }
  if (input?.hipaaConsent !== true) bad.push("hipaaConsent");
  if (bad.length) invalid(bad);
  return {
    gender,
    referralChannel,
    referralChannelDetails,
    isHipaaConsent: true,
    isTermsAccepted: input.treatmentConsent === true, // the current form has no such checkbox
  };
}

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function readSignature(input: any) {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/.exec(text(input?.signature));
  const buffer = Buffer.from(match?.[1] ?? "", "base64");
  if (!buffer.subarray(0, PNG_HEADER.length).equals(PNG_HEADER)) invalid(["signature"]);
  return { buffer, contentType: "image/png" };
}

export function invalid(fields: string[]): never {
  throw new FormError(400, {
    message: "Some required details are missing or not valid.",
    fields,
  });
}
