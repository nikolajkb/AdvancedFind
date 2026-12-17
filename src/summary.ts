import { isConditionComplete } from "./fetchxml/build";
import type { FilterChild, GroupNode, QueryModel } from "./fetchxml/model";
import { findOperator } from "./fetchxml/operators";
import type { EntityDetails, EntityInfo } from "./services/types";

const MATCH: Record<string, string> = { any: "with related", "not any": "without related", all: "where all related", "not all": "where not all related" };

/** Plain-language description of a query's filter, e.g. "Accounts where Status equals Active and Name contains 'x'". */
export function describeQuery(q: QueryModel, details: Map<string, EntityDetails>, entities: Map<string, EntityInfo>): string {
    const root = entities.get(q.entity)?.displayName ?? q.entity;
    const body = describeGroup(q.filter, q.entity, details, entities, true);
    const scope = q.top ? `Top ${q.top} ${root} rows` : root;
    return body ? `${scope} where ${body}` : q.top ? scope : `All ${root} rows`;
}

function describeGroup(g: GroupNode, entity: string, details: Map<string, EntityDetails>, entities: Map<string, EntityInfo>, top = false): string {
    const parts = g.children.map((c) => describeChild(c, entity, details, entities)).filter(Boolean);
    if (!parts.length) return "";
    const joined = parts.join(g.type === "and" ? " and " : " or ");
    return parts.length > 1 && !top ? `(${joined})` : joined;
}

function describeChild(c: FilterChild, entity: string, details: Map<string, EntityDetails>, entities: Map<string, EntityInfo>): string {
    if (c.kind === "group") return describeGroup(c, entity, details, entities);
    if (c.kind === "link") {
        const name = entities.get(c.entity)?.displayName ?? c.entity;
        const inner = describeGroup(c.filter, c.entity, details, entities);
        return `${MATCH[c.match] ?? c.match} ${name}${inner ? ` (${inner})` : ""}`;
    }
    if (!isConditionComplete(c)) return "";
    const attr = details.get(entity)?.byName.get(c.attribute);
    const op = findOperator(attr?.kind ?? "other", c.operator);
    const name = attr?.displayName ?? c.attribute;
    const vals = c.values.filter(Boolean).map((v, i) => {
        const option = attr?.options?.find((o) => String(o.value) === v);
        if (option) return option.label;
        if (c.labels?.[i]) return c.labels[i];
        return attr?.kind === "number" ? v : `'${v}'`;
    });
    const opLabel = op.label.charAt(0).toLowerCase() + op.label.slice(1);
    switch (op.shape) {
        case "none":
            return `${name} ${opLabel.replace(/^contains data$/, "contains data").replace(/^does not contain data$/, "is empty")}`;
        case "count":
            return `${name} ${opLabel.replace(/ x /i, ` ${vals[0].replace(/'/g, "")} `)}`;
        case "range":
            return `${name} ${opLabel} ${vals[0]} and ${vals[1]}`;
        case "multi":
            return `${name} ${opLabel} ${vals.length > 1 ? vals.slice(0, -1).join(", ") + " or " + vals[vals.length - 1] : vals[0]}`;
        default:
            return `${name} ${opLabel} ${vals[0]}`;
    }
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
