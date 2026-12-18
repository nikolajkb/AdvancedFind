/** In-memory query model. The UI edits this; FetchXML is generated from and parsed into it. */

export type GroupType = "and" | "or";

export interface ConditionNode {
    kind: "condition";
    id: string;
    attribute: string;
    /** UI operator id, see operators.ts. */
    operator: string;
    values: string[];
    /** Display labels for lookup values (record names), aligned with values. */
    labels?: string[];
}

export type RelatedMatch = "any" | "not any" | "all" | "not all";

/** "Related table" filter: rows where related rows matching `filter` exist (or not). */
export interface LinkNode {
    kind: "link";
    id: string;
    /** Relationship schema name, for display only. */
    relationship: string;
    relationshipType: "N:1" | "1:N" | "N:N";
    /** Target table logical name. */
    entity: string;
    /** Attribute on the target table. */
    from: string;
    /** Attribute on the parent table (for N:N: on the intersect table). */
    to: string;
    match: RelatedMatch;
    /** For N:N: hop through the intersect table first (from = intersect column, to = parent primary key). */
    intersect?: { entity: string; from: string; to: string };
    filter: GroupNode;
}

export type FilterChild = ConditionNode | GroupNode | LinkNode;

export interface GroupNode {
    kind: "group";
    id: string;
    type: GroupType;
    children: FilterChild[];
}

/** An N:1 outer join used to show columns from a parent table. */
export interface ColumnLink {
    alias: string;
    relationship: string;
    entity: string;
    /** Attribute on the related table (its primary key). */
    from: string;
    /** Lookup attribute on the root table. */
    to: string;
}

export interface ColumnDef {
    id: string;
    /** null for the root table, otherwise a ColumnLink alias. */
    alias: string | null;
    attribute: string;
    width?: number;
}

export interface SortDef {
    alias: string | null;
    attribute: string;
    descending: boolean;
}

export interface QueryModel {
    entity: string;
    columns: ColumnDef[];
    columnLinks: ColumnLink[];
    filter: GroupNode;
    sorts: SortDef[];
    distinct: boolean;
    /** Optional row cap (fetch top). */
    top?: number;
}

let counter = 0;
export const newId = (prefix = "n") => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

export const emptyGroup = (type: GroupType = "and"): GroupNode => ({ kind: "group", id: newId("g"), type, children: [] });

export const emptyQuery = (entity = ""): QueryModel => ({
    entity,
    columns: [],
    columnLinks: [],
    filter: emptyGroup("and"),
    sorts: [],
    distinct: false,
});

/** Immutable update of a node anywhere in a filter tree. */
export function updateNode(root: GroupNode, id: string, fn: (n: FilterChild) => FilterChild | null): GroupNode {
    const visit = (g: GroupNode): GroupNode => {
        const children: FilterChild[] = [];
        for (const c of g.children) {
            if (c.id === id) {
                const r = fn(c);
                if (r) children.push(r);
                continue;
            }
            if (c.kind === "group") children.push(visit(c));
            else if (c.kind === "link") children.push({ ...c, filter: visit(c.filter) });
            else children.push(c);
        }
        return { ...g, children };
    };
    if (root.id === id) {
        const r = fn(root);
        return r && r.kind === "group" ? r : root;
    }
    return visit(root);
}

/** Count conditions (incl. related) in a tree, used for UI badges. */
export function countConditions(g: GroupNode): number {
    return g.children.reduce((n, c) => n + (c.kind === "condition" ? 1 : c.kind === "group" ? countConditions(c) : 1 + countConditions(c.filter)), 0);
}

/** All table names referenced by related-table filters (to preload their metadata). */
export function linkedEntities(g: GroupNode, out: string[] = []): string[] {
    for (const c of g.children) {
        if (c.kind === "group") linkedEntities(c, out);
        else if (c.kind === "link") {
            out.push(c.entity);
            linkedEntities(c.filter, out);
        }
    }
    return out;
}
