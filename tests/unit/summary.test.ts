import { describe, expect, it } from "vitest";
import { emptyQuery, newId, type QueryModel } from "../../src/fetchxml/model";
import { describeQuery, linkedEntities } from "../../src/summary";
import { attr, details, entity } from "../helpers/fixtures";

const account = entity("account", "Account");
const contact = entity("contact", "Contact", "fullname");
const allDetails = new Map([
    [
        "account",
        details(account, [
            attr("name", "Account Name", "string"),
            attr("statecode", "Status", "optionset", { options: [{ value: 0, label: "Active" }, { value: 1, label: "Inactive" }] }),
            attr("revenue", "Revenue", "number"),
            attr("createdon", "Created On", "datetime"),
            attr("primarycontactid", "Primary Contact", "lookup", { targets: ["contact"] }),
        ]),
    ],
    ["contact", details(contact, [attr("emailaddress1", "Email", "string")])],
]);
const entities = new Map([
    ["account", account],
    ["contact", contact],
]);
const describe_ = (q: QueryModel) => describeQuery(q, allDetails, entities);
const cond = (attribute: string, operator: string, values: string[] = [], labels?: string[]) => ({ kind: "condition" as const, id: newId(), attribute, operator, values, labels });

describe("describeQuery", () => {
    it("describes an empty filter", () => {
        expect(describe_(emptyQuery("account"))).toBe("All Account rows");
        expect(describe_({ ...emptyQuery("account"), top: 10 })).toBe("Top 10 Account rows");
    });

    it("uses display names, option labels and record names", () => {
        const q = emptyQuery("account");
        q.filter.children = [cond("statecode", "in", ["0", "1"]), cond("primarycontactid", "eq", ["id-1"], ["Ada Lovelace"])];
        expect(describe_(q)).toBe("Account where Status equals Active or Inactive and Primary Contact equals Ada Lovelace");
    });

    it("handles ranges, X-operators, empty checks and nested OR groups", () => {
        const q = emptyQuery("account");
        q.filter.children = [
            cond("revenue", "between", ["1", "5"]),
            { kind: "group", id: newId(), type: "or", children: [cond("createdon", "last-x-days", ["7"]), cond("name", "null")] },
        ];
        expect(describe_(q)).toBe("Account where Revenue is between 1 and 5 and (Created On last 7 days or Account Name is empty)");
    });

    it("skips incomplete conditions", () => {
        const q = emptyQuery("account");
        q.filter.children = [cond("name", "contains"), cond("", "")];
        expect(describe_(q)).toBe("All Account rows");
    });

    it("describes related-table filters", () => {
        const q = emptyQuery("account");
        q.filter.children = [
            {
                kind: "link",
                id: newId(),
                relationship: "r",
                relationshipType: "1:N",
                entity: "contact",
                from: "parentcustomerid",
                to: "accountid",
                match: "not any",
                filter: { kind: "group", id: newId(), type: "and", children: [cond("emailaddress1", "not-null")] },
            },
        ];
        expect(describe_(q)).toBe("Account where without related Contact (Email contains data)");
        expect(linkedEntities(q.filter)).toEqual(["contact"]);
    });
});
