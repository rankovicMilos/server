import { Request, RequestHandler } from "express";
import { BlockList, isIPv6 } from "net";

/** `allowList` is IPs or CIDR ranges, separated by commas. Empty or missing denies everyone. */
export function isAllowedIp(ip: string | undefined, allowList = ""): boolean {
  if (!ip) return false;
  const list = new BlockList(); // used as an allow list
  for (const entry of allowList.replace(/["']/g, "").split(/[\s,;]+/)) {
    if (!entry) continue;
    const [address, prefix] = entry.split("/");
    const type = isIPv6(address) ? "ipv6" : "ipv4";
    try {
      if (prefix === undefined) list.addAddress(address, type);
      else if (Number(prefix) > 0) list.addSubnet(address, Number(prefix), type);
    } catch {
      // One typo must not take every other address down with it.
      console.warn("Ignoring an invalid CLINIC_ALLOWED_IPS entry");
    }
  }
  return list.check(ip, isIPv6(ip) ? "ipv6" : "ipv4");
}

// Vercel overwrites x-real-ip, so clients cannot spoof it there. Elsewhere trust only the socket.
export const clientIp = (req: Request): string =>
  (process.env.VERCEL ? req.get("x-real-ip") : req.socket.remoteAddress) || "unknown";

/** Attach to the route itself, so it runs whenever the route's handler would. */
export const clinicOnly: RequestHandler = (req, res, next) => {
  const ip = clientIp(req);
  if (isAllowedIp(ip, process.env.CLINIC_ALLOWED_IPS)) return next();
  console.warn(`Blocked ${req.originalUrl} from ${ip}`);
  res.status(403).json({ success: false, message: "Forbidden" });
};
