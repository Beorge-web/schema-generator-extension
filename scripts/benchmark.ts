import { performance } from 'node:perf_hooks';
import { generateSchemaFromJson } from '../src/schema/infer';

const rows = Number(process.argv[2] ?? 100_000);
if (!Number.isSafeInteger(rows) || rows < 1) throw new Error('Expected a positive row count');
const data = Array.from({ length: rows }, (_, id) => ({
  id, status: { code: 'active', name: 'Active' },
  telemetry: { speed: id % 100, online: true, label: '' }, tags: ['a', 'b'],
}));
const input = JSON.stringify(data);
const before = process.memoryUsage().heapUsed;
const start = performance.now();
const code = generateSchemaFromJson(JSON.parse(input));
console.log(JSON.stringify({ rows, inputBytes: Buffer.byteLength(input),
  durationMs: Math.round(performance.now() - start),
  heapDeltaMB: Math.round((process.memoryUsage().heapUsed - before) / 1024 / 1024),
  schemaBytes: Buffer.byteLength(code) }, null, 2));
