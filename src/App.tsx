import {
    Badge,
    Button,
    Caption1,
    CounterBadge,
    Dialog,
    DialogActions,
    DialogBody,
    DialogContent,
    DialogSurface,
    DialogTitle,
    Divider,
    Dropdown,
    Field,
    Input,
    makeStyles,
    Menu,
    MenuDivider,
    MenuGroup,
    MenuGroupHeader,
    MenuItem,
    MenuItemCheckbox,
    MenuList,
    MenuPopover,
    MenuTrigger,
    MessageBar,
    MessageBarBody,
    MessageBarTitle,
    Option,
    ProgressBar,
    Spinner,
    Tab,
    TabList,
    Text,
    tokens,
    Toolbar,
    ToolbarButton,
    Tooltip,
} from "@fluentui/react-components";
import {
    AddRegular,
    ArrowClockwiseRegular,
    ArrowDownloadRegular,
    ChevronLeftRegular,
    ChevronRightRegular,
    CopyRegular,
    DocumentTableRegular,
    FilterRegular,
    NumberSymbolRegular,
    OpenRegular,
    PanelLeftContractRegular,
    PanelLeftExpandRegular,
    PlayRegular,
    SaveRegular,
    SettingsRegular,
    TableRegular,
    CodeRegular,
} from "@fluentui/react-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ColumnsPanel, columnLabel } from "./components/ColumnsPanel";
import { FetchXmlPanel } from "./components/FetchXmlPanel";
import { FilterEditor } from "./components/FilterEditor";
import { cellValue, ResultsGrid, serialize, type GridColumn } from "./components/ResultsGrid";
import { SearchCombo, type ComboItem } from "./components/SearchCombo";
import { SortBy } from "./components/SortBy";
import { AppContext, type AppCtx } from "./context";
import { buildFetchXml, buildFilterXml } from "./fetchxml/build";
import { withConditionColumns } from "./fetchxml/autoColumns";
import { countConditions, emptyQuery, linkedEntities, newId, type ColumnDef, type GroupNode, type LinkNode, type QueryModel } from "./fetchxml/model";
import { parseFetchXml } from "./fetchxml/parse";
import { useDebounced, useEntities, useEntityDetails, useManyDetails } from "./hooks";
import {
    clearMetadataCache,
    countRows,
    errorMessage,
    getConnection,
    getEntityDetails,
    getSetting,
    getViews,
    isMock,
    notify,
    openRecord,
    runFetch,
    savePersonalView,
    setSetting,
    tb,
} from "./services/dataverse";
import type { ConnectionInfo, EntityDetails, SavedView } from "./services/types";
import { demoQuery } from "./mock/demo";

const useStyles = makeStyles({
    root: { display: "flex", flexDirection: "column", height: "100vh", backgroundColor: tokens.colorNeutralBackground1, color: tokens.colorNeutralForeground1 },
    header: {
        display: "flex",
        alignItems: "center",
        gap: "6px",
        padding: "4px 8px",
        borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
        flexWrap: "wrap",
    },
    entityPicker: { width: "220px" },
    viewPicker: { minWidth: "160px", maxWidth: "240px" },
    spacer: { flex: 1 },
    body: { display: "flex", flex: 1, minHeight: 0 },
    left: { display: "flex", flexDirection: "column", minWidth: "320px", borderRight: `1px solid ${tokens.colorNeutralStroke2}` },
    leftScroll: { flex: 1, overflow: "auto", padding: "8px", minHeight: 0 },
    splitter: { width: "5px", cursor: "col-resize", flexShrink: 0, ":hover": { backgroundColor: tokens.colorBrandStroke2 } },
    right: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0 },
    resultsBar: { display: "flex", alignItems: "center", gap: "6px", padding: "2px 8px", borderBottom: `1px solid ${tokens.colorNeutralStroke2}`, flexWrap: "wrap" },
    footer: { display: "flex", alignItems: "center", gap: "6px", padding: "2px 8px", borderTop: `1px solid ${tokens.colorNeutralStroke2}`, flexWrap: "wrap" },
    muted: { color: tokens.colorNeutralForeground3 },
    center: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px", padding: "24px", textAlign: "center" },
    pageSize: { minWidth: "unset", width: "90px" },
    top: { width: "96px" },
    optionsDivider: { margin: "12px 0 8px" },
    options: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" },
    option: { alignItems: "center", gridTemplateColumns: "auto 1fr", columnGap: "6px", "& > label": { paddingTop: 0, paddingBottom: 0 } },
    nowrap: { whiteSpace: "nowrap" },
    stale: { color: tokens.colorPaletteMarigoldForeground2 },
    env: { maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    tabs: { padding: "2px 6px 0", borderBottom: `1px solid ${tokens.colorNeutralStroke2}` },
});

interface Results {
    rows: Record<string, unknown>[];
    page: number;
    moreRecords: boolean;
    elapsedMs: number;
    /** Run from the FetchXML tab without the builder. */
    raw?: { entity: string; columns: ColumnDef[] };
    /** Row cap that was applied (fetch top). */
    top?: number;
}

const PAGE_SIZES = [50, 100, 250, 500, 1000, 5000];
/** Dataverse rejects fetch top above 5000. */
const MAX_TOP = 5000;
const MAX_EXPORT = 100_000;

export function App() {
    const s = useStyles();
    const [connection, setConnection] = useState<ConnectionInfo | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const entities = useEntities(reloadKey);
    const [query, setQuery] = useState<QueryModel>(emptyQuery());
    const details = useEntityDetails(query.entity || undefined);
    const [tab, setTab] = useState<"filters" | "columns" | "fetchxml">("filters");
    const [views, setViews] = useState<SavedView[]>([]);
    const [currentView, setCurrentView] = useState<SavedView | null>(null);
    const [warnings, setWarnings] = useState<string[]>([]);
    const [results, setResults] = useState<Results | null>(null);
    const [running, setRunning] = useState(false);
    const [runError, setRunError] = useState<string>();
    const [lastRunXml, setLastRunXml] = useState("");
    const [total, setTotal] = useState<{ value: number | null; loading: boolean } | null>(null);
    const [pageSize, setPageSize] = useState(100);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [recent, setRecent] = useState<string[]>([]);
    const [showAllTables, setShowAllTables] = useState(false);
    const [showAllColumns, setShowAllColumns] = useState(false);
    const [leftWidth, setLeftWidth] = useState(500);
    const [leftCollapsed, setLeftCollapsed] = useState(false);
    const [saveOpen, setSaveOpen] = useState(false);
    const [exporting, setExporting] = useState<{ done: number } | null>(null);
    const restored = useRef(false);

    // ------------------------------------------------------------ bootstrap
    useEffect(() => {
        getConnection().then(setConnection);
        getSetting<string[]>("recentEntities", []).then(setRecent);
        getSetting<number>("pageSize", 100).then(setPageSize);
        getSetting<boolean>("showAllTables", false).then(setShowAllTables);
        getSetting<boolean>("showAllColumns", false).then(setShowAllColumns);
        getSetting<number>("leftWidth", 500).then(setLeftWidth);

        const onEvent = (_: unknown, payload: { event: string }) => {
            if (!payload?.event?.startsWith("connection:")) return;
            getConnection().then((c) =>
                setConnection((prev) => {
                    if (prev?.id !== c?.id) {
                        clearMetadataCache();
                        setReloadKey((k) => k + 1);
                        setQuery(emptyQuery());
                        setResults(null);
                        setViews([]);
                        setCurrentView(null);
                    }
                    return c;
                }),
            );
        };
        try {
            tb().events.on(onEvent);
        } catch {
            /* events unavailable */
        }
        return () => {
            try {
                tb().events.off(onEvent);
            } catch {
                /* ignore */
            }
        };
    }, []);

    const entityByName = useMemo(() => new Map((entities.data ?? []).map((e) => [e.logicalName, e])), [entities.data]);

    // restore the last query once tables are known
    useEffect(() => {
        if (restored.current || !entities.data) return;
        restored.current = true;
        const demo = isMock && new URLSearchParams(location.search).has("demo");
        (demo ? Promise.resolve(demoQuery()) : getSetting<QueryModel | null>("lastQuery", null)).then((q) => {
            if (q?.entity && entityByName.has(q.entity)) {
                setQuery(q);
                getViews(q.entity).then(setViews);
                if (demo) {
                    autoRun.current = true;
                    const t = new URLSearchParams(location.search).get("tab");
                    if (t === "columns" || t === "fetchxml") setTab(t);
                }
            }
        });
    }, [entities.data, entityByName]);

    // dev only: `npm run dev` + ?demo runs the seeded query straight away
    const autoRun = useRef(false);
    useEffect(() => {
        if (autoRun.current && query.entity && details.data) {
            autoRun.current = false;
            run(1);
        }
    });

    const debouncedQuery = useDebounced(query, 800);
    useEffect(() => {
        if (restored.current && debouncedQuery.entity) setSetting("lastQuery", debouncedQuery);
    }, [debouncedQuery]);

    // ------------------------------------------------------------ derived
    const linkDetails = useManyDetails([...query.columnLinks.map((l) => l.entity), ...linkedEntities(query.filter)]);
    const allDetails = useMemo(() => {
        const m = new Map(linkDetails);
        if (details.data) m.set(details.data.entity.logicalName, details.data);
        return m;
    }, [linkDetails, details.data]);

    const generatedXml = useMemo(() => buildFetchXml(query), [query]);
    const stale = !!results && !results.raw && lastRunXml !== "" && lastRunXml !== generatedXml;

    const entityItems = useMemo<ComboItem[]>(() => {
        const list = (entities.data ?? []).filter((e) => showAllTables || (e.validForAdvancedFind && !e.isIntersect));
        const recentSet = new Set(recent);
        return [
            ...recent.map((r) => entityByName.get(r)).filter((e): e is NonNullable<typeof e> => !!e).map((e) => ({ key: e.logicalName, text: e.displayName, secondary: e.logicalName, group: "Recent" })),
            ...list.filter((e) => !recentSet.has(e.logicalName)).map((e) => ({ key: e.logicalName, text: e.displayName, secondary: e.logicalName, group: "All tables" })),
        ];
    }, [entities.data, showAllTables, recent, entityByName]);

    const gridColumns = useMemo<GridColumn[]>(() => {
        if (results?.raw) return results.raw.columns.map((def) => ({ def, label: def.alias ? `${def.alias}.${def.attribute}` : def.attribute, entity: results.raw!.entity, isPrimaryName: false, align: "left" }));
        const d = details.data;
        return query.columns.map((def) => {
            const link = def.alias ? query.columnLinks.find((l) => l.alias === def.alias) : undefined;
            const entity = link ? link.entity : query.entity;
            const a = allDetails.get(entity)?.byName.get(def.attribute);
            return { def, label: columnLabel(def, query, allDetails, d), entity, isPrimaryName: !!a?.isPrimaryName, align: a?.kind === "number" ? "right" : "left" };
        });
    }, [results?.raw, query, details.data, allDetails]);

    // ------------------------------------------------------------ actions
    const selectEntity = useCallback(
        async (name: string, opts: { keepFilter?: boolean } = {}) => {
            setResults(null);
            setRunError(undefined);
            setTotal(null);
            setSelected(new Set());
            setWarnings([]);
            setCurrentView(null);
            const nextRecent = [name, ...recent.filter((r) => r !== name)].slice(0, 8);
            setRecent(nextRecent);
            setSetting("recentEntities", nextRecent);
            const base = emptyQuery(name);
            setQuery(opts.keepFilter ? { ...base, filter: query.filter } : base);
            try {
                const [d, v] = await Promise.all([getEntityDetails(name), getViews(name)]);
                setViews(v);
                // start with the default view's columns, like the classic Advanced Find
                const def = v.find((x) => x.kind === "system" && x.isDefault) ?? v.find((x) => x.kind === "system");
                let cols: QueryModel | null = null;
                if (def) {
                    try {
                        cols = parseFetchXml(def.fetchXml, def.layoutXml).query;
                    } catch {
                        cols = null;
                    }
                }
                setQuery((q) => {
                    if (q.entity !== name) return q;
                    if (cols && cols.columns.length) return { ...q, columns: cols.columns, columnLinks: cols.columnLinks, sorts: cols.sorts };
                    const fallback = [d.entity.primaryName, "createdon"].filter((a) => a && d.byName.has(a));
                    return { ...q, columns: fallback.map((attribute) => ({ id: newId("c"), alias: null, attribute })), sorts: d.entity.primaryName ? [{ alias: null, attribute: d.entity.primaryName, descending: false }] : [] };
                });
            } catch (e) {
                notify("Could not load table", errorMessage(e), "error");
            }
        },
        [recent, query.filter],
    );

    const loadView = (v: SavedView) => {
        try {
            const r = parseFetchXml(v.fetchXml, v.layoutXml);
            setQuery(r.query);
            setWarnings(r.warnings);
            setCurrentView(v);
            setResults(null);
            setTotal(null);
            if (r.warnings.length) setTab("fetchxml");
        } catch (e) {
            notify("Could not load view", errorMessage(e), "error");
        }
    };

    const run = useCallback(
        async (page = 1, q: QueryModel = query) => {
            if (!q.entity) return;
            const d = await getEntityDetails(q.entity).catch(() => undefined);
            const xml = buildFetchXml(q, { pageSize, page, ensureAttributes: d ? [d.entity.primaryId] : [] });
            setRunning(true);
            setRunError(undefined);
            const t0 = performance.now();
            try {
                const r = await runFetch(xml, pageSize);
                // a top cap returns everything in one response: no further pages
                const more = q.top ? false : r.moreRecords;
                setResults({ rows: r.rows, page, moreRecords: more, elapsedMs: performance.now() - t0, top: q.top });
                setLastRunXml(buildFetchXml(q));
                if (page === 1) setSelected(new Set());
                if (page === 1 && d) {
                    const maybeMore = q.top ? r.rows.length >= q.top : r.moreRecords;
                    if (!maybeMore) setTotal({ value: r.rows.length, loading: false });
                    else {
                        setTotal({ value: null, loading: true });
                        countRows(q.entity, d.entity.primaryId, buildFilterXml(q))
                            .then((n) => setTotal({ value: n, loading: false }))
                            .catch(() => setTotal(null));
                    }
                }
            } catch (e) {
                setRunError(errorMessage(e));
            } finally {
                setRunning(false);
            }
        },
        [query, pageSize],
    );

    const runRaw = async (xml: string) => {
        setRunning(true);
        setRunError(undefined);
        setTotal(null);
        const t0 = performance.now();
        try {
            const entity = xml.match(/<entity\s+name=["']([^"']+)["']/i)?.[1] ?? "";
            const r = await runFetch(xml);
            const keys: string[] = [];
            for (const row of r.rows.slice(0, 50))
                for (const k of Object.keys(row)) if (!k.includes("@") && !keys.includes(k)) keys.push(k);
            const columns: ColumnDef[] = keys.map((k) => {
                const m = k.match(/^_(.+)_value$/);
                const dot = k.indexOf(".");
                return dot > 0 ? { id: k, alias: k.slice(0, dot), attribute: k.slice(dot + 1) } : { id: k, alias: null, attribute: m ? m[1] : k };
            });
            setResults({ rows: r.rows, page: 1, moreRecords: false, elapsedMs: performance.now() - t0, raw: { entity, columns } });
        } catch (e) {
            setRunError(errorMessage(e));
        } finally {
            setRunning(false);
        }
    };

    const applyXml = (xml: string) => {
        try {
            const r = parseFetchXml(xml);
            if (r.query.entity !== query.entity && !entityByName.has(r.query.entity)) throw new Error(`Unknown table "${r.query.entity}".`);
            if (r.query.entity !== query.entity) getViews(r.query.entity).then(setViews);
            setQuery(r.query);
            setWarnings(r.warnings);
            setCurrentView(null);
            notify("FetchXML loaded", r.warnings.length ? `${r.warnings.length} part(s) could not be represented.` : "The builder now reflects your FetchXML.", r.warnings.length ? "warning" : "success");
        } catch (e) {
            notify("Invalid FetchXML", errorMessage(e), "error");
        }
    };

    const onSort = (col: ColumnDef, additive: boolean) => {
        if (results?.raw) return;
        const existing = query.sorts.find((x) => x.alias === col.alias && x.attribute === col.attribute);
        let sorts;
        if (additive) {
            sorts = existing ? query.sorts.map((x) => (x === existing ? { ...x, descending: !x.descending } : x)) : [...query.sorts, { alias: col.alias, attribute: col.attribute, descending: false }];
        } else {
            sorts = [{ alias: col.alias, attribute: col.attribute, descending: existing && query.sorts.length === 1 ? !existing.descending : false }];
        }
        const q = { ...query, sorts };
        setQuery(q);
        run(1, q);
    };

    const onResize = (col: ColumnDef, width: number) => {
        if (results?.raw) {
            setResults({ ...results, raw: { ...results.raw, columns: results.raw.columns.map((c) => (c.id === col.id ? { ...c, width } : c)) } });
            return;
        }
        setQuery((q) => ({ ...q, columns: q.columns.map((c) => (c.id === col.id ? { ...c, width } : c)) }));
    };

    const copy = async (text: string, what: string) => {
        try {
            await tb().utils.copyToClipboard(text);
            notify("Copied", what, "success");
        } catch (e) {
            notify("Copy failed", errorMessage(e), "error");
        }
    };

    const rowsForAction = () => (results ? (selected.size ? results.rows.filter((r) => selected.has(String(r[details.data?.entity.primaryId ?? ""]))) : results.rows) : []);

    const exportCsv = async (all: boolean) => {
        if (!results) return;
        let rows = results.rows;
        if (all && !results.raw) {
            const d = details.data;
            if (!d) return;
            rows = [];
            setExporting({ done: 0 });
            try {
                for (let page = 1; ; page++) {
                    const r = await runFetch(buildFetchXml(query, { pageSize: 5000, page, ensureAttributes: [d.entity.primaryId] }), 5000);
                    rows.push(...r.rows);
                    setExporting({ done: rows.length });
                    if (query.top || !r.moreRecords || rows.length >= MAX_EXPORT) break;
                }
            } catch (e) {
                notify("Export failed", errorMessage(e), "error");
                setExporting(null);
                return;
            }
            setExporting(null);
        }
        const csv = "﻿" + serialize(gridColumns, rows, ",");
        const name = `${query.entity || results.raw?.entity || "export"}-${new Date().toISOString().slice(0, 10)}.csv`;
        const path = await tb().fileSystem.saveFile(name, csv);
        if (path) notify("Exported", `${rows.length.toLocaleString()} rows saved to ${path}`, "success");
    };

    const layoutXml = () => {
        const d = details.data;
        if (!d) return "";
        const cells = query.columns.map((c) => `<cell name="${c.alias ? `${c.alias}.` : ""}${c.attribute}" width="${Math.round(c.width ?? 150)}" />`).join("");
        return `<grid name="resultset" object="${d.entity.objectTypeCode}" jump="${d.entity.primaryName}" select="1" icon="1" preview="1"><row name="result" id="${d.entity.primaryId}">${cells}</row></grid>`;
    };

    const saveView = async (name: string, overwrite: boolean) => {
        const d = details.data;
        if (!d) return;
        try {
            const xml = buildFetchXml(query, { ensureAttributes: [d.entity.primaryId] });
            const id = await savePersonalView(query.entity, name, xml, layoutXml(), overwrite && currentView?.kind === "personal" ? currentView.id : undefined);
            const v = await getViews(query.entity);
            setViews(v);
            setCurrentView(v.find((x) => x.id === id) ?? null);
            notify("View saved", `"${name}" is available as a personal view in model-driven apps.`, "success");
            setSaveOpen(false);
        } catch (e) {
            notify("Could not save view", errorMessage(e), "error");
        }
    };

    const importFile = async () => {
        try {
            const path = await tb().fileSystem.selectPath({ type: "file", title: "Open FetchXML", filters: [{ name: "FetchXML", extensions: ["xml", "txt"] }] });
            if (!path) return;
            applyXml(await tb().fileSystem.readText(path));
        } catch (e) {
            notify("Could not open file", errorMessage(e), "error");
        }
    };

    // keyboard: Ctrl+Enter runs
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                run(1);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [run]);

    const startSplit = (e: React.MouseEvent) => {
        e.preventDefault();
        const startX = e.clientX;
        const startW = leftWidth;
        let w = startW;
        const move = (ev: MouseEvent) => {
            w = Math.min(Math.max(320, startW + ev.clientX - startX), window.innerWidth - 300);
            setLeftWidth(w);
        };
        const up = () => {
            window.removeEventListener("mousemove", move);
            window.removeEventListener("mouseup", up);
            setSetting("leftWidth", w);
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
    };

    // filter edits also add the condition's column to the results (only when the column is chosen)
    const onFilterChange = useCallback(
        (g: GroupNode) => {
            const root = details.data;
            const isParentLink = (l: LinkNode) => {
                const lookup = root?.byName.get(l.to);
                return !l.intersect && !!lookup && (lookup.kind === "lookup" || lookup.kind === "owner") && entityByName.get(l.entity)?.primaryId === l.from;
            };
            setQuery((q) => withConditionColumns(q, g, isParentLink));
        },
        [details.data, entityByName],
    );

    const ctx: AppCtx = useMemo(() => ({ entities: entities.data ?? [], entityByName, connection, showAllColumns }), [entities.data, entityByName, connection, showAllColumns]);

    // ------------------------------------------------------------ render
    if (entities.error) {
        return (
            <div className={s.center}>
                <MessageBar intent="error">
                    <MessageBarBody>
                        <MessageBarTitle>Could not load tables</MessageBarTitle>
                        {entities.error}
                    </MessageBarBody>
                </MessageBar>
                <Button icon={<ArrowClockwiseRegular />} onClick={() => { clearMetadataCache(); setReloadKey((k) => k + 1); }}>
                    Retry
                </Button>
            </div>
        );
    }

    const conditionCount = countConditions(query.filter);
    const primaryId = results?.raw ? "" : (details.data?.entity.primaryId ?? "");
    const resultEntity = results?.raw?.entity ?? query.entity;

    return (
        <AppContext.Provider value={ctx}>
            <div className={s.root}>
                {/* ---------------------------------------------------- header */}
                <div className={s.header}>
                    <SearchCombo
                        className={s.entityPicker}
                        items={entityItems}
                        value={query.entity}
                        onChange={(n) => n !== query.entity && selectEntity(n)}
                        placeholder={entities.loading ? "Loading tables…" : "Look for: choose a table"}
                        disabled={entities.loading}
                        aria-label="Table"
                    />
                    <Dropdown
                        size="small"
                        className={s.viewPicker}
                        placeholder={query.entity ? (views.length ? "Use saved view…" : "No views") : "Use saved view…"}
                        disabled={!views.length}
                        value={currentView?.name ?? ""}
                        selectedOptions={currentView ? [currentView.id] : []}
                        onOptionSelect={(_, d) => {
                            const v = views.find((x) => x.id === d.optionValue);
                            if (v) loadView(v);
                        }}
                        aria-label="Saved view"
                        listbox={{ style: { maxHeight: 420 } }}
                    >
                        {views.some((v) => v.kind === "personal") && <Option disabled value="__p" text="My views">My views</Option>}
                        {views.filter((v) => v.kind === "personal").map((v) => (
                            <Option key={v.id} value={v.id} text={v.name}>
                                {v.name}
                            </Option>
                        ))}
                        {views.some((v) => v.kind === "system") && <Option disabled value="__s" text="System views">System views</Option>}
                        {views.filter((v) => v.kind === "system").map((v) => (
                            <Option key={v.id} value={v.id} text={v.name}>
                                {v.name}
                                {v.isDefault ? " (default)" : ""}
                            </Option>
                        ))}
                    </Dropdown>
                    <Tooltip content={currentView?.kind === "personal" ? `Save changes to "${currentView.name}" or save as a new personal view` : "Save as a personal view"} relationship="description">
                        <Button size="small" appearance="subtle" icon={<SaveRegular />} disabled={!details.data} onClick={() => setSaveOpen(true)}>
                            Save view
                        </Button>
                    </Tooltip>
                    <Toolbar size="small">
                        <ToolbarButton icon={<AddRegular />} disabled={!query.entity} onClick={() => selectEntity(query.entity)}>
                            New
                        </ToolbarButton>
                        <Tooltip content="Run query (Ctrl+Enter)" relationship="label">
                            <ToolbarButton appearance="primary" icon={running ? <Spinner size="extra-tiny" /> : <PlayRegular />} disabled={!query.entity || running} onClick={() => run(1)}>
                                Results
                            </ToolbarButton>
                        </Tooltip>
                    </Toolbar>
                    <span className={s.spacer} />
                    {connection && (
                        <Tooltip content={connection.url} relationship="description">
                            <Badge appearance="tint" color={connection.environment === "Production" ? "danger" : "informative"} className={s.env}>
                                {connection.name}
                                {isMock ? " (mock)" : ""}
                            </Badge>
                        </Tooltip>
                    )}
                    <Menu>
                        <MenuTrigger disableButtonEnhancement>
                            <Button size="small" appearance="subtle" icon={<SettingsRegular />} aria-label="Options" />
                        </MenuTrigger>
                        <MenuPopover>
                            <MenuList
                                checkedValues={{ opts: [...(showAllTables ? ["tables"] : []), ...(showAllColumns ? ["columns"] : [])] }}
                                onCheckedValueChange={(_, d) => {
                                    const t = d.checkedItems.includes("tables");
                                    const c = d.checkedItems.includes("columns");
                                    setShowAllTables(t);
                                    setShowAllColumns(c);
                                    setSetting("showAllTables", t);
                                    setSetting("showAllColumns", c);
                                }}
                            >
                                <MenuItemCheckbox name="opts" value="tables">
                                    Show tables hidden from Advanced Find
                                </MenuItemCheckbox>
                                <MenuItemCheckbox name="opts" value="columns">
                                    Show columns hidden from Advanced Find
                                </MenuItemCheckbox>
                                <MenuDivider />
                                <MenuItem icon={<ArrowClockwiseRegular />} onClick={() => { clearMetadataCache(); setReloadKey((k) => k + 1); }}>
                                    Reload metadata
                                </MenuItem>
                            </MenuList>
                        </MenuPopover>
                    </Menu>
                </div>

                {/* ---------------------------------------------------- body */}
                <div className={s.body}>
                    {!leftCollapsed && (
                        <>
                            <div className={s.left} style={{ width: leftWidth }}>
                                <div className={s.tabs}>
                                    <TabList size="small" selectedValue={tab} onTabSelect={(_, d) => setTab(d.value as typeof tab)}>
                                        <Tab value="filters" icon={<FilterRegular />}>
                                            Filters {conditionCount > 0 && <CounterBadge size="small" appearance="filled" count={conditionCount} />}
                                        </Tab>
                                        <Tab value="columns" icon={<TableRegular />}>
                                            Columns {query.columns.length > 0 && <CounterBadge size="small" appearance="ghost" color="informative" count={query.columns.length} />}
                                        </Tab>
                                        <Tab value="fetchxml" icon={<CodeRegular />}>
                                            FetchXML
                                        </Tab>
                                        <span className={s.spacer} />
                                        <Tooltip content="Hide query panel" relationship="label">
                                            <Button appearance="subtle" size="small" icon={<PanelLeftContractRegular />} onClick={() => setLeftCollapsed(true)} />
                                        </Tooltip>
                                    </TabList>
                                </div>
                                <div className={s.leftScroll}>
                                    {tab === "fetchxml" ? (
                                        <FetchXmlPanel
                                            generated={generatedXml}
                                            warnings={warnings}
                                            onApply={applyXml}
                                            onRunRaw={runRaw}
                                            onCopy={(x) => copy(x, "FetchXML copied to clipboard")}
                                            onSaveFile={async (x) => {
                                                const p = await tb().fileSystem.saveFile(`${query.entity || "query"}.xml`, x);
                                                if (p) notify("Saved", p, "success");
                                            }}
                                            onImportFile={importFile}
                                        />
                                    ) : !query.entity ? (
                                        <div className={s.center}>
                                            <DocumentTableRegular fontSize={48} className={s.muted} />
                                            <Text>Choose a table to look for, or start from a saved view.</Text>
                                            <Caption1 className={s.muted}>You can also paste FetchXML in the FetchXML tab.</Caption1>
                                        </div>
                                    ) : details.loading && !details.data ? (
                                        <Spinner label="Loading columns and relationships…" />
                                    ) : details.error ? (
                                        <MessageBar intent="error">
                                            <MessageBarBody>{details.error}</MessageBarBody>
                                        </MessageBar>
                                    ) : details.data ? (
                                        tab === "filters" ? (
                                            <>
                                                <FilterEditor group={query.filter} details={details.data} onChange={onFilterChange} />
                                                <Divider className={s.optionsDivider} />
                                                <div className={s.options}>
                                                    <Field label="Top" orientation="horizontal" size="small" className={s.option}>
                                                        <Tooltip content={`Only return the first X rows (max ${MAX_TOP.toLocaleString()}). Leave empty for all rows, paged.`} relationship="description">
                                                            <Input
                                                                className={s.top}
                                                                size="small"
                                                                type="number"
                                                                min={1}
                                                                max={MAX_TOP}
                                                                placeholder="All rows"
                                                                value={query.top ? String(query.top) : ""}
                                                                onChange={(_, d) => {
                                                                    const n = Math.floor(Number(d.value));
                                                                    setQuery((q) => ({ ...q, top: d.value.trim() && n > 0 ? Math.min(n, MAX_TOP) : undefined }));
                                                                }}
                                                                aria-label="Top rows"
                                                            />
                                                        </Tooltip>
                                                    </Field>
                                                    <Field label="Sort by" orientation="horizontal" size="small" className={s.option}>
                                                        <SortBy
                                                            query={query}
                                                            details={details.data}
                                                            linkDetails={allDetails}
                                                            onChange={(sorts) => {
                                                                const q = { ...query, sorts };
                                                                setQuery(q);
                                                                if (results && !results.raw) run(1, q);
                                                            }}
                                                        />
                                                    </Field>
                                                </div>
                                            </>
                                        ) : (
                                            <ColumnsPanel query={query} details={details.data} onChange={setQuery} />
                                        )
                                    ) : null}
                                </div>
                            </div>
                            <div className={s.splitter} onMouseDown={startSplit} role="separator" aria-orientation="vertical" />
                        </>
                    )}

                    {/* ------------------------------------------------ results */}
                    <div className={s.right}>
                        <div className={s.resultsBar}>
                            {leftCollapsed && (
                                <Tooltip content="Show query panel" relationship="label">
                                    <Button appearance="subtle" size="small" icon={<PanelLeftExpandRegular />} onClick={() => setLeftCollapsed(false)} />
                                </Tooltip>
                            )}
                            <Text weight="semibold">Results</Text>
                            {results && (
                                <Caption1 className={s.muted}>
                                    {results.rows.length.toLocaleString()} rows on this page · {Math.round(results.elapsedMs)} ms
                                </Caption1>
                            )}
                            {stale && <Caption1 className={s.stale}>Query changed: press Results to refresh</Caption1>}
                            <span className={s.spacer} />
                            <Toolbar size="small">
                                <Menu>
                                    <MenuTrigger disableButtonEnhancement>
                                        <ToolbarButton icon={<CopyRegular />} disabled={!results?.rows.length}>
                                            Copy
                                        </ToolbarButton>
                                    </MenuTrigger>
                                    <MenuPopover>
                                        <MenuList>
                                            <MenuItem onClick={() => copy(serialize(gridColumns, rowsForAction(), "\t"), "Rows copied: paste into Excel")}>
                                                {selected.size ? `Copy ${selected.size} selected rows` : "Copy this page"} (for Excel)
                                            </MenuItem>
                                            {primaryId && (
                                                <MenuItem onClick={() => copy(rowsForAction().map((r) => String(r[primaryId])).join("\n"), "IDs copied")}>
                                                    Copy {selected.size ? "selected" : "page"} IDs
                                                </MenuItem>
                                            )}
                                            <MenuItem onClick={() => copy(results?.raw ? "" : buildFetchXml(query), "FetchXML copied")}>Copy FetchXML</MenuItem>
                                        </MenuList>
                                    </MenuPopover>
                                </Menu>
                                <Menu>
                                    <MenuTrigger disableButtonEnhancement>
                                        <ToolbarButton icon={<ArrowDownloadRegular />} disabled={!results?.rows.length || !!exporting}>
                                            Export
                                        </ToolbarButton>
                                    </MenuTrigger>
                                    <MenuPopover>
                                        <MenuList>
                                            <MenuGroup>
                                                <MenuGroupHeader>CSV (opens in Excel)</MenuGroupHeader>
                                                <MenuItem onClick={() => exportCsv(false)}>This page</MenuItem>
                                                {!results?.raw && <MenuItem onClick={() => exportCsv(true)}>All matching rows (up to {MAX_EXPORT.toLocaleString()})</MenuItem>}
                                            </MenuGroup>
                                        </MenuList>
                                    </MenuPopover>
                                </Menu>
                                <Tooltip content="Open selected rows in the browser" relationship="label">
                                    <ToolbarButton
                                        icon={<OpenRegular />}
                                        disabled={!selected.size || selected.size > 10}
                                        onClick={() => [...selected].forEach((id) => openRecord(connection, resultEntity, id))}
                                    >
                                        Open
                                    </ToolbarButton>
                                </Tooltip>
                            </Toolbar>
                        </div>

                        {exporting && <ProgressBar thickness="medium" />}
                        {exporting && <Caption1 style={{ padding: "2px 12px" }}>Exporting… {exporting.done.toLocaleString()} rows fetched</Caption1>}
                        {running && <ProgressBar thickness="medium" />}

                        {runError ? (
                            <div style={{ padding: 12 }}>
                                <MessageBar intent="error">
                                    <MessageBarBody>
                                        <MessageBarTitle>Query failed</MessageBarTitle>
                                        {runError}
                                    </MessageBarBody>
                                </MessageBar>
                            </div>
                        ) : results ? (
                            <ResultsGrid
                                columns={gridColumns}
                                rows={results.rows}
                                rootEntity={resultEntity}
                                primaryId={primaryId}
                                sorts={results.raw ? [] : query.sorts}
                                rowOffset={(results.page - 1) * pageSize}
                                selected={selected}
                                onSelectedChange={setSelected}
                                onSort={onSort}
                                onResize={onResize}
                                onOpen={(entity, id) => openRecord(connection, entity, id)}
                            />
                        ) : (
                            <div className={s.center}>
                                <PlayRegular fontSize={40} className={s.muted} />
                                <Text>{query.entity ? "Build your query, then press Results (Ctrl+Enter)." : "Pick a table to get started."}</Text>
                            </div>
                        )}

                        {results && !results.raw && (
                            <div className={s.footer}>
                                <Button size="small" appearance="subtle" icon={<ChevronLeftRegular />} disabled={results.page <= 1 || running} onClick={() => run(results.page - 1)} aria-label="Previous page" />
                                <Caption1>Page {results.page}</Caption1>
                                <Button size="small" appearance="subtle" icon={<ChevronRightRegular />} disabled={!results.moreRecords || running} onClick={() => run(results.page + 1)} aria-label="Next page" />
                                <Divider vertical style={{ height: 16, flexGrow: 0 }} />
                                <Caption1>Rows per page</Caption1>
                                    <Dropdown
                                        className={s.pageSize}
                                        size="small"
                                        value={String(pageSize)}
                                        selectedOptions={[String(pageSize)]}
                                        onOptionSelect={(_, d) => {
                                            const n = Number(d.optionValue);
                                            setPageSize(n);
                                            setSetting("pageSize", n);
                                        }}
                                    >
                                        {PAGE_SIZES.map((n) => (
                                            <Option key={n} value={String(n)}>
                                                {String(n)}
                                            </Option>
                                        ))}
                                    </Dropdown>
                                <span className={s.spacer} />
                                {selected.size > 0 && <Caption1>{selected.size} selected</Caption1>}
                                <NumberSymbolRegular className={s.muted} />
                                <Caption1>
                                    {total?.loading
                                        ? "Counting…"
                                        : results.top && results.rows.length >= results.top
                                          ? `Top ${results.top.toLocaleString()} of ${total?.value === null || !total ? "50,000+" : total.value.toLocaleString()} matching rows`
                                          : total
                                            ? total.value === null
                                                ? "More than 50,000 rows"
                                                : `${total.value.toLocaleString()} total rows`
                                            : ""}
                                </Caption1>
                            </div>
                        )}
                    </div>
                </div>

                <SaveViewDialog open={saveOpen} onClose={() => setSaveOpen(false)} current={currentView} entityName={details.data?.entity.displayName ?? ""} onSave={saveView} />
            </div>
        </AppContext.Provider>
    );
}

function SaveViewDialog(props: { open: boolean; onClose: () => void; current: SavedView | null; entityName: string; onSave: (name: string, overwrite: boolean) => Promise<void> }) {
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (props.open) setName(props.current?.kind === "personal" ? props.current.name : props.current ? `${props.current.name} (copy)` : `My ${props.entityName} view`);
    }, [props.open, props.current, props.entityName]);
    const canOverwrite = props.current?.kind === "personal";
    const save = async (overwrite: boolean) => {
        setBusy(true);
        await props.onSave(name.trim(), overwrite);
        setBusy(false);
    };
    return (
        <Dialog open={props.open} onOpenChange={(_, d) => !d.open && props.onClose()}>
            <DialogSurface>
                <DialogBody>
                    <DialogTitle>Save as personal view</DialogTitle>
                    <DialogContent>
                        <Field label="View name" required hint="Personal views show up in the view selector of model-driven apps and can be shared from there.">
                            <Input value={name} onChange={(_, d) => setName(d.value)} autoFocus />
                        </Field>
                    </DialogContent>
                    <DialogActions>
                        <Button appearance="secondary" onClick={props.onClose} disabled={busy}>
                            Cancel
                        </Button>
                        {canOverwrite && (
                            <Button appearance="secondary" onClick={() => save(true)} disabled={busy || !name.trim()}>
                                Update "{props.current!.name}"
                            </Button>
                        )}
                        <Button appearance="primary" onClick={() => save(false)} disabled={busy || !name.trim()}>
                            Save as new
                        </Button>
                    </DialogActions>
                </DialogBody>
            </DialogSurface>
        </Dialog>
    );
}

// re-exported for tests / potential reuse
export { cellValue };
export type { EntityDetails };
