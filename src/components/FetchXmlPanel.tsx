import { Button, Caption1, makeStyles, MessageBar, MessageBarBody, Textarea, tokens, Tooltip } from "@fluentui/react-components";
import { ArrowDownloadRegular, ArrowResetRegular, ArrowUploadRegular, CopyRegular, PlayRegular } from "@fluentui/react-icons";
import { useEffect, useState } from "react";

const useStyles = makeStyles({
    root: { display: "flex", flexDirection: "column", gap: "8px", height: "100%", minHeight: 0 },
    bar: { display: "flex", gap: "4px", flexWrap: "wrap" },
    editor: { flex: 1, minHeight: "240px", display: "flex" },
    textarea: {
        flex: 1,
        "& textarea": { fontFamily: tokens.fontFamilyMonospace, fontSize: tokens.fontSizeBase200, whiteSpace: "pre", maxHeight: "none" },
    },
    hint: { color: tokens.colorNeutralForeground3 },
});

export function FetchXmlPanel(props: {
    generated: string;
    onApply: (xml: string) => void;
    onRunRaw: (xml: string) => void;
    onCopy: (xml: string) => void;
    onImportFile: () => void;
    onSaveFile: (xml: string) => void;
    warnings: string[];
}) {
    const s = useStyles();
    const [text, setText] = useState(props.generated);
    const [dirty, setDirty] = useState(false);

    // follow the builder unless the user has edited the XML
    useEffect(() => {
        if (!dirty) setText(props.generated);
    }, [props.generated, dirty]);

    return (
        <div className={s.root}>
            <div className={s.bar}>
                <Tooltip content="Parse this FetchXML into the visual builder" relationship="description">
                    <Button size="small" appearance={dirty ? "primary" : "secondary"} icon={<ArrowUploadRegular />} disabled={!text.trim()} onClick={() => { props.onApply(text); setDirty(false); }}>
                        Load into builder
                    </Button>
                </Tooltip>
                <Tooltip content="Run exactly this FetchXML (supports aggregates and anything the builder can't show)" relationship="description">
                    <Button size="small" icon={<PlayRegular />} disabled={!text.trim()} onClick={() => props.onRunRaw(text)}>
                        Run as-is
                    </Button>
                </Tooltip>
                <Button size="small" icon={<CopyRegular />} onClick={() => props.onCopy(text)}>
                    Copy
                </Button>
                <Button size="small" icon={<ArrowDownloadRegular />} onClick={() => props.onSaveFile(text)}>
                    Save .xml
                </Button>
                <Button size="small" icon={<ArrowUploadRegular />} onClick={props.onImportFile}>
                    Open .xml
                </Button>
                {dirty && (
                    <Button size="small" appearance="subtle" icon={<ArrowResetRegular />} onClick={() => { setText(props.generated); setDirty(false); }}>
                        Discard edits
                    </Button>
                )}
            </div>
            {props.warnings.length > 0 && (
                <MessageBar intent="warning">
                    <MessageBarBody>
                        Some parts could not be shown in the builder and were dropped:
                        <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                            {props.warnings.map((w, i) => (
                                <li key={i}>{w}</li>
                            ))}
                        </ul>
                    </MessageBarBody>
                </MessageBar>
            )}
            <div className={s.editor}>
                <Textarea
                    className={s.textarea}
                    resize="none"
                    value={text}
                    spellCheck={false}
                    onChange={(_, d) => {
                        setText(d.value);
                        setDirty(true);
                    }}
                    placeholder="Choose a table to generate FetchXML, or paste your own here."
                    aria-label="FetchXML"
                />
            </div>
            <Caption1 className={s.hint}>{dirty ? "Edited: the builder won't overwrite this until you load it or discard edits." : "Live view of the query built in the Filters and Columns tabs."}</Caption1>
        </div>
    );
}
