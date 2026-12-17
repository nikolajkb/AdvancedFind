import {
    Button,
    Dropdown,
    Input,
    makeStyles,
    mergeClasses,
    Option,
    Popover,
    PopoverSurface,
    PopoverTrigger,
    Spinner,
    Tag,
    TagGroup,
    tokens,
    Tooltip,
} from "@fluentui/react-components";
import { AddRegular, SearchRegular } from "@fluentui/react-icons";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "../context";
import type { ConditionNode } from "../fetchxml/model";
import { findOperator } from "../fetchxml/operators";
import { useDebounced } from "../hooks";
import { errorMessage, searchRecords } from "../services/dataverse";
import type { AttributeInfo } from "../services/types";

const useStyles = makeStyles({
    row: { display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap", minWidth: 0, flex: 1 },
    grow: { flex: 1, minWidth: "100px" },
    choice: { "& .fui-Dropdown__button": { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
    small: { width: "110px" },
    and: { color: tokens.colorNeutralForeground3 },
    tags: { flexWrap: "wrap", gap: "4px" },
    lookup: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", flex: 1, minWidth: "140px" },
    popover: { width: "340px", display: "flex", flexDirection: "column", gap: "8px" },
    results: { maxHeight: "260px", overflowY: "auto", display: "flex", flexDirection: "column" },
    result: {
        textAlign: "left",
        justifyContent: "flex-start",
        fontWeight: tokens.fontWeightRegular,
    },
    hint: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, padding: "4px" },
});

const GUID = /^\{?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}?$/i;

function toInputDate(v: string | undefined) {
    if (!v) return "";
    return v.slice(0, 10);
}

/** Edits the value(s) of a condition according to attribute type and operator shape. */
export function ValueEditor({ cond, attr, onChange }: { cond: ConditionNode; attr: AttributeInfo; onChange: (values: string[], labels?: string[]) => void }) {
    const s = useStyles();
    const op = findOperator(attr.kind, cond.operator);
    const v = cond.values;

    if (op.shape === "none") return null;

    if (op.shape === "count") {
        return <Input size="small" className={s.small} type="number" min={1} placeholder="X" value={v[0] ?? ""} onChange={(_, d) => onChange([d.value])} aria-label="Value" />;
    }

    if (attr.kind === "optionset" || attr.kind === "multioptionset" || attr.kind === "boolean") {
        const opts = attr.options ?? (attr.kind === "boolean" ? [{ value: 1, label: "Yes" }, { value: 0, label: "No" }] : []);
        const multi = op.shape === "multi";
        const selected = v.filter(Boolean);
        const text = selected.map((x) => opts.find((o) => String(o.value) === x)?.label ?? x).join(", ");
        return (
            <Dropdown
                size="small"
                className={mergeClasses(s.grow, s.choice)}
                multiselect={multi}
                placeholder={multi ? "Select one or more" : "Select a value"}
                selectedOptions={selected}
                value={text}
                onOptionSelect={(_, d) => onChange(multi ? d.selectedOptions : [d.optionValue ?? ""])}
                aria-label="Value"
            >
                {opts.map((o) => (
                    <Option key={o.value} value={String(o.value)}>
                        {o.label}
                    </Option>
                ))}
            </Dropdown>
        );
    }

    if (attr.kind === "lookup" || attr.kind === "owner") {
        return <LookupValue attr={attr} cond={cond} multi={op.shape === "multi"} onChange={onChange} />;
    }

    const inputType = attr.kind === "datetime" ? "date" : attr.kind === "number" ? "number" : "text";
    const fmt = (x: string | undefined) => (attr.kind === "datetime" ? toInputDate(x) : (x ?? ""));

    if (op.shape === "range") {
        return (
            <div className={s.row}>
                <Input size="small" className={s.grow} type={inputType} value={fmt(v[0])} onChange={(_, d) => onChange([d.value, v[1] ?? ""])} aria-label="From" />
                <span className={s.and}>and</span>
                <Input size="small" className={s.grow} type={inputType} value={fmt(v[1])} onChange={(_, d) => onChange([v[0] ?? "", d.value])} aria-label="To" />
            </div>
        );
    }

    if (op.shape === "multi") {
        return <MultiText values={v} type={inputType} onChange={onChange} />;
    }

    return <Input size="small" className={s.grow} type={inputType} placeholder="Value" value={fmt(v[0])} onChange={(_, d) => onChange([d.value])} aria-label="Value" />;
}

/** Free-text list: type and press Enter (or paste a comma/newline separated list). */
function MultiText({ values, type, onChange }: { values: string[]; type: "text" | "number" | "date"; onChange: (v: string[]) => void }) {
    const s = useStyles();
    const [draft, setDraft] = useState("");
    const add = (raw: string) => {
        const parts = raw
            .split(/[\n,;]/)
            .map((p) => p.trim())
            .filter(Boolean);
        if (parts.length) onChange([...values.filter(Boolean), ...parts]);
        setDraft("");
    };
    return (
        <div className={s.lookup}>
            {values.filter(Boolean).length > 0 && (
                <TagGroup className={s.tags} onDismiss={(_, d) => onChange(values.filter((x) => x !== d.value))}>
                    {values.filter(Boolean).map((x) => (
                        <Tag key={x} value={x} dismissible size="small" appearance="brand">
                            {x}
                        </Tag>
                    ))}
                </TagGroup>
            )}
            <Input
                size="small"
                className={s.grow}
                type={type}
                placeholder="Type and press Enter, or paste a list"
                value={draft}
                onChange={(_, d) => setDraft(d.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter" && draft.trim()) {
                        e.preventDefault();
                        add(draft);
                    }
                }}
                onPaste={(e) => {
                    const t = e.clipboardData.getData("text");
                    if (/[\n,;]/.test(t)) {
                        e.preventDefault();
                        add(t);
                    }
                }}
                onBlur={() => draft.trim() && add(draft)}
                aria-label="Values"
            />
        </div>
    );
}

function LookupValue({ attr, cond, multi, onChange }: { attr: AttributeInfo; cond: ConditionNode; multi: boolean; onChange: (values: string[], labels?: string[]) => void }) {
    const s = useStyles();
    const { entityByName } = useApp();
    const targets = useMemo(() => (attr.targets ?? []).filter((t) => entityByName.has(t)), [attr.targets, entityByName]);
    const [target, setTarget] = useState(targets[0] ?? "");
    const [open, setOpen] = useState(false);
    const [term, setTerm] = useState("");
    const debounced = useDebounced(term, 300);
    const [results, setResults] = useState<{ id: string; name: string }[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>();

    useEffect(() => {
        if (!targets.includes(target)) setTarget(targets[0] ?? "");
    }, [targets, target]);

    useEffect(() => {
        const info = entityByName.get(target);
        if (!open || !info || GUID.test(debounced.trim())) return;
        let alive = true;
        setLoading(true);
        setError(undefined);
        searchRecords(info, debounced)
            .then((r) => alive && setResults(r))
            .catch((e) => alive && setError(errorMessage(e)))
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, [open, target, debounced, entityByName]);

    const values = cond.values.filter(Boolean);
    const labels = cond.labels ?? [];
    const pick = (id: string, name: string) => {
        const clean = id.replace(/[{}]/g, "").toLowerCase();
        if (multi) {
            if (values.includes(clean)) return;
            onChange([...values, clean], [...values.map((_, i) => labels[i] ?? ""), name]);
        } else {
            onChange([clean], [name]);
            setOpen(false);
        }
        setTerm("");
    };

    return (
        <div className={s.lookup}>
            {values.length > 0 && (
                <TagGroup
                    className={s.tags}
                    onDismiss={(_, d) => {
                        const idx = values.indexOf(String(d.value));
                        onChange(
                            values.filter((_, i) => i !== idx),
                            values.map((_, i) => labels[i] ?? "").filter((_, i) => i !== idx),
                        );
                    }}
                >
                    {values.map((id, i) => (
                        <Tooltip key={id} content={id} relationship="description">
                            <Tag value={id} dismissible size="small" appearance="brand">
                                {labels[i] || id.slice(0, 8) + "…"}
                            </Tag>
                        </Tooltip>
                    ))}
                </TagGroup>
            )}
            <Popover open={open} onOpenChange={(_, d) => setOpen(d.open)} positioning="below-start" trapFocus>
                <PopoverTrigger disableButtonEnhancement>
                    <Button size="small" icon={values.length && !multi ? <SearchRegular /> : <AddRegular />} appearance={values.length ? "subtle" : "secondary"}>
                        {values.length ? (multi ? "Add" : "Change") : "Select record"}
                    </Button>
                </PopoverTrigger>
                <PopoverSurface className={s.popover}>
                    {targets.length > 1 && (
                        <Dropdown size="small" value={entityByName.get(target)?.displayName ?? target} selectedOptions={[target]} onOptionSelect={(_, d) => setTarget(d.optionValue ?? "")} aria-label="Table">
                            {targets.map((t) => (
                                <Option key={t} value={t}>
                                    {entityByName.get(t)?.displayName ?? t}
                                </Option>
                            ))}
                        </Dropdown>
                    )}
                    <Input
                        autoFocus
                        contentBefore={<SearchRegular />}
                        placeholder={`Search ${entityByName.get(target)?.displayName ?? "records"} or paste an ID`}
                        value={term}
                        onChange={(_, d) => setTerm(d.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && GUID.test(term.trim())) pick(term.trim(), "");
                        }}
                    />
                    <div className={s.results}>
                        {GUID.test(term.trim()) ? (
                            <Button className={s.result} appearance="subtle" onClick={() => pick(term.trim(), "")}>
                                Use ID {term.trim()}
                            </Button>
                        ) : loading ? (
                            <Spinner size="tiny" />
                        ) : error ? (
                            <div className={s.hint}>{error}</div>
                        ) : results.length === 0 ? (
                            <div className={s.hint}>No records found</div>
                        ) : (
                            results.map((r) => (
                                <Button key={r.id} className={s.result} appearance="subtle" onClick={() => pick(r.id, r.name)} disabled={values.includes(r.id.toLowerCase())}>
                                    {r.name}
                                </Button>
                            ))
                        )}
                    </div>
                </PopoverSurface>
            </Popover>
        </div>
    );
}
