import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { lingui } from '@lingui/vite-plugin';
import mdx from '@mdx-js/rollup';
import react from '@vitejs/plugin-react';
import Randomstring from 'randomstring';
import rehypeMdxImportMedia from 'rehype-mdx-import-media';
import rehypeUnwrapImages from 'rehype-unwrap-images';
import icons from 'unplugin-icons/vite';
import { ViteImageOptimizer } from 'vite-plugin-image-optimizer';
import { defineConfig } from 'wxt';

import { version as versionMui } from './node_modules/@mui/material/package.json';
import { version as versionReact } from './node_modules/react/package.json';
import { version as versionThuLearnLib } from './node_modules/thu-learn-lib/package.json';
import { author, version } from './package.json';
import { EMBEDDED_PREVIEW_SUFFIX } from './src/constants';

const runCmd = (cmd: string) => execSync(cmd).toString().trim();

const randomSuffix = Randomstring.generate(4);
const helperVersion = version;
const buildInfoPath = 'build-info.json';
const fromGit = existsSync('.git');
const buildInfo = fromGit
  ? {
      gitVersion: runCmd('git describe --always --dirty'),
      gitBranch: runCmd('git branch --show-current').replaceAll('/', '-'),
      hostname: runCmd('hostname'),
      buildTime: new Date().toLocaleString('zh-CN'),
    }
  : JSON.parse(readFileSync(buildInfoPath, 'utf8'));
const { gitVersion, gitBranch } = buildInfo;

// See https://wxt.dev/api/config.html
export default defineConfig({
  vite: ({ mode }) => ({
    define: {
      __HELPER_VERSION__: JSON.stringify(helperVersion),
      __GIT_VERSION__: JSON.stringify(gitVersion),
      __BUILD_HOSTNAME__: JSON.stringify(buildInfo.hostname),
      __BUILD_TIME__: JSON.stringify(buildInfo.buildTime),
      __THU_LEARN_LIB_VERSION__: JSON.stringify(versionThuLearnLib),
      __MUI_VERSION__: JSON.stringify(versionMui),
      __REACT_VERSION__: JSON.stringify(versionReact),
      __LEARN_HELPER_CSRF_TOKEN_PARAM__: JSON.stringify(
        `__learn-helper-csrf-token-${randomSuffix}__`,
      ),
      __LEARN_HELPER_CSRF_TOKEN_INJECTOR__: JSON.stringify(
        `__learn_helper_csrf_token_injector_${randomSuffix}__`,
      ),
    },
    plugins: [
      {
        enforce: 'pre',
        ...mdx({
          rehypePlugins: [rehypeMdxImportMedia, rehypeUnwrapImages],
        }),
      },
      icons({ compiler: 'jsx', jsx: 'react' }),
      react(),
      lingui({ macroTransform: true }),
      ViteImageOptimizer(),
    ],
    build: {
      target: 'esnext',
      sourcemap: mode === 'development',
    },
  }),
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: '__MSG_appName__',
    description: '__MSG_appDesc__',
    default_locale: 'zh_CN',
    author: author,
    version,
    action: {},
    host_permissions: ['*://learn.tsinghua.edu.cn/*', '*://id.tsinghua.edu.cn/*'],
    content_scripts: [
      {
        matches: [
          `https://learn.tsinghua.edu.cn/f/wlxt/kc/wj_wjb/*/beforePlay?*${EMBEDDED_PREVIEW_SUFFIX}`,
        ],
        all_frames: true,
        css: ['content-scripts/preview.css'],
      },
    ],
    permissions:
      browser === 'firefox'
        ? ['storage', 'downloads']
        : ['storage', 'downloads', 'declarativeNetRequest'],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: '{b3a44052-5d0d-4ef9-9744-93b6f5ca7398}',
          strict_min_version: '142.0',
          data_collection_permissions: {
            required: ['authenticationInfo', 'websiteContent'],
          },
        },
      },
    }),
  }),
  analysis: {
    enabled: true,
  },
  hooks: {
    'zip:sources:start'() {
      if (fromGit) writeFileSync(buildInfoPath, JSON.stringify(buildInfo));
    },
  },
  zip: {
    artifactTemplate: `{{name}}-{{version}}-${gitBranch}-${gitVersion}-{{browser}}.zip`,
    sourcesTemplate: `{{name}}-{{version}}-${gitBranch}-${gitVersion}-sources.zip`,
    excludeSources: ['design/**', 'dist-zip/**', 'stats.html'],
  },
  outDir: 'dist',
});
