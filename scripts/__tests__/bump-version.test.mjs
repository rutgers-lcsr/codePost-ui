// Copyright © 2026 Rutgers, the State University of New Jersey. All rights reserved except as defined by the Rutgers Non-Commercial License, included with this software.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { bumpVersion, readVersions } from '../bump-version.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = 'src/docs/content/changelog.md';
const FILES = ['package.json', 'package-lock.json', 'CHANGELOG.md', DOCS];

describe('version files', () => {
  it('agree with each other and with the in-app changelog', () => {
    const versions = Object.values(readVersions(ROOT));
    expect(new Set(versions).size).toBe(1);
    const current = readFileSync(join(ROOT, DOCS), 'utf8').match(/ (\d+\.\d+\.\d+) \(current\)$/m)?.[1];
    expect(current).toBe(versions[0]);
  });
});

describe('bumpVersion', () => {
  let root;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'bump-version-'));
    for (const f of FILES) cpSync(join(ROOT, f), join(root, f), { recursive: true });
    const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
    writeFileSync(
      join(root, 'CHANGELOG.md'),
      changelog.replace('## [Unreleased]\n', '## [Unreleased]\n\n### Fixed\n\n- A pending fix.\n'),
    );
    const docs = readFileSync(join(root, DOCS), 'utf8');
    writeFileSync(
      join(root, DOCS),
      /^## Unreleased — .*$/m.test(docs)
        ? docs.replace(/^## Unreleased — .*$/m, '## Unreleased — Pending Work')
        : docs.replace(/^## v/m, '## Unreleased — Pending Work\n\n## v'),
    );
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('sets every version and cuts both changelogs', () => {
    bumpVersion('99.1.2', 'Title', root);

    expect(new Set(Object.values(readVersions(root)))).toEqual(new Set(['99.1.2']));
    expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toContain(
      '## [Unreleased]\n\n## [99.1.2] — Title\n\n### Fixed\n\n- A pending fix.\n',
    );
    const docs = readFileSync(join(root, DOCS), 'utf8');
    expect(docs).toMatch(/ → 99\.1\.2 \(current\)$/m);
    expect(docs).toContain('## v99.1.2 — Title');
    expect(docs).not.toContain('## Unreleased');
  });

  it('keeps the in-app subtitle when no title is given', () => {
    bumpVersion('99.1.2', '', root);
    expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')).toContain('## [Unreleased]\n\n## [99.1.2]\n');
    expect(readFileSync(join(root, DOCS), 'utf8')).toContain('## v99.1.2 — Pending Work');
  });

  it('rejects bad or repeated versions', () => {
    expect(() => bumpVersion('v1.2', '', root)).toThrow();
    bumpVersion('99.1.2', '', root);
    expect(() => bumpVersion('99.1.2', '', root)).toThrow();
  });
});
