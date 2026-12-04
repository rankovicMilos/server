import { BlockList, isIPv6 } from "net";

/** `allowList` is comma-separated IPs or CIDR ranges. Empty or missing denies everyone. */
export function isAllowedIp(ip: string | undefined, allowList = ""): boolean {
  if (!ip) return false;
  const list = new BlockList(); // used as an allow list
  for (const entry of allowList.split(",").map((e) => e.trim())) {
    if (!entry) continue;
    const [address, prefix] = entry.split("/");
    const type = isIPv6(address) ? "ipv6" : "ipv4";
    if (prefix === undefined) list.addAddress(address, type);
    else if (Number(prefix) > 0) list.addSubnet(address, Number(prefix), type);
  }
  return list.check(ip, isIPv6(ip) ? "ipv6" : "ipv4");
}
