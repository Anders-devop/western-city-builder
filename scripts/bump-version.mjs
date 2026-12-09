// Bumps the patch version on every push to dev and sets the title-screen note
// from the commit that was just pushed. Run by .github/workflows/pages-dev.yml.
// Skips commits that are themselves version bumps, so it cannot loop.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const subject = execSync("git log -1 --format=%s").toString().trim();
if (subject.startsWith("Bump version")) {
  console.log("Version bump commit, nothing to do.");
  process.exit(0);
}

const versionFile = "src/version.ts";
const src = readFileSync(versionFile, "utf8");
const current = src.match(/APP_VERSION = "(\d+)\.(\d+)\.(\d+)"/);
if (!current) throw new Error("APP_VERSION not found in " + versionFile);
const next = `${current[1]}.${current[2]}.${Number(current[3]) + 1}`;

// Use the PR title without the trailing "(#123)" that squash merges add.
// Plain merge commits ("Merge pull request #N from branch") have no useful title.
const isMerge = /^Merge (pull request|branch)/.test(subject);
const note = isMerge
  ? "Latest dev changes"
  : subject.replace(/\s*\(#\d+\)$/, "").replace(/["\\]/g, "").slice(0, 80);

writeFileSync(
  versionFile,
  `/** Ship version — bumped automatically on every push to dev. */\n` +
    `export const APP_VERSION = "${next}";\n\n` +
    `/** One short line on the title screen: what this version contains. */\n` +
    `export const APP_VERSION_NOTES =\n  "${note}";\n`,
);

for (const file of ["package.json", "package-lock.json"]) {
  const json = JSON.parse(readFileSync(file, "utf8"));
  json.version = next;
  if (file === "package-lock.json" && json.packages?.[""]) json.packages[""].version = next;
  writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
}
console.log(`Bumped ${current[0]} -> ${next}: ${note}`);
