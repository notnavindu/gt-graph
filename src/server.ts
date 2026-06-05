import http from 'http';
import fs from 'fs';
import path from 'path';
import { collectStacks } from './collector';

const HTML_PATH = path.join(__dirname, 'public', 'index.html');

export function startServer(port: number, cwd: string): http.Server {
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/') {
      fs.readFile(HTML_PATH, (err, data) => {
        if (err) {
          res.writeHead(500);
          res.end('Internal Server Error');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(data);
      });
      return;
    }

    if (req.method === 'GET' && req.url === '/api/stacks') {
      try {
        const data = collectStacks(cwd);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: (err as Error).message }));
      }
      return;
    }

    res.writeHead(404);
    res.end('Not Found');
  });

  server.listen(port);
  return server;
}
