import { Button, Caption1, Checkbox, Divider, Input, makeStyles, mergeClasses, Spinner, Subtitle2, tokens, Tooltip } from "@fluentui/react-components";
import { ArrowDownRegular, ArrowSortDownRegular, ArrowSortUpRegular, ArrowUpRegular, DeleteRegular, DismissRegular, ReOrderDotsVerticalRegular, SearchRegular } from "@fluentui/react-icons";
import { useMemo, useState } from "react";
import { useApp } from "../context";
import { newId, type ColumnDef, type ColumnLink, type QueryModel, type SortDef } from "../fetchxml/model";
import { useEntityDetails, useManyDetails } from "../hooks";
import type { EntityDetails } from "../services/types";
import { kindIcon, usableAttributes } from "./attrItems";
import { matchesQuery, SearchCombo, type ComboItem } from "./SearchCombo";

const useStyles = makeStyles({
    root: { display: "flex", flexDirection: "column", gap: "12px", minHeight: 0 },
    section: { display: "flex", flexDirection: "column", gap: "6px" },
    list: { display: "flex", flexDirection: "column", gap: "2px" },
    item: {
        display: "flex",
        alignItems: "center",
        gap: "6px",
        padding: "2px 4px",
        borderRadius: tokens.borderRadiusMedium,
        backgroundColor: tokens.colorNeutralBackground2,
        ":hover": { backgroundColor: tokens.colorNeutralBackground2Hover },
    },
    dragOver: { boxShadow: `inset 0 2px 0 ${tokens.colorBrandStroke1}` },
    grip: { cursor: "grab", color: tokens.colorNeutralForeground3, display: "inline-flex" },
    name: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    source: { color: tokens.colorNeutralForeground3 },
    picker: {
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        border: `1px solid ${tokens.colorNeutralStroke2}`,
        borderRadius: tokens.borderRadiusMedium,
        padding: "8px",
    },
    checklist: { maxHeight: "320px", overflowY: "auto", display: "flex", flexDirection: "column" },
    check: { display: "flex", alignItems: "center", gap: "2px" },
    icon: { display: "inline-flex", color: tokens.colorNeutralForeground3, marginRight: "4px" },
    logical: { color: tokens.colorNeutralForeground3, marginLeft: "6px" },
    row: { display: "flex", gap: "6px", alignItems: "center" },
});

const ROOT = "__root__";

export function columnLabel(col: { alias: string | null; attribute: string }, q: QueryModel, details: Map<string, EntityDetails>, rootDetails?: EntityDetails) {
    if (col.alias === null) return rootDetails?.byName.get(col.attribute)?.displayName ?? col.attribute;
    const link = q.columnLinks.find((l) => l.alias === col.alias);
    const d = link ? details.get(link.entity) : undefined;
    const lookup = link ? (rootDetails?.byName.get(link.to)?.displayName ?? link.to) : col.alias;
    return `${d?.byName.get(col.attribute)?.displayName ?? col.attribute} (${lookup})`;
}

export function ColumnsPanel({ query, details, onChange }: { query: QueryModel; details: EntityDetails; onChange: (q: QueryModel) => void }) {
    const s = useStyles();
    const { entityByName, showAllColumns } = useApp();
    const [source, setSource] = useState(ROOT);
    const [search, setSearch] = useState("");
    const [dragId, setDragId] = useState<string>();
    const [overId, setOverId] = useState<string>();

    const linkDetails = useManyDetails(query.columnLinks.map((l) => l.entity));
    const n1 = useMemo(() => details.relationships.filter((r) => r.type === "N:1"), [details]);

    const sourceItems = useMemo<ComboItem[]>(
        () => [
            { key: ROOT, text: details.entity.displayName, secondary: details.entity.logicalName, group: "This table" },
            ...n1
                .map((r) => ({
                    key: r.schemaName,
                    text: `${details.byName.get(r.to)?.displayName ?? r.to} (${entityByName.get(r.entity)?.displayName ?? r.entity})`,
                    secondary: r.schemaName,
                    group: "Related tables (N:1)",
                }))
                .sort((a, b) => a.text.localeCompare(b.text)),
        ],
        [details, n1, entityByName],
    );

    const rel = n1.find((r) => r.schemaName === source);
    const sourceDetails = useEntityDetails(rel ? rel.entity : details.entity.logicalName);
    const existingLink = rel ? query.columnLinks.find((l) => l.entity === rel.entity && l.to === rel.to && l.from === rel.from) : undefined;
    const alias = rel ? (existingLink?.alias ?? rel.to) : null;

    const sourceAttrs = useMemo(() => usableAttributes(sourceDetails.data, showAllColumns).filter((a) => matchesQuery(search, a.displayName, a.logicalName)), [sourceDetails.data, showAllColumns, search]);
    const selected = new Set(query.columns.filter((c) => c.alias === alias).map((c) => c.attribute));

    const toggle = (attribute: string, on: boolean) => {
        let links = query.columnLinks;
        if (on && rel && !existingLink) {
            const link: ColumnLink = { alias: alias!, relationship: rel.schemaName, entity: rel.entity, from: rel.from, to: rel.to };
            links = [...links, link];
        }
        const columns = on ? [...query.columns, { id: newId("c"), alias, attribute }] : query.columns.filter((c) => !(c.alias === alias && c.attribute === attribute));
        const sorts = on ? query.sorts : query.sorts.filter((x) => !(x.alias === alias && x.attribute === attribute));
        onChange(prune({ ...query, columns, columnLinks: links, sorts }));
    };

    const move = (id: string, to: number) => {
        const cols = [...query.columns];
        const from = cols.findIndex((c) => c.id === id);
        if (from < 0 || to < 0 || to >= cols.length) return;
        const [c] = cols.splice(from, 1);
        cols.splice(to, 0, c);
        onChange({ ...query, columns: cols });
    };

    const label = (c: { alias: string | null; attribute: string }) => columnLabel(c, query, linkDetails, details);

    return (
        <div className={s.root}>
            <div className={s.section}>
                <Subtitle2>Columns in result ({query.columns.length})</Subtitle2>
                {query.columns.length === 0 && <Caption1 className={s.source}>No columns selected. Pick some below.</Caption1>}
                <div className={s.list}>
                    {query.columns.map((c, i) => (
                        <div
                            key={c.id}
                            className={mergeClasses(s.item, overId === c.id && dragId !== c.id && s.dragOver)}
                            draggable
                            onDragStart={() => setDragId(c.id)}
                            onDragOver={(e) => {
                                e.preventDefault();
                                setOverId(c.id);
                            }}
                            onDragEnd={() => {
                                setDragId(undefined);
                                setOverId(undefined);
                            }}
                            onDrop={() => {
                                if (dragId) move(dragId, i);
                                setDragId(undefined);
                                setOverId(undefined);
                            }}
                        >
                            <span className={s.grip}>
                                <ReOrderDotsVerticalRegular />
                            </span>
                            <span className={s.name} title={`${c.alias ? c.alias + "." : ""}${c.attribute}`}>
                                {label(c)}
                            </span>
                            <Tooltip content="Move up" relationship="label">
                                <Button size="small" appearance="subtle" icon={<ArrowUpRegular />} disabled={i === 0} onClick={() => move(c.id, i - 1)} />
                            </Tooltip>
                            <Tooltip content="Move down" relationship="label">
                                <Button size="small" appearance="subtle" icon={<ArrowDownRegular />} disabled={i === query.columns.length - 1} onClick={() => move(c.id, i + 1)} />
                            </Tooltip>
                            <Tooltip content="Remove column" relationship="label">
                                <Button size="small" appearance="subtle" icon={<DismissRegular />} onClick={() => toggle2(c)} />
                            </Tooltip>
                        </div>
                    ))}
                </div>
            </div>

            <div className={s.picker}>
                <Subtitle2>Add columns</Subtitle2>
                <SearchCombo size="small" items={sourceItems} value={source} onChange={setSource} placeholder="Table" aria-label="Column source table" />
                <Input size="small" contentBefore={<SearchRegular />} placeholder="Filter columns" value={search} onChange={(_, d) => setSearch(d.value)} />
                {sourceDetails.loading && <Spinner size="tiny" />}
                <div className={s.checklist}>
                    {sourceAttrs.map((a) => (
                        <div className={s.check} key={a.logicalName}>
                            <Checkbox
                                checked={selected.has(a.logicalName)}
                                onChange={(_, d) => toggle(a.logicalName, !!d.checked)}
                                label={
                                    <span>
                                        <span className={s.icon}>{kindIcon(a.kind)}</span>
                                        {a.displayName}
                                        <Caption1 className={s.logical}>{a.logicalName}</Caption1>
                                    </span>
                                }
                            />
                        </div>
                    ))}
                </div>
            </div>

            <Divider />
            <SortEditor query={query} onChange={onChange} label={label} />
        </div>
    );

    function toggle2(c: ColumnDef) {
        const columns = query.columns.filter((x) => x.id !== c.id);
        const sorts = query.sorts.filter((x) => !(x.alias === c.alias && x.attribute === c.attribute));
        onChange(prune({ ...query, columns, sorts }));
    }
}

/** Drop column links that no longer have columns or sorts. */
function prune(q: QueryModel): QueryModel {
    const used = new Set([...q.columns.map((c) => c.alias), ...q.sorts.map((s) => s.alias)]);
    return { ...q, columnLinks: q.columnLinks.filter((l) => used.has(l.alias)) };
}

function SortEditor({ query, onChange, label }: { query: QueryModel; onChange: (q: QueryModel) => void; label: (c: { alias: string | null; attribute: string }) => string }) {
    const s = useStyles();
    const candidates = query.columns.filter((c) => !query.sorts.some((x) => x.alias === c.alias && x.attribute === c.attribute));
    const set = (sorts: SortDef[]) => onChange({ ...query, sorts });
    return (
        <div className={s.section}>
            <Subtitle2>Sort order</Subtitle2>
            <Caption1 className={s.source}>Tip: click a column header in the results to sort; Shift+click adds a secondary sort.</Caption1>
            <div className={s.list}>
                {query.sorts.map((x, i) => (
                    <div className={s.item} key={`${x.alias}.${x.attribute}`}>
                        <span className={s.name}>
                            {i + 1}. {label(x)}
                        </span>
                        <Button
                            size="small"
                            appearance="subtle"
                            icon={x.descending ? <ArrowSortDownRegular /> : <ArrowSortUpRegular />}
                            onClick={() => set(query.sorts.map((y, j) => (j === i ? { ...y, descending: !y.descending } : y)))}
                        >
                            {x.descending ? "Descending" : "Ascending"}
                        </Button>
                        <Button size="small" appearance="subtle" icon={<DeleteRegular />} aria-label="Remove sort" onClick={() => set(query.sorts.filter((_, j) => j !== i))} />
                    </div>
                ))}
            </div>
            {candidates.length > 0 && (
                <div className={s.row}>
                    <SearchCombo
                        size="small"
                        placeholder="Add sort column"
                        items={candidates.map((c) => ({ key: c.id, text: label(c) }))}
                        onChange={(id) => {
                            const c = query.columns.find((x) => x.id === id);
                            if (c) set([...query.sorts, { alias: c.alias, attribute: c.attribute, descending: false }]);
                        }}
                    />
                </div>
            )}
        </div>
    );
}
