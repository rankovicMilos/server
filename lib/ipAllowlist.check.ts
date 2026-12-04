// Run: npx tsx lib/ipAllowlist.check.ts
import assert from "assert";
import express from "express";
import { request } from "http";
import { AddressInfo } from "net";
import setupEmailRoutes from "../routes/emailRoutes";
import { isAllowedIp } from "./ipAllowlist";

const list = "203.0.113.7, 198.51.100.0/24, 2001:db8::/32";
assert(isAllowedIp("203.0.113.7", list));
assert(isAllowedIp("::ffff:203.0.113.7", list));
assert(isAllowedIp("198.51.100.200", list));
assert(isAllowedIp("2001:db8::1", list));
assert(!isAllowedIp("203.0.113.8", list));
assert(!isAllowedIp("203.0.113.7", ""));
assert(!isAllowedIp("203.0.113.7", "0.0.0.0/0"));
assert(!isAllowedIp(undefined, list));
assert(!isAllowedIp("garbage", list));
// Common typos in the environment variable
assert(isAllowedIp("203.0.113.7", "203.0.113.7;198.51.100.1"));
assert(isAllowedIp("203.0.113.7", '"203.0.113.7"'));
assert(isAllowedIp("203.0.113.7", "oops, 198.51.100.0/33, 203.0.113.7"));
assert(!isAllowedIp("203.0.113.8", "oops"));

// The guarded route must stay guarded for every spelling of its path that reaches it.
const app = express();
app.use(express.json());
const reached = (_req: unknown, res: express.Response) => res.json({ reached: true });
app.use("/api", setupEmailRoutes({ sendMedicalForm: reached, sendPatientQuestionnaire: reached, searchPatient: reached, healthCheck: reached } as any));
process.env.CLINIC_ALLOWED_IPS = "203.0.113.7";
const server = app.listen(0, "127.0.0.1", async () => {
  const { port } = server.address() as AddressInfo;
  for (const path of [
    "/api/send-medical-form",
    "/api/patient-search",
    "/api/send-patient-questionnaire",
    "/api//send-patient-questionnaire",
    "/API/Send-Patient-Questionnaire/",
  ]) {
    const status = await new Promise((resolve) =>
      request({ host: "127.0.0.1", port, method: "POST", path }, (res) => resolve(res.resume().statusCode)).end(),
    );
    assert.strictEqual(status, 403, path);
  }
  server.close();
  console.log("ip allow list checks passed");
});
