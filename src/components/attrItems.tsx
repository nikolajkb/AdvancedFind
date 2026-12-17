import {
    CalendarLtrRegular,
    CheckboxCheckedRegular,
    KeyRegular,
    LinkRegular,
    NumberSymbolRegular,
    OptionsRegular,
    PersonRegular,
    TextAlignLeftRegular,
    TextTRegular,
    QuestionCircleRegular,
} from "@fluentui/react-icons";
import type { AttrKind } from "../fetchxml/operators";
import type { AttributeInfo, EntityDetails } from "../services/types";
import type { ComboItem } from "./SearchCombo";

export function kindIcon(kind: AttrKind) {
    switch (kind) {
        case "string":
            return <TextTRegular />;
        case "memo":
            return <TextAlignLeftRegular />;
        case "number":
            return <NumberSymbolRegular />;
        case "datetime":
            return <CalendarLtrRegular />;
        case "lookup":
            return <LinkRegular />;
        case "owner":
            return <PersonRegular />;
        case "optionset":
        case "multioptionset":
            return <OptionsRegular />;
        case "boolean":
            return <CheckboxCheckedRegular />;
        case "guid":
            return <KeyRegular />;
        default:
            return <QuestionCircleRegular />;
    }
}

export const KIND_LABEL: Record<AttrKind, string> = {
    string: "Text",
    memo: "Multiline text",
    number: "Number",
    datetime: "Date and time",
    lookup: "Lookup",
    owner: "Lookup (user)",
    optionset: "Choice",
    multioptionset: "Choices",
    boolean: "Yes/No",
    guid: "Unique identifier",
    other: "Other",
};

/** Attributes usable for filtering / display. */
export function usableAttributes(d: EntityDetails | undefined, showAll: boolean): AttributeInfo[] {
    if (!d) return [];
    return d.attributes.filter((a) => a.validForRead && (showAll || a.validForAdvancedFind || a.isPrimaryId) && a.kind !== "other");
}

export function attributeItems(attrs: AttributeInfo[]): ComboItem[] {
    return attrs.map((a) => ({ key: a.logicalName, text: a.displayName, secondary: `${a.logicalName} · ${KIND_LABEL[a.kind]}`, icon: kindIcon(a.kind) }));
}
