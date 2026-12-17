import { emptyGroup, emptyQuery, newId, type ColumnDef, type ColumnLink, type ConditionNode, type FilterChild, type GroupNode, type LinkNode, type QueryModel, type RelatedMatch } from "./model";
import { fromFetchOperator } from "./operators";

export interface ParseResult {
    query: QueryModel;
    /** Parts of the FetchXML that the visual builder cannot represent (they are dropped). */
    warnings: string[];
}

const kids = (el: Element, name?: string) => Array.from(el.children).filter((c) => !name || c.tagName.toLowerCase() === name);

const MATCHES: RelatedMatch[] = ["any", "not any", "all", "not all"];

export function parseFetchXml(xml: string, layoutXml?: string): ParseResult {
    const warnings: string[] = [];
    const doc = new DOMParser().parseFromString(xml.trim(), "application/xml");
    const err = doc.getElementsByTagName("parsererror")[0];
    if (err) throw new Error("Invalid XML: " + (err.textContent ?? "").split("\n")[0]);
    const fetch = doc.documentElement;
    if (fetch.tagName.toLowerCase() !== "fetch") throw new Error("Root element must be <fetch>.");
    if (fetch.getAttribute("aggregate") === "true") warnings.push("Aggregate queries are not supported by the visual builder; run them from the FetchXML tab instead.");
    const entity = kids(fetch, "entity")[0];
    if (!entity) throw new Error("Missing <entity> element.");

    const q = emptyQuery(entity.getAttribute("name") ?? "");
    q.distinct = fetch.getAttribute("distinct") === "true";
    const top = fetch.getAttribute("top");
    if (top) q.top = Number(top);

    const filters: GroupNode[] = [];
    const extraLinks: LinkNode[] = [];
    let aliasCounter = 0;

    for (const child of kids(entity)) {
        const tag = child.tagName.toLowerCase();
        if (tag === "attribute") {
            const name = child.getAttribute("name");
            if (name) q.columns.push({ id: newId("c"), alias: null, attribute: name });
        } else if (tag === "all-attributes") {
            warnings.push("<all-attributes> was replaced by an explicit column list.");
        } else if (tag === "order") {
            const name = child.getAttribute("attribute");
            if (name) q.sorts.push({ alias: null, attribute: name, descending: child.getAttribute("descending") === "true" });
            else warnings.push("An <order> by alias was ignored.");
        } else if (tag === "filter") {
            filters.push(parseGroup(child, warnings));
        } else if (tag === "link-entity") {
            const linkType = (child.getAttribute("link-type") ?? "inner").toLowerCase();
            const hasCols = kids(child, "attribute").length > 0 || kids(child, "order").length > 0;
            const hasFilter = kids(child, "filter").length > 0 || kids(child, "link-entity").length > 0;
            if (MATCHES.includes(linkType as RelatedMatch)) {
                extraLinks.push(parseLink(child, warnings));
                continue;
            }
            if (hasCols) {
                const alias = child.getAttribute("alias") || `a${++aliasCounter}`;
                const link: ColumnLink = {
                    alias,
                    relationship: child.getAttribute("name") ?? "",
                    entity: child.getAttribute("name") ?? "",
                    from: child.getAttribute("from") ?? "",
                    to: child.getAttribute("to") ?? "",
                };
                q.columnLinks.push(link);
                for (const a of kids(child, "attribute")) {
                    const name = a.getAttribute("name");
                    if (name) q.columns.push({ id: newId("c"), alias, attribute: name });
                }
                for (const o of kids(child, "order")) {
                    const name = o.getAttribute("attribute");
                    if (name) q.sorts.push({ alias, attribute: name, descending: o.getAttribute("descending") === "true" });
                }
            }
            if (hasFilter) {
                if (linkType === "outer") {
                    warnings.push(`Filter on outer-joined "${child.getAttribute("name")}" was ignored.`);
                } else {
                    // inner join with criteria == "related rows matching ... exist"
                    extraLinks.push(parseLink(child, warnings, "any"));
                }
            }
        }
    }

    let root: GroupNode = filters.length === 1 ? filters[0] : { ...emptyGroup("and"), children: filters };
    if (extraLinks.length) {
        if (root.type === "and") root = { ...root, children: [...root.children, ...extraLinks] };
        else root = { ...emptyGroup("and"), children: [root, ...extraLinks] };
    }
    // collapse a single nested group into the root
    while (root.children.length === 1 && root.children[0].kind === "group") root = root.children[0];
    q.filter = root;

    if (layoutXml) applyLayout(q, layoutXml);
    return { query: q, warnings };
}

function parseGroup(el: Element, warnings: string[]): GroupNode {
    const g: GroupNode = { kind: "group", id: newId("g"), type: el.getAttribute("type") === "or" ? "or" : "and", children: [] };
    for (const c of kids(el)) {
        const tag = c.tagName.toLowerCase();
        if (tag === "condition") {
            const cond = parseCondition(c, warnings);
            if (cond) g.children.push(cond);
        } else if (tag === "filter") {
            g.children.push(parseGroup(c, warnings));
        } else if (tag === "link-entity") {
            g.children.push(parseLink(c, warnings));
        }
    }
    return g;
}

function parseCondition(el: Element, warnings: string[]): ConditionNode | null {
    const attribute = el.getAttribute("attribute") ?? "";
    if (el.getAttribute("entityname")) {
        warnings.push(`Condition on "${el.getAttribute("entityname")}.${attribute}" (entityname) was ignored.`);
        return null;
    }
    if (el.getAttribute("valueof")) {
        warnings.push(`Column comparison on "${attribute}" was ignored.`);
        return null;
    }
    const rawOp = el.getAttribute("operator") ?? "eq";
    const valueAttr = el.getAttribute("value");
    const valueEls = kids(el, "value");
    const mapped = fromFetchOperator(rawOp, valueAttr ?? undefined);
    const values = valueEls.length ? valueEls.map((v) => v.textContent ?? "") : mapped.value !== undefined ? [mapped.value] : [];
    const labels = valueEls.length ? valueEls.map((v) => v.getAttribute("uiname") ?? "") : el.getAttribute("uiname") ? [el.getAttribute("uiname")!] : undefined;
    return { kind: "condition", id: newId("c"), attribute, operator: mapped.id, values, labels: labels?.some(Boolean) ? labels : undefined };
}

function parseLink(el: Element, warnings: string[], forceMatch?: RelatedMatch): LinkNode {
    const linkType = (el.getAttribute("link-type") ?? "inner").toLowerCase();
    const match: RelatedMatch = forceMatch ?? (MATCHES.includes(linkType as RelatedMatch) ? (linkType as RelatedMatch) : "any");
    const name = el.getAttribute("name") ?? "";
    const filters = kids(el, "filter");
    const nested = kids(el, "link-entity");

    // N:N pattern: intersect link with a single inner link to the target and no criteria of its own
    if (!filters.length && nested.length === 1) {
        const inner = nested[0];
        const innerFilters = kids(inner, "filter");
        const filter = innerFilters.length ? mergeGroups(innerFilters.map((f) => parseGroup(f, warnings))) : emptyGroup("and");
        return {
            kind: "link",
            id: newId("l"),
            relationship: name,
            relationshipType: "N:N",
            entity: inner.getAttribute("name") ?? "",
            from: inner.getAttribute("from") ?? "",
            to: inner.getAttribute("to") ?? "",
            match,
            intersect: { entity: name, from: el.getAttribute("from") ?? "", to: el.getAttribute("to") ?? "" },
            filter,
        };
    }

    const groups = filters.map((f) => parseGroup(f, warnings));
    for (const n of nested) {
        const t = (n.getAttribute("link-type") ?? "inner").toLowerCase();
        groups.push({ ...emptyGroup("and"), children: [parseLink(n, warnings, MATCHES.includes(t as RelatedMatch) ? undefined : "any")] });
    }
    return {
        kind: "link",
        id: newId("l"),
        relationship: name,
        relationshipType: "1:N",
        entity: name,
        from: el.getAttribute("from") ?? "",
        to: el.getAttribute("to") ?? "",
        match,
        filter: groups.length ? mergeGroups(groups) : emptyGroup("and"),
    };
}

function mergeGroups(groups: GroupNode[]): GroupNode {
    if (groups.length === 1) return groups[0];
    const children: FilterChild[] = [];
    for (const g of groups) {
        if (g.type === "and") children.push(...g.children);
        else children.push(g);
    }
    return { ...emptyGroup("and"), children };
}

/** Apply column order and widths from a view's layoutxml. */
export function applyLayout(q: QueryModel, layoutXml: string) {
    try {
        const doc = new DOMParser().parseFromString(layoutXml, "application/xml");
        const cells = Array.from(doc.getElementsByTagName("cell"));
        if (!cells.length) return;
        const ordered: ColumnDef[] = [];
        const remaining = [...q.columns];
        for (const cell of cells) {
            const name = cell.getAttribute("name") ?? "";
            const width = Number(cell.getAttribute("width")) || undefined;
            const [alias, attribute] = name.includes(".") ? (name.split(".", 2) as [string, string]) : [null, name];
            const idx = remaining.findIndex((c) => c.alias === alias && c.attribute === attribute);
            if (idx >= 0) {
                const [col] = remaining.splice(idx, 1);
                ordered.push({ ...col, width });
            }
        }
        // primary key etc. usually aren't in the layout; keep them out of view
        q.columns = ordered.length ? ordered : q.columns;
    } catch {
        /* ignore layout problems */
    }
}
