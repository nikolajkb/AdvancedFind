import type { ConditionNode, GroupNode, LinkNode, QueryModel } from "./model";
import { findAnyOperator } from "./operators";

export const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const attr = (name: string, value: string | number | boolean | undefined) => (value === undefined || value === "" ? "" : ` ${name}="${xmlEscape(String(value))}"`);

export interface BuildOptions {
    /** Page size; adds count/page attributes. */
    pageSize?: number;
    page?: number;
    pagingCookie?: string;
    /** Emit only the primary key (used for record counting). */
    idOnly?: string;
    /** Skip attribute/order output (count queries). */
    noColumns?: boolean;
    /** Root attributes to include even when not selected as columns (e.g. the primary key). */
    ensureAttributes?: string[];
}

/** True when a condition is complete enough to be sent to the server. */
export function isConditionComplete(c: ConditionNode): boolean {
    if (!c.attribute || !c.operator) return false;
    const def = findAnyOperator(c.operator);
    const shape = def?.shape ?? "single";
    const filled = c.values.filter((v) => v !== undefined && v !== null && String(v).trim() !== "");
    switch (shape) {
        case "none":
            return true;
        case "range":
            return filled.length >= 2;
        case "multi":
            return filled.length >= 1;
        default:
            return filled.length >= 1;
    }
}

function conditionXml(c: ConditionNode, indent: string): string {
    const def = findAnyOperator(c.operator);
    const fetchOp = def?.fetch ?? c.operator;
    const shape = def?.shape ?? "single";
    const values = c.values.filter((v) => String(v ?? "").trim() !== "");
    if (shape === "none") return `${indent}<condition attribute="${xmlEscape(c.attribute)}" operator="${xmlEscape(fetchOp)}" />`;
    if (shape === "single" || shape === "count") {
        const v = def?.wrap ? def.wrap(values[0]) : values[0];
        return `${indent}<condition attribute="${xmlEscape(c.attribute)}" operator="${xmlEscape(fetchOp)}" value="${xmlEscape(v)}" />`;
    }
    const inner = values.map((v) => `${indent}  <value>${xmlEscape(v)}</value>`).join("\n");
    return `${indent}<condition attribute="${xmlEscape(c.attribute)}" operator="${xmlEscape(fetchOp)}">\n${inner}\n${indent}</condition>`;
}

function hasContent(g: GroupNode): boolean {
    return g.children.some((c) => (c.kind === "condition" ? isConditionComplete(c) : c.kind === "group" ? hasContent(c) : true));
}

function groupBody(g: GroupNode, indent: string): string[] {
    const out: string[] = [];
    for (const c of g.children) {
        if (c.kind === "condition") {
            if (isConditionComplete(c)) out.push(conditionXml(c, indent));
        } else if (c.kind === "group") {
            if (hasContent(c)) out.push(filterXml(c, indent));
        } else {
            out.push(linkXml(c, indent));
        }
    }
    return out;
}

function filterXml(g: GroupNode, indent: string): string {
    const body = groupBody(g, indent + "  ");
    return `${indent}<filter type="${g.type}">\n${body.join("\n")}\n${indent}</filter>`;
}

function linkXml(l: LinkNode, indent: string): string {
    const filter = hasContent(l.filter) ? filterXml(l.filter, indent + (l.intersect ? "    " : "  ")) : "";
    if (l.intersect) {
        // root --(match)--> intersect --(inner)--> target [filter]
        const target = `${indent}  <link-entity name="${xmlEscape(l.entity)}" from="${xmlEscape(l.from)}" to="${xmlEscape(l.to)}" link-type="inner">${filter ? `\n${filter}\n${indent}  ` : ""}</link-entity>`;
        return `${indent}<link-entity name="${xmlEscape(l.intersect.entity)}" from="${xmlEscape(l.intersect.from)}" to="${xmlEscape(l.intersect.to)}" link-type="${l.match}">\n${target}\n${indent}</link-entity>`;
    }
    return `${indent}<link-entity name="${xmlEscape(l.entity)}" from="${xmlEscape(l.from)}" to="${xmlEscape(l.to)}" link-type="${l.match}">${filter ? `\n${filter}\n${indent}` : ""}</link-entity>`;
}

export function buildFetchXml(q: QueryModel, opts: BuildOptions = {}): string {
    if (!q.entity) return "";
    const lines: string[] = [];
    const fetchAttrs =
        attr("version", "1.0") +
        attr("mapping", "logical") +
        (q.distinct ? attr("distinct", "true") : "") +
        // Dataverse does not allow top together with paging: a row cap wins and returns a single page
        (q.top ? attr("top", q.top) : opts.pageSize ? attr("count", opts.pageSize) + attr("page", opts.page ?? 1) : "") +
        (opts.pagingCookie && !q.top ? attr("paging-cookie", opts.pagingCookie) : "");
    lines.push(`<fetch${fetchAttrs}>`);
    lines.push(`  <entity name="${xmlEscape(q.entity)}">`);

    if (opts.idOnly) {
        lines.push(`    <attribute name="${xmlEscape(opts.idOnly)}" />`);
    } else if (!opts.noColumns) {
        const rootCols = q.columns.filter((c) => c.alias === null).map((c) => c.attribute);
        for (const a of opts.ensureAttributes ?? []) if (a && !rootCols.includes(a)) rootCols.push(a);
        for (const a of rootCols) lines.push(`    <attribute name="${xmlEscape(a)}" />`);
        for (const s of q.sorts.filter((s) => s.alias === null)) lines.push(`    <order attribute="${xmlEscape(s.attribute)}"${s.descending ? ' descending="true"' : ""} />`);
    }

    const filter = buildFilterXml(q, "    ");
    if (filter) lines.push(filter);

    if (!opts.idOnly && !opts.noColumns) {
        for (const link of q.columnLinks) {
            const cols = q.columns.filter((c) => c.alias === link.alias);
            const sorts = q.sorts.filter((s) => s.alias === link.alias);
            if (!cols.length && !sorts.length) continue;
            lines.push(`    <link-entity name="${xmlEscape(link.entity)}" from="${xmlEscape(link.from)}" to="${xmlEscape(link.to)}" link-type="outer" alias="${xmlEscape(link.alias)}">`);
            for (const c of cols) lines.push(`      <attribute name="${xmlEscape(c.attribute)}" />`);
            for (const s of sorts) lines.push(`      <order attribute="${xmlEscape(s.attribute)}"${s.descending ? ' descending="true"' : ""} />`);
            lines.push(`    </link-entity>`);
        }
    }

    lines.push(`  </entity>`);
    lines.push(`</fetch>`);
    return lines.join("\n");
}

/** Just the root <filter> element (empty string when there are no complete conditions). */
export function buildFilterXml(q: QueryModel, indent = ""): string {
    return hasContent(q.filter) ? filterXml(q.filter, indent) : "";
}
