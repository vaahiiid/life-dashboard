// Copies the barcode reader (WebAssembly) into public/vendor so the scanner loads it from our own site.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
mkdirSync("public/vendor", { recursive: true });
copyFileSync(require.resolve("zxing-wasm/reader/zxing_reader.wasm"), "public/vendor/zxing_reader.wasm");
console.log("zxing_reader.wasm copied to public/vendor");
