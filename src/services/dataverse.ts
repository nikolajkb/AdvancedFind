/// <reference types="@pptb/types" />
import type { AttrKind } from "../fetchxml/operators";
import { xmlEscape } from "../fetchxml/build";
import { createMockApis } from "../mock/mockApi";
import type { AttributeInfo, ConnectionInfo, EntityDetails, EntityInfo, OptionInfo, QueryPage, RelationshipInfo, SavedView } from "./types";

type DV = DataverseAPI.API;
type TB = ToolBoxAPI.API;

const inToolbox = typeof window !== "undefined" && !!window.dataverseAPI && !!window.toolboxAPI;
const mock = inToolbox ? null : createMockApis();

export const isMock = !inToolbox;
export const dv = (): DV => (inToolbox ? window.dataverseAPI : (mock!.dataverseAPI as unknown as DV));
export const tb = (): TB => (inToolbox ? window.toolboxAPI : (mock!.toolboxAPI as unknown as TB));

type Label = { UserLocalizedLabel?: { Label?: string } | null; LocalizedLabels?: { Label?: string }[] } | null | undefined;
const label = (l: Label, fallback: string) => l?.UserLocalizedLabel?.Label || l?.LocalizedLabels?.[0]?.Label || fallback;
const managed = (v: unknown) => (typeof v === "object" && v !== null ? Boolean((v as { Value?: boolean }).Value) : Boolean(v));

export function errorMessage(e: unknown): string {
    if (e instanceof Error) return e.message;
    if (typeof e === "string") return e;
    try {
        return JSON.stringify(e);
    } catch {
        return String(e);
    }
}

// ---------------------------------------------------------------- connection

export async function getConnection(): Promise<ConnectionInfo | null> {
    const c = await tb().connections.getActiveConnection();
    return c ? { id: c.id, name: c.name, url: c.url, environment: c.environment, environmentColor: c.environmentColor } : null;
}

// ---------------------------------------------------------------- metadata

let entityCache: Promise<EntityInfo[]> | null = null;
const detailsCache = new Map<string, Promise<EntityDetails>>();

export function clearMetadataCache() {
    entityCache = null;
    detailsCache.clear();
}

export function getEntities(): Promise<EntityInfo[]> {
    if (!entityCache) {
        entityCache = dv()
            .queryData(
                "EntityDefinitions?$select=LogicalName,DisplayName,EntitySetName,PrimaryIdAttribute,PrimaryNameAttribute,ObjectTypeCode,IsValidForAdvancedFind,IsIntersect,IsCustomEntity",
            )
            .then((r) =>
                r.value
                    .map(
                        (e): EntityInfo => ({
                            logicalName: String(e.LogicalName),
                            displayName: label(e.DisplayName as Label, String(e.LogicalName)),
                            entitySetName: String(e.EntitySetName ?? ""),
                            primaryId: String(e.PrimaryIdAttribute ?? ""),
                            primaryName: String(e.PrimaryNameAttribute ?? ""),
                            objectTypeCode: Number(e.ObjectTypeCode ?? 0),
                            validForAdvancedFind: managed(e.IsValidForAdvancedFind),
                            isIntersect: Boolean(e.IsIntersect),
                            isCustom: Boolean(e.IsCustomEntity),
                        }),
                    )
                    .sort((a, b) => a.displayName.localeCompare(b.displayName)),
            )
            .catch((err) => {
                entityCache = null;
                throw err;
            });
    }
    return entityCache;
}

function kindOf(type: string, typeName: string, targets?: string[]): AttrKind {
    switch (type) {
        case "String":
            return "string";
        case "Memo":
            return "memo";
        case "Integer":
        case "BigInt":
        case "Decimal":
        case "Double":
        case "Money":
            return "number";
        case "DateTime":
            return "datetime";
        case "Owner":
            return "owner";
        case "Lookup":
        case "Customer":
            return targets?.includes("systemuser") ? "owner" : "lookup";
        case "Picklist":
        case "State":
        case "Status":
            return "optionset";
        case "Boolean":
            return "boolean";
        case "Uniqueidentifier":
            return "guid";
        case "EntityName":
            return "string";
        case "Virtual":
            return typeName === "MultiSelectPicklistType" ? "multioptionset" : "other";
        default:
            return "other";
    }
}

const ATTR_SELECT = "LogicalName,DisplayName,AttributeType,AttributeTypeName,IsValidForAdvancedFind,IsValidForRead,AttributeOf,IsPrimaryId,IsPrimaryName,IsCustomAttribute,IsLogical";

function optionsFrom(os: unknown): OptionInfo[] | undefined {
    const set = os as { Options?: { Value: number; Label: Label; Color?: string }[]; TrueOption?: { Value: number; Label: Label }; FalseOption?: { Value: number; Label: Label } } | null;
    if (!set) return undefined;
    if (set.Options) return set.Options.map((o) => ({ value: o.Value, label: label(o.Label, String(o.Value)), color: o.Color || undefined }));
    if (set.TrueOption && set.FalseOption)
        return [
            { value: set.TrueOption.Value, label: label(set.TrueOption.Label, "Yes") },
            { value: set.FalseOption.Value, label: label(set.FalseOption.Label, "No") },
        ];
    return undefined;
}

async function loadDetails(logicalName: string): Promise<EntityDetails> {
    const base = `EntityDefinitions(LogicalName='${logicalName}')`;
    const q = (path: string) =>
        dv()
            .queryData(`${base}/${path}`)
            .then((r) => r.value)
            .catch(() => [] as Record<string, unknown>[]);
    const entities = await getEntities();
    const entity = entities.find((e) => e.logicalName === logicalName);
    if (!entity) throw new Error(`Table "${logicalName}" was not found.`);

    const [attrs, lookups, picklists, multis, states, statuses, booleans, n1, oneN, nn] = await Promise.all([
        dv()
            .queryData(`${base}/Attributes?$select=${ATTR_SELECT}`)
            .then((r) => r.value),
        q("Attributes/Microsoft.Dynamics.CRM.LookupAttributeMetadata?$select=LogicalName,Targets"),
        q("Attributes/Microsoft.Dynamics.CRM.PicklistAttributeMetadata?$select=LogicalName&$expand=OptionSet($select=Options),GlobalOptionSet($select=Options)"),
        q("Attributes/Microsoft.Dynamics.CRM.MultiSelectPicklistAttributeMetadata?$select=LogicalName&$expand=OptionSet($select=Options),GlobalOptionSet($select=Options)"),
        q("Attributes/Microsoft.Dynamics.CRM.StateAttributeMetadata?$select=LogicalName&$expand=OptionSet($select=Options)"),
        q("Attributes/Microsoft.Dynamics.CRM.StatusAttributeMetadata?$select=LogicalName&$expand=OptionSet($select=Options)"),
        q("Attributes/Microsoft.Dynamics.CRM.BooleanAttributeMetadata?$select=LogicalName&$expand=OptionSet($select=TrueOption,FalseOption)"),
        q("ManyToOneRelationships?$select=SchemaName,ReferencedEntity,ReferencedAttribute,ReferencingAttribute"),
        q("OneToManyRelationships?$select=SchemaName,ReferencingEntity,ReferencingAttribute,ReferencedAttribute"),
        q("ManyToManyRelationships?$select=SchemaName,Entity1LogicalName,Entity2LogicalName,IntersectEntityName,Entity1IntersectAttribute,Entity2IntersectAttribute"),
    ]);

    const targets = new Map(lookups.map((l) => [String(l.LogicalName), (l.Targets as string[]) ?? []]));
    const options = new Map<string, OptionInfo[]>();
    for (const list of [picklists, multis, states, statuses, booleans])
        for (const p of list) {
            const o = optionsFrom(p.OptionSet) ?? optionsFrom(p.GlobalOptionSet);
            if (o) options.set(String(p.LogicalName), o);
        }

    const attributes: AttributeInfo[] = attrs
        .filter((a) => !a.AttributeOf && (a.AttributeType !== "Virtual" || a.AttributeTypeName && (a.AttributeTypeName as { Value?: string }).Value === "MultiSelectPicklistType"))
        .map((a) => {
            const name = String(a.LogicalName);
            const typeName = (a.AttributeTypeName as { Value?: string } | undefined)?.Value ?? "";
            const t = targets.get(name);
            return {
                logicalName: name,
                displayName: label(a.DisplayName as Label, name),
                attributeType: String(a.AttributeType),
                kind: kindOf(String(a.AttributeType), typeName, t),
                validForAdvancedFind: managed(a.IsValidForAdvancedFind),
                validForRead: a.IsValidForRead !== false,
                isPrimaryId: Boolean(a.IsPrimaryId),
                isPrimaryName: Boolean(a.IsPrimaryName),
                isCustom: Boolean(a.IsCustomAttribute),
                targets: t,
                options: options.get(name),
            };
        })
        .sort((a, b) => a.displayName.localeCompare(b.displayName));

    const validEntities = new Set(entities.filter((e) => e.validForAdvancedFind).map((e) => e.logicalName));
    const relationships: RelationshipInfo[] = [];
    for (const r of n1) {
        const target = String(r.ReferencedEntity);
        if (!validEntities.has(target)) continue;
        relationships.push({ schemaName: String(r.SchemaName), type: "N:1", entity: target, from: String(r.ReferencedAttribute), to: String(r.ReferencingAttribute), lookupAttribute: String(r.ReferencingAttribute) });
    }
    for (const r of oneN) {
        const target = String(r.ReferencingEntity);
        if (!validEntities.has(target)) continue;
        relationships.push({ schemaName: String(r.SchemaName), type: "1:N", entity: target, from: String(r.ReferencingAttribute), to: String(r.ReferencedAttribute), lookupAttribute: String(r.ReferencingAttribute) });
    }
    for (const r of nn) {
        const self = String(r.Entity1LogicalName) === logicalName;
        const target = self ? String(r.Entity2LogicalName) : String(r.Entity1LogicalName);
        if (!validEntities.has(target)) continue;
        const targetInfo = entities.find((e) => e.logicalName === target);
        if (!targetInfo) continue;
        relationships.push({
            schemaName: String(r.SchemaName),
            type: "N:N",
            entity: target,
            from: targetInfo.primaryId,
            to: String(self ? r.Entity2IntersectAttribute : r.Entity1IntersectAttribute),
            lookupAttribute: "",
            intersect: { entity: String(r.IntersectEntityName), from: String(self ? r.Entity1IntersectAttribute : r.Entity2IntersectAttribute), to: entity.primaryId },
        });
    }

    return { entity, attributes, byName: new Map(attributes.map((a) => [a.logicalName, a])), relationships };
}

export function getEntityDetails(logicalName: string): Promise<EntityDetails> {
    let p = detailsCache.get(logicalName);
    if (!p) {
        p = loadDetails(logicalName).catch((e) => {
            detailsCache.delete(logicalName);
            throw e;
        });
        detailsCache.set(logicalName, p);
    }
    return p;
}

// ---------------------------------------------------------------- data

export async function runFetch(fetchXml: string, pageSize?: number): Promise<QueryPage> {
    const r = await dv().fetchXmlQuery(fetchXml);
    const more = (r as unknown as Record<string, unknown>)["@Microsoft.Dynamics.CRM.morerecords"];
    return { rows: r.value, moreRecords: more !== undefined ? Boolean(more) : pageSize ? r.value.length >= pageSize : false };
}

/** Count matching rows via an aggregate query. Returns null when the aggregate limit (50k) is exceeded. */
export async function countRows(entity: string, primaryId: string, filterXml: string): Promise<number | null> {
    const xml = `<fetch aggregate="true"><entity name="${xmlEscape(entity)}"><attribute name="${xmlEscape(primaryId)}" aggregate="count" alias="rowcount" />${filterXml}</entity></fetch>`;
    try {
        const r = await dv().fetchXmlQuery(xml);
        return Number(r.value[0]?.rowcount ?? 0);
    } catch (e) {
        if (/AggregateQueryRecordLimit|50000|limit/i.test(errorMessage(e))) return null;
        throw e;
    }
}

export async function searchRecords(entity: EntityInfo, term: string): Promise<{ id: string; name: string }[]> {
    const filter = term.trim() ? `<filter><condition attribute="${xmlEscape(entity.primaryName)}" operator="like" value="%${xmlEscape(term.trim().replace(/[[%_]/g, (c) => `[${c}]`))}%" /></filter>` : "";
    const xml = `<fetch top="25"><entity name="${xmlEscape(entity.logicalName)}"><attribute name="${xmlEscape(entity.primaryId)}" /><attribute name="${xmlEscape(entity.primaryName)}" /><order attribute="${xmlEscape(entity.primaryName)}" />${filter}</entity></fetch>`;
    const r = await dv().fetchXmlQuery(xml);
    return r.value.map((row) => ({ id: String(row[entity.primaryId]), name: String(row[entity.primaryName] ?? "(no name)") }));
}

// ---------------------------------------------------------------- views

export async function getViews(entity: string): Promise<SavedView[]> {
    const [system, personal] = await Promise.all([
        dv()
            .queryData(`savedqueries?$select=savedqueryid,name,fetchxml,layoutxml,isdefault&$filter=${encodeURIComponent(`returnedtypecode eq '${entity}' and querytype eq 0 and statecode eq 0`)}&$orderby=name`)
            .then((r) => r.value)
            .catch(() => []),
        dv()
            .queryData(`userqueries?$select=userqueryid,name,fetchxml,layoutxml&$filter=${encodeURIComponent(`returnedtypecode eq '${entity}' and querytype eq 0 and statecode eq 0`)}&$orderby=name`)
            .then((r) => r.value)
            .catch(() => []),
    ]);
    return [
        ...personal.map((v): SavedView => ({ id: String(v.userqueryid), name: String(v.name), kind: "personal", fetchXml: String(v.fetchxml ?? ""), layoutXml: (v.layoutxml as string) || undefined })),
        ...system.map((v): SavedView => ({ id: String(v.savedqueryid), name: String(v.name), kind: "system", fetchXml: String(v.fetchxml ?? ""), layoutXml: (v.layoutxml as string) || undefined, isDefault: Boolean(v.isdefault) })),
    ].filter((v) => v.fetchXml);
}

export async function savePersonalView(entity: string, name: string, fetchXml: string, layoutXml: string, existingId?: string): Promise<string> {
    const record = { name, returnedtypecode: entity, fetchxml: fetchXml, layoutxml: layoutXml, querytype: 0 };
    if (existingId) {
        await dv().update("userquery", existingId, { name, fetchxml: fetchXml, layoutxml: layoutXml });
        return existingId;
    }
    const r = await dv().create("userquery", record);
    return r.id;
}

// ---------------------------------------------------------------- toolbox helpers

export async function notify(title: string, body: string, type: "info" | "success" | "warning" | "error" = "info") {
    try {
        await tb().utils.showNotification({ title, body, type, duration: type === "error" ? 6000 : 3000 });
    } catch {
        /* notification failures are not important */
    }
}

export async function openRecord(conn: ConnectionInfo | null, entity: string, id: string) {
    if (!conn) return;
    const url = `${conn.url.replace(/\/$/, "")}/main.aspx?etn=${encodeURIComponent(entity)}&id=${encodeURIComponent(id)}&pagetype=entityrecord`;
    try {
        await tb().utils.openInConnectionBrowser(url);
    } catch {
        window.open(url, "_blank");
    }
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
    try {
        const v = await tb().settings.get(key);
        return v === undefined || v === null ? fallback : (v as T);
    } catch {
        return fallback;
    }
}

export async function setSetting(key: string, value: unknown) {
    try {
        await tb().settings.set(key, value);
    } catch {
        /* ignore */
    }
}
