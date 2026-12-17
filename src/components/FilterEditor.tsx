import {
    Button,
    Caption1,
    Dropdown,
    makeStyles,
    Menu,
    MenuItem,
    MenuList,
    MenuPopover,
    MenuTrigger,
    mergeClasses,
    Option,
    Popover,
    PopoverSurface,
    PopoverTrigger,
    Spinner,
    Text,
    tokens,
    Tooltip,
} from "@fluentui/react-components";
import { AddRegular, BranchForkRegular, CopyRegular, DeleteRegular, GroupRegular, MoreHorizontalRegular, TableSimpleRegular } from "@fluentui/react-icons";
import { useMemo, useState } from "react";
import { useApp } from "../context";
import { isConditionComplete } from "../fetchxml/build";
import { emptyGroup, newId, type ConditionNode, type FilterChild, type GroupNode, type LinkNode, type RelatedMatch } from "../fetchxml/model";
import { defaultOperator, findOperator, operatorsFor } from "../fetchxml/operators";
import { useEntityDetails } from "../hooks";
import type { EntityDetails, RelationshipInfo } from "../services/types";
import { attributeItems, usableAttributes } from "./attrItems";
import { SearchCombo, type ComboItem } from "./SearchCombo";
import { ValueEditor } from "./ValueEditor";

const DEPTH_COLORS = [tokens.colorBrandStroke1, tokens.colorPaletteBerryBorderActive, tokens.colorPaletteTealBorderActive, tokens.colorPaletteMarigoldBorderActive, tokens.colorPaletteLavenderBorderActive];

const useStyles = makeStyles({
    group: {
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        paddingLeft: "8px",
        borderLeft: `3px solid ${tokens.colorBrandStroke1}`,
    },
    groupHeader: { display: "flex", alignItems: "center", gap: "6px", minHeight: "26px" },
    groupType: { minWidth: "unset", width: "170px" },
    spacer: { flex: 1 },
    footer: { display: "flex", gap: "4px", flexWrap: "wrap" },
    condition: {
        display: "flex",
        gap: "4px",
        alignItems: "flex-start",
        flexWrap: "wrap",
        padding: "3px 4px",
        borderRadius: tokens.borderRadiusMedium,
        backgroundColor: tokens.colorNeutralBackground2,
        ":hover": { backgroundColor: tokens.colorNeutralBackground2Hover },
    },
    incomplete: { outline: `1px dashed ${tokens.colorPaletteMarigoldBorderActive}` },
    attr: { flex: "1 1 120px", minWidth: "105px", maxWidth: "240px" },
    op: { flex: "1 1 110px", minWidth: "100px", maxWidth: "200px" },
    value: { flex: "2 1 130px", minWidth: "110px", display: "flex" },
    actions: { display: "flex", marginLeft: "auto" },
    link: {
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        padding: "6px",
        borderRadius: tokens.borderRadiusMedium,
        border: `1px solid ${tokens.colorNeutralStroke2}`,
        backgroundColor: tokens.colorNeutralBackground1,
    },
    linkHeader: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" },
    linkMatch: { minWidth: "unset", width: "200px" },
    muted: { color: tokens.colorNeutralForeground3 },
    empty: { color: tokens.colorNeutralForeground3, padding: "6px 2px" },
    relPopover: { width: "380px", display: "flex", flexDirection: "column", gap: "8px" },
});

const MATCH_LABELS: Record<RelatedMatch, string> = {
    any: "Has related rows matching",
    "not any": "Has no related rows matching",
    all: "All related rows match",
    "not all": "Not all related rows match",
};

export interface FilterEditorProps {
    group: GroupNode;
    details: EntityDetails;
    onChange: (g: GroupNode) => void;
    onRemove?: () => void;
    /** Lift children into the parent group. */
    onUngroup?: () => void;
    depth?: number;
    /** Hide the top header for the root group of a related-table box. */
    compactHeader?: boolean;
}

export function FilterEditor({ group, details, onChange, onRemove, onUngroup, depth = 0 }: FilterEditorProps) {
    const s = useStyles();
    const { showAllColumns } = useApp();
    const attrs = useMemo(() => usableAttributes(details, showAllColumns), [details, showAllColumns]);
    const items = useMemo(() => attributeItems(attrs), [attrs]);

    const setChild = (id: string, next: FilterChild | null) =>
        onChange({ ...group, children: next ? group.children.map((c) => (c.id === id ? next : c)) : group.children.filter((c) => c.id !== id) });
    const add = (child: FilterChild) => onChange({ ...group, children: [...group.children, child] });
    const insertAfter = (id: string, child: FilterChild) => {
        const i = group.children.findIndex((c) => c.id === id);
        const children = [...group.children];
        children.splice(i + 1, 0, child);
        onChange({ ...group, children });
    };
    const newCondition = (): ConditionNode => ({ kind: "condition", id: newId("c"), attribute: "", operator: "", values: [] });

    return (
        <div className={s.group} style={{ borderLeftColor: DEPTH_COLORS[depth % DEPTH_COLORS.length] }}>
            <div className={s.groupHeader}>
                <Dropdown
                    className={s.groupType}
                    size="small"
                    value={group.type === "and" ? "Match ALL of (AND)" : "Match ANY of (OR)"}
                    selectedOptions={[group.type]}
                    onOptionSelect={(_, d) => onChange({ ...group, type: d.optionValue === "or" ? "or" : "and" })}
                    aria-label="Group type"
                >
                    <Option value="and">Match ALL of (AND)</Option>
                    <Option value="or">Match ANY of (OR)</Option>
                </Dropdown>
                <span className={s.spacer} />
                {(onRemove || onUngroup) && (
                    <Menu>
                        <MenuTrigger disableButtonEnhancement>
                            <Button size="small" appearance="subtle" icon={<MoreHorizontalRegular />} aria-label="Group actions" />
                        </MenuTrigger>
                        <MenuPopover>
                            <MenuList>
                                {onUngroup && (
                                    <MenuItem icon={<BranchForkRegular />} onClick={onUngroup}>
                                        Ungroup
                                    </MenuItem>
                                )}
                                {onRemove && (
                                    <MenuItem icon={<DeleteRegular />} onClick={onRemove}>
                                        Delete group
                                    </MenuItem>
                                )}
                            </MenuList>
                        </MenuPopover>
                    </Menu>
                )}
            </div>

            {group.children.length === 0 && <Caption1 className={s.empty}>No conditions yet: all rows match.</Caption1>}

            {group.children.map((c) =>
                c.kind === "condition" ? (
                    <ConditionRow
                        key={c.id}
                        cond={c}
                        details={details}
                        items={items}
                        onChange={(n) => setChild(c.id, n)}
                        onRemove={() => setChild(c.id, null)}
                        onDuplicate={() => insertAfter(c.id, { ...c, id: newId("c") })}
                        onGroup={() => setChild(c.id, { ...emptyGroup(group.type === "and" ? "or" : "and"), children: [c, newCondition()] })}
                    />
                ) : c.kind === "group" ? (
                    <FilterEditor
                        key={c.id}
                        group={c}
                        details={details}
                        depth={depth + 1}
                        onChange={(n) => setChild(c.id, n)}
                        onRemove={() => setChild(c.id, null)}
                        onUngroup={() => {
                            const i = group.children.findIndex((x) => x.id === c.id);
                            const children = [...group.children];
                            children.splice(i, 1, ...c.children);
                            onChange({ ...group, children });
                        }}
                    />
                ) : (
                    <LinkBox key={c.id} link={c} parent={details} depth={depth + 1} onChange={(n) => setChild(c.id, n)} onRemove={() => setChild(c.id, null)} />
                ),
            )}

            <div className={s.footer}>
                <Button size="small" appearance="subtle" icon={<AddRegular />} onClick={() => add(newCondition())}>
                    Condition
                </Button>
                <Button size="small" appearance="subtle" icon={<GroupRegular />} onClick={() => add({ ...emptyGroup(group.type === "and" ? "or" : "and"), children: [newCondition()] })}>
                    Group
                </Button>
                <RelatedPicker details={details} onPick={(r) => add(linkFromRelationship(r))} />
            </div>
        </div>
    );
}

export function linkFromRelationship(r: RelationshipInfo): LinkNode {
    return {
        kind: "link",
        id: newId("l"),
        relationship: r.schemaName,
        relationshipType: r.type,
        entity: r.entity,
        from: r.from,
        to: r.to,
        match: "any",
        intersect: r.intersect,
        filter: emptyGroup("and"),
    };
}

function RelatedPicker({ details, onPick }: { details: EntityDetails; onPick: (r: RelationshipInfo) => void }) {
    const s = useStyles();
    const { entityByName } = useApp();
    const [open, setOpen] = useState(false);
    const items = useMemo<ComboItem[]>(
        () =>
            details.relationships
                .map((r) => {
                    const target = entityByName.get(r.entity)?.displayName ?? r.entity;
                    const via = r.type === "N:1" ? (details.byName.get(r.to)?.displayName ?? r.to) : r.type === "1:N" ? r.from : r.intersect?.entity;
                    return {
                        key: r.schemaName,
                        text: `${target} (${via})`,
                        secondary: `${r.schemaName}`,
                        group: r.type === "N:1" ? "Parent tables (N:1)" : r.type === "1:N" ? "Child tables (1:N)" : "Many-to-many (N:N)",
                        icon: <TableSimpleRegular />,
                    };
                })
                .sort((a, b) => (a.group! + a.text).localeCompare(b.group! + b.text)),
        [details, entityByName],
    );
    return (
        <Popover open={open} onOpenChange={(_, d) => setOpen(d.open)} positioning="below-start">
            <PopoverTrigger disableButtonEnhancement>
                <Button size="small" appearance="subtle" icon={<TableSimpleRegular />}>
                    Related table
                </Button>
            </PopoverTrigger>
            <PopoverSurface className={s.relPopover}>
                <Text weight="semibold">Filter on a related table</Text>
                <SearchCombo
                    autoFocus
                    items={items}
                    placeholder="Search relationships"
                    onChange={(key) => {
                        const r = details.relationships.find((x) => x.schemaName === key);
                        if (r) onPick(r);
                        setOpen(false);
                    }}
                />
            </PopoverSurface>
        </Popover>
    );
}

function ConditionRow(props: {
    cond: ConditionNode;
    details: EntityDetails;
    items: ComboItem[];
    onChange: (c: ConditionNode) => void;
    onRemove: () => void;
    onDuplicate: () => void;
    onGroup: () => void;
}) {
    const s = useStyles();
    const { cond, details, items, onChange } = props;
    const attr = details.byName.get(cond.attribute);
    const ops = attr ? operatorsFor(attr.kind) : [];
    // normalise single-value eq/ne on choice columns to the multi-select variants
    const opId = attr?.kind === "optionset" && (cond.operator === "eq" || cond.operator === "ne") ? (cond.operator === "eq" ? "in" : "not-in") : cond.operator;
    const op = attr ? findOperator(attr.kind, opId) : undefined;
    const knownOp = ops.some((o) => o.id === opId);
    const complete = !cond.attribute || isConditionComplete({ ...cond, operator: opId });

    return (
        <div className={mergeClasses(s.condition, !complete && s.incomplete)}>
            <SearchCombo
                className={s.attr}
                size="small"
                items={items}
                value={cond.attribute}
                placeholder="Select column"
                onChange={(key) => {
                    const a = details.byName.get(key);
                    if (!a) return;
                    const keepOp = attr?.kind === a.kind && cond.operator;
                    onChange({ ...cond, attribute: key, operator: keepOp ? cond.operator : defaultOperator(a.kind), values: keepOp ? cond.values : [], labels: keepOp ? cond.labels : undefined });
                }}
            />
            {cond.attribute && !attr && (
                <Caption1 className={s.muted}>
                    Unknown column <code>{cond.attribute}</code>
                </Caption1>
            )}
            {attr && (
                <Dropdown
                    className={s.op}
                    size="small"
                    value={op?.label ?? opId}
                    selectedOptions={[opId]}
                    onOptionSelect={(_, d) => {
                        const next = findOperator(attr.kind, d.optionValue ?? "");
                        const prevShape = op?.shape;
                        const keep = prevShape === next.shape || (prevShape === "single" && next.shape === "multi") || (prevShape === "multi" && next.shape === "single");
                        onChange({ ...cond, operator: next.id, values: keep ? (next.shape === "single" ? cond.values.slice(0, 1) : cond.values) : [], labels: keep ? cond.labels : undefined });
                    }}
                    aria-label="Operator"
                    listbox={{ style: { maxHeight: 360 } }}
                >
                    {!knownOp && <Option value={opId}>{opId}</Option>}
                    {ops.map((o) => (
                        <Option key={o.id} value={o.id}>
                            {o.label}
                        </Option>
                    ))}
                </Dropdown>
            )}
            {attr && op && op.shape !== "none" && (
                <div className={s.value}>
                    <ValueEditor cond={{ ...cond, operator: opId }} attr={attr} onChange={(values, labels) => onChange({ ...cond, operator: opId, values, labels })} />
                </div>
            )}
            <div className={s.actions}>
            <Menu>
                <MenuTrigger disableButtonEnhancement>
                    <Button size="small" appearance="subtle" icon={<MoreHorizontalRegular />} aria-label="Condition actions" />
                </MenuTrigger>
                <MenuPopover>
                    <MenuList>
                        <MenuItem icon={<CopyRegular />} onClick={props.onDuplicate}>
                            Duplicate
                        </MenuItem>
                        <MenuItem icon={<GroupRegular />} onClick={props.onGroup}>
                            Make group with this condition
                        </MenuItem>
                    </MenuList>
                </MenuPopover>
            </Menu>
            <Tooltip content="Remove condition" relationship="label">
                <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={props.onRemove} />
            </Tooltip>
            </div>
        </div>
    );
}

function LinkBox({ link, parent, depth, onChange, onRemove }: { link: LinkNode; parent: EntityDetails; depth: number; onChange: (l: LinkNode) => void; onRemove: () => void }) {
    const s = useStyles();
    const { entityByName } = useApp();
    const target = useEntityDetails(link.entity);
    const targetName = entityByName.get(link.entity)?.displayName ?? link.entity;
    const via =
        link.relationshipType === "N:1"
            ? (parent.byName.get(link.to)?.displayName ?? link.to)
            : link.relationshipType === "N:N"
              ? `${link.intersect?.entity}`
              : (target.data?.byName.get(link.from)?.displayName ?? link.from);

    return (
        <div className={s.link}>
            <div className={s.linkHeader}>
                <Dropdown
                    className={s.linkMatch}
                    size="small"
                    value={MATCH_LABELS[link.match]}
                    selectedOptions={[link.match]}
                    onOptionSelect={(_, d) => onChange({ ...link, match: (d.optionValue as RelatedMatch) ?? "any" })}
                    aria-label="Related match"
                >
                    {(Object.keys(MATCH_LABELS) as RelatedMatch[]).map((m) => (
                        <Option key={m} value={m}>
                            {MATCH_LABELS[m]}
                        </Option>
                    ))}
                </Dropdown>
                <Text weight="semibold">{targetName}</Text>
                <Caption1 className={s.muted}>via {via}</Caption1>
                <span className={s.spacer} />
                <Tooltip content="Remove related table" relationship="label">
                    <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={onRemove} />
                </Tooltip>
            </div>
            {target.loading && <Spinner size="tiny" label="Loading columns…" />}
            {target.error && <Caption1>{target.error}</Caption1>}
            {target.data && <FilterEditor group={link.filter} details={target.data} depth={depth} onChange={(g) => onChange({ ...link, filter: g })} />}
        </div>
    );
}
