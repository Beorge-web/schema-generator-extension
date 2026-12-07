import type { RequestSummary } from './types';

export const MAX_REQUESTS = 100;
export const MAX_BODY_CHARS = 20_000_000;
export const MAX_STORED_CHARS = 40_000_000;

export class RequestStore {
  private entries = new Map<string, { summary: RequestSummary; text?: string }>();
  private storedChars = 0;

  add(summary: RequestSummary) {
    this.remove(summary.id);
    this.entries.set(summary.id, { summary });
    while (this.entries.size > MAX_REQUESTS) this.remove(this.entries.keys().next().value!);
  }

  get(id: string) { return this.entries.get(id)?.summary; }

  update(id: string, patch: Partial<RequestSummary>) {
    const entry = this.entries.get(id);
    if (entry) entry.summary = { ...entry.summary, ...patch };
  }

  setBody(id: string, text: string) {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.storedChars -= entry.text?.length ?? 0;
    delete entry.text;
    if (text.length > MAX_BODY_CHARS) {
      this.update(id, { bodyState: 'error', error: 'Response exceeds the 20 million character capture limit.' });
      return;
    }
    entry.text = text;
    this.storedChars += text.length;
    this.update(id, { bodyState: 'ready', error: undefined });
    for (const [olderId, older] of this.entries) {
      if (this.storedChars <= MAX_STORED_CHARS) break;
      if (olderId === id || older.text === undefined) continue;
      this.storedChars -= older.text.length;
      delete older.text;
      this.update(olderId, { bodyState: 'unavailable', error: 'Response evicted from memory. Capture it again.' });
    }
  }

  body(id: string) {
    const entry = this.entries.get(id);
    if (entry?.text === undefined) throw new Error(entry?.summary.error ?? 'Response is not available.');
    return entry.text;
  }

  list() { return [...this.entries.values()].map(entry => entry.summary).reverse(); }

  clear() { this.entries.clear(); this.storedChars = 0; }

  private remove(id: string) {
    this.storedChars -= this.entries.get(id)?.text?.length ?? 0;
    this.entries.delete(id);
  }
}
