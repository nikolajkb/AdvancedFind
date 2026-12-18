/**
 * Integration tests: the whole app running against the in-memory mock backend (src/mock).
 * A saved "last query" is seeded through the mock's settings store, which the app restores on start.
 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { emptyQuery, newId, type QueryModel } from "../../src/fetchxml/model";
import { render, text, waitFor } from "../helpers/render";

function seedLastQuery(q: QueryModel) {
    localStorage.setItem("af-mock-settings", JSON.stringify({ lastQuery: q }));
}

function accountQuery(): QueryModel {
    const q = emptyQuery("account");
    q.columns = [
        { id: newId(), alias: null, attribute: "name" },
        { id: newId(), alias: null, attribute: "industrycode" },
        { id: newId(), alias: null, attribute: "primarycontactid" },
        { id: newId(), alias: "pc", attribute: "emailaddress1" },
    ];
    q.columnLinks = [{ alias: "pc", relationship: "account_primary_contact", entity: "contact", from: "contactid", to: "primarycontactid" }];
    q.filter.children = [{ kind: "condition", id: newId(), attribute: "statecode", operator: "in", values: ["0"] }];
    return q;
}

async function startApp() {
    // the mock (and its settings store and metadata cache) is created at module load:
    // start every test from fresh modules so the seeded settings are picked up
    vi.resetModules();
    const { App } = await import("../../src/App");
    await render(<App />);
}

/** The restored query is on screen once its first condition shows the "Status" column. */
const queryLoaded = () => [...document.querySelectorAll("input")].some((i) => i.value === "Status");
const runQuery = () => act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true })));
const rows = () => [...document.querySelectorAll("tbody tr")];
const headers = () => [...document.querySelectorAll("thead th")].map((th) => th.textContent ?? "");

describe("App (mock backend)", () => {
    it("restores the last query into the filter builder", async () => {
        seedLastQuery(accountQuery());
        await startApp();
        await waitFor(() => text().includes("Match ALL of (AND)"));
        await waitFor(queryLoaded);
        expect(text()).toContain("Active"); // the choice value of the restored condition
    });

    it("runs with Ctrl+Enter and shows formatted, related and lookup values", async () => {
        seedLastQuery(accountQuery());
        await startApp();
        await waitFor(queryLoaded);
        await runQuery();
        await waitFor(() => rows().length > 0);

        expect(rows()).toHaveLength(100); // default page size
        expect(headers()).toContain("Account Name");
        expect(headers()).toContain("Email (Primary Contact)");
        const first = rows()[0].textContent ?? "";
        expect(first).toMatch(/Accounting|Agriculture|Consulting|Manufacturing|Retail/); // choice label, not a number
        expect(first).toContain("@example.com"); // column from the related table

        await waitFor(() => /\d+ total rows/.test(text()));
        expect(text()).toMatch(/12\d total rows/); // 137 accounts minus inactive ones
    });

    it("caps the result with Top and says how many rows match in total", async () => {
        seedLastQuery({ ...accountQuery(), top: 5 });
        await startApp();
        await waitFor(() => document.querySelector<HTMLInputElement>("input[aria-label='Top rows']")?.value === "5");
        await runQuery();
        await waitFor(() => rows().length > 0);
        expect(rows()).toHaveLength(5);
        await waitFor(() => /Top 5 of 12\d matching rows/.test(text()));
    });

    it("sorts by clicking a column header, and reverses on a second click", async () => {
        seedLastQuery(accountQuery());
        await startApp();
        await waitFor(queryLoaded);
        await runQuery();
        await waitFor(() => rows().length > 0);

        const names = () => rows().map((r) => r.querySelectorAll("td")[2].textContent ?? "");
        const clickName = () => act(async () => [...document.querySelectorAll<HTMLElement>("thead th")].find((th) => th.textContent?.includes("Account Name"))!.querySelector<HTMLElement>("div")!.click());

        await clickName();
        await waitFor(() => names().join() === [...names()].sort().join());
        const ascending = names();

        await clickName();
        await waitFor(() => names()[0] !== ascending[0]);
        expect(names()).toEqual([...names()].sort().reverse());
    });

    it("shows the start screen when there is no saved query", async () => {
        await startApp();
        await waitFor(() => text().includes("Choose a table to look for"));
    });
});
