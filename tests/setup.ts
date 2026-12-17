/**
 * Shared test setup (loaded before every test file, see vitest.config.mts).
 * Fills the gaps between jsdom and a real browser that Fluent UI relies on.
 */
import { afterEach } from "vitest";
import { cleanupRendered } from "./helpers/render";

// tell React that tests wrap updates in act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// tabster (Fluent's focus manager) walks the DOM with NodeFilter, which jsdom does not expose globally
(globalThis as { NodeFilter?: unknown }).NodeFilter ??= window.NodeFilter ?? { SHOW_ELEMENT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 };

// used by the mock toolbox to pick a theme
window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

afterEach(async () => {
    await cleanupRendered();
    localStorage.clear();
});
