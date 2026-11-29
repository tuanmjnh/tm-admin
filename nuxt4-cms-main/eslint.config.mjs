// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  // Your custom configs here
  {
    rules: {
      'nuxt/prefer-import-meta': 'off',
      'nuxt/nuxt-config-keys-order': 'off',
      'vue/no-multiple-template-root': 'off',
      // 'vue/max-attributes-per-line': ['error', { singleline: 3 }],
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/first-attribute-linebreak': 'off',
      'vue/multi-word-component-names': 'off',
      'vue/html-indent': 'off',
      'vue/html-self-closing': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/no-unused-vars': 'off',
      'vue/attribute-hyphenation': 'off',
      'vue/attributes-order': 'off',
      'vue/no-template-shadow': 'off',
      'vue/no-parsing-error': 'off',
      'vue/no-required-prop-with-default': 'off',
      'vue/v-on-event-hyphenation': 'off',
      'vue/operator-linebreak': 'off',
      'vue/mustache-interpolation-spacing': 'off',
      'vue/no-v-html': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/unified-signatures': 'off',
      '@typescript-eslint/triple-slash-reference': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@stylistic/member-delimiter-style': 'off',
      '@stylistic/indent': 'off',
      '@stylistic/arrow-parens': 'off',
      '@stylistic/operator-linebreak': 'off',
      '@stylistic/quote-props': 'off',
      '@stylistic/multiline-ternary': 'off',
      '@stylistic/brace-style': 'off',
      '@stylistic/max-statements-per-line': 'off',
      '@stylistic/indent-binary-ops': 'off',
      '@stylistic/quotes': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      'import/newline-after-import': 'off',
      'no-case-declarations': 'off',
      'no-useless-catch': 'off',
      'no-empty': 'off',
      'no-constant-condition': 'off',
      'no-unused-vars': 'off',
      'prefer-const': 'off',
      'import/first': 'off',
      'tailwindcss/enforces-shorthand': 'off'
    }
  }
)
