import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { ColumnsPanel } from "../../src/components/ColumnsPanel";
import { emptyQuery, type QueryModel } from "../../src/fetchxml/model";
import { getEntityDetails } from "../../src/services/dataverse";
import { render, waitFor } from "../helpers/render";

// uses the mock backend's "account" table (src/mock)
function query(): QueryModel {
    const q = emptyQuery("account");
    q.columns = [
        { id: "c1", alias: null, attribute: "name" },
        { id: "c2", alias: null, attribute: "revenue" },
    ];
    q.sorts = [{ alias: null, attribute: "revenue", descending: true }];
    return q;
}

async function setup() {
    const details = await getEntityDetails("account");
    const onChange = vi.fn<(q: QueryModel) => void>();
    const el = await render(<ColumnsPanel query={query()} details={details} onChange={onChange} />);
    await waitFor(() => !!el.textContent?.includes("Number of Employees"));
    return { el, onChange };
}

const lastQuery = (fn: { mock: { calls: [QueryModel][] } }) => fn.mock.calls.at(-1)![0];

describe("ColumnsPanel", () => {
    it("lists the selected columns and the sort order", async () => {
        const { el } = await setup();
        expect(el.textContent).toContain("Columns in result (2)");
        expect(el.textContent).toContain("1. Annual Revenue");
        expect(el.textContent).toContain("Descending");
    });

    it("adds a column when its checkbox is ticked", async () => {
        const { el, onChange } = await setup();
        const box = [...el.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].find((i) => i.closest("label, div")?.textContent?.includes("Number of Employees"))!;
        await act(async () => box.click());
        expect(lastQuery(onChange).columns.map((c) => c.attribute)).toEqual(["name", "revenue", "numberofemployees"]);
    });

    it("removes a column together with its sort", async () => {
        const { el, onChange } = await setup();
        const row = [...el.querySelectorAll<HTMLElement>("[draggable=true]")].find((r) => r.textContent?.includes("Annual Revenue"))!;
        const remove = [...row.querySelectorAll("button")].at(-1)!;
        await act(async () => remove.click());
        const q = lastQuery(onChange);
        expect(q.columns.map((c) => c.attribute)).toEqual(["name"]);
        expect(q.sorts).toEqual([]);
    });

    it("moves a column down", async () => {
        const { el, onChange } = await setup();
        const row = [...el.querySelectorAll<HTMLElement>("[draggable=true]")].find((r) => r.textContent?.includes("Account Name"))!;
        const down = [...row.querySelectorAll("button")][1];
        await act(async () => down.click());
        expect(lastQuery(onChange).columns.map((c) => c.attribute)).toEqual(["revenue", "name"]);
    });
});
