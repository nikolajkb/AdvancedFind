import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";

const mounted: { root: Root; el: HTMLElement }[] = [];

/** Render inside a FluentProvider; unmounted automatically after each test (see setup.ts). */
export async function render(ui: ReactNode): Promise<HTMLElement> {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    mounted.push({ root, el });
    await act(async () => root.render(<FluentProvider theme={webLightTheme}>{ui}</FluentProvider>));
    return el;
}

export async function cleanupRendered() {
    while (mounted.length) {
        const { root, el } = mounted.pop()!;
        await act(async () => root.unmount());
        el.remove();
    }
    document.body.innerHTML = "";
}

/** Poll until `fn` is true, letting React and timers run in between. */
export async function waitFor(fn: () => boolean, timeoutMs = 5000) {
    const end = Date.now() + timeoutMs;
    while (!fn()) {
        if (Date.now() > end) throw new Error("Timed out waiting for UI. Page text:\n" + (document.body.textContent ?? "").slice(0, 1500));
        await act(() => new Promise((r) => setTimeout(r, 50)));
    }
}

/** Type into an input the way React notices it (sets the native value, then fires `input`). */
export async function typeInto(input: HTMLInputElement, text: string) {
    await act(async () => {
        input.focus();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });
}

export const text = () => document.body.textContent ?? "";
