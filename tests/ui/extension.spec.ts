import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import type { CaptureMessage, RequestSummary } from '../../src/capture/types';
import type { Workspace } from '../../src/workspace/types';

test('restores tab workspaces after closing the real popup and restarting its service worker', async () => {
  const extensionPath = resolve('dist');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, viewport: null,
    args: ['--screen-info={0,0 1280x1000}', '--window-size=1280,1000', `--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).host;
    const controller = await context.newPage();
    await controller.goto(`chrome-extension://${extensionId}/src/popup/index.html`);
    const first = await context.newPage();
    await first.goto('about:blank');
    const firstTabId = await controller.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id!);
    const open = async () => {
      await expect(async () => { await controller.evaluate(() => chrome.action.openPopup()); }).toPass({ timeout: 5000, intervals: [100, 200, 500] });
      await expect.poll(() => controller.evaluate(() => !!chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('textarea, [data-testid="json-preview"]'))).toBe(true);
    };
    const close = () => controller.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].close());
    const value = () => controller.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector<HTMLTextAreaElement>('textarea')?.value);

    await open();
    await controller.evaluate(() => {
      const view = chrome.extension.getViews({ type: 'popup' })[0];
      const input = view.document.querySelector<HTMLTextAreaElement>('textarea')!;
      input.value = '{"lastEdit":"saved before closing"}';
      const event = view.document.createEvent('Event'); event.initEvent('input', true, false); input.dispatchEvent(event);
      view.close();
    });
    await open();
    await expect.poll(value).toBe('{"lastEdit":"saved before closing"}');
    await controller.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].document.querySelector<HTMLButtonElement>('.add-sample')!.click());
    await expect.poll(value).toBe('');
    await controller.evaluate(() => {
      const view = chrome.extension.getViews({ type: 'popup' })[0];
      const input = view.document.querySelector<HTMLTextAreaElement>('textarea')!;
      input.value = '{"secondSample":true}';
      const event = view.document.createEvent('Event'); event.initEvent('input', true, false); input.dispatchEvent(event);
      view.document.querySelector<HTMLInputElement>('input[aria-label="Include Sample 1"]')!.click();
      view.document.querySelector<HTMLButtonElement>('.sample-chip button')!.click();
    });
    await expect.poll(value).toBe('{"lastEdit":"saved before closing"}');
    await controller.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].document.querySelectorAll<HTMLButtonElement>('.pane-tabs button')[1].click());
    await close();

    const session = await context.newCDPSession(controller);
    await session.send('ServiceWorker.enable');
    await session.send('ServiceWorker.stopAllWorkers');
    const restored = await controller.evaluate(tabId => chrome.runtime.sendMessage({ type: 'GET_WORKSPACE', tabId }), firstTabId) as { workspace: Workspace };
    expect(restored.workspace.samples[0].text).toBe('{"lastEdit":"saved before closing"}');
    expect(restored.workspace.samples[0].included).toBe(false);
    expect(restored.workspace.samples[1].text).toBe('{"secondSample":true}');
    expect(restored.workspace.activeSampleId).toBe(restored.workspace.samples[0].id);
    expect(restored.workspace.schemaTab).toBe('notes');

    const second = await context.newPage();
    await second.goto('about:blank');
    await open();
    await expect.poll(value).toBe('');
    await controller.evaluate(() => {
      const view = chrome.extension.getViews({ type: 'popup' })[0];
      const transfer = new DataTransfer();
      transfer.items.add(new File([JSON.stringify({ data: 'x'.repeat(12_000_000) })], 'large.json', { type: 'application/json' }));
      const input = view.document.querySelector<HTMLInputElement>('input[type="file"]')!;
      input.files = transfer.files;
      const event = view.document.createEvent('Event'); event.initEvent('change', true, false); input.dispatchEvent(event);
    });
    await expect.poll(() => controller.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('[data-testid="json-preview"]')?.textContent?.length)).toBe(50_000);
    await close();
    await open();
    await expect.poll(() => controller.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('[data-testid="json-preview"]')?.textContent?.length)).toBe(50_000);
    await close();

    await first.bringToFront();
    await open();
    await expect.poll(value).toBe('{"lastEdit":"saved before closing"}');
    expect(await controller.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].document.querySelectorAll('.pane-tabs button')[1].getAttribute('aria-selected'))).toBe('true');
    await close();
    await first.close();
    await expect.poll(() => controller.evaluate(tabId => new Promise<boolean>((resolve, reject) => {
      const request = indexedDB.open('schema-workspaces', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const read = request.result.transaction('metadata').objectStore('metadata').get(tabId);
        read.onsuccess = () => { resolve(read.result === undefined); request.result.close(); };
      };
    }), firstTabId)).toBe(true);
  } finally { await context.close(); }
});

test('opens the toolbar popup at its intended size and generates a schema inside it', async () => {
  const extensionPath = resolve('dist');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, viewport: null,
    args: ['--screen-info={0,0 1280x1000}', '--window-size=1280,1000', `--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).host;
    const controller = await context.newPage();
    await controller.goto(`chrome-extension://${extensionId}/src/popup/index.html`);
    const target = await context.newPage();
    await target.goto('about:blank');
    await worker.evaluate(() => chrome.action.openPopup());

    await expect.poll(() => controller.evaluate(() => {
      const view = chrome.extension.getViews({ type: 'popup' })[0];
      return view ? { width: view.innerWidth, height: view.innerHeight } : null;
    })).toEqual({ width: 700, height: 560 });

    await controller.evaluate(() => {
      const view = chrome.extension.getViews({ type: 'popup' })[0];
      const input = view.document.querySelector<HTMLTextAreaElement>('textarea')!;
      input.value = '{"name":"Popup example"}';
      const event = view.document.createEvent('Event');
      event.initEvent('input', true, false);
      input.dispatchEvent(event);
    });
    await expect.poll(() => controller.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('[data-testid="schema-output"]')?.textContent)).toContain('name: z.string()');
    expect(await controller.evaluate(() => {
      const view = chrome.extension.getViews({ type: 'popup' })[0];
      const input = view.document.querySelector('.input-section')!.getBoundingClientRect();
      const output = view.document.querySelector('.output-section')!.getBoundingClientRect();
      return input.width >= 300 && output.width >= 300 && output.left >= input.right && output.right <= view.innerWidth;
    })).toBe(true);
  } finally { await context.close(); }
});

test('captures real network traffic with the built extension and runs its Worker', async () => {
  const extensionPath = resolve('dist');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).host;
    const target = await context.newPage();
    await target.goto('http://127.0.0.1:5173/');
    const popup = await context.newPage();
    await target.bringToFront();
    await popup.goto(`chrome-extension://${extensionId}/src/popup/index.html`);
    await expect(popup.getByLabel('Input JSON')).toBeVisible();
    expect(await popup.locator('body').evaluate(body => {
      const { width, height } = body.getBoundingClientRect();
      return { width, height };
    })).toEqual({ width: 700, height: 560 });
    await popup.getByRole('button', { name: 'Network', exact: true }).click();
    await popup.getByRole('button', { name: 'Start Monitoring', exact: true }).click();
    await expect(popup.getByRole('button', { name: 'Stop Monitoring', exact: true })).toBeEnabled();
    await target.evaluate(async () => { await (await fetch('/fixtures/sea.json')).json(); });
    await expect(popup.locator('.request-item').filter({ hasText: '/fixtures/sea.json' })).toContainText('ready');
    await popup.locator('.request-item').filter({ hasText: '/fixtures/sea.json' }).click();
    await expect(popup.getByTestId('schema-output')).toContainText('factTravelTime: z.string().nullable()');
    await popup.getByRole('button', { name: 'Response', exact: true }).click();
    await expect(popup.locator('.preview-content pre')).toContainText('Активен');
    await popup.getByRole('button', { name: 'Close', exact: true }).click();

    const [tab] = await popup.evaluate(() => chrome.tabs.query({ active: true, currentWindow: true }));
    const send = (message: CaptureMessage) => popup.evaluate(message => chrome.runtime.sendMessage(message), message);
    const firstTabId = tab.id!;
    const metadata = await send({ type: 'GET_REQUESTS', tabId: firstTabId }) as { requests: RequestSummary[] };
    expect(JSON.stringify(metadata)).not.toContain('factTravelTime');

    const second = await context.newPage();
    await second.goto('http://127.0.0.1:5173/');
    const [secondTab] = await popup.evaluate(() => chrome.tabs.query({ active: true, currentWindow: true }));
    const secondTabId = secondTab.id!;
    expect(await send({ type: 'START_MONITORING', tabId: secondTabId, requestTypeFilter: 'fetch' })).toEqual({ success: true });
    await popup.getByRole('button', { name: 'Stop Monitoring', exact: true }).click();
    await second.evaluate(async () => { await (await fetch('/fixtures/business-error.json')).json(); });
    await expect.poll(async () => {
      const result = await send({ type: 'GET_REQUESTS', tabId: secondTabId }) as { requests: RequestSummary[] };
      return result.requests.find(request => request.url.includes('business-error.json'))?.bodyState;
    }).toBe('ready');
    expect(await send({ type: 'STOP_MONITORING', tabId: secondTabId })).toEqual({ success: true });
    await expect(popup.getByRole('button', { name: 'Start Monitoring', exact: true })).toBeEnabled();
  } finally { await context.close(); }
});
