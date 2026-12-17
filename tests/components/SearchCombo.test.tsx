import { act, useState } from "react";
import { describe, expect, it } from "vitest";
import { matchesQuery, SearchCombo } from "../../src/components/SearchCombo";
import { render, text, typeInto } from "../helpers/render";

const items = [
    { key: "account", text: "Account", secondary: "account" },
    { key: "contact", text: "Contact", secondary: "contact" },
    { key: "new_project", text: "Project", secondary: "new_project" },
];

function Harness({ initial = "account", onPick }: { initial?: string; onPick?: (k: string) => void }) {
    const [v, setV] = useState(initial);
    return (
        <SearchCombo
            items={items}
            value={v}
            onChange={(k) => {
                setV(k);
                onPick?.(k);
            }}
        />
    );
}

describe("matchesQuery", () => {
    it("matches every word against any field, case-insensitively", () => {
        expect(matchesQuery("", "Account")).toBe(true);
        expect(matchesQuery("acc", "Account")).toBe(true);
        expect(matchesQuery("new proj", "Project", "new_project")).toBe(true);
        expect(matchesQuery("proj contact", "Project", "new_project")).toBe(false);
    });
});

describe("SearchCombo", () => {
    it("shows the selected item's text", async () => {
        const el = await render(<Harness />);
        expect(el.querySelector("input")!.value).toBe("Account");
    });

    // regression: clearing the text used to snap back to the selected name
    it("lets the user clear the text and type a new search", async () => {
        const el = await render(<Harness />);
        const input = el.querySelector("input")!;

        await typeInto(input, "");
        expect(input.value).toBe("");

        await typeInto(input, "Con");
        expect(input.value).toBe("Con");
        expect(text()).toContain("Contact");
    });

    it("searches the secondary text (logical name) too", async () => {
        const el = await render(<Harness />);
        await typeInto(el.querySelector("input")!, "new_");
        const options = [...document.querySelectorAll("[role=option]")].map((o) => o.textContent);
        expect(options).toHaveLength(1);
        expect(options[0]).toContain("Project");
    });

    it("reports a picked option and shows its text", async () => {
        const picked: string[] = [];
        const el = await render(<Harness onPick={(k) => picked.push(k)} />);
        const input = el.querySelector("input")!;
        await typeInto(input, "Cont");
        const option = [...document.querySelectorAll<HTMLElement>("[role=option]")].find((o) => o.textContent?.includes("Contact"))!;
        await act(async () => option.click());
        expect(picked).toEqual(["contact"]);
        expect(input.value).toBe("Contact");
    });

    it("says so when nothing matches", async () => {
        const el = await render(<Harness />);
        await typeInto(el.querySelector("input")!, "zzz");
        expect(text()).toContain("No matches");
    });
});
