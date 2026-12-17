import { Caption1, Checkbox, Link, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { ArrowSortDownRegular, ArrowSortUpRegular, OpenRegular } from "@fluentui/react-icons";
import { useCallback, useRef } from "react";
import type { ColumnDef, SortDef } from "../fetchxml/model";

export interface GridColumn {
    def: ColumnDef;
    label: string;
    /** Logical name of the table the column belongs to. */
    entity: string;
    isPrimaryName: boolean;
    align: "left" | "right";
}

export interface CellValue {
    raw: unknown;
    text: string;
    /** For lookups: [table, id] to open. */
    ref?: { entity: string; id: string };
}

const FORMATTED = "@OData.Community.Display.V1.FormattedValue";
const LOOKUP = "@Microsoft.Dynamics.CRM.lookuplogicalname";

/** Resolve a column's value from a Web API FetchXML row (handles lookups, aliases and formatted values). */
export function cellValue(row: Record<string, unknown>, col: ColumnDef): CellValue {
    const keys = col.alias ? [`${col.alias}.${col.attribute}`, `${col.alias}._${col.attribute}_value`] : [col.attribute, `_${col.attribute}_value`];
    for (const key of keys) {
        if (key in row || `${key}${FORMATTED}` in row) {
            const raw = row[key];
            const f = row[`${key}${FORMATTED}`];
            const lookupEntity = row[`${key}${LOOKUP}`];
            const text = f !== undefined && f !== null ? String(f) : raw === null || raw === undefined ? "" : typeof raw === "object" ? JSON.stringify(raw) : String(raw);
            return { raw, text, ref: lookupEntity && raw ? { entity: String(lookupEntity), id: String(raw) } : undefined };
        }
    }
    return { raw: undefined, text: "" };
}

const useStyles = makeStyles({
    wrap: { overflow: "auto", flex: 1, minHeight: 0, position: "relative" },
    table: { borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed", fontSize: tokens.fontSizeBase200 },
    th: {
        position: "sticky",
        top: 0,
        zIndex: 1,
        backgroundColor: tokens.colorNeutralBackground3,
        borderBottom: `1px solid ${tokens.colorNeutralStroke1}`,
        borderRight: `1px solid ${tokens.colorNeutralStroke2}`,
        textAlign: "left",
        fontWeight: tokens.fontWeightSemibold,
        padding: 0,
        userSelect: "none",
    },
    thInner: { display: "flex", alignItems: "center", gap: "4px", padding: "4px 6px", cursor: "pointer", overflow: "hidden" },
    thText: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 },
    resizer: {
        position: "absolute",
        right: "-3px",
        top: 0,
        bottom: 0,
        width: "6px",
        cursor: "col-resize",
        zIndex: 2,
        ":hover": { backgroundColor: tokens.colorBrandStroke1 },
    },
    td: {
        padding: "2px 6px",
        borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
        borderRight: `1px solid ${tokens.colorNeutralStroke3}`,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
    },
    row: {
        ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
    },
    selected: { backgroundColor: tokens.colorBrandBackground2, ":hover": { backgroundColor: tokens.colorBrandBackground2Hover } },
    checkCell: {
        width: "30px",
        padding: "0 0 0 2px",
        position: "sticky",
        left: 0,
        backgroundColor: "inherit",
        // the default checkbox padding makes every row 32px tall
        "& .fui-Checkbox__indicator": { margin: "2px 4px" },
    },
    num: { width: "40px", color: tokens.colorNeutralForeground3, textAlign: "right" },
    empty: { color: tokens.colorNeutralForeground4 },
    open: { verticalAlign: "middle", marginLeft: "4px" },
    sortIdx: { fontSize: "10px", color: tokens.colorNeutralForeground3 },
});

export function ResultsGrid(props: {
    columns: GridColumn[];
    rows: Record<string, unknown>[];
    rootEntity: string;
    primaryId: string;
    sorts: SortDef[];
    rowOffset: number;
    selected: Set<string>;
    onSelectedChange: (s: Set<string>) => void;
    onSort: (col: ColumnDef, additive: boolean) => void;
    onResize: (col: ColumnDef, width: number) => void;
    onOpen: (entity: string, id: string) => void;
}) {
    const s = useStyles();
    const { columns, rows, sorts, selected } = props;
    const resizing = useRef<{ col: ColumnDef; startX: number; startW: number } | null>(null);

    const startResize = useCallback(
        (e: React.MouseEvent, col: ColumnDef, current: number) => {
            e.preventDefault();
            e.stopPropagation();
            resizing.current = { col, startX: e.clientX, startW: current };
            const move = (ev: MouseEvent) => {
                const r = resizing.current;
                if (r) props.onResize(r.col, Math.max(60, r.startW + ev.clientX - r.startX));
            };
            const up = () => {
                resizing.current = null;
                window.removeEventListener("mousemove", move);
                window.removeEventListener("mouseup", up);
            };
            window.addEventListener("mousemove", move);
            window.addEventListener("mouseup", up);
        },
        [props],
    );

    const ids = rows.map((r) => String(r[props.primaryId] ?? ""));
    const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));
    const someSelected = ids.some((id) => selected.has(id));

    return (
        <div className={s.wrap}>
            <table className={s.table} style={{ width: 70 + columns.reduce((n, c) => n + (c.def.width ?? 160), 0) }}>
                <colgroup>
                    <col style={{ width: 30 }} />
                    <col style={{ width: 40 }} />
                    {columns.map((c) => (
                        <col key={c.def.id} style={{ width: c.def.width ?? 160 }} />
                    ))}
                </colgroup>
                <thead>
                    <tr>
                        <th className={mergeClasses(s.th, s.checkCell)}>
                            <Checkbox
                                size="medium"
                                checked={allSelected ? true : someSelected ? "mixed" : false}
                                onChange={() => props.onSelectedChange(allSelected ? new Set() : new Set(ids))}
                                aria-label="Select all rows"
                            />
                        </th>
                        <th className={s.th}>
                            <div className={s.thInner}>#</div>
                        </th>
                        {columns.map((c) => {
                            const si = sorts.findIndex((x) => x.alias === c.def.alias && x.attribute === c.def.attribute);
                            const sort = si >= 0 ? sorts[si] : undefined;
                            return (
                                <th key={c.def.id} className={s.th} title={`${c.label}\n${c.def.alias ? c.def.alias + "." : ""}${c.def.attribute}\nClick to sort, Shift+click to add a sort`}>
                                    <div className={s.thInner} onClick={(e) => props.onSort(c.def, e.shiftKey)} style={{ justifyContent: c.align === "right" ? "flex-end" : undefined }}>
                                        <span className={s.thText}>{c.label}</span>
                                        {sort && (sort.descending ? <ArrowSortDownRegular /> : <ArrowSortUpRegular />)}
                                        {sort && sorts.length > 1 && <span className={s.sortIdx}>{si + 1}</span>}
                                    </div>
                                    <div className={s.resizer} onMouseDown={(e) => startResize(e, c.def, c.def.width ?? 160)} />
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => {
                        const id = ids[i];
                        const isSel = selected.has(id);
                        return (
                            <tr
                                key={id || i}
                                className={mergeClasses(s.row, isSel && s.selected)}
                                onDoubleClick={() => id && props.onOpen(props.rootEntity, id)}
                                onClick={(e) => {
                                    if (!(e.ctrlKey || e.metaKey)) return;
                                    const next = new Set(selected);
                                    if (isSel) next.delete(id);
                                    else next.add(id);
                                    props.onSelectedChange(next);
                                }}
                            >
                                <td className={mergeClasses(s.td, s.checkCell)}>
                                    <Checkbox
                                        checked={isSel}
                                        onChange={() => {
                                            const next = new Set(selected);
                                            if (isSel) next.delete(id);
                                            else next.add(id);
                                            props.onSelectedChange(next);
                                        }}
                                        aria-label="Select row"
                                    />
                                </td>
                                <td className={mergeClasses(s.td, s.num)}>{props.rowOffset + i + 1}</td>
                                {columns.map((c) => {
                                    const v = cellValue(row, c.def);
                                    return (
                                        <td key={c.def.id} className={s.td} title={v.text} style={{ textAlign: c.align }}>
                                            {c.isPrimaryName && c.def.alias === null && id ? (
                                                <Link onClick={() => props.onOpen(props.rootEntity, id)}>{v.text || <span className={s.empty}>(no name)</span>}</Link>
                                            ) : v.ref ? (
                                                <Link onClick={() => props.onOpen(v.ref!.entity, v.ref!.id)}>
                                                    {v.text}
                                                    <OpenRegular className={s.open} />
                                                </Link>
                                            ) : v.text ? (
                                                v.text
                                            ) : (
                                                <span className={s.empty}>—</span>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {rows.length === 0 && (
                <div style={{ padding: 24, textAlign: "center" }}>
                    <Caption1>No rows match this query.</Caption1>
                </div>
            )}
        </div>
    );
}

/** CSV/TSV serialisation of rows using formatted values. */
export function serialize(columns: GridColumn[], rows: Record<string, unknown>[], sep: "," | "\t"): string {
    const esc = (v: string) => (sep === "," ? (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v) : v.replace(/[\t\r\n]+/g, " "));
    const head = columns.map((c) => esc(c.label)).join(sep);
    const body = rows.map((r) => columns.map((c) => esc(cellValue(r, c.def).text)).join(sep));
    return [head, ...body].join("\r\n");
}
