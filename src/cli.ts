import { execSync, spawn } from 'child_process';
import net from 'net';
import path from 'path';
import { startServer } from './server';

function check(cmd: string, name: string): void {
  try {
    execSync(cmd, { stdio: 'ignore' });
  } catch {
    console.error(
      `Error: '${name}' is not available. Please install it and try again.`,
    );
    process.exit(1);
  }
}

function isGitRepo(cwd: string): boolean {
  try {
    execSync('git rev-parse --git-dir', { cwd, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function findFreePort(start: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const tryPort = (port: number): void => {
      const srv = net.createServer();
      srv.listen(port, () => {
        srv.close(() => resolve(port));
      });
      srv.on('error', () => {
        if (port < 5000) tryPort(port + 1);
        else reject(new Error('No free port found in range 4500–5000'));
      });
    };
    tryPort(start);
  });
}

function openBrowser(url: string): void {
  const platform = process.platform;
  const cmd =
    platform === 'darwin'
      ? 'open'
      : platform === 'win32'
        ? 'start'
        : 'xdg-open';
  try {
    spawn(cmd, [url], { detached: true, stdio: 'ignore' }).unref();
  } catch {}
}

async function main(): Promise<void> {
  check('git --version', 'git');
  check('gt --version', 'gt');

  const cwd = process.cwd();
  if (!isGitRepo(cwd)) {
    console.error(
      'Error: Not inside a git repository. Run gt-graph from a Graphite-tracked repo.',
    );
    process.exit(1);
  }

  let port: number;
  try {
    port = await findFreePort(4500);
  } catch (err) {
    console.error(`Error: ${(err as Error).message}`);
    process.exit(1);
  }

  const server = startServer(port, cwd);

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `Error: port ${port} is in use. Run again to pick the next free port.`,
      );
    } else {
      console.error('Server error:', err.message);
    }
    process.exit(1);
  });

  const url = `http://localhost:${port}`;
  console.log(`gt-graph running at ${url}`);
  console.log('Press Ctrl+C to stop');

  openBrowser(url);

  process.on('SIGINT', () => {
    server.close(() => process.exit(0));
  });
}

main().catch((err: Error) => {
  console.error('Unexpected error:', err.message);
  process.exit(1);
});
