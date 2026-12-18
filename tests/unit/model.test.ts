import { describe, expect, it } from "vitest";
import { countConditions, emptyGroup, linkedEntities, newId, type GroupNode, type LinkNode } from "../../src/fetchxml/model";

const cond = (attribute: string) => ({ kind: "condition" as const, id: newId(), attribute, operator: "eq", values: ["1"] });
const link = (entity: string, ...children: GroupNode["children"]): LinkNode => ({
    kind: "link",
    id: newId(),
    relationship: "r",
    relationshipType: "1:N",
    entity,
    from: "a",
    to: "b",
    match: "any",
    filter: { ...emptyGroup(), children },
});

describe("query model helpers", () => {
    const tree: GroupNode = {
        ...emptyGroup(),
        children: [cond("name"), { ...emptyGroup("or"), children: [cond("x"), link("contact", cond("email"), link("task"))] }],
    };

    it("lists related tables in filters, nested ones included", () => {
        expect(linkedEntities(tree)).toEqual(["contact", "task"]);
        expect(linkedEntities(emptyGroup())).toEqual([]);
    });

    it("counts conditions, with each related table counting as one", () => {
        expect(countConditions(tree)).toBe(5); // name, x, contact link, email, task link
    });
});
