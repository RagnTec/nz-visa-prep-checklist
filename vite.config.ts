import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import {
  assertProductionBundleSafety,
  stripExternalSurveyFonts
} from './build/stripExternalFonts';
import { resolveBasePath } from './build/basePath';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot);

  return {
    root: projectRoot,
    plugins: [stripExternalSurveyFonts(), react(), assertProductionBundleSafety()],
    base: resolveBasePath(env.VITE_BASE_PATH),
    test: {
      root: projectRoot,
      environment: 'jsdom',
      setupFiles: [path.resolve(projectRoot, 'tests/setup.ts')],
      testTimeout: 15000
    }
  };
});
