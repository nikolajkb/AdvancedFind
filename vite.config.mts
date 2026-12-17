import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * PPTB loads tools from the local file system, where ES module scripts are blocked by CORS.
 * Emit a single classic (IIFE) script and strip the module/crossorigin attributes, the same
 * shape published PPTB tools ship.
 */
function classicScript(): Plugin {
    return {
        name: "pptb-classic-script",
        apply: "build",
        enforce: "post",
        transformIndexHtml(html) {
            return html.replace(/\s+type="module"/g, "").replace(/\s+crossorigin/g, "").replace(/<script /, "<script defer ");
        },
    };
}

export default defineConfig({
    base: "./",
    plugins: [react(), classicScript()],
    build: {
        outDir: "dist",
        emptyOutDir: true,
        chunkSizeWarningLimit: 4000,
        rollupOptions: {
            output: { format: "iife" },
        },
    },
});
