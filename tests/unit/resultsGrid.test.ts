import { describe, expect, it } from "vitest";
import { cellValue, serialize, type GridColumn } from "../../src/components/ResultsGrid";
import type { ColumnDef } from "../../src/fetchxml/model";

const FV = "@OData.Community.Display.V1.FormattedValue";
const LN = "@Microsoft.Dynamics.CRM.lookuplogicalname";
const col = (attribute: string, alias: string | null = null): ColumnDef => ({ id: attribute, alias, attribute });

describe("cellValue", () => {
    it("prefers the formatted value", () => {
        expect(cellValue({ statecode: 0, [`statecode${FV}`]: "Active" }, col("statecode"))).toMatchObject({ raw: 0, text: "Active" });
    });

    it("reads lookups from _x_value and returns a record reference", () => {
        const row = { _primarycontactid_value: "c-1", [`_primarycontactid_value${FV}`]: "Ada", [`_primarycontactid_value${LN}`]: "contact" };
        expect(cellValue(row, col("primarycontactid"))).toEqual({ raw: "c-1", text: "Ada", ref: { entity: "contact", id: "c-1" } });
    });

    it("reads aliased columns from linked tables", () => {
        expect(cellValue({ "pc.emailaddress1": "a@b.c" }, col("emailaddress1", "pc")).text).toBe("a@b.c");
    });

    it("returns empty text for missing and null values", () => {
        expect(cellValue({}, col("name")).text).toBe("");
        expect(cellValue({ name: null }, col("name")).text).toBe("");
    });
});

describe("serialize", () => {
    const columns: GridColumn[] = [
        { def: col("name"), label: "Name", entity: "account", isPrimaryName: true, align: "left" },
        { def: col("description"), label: "Notes, misc", entity: "account", isPrimaryName: false, align: "left" },
    ];
    const rows = [{ name: 'Contoso "HQ"', description: "line1\nline2" }];

    it("writes RFC 4180 CSV with quoting", () => {
        expect(serialize(columns, rows, ",")).toBe('Name,"Notes, misc"\r\n"Contoso ""HQ""","line1\nline2"');
    });

    it("writes Excel-friendly TSV without line breaks inside cells", () => {
        expect(serialize(columns, rows, "\t")).toBe('Name\tNotes, misc\r\nContoso "HQ"\tline1 line2');
    });
});
