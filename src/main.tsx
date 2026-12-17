import { FluentProvider, webDarkTheme, webLightTheme, type Theme } from "@fluentui/react-components";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { tb } from "./services/dataverse";

/** Denser variant of a Fluent theme: slightly smaller text and spacing so more fits on small screens. */
function compact(theme: Theme): Theme {
    const t: Record<string, string | number> = { ...theme };
    const fonts: Record<string, string> = {
        fontSizeBase100: "9px",
        fontSizeBase200: "11px",
        fontSizeBase300: "12px",
        fontSizeBase400: "14px",
        fontSizeBase500: "17px",
        fontSizeBase600: "20px",
        lineHeightBase100: "12px",
        lineHeightBase200: "14px",
        lineHeightBase300: "16px",
        lineHeightBase400: "20px",
        lineHeightBase500: "24px",
        lineHeightBase600: "28px",
    };
    Object.assign(t, fonts);
    for (const [k, v] of Object.entries(theme)) {
        // spacingHorizontalM: "12px" -> "9px" etc.
        if (k.startsWith("spacing") && typeof v === "string" && v.endsWith("px")) t[k] = `${Math.round(parseFloat(v) * 0.75)}px`;
    }
    return t as unknown as Theme;
}

const lightTheme = compact(webLightTheme);
const darkTheme = compact(webDarkTheme);

function Root() {
    const [theme, setTheme] = useState<"light" | "dark">("light");
    useEffect(() => {
        const read = () =>
            tb()
                .utils.getCurrentTheme()
                .then(setTheme)
                .catch(() => undefined);
        read();
        // the host may switch theme while the tool is open
        const onEvent = (_: unknown, payload: { event: string }) => {
            if (String(payload?.event ?? "").includes("theme") || String(payload?.event ?? "").includes("settings")) read();
        };
        try {
            tb().events.on(onEvent);
        } catch {
            /* ignore */
        }
        return () => {
            try {
                tb().events.off(onEvent);
            } catch {
                /* ignore */
            }
        };
    }, []);
    return (
        <FluentProvider theme={theme === "dark" ? darkTheme : lightTheme} style={{ height: "100%" }}>
            <App />
        </FluentProvider>
    );
}

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <Root />
    </StrictMode>,
);
