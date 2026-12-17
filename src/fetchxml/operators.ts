/** Operator catalogue: UI operators per attribute kind and how they map to FetchXML. */

export type AttrKind = "string" | "memo" | "number" | "datetime" | "lookup" | "owner" | "optionset" | "multioptionset" | "boolean" | "guid" | "other";

/**
 * none: no value; single: one value; multi: list of values (in / not-in);
 * range: two values (between); count: integer (last-x-days etc.)
 */
export type ValueShape = "none" | "single" | "multi" | "range" | "count";

export interface OperatorDef {
    id: string;
    label: string;
    /** FetchXML operator. */
    fetch: string;
    shape: ValueShape;
    /** Wraps a user value for like operators. */
    wrap?: (v: string) => string;
}

const op = (id: string, label: string, shape: ValueShape, fetch = id, wrap?: (v: string) => string): OperatorDef => ({ id, label, fetch, shape, wrap });

const nullOps = [op("not-null", "Contains data", "none"), op("null", "Does not contain data", "none")];

const escapeLike = (v: string) => v.replace(/[[%_]/g, (c) => `[${c}]`);

export const OPERATORS: Record<AttrKind, OperatorDef[]> = {
    string: [
        op("eq", "Equals", "single"),
        op("ne", "Does not equal", "single"),
        op("contains", "Contains", "single", "like", (v) => `%${escapeLike(v)}%`),
        op("not-contains", "Does not contain", "single", "not-like", (v) => `%${escapeLike(v)}%`),
        op("begins-with", "Begins with", "single"),
        op("not-begin-with", "Does not begin with", "single"),
        op("ends-with", "Ends with", "single"),
        op("not-end-with", "Does not end with", "single"),
        op("like", "Matches pattern (% _)", "single"),
        op("in", "Is any of", "multi"),
        ...nullOps,
    ],
    memo: [
        op("contains", "Contains", "single", "like", (v) => `%${escapeLike(v)}%`),
        op("not-contains", "Does not contain", "single", "not-like", (v) => `%${escapeLike(v)}%`),
        op("begins-with", "Begins with", "single"),
        op("ends-with", "Ends with", "single"),
        ...nullOps,
    ],
    number: [
        op("eq", "Equals", "single"),
        op("ne", "Does not equal", "single"),
        op("gt", "Is greater than", "single"),
        op("ge", "Is greater than or equal to", "single"),
        op("lt", "Is less than", "single"),
        op("le", "Is less than or equal to", "single"),
        op("between", "Is between", "range"),
        op("not-between", "Is not between", "range"),
        op("in", "Is any of", "multi"),
        ...nullOps,
    ],
    datetime: [
        op("on", "On", "single"),
        op("not-on", "Not on", "single"),
        op("on-or-after", "On or after", "single"),
        op("on-or-before", "On or before", "single"),
        op("between", "Between", "range"),
        op("today", "Today", "none"),
        op("yesterday", "Yesterday", "none"),
        op("tomorrow", "Tomorrow", "none"),
        op("this-week", "This week", "none"),
        op("last-week", "Last week", "none"),
        op("next-week", "Next week", "none"),
        op("this-month", "This month", "none"),
        op("last-month", "Last month", "none"),
        op("next-month", "Next month", "none"),
        op("this-year", "This year", "none"),
        op("last-year", "Last year", "none"),
        op("next-year", "Next year", "none"),
        op("last-seven-days", "Last 7 days", "none"),
        op("next-seven-days", "Next 7 days", "none"),
        op("last-x-hours", "Last X hours", "count"),
        op("next-x-hours", "Next X hours", "count"),
        op("last-x-days", "Last X days", "count"),
        op("next-x-days", "Next X days", "count"),
        op("last-x-weeks", "Last X weeks", "count"),
        op("next-x-weeks", "Next X weeks", "count"),
        op("last-x-months", "Last X months", "count"),
        op("next-x-months", "Next X months", "count"),
        op("last-x-years", "Last X years", "count"),
        op("next-x-years", "Next X years", "count"),
        op("olderthan-x-days", "Older than X days", "count"),
        op("olderthan-x-months", "Older than X months", "count"),
        op("olderthan-x-years", "Older than X years", "count"),
        op("this-fiscal-year", "This fiscal year", "none"),
        op("last-fiscal-year", "Last fiscal year", "none"),
        op("this-fiscal-period", "This fiscal period", "none"),
        ...nullOps,
    ],
    lookup: [
        op("eq", "Equals", "single"),
        op("ne", "Does not equal", "single"),
        op("in", "Is any of", "multi"),
        op("not-in", "Is none of", "multi"),
        ...nullOps,
    ],
    owner: [
        op("eq-userid", "Equals current user", "none"),
        op("ne-userid", "Does not equal current user", "none"),
        op("eq-userteams", "Equals current user's teams", "none"),
        op("eq-useroruserteams", "Equals current user or their teams", "none"),
        op("eq-useroruserhierarchy", "Equals current user or reporting hierarchy", "none"),
        op("eq-businessid", "Equals current business unit", "none"),
        op("eq", "Equals", "single"),
        op("ne", "Does not equal", "single"),
        op("in", "Is any of", "multi"),
        op("not-in", "Is none of", "multi"),
        ...nullOps,
    ],
    optionset: [op("in", "Equals", "multi"), op("not-in", "Does not equal", "multi"), ...nullOps],
    multioptionset: [op("contain-values", "Contains values", "multi"), op("not-contain-values", "Does not contain values", "multi"), op("eq", "Equals exactly", "multi"), ...nullOps],
    boolean: [op("eq", "Equals", "single"), op("ne", "Does not equal", "single"), ...nullOps],
    guid: [op("eq", "Equals", "single"), op("ne", "Does not equal", "single"), op("in", "Is any of", "multi"), ...nullOps],
    other: [op("eq", "Equals", "single"), op("ne", "Does not equal", "single"), ...nullOps],
};

export function operatorsFor(kind: AttrKind): OperatorDef[] {
    return OPERATORS[kind] ?? OPERATORS.other;
}

export function findOperator(kind: AttrKind, id: string): OperatorDef {
    return operatorsFor(kind).find((o) => o.id === id) ?? findAnyOperator(id) ?? op(id, id, "single");
}

const ALL = new Map<string, OperatorDef>();
for (const list of Object.values(OPERATORS)) for (const o of list) if (!ALL.has(o.id)) ALL.set(o.id, o);

export function findAnyOperator(id: string): OperatorDef | undefined {
    return ALL.get(id);
}

/** Map a raw FetchXML operator (+ value) back to a UI operator id. */
export function fromFetchOperator(fetchOp: string, value: string | undefined): { id: string; value?: string } {
    if ((fetchOp === "like" || fetchOp === "not-like") && value && value.length >= 2 && value.startsWith("%") && value.endsWith("%")) {
        const inner = value.slice(1, -1);
        if (!/(^|[^[])[%_]/.test(inner)) {
            return { id: fetchOp === "like" ? "contains" : "not-contains", value: inner.replace(/\[([[%_])\]/g, "$1") };
        }
    }
    if (fetchOp === "not-like") return { id: "not-like", value };
    return { id: fetchOp, value };
}

export function defaultOperator(kind: AttrKind): string {
    switch (kind) {
        case "string":
        case "memo":
            return "contains";
        case "datetime":
            return "on-or-after";
        case "optionset":
            return "in";
        case "multioptionset":
            return "contain-values";
        case "owner":
            return "eq-userid";
        default:
            return "eq";
    }
}
