import { describe, expect, it } from "vitest";
import { defaultOperator, findOperator, fromFetchOperator, OPERATORS, operatorsFor, type AttrKind } from "../../src/fetchxml/operators";

const kinds = Object.keys(OPERATORS) as AttrKind[];

describe("operator catalogue", () => {
    it.each(kinds)("%s offers 'contains data' / 'does not contain data'", (kind) => {
        const ids = operatorsFor(kind).map((o) => o.id);
        expect(ids).toContain("null");
        expect(ids).toContain("not-null");
    });

    it.each(kinds)("%s has a default operator from its own list", (kind) => {
        expect(operatorsFor(kind).map((o) => o.id)).toContain(defaultOperator(kind));
    });

    it.each(kinds)("%s has no duplicate operator ids", (kind) => {
        const ids = operatorsFor(kind).map((o) => o.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it("maps 'contains' to a like with escaped wildcards", () => {
        const op = findOperator("string", "contains");
        expect(op.fetch).toBe("like");
        expect(op.wrap!("50%_[x]")).toBe("%50[%][_][[]x]%");
    });

    it("falls back to a single-value operator for unknown ids", () => {
        expect(findOperator("string", "some-new-op")).toMatchObject({ id: "some-new-op", fetch: "some-new-op", shape: "single" });
    });
});

describe("fromFetchOperator", () => {
    it("turns %x% likes back into contains / does not contain", () => {
        expect(fromFetchOperator("like", "%abc%")).toEqual({ id: "contains", value: "abc" });
        expect(fromFetchOperator("not-like", "%abc%")).toEqual({ id: "not-contains", value: "abc" });
    });

    it("unescapes bracketed wildcards", () => {
        expect(fromFetchOperator("like", "%50[%] off%")).toEqual({ id: "contains", value: "50% off" });
    });

    it("keeps real patterns as like", () => {
        expect(fromFetchOperator("like", "Jo%")).toEqual({ id: "like", value: "Jo%" });
        expect(fromFetchOperator("like", "%a%b%")).toEqual({ id: "like", value: "%a%b%" });
    });

    it("passes other operators through", () => {
        expect(fromFetchOperator("last-x-days", "7")).toEqual({ id: "last-x-days", value: "7" });
    });
});
