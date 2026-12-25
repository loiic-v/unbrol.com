// Turns Lighthouse reports into 1 anonymous drawer. Pass several runs of the
// same page: the run with the median total is used.
//
//   npx lighthouse https://example.com --output=json --output-path=run-1.json \
//     --only-categories=performance
//   node scripts/weigh.mjs --own=example-cdn.com run-1.json run-2.json run-3.json
//
// The output holds no address, file name or company name.
import { readFileSync } from "node:fs";
import { weigh } from "../src/drawer/weigh.ts";

const args = process.argv.slice(2);
const own = args.flatMap((arg) => (arg.startsWith("--own=") ? arg.slice(6).split(",") : []));
const runs = args
  .filter((arg) => !arg.startsWith("--"))
  .map((path) => {
    const report = JSON.parse(readFileSync(path, "utf8"));
    return { ...weigh(report, own), lighthouse: report.lighthouseVersion, date: report.fetchTime.slice(0, 10) };
  })
  .sort((a, b) => a.total - b.total);
if (!runs.length) throw new Error("Pass at least 1 Lighthouse report.");
const median = runs[(runs.length - 1) >> 1];
console.log(JSON.stringify({ ...median, totals: runs.map((run) => run.total) }));
