export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      patient_audit_logs: {
        Row: {
          action: string
          description: string | null
          id: string
          ipAddress: string | null
          newValues: Json | null
          oldValues: Json | null
          patientId: string
          recordId: string | null
          tableName: string
          timestamp: string
          userAgent: string | null
          userId: string | null
          userName: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          description?: string | null
          id: string
          ipAddress?: string | null
          newValues?: Json | null
          oldValues?: Json | null
          patientId: string
          recordId?: string | null
          tableName: string
          timestamp?: string
          userAgent?: string | null
          userId?: string | null
          userName?: string | null
        }
        Update: {
          action?: string
          description?: string | null
          id?: string
          ipAddress?: string | null
          newValues?: Json | null
          oldValues?: Json | null
          patientId?: string
          recordId?: string | null
          tableName?: string
          timestamp?: string
          userAgent?: string | null
          userId?: string | null
          userName?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_audit_logs_patientId_fkey"
            columns: ["patientId"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_documents: {
        Row: {
          accessLevel: string
          description: string | null
          documentType: string
          fileName: string
          filePath: string
          fileSize: number
          fileType: string
          id: string
          isEncrypted: boolean
          medicalDataId: string | null
          originalName: string
          patientId: string
          uploadedAt: string
          uploadedBy: string | null
        }
        ComputedFields: never
        Insert: {
          accessLevel?: string
          description?: string | null
          documentType: string
          fileName: string
          filePath: string
          fileSize: number
          fileType: string
          id: string
          isEncrypted?: boolean
          medicalDataId?: string | null
          originalName: string
          patientId: string
          uploadedAt?: string
          uploadedBy?: string | null
        }
        Update: {
          accessLevel?: string
          description?: string | null
          documentType?: string
          fileName?: string
          filePath?: string
          fileSize?: number
          fileType?: string
          id?: string
          isEncrypted?: boolean
          medicalDataId?: string | null
          originalName?: string
          patientId?: string
          uploadedAt?: string
          uploadedBy?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_documents_medicalDataId_fkey"
            columns: ["medicalDataId"]
            isOneToOne: false
            referencedRelation: "patient_medical_data"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_documents_patientId_fkey"
            columns: ["patientId"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_intake: {
        Row: {
          createdAt: string
          gender: string | null
          id: string
          isHipaaConsent: boolean
          isTermsAccepted: boolean
          patientId: string
          referralChannel: string
          referralChannelDetails: string
          submissionId: string | null
          updatedAt: string
        }
        ComputedFields: never
        Insert: {
          createdAt?: string
          gender?: string | null
          id: string
          isHipaaConsent: boolean
          isTermsAccepted: boolean
          patientId: string
          referralChannel?: string
          referralChannelDetails?: string
          submissionId?: string | null
          updatedAt?: string
        }
        Update: {
          createdAt?: string
          gender?: string | null
          id?: string
          isHipaaConsent?: boolean
          isTermsAccepted?: boolean
          patientId?: string
          referralChannel?: string
          referralChannelDetails?: string
          submissionId?: string | null
          updatedAt?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_intake_patientId_fkey"
            columns: ["patientId"]
            isOneToOne: true
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_lookup_attempts: {
        Row: {
          createdAt: string
          id: number
          ip: string
        }
        ComputedFields: never
        Insert: {
          createdAt?: string
          id?: never
          ip: string
        }
        Update: {
          createdAt?: string
          id?: never
          ip?: string
        }
        Relationships: []
      }
      patient_medical_data: {
        Row: {
          bleedingDisorders: string
          allergies: string | null
          anesthesia: string | null
          bleedsLongerAfterCuts: string
          bronchialAsthma: boolean
          chronicDiseases: string
          cigarettesPerDay: number
          consentAcceptedAt: string | null
          createdAt: string
          currentMedications: string
          dateOfBirth: string | null
          drinksAlcoholDaily: boolean
          email: string | null
          epilepsy: boolean
          firstName: string | null
          hypercoagulableState: boolean
          hypertension: boolean
          id: string
          implants: string
          infectionHistory: string
          jaundice: boolean
          lastName: string | null
          otherDiseases: string
          pastIllnesses: string
          patientId: string | null
          pepticUlcerSites: string
          phone: string | null
          submissionId: string | null
          surgeriesHistory: string
          tuberculosisHistory: string
          updatedAt: string
          usesDrugs: boolean
        }
        ComputedFields: never
        Insert: {
          bleedingDisorders?: string
          allergies?: string | null
          anesthesia?: string | null
          bleedsLongerAfterCuts?: string
          bronchialAsthma?: boolean
          chronicDiseases?: string
          cigarettesPerDay?: number
          consentAcceptedAt?: string | null
          createdAt?: string
          currentMedications?: string
          dateOfBirth?: string | null
          drinksAlcoholDaily?: boolean
          email?: string | null
          epilepsy?: boolean
          firstName?: string | null
          hypercoagulableState?: boolean
          hypertension?: boolean
          id: string
          implants?: string
          infectionHistory?: string
          jaundice?: boolean
          lastName?: string | null
          otherDiseases?: string
          pastIllnesses?: string
          patientId?: string | null
          pepticUlcerSites?: string
          phone?: string | null
          submissionId?: string | null
          surgeriesHistory?: string
          tuberculosisHistory?: string
          updatedAt: string
          usesDrugs?: boolean
        }
        Update: {
          bleedingDisorders?: string
          allergies?: string | null
          anesthesia?: string | null
          bleedsLongerAfterCuts?: string
          bronchialAsthma?: boolean
          chronicDiseases?: string
          cigarettesPerDay?: number
          consentAcceptedAt?: string | null
          createdAt?: string
          currentMedications?: string
          dateOfBirth?: string | null
          drinksAlcoholDaily?: boolean
          email?: string | null
          epilepsy?: boolean
          firstName?: string | null
          hypercoagulableState?: boolean
          hypertension?: boolean
          id?: string
          implants?: string
          infectionHistory?: string
          jaundice?: boolean
          lastName?: string | null
          otherDiseases?: string
          pastIllnesses?: string
          patientId?: string | null
          pepticUlcerSites?: string
          phone?: string | null
          submissionId?: string | null
          surgeriesHistory?: string
          tuberculosisHistory?: string
          updatedAt?: string
          usesDrugs?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "patient_medical_data_patientId_fkey"
            columns: ["patientId"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          city: string
          contactPersonEmail: string | null
          contactPersonName: string | null
          contactPersonPhone: string | null
          contactPersonRelationship: string | null
          country: string
          createdAt: string
          dateOfBirth: string | null
          email: string | null
          emergencyContactName: string
          emergencyContactPhone: string
          emergencyContactRelationship: string
          firstName: string
          gender: string | null
          id: string
          isActive: boolean
          isHipaaConsent: boolean | null
          isTermsAccepted: boolean | null
          lastName: string
          phone: string | null
          referralChannel: string | null
          referralChannelDetails: string | null
          searchName: string | null
          streetAddress: string
          updatedAt: string
          zipCode: string
        }
        ComputedFields: never
        Insert: {
          city: string
          contactPersonEmail?: string | null
          contactPersonName?: string | null
          contactPersonPhone?: string | null
          contactPersonRelationship?: string | null
          country: string
          createdAt?: string
          dateOfBirth?: string | null
          email?: string | null
          emergencyContactName: string
          emergencyContactPhone: string
          emergencyContactRelationship: string
          firstName: string
          gender?: string | null
          id: string
          isActive?: boolean
          isHipaaConsent?: boolean | null
          isTermsAccepted?: boolean | null
          lastName: string
          phone?: string | null
          referralChannel?: string | null
          referralChannelDetails?: string | null
          searchName?: never
          streetAddress: string
          updatedAt: string
          zipCode: string
        }
        Update: {
          city?: string
          contactPersonEmail?: string | null
          contactPersonName?: string | null
          contactPersonPhone?: string | null
          contactPersonRelationship?: string | null
          country?: string
          createdAt?: string
          dateOfBirth?: string | null
          email?: string | null
          emergencyContactName?: string
          emergencyContactPhone?: string
          emergencyContactRelationship?: string
          firstName?: string
          gender?: string | null
          id?: string
          isActive?: boolean
          isHipaaConsent?: boolean | null
          isTermsAccepted?: boolean | null
          lastName?: string
          phone?: string | null
          referralChannel?: string | null
          referralChannelDetails?: string | null
          searchName?: never
          streetAddress?: string
          updatedAt?: string
          zipCode?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      name_key: { Args: { value: string }; Returns: string }
      search_patient: {
        Args: { p_ip: string; p_first: string; p_last: string; p_dob: string }
        Returns: Json
      }
      save_intake: {
        Args: { p_submission_id: string; p_patient: Json; p_intake: Json; p_document: Json }
        Returns: Json
      }
      save_medical: {
        Args: { p_submission_id: string; p_record_id: string; p_patient: Json; p_record: Json; p_document: Json }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
