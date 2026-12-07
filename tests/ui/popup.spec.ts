import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';

test('edits JSON live, merges selected samples and exports the actual schema', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'JSON Studio', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Input JSON')).toBeVisible();
  await page.getByLabel('Input JSON').fill('{"obsolete":false}');
  await page.getByLabel('Input JSON').fill('{"success":true,"payload":{"name":"Example","time":null}}');
  await expect(page.getByTestId('schema-output')).toContainText('name: z.string()');
  await expect(page.getByTestId('schema-output')).not.toContainText('obsolete');
  await page.getByRole('button', { name: '+ Add sample', exact: true }).click();
  await page.getByLabel('Input JSON').fill('{"success":false,"errors":{"permission":"Denied"}}');
  await expect(page.getByTestId('schema-output')).toContainText('}).optional()');
  await expect(page.locator('.analysis-stats')).toContainText('2 samples');
  await page.getByLabel('Include Sample 2', { exact: true }).uncheck();
  await expect(page.locator('.analysis-stats')).toContainText('1 sample');
  await expect(page.getByTestId('schema-output')).not.toContainText('permission');
  await page.getByLabel('Include Sample 2', { exact: true }).check();
  await expect(page.locator('.analysis-stats')).toContainText('2 samples');
  const downloadReady = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download schema', exact: true }).click();
  const download = await downloadReady;
  expect(download.suggestedFilename()).toBe('response-schema.ts');
  expect(await readFile((await download.path())!, 'utf8')).toContain('permission: z.string()');
  await page.getByRole('button', { name: 'Remove Sample 2', exact: true }).click();
  await expect(page.getByLabel('Input JSON')).toHaveValue('{"success":true,"payload":{"name":"Example","time":null}}');
});

test('replays captured responses and transfers them to JSON Studio', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Network', exact: true }).click();
  await expect(page.getByText('Local replay.')).toBeVisible();
  await page.getByRole('button', { name: 'Start Monitoring', exact: true }).click();
  await page.getByRole('button').filter({ hasText: 'https://replay.local/sea' }).click();
  await expect(page.getByTestId('schema-output')).toContainText('factTravelTime: z.string().nullable()');
  await page.getByRole('button', { name: 'Add sample', exact: true }).click();
  await expect(page.getByLabel('Input JSON')).toHaveValue(/factTravelTime/);
  await expect(page.getByTestId('schema-output')).toContainText('status: z.looseObject');
  await page.getByRole('button', { name: '+ Add sample', exact: true }).click();
  await page.getByLabel('Input JSON').fill('{"success":false,"errors":{"permission":"Denied"}}');
  await expect(page.locator('.analysis-stats')).toContainText('2 samples');
  await page.getByRole('button', { name: 'Network', exact: true }).click();
  await page.getByLabel('Filter by URL').fill('business-error');
  await expect(page.locator('.request-item')).toHaveCount(1);
  await page.getByRole('button', { name: 'Stop Monitoring', exact: true }).click();
  expect(errors).toEqual([]);
});

test('imports JSON files, formats a sample and reports malformed edits', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Import JSON files').setInputFiles([resolve('fixtures/dictionaries.json'), resolve('fixtures/business-error.json')]);
  await expect(page.getByTestId('schema-output')).toContainText('position_name: z.string()');
  await expect(page.locator('.analysis-stats')).toContainText('2 samples');
  await page.getByLabel('Input JSON').fill('{"name":"Example"}');
  await page.getByRole('button', { name: 'Format', exact: true }).click();
  await expect(page.getByLabel('Input JSON')).toHaveValue('{\n  "name": "Example"\n}');
  await page.getByLabel('Input JSON').fill('{');
  await expect(page.getByRole('alert')).toContainText('Sample 1');
  await expect(page.getByTestId('schema-output')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy schema', exact: true })).toBeDisabled();
  await page.getByLabel('Include dictionaries.json', { exact: true }).uncheck();
  await expect(page.getByTestId('schema-output')).toContainText('permission: z.string()');
});

test('analyzes a large response in a Worker and limits the editor preview', async ({ page }) => {
  await page.goto('/');
  const rows = Array.from({ length: 100_000 }, (_, id) => ({ id, status: { code: 'active' }, telemetry: [1, true, 'offline'] }));
  const text = JSON.stringify(rows);
  await page.getByLabel('Import JSON files').setInputFiles({ name: 'large.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.getByTestId('json-preview')).toHaveText(text.slice(0, 50_000));
  await page.getByRole('button', { name: '+ Add sample', exact: true }).click();
  await page.getByLabel('Input JSON').fill('false');
  await expect(page.getByLabel('Input JSON')).toHaveValue('false');
  await expect(page.getByTestId('schema-output')).toContainText('z.union([z.boolean(), z.number(), z.string()])');
  await expect(page.locator('.analysis-stats')).toContainText('400,000');
  await page.screenshot({ path: 'test-results/dual-pane-large.png' });
});

test('switches editor panes on a narrow viewport without losing input', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 560 });
  await page.goto('/');
  await page.getByLabel('Input JSON').fill('{"time":null,"values":[]}');
  await page.locator('.mobile-pane-tabs').getByRole('button', { name: 'Zod Schema', exact: true }).click();
  await expect(page.getByTestId('schema-output')).toBeVisible();
  await expect(page.getByTestId('schema-output')).toContainText('time: z.null()');
  await page.locator('.pane-tabs').getByRole('button', { name: 'Notes (2)', exact: true }).click();
  await expect(page.locator('.inference-notes')).toContainText('Only null observed');
  await page.screenshot({ path: 'test-results/dual-pane-mobile.png' });
  await page.locator('.mobile-pane-tabs').getByRole('button', { name: 'JSON Input', exact: true }).click();
  await expect(page.getByLabel('Input JSON')).toHaveValue('{"time":null,"values":[]}');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
