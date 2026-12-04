// Run: npx ts-node lib/ipAllowlist.check.ts
import assert from "assert";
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
console.log("ip allow list checks passed");
