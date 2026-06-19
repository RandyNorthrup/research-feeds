import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const GITLEAKS_VERSION = '8.24.3';
const GITLEAKS_BINARY = 'gitleaks';
const GITLEAKS_ARCHIVE = 'gitleaks.tar.gz';
const EXIT_FAILURE = 1;
const GIT_OUTPUT_BUFFER_BYTES = 10_000_000;
const GIT_CANDIDATE_FILE_ARGS = ['ls-files', '--cached', '--others', '--exclude-standard', '-z'];
const SUPPORTED_RELEASE_ASSETS = new Map([
  ['linux:x64', `gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz`],
  ['linux:arm64', `gitleaks_${GITLEAKS_VERSION}_linux_arm64.tar.gz`],
  ['darwin:x64', `gitleaks_${GITLEAKS_VERSION}_darwin_x64.tar.gz`],
  ['darwin:arm64', `gitleaks_${GITLEAKS_VERSION}_darwin_arm64.tar.gz`],
]);

class CommandFailure extends Error {
  constructor(command, exitCode) {
    super(`${command} exited with status ${exitCode}.`);
    this.exitCode = exitCode;
  }
}

function releaseAssetName() {
  const key = `${process.platform}:${process.arch}`;
  const assetName = SUPPORTED_RELEASE_ASSETS.get(key);
  if (assetName === undefined) {
    throw new Error(`Unsupported gitleaks platform: ${key}.`);
  }
  return assetName;
}

function runChecked(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error !== undefined) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new CommandFailure(command, result.status ?? EXIT_FAILURE);
  }
}

function candidateFiles(root) {
  const result = spawnSync('git', GIT_CANDIDATE_FILE_ARGS, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: GIT_OUTPUT_BUFFER_BYTES,
  });
  if (result.error !== undefined) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new CommandFailure('git', result.status ?? EXIT_FAILURE);
  }
  return result.stdout.split('\0').filter((candidate) => candidate.length > 0);
}

function copyCandidateFiles(root, scanRoot, files) {
  for (const file of files) {
    const sourcePath = path.join(root, file);
    if (!existsSync(sourcePath) || !statSync(sourcePath).isFile()) {
      continue;
    }
    const destinationPath = path.join(scanRoot, file);
    mkdirSync(path.dirname(destinationPath), { recursive: true });
    copyFileSync(sourcePath, destinationPath);
  }
}

const root = process.cwd();
let exitCode = 0;
const tempDir = mkdtempSync(path.join(os.tmpdir(), 'research-feeds-gitleaks-'));
try {
  const scanRoot = path.join(tempDir, 'source');
  copyCandidateFiles(root, scanRoot, candidateFiles(root));
  const assetName = releaseAssetName();
  const archiveUrl = `https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/${assetName}`;
  const archivePath = path.join(tempDir, GITLEAKS_ARCHIVE);
  runChecked('curl', ['-sSfL', '-o', archivePath, archiveUrl]);
  runChecked('tar', ['-xzf', archivePath, '-C', tempDir, GITLEAKS_BINARY]);
  runChecked(path.join(tempDir, GITLEAKS_BINARY), [
    'detect',
    '--source',
    scanRoot,
    '--no-git',
    '--redact',
    '--verbose',
    '--exit-code',
    String(EXIT_FAILURE),
  ]);
} catch (error) {
  if (error instanceof CommandFailure) {
    exitCode = error.exitCode;
  } else {
    console.error(error instanceof Error ? error.message : 'Unknown gitleaks scan failure.');
    exitCode = EXIT_FAILURE;
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

process.exitCode = exitCode;
