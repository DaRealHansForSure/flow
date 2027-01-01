// Checks that the repository carries the fork's own version: the four release package files must
// name the newest released version in CHANGELOG.md. A T3 Code merge overwrites them with T3's
// number, and a release that renames [Unreleased] must bump them in the same commit.
// Usage: node scripts/fork/check-fork-version.mjs [repository root]
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

// The files the release workflows stamp with the version of a build.
const RELEASE_PACKAGE_FILES = [
  "apps/server/package.json",
  "apps/desktop/package.json",
  "apps/web/package.json",
  "packages/contracts/package.json",
];
const RELEASED_HEADING = /^## \[(\d+\.\d+\.\d+)\]/;

const root = process.argv[2] ?? ".";

/** The newest released version: the first dated heading, which follows [Unreleased]. */
function newestReleasedVersion() {
  const changelog = NodeFS.readFileSync(NodePath.join(root, "CHANGELOG.md"), "utf8");
  for (const line of changelog.split("\n")) {
    const version = RELEASED_HEADING.exec(line)?.[1];
    if (version !== undefined) {
      return version;
    }
  }
  throw Error("CHANGELOG.md has no released version heading like `## [X.Y.Z]`.");
}

const released = newestReleasedVersion();
const mismatches = [];
for (const file of RELEASE_PACKAGE_FILES) {
  const { version } = JSON.parse(NodeFS.readFileSync(NodePath.join(root, file), "utf8"));
  if (version !== released) {
    mismatches.push(`${file} says ${version}`);
  }
}

if (mismatches.length > 0) {
  process.stderr.write(
    `The fork's version is ${released} (CHANGELOG.md), but:\n` +
      mismatches.map((mismatch) => `  ${mismatch}\n`).join("") +
      `Run: node scripts/update-release-package-versions.ts ${released}\n`,
  );
  process.exit(1);
}
process.stdout.write(`Package versions match the fork's version ${released}.\n`);
