# API schema generator

Chrome and Edge extension that captures JSON responses and generates Zod 4 schemas. Processing stays in the browser. The generated module exports `ResponseSchema` and its inferred TypeScript type.

## Local development

Requires Node.js 22 or newer and pnpm 11. The project uses TypeScript 7.0.2 with strict type checking.

```bash
pnpm install
pnpm dev
```

Open the URL printed by Vite. JSON Studio opens first. Paste JSON or import files; the Zod schema updates automatically after a 250 ms pause in editing. The 700x560 popup places the editors side by side. At widths of 540 pixels or less, JSON Input and Zod Schema switch between full-width panes.

Each sample has editable text and an inclusion checkbox. Included, nonempty samples contribute to the schema. A malformed included sample reports an error; excluding it lets analysis continue on the others. Format indents the active sample, Save JSON exports it, and Copy schema or the `.ts` button exports the generated TypeScript module. Notes contains inference details and limitations.

The installed extension saves JSON samples, inclusion flags, the active sample, editor pane, Schema/Notes selection, workspace mode, and URL filter separately for each browser tab. Closing and reopening the popup restores them. Data is stored locally in IndexedDB and survives service worker restarts. Closing the source tab removes its workspace. Browser startup and extension installation or updates clear saved workspaces. Generated schemas are recomputed from the saved samples.

Sample text is stored separately from editor metadata. Selecting another sample or changing a checkbox saves only metadata; editing one sample sends and writes only that sample's changed text. Saves start in the input handler without waiting for the schema debounce. The local replay adapter keeps its workspace in page memory only.

The same popup UI works without installing the extension. Open Network and select Start Monitoring to replay the synthetic examples in `fixtures/`. It makes no requests to a backend.

## Design decision

The selected design is B, Dual-Pane Live. The original A/B/C/D prototypes are archived on the local branch `prototype/json-redesign-options`, commit `853b9783e8f16459c1dbbfff20ffba9aa72bc72b`. The application uses Preact components and the existing analysis Worker. Prototype routes and variant controls have been removed.

## Repeatable checks

```bash
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:ui
pnpm bench
```

`test` executes generated schemas with Zod and checks validation and data preservation. Cases cover nullable objects, mixed telemetry, missing fields, business errors, empty arrays, metadata keys, fractional numbers, and a rare type at the end of an array. A seeded combination test exercises mixed nested values.

`test:ui` builds the extension and runs Playwright in its own Chromium profile. Tests cover the local replay, file import, multiple samples, malformed JSON, and a 100,000-row response. A test also loads the built extension, captures real local HTTP responses, opens its popup, runs its Worker, and verifies that stopping one monitored tab leaves another working. No personal browser profile or backend credentials are needed. Failed runs retain Playwright traces in `test-results/`.

The toolbar popup regression calls `chrome.action.openPopup()` and measures the actual `POPUP` view at 700x560 before entering JSON and checking both editor columns. Opening the popup document in a browser tab does not exercise Chrome's popup sizing. The document root has a fixed size; viewport constraints apply only to its inner content. Responsive root sizing is enabled separately for the Vite development page.

The workspace regression closes the real popup immediately after editing, reopens it, stops the service worker, and verifies restoration. It also checks tab isolation, a saved response above 10 MB, and removal of the original tab's saved data.

`bench` measures parsing and schema inference on 100,000 generated rows. Pass another row count with `pnpm bench 50000`. All array items are analyzed, up to the explicit analysis limits. Results depend on the machine and the structure of the response.

## Reproduce a response without the UI

```bash
pnpm schema fixtures/sea.json
pnpm schema --report fixtures/dictionaries.json fixtures/business-error.json
```

The first command prints a complete TypeScript module to stdout and inference notes to stderr. Use `pnpm --silent schema response.json > response-schema.ts` to save it. In Windows PowerShell 5, use UTF-8 output when saving redirected text.

Multiple files are separate responses of the same method. Their root schemas are merged. A JSON array in one file remains an array, rather than becoming a collection of independent responses. `--report` prints machine-readable diagnostics, paths, sample count, visited values, and timing. Use `pnpm --silent schema --report ...` for JSON-only stdout. Invalid inputs exit with a nonzero code.

The fixtures are small synthetic reproductions of the failure patterns discussed during the TypeScript migration. They are not captured production responses or backend contracts. Save an actual response with Save JSON in the popup, remove sensitive values, then pass the file to the CLI or JSON Studio.

## Install the extension

```bash
pnpm build
```

Open `chrome://extensions` or `edge://extensions`, enable Developer mode, choose Load unpacked, and select `dist/`. After a new build, reload the extension. Click its icon on the target page, open Network and select Start Monitoring. Stop Monitoring releases the debugger attachment. Opening browser DevTools or cancelling the debugger attachment can stop monitoring; the popup updates its state.

The request list transfers metadata only. Opening a request loads its response body once. Save JSON exports the response. Add sample sends it to JSON Studio, where other responses from the same method can be added.

## Inference rules

- Every observed array item contributes to the schema. Objects and arrays retain their structure inside unions and nullable fields.
- A field is required when present in every observed object of that shape. A present `null` or empty array does not make the field optional. A missing field does.
- `null` is allowed only when observed. A null-only field gets `z.null()` and an inference note. Add non-null samples to infer its other types.
- Empty arrays do not erase evidence from nonempty arrays. If all arrays are empty, items remain `z.unknown()` with an inference note.
- Objects use `z.looseObject()`, including nested and empty objects. Additional keys survive Zod parsing. See the [Zod object documentation](https://zod.dev/api#objects).
- Numbers use `z.number()`. A single whole-number example does not establish an integer contract. Strings do not acquire guessed email, date, enum, or URL constraints.
- Keys such as `__typename` are retained. Property names use JavaScript string escaping when needed. Zod itself omits the reserved `__proto__` key; the generator reports this limitation when that key occurs.
- Fields named `error` or `success` are ordinary response data. The generator does not invent special API error policies or an error response branch.

An inferred schema describes observed examples. It cannot discover an unseen `null`, an undocumented error response, or a field absent from every sample. Optional fields merged across success and error responses do not express correlations between those responses. Review the result against the API before using it as a strict contract.

## Large responses and limits

JSON parsing and inference run in a Web Worker. Finishing analysis, changing samples, or closing the preview terminates the Worker. Repeated popup renders do not regenerate a schema. Inference accumulates one schema per observed structure instead of building and merging a schema for every row.

Each monitored tab retains at most 100 requests and 40 million response characters. A response can contain at most 20 million characters. Older bodies are evicted with an explicit message. Monitoring starts with Chrome network buffers of 40 MB total and 20 MB per response. Chrome can also discard a body before the extension retrieves it; that failure appears in the request list.

One analysis accepts at most 20 million input characters, two million visited JSON values, and 64 levels of nesting. Generated schema code is limited to one million characters. Exceeding a limit reports an error instead of silently sampling the response. Samples above 100,000 characters use a bounded, read-only preview. Replace JSON clears that sample for new input. Response and schema previews show at most 50,000 characters. Downloads and copying retain complete data. The UI shows up to 100 inference notes and the total note count.

Captured Network responses exist in memory and are lost when the tab closes or Chrome restarts the extension service worker. JSON Studio workspaces use the tab-scoped IndexedDB storage described above. Downloads are created only when requested.

## Code layout

- `src/schema/` contains inference, text analysis, and the Worker entry point. CLI and UI use the same analysis code.
- `src/capture/` contains the bounded response store, decoding, types, and the Chrome messaging adapter.
- `src/background/` connects Chrome debugger events to the store. Bodies are read after `Network.loadingFinished`.
- `src/dev/` contains the local replay adapter. Production builds exclude it.
- `src/popup/` contains the Preact UI.
- `fixtures/`, `tests/`, and `scripts/` contain reproductions and commands for validation.

## License

MIT. See [LICENSE](LICENSE).
