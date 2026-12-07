import { readFile } from 'node:fs/promises';
import { analyzeTexts } from '../src/schema/analyze';

try {
  const args = process.argv.slice(2);
  const reportOnly = args.includes('--report');
  const paths = args.filter(arg => arg !== '--report');
  if (paths.length === 0) throw new Error('Usage: pnpm schema [--report] response.json [another-response.json ...]');
  const texts = await Promise.all(paths.map(path => readFile(path, 'utf8')));
  const result = analyzeTexts(texts);
  if (reportOnly) {
    const { responsePreview, module, ...report } = result;
    console.log(JSON.stringify(report, null, 2));
  } else {
    process.stdout.write(result.module);
    for (const diagnostic of result.diagnostics) console.error(`${diagnostic.path}: ${diagnostic.message}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
