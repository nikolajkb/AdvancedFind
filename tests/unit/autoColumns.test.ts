import { describe, expect, it } from "vitest";
import { withConditionColumns } from "../../src/fetchxml/autoColumns";
import { emptyQuery, type GroupNode, type LinkNode } from "../../src/fetchxml/model";

const parentLink: LinkNode = {
    kind: "link", id: "l1", relationship: "account_primary_contact", relationshipType: "N:1",
    entity: "contact", from: "contactid", to: "primarycontactid", match: "any",
    filter: { kind: "group", id: "lg", type: "and", children: [] },
};
const childLink: LinkNode = { ...parentLink, id: "l2", entity: "contact", from: "parentcustomerid", to: "accountid", relationshipType: "1:N" };
const isParent = (l: LinkNode) => l.to === "primarycontactid";
const cond = (id: string, attribute: string) => ({ kind: "condition" as const, id, attribute, operator: "eq", values: [] });
const group = (...children: GroupNode["children"]): GroupNode => ({ kind: "group", id: "root", type: "and", children });

describe("withConditionColumns", () => {
    it("adds a column when a condition's column is chosen, once", () => {
        let q = emptyQuery("account");
        q = withConditionColumns(q, group(cond("c1", "")), isParent);
        expect(q.columns).toHaveLength(0); // no column picked yet
        q = withConditionColumns(q, group(cond("c1", "name")), isParent);
        expect(q.columns.map((c) => c.attribute)).toEqual(["name"]);
        q = withConditionColumns(q, group(cond("c1", "name"), cond("c2", "name")), isParent);
        expect(q.columns).toHaveLength(1); // no duplicates
    });

    it("does not re-add a column the user removed while the condition is unchanged", () => {
        let q = withConditionColumns(emptyQuery("account"), group(cond("c1", "name")), isParent);
        q = { ...q, columns: [] };
        q = withConditionColumns(q, group({ ...cond("c1", "name"), values: ["x"] }), isParent);
        expect(q.columns).toHaveLength(0);
    });

    it("adds parent-table columns via a column link and skips child tables", () => {
        let q = emptyQuery("account");
        q = withConditionColumns(q, group({ ...parentLink, filter: group(cond("c1", "emailaddress1")) }, { ...childLink, filter: group(cond("c2", "lastname")) }), isParent);
        expect(q.columnLinks).toEqual([expect.objectContaining({ alias: "primarycontactid", entity: "contact", from: "contactid", to: "primarycontactid" })]);
        expect(q.columns).toEqual([expect.objectContaining({ alias: "primarycontactid", attribute: "emailaddress1" })]);
    });
});
