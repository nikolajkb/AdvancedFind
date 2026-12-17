# Advanced Find for Power Platform ToolBox

A modern take on the classic Dynamics 365 **Advanced Find**, packaged as a [Power Platform ToolBox](https://github.com/PowerPlatformToolBox/desktop-app) tool.

## Features

- **Table picker** with search across display and logical names, plus recently used tables.
- **Visual filter builder**
  - Nested AND/OR groups, colour-coded by depth.
  - Type-aware operators: text, number, date (including relative dates such as *last X days* and *this fiscal year*), choice, multi-choice, yes/no, lookup and owner (*equals current user / my teams*).
  - Lookup values are picked by searching records; you can also paste a GUID.
  - Multi-value conditions accept a pasted list (comma or newline separated).
- **Related-table filters** over N:1, 1:N and N:N relationships: *has related rows matching*, *has no related rows matching*, *all/not all related rows match*. These use FetchXML `link-type="any"` etc., so they work inside OR groups too.
- **Columns** from the table and from parent (N:1) tables. Reorder by dragging and set multi-column sorting.
- **Results grid**:
  - Formatted values, with clickable record and lookup links that open in the connection's browser profile.
  - Click a header to sort, Shift+click to add a secondary sort.
  - Resizable columns, paging, and a total row count.
- **Plain-language summary** of the current filter.
- **FetchXML tab**: a live view of the generated query. Paste or open FetchXML and load it back into the builder; anything it can't represent is listed. You can also *Run as-is* (aggregates etc.).
- **Saved views**: start from any system or personal view, then save as a new personal view or update an existing one (it appears in model-driven apps).
- **Export / copy**:
  - CSV export of the current page or of all matching rows (pages through automatically).
  - Copy rows as TSV for Excel, or copy the IDs.
- Remembers your last query, page size and panel width. Follows the ToolBox light/dark theme. Press **Ctrl+Enter** to run.

## Development

```bash
npm install
npm run dev            # opens in a browser against a built-in mock environment
                       # add ?demo to the URL to load and run a sample query
npm run build          # type-check + production build into dist/
npm run validate       # PPTB package validation
```

Outside of PPTB (`window.dataverseAPI` missing) the tool switches to an in-memory mock (`src/mock`). Inside PPTB it uses the real APIs.

## Testing

Tests live in [`tests/`](tests) and run with [Vitest](https://vitest.dev) in jsdom.

```bash
npm test               # run all tests once
npm run test:watch     # re-run on change
npm run test:coverage  # with a coverage report (text + coverage/index.html)
npm run typecheck      # type-checks src/ and tests/
npm run check          # typecheck + tests + PPTB validation (what CI runs, plus the build)
```

| Folder | What it covers |
| --- | --- |
| `tests/unit/` | Pure logic: FetchXML building and parsing (round trips, escaping, paging vs. top, warnings), the operator catalogue, auto-added condition columns, the plain-language summary, and grid value formatting / CSV and TSV export |
| `tests/components/` | Individual UI pieces rendered in jsdom: the searchable picker, value editors per column type, and the columns panel |
| `tests/integration/` | The whole app against the mock backend: restoring a query, running it with Ctrl+Enter, related columns and formatted values, Top, and sorting by header click |
| `tests/helpers/` | `render`, `waitFor` and `typeInto` for UI tests, plus small metadata fixtures |
| `tests/setup.ts` | Shared setup: jsdom gaps Fluent UI needs, and cleanup after each test |

Integration tests seed a "last query" through the mock's settings store (`localStorage`), and the app restores it on start. Data comes from `src/mock/mockApi.ts`, so expected counts (such as 137 accounts) follow that file.

When fixing a bug, add a test that fails without the fix: see the `SearchCombo` "clear the text" test for an example.

CI (`.github/workflows/ci.yml`) runs the type-check, the tests with coverage, the build and the package validation on every push to `main` and on pull requests.

### Load into Power Platform ToolBox

Run `npm run build`, then add the project folder as a local tool in PPTB (Settings → Debug / local tools), or publish to npm.

### Project layout

| Path | Purpose |
| --- | --- |
| `src/fetchxml/` | Query model, operator catalogue, FetchXML builder and parser (unit-tested) |
| `src/services/dataverse.ts` | Metadata loading/caching, queries, views, ToolBox helpers |
| `src/components/` | Filter editor, value editors, columns panel, results grid, FetchXML panel |
| `src/App.tsx` | Layout, state and actions |
| `src/mock/` | Mock Dataverse/ToolBox APIs for browser development |

## Publishing checklist

Before publishing to npm, fill in `contributors`, `configurations.repository` and `configurations.readmeUrl` in `package.json`, and add a `LICENSE` file. `npm run validate` must pass with URL checks enabled.
