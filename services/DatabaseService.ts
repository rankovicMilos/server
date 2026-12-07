import { SupabaseClient } from "@supabase/supabase-js";
import { Database, Json } from "../types/supabase";
import { FormError } from "../lib/patientForm";
import { createSupabaseClient } from "./supabaseClient";

interface HealthCheckResult {
  status: "healthy" | "unhealthy";
  timestamp: string;
  error?: string;
}

export default class DatabaseService {
  constructor(
    private readonly supabase: SupabaseClient<Database> = createSupabaseClient(),
  ) {}

  // Verify connectivity (called once per warm serverless instance)
  async initialize(): Promise<void> {
    const { error } = await this.supabase
      .from("patients")
      .select("id", { count: "exact", head: true });

    if (error) {
      console.error("❌ Database connection failed:", error);
      throw error;
    }
  }

  // No persistent connection to tear down with the HTTP-based client
  async close(): Promise<void> {}

  // Health check
  async healthCheck(): Promise<HealthCheckResult> {
    const { error } = await this.supabase
      .from("patients")
      .select("id", { count: "exact", head: true });

    if (error) {
      console.error("Database health check failed:", error);
      return {
        status: "unhealthy",
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
    return { status: "healthy", timestamp: new Date().toISOString() };
  }

  // Patients are found and saved by database functions (migrations/2026-12-06-linking-functions.sql),
  // so that a patient and their form are written together or not at all.
  async searchPatient(
    ip: string,
    identity: { firstName: string; lastName: string; dateOfBirth: string },
  ) {
    const { data, error } = await this.supabase.rpc("search_patient", {
      p_ip: ip,
      p_first: identity.firstName,
      p_last: identity.lastName,
      p_dob: identity.dateOfBirth,
    });
    if (error) throw error;
    return data as { status: "found" | "not_found" | "ambiguous" | "limited"; patient?: Json };
  }

  async saveIntake(args: Database["public"]["Functions"]["save_intake"]["Args"]) {
    return this.saved(await this.supabase.rpc("save_intake", args));
  }

  async saveMedical(args: Database["public"]["Functions"]["save_medical"]["Args"]) {
    return this.saved(await this.supabase.rpc("save_medical", args));
  }

  private saved({ data, error }: { data: Json; error: { message: string } | null }) {
    if (error?.message.includes("ambiguous_patient")) {
      throw new FormError(409, {
        status: "ambiguous",
        message: "Please go to the reception.",
      });
    }
    if (error?.message.includes("submission_reused")) {
      throw new FormError(409, {
        status: "resubmit",
        message: "Please reload the form and send it again.",
      });
    }
    if (error) throw error;
    return data as { patientId: string; duplicate: boolean };
  }

  async uploadToBucket(
    filePath: string,
    fileContent: Buffer,
    contentType: string,
  ): Promise<void> {
    const bucketName = process.env.STORAGE_BUCKET_NAME || "signatures";
    const { error } = await this.supabase.storage
      .from(bucketName)
      .upload(filePath, fileContent, { contentType, upsert: true });

    if (error) {
      console.error("Error uploading file to storage bucket:", error);
      throw error;
    }
  }
}
