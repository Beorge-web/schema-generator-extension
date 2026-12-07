import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { generateSchemaFromJson, inferSchema } from '../src/schema/infer';
import { analyzeTexts, PREVIEW_CHARS } from '../src/schema/analyze';
import sea from '../fixtures/sea.json';
import dictionaries from '../fixtures/dictionaries.json';
import businessError from '../fixtures/business-error.json';

function compile(value: unknown) {
  return new Function('z', `return (${generateSchemaFromJson(value)});`)(z) as z.ZodType;
}

describe('observed response regressions', () => {
  it.each([false, 0, '', null])('accepts JSON root %j', (value) => {
    expect(compile(value).parse(value)).toEqual(value);
    expect(generateSchemaFromJson(value)).not.toContain('unknown');
  });

  it('preserves object structure in a nullable union', () => {
    const data = [{ status: { code: 'ok', name: 'Ready' } }, { status: null }];
    expect(compile(data).parse(data)).toEqual(data);
  });

  it('keeps nested structure across mixed array item types', () => {
    const data = [{ meta: { dependence: [1] } }, 'text', true, null, [2]];
    expect(compile(data).parse(data)).toEqual(data);
  });

  it('keeps information from nonempty arrays alongside empty arrays', () => {
    const schema = compile([{ values: [] }, { values: [{ code: 'a' }] }]);
    expect(schema.safeParse([{ values: [{ code: false }] }]).success).toBe(false);
  });

  it('does not silently miss a rare type at the end of a large array', () => {
    const data: unknown[] = Array.from({ length: 1001 }, () => ({ value: 1 }));
    data[1000] = { value: 'offline', meta: { enabled: false } };
    expect(compile(data).parse(data)).toEqual(data);
  });

  it('preserves unknown fields at every object depth', () => {
    const schema = compile({ info: {}, fields: [{ meta: {} }] });
    const data = { info: { position_name: 'admin' }, fields: [{ meta: { dependence: [1] } }], extra: true };
    expect(schema.parse(data)).toEqual(data);
  });

  it('does not interpret a business error as a generator failure', () => {
    const data = { error: 'Access denied', details: 'No permission', success: false };
    expect(compile(data).parse(data)).toEqual(data);
    expect(generateSchemaFromJson(data)).toContain('success: z.boolean()');
  });

  it('retains API metadata keys and escapes property names', () => {
    const data = JSON.parse('{"__typename":"Item","a\\nb":2,"a\\\\b":3}');
    expect(generateSchemaFromJson(data)).toContain('__typename');
    const result = compile(data).parse(data);
    expect(result).toEqual(data);
  });

  it('does not infer an integer contract from one number', () => {
    expect(compile({ length: 1 }).safeParse({ length: 1.25 }).success).toBe(true);
  });

  it('treats presence independently of nullability and empty arrays', () => {
    expect(compile([{ time: null, values: [] }]).safeParse([{}]).success).toBe(false);
  });
});

describe('inference evidence and limits', () => {
  it('reports the reserved key that Zod itself drops', () => {
    const report = inferSchema([JSON.parse('{"__proto__":{"code":1}}')]);
    expect(report.code).toContain('["__proto__"]');
    expect(report.diagnostics[0]).toMatchObject({ path: '$["__proto__"]', message: expect.stringContaining('Zod omits') });
  });
  it.each([sea, dictionaries, businessError])('validates a regression fixture without data loss', value => {
    expect(compile(value).parse(value)).toEqual(value);
  });

  it('merges multiple method responses without requiring a success payload on errors', () => {
    const report = inferSchema([dictionaries, businessError]);
    const schema = new Function('z', `return (${report.code});`)(z) as z.ZodType;
    expect(schema.parse(dictionaries)).toEqual(dictionaries);
    expect(schema.parse(businessError)).toEqual(businessError);
    expect(report.diagnostics.some(note => note.path === '$["payload"]' && note.message.includes('1 of 2'))).toBe(true);
  });

  it('reports null-only fields, empty objects and unknown item types', () => {
    const report = inferSchema([{ meta: {}, time: null, values: [] }]);
    expect(report.diagnostics).toHaveLength(3);
    expect(report.code).not.toContain('z.any');
  });

  it('uses deterministic output independent of property and sample order', () => {
    expect(inferSchema([{ b: 'a', a: 1 }, { a: null }]).code)
      .toBe(inferSchema([{ a: null }, { a: 1, b: 'b' }]).code);
  });

  it('limits work with an explicit error instead of silent sampling', () => {
    expect(() => inferSchema([[1, 2, 3]], { maxValues: 3 })).toThrow('Analysis limit');
    expect(() => inferSchema([[[[1]]]], { maxDepth: 2 })).toThrow('depth limit');
  });

  it('rejects non-JSON input and reports the sample that failed to parse', () => {
    expect(() => inferSchema([undefined])).toThrow('Expected JSON');
    expect(() => inferSchema([NaN])).toThrow('finite');
    expect(() => analyzeTexts(['{}', '{'])).toThrow('Sample 2');
  });

  it('keeps response rendering bounded without shortening inference input', () => {
    const text = JSON.stringify(Array.from({ length: 20_000 }, (_, id) => ({ id })));
    const result = analyzeTexts([text]);
    expect(result.responsePreview).toHaveLength(PREVIEW_CHARS);
    expect(result.responseTruncated).toBe(true);
    expect(result.arrayItems).toBe(20_000);
  });

  it('round-trips deterministic combinations of nullable, missing and mixed fields', () => {
    let seed = 42;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    const values = [null, false, 0, '', { code: 'ok' }, [], [1], { meta: { x: true } }];
    for (let run = 0; run < 100; run++) {
      const input = Array.from({ length: 20 }, () => random() > 0.5
        ? { value: values[Math.floor(random() * values.length)] } : {});
      expect(compile(input).parse(input)).toEqual(input);
    }
  });
});
