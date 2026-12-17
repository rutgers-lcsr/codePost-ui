#!/usr/bin/env node
// Copyright © 2026 Rutgers, the State University of New Jersey. All rights reserved except as defined by the Rutgers Non-Commercial License, included with this software.
//
// Set the UI version everywhere it is recorded and cut the changelogs' Unreleased sections.
//
// Usage: node scripts/bump-version.mjs VERSION [TITLE]
//
// - package.json and package-lock.json: "version" (what `npm version --no-git-tag-version` does)
// - CHANGELOG.md: everything under "## [Unreleased]" moves into "## [VERSION] — TITLE"
// - src/docs/content/changelog.md (in-app): the Versions line gains "→ VERSION (current)", and
//   "## Unreleased — <subtitle>" becomes "## vVERSION — <TITLE or subtitle>"
//
// Run by .github/workflows/release-branch.yml (also when codePost-api cuts a release).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER = /^\d+\.\d+\.\d+$/;
const UNRELEASED = '## [Unreleased]\n';
const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
// npm writes these files as 2-space JSON with a trailing newline, so this round-trips them exactly.
const writeJson = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');

export function readVersions(root = DEFAULT_ROOT) {
  const lock = readJson(join(root, 'package-lock.json'));
  return {
    'package.json': readJson(join(root, 'package.json')).version,
    'package-lock.json': lock.version,
    'package-lock.json packages[""]': lock.packages[''].version,
  };
}

export function bumpVersion(version, title = '', root = DEFAULT_ROOT) {
  if (!SEMVER.test(version)) throw new Error(`version must look like 1.2.3, got '${version}'`);

  const changelogPath = join(root, 'CHANGELOG.md');
  const changelog = readFileSync(changelogPath, 'utf8');
  if (changelog.split(UNRELEASED).length !== 2) {
    throw new Error('CHANGELOG.md: expected exactly one "## [Unreleased]" heading');
  }
  if (changelog.includes(`## [${version}]`)) throw new Error(`CHANGELOG.md already has a [${version}] section`);

  const docsPath = join(root, 'src/docs/content/changelog.md');
  let docs = readFileSync(docsPath, 'utf8');
  const versionsLine = /^(> \*\*Versions\*\*: .*?) \(current\)$/m;
  if (!versionsLine.test(docs)) throw new Error('in-app changelog: no "**Versions**: … (current)" line');

  const pkgPath = join(root, 'package.json');
  const pkg = readJson(pkgPath);
  pkg.version = version;
  writeJson(pkgPath, pkg);
  const lockPath = join(root, 'package-lock.json');
  const lock = readJson(lockPath);
  lock.version = version;
  lock.packages[''].version = version;
  writeJson(lockPath, lock);

  const heading = `## [${version}]` + (title ? ` — ${title}` : '');
  writeFileSync(changelogPath, changelog.replace(UNRELEASED, `${UNRELEASED}\n${heading}\n`));

  docs = docs.replace(versionsLine, `$1 → ${version} (current)`);
  docs = docs.replace(/^## Unreleased — (.*)$/m, (_, subtitle) => `## v${version} — ${title || subtitle}`);
  writeFileSync(docsPath, docs);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [version, title = ''] = process.argv.slice(2);
  try {
    bumpVersion(version ?? '', title);
    console.log(`Bumped to ${version}`);
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
