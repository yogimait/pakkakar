import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';

export interface MatrixCaseRecord {
  id: string;
  priority: 'P0' | 'P1' | 'P2';
  mode: string;
  locale: string;
  status: 'pass' | 'fail' | 'blocked' | 'unexercised';
  evidence: string;
  spec: string;
}

interface StoredResultsFile {
  runId: string;
  updatedAt: string;
  environment: string;
  totals: Record<'pass' | 'fail' | 'blocked' | 'unexercised', number>;
  cases: MatrixCaseRecord[];
}

export default class ResultsReporter implements Reporter {
  private readonly collected: MatrixCaseRecord[] = [];
  private readonly isLiveRun = process.env.PW_LIVE === '1';

  onTestEnd(test: TestCase, result: TestResult): void {
    const status: MatrixCaseRecord['status'] =
      result.status === 'passed'
        ? 'pass'
        : result.status === 'skipped'
          ? 'unexercised'
          : 'fail';

    const metaAnns = test.annotations.filter((a) => a.type === 'matrix');
    const relSpec = path.relative(process.cwd(), test.location.file).replace(/\\/g, '/');

    for (const ann of metaAnns) {
      if (!ann.description) continue;
      try {
        const parsed = JSON.parse(ann.description) as {
          id: string;
          priority: 'P0' | 'P1' | 'P2';
          mode: string;
          locale: string;
          evidence: string;
        };
        const failDetail =
          result.status !== 'passed' && result.errors.length > 0
            ? ` ERROR: ${result.errors[0].message?.split('\n')[0] ?? 'failed'}`
            : '';
        this.collected.push({
          ...parsed,
          status,
          evidence: `${parsed.evidence}${failDetail}`,
          spec: `${relSpec}:${test.location.line}`,
        });
      } catch {
        // Ignore non-JSON annotations
      }
    }
  }

  onEnd(): void {
    const outDir = path.resolve(process.cwd(), 'e2e');
    mkdirSync(outDir, { recursive: true });
    const jsonPath = path.join(outDir, 'results.json');
    const mdPath = path.join(outDir, 'RESULTS.md');

    let baseCases: MatrixCaseRecord[] = [];
    if (existsSync(jsonPath)) {
      try {
        const existing = JSON.parse(readFileSync(jsonPath, 'utf8')) as StoredResultsFile;
        baseCases = existing.cases ?? [];
      } catch {
        baseCases = [];
      }
    }

    const byKey = new Map<string, MatrixCaseRecord>();
    if (this.isLiveRun) {
      for (const c of baseCases) {
        byKey.set(`${c.id}::${c.mode}`, c);
      }
    }
    for (const c of this.collected) {
      byKey.set(`${c.id}::${c.mode}`, c);
    }

    const cases = Array.from(byKey.values()).sort((a, b) => a.id.localeCompare(b.id));
    const totals = { pass: 0, fail: 0, blocked: 0, unexercised: 0 };
    for (const c of cases) {
      totals[c.status] += 1;
    }

    const payload: StoredResultsFile = {
      runId: `pw-${new Date().toISOString().replace(/[:.]/g, '-')}`,
      updatedAt: new Date().toISOString(),
      environment: this.isLiveRun ? 'http://localhost:3100 -> http://localhost:4000 (live)' : 'http://localhost:3100 -> http://localhost:4010 (mock)',
      totals,
      cases,
    };
    writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

    const lines = [
      '# PakkaKar Browser E2E Results',
      '',
      `- Updated: ${payload.updatedAt}`,
      `- Pass: ${totals.pass} | Fail: ${totals.fail} | Blocked: ${totals.blocked} | Unexercised: ${totals.unexercised}`,
      '',
      '| ID | Priority | Mode | Locale | Status | Evidence |',
      '| --- | --- | --- | --- | --- | --- |',
      ...cases.map(
        (c) =>
          `| ${c.id} | ${c.priority} | ${c.mode} | ${c.locale} | ${c.status} | ${c.evidence.replace(/\|/g, '/')} |`
      ),
      '',
    ];
    writeFileSync(mdPath, lines.join('\n'), 'utf8');
  }
}
