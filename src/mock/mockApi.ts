/**
 * Minimal in-browser stand-in for window.dataverseAPI / window.toolboxAPI so the tool can be
 * developed with `npm run dev` outside Power Platform ToolBox. Not used inside PPTB.
 */

type Row = Record<string, unknown>;
type A = { n: string; d: string; t: string; targets?: string[]; options?: [number, string][]; pk?: boolean; pn?: boolean };

const lbl = (s: string) => ({ UserLocalizedLabel: { Label: s }, LocalizedLabels: [{ Label: s }] });

const META: Record<string, { d: string; set: string; pk: string; pn: string; otc: number; attrs: A[] }> = {
    account: {
        d: "Account",
        set: "accounts",
        pk: "accountid",
        pn: "name",
        otc: 1,
        attrs: [
            { n: "accountid", d: "Account", t: "Uniqueidentifier", pk: true },
            { n: "name", d: "Account Name", t: "String", pn: true },
            { n: "accountnumber", d: "Account Number", t: "String" },
            { n: "revenue", d: "Annual Revenue", t: "Money" },
            { n: "numberofemployees", d: "Number of Employees", t: "Integer" },
            { n: "industrycode", d: "Industry", t: "Picklist", options: [[1, "Accounting"], [2, "Agriculture"], [3, "Consulting"], [4, "Manufacturing"], [5, "Retail"]] },
            { n: "statecode", d: "Status", t: "State", options: [[0, "Active"], [1, "Inactive"]] },
            { n: "statuscode", d: "Status Reason", t: "Status", options: [[1, "Active"], [2, "Inactive"]] },
            { n: "createdon", d: "Created On", t: "DateTime" },
            { n: "primarycontactid", d: "Primary Contact", t: "Lookup", targets: ["contact"] },
            { n: "ownerid", d: "Owner", t: "Owner", targets: ["systemuser", "team"] },
            { n: "donotemail", d: "Do not allow Emails", t: "Boolean", options: [[1, "Do Not Allow"], [0, "Allow"]] },
            { n: "description", d: "Description", t: "Memo" },
        ],
    },
    contact: {
        d: "Contact",
        set: "contacts",
        pk: "contactid",
        pn: "fullname",
        otc: 2,
        attrs: [
            { n: "contactid", d: "Contact", t: "Uniqueidentifier", pk: true },
            { n: "fullname", d: "Full Name", t: "String", pn: true },
            { n: "firstname", d: "First Name", t: "String" },
            { n: "lastname", d: "Last Name", t: "String" },
            { n: "emailaddress1", d: "Email", t: "String" },
            { n: "parentcustomerid", d: "Company Name", t: "Customer", targets: ["account", "contact"] },
            { n: "birthdate", d: "Birthday", t: "DateTime" },
            { n: "statecode", d: "Status", t: "State", options: [[0, "Active"], [1, "Inactive"]] },
            { n: "ownerid", d: "Owner", t: "Owner", targets: ["systemuser", "team"] },
            { n: "createdon", d: "Created On", t: "DateTime" },
        ],
    },
    systemuser: {
        d: "User",
        set: "systemusers",
        pk: "systemuserid",
        pn: "fullname",
        otc: 8,
        attrs: [
            { n: "systemuserid", d: "User", t: "Uniqueidentifier", pk: true },
            { n: "fullname", d: "Full Name", t: "String", pn: true },
            { n: "internalemailaddress", d: "Primary Email", t: "String" },
        ],
    },
};

const RELS = {
    n1: [
        { SchemaName: "account_primary_contact", ReferencingEntity: "account", ReferencingAttribute: "primarycontactid", ReferencedEntity: "contact", ReferencedAttribute: "contactid" },
        { SchemaName: "contact_customer_accounts", ReferencingEntity: "contact", ReferencingAttribute: "parentcustomerid", ReferencedEntity: "account", ReferencedAttribute: "accountid" },
        { SchemaName: "user_accounts", ReferencingEntity: "account", ReferencingAttribute: "ownerid", ReferencedEntity: "systemuser", ReferencedAttribute: "systemuserid" },
        { SchemaName: "user_contacts", ReferencingEntity: "contact", ReferencingAttribute: "ownerid", ReferencedEntity: "systemuser", ReferencedAttribute: "systemuserid" },
    ],
};

const guid = (prefix: number, i: number) => `${prefix.toString(16).padStart(8, "0")}-0000-4000-8000-${i.toString(16).padStart(12, "0")}`;
const FIRST = ["Ada", "Grace", "Linus", "Margaret", "Alan", "Barbara", "Dennis", "Frances", "Ken", "Radia", "Tim", "Hedy"];
const LAST = ["Lovelace", "Hopper", "Torvalds", "Hamilton", "Turing", "Liskov", "Ritchie", "Allen", "Thompson", "Perlman", "Berners-Lee", "Lamarr"];
const COMP = ["Contoso", "Fabrikam", "Northwind", "Adventure Works", "Tailspin", "Litware", "Proseware", "Wide World", "Coho", "Alpine Ski"];
const SUFFIX = ["Ltd", "Inc", "Group", "Partners", "Labs", "Traders", "Holdings"];

const users: Row[] = FIRST.slice(0, 5).map((f, i) => ({ systemuserid: guid(8, i), fullname: `${f} ${LAST[i]}`, internalemailaddress: `${f.toLowerCase()}@contoso.dev` }));
const contacts: Row[] = Array.from({ length: 240 }, (_, i) => {
    const f = FIRST[i % FIRST.length];
    const l = LAST[(i * 7) % LAST.length];
    return {
        contactid: guid(2, i),
        firstname: f,
        lastname: l,
        fullname: `${f} ${l}`,
        emailaddress1: i % 9 === 0 ? null : `${f}.${l}${i}@example.com`.toLowerCase(),
        parentcustomerid: guid(1, i % 137),
        birthdate: new Date(1960 + (i % 40), i % 12, (i % 27) + 1).toISOString(),
        statecode: i % 11 === 0 ? 1 : 0,
        ownerid: guid(8, i % 5),
        createdon: new Date(Date.now() - i * 86400000 * 3).toISOString(),
    };
});
const accounts: Row[] = Array.from({ length: 137 }, (_, i) => ({
    accountid: guid(1, i),
    name: `${COMP[i % COMP.length]} ${SUFFIX[i % SUFFIX.length]}${i >= 70 ? " " + (i - 69) : ""}`,
    accountnumber: i % 5 === 0 ? null : `AC-${(1000 + i).toString()}`,
    revenue: (i * 7919) % 5_000_000,
    numberofemployees: (i * 37) % 900,
    industrycode: (i % 5) + 1,
    statecode: i % 13 === 0 ? 1 : 0,
    statuscode: i % 13 === 0 ? 2 : 1,
    createdon: new Date(Date.now() - i * 86400000 * 5).toISOString(),
    primarycontactid: i % 4 === 0 ? null : guid(2, (i * 3) % 240),
    ownerid: guid(8, i % 5),
    donotemail: i % 3 === 0,
    description: i % 2 ? `Long-standing customer #${i}.` : null,
}));
const DATA: Record<string, Row[]> = { account: accounts, contact: contacts, systemuser: users };
const userQueries: Row[] = [];

function attrMeta(entity: string) {
    return META[entity].attrs.map((a) => ({
        LogicalName: a.n,
        DisplayName: lbl(a.d),
        AttributeType: a.t,
        AttributeTypeName: { Value: a.t + "Type" },
        IsValidForAdvancedFind: { Value: true },
        IsValidForRead: true,
        AttributeOf: null,
        IsPrimaryId: !!a.pk,
        IsPrimaryName: !!a.pn,
        IsCustomAttribute: false,
        Targets: a.targets,
        OptionSet: a.options
            ? a.t === "Boolean"
                ? { TrueOption: { Value: 1, Label: lbl(a.options[0][1]) }, FalseOption: { Value: 0, Label: lbl(a.options[1][1]) } }
                : { Options: a.options.map(([v, l]) => ({ Value: v, Label: lbl(l) })) }
            : null,
    }));
}

const CAST: Record<string, string[]> = {
    LookupAttributeMetadata: ["Lookup", "Customer", "Owner"],
    PicklistAttributeMetadata: ["Picklist"],
    StateAttributeMetadata: ["State"],
    StatusAttributeMetadata: ["Status"],
    BooleanAttributeMetadata: ["Boolean"],
    MultiSelectPicklistAttributeMetadata: [],
};

async function queryData(q: string): Promise<{ value: Row[] }> {
    await new Promise((r) => setTimeout(r, 120));
    if (q.startsWith("EntityDefinitions?")) {
        return {
            value: Object.entries(META).map(([n, m]) => ({
                LogicalName: n,
                DisplayName: lbl(m.d),
                EntitySetName: m.set,
                PrimaryIdAttribute: m.pk,
                PrimaryNameAttribute: m.pn,
                ObjectTypeCode: m.otc,
                IsValidForAdvancedFind: { Value: true },
                IsIntersect: false,
                IsCustomEntity: false,
            })),
        };
    }
    const m = q.match(/^EntityDefinitions\(LogicalName='(\w+)'\)\/(\w+)(?:\/Microsoft\.Dynamics\.CRM\.(\w+))?/);
    if (m) {
        const [, entity, path, cast] = m;
        if (path === "Attributes") {
            const all = attrMeta(entity);
            return { value: cast ? all.filter((a) => CAST[cast]?.includes(String(a.AttributeType))) : all };
        }
        if (path === "ManyToOneRelationships") return { value: RELS.n1.filter((r) => r.ReferencingEntity === entity) };
        if (path === "OneToManyRelationships") return { value: RELS.n1.filter((r) => r.ReferencedEntity === entity) };
        return { value: [] };
    }
    if (q.startsWith("savedqueries")) {
        const entity = decodeURIComponent(q).match(/returnedtypecode eq '(\w+)'/)?.[1] ?? "";
        const meta = META[entity];
        if (!meta) return { value: [] };
        const cols = meta.attrs.slice(1, 5).map((a) => a.n);
        return {
            value: [
                {
                    savedqueryid: guid(99, meta.otc),
                    name: `Active ${meta.d}s`,
                    isdefault: true,
                    fetchxml: `<fetch version="1.0" mapping="logical"><entity name="${entity}">${cols.map((c) => `<attribute name="${c}"/>`).join("")}<attribute name="${meta.pk}"/><order attribute="${meta.pn}"/><filter><condition attribute="statecode" operator="eq" value="0"/></filter></entity></fetch>`,
                    layoutxml: `<grid><row>${cols.map((c) => `<cell name="${c}" width="150"/>`).join("")}</row></grid>`,
                },
            ],
        };
    }
    if (q.startsWith("userqueries")) {
        const entity = decodeURIComponent(q).match(/returnedtypecode eq '(\w+)'/)?.[1] ?? "";
        return { value: userQueries.filter((u) => u.returnedtypecode === entity) };
    }
    return { value: [] };
}

function formatted(entity: string, attr: string, value: unknown): string | undefined {
    const a = META[entity]?.attrs.find((x) => x.n === attr);
    if (!a || value === null || value === undefined) return undefined;
    if (a.options) return a.options.find(([v]) => v === (typeof value === "boolean" ? (value ? 1 : 0) : value))?.[1];
    if (a.t === "Money") return `$${Number(value).toLocaleString()}`;
    if (a.t === "DateTime") return new Date(String(value)).toLocaleString();
    if (a.targets) {
        for (const t of a.targets) {
            const target = DATA[t]?.find((r) => r[META[t].pk] === value);
            if (target) return String(target[META[t].pn]);
        }
    }
    return undefined;
}

function project(entity: string, row: Row, attrs: string[], prefix = ""): Row {
    const out: Row = {};
    for (const attr of attrs) {
        const a = META[entity]?.attrs.find((x) => x.n === attr);
        const value = row[attr] ?? null;
        const key = a?.targets && !prefix ? `_${attr}_value` : `${prefix}${attr}`;
        out[key] = value;
        const f = formatted(entity, attr, value);
        if (f !== undefined) out[`${key}@OData.Community.Display.V1.FormattedValue`] = f;
        if (a?.targets && value) out[`${key}@Microsoft.Dynamics.CRM.lookuplogicalname`] = a.targets.find((t) => DATA[t]?.some((r) => r[META[t].pk] === value)) ?? a.targets[0];
    }
    return out;
}

function matches(row: Row, filter: Element | undefined): boolean {
    if (!filter) return true;
    const isOr = filter.getAttribute("type") === "or";
    const results: boolean[] = [];
    for (const c of Array.from(filter.children)) {
        if (c.tagName === "filter") results.push(matches(row, c));
        else if (c.tagName === "condition") {
            const v = row[c.getAttribute("attribute") ?? ""];
            const op = c.getAttribute("operator");
            const val = c.getAttribute("value") ?? "";
            const vals = Array.from(c.getElementsByTagName("value")).map((x) => x.textContent ?? "");
            const s = String(v ?? "").toLowerCase();
            const like = (p: string) => new RegExp("^" + p.toLowerCase().replace(/[.*+?^${}()|\\]/g, "\\$&").replace(/\[(.)\]/g, "$1").replace(/%/g, ".*").replace(/_/g, ".") + "$").test(s);
            switch (op) {
                case "eq":
                    results.push(s === val.toLowerCase() || String(Number(v)) === val);
                    break;
                case "ne":
                    results.push(!(s === val.toLowerCase()));
                    break;
                case "like":
                    results.push(like(val));
                    break;
                case "not-like":
                    results.push(!like(val));
                    break;
                case "begins-with":
                    results.push(s.startsWith(val.toLowerCase()));
                    break;
                case "null":
                    results.push(v === null || v === undefined);
                    break;
                case "not-null":
                    results.push(v !== null && v !== undefined);
                    break;
                case "in":
                    results.push(vals.includes(String(v)));
                    break;
                case "not-in":
                    results.push(!vals.includes(String(v)));
                    break;
                case "gt":
                    results.push(Number(v) > Number(val));
                    break;
                case "lt":
                    results.push(Number(v) < Number(val));
                    break;
                default:
                    results.push(true); // other operators are not simulated
            }
        } else results.push(true); // related filters are not simulated
    }
    if (!results.length) return true;
    return isOr ? results.some(Boolean) : results.every(Boolean);
}

async function fetchXmlQuery(xml: string): Promise<{ value: Row[] }> {
    await new Promise((r) => setTimeout(r, 250));
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const fetch = doc.documentElement;
    const entityEl = fetch.getElementsByTagName("entity")[0];
    const entity = entityEl.getAttribute("name") ?? "";
    if (!DATA[entity]) throw new Error(`Mock has no data for "${entity}"`);
    const direct = (el: Element, tag: string) => Array.from(el.children).filter((c) => c.tagName === tag);
    let rows = DATA[entity].filter((r) => direct(entityEl, "filter").every((f) => matches(r, f)));
    if (fetch.getAttribute("aggregate") === "true") return { value: [{ rowcount: rows.length }] };
    for (const o of direct(entityEl, "order").reverse()) {
        const a = o.getAttribute("attribute") ?? "";
        const desc = o.getAttribute("descending") === "true" ? -1 : 1;
        rows = [...rows].sort((x, y) => (String(x[a] ?? "") > String(y[a] ?? "") ? desc : String(x[a] ?? "") < String(y[a] ?? "") ? -desc : 0));
    }
    const count = Number(fetch.getAttribute("count") || fetch.getAttribute("top") || 5000);
    const page = Number(fetch.getAttribute("page") || 1);
    const slice = rows.slice((page - 1) * count, page * count);
    const attrs = direct(entityEl, "attribute").map((a) => a.getAttribute("name") ?? "");
    const links = direct(entityEl, "link-entity").filter((l) => l.getAttribute("alias"));
    return {
        value: slice.map((r) => {
            let out = project(entity, r, attrs);
            for (const l of links) {
                const le = l.getAttribute("name") ?? "";
                const target = DATA[le]?.find((x) => x[l.getAttribute("from") ?? ""] === r[l.getAttribute("to") ?? ""]);
                if (target) out = { ...out, ...project(le, target, direct(l, "attribute").map((a) => a.getAttribute("name") ?? ""), `${l.getAttribute("alias")}.`) };
            }
            return out;
        }),
        ...{ "@Microsoft.Dynamics.CRM.morerecords": page * count < rows.length },
    };
}

export function createMockApis() {
    const settings = new Map<string, unknown>(Object.entries(JSON.parse(localStorage.getItem("af-mock-settings") ?? "{}")));
    const persist = () => localStorage.setItem("af-mock-settings", JSON.stringify(Object.fromEntries(settings)));
    return {
        dataverseAPI: {
            queryData,
            fetchXmlQuery,
            retrieveMultiple: fetchXmlQuery,
            create: async (entity: string, record: Row) => {
                const id = crypto.randomUUID();
                if (entity === "userquery") userQueries.push({ ...record, userqueryid: id });
                return { id };
            },
            update: async (entity: string, id: string, record: Row) => {
                if (entity === "userquery") Object.assign(userQueries.find((u) => u.userqueryid === id) ?? {}, record);
            },
        },
        toolboxAPI: {
            connections: {
                getActiveConnection: async () => ({ id: "mock", name: "Mock environment", url: "https://contoso-dev.crm.dynamics.com", environment: "Dev", environmentColor: "#2e7d32" }),
            },
            utils: {
                showNotification: async (o: { title: string; body: string }) => console.info(`[notification] ${o.title}: ${o.body}`),
                copyToClipboard: (t: string) => navigator.clipboard.writeText(t),
                getCurrentTheme: async () => (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
                openInConnectionBrowser: async (url: string) => void window.open(url, "_blank"),
            },
            fileSystem: {
                saveFile: async (name: string, content: string) => {
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(new Blob([content]));
                    a.download = name;
                    a.click();
                    return name;
                },
                selectPath: async () => null,
                readText: async () => "",
            },
            settings: {
                get: async (k: string) => settings.get(k),
                set: async (k: string, v: unknown) => {
                    settings.set(k, v);
                    persist();
                },
            },
            events: { on: () => undefined, off: () => undefined },
        },
    };
}
