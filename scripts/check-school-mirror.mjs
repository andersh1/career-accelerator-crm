// The CRM writes the partner record and the LMS renders it. These files must be
// byte-identical in both repos or the page quietly renders something the CRM
// never checked. Run before committing a change to either.
import { readFileSync } from "node:fs";
const LMS = new URL("../../Career Accelerator LMS/", import.meta.url);
let bad = 0;
for (const f of ["src/lib/school.ts", "src/lib/school-preview.ts"]) {
  const same = readFileSync(new URL(`../${f}`, import.meta.url), "utf8") === readFileSync(new URL(f, LMS), "utf8");
  console.log(`${same ? "same  " : "DIFFER"}  ${f}`);
  if (!same) bad++;
}
process.exit(bad ? 1 : 0);
