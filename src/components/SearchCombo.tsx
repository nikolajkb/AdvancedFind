import { Caption1, Combobox, makeStyles, mergeClasses, Option, OptionGroup, tokens } from "@fluentui/react-components";
import { useMemo, useState, type ReactNode } from "react";

export interface ComboItem {
    key: string;
    text: string;
    secondary?: string;
    group?: string;
    icon?: ReactNode;
}

const useStyles = makeStyles({
    // let the box shrink without the input overflowing and pushing the chevron outside the border
    root: {
        minWidth: 0,
        "& input": { minWidth: 0, width: "100%", textOverflow: "ellipsis" },
    },
    option: { display: "flex", alignItems: "center", gap: "8px", minWidth: 0 },
    icon: { display: "inline-flex", color: tokens.colorNeutralForeground3, flexShrink: 0, fontSize: "16px" },
    texts: { display: "flex", flexDirection: "column", minWidth: 0 },
    secondary: { color: tokens.colorNeutralForeground3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    empty: { padding: "8px 12px", color: tokens.colorNeutralForeground3 },
});

const MAX = 250;

export function matchesQuery(q: string, ...fields: (string | undefined)[]) {
    if (!q) return true;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = fields.filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
}

export function SearchCombo(props: {
    items: ComboItem[];
    value?: string;
    onChange: (key: string) => void;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
    size?: "small" | "medium" | "large";
    appearance?: "outline" | "underline" | "filled-darker" | "filled-lighter";
    autoFocus?: boolean;
    "aria-label"?: string;
}) {
    const s = useStyles();
    const [query, setQuery] = useState<string | undefined>(undefined);
    const selected = props.items.find((i) => i.key === props.value);

    const filtered = useMemo(() => {
        const q = (query ?? "").trim();
        const list = props.items.filter((i) => matchesQuery(q, i.text, i.secondary));
        // exact/prefix matches first while searching
        if (q) {
            const ql = q.toLowerCase();
            const rank = (i: ComboItem) => (i.text.toLowerCase() === ql || i.secondary?.toLowerCase() === ql ? 0 : i.text.toLowerCase().startsWith(ql) || i.secondary?.toLowerCase().startsWith(ql) ? 1 : 2);
            list.sort((a, b) => rank(a) - rank(b));
        }
        return list;
    }, [props.items, query]);

    const groups = useMemo(() => {
        const shown = filtered.slice(0, MAX);
        const map = new Map<string, ComboItem[]>();
        for (const i of shown) {
            const g = query ? "" : (i.group ?? "");
            if (!map.has(g)) map.set(g, []);
            map.get(g)!.push(i);
        }
        return [...map.entries()];
    }, [filtered, query]);

    const renderOption = (i: ComboItem) => (
        <Option key={i.key} value={i.key} text={i.text}>
            <div className={s.option}>
                {i.icon && <span className={s.icon}>{i.icon}</span>}
                <div className={s.texts}>
                    <span>{i.text}</span>
                    {i.secondary && <Caption1 className={s.secondary}>{i.secondary}</Caption1>}
                </div>
            </div>
        </Option>
    );

    return (
        <Combobox
            className={mergeClasses(s.root, props.className)}
            size={props.size ?? "small"}
            appearance={props.appearance}
            disabled={props.disabled}
            placeholder={props.placeholder}
            aria-label={props["aria-label"] ?? props.placeholder}
            autoFocus={props.autoFocus}
            value={query ?? selected?.text ?? ""}
            selectedOptions={props.value ? [props.value] : []}
            onChange={(e) => setQuery(e.target.value)}
            onOptionSelect={(_, d) => {
                // Clearing the text makes Fluent report an empty selection; keep the user's search text then.
                if (!d.optionValue) return;
                props.onChange(d.optionValue);
                setQuery(undefined);
            }}
            // select the current name on focus so typing replaces it
            input={{ onFocus: (e) => e.currentTarget.select() }}
            onOpenChange={(_, d) => {
                if (!d.open) setQuery(undefined);
            }}
            listbox={{ style: { maxHeight: 420 } }}
        >
            {groups.map(([g, items]) =>
                g ? (
                    <OptionGroup key={g} label={g}>
                        {items.map(renderOption)}
                    </OptionGroup>
                ) : (
                    items.map(renderOption)
                ),
            )}
            {filtered.length === 0 && <div className={s.empty}>No matches</div>}
            {filtered.length > MAX && <div className={s.empty}>{filtered.length - MAX} more: keep typing to narrow down</div>}
        </Combobox>
    );
}
