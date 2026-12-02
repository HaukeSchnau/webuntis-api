import { Preset } from "@schnau/oxlint";
import { createRequire } from "node:module";
import path from "node:path";
import { defineConfig } from "vite-plus";

const tsrsPackage = createRequire(import.meta.url).resolve("tsrs/package.json");

const agentTooling = [
  ".agent/**",
  ".agents/**",
  ".claude/**",
  ".codex/**",
  ".continue/**",
  ".cursor/**",
  ".gemini/**",
  ".opencode/**",
  ".pi/**",
  ".roo/**",
  ".windsurf/**",
];

export default defineConfig({
  pack: {
    entry: {
      index: "./src/index.ts",
      schemas: "./src/domains/schemas.ts",
    },
    format: "esm",
    platform: "node",
    target: "node22",
    dts: {
      // The tsdown that Vite+ 1.8 bundles has no "tsrs" generator. Its "tsgo" generator runs any
      // tsc 7 CLI, so it runs tsrs. Switch to `generator: "tsrs"` once Vite+ bundles one that has it.
      generator: "tsgo",
      tsgo: { path: path.join(path.dirname(tsrsPackage), "bin/tsrs") },
      sourcemap: true,
    },
    sourcemap: true,
    clean: true,
    fixedExtension: false,
    deps: {
      neverBundle: true,
    },
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    // The live suites read WebUntis over the network, some for up to a minute.
    testTimeout: 60_000,
  },
  fmt: {
    ignorePatterns: ["dist", "node_modules", "test/consumer", ...agentTooling],
    sortPackageJson: {},
  },
  lint: {
    extends: [
      Preset.base({
        // Decides whether the live suites run before any Effect does.
        configModules: ["test/live/support.ts"],
      }),
      Preset.effect(),
    ],
    ignorePatterns: [
      ...Preset.ignorePatterns,
      "dist",
      "node_modules",
      "test/consumer",
      ...agentTooling,
    ],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",

      // The type-aware rules that keep `any` out, plus a few mechanical hygiene rules the preset
      // leaves to each repository.
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/strict-boolean-expressions": "error",
      "eslint/require-unicode-regexp": "error",
      "eslint/no-negated-condition": "error",

      // The preset turns it off. tsconfig.json's `allowedUnstableApis` names the unstable modules
      // this library builds on, so any other one still fails.
      "effecttsgo/unstable-api-usage": "error",

      // A service key is the string Effect looks the service up by and a literal type in the published
      // declarations, so renaming the 17 findings (`webuntis/...`) would break consumers.
      // https://github.com/Effect-TS/tsgo/blob/main/docs/rules/deterministic-keys.md
      "effecttsgo/deterministic-keys": "off",

      // A brand changes the public error classes' types and rejects the structural fakes consumers
      // may build in tests, so it waits for a breaking release. 10 findings, all in errors.ts.
      // https://github.com/Effect-TS/tsgo/blob/main/docs/rules/schema-class-missing-brand.md
      "effecttsgo/schema-class-missing-brand": "off",

      // Consumers catch the public errors by class and by tag (`catchTag("AuthError")`), so renaming
      // them to `Auth` with a `Domain.Class` tag waits for a breaking release. 16 findings, all in
      // errors.ts.
      "schnau/tagged-error-name": "off",

      // `Shape` is the name of a service's interface (`Context.Service<Self, Shape>`), and
      // `WebUntisClientShape` is public API. Renaming the 37 findings would break consumers.
      // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/rules/no-shape-in-symbol-names.ts
      "anti-slop/no-shape-in-symbol-names": "off",

      // Every domain client builds its operations from WebUntisHttp with `makeOperations`, and the
      // core layer comes from `makeWebUntisCoreLayer`. Making each a service of its own is a
      // redesign of the client's layering. 11 findings, of which it sees only 2 behind `#/` imports.
      // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/effect/rules/no-service-constructor-imports.ts
      "anti-slop-effect/no-service-constructor-imports": "off",

      // The public API takes a school as its name or its target, and a request path as a string or a
      // function of the input; `typeof` tells them apart. 15 findings, 5 of them in src.
      // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/rules/no-runtime-typeof.ts
      "anti-slop/no-runtime-typeof": "off",

      // The flagged parameters are the boundary: a decoder takes parsed JSON, an error mapper takes
      // whatever a foreign API failed with, and the live tests' snapshot normalizer walks any JSON.
      // 9 and 3 findings.
      // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/rules/no-unknown-parameters.ts
      "anti-slop/no-unknown-parameters": "off",
      // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/rules/no-unknown-returns.ts
      "anti-slop/no-unknown-returns": "off",
    },
    overrides: [
      {
        // The schema entry point re-exports every domain schema module whole, so a new schema is
        // public by construction (CONTEXT.md), and the structure test snapshots the root's exports
        // through a namespace import. 11 findings.
        files: ["src/domains/schemas.ts", "src/index.ts", "test/unit/structure.test.ts"],
        rules: { "schnau/module-shape": "off" },
      },
      {
        // `makeOperations` derives each span name from the owning service (ADR 0003), and the rule
        // accepts only a literal name. 2 findings.
        files: ["src/internal/domain.ts"],
        rules: { "schnau/effect-fn-name": "off" },
      },
      {
        // The mock transport reads response bodies through Web `Response` promises, which the
        // TestClock doesn't track, so the retry and rate-limit tests let them settle in real time.
        // Awaiting each milestone needs a mock transport that stays inside Effect. 2 findings.
        files: ["test/unit/failures.test.ts"],
        rules: { "schnau/no-real-time-wait-in-tests": "off" },
      },
    ],
  },
});
