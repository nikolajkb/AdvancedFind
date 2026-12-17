import { Badge, Button, makeStyles, Tooltip } from "@fluentui/react-components";
import { ArrowSortDownRegular, ArrowSortUpRegular, DismissRegular } from "@fluentui/react-icons";
import { useMemo } from "react";
import { useApp } from "../context";
import type { QueryModel, SortDef } from "../fetchxml/model";
import type { EntityDetails } from "../services/types";
import { attributeItems, usableAttributes } from "./attrItems";
import { columnLabel } from "./ColumnsPanel";
import { SearchCombo, type ComboItem } from "./SearchCombo";

const useStyles = makeStyles({
    root: { display: "flex", alignItems: "center", gap: "2px" },
    combo: { width: "170px" },
});

const keyOf = (s: { alias: string | null; attribute: string }) => (s.alias ? `${s.alias}.${s.attribute}` : s.attribute);

/**
 * Header control for the primary sort: any column of the table (shown or not) or any related column
 * already in the results. Further sorts stay editable in the Columns tab / with Shift+click.
 */
export function SortBy({ query, details, linkDetails, onChange }: { query: QueryModel; details?: EntityDetails; linkDetails: Map<string, EntityDetails>; onChange: (sorts: SortDef[]) => void }) {
    const s = useStyles();
    const { showAllColumns } = useApp();
    const primary = query.sorts[0];

    const items = useMemo<ComboItem[]>(() => {
        const root = attributeItems(usableAttributes(details, showAllColumns)).map((i) => ({ ...i, group: details?.entity.displayName ?? "This table" }));
        const related = query.columns
            .filter((c) => c.alias !== null)
            .map((c) => ({ key: keyOf(c), text: columnLabel(c, query, linkDetails, details), secondary: keyOf(c), group: "Related columns in results" }));
        return [...root, ...related];
    }, [details, showAllColumns, query, linkDetails]);

    const pick = (key: string) => {
        const dot = key.indexOf(".");
        const next: SortDef = dot > 0 ? { alias: key.slice(0, dot), attribute: key.slice(dot + 1), descending: false } : { alias: null, attribute: key, descending: false };
        // keep the direction when only the column changes; drop it from the secondary sorts if it was there
        const rest = query.sorts.slice(1).filter((x) => keyOf(x) !== key);
        onChange([{ ...next, descending: primary?.descending ?? false }, ...rest]);
    };

    return (
        <div className={s.root}>
            <SearchCombo className={s.combo} size="small" items={items} value={primary ? keyOf(primary) : undefined} onChange={pick} placeholder="Sort by…" disabled={!details} aria-label="Sort by" />
            {primary && (
                <>
                    <Tooltip content={primary.descending ? "Descending: click for ascending" : "Ascending: click for descending"} relationship="label">
                        <Button
                            size="small"
                            appearance="subtle"
                            icon={primary.descending ? <ArrowSortDownRegular /> : <ArrowSortUpRegular />}
                            onClick={() => onChange([{ ...primary, descending: !primary.descending }, ...query.sorts.slice(1)])}
                        />
                    </Tooltip>
                    {query.sorts.length > 1 && (
                        <Tooltip content={`Then by ${query.sorts.slice(1).map((x) => columnLabel(x, query, linkDetails, details)).join(", then ")}. Edit in the Columns tab.`} relationship="description">
                            <Badge size="small" appearance="tint">
                                +{query.sorts.length - 1}
                            </Badge>
                        </Tooltip>
                    )}
                    <Tooltip content="Clear sorting" relationship="label">
                        <Button size="small" appearance="subtle" icon={<DismissRegular />} onClick={() => onChange([])} />
                    </Tooltip>
                </>
            )}
        </div>
    );
}
