// Run the Next.js standalone server with static assets staged alongside it.
//
// `output: 'standalone'` produces `.next/standalone/server.js` but does NOT copy
// `.next/static` or `public` into the bundle, so we stage them here. This gives
// true production parity for `npm run start` and Playwright e2e. The Dockerfile
// performs the equivalent staging via COPY.
import { spawn } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';

const STANDALONE_DIR = '.next/standalone';
const SERVER_ENTRY = `${STANDALONE_DIR}/server.js`;
const STATIC_SRC = '.next/static';
const STATIC_DEST = `${STANDALONE_DIR}/.next/static`;
const PUBLIC_SRC = 'public';
const PUBLIC_DEST = `${STANDALONE_DIR}/public`;
const EXIT_BUILD_MISSING = 1;

if (!existsSync(SERVER_ENTRY)) {
  console.error(`Standalone server not found at ${SERVER_ENTRY}. Run "npm run build" first.`);
  process.exit(EXIT_BUILD_MISSING);
}

cpSync(STATIC_SRC, STATIC_DEST, { recursive: true });
if (existsSync(PUBLIC_SRC)) {
  cpSync(PUBLIC_SRC, PUBLIC_DEST, { recursive: true });
}

const child = spawn(process.execPath, [SERVER_ENTRY], { stdio: 'inherit' });
child.on('exit', (code) => {
  process.exit(code ?? 0);
});
