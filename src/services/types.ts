import type { AttrKind } from "../fetchxml/operators";

export interface EntityInfo {
    logicalName: string;
    displayName: string;
    entitySetName: string;
    primaryId: string;
    primaryName: string;
    objectTypeCode: number;
    validForAdvancedFind: boolean;
    isIntersect: boolean;
    isCustom: boolean;
}

export interface OptionInfo {
    value: number;
    label: string;
    color?: string;
}

export interface AttributeInfo {
    logicalName: string;
    displayName: string;
    attributeType: string;
    kind: AttrKind;
    validForAdvancedFind: boolean;
    validForRead: boolean;
    isPrimaryId: boolean;
    isPrimaryName: boolean;
    isCustom: boolean;
    targets?: string[];
    options?: OptionInfo[];
}

export interface RelationshipInfo {
    schemaName: string;
    type: "N:1" | "1:N" | "N:N";
    /** Related table. */
    entity: string;
    /** Column on the related table used in the join. */
    from: string;
    /** Column on the current table (N:N: intersect column pointing at related table). */
    to: string;
    /** Lookup column that defines the relationship (for display). */
    lookupAttribute: string;
    intersect?: { entity: string; from: string; to: string };
}

export interface EntityDetails {
    entity: EntityInfo;
    attributes: AttributeInfo[];
    byName: Map<string, AttributeInfo>;
    relationships: RelationshipInfo[];
}

export interface SavedView {
    id: string;
    name: string;
    kind: "system" | "personal";
    fetchXml: string;
    layoutXml?: string;
    isDefault?: boolean;
}

export interface ConnectionInfo {
    id: string;
    name: string;
    url: string;
    environment?: string;
    environmentColor?: string;
}

export interface QueryPage {
    rows: Record<string, unknown>[];
    moreRecords: boolean;
}
