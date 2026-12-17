import { newId, type ColumnLink, type GroupNode, type LinkNode, type QueryModel } from "./model";

interface Placed {
    attribute: string;
    /** null = root table; otherwise the N:1 link the condition sits in. */
    link: LinkNode | null;
}

/**
 * Collect conditions that can be shown as result columns: those on the root table, and those in
 * related-table filters that point to a parent (N:1) table directly from the root. Conditions on
 * child (1:N / N:N) tables have no single value per row, so they are skipped.
 */
function collect(g: GroupNode, isParentLink: (l: LinkNode) => boolean, link: LinkNode | null, out: Map<string, Placed>) {
    for (const c of g.children) {
        if (c.kind === "condition") {
            if (c.attribute) out.set(c.id, { attribute: c.attribute, link });
        } else if (c.kind === "group") {
            collect(c, isParentLink, link, out);
        } else if (link === null && isParentLink(c)) {
            collect(c.filter, isParentLink, c, out);
        }
    }
    return out;
}

/**
 * Apply a filter change and add a result column for every condition whose column was just chosen
 * (new condition or changed column). Existing columns are never removed, so the user can still
 * remove auto-added columns afterwards: they are only added at the moment of the change.
 */
export function withConditionColumns(q: QueryModel, nextFilter: GroupNode, isParentLink: (l: LinkNode) => boolean): QueryModel {
    const before = collect(q.filter, isParentLink, null, new Map());
    const after = collect(nextFilter, isParentLink, null, new Map());

    let columns = q.columns;
    let columnLinks = q.columnLinks;

    for (const [id, placed] of after) {
        const prev = before.get(id);
        if (prev && prev.attribute === placed.attribute && prev.link?.id === placed.link?.id) continue;

        let alias: string | null = null;
        if (placed.link) {
            const l = placed.link;
            const existing = columnLinks.find((x) => x.entity === l.entity && x.from === l.from && x.to === l.to);
            if (existing) alias = existing.alias;
            else {
                const taken = new Set(columnLinks.map((x) => x.alias));
                let candidate = l.to;
                for (let i = 2; taken.has(candidate); i++) candidate = `${l.to}${i}`;
                const created: ColumnLink = { alias: candidate, relationship: l.relationship, entity: l.entity, from: l.from, to: l.to };
                columnLinks = [...columnLinks, created];
                alias = candidate;
            }
        }
        if (!columns.some((c) => c.alias === alias && c.attribute === placed.attribute)) {
            columns = [...columns, { id: newId("c"), alias, attribute: placed.attribute }];
        }
    }

    return { ...q, filter: nextFilter, columns, columnLinks };
}
