import { Request, Response } from "express";
import EmailService from "../services/EmailService";
import PatientService from "../services/PatientService";
import { FormError } from "../lib/patientForm";
import { clientIp } from "../lib/ipAllowlist";

/**
 * Email Controller
 * Handles HTTP requests related to email operations
 */
export default class EmailController {
  constructor(
    private readonly emailService: EmailService,
    private readonly patientService: PatientService,
  ) {}

  // A FormError carries what the form may show. Anything else stays in the log.
  private fail(res: Response, error: unknown, message: string): Response {
    if (error instanceof FormError) {
      return res.status(error.status).json({ success: false, ...error.body });
    }
    console.error(message, error);
    return res.status(500).json({ success: false, message });
  }

  async searchPatient(req: Request, res: Response): Promise<Response> {
    res.set("Cache-Control", "no-store");
    try {
      const result = await this.patientService.search(clientIp(req), req.body);
      return res.json({ success: true, ...result });
    } catch (error) {
      return this.fail(res, error, "The search did not work. Please try again.");
    }
  }

  /**
   * Handle sending dental form data via email
   * @param req - Express request object
   * @param res - Express response object
   */
  async sendMedicalForm(req: Request, res: Response): Promise<Response> {
    try {
      const { formData, lang } = req.body;

      if (!formData) {
        return res.status(400).json({
          success: false,
          message: "Form data is required",
        });
      }

      const result = await this.emailService.sendMedicalFormEmail(
        formData,
        lang
      );
      return res.json(result);
    } catch (error) {
      return this.fail(res, error, "The form could not be saved. Please tell the reception.");
    }
  }

  /**
   * Handle sending patient questionnaire data via email
   * @param req - Express request object
   * @param res - Express response object
   */
  async sendPatientQuestionnaire(
    req: Request,
    res: Response
  ): Promise<Response> {
    try {
      const { patientData, lang } = req.body;

      if (!patientData) {
        return res.status(400).json({
          success: false,
          message: "Patient data is required",
        });
      }

      const result = await this.emailService.sendPatientQuestionnaireEmail(
        patientData,
        lang
      );
      return res.json(result);
    } catch (error) {
      return this.fail(res, error, "The form could not be saved. Please tell the reception.");
    }
  }

  /**
   * Handle health check request
   * @param req - Express request object
   * @param res - Express response object
   */
  async healthCheck(req: Request, res: Response): Promise<Response> {
    try {
      const isConfigured = this.emailService.isConfigured();
      const isConnected = await this.emailService.verifyConnection();

      return res.json({
        success: true,
        message: "Email service is running",
        timestamp: new Date().toISOString(),
        configured: isConfigured,
        connected: isConnected,
      });
    } catch (error) {
      console.error("Error in healthCheck controller:", error);
      return res.status(500).json({
        success: false,
        message: "Health check failed",
        error: (error as Error).message,
      });
    }
  }
}
