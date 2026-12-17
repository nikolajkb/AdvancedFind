import { describe, expect, it } from "vitest";
import { buildFetchXml, buildFilterXml, isConditionComplete } from "../../src/fetchxml/build";
import { emptyQuery, newId, type QueryModel } from "../../src/fetchxml/model";
import { parseFetchXml } from "../../src/fetchxml/parse";

const strip = (q: QueryModel) => JSON.parse(JSON.stringify(q, (k, v) => (k === "id" || k === "relationship" ? undefined : v)));

describe("FetchXML builder", () => {
    it("builds nested groups, contains, multi values and related filters", () => {
        const q = emptyQuery("account");
        q.columns = [
            { id: newId(), alias: null, attribute: "name" },
            { id: newId(), alias: "pc", attribute: "fullname" },
        ];
        q.columnLinks = [{ alias: "pc", relationship: "account_primary_contact", entity: "contact", from: "contactid", to: "primarycontactid" }];
        q.sorts = [{ alias: null, attribute: "name", descending: true }];
        q.filter.children = [
            { kind: "condition", id: newId(), attribute: "name", operator: "contains", values: ["50% off & more"] },
            {
                kind: "group",
                id: newId(),
                type: "or",
                children: [
                    { kind: "condition", id: newId(), attribute: "statecode", operator: "in", values: ["0", "1"] },
                    { kind: "condition", id: newId(), attribute: "createdon", operator: "last-x-days", values: ["30"] },
                    { kind: "condition", id: newId(), attribute: "revenue", operator: "eq", values: [] }, // incomplete: skipped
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
                match: "not any",
                filter: { kind: "group", id: newId(), type: "and", children: [{ kind: "condition", id: newId(), attribute: "emailaddress1", operator: "null", values: [] }] },
            },
        ];
        const xml = buildFetchXml(q, { pageSize: 50, page: 2 });
        expect(xml).toContain('count="50" page="2"');
        expect(xml).toContain('operator="like" value="%50[%] off &amp; more%"');
        expect(xml).toContain("<value>1</value>");
        expect(xml).toContain('operator="last-x-days" value="30"');
        expect(xml).not.toContain("revenue");
        expect(xml).toContain('link-type="not any"');
        expect(xml).toContain('<order attribute="name" descending="true" />');
        expect(xml).toContain('alias="pc"');

        const parsed = parseFetchXml(xml);
        expect(parsed.warnings).toEqual([]);
        const expected = strip(q);
        // incomplete condition was dropped by the builder
        expected.filter.children[1].children.pop();
        expect(strip(parsed.query)).toEqual(expected);
    });

    it("round-trips N:N related filters", () => {
        const q = emptyQuery("account");
        q.filter.children = [
            {
                kind: "link",
                id: newId(),
                relationship: "accountleads_association",
                relationshipType: "N:N",
                entity: "lead",
                from: "leadid",
                to: "leadid",
                match: "any",
                intersect: { entity: "accountleads", from: "accountid", to: "accountid" },
                filter: { kind: "group", id: newId(), type: "and", children: [{ kind: "condition", id: newId(), attribute: "subject", operator: "begins-with", values: ["X"] }] },
            },
        ];
        const parsed = parseFetchXml(buildFetchXml(q));
        const link = parsed.query.filter.children[0];
        expect(link.kind).toBe("link");
        if (link.kind === "link") {
            expect(link.intersect).toEqual({ entity: "accountleads", from: "accountid", to: "accountid" });
            expect(link.entity).toBe("lead");
            expect(link.filter.children).toHaveLength(1);
        }
    });

    it("converts classic inner-join views and applies layout", () => {
        const xml = `<fetch version="1.0" mapping="logical"><entity name="contact"><attribute name="fullname"/><attribute name="contactid"/><attribute name="emailaddress1"/>
          <filter type="or"><condition attribute="statecode" operator="eq" value="0"/><condition attribute="firstname" operator="like" value="Jo%"/></filter>
          <link-entity name="account" from="accountid" to="parentcustomerid" alias="acc"><filter><condition attribute="name" operator="not-null"/></filter></link-entity>
          </entity></fetch>`;
        const layout = `<grid><row><cell name="emailaddress1" width="200"/><cell name="fullname" width="300"/></row></grid>`;
        const { query, warnings } = parseFetchXml(xml, layout);
        expect(warnings).toEqual([]);
        expect(query.columns.map((c) => [c.attribute, c.width])).toEqual([
            ["emailaddress1", 200],
            ["fullname", 300],
        ]);
        // OR root + inner link => AND( OR(...), any(account) )
        expect(query.filter.type).toBe("and");
        expect(query.filter.children[0].kind).toBe("group");
        expect(query.filter.children[1].kind).toBe("link");
        const or = query.filter.children[0];
        if (or.kind === "group") expect(or.children[1]).toMatchObject({ operator: "like", values: ["Jo%"] });
    });

    it("uses top instead of paging and round-trips it", () => {
        const q = { ...emptyQuery("account"), top: 25 };
        const xml = buildFetchXml(q, { pageSize: 100, page: 1 });
        expect(xml).toContain('top="25"');
        expect(xml).not.toContain("count=");
        expect(parseFetchXml(xml).query.top).toBe(25);
    });

    it("rejects invalid xml", () => {
        expect(() => parseFetchXml("<fetch><entity")).toThrow();
    });
});

describe("isConditionComplete", () => {
    const c = (operator: string, values: string[]) => ({ kind: "condition" as const, id: "x", attribute: "a", operator, values });
    it("knows how many values each operator needs", () => {
        expect(isConditionComplete(c("null", []))).toBe(true);
        expect(isConditionComplete(c("eq", []))).toBe(false);
        expect(isConditionComplete(c("eq", ["  "]))).toBe(false);
        expect(isConditionComplete(c("eq", ["1"]))).toBe(true);
        expect(isConditionComplete(c("between", ["1"]))).toBe(false);
        expect(isConditionComplete(c("between", ["1", "2"]))).toBe(true);
        expect(isConditionComplete(c("in", ["1"]))).toBe(true);
        expect(isConditionComplete({ ...c("eq", ["1"]), attribute: "" })).toBe(false);
    });
});

describe("buildFetchXml details", () => {
    it("returns nothing without a table", () => {
        expect(buildFetchXml(emptyQuery())).toBe("");
    });

    it("omits an empty filter and adds required attributes once", () => {
        const q = emptyQuery("account");
        q.columns = [{ id: "1", alias: null, attribute: "accountid" }];
        const xml = buildFetchXml(q, { ensureAttributes: ["accountid", "name"] });
        expect(xml).not.toContain("<filter");
        expect(xml.match(/attribute name="accountid"/g)).toHaveLength(1);
        expect(xml).toContain('attribute name="name"');
        expect(buildFilterXml(q)).toBe("");
    });

    it("emits distinct and skips unused column links", () => {
        const q = { ...emptyQuery("account"), distinct: true };
        q.columnLinks = [{ alias: "pc", relationship: "r", entity: "contact", from: "contactid", to: "primarycontactid" }];
        const xml = buildFetchXml(q);
        expect(xml).toContain('distinct="true"');
        expect(xml).not.toContain("link-entity");
    });
});

describe("parseFetchXml warnings", () => {
    it("reports what the builder cannot show", () => {
        const xml = `<fetch aggregate="true"><entity name="account"><all-attributes/>
            <filter><condition entityname="c" attribute="x" operator="eq" value="1"/><condition attribute="a" operator="eq" valueof="b"/></filter>
            <link-entity name="contact" from="contactid" to="primarycontactid" link-type="outer"><filter><condition attribute="y" operator="null"/></filter></link-entity>
            </entity></fetch>`;
        const { warnings, query } = parseFetchXml(xml);
        expect(warnings).toHaveLength(5);
        expect(query.filter.children).toHaveLength(0);
    });

    it("keeps lookup names from uiname", () => {
        const xml = `<fetch><entity name="account"><filter><condition attribute="ownerid" operator="in"><value uiname="Ada">id-1</value><value uiname="Bob">id-2</value></condition></filter></entity></fetch>`;
        expect(parseFetchXml(xml).query.filter.children[0]).toMatchObject({ operator: "in", values: ["id-1", "id-2"], labels: ["Ada", "Bob"] });
    });

    it("requires a <fetch> root with an <entity>", () => {
        expect(() => parseFetchXml("<query/>")).toThrow(/fetch/);
        expect(() => parseFetchXml("<fetch/>")).toThrow(/entity/);
    });
});
