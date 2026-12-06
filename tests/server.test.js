import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createStaticServer } from '../server.js';

function request(port, reqPath, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: reqPath, method }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

test('static server serves index.html, modules, and blocks disallowed paths', async () => {
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const rootRes = await request(port, '/');
    assert.equal(rootRes.status, 200);
    assert.match(rootRes.headers['content-type'], /text\/html/);
    assert.match(rootRes.body, /Taskflow/);

    const storeRes = await request(port, '/src/store.js');
    assert.equal(storeRes.status, 200);
    assert.match(storeRes.headers['content-type'], /text\/javascript/);

    const missingRes = await request(port, '/package.json');
    assert.equal(missingRes.status, 404);

    const traversalRes = await request(port, '/../package.json');
    assert.equal(traversalRes.status, 404);

    const methodRes = await request(port, '/', 'POST');
    assert.equal(methodRes.status, 405);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
