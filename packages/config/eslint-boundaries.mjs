/**
 * ESLint boundary policy fragment for the production workspace.
 * Wire into the root flat config after installing eslint-plugin-boundaries.
 */
import boundaries from 'eslint-plugin-boundaries';

export const schoolOsBoundaryConfig = {
  plugins: { boundaries },
  settings: {
    'boundaries/elements': [
      { type: 'platform', pattern: 'apps/backend/src/platform/**' },
      { type: 'module', pattern: 'apps/backend/src/modules/*/**', capture: ['moduleName'] },
      { type: 'contracts', pattern: 'packages/contracts/**' },
      { type: 'cbe-engine', pattern: 'packages/cbe-engine/**' },
    ],
  },
  rules: {
    'boundaries/element-types': ['error', {
      default: 'disallow',
      rules: [
        { from: 'module', allow: ['platform', 'contracts', 'cbe-engine'] },
        { from: 'platform', allow: ['platform', 'contracts'] },
        { from: 'contracts', allow: ['contracts'] },
        { from: 'cbe-engine', allow: ['cbe-engine'] },
      ],
    }],
    'boundaries/no-unknown': 'error',
  },
};

/**
 * Additional AST-level restriction required for modules/ai:
 * deny imports resolving to modules/*/repositories/**, modules/*/commands/**,
 * modules/*/outbox-publishers/**. AI may consume only approved read-model
 * interfaces exposed by platform/contracts. Enforce with a dedicated custom
 * rule or no-restricted-imports patterns in the final root config.
 */
