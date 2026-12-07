type Kind = 'null' | 'boolean' | 'number' | 'string' | 'array' | 'object';
type Field = { node: Node; present: number };
type Variant =
  | { kind: 'null' | 'boolean' | 'number' | 'string' }
  | { kind: 'array'; items: Node }
  | { kind: 'object'; count: number; properties: Map<string, Field> };
type Node = { variants: Map<Kind, Variant> };

export type InferenceOptions = { maxValues?: number; maxDepth?: number };
export type Diagnostic = { path: string; message: string };
export type SchemaReport = {
  code: string;
  diagnostics: Diagnostic[];
  diagnosticCount: number;
  sampleCount: number;
  visitedValues: number;
  arrayItems: number;
};

const node = (): Node => ({ variants: new Map() });
const keyPath = (path: string, key: string) => `${path}[${JSON.stringify(key)}]`;
const propertyKey = (key: string) => key === '__proto__'
  ? `[${JSON.stringify(key)}]`
  : /^[a-zA-Z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);

export function inferSchema(samples: readonly unknown[], options: InferenceOptions = {}): SchemaReport {
  if (samples.length === 0) throw new Error('Provide at least one JSON sample.');
  const maxValues = options.maxValues ?? 2_000_000;
  const maxDepth = options.maxDepth ?? 64;
  let visitedValues = 0;
  let arrayItems = 0;

  function observe(target: Node, value: unknown, path: string, depth: number) {
    if (++visitedValues > maxValues) throw new Error(`Analysis limit of ${maxValues} values exceeded at ${path}. Split the response into smaller samples.`);
    if (depth > maxDepth) throw new Error(`Analysis depth limit of ${maxDepth} exceeded at ${path}.`);
    if (value !== null && typeof value !== 'object' && typeof value !== 'string' && typeof value !== 'boolean' && typeof value !== 'number') {
      throw new Error(`Expected JSON at ${path}, received ${typeof value}.`);
    }
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`Expected a finite JSON number at ${path}.`);
    const kind: Kind = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value as Kind;
    let variant = target.variants.get(kind);
    if (!variant) {
      variant = kind === 'object' ? { kind, count: 0, properties: new Map() }
        : kind === 'array' ? { kind, items: node() } : { kind };
      target.variants.set(kind, variant);
    }
    if (variant.kind === 'array' && Array.isArray(value)) {
      arrayItems += value.length;
      for (const item of value) observe(variant.items, item, `${path}[]`, depth + 1);
    } else if (variant.kind === 'object' && value !== null && typeof value === 'object') {
      variant.count++;
      for (const key of Object.keys(value)) {
        let field = variant.properties.get(key);
        if (!field) {
          field = { node: node(), present: 0 };
          variant.properties.set(key, field);
        }
        field.present++;
        observe(field.node, (value as Record<string, unknown>)[key], keyPath(path, key), depth + 1);
      }
    }
  }

  const root = node();
  for (const sample of samples) observe(root, sample, '$', 0);
  const diagnostics: Diagnostic[] = [];
  let diagnosticCount = 0;
  function warn(path: string, message: string) {
    diagnosticCount++;
    if (diagnostics.length < 100) diagnostics.push({ path, message });
  }

  function render(target: Node, path: string, indent: string): string {
    const kinds = [...target.variants.keys()].sort();
    if (kinds.length === 0) {
      warn(path, 'Only empty arrays observed. Item type is unknown. Add a nonempty sample.');
      return 'z.unknown()';
    }
    if (kinds.length === 1 && kinds[0] === 'null') warn(path, 'Only null observed. Add a non-null sample to infer other allowed types.');
    const nullable = kinds.length > 1 && kinds.includes('null');
    const codes = kinds.filter(kind => !nullable || kind !== 'null').map(kind => {
      const variant = target.variants.get(kind)!;
      switch (variant.kind) {
        case 'null': return 'z.null()';
        case 'boolean': return 'z.boolean()';
        case 'number': return 'z.number()';
        case 'string': return 'z.string()';
        case 'array': return `z.array(${render(variant.items, `${path}[]`, indent)})`;
        case 'object': {
          if (variant.properties.size === 0) {
            warn(path, 'Only empty objects observed. Unknown keys are preserved; their types are not checked.');
            return 'z.looseObject({})';
          }
          const fields = [...variant.properties.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, field]) => {
            const fieldPath = keyPath(path, key);
            if (key === '__proto__') warn(fieldPath, 'Zod omits the reserved __proto__ key when parsing. This field cannot be preserved by the generated object schema.');
            const code = render(field.node, fieldPath, `${indent}  `);
            const optional = field.present < variant.count;
            if (optional) warn(fieldPath, `Present in ${field.present} of ${variant.count} objects. Marked optional.`);
            return `${indent}  ${propertyKey(key)}: ${code}${optional ? '.optional()' : ''}`;
          });
          return `z.looseObject({\n${fields.join(',\n')}\n${indent}})`;
        }
      }
    });
    const code = codes.length === 1 ? codes[0] : `z.union([${codes.join(', ')}])`;
    return `${code}${nullable ? '.nullable()' : ''}`;
  }

  const code = render(root, '$', '');
  return { code, diagnostics, diagnosticCount, sampleCount: samples.length, visitedValues, arrayItems };
}

export function generateSchemaFromJson(value: unknown) {
  return inferSchema([value]).code;
}

export function schemaModule(report: SchemaReport) {
  return `import { z } from "zod";\n\n// Inferred from ${report.sampleCount} JSON sample(s). Review against the API contract.\nexport const ResponseSchema = ${report.code};\n\nexport type Response = z.infer<typeof ResponseSchema>;\n`;
}
