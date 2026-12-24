import javascript from "@eslint/js";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import importPlugin from "eslint-plugin-import-x";
import globals from "globals";
import { fileURLToPath } from "node:url";
import typescript from "typescript-eslint";

const typescriptFiles = ["capabilities/**/*.ts"];

const schemaConstructors =
  "object|strictObject|looseObject|array|union|discriminatedUnion|record|tuple|enum|literal|string|number|int|boolean|url|iso";

/** Named static definitions: no anonymous object types at use sites, no schemas built at run time. */
const namedDefinitionRules = [
  {
    selector: "TSTypeLiteral:not(TSTypeAliasDeclaration > TSTypeLiteral)",
    message: "Declare a named interface or type alias instead of an anonymous inline object type.",
  },
  {
    selector:
      `:function CallExpression[callee.object.name='z'][callee.property.name=/^(${schemaConstructors})$/]`,
    message: "Declare schemas as named module-level definitions; do not construct them at run time.",
  },
  {
    selector: "CallExpression[callee.property.name='fromJSONSchema']",
    message: "Contract types and schemas cannot be created from runtime JSON Schema or model output.",
  },
];

export default typescript.config(
  {
    ignores: ["**/node_modules/**", "**/dist/**"],
  },
  {
    files: typescriptFiles,
    extends: [javascript.configs.recommended, ...typescript.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: fileURLToPath(new URL("../../", import.meta.url)),
      },
      globals: globals.node,
    },
    plugins: { "import-x": importPlugin },
    settings: {
      "import-x/resolver-next": [
        createTypeScriptImportResolver({
          project: ["capabilities/*/tsconfig.json"],
          noWarnOnMultipleProjects: true,
        }),
      ],
    },
    rules: {
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: false }],
      "@typescript-eslint/switch-exhaustiveness-check": ["error", {
        considerDefaultExhaustiveForUnions: true,
      }],
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
      "no-restricted-syntax": ["error", ...namedDefinitionRules],
      "import-x/no-cycle": "error",
    },
  },
);
