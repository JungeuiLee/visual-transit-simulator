// Bundles the page (src/web/sketch.ts) into public/web_graphics/sketch.js. The Mapbox token comes
// from the MAPBOX_TOKEN environment variable (npm run build:web reads it from .env, which is never
// committed) and is inlined as a string; without it the key is "" and the page shows no map.
import * as esbuild from "esbuild";

await esbuild.build({
  entryPoints: ["src/web/sketch.ts"],
  bundle: true,
  format: "iife",
  target: "es2020",
  outfile: "public/web_graphics/sketch.js",
  define: { MAPBOX_TOKEN: JSON.stringify(process.env.MAPBOX_TOKEN ?? "") },
  logLevel: "warning",
});
