import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { env } from 'node:process';
import { URL } from 'node:url';

const angular = new AngularNodeAppEngine();
const handle = createNodeRequestHandler(async (req, res) => {
  try {
    const path = req.url?.split('?')[0] ?? '';
    const asset = /^\/([\w.-]+\.(js|css))$/.exec(path);
    if (asset && (req.method === 'GET' || req.method === 'HEAD')) {
      const contents = await readFile(
        new URL('../browser/' + asset[1], import.meta.url),
      );
      res.writeHead(200, {
        'Content-Type':
          asset[2] === 'css'
            ? 'text/css; charset=utf-8'
            : 'text/javascript; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : contents);
      return;
    }
    const response = await angular.handle(req);
    if (response) await writeResponseToNodeResponse(response, res);
    else res.writeHead(404).end();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      res.writeHead(404).end();
    else {
      console.error(error);
      res.writeHead(500).end();
    }
  }
});

if (isMainModule(import.meta.url)) {
  createServer(handle).listen(Number(env.PORT ?? 4300), '127.0.0.1');
}

export const reqHandler = handle;
