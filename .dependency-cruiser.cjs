/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "model-not-to-simulation-or-server",
      severity: "error",
      comment: "The model is the lowest layer: it must not depend on the simulation or the server.",
      from: { path: "^src/model/" },
      to: { path: "^src/(simulation|server)/" },
    },
    {
      name: "simulation-not-to-server",
      severity: "error",
      comment: "The simulation must not depend on the server that drives it.",
      from: { path: "^src/simulation/" },
      to: { path: "^src/server/" },
    },
    {
      name: "model-and-simulation-no-networking",
      severity: "error",
      comment: "Networking (ws, node:http, node:net) belongs to the server layer only.",
      from: { path: "^src/(model|simulation)/" },
      to: { path: ["^ws$", "^node_modules/ws/", "^(node:)?(http|net)$"] },
    },
    {
      name: "client-not-to-app",
      severity: "error",
      comment: "Browser code (src/client) must not import the model, the simulation or the server.",
      from: { path: "^src/client/" },
      to: { path: "^src/(model|simulation|server)/" },
    },
    {
      name: "app-not-to-client",
      severity: "error",
      comment: "The server serves the generated client script; it never imports browser code.",
      from: { path: "^src/(model|simulation|server)/" },
      to: { path: "^src/client/" },
    },
    {
      name: "src-not-to-tests",
      severity: "error",
      comment: "Production code must not import test code.",
      from: { path: "^src/" },
      to: { path: "^tests/" },
    },
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular dependencies are not allowed.",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: ["node_modules"] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.build.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts"],
      mainFields: ["module", "main", "types", "typings"],
    },
    skipAnalysisNotInRules: true,
  },
};
