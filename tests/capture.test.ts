import { describe, expect, it } from 'vitest';
import { decodeBody, isJsonResponse } from '../src/capture/body';
import { MAX_BODY_CHARS, MAX_REQUESTS, RequestStore } from '../src/capture/store';

const summary = (id: string) => ({ id, url: `https://example.test/${id}`, method: 'GET', timestamp: 1, bodyState: 'pending' as const });

describe('response capture storage', () => {
  it('lists metadata without copying response bodies', () => {
    const store = new RequestStore();
    store.add(summary('a'));
    store.setBody('a', '{"value":false}');
    expect(store.list()).toEqual([{ ...summary('a'), bodyState: 'ready' }]);
    expect(store.body('a')).toBe('{"value":false}');
    expect(JSON.stringify(store.list())).not.toContain('value');
  });

  it('bounds request count and discards late responses after clearing', () => {
    const store = new RequestStore();
    for (let id = 0; id <= MAX_REQUESTS; id++) store.add(summary(String(id)));
    expect(store.list()).toHaveLength(MAX_REQUESTS);
    expect(store.get('0')).toBeUndefined();
    store.clear();
    store.setBody('100', '{}');
    expect(store.list()).toHaveLength(0);
  });

  it('bounds body storage and reports eviction and oversize explicitly', () => {
    const store = new RequestStore();
    const text = ' '.repeat(MAX_BODY_CHARS);
    for (const id of ['a', 'b', 'c']) { store.add(summary(id)); store.setBody(id, text); }
    expect(() => store.body('a')).toThrow('evicted');
    expect(store.body('c')).toBe(text);
    store.add(summary('huge'));
    store.setBody('huge', `${text} `);
    expect(store.get('huge')?.bodyState).toBe('error');
  });

  it('decodes base64 UTF-8 and removes an XSSI prefix', () => {
    const text = '{"name":"Привет"}';
    expect(decodeBody(Buffer.from(text).toString('base64'), true)).toBe(text);
    expect(decodeBody(`)]}',\n${text}`, false)).toBe(text);
  });

  it('recognizes vendor JSON and header casing', () => {
    expect(isJsonResponse('application/problem+json')).toBe(true);
    expect(isJsonResponse('text/plain', { 'Content-Type': 'application/json; charset=utf-8' })).toBe(true);
    expect(isJsonResponse('text/html')).toBe(false);
  });
});
