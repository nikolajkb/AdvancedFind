import { emptyQuery, newId, type QueryModel } from "../fetchxml/model";

/** Sample query used by `npm run dev` with ?demo (mock backend only). */
export function demoQuery(): QueryModel {
    const q = emptyQuery("account");
    q.columns = [
        { id: newId(), alias: null, attribute: "name", width: 220 },
        { id: newId(), alias: null, attribute: "industrycode" },
        { id: newId(), alias: null, attribute: "revenue", width: 130 },
        { id: newId(), alias: null, attribute: "primarycontactid", width: 180 },
        { id: newId(), alias: "primarycontactid", attribute: "emailaddress1", width: 240 },
        { id: newId(), alias: null, attribute: "createdon" },
    ];
    q.columnLinks = [{ alias: "primarycontactid", relationship: "account_primary_contact", entity: "contact", from: "contactid", to: "primarycontactid" }];
    q.sorts = [{ alias: null, attribute: "name", descending: false }];
    q.filter.children = [
        { kind: "condition", id: newId(), attribute: "statecode", operator: "in", values: ["0"] },
        {
            kind: "group",
            id: newId(),
            type: "or",
            children: [
                { kind: "condition", id: newId(), attribute: "industrycode", operator: "in", values: ["3", "4"] },
                { kind: "condition", id: newId(), attribute: "numberofemployees", operator: "gt", values: ["500"] },
            ],
        },
        {
            kind: "link",
            id: newId(),
            relationship: "contact_customer_accounts",
            relationshipType: "1:N",
            entity: "contact",
            from: "parentcustomerid",
            to: "accountid",
            match: "any",
            filter: { kind: "group", id: newId(), type: "and", children: [{ kind: "condition", id: newId(), attribute: "emailaddress1", operator: "not-null", values: [] }] },
        },
    ];
    return q;
}
