import type { AttrKind } from "../../src/fetchxml/operators";
import type { AttributeInfo, EntityDetails, EntityInfo, OptionInfo } from "../../src/services/types";

export function entity(logicalName: string, displayName: string, primaryName = "name"): EntityInfo {
    return {
        logicalName,
        displayName,
        entitySetName: logicalName + "s",
        primaryId: logicalName + "id",
        primaryName,
        objectTypeCode: 1,
        validForAdvancedFind: true,
        isIntersect: false,
        isCustom: false,
    };
}

export function attr(logicalName: string, displayName: string, kind: AttrKind, extra: { options?: OptionInfo[]; targets?: string[] } = {}): AttributeInfo {
    return {
        logicalName,
        displayName,
        attributeType: kind,
        kind,
        validForAdvancedFind: true,
        validForRead: true,
        isPrimaryId: false,
        isPrimaryName: false,
        isCustom: false,
        ...extra,
    };
}

export function details(e: EntityInfo, attributes: AttributeInfo[]): EntityDetails {
    return { entity: e, attributes, byName: new Map(attributes.map((a) => [a.logicalName, a])), relationships: [] };
}
