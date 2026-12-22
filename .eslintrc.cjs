/**
 * This is intended to be a basic starting point for linting in your app.
 * It relies on recommended configs out of the box for simplicity, but you can
 * and should modify this configuration to best suit your team's needs.
 */

/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    ecmaFeatures: {
      jsx: true,
    },
  },
  env: {
    browser: true,
    commonjs: true,
    es6: true,
  },

  // Base config
  extends: ["eslint:recommended"],

  overrides: [
    {
      files: ["**/*.{js,jsx,ts,tsx}"],
      plugins: ["solid"],
      extends: [
        "plugin:@dword-design/import-alias/recommended",
        "plugin:solid/recommended",
      ],
      settings: {
        "import/resolver": {
          typescript: {},
        },

      },
      rules: {
        curly: "warn",
        "import/no-duplicates": "warn",

        "sort-imports": [
          "warn",
          { ignoreCase: true, ignoreDeclarationSort: true },
        ],

        "import/order": [
          "warn",
          {
            "newlines-between": "always",

            groups: [
              "builtin",
              "external",
              "internal",
              "index",
              "sibling",
              "parent",
              "object",
              "type",
            ],

            alphabetize: {
              order: "asc",

              caseInsensitive: true,
            },
          },
        ],
        "import/newline-after-import": "warn",
        "@dword-design/import-alias/prefer-alias": [
          "warn",
          {
            alias: {
              "~": "./src/",
            },
          },
        ],

      },
    },

    // Typescript
    {
      files: ["**/*.{ts,tsx}"],
      plugins: ["@typescript-eslint", "import"],
      parser: "@typescript-eslint/parser",
      settings: {
        "import/internal-regex": "^~/",
        "import/resolver": {
          node: {
            extensions: [".ts", ".tsx"],
          },
          typescript: {
            alwaysTryTypes: true,
          },
        },
      },
      extends: [
        "plugin:@typescript-eslint/recommended",
        "plugin:import/recommended",
        "plugin:import/typescript",
      ],
      rules: {
        "@typescript-eslint/no-explicit-any": "warn",
        "@typescript-eslint/no-unused-vars": "warn",
      },
    },

    // Node
    {
      files: [".eslintrc.cjs"],
      env: {
        node: true,
      },
    },
  ],
};
