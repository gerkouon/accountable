import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig({
  files: ['**/*.ts'],
  languageOptions: { parser: tseslint.parser },
  rules: {
    // Table rows have buttons named "Edit X" and "Delete X". Without `exact`, a search of the whole page for "Delete" matches
    // every row while the record page is still opening, and the test fails now and then.
    'no-restricted-syntax': [
      'error',
      {
        selector:
          "CallExpression[callee.object.name='page'][callee.property.name='getByRole'] > ObjectExpression:has(Property[key.name='name'][value.value=/^(Edit|Delete)$/]):not(:has(Property[key.name='exact']))",
        message: 'Add `exact: true`, or this also matches the row buttons of the table before it.',
      },
    ],
  },
})
