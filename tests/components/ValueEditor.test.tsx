import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { ValueEditor } from "../../src/components/ValueEditor";
import type { ConditionNode } from "../../src/fetchxml/model";
import { attr } from "../helpers/fixtures";
import { render, typeInto } from "../helpers/render";

const cond = (operator: string, values: string[] = []): ConditionNode => ({ kind: "condition", id: "c1", attribute: "a", operator, values });
const inputs = (el: HTMLElement) => [...el.querySelectorAll("input")];

describe("ValueEditor", () => {
    it("renders nothing for operators without a value", async () => {
        const el = await render(<ValueEditor cond={cond("null")} attr={attr("a", "A", "string")} onChange={() => {}} />);
        expect(inputs(el)).toHaveLength(0);
    });

    it("edits a single text value", async () => {
        const onChange = vi.fn();
        const el = await render(<ValueEditor cond={cond("eq", ["x"])} attr={attr("a", "A", "string")} onChange={onChange} />);
        expect(inputs(el)[0].value).toBe("x");
        await typeInto(inputs(el)[0], "hello");
        expect(onChange).toHaveBeenLastCalledWith(["hello"]);
    });

    it("uses a number field for X-operators on dates", async () => {
        const el = await render(<ValueEditor cond={cond("last-x-days", ["7"])} attr={attr("a", "A", "datetime")} onChange={() => {}} />);
        expect(inputs(el)).toHaveLength(1);
        expect(inputs(el)[0].type).toBe("number");
    });

    it("shows a from/to pair for between, with date inputs for dates", async () => {
        const onChange = vi.fn();
        const el = await render(<ValueEditor cond={cond("between", ["2026-01-01T00:00:00Z", ""])} attr={attr("a", "A", "datetime")} onChange={onChange} />);
        expect(inputs(el).map((i) => i.type)).toEqual(["date", "date"]);
        expect(inputs(el)[0].value).toBe("2026-01-01");
        await typeInto(inputs(el)[1], "2026-02-01");
        expect(onChange).toHaveBeenLastCalledWith(["2026-01-01T00:00:00Z", "2026-02-01"]);
    });

    it("adds pasted or typed list values as tags", async () => {
        const onChange = vi.fn();
        const el = await render(<ValueEditor cond={cond("in", ["a"])} attr={attr("x", "X", "string")} onChange={onChange} />);
        const input = inputs(el)[0];
        await typeInto(input, "b");
        await act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
        expect(onChange).toHaveBeenLastCalledWith(["a", "b"]);
        expect(el.textContent).toContain("a");
    });

    it("shows choice labels for option sets", async () => {
        const options = [
            { value: 1, label: "Hot" },
            { value: 2, label: "Cold" },
        ];
        const el = await render(<ValueEditor cond={cond("in", ["1", "2"])} attr={attr("a", "A", "optionset", { options })} onChange={() => {}} />);
        expect(el.textContent).toContain("Hot, Cold");
    });

    it("offers a record picker for lookups and shows chosen names", async () => {
        const c = { ...cond("eq", ["00000000-0000-0000-0000-000000000001"]), labels: ["Ada Lovelace"] };
        const el = await render(<ValueEditor cond={c} attr={attr("a", "A", "lookup", { targets: ["contact"] })} onChange={() => {}} />);
        expect(el.textContent).toContain("Ada Lovelace");
        expect(el.textContent).toContain("Change");
    });
});
