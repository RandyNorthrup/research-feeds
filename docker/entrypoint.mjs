import { spawn } from 'node:child_process';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const children = [
  spawn(process.execPath, ['server.js'], { stdio: 'inherit' }),
  spawn(process.execPath, ['docker/worker.mjs'], { stdio: 'inherit' }),
];

let isShuttingDown = false;

function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  for (const child of children) {
    child.kill(signal);
  }

  setTimeout(() => {
    for (const child of children) {
      if (!child.killed) {
        child.kill('SIGKILL');
      }
    }
  }, SHUTDOWN_TIMEOUT_MS).unref();
}

for (const child of children) {
  child.on('exit', (code, signal) => {
    if (!isShuttingDown) {
      console.error(JSON.stringify({ level: 'error', event: 'process.exited', code, signal }));
      shutdown('SIGTERM');
      process.exitCode = code ?? 1;
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
