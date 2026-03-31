const assert = require('node:assert/strict');
const { once } = require('node:events');
const test = require('node:test');

const { createServer } = require('../src/server');

async function closeServer(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

async function withServer(run) {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await run(baseUrl);
  } finally {
    await closeServer(server);
  }
}

async function request(baseUrl, pathname, init = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, init);
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  return {
    status: response.status,
    body
  };
}

test('GET /health returns ok status', async () => {
  await withServer(async (baseUrl) => {
    const response = await request(baseUrl, '/health');
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: 'ok' });
  });
});

test('TODO CRUD flow works', async () => {
  await withServer(async (baseUrl) => {
    const created = await request(baseUrl, '/api/todos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '  팀 회의 준비  ' })
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.id, 1);
    assert.equal(created.body.title, '팀 회의 준비');
    assert.equal(created.body.completed, false);

    const listed = await request(baseUrl, '/api/todos');
    assert.equal(listed.status, 200);
    assert.equal(listed.body.length, 1);
    assert.equal(listed.body[0].title, '팀 회의 준비');

    const patched = await request(baseUrl, '/api/todos/1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: true })
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.completed, true);

    const deleted = await request(baseUrl, '/api/todos/1', { method: 'DELETE' });
    assert.equal(deleted.status, 204);

    const notFound = await request(baseUrl, '/api/todos/1');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.error, 'TODO를 찾을 수 없습니다.');
  });
});

test('Notice CRUD flow keeps latest notice first', async () => {
  await withServer(async (baseUrl) => {
    const first = await request(baseUrl, '/api/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '첫 번째 공지' })
    });
    assert.equal(first.status, 201);

    const second = await request(baseUrl, '/api/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '두 번째 공지' })
    });
    assert.equal(second.status, 201);

    const listed = await request(baseUrl, '/api/notices');
    assert.equal(listed.status, 200);
    assert.equal(listed.body.length, 2);
    assert.equal(listed.body[0].message, '두 번째 공지');
    assert.equal(listed.body[1].message, '첫 번째 공지');

    const patched = await request(baseUrl, `/api/notices/${second.body.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '두 번째 공지(수정)' })
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.message, '두 번째 공지(수정)');

    const deleted = await request(baseUrl, `/api/notices/${first.body.id}`, { method: 'DELETE' });
    assert.equal(deleted.status, 204);

    const finalList = await request(baseUrl, '/api/notices');
    assert.equal(finalList.status, 200);
    assert.equal(finalList.body.length, 1);
    assert.equal(finalList.body[0].message, '두 번째 공지(수정)');
  });
});

test('Validation and unknown route errors are returned', async () => {
  await withServer(async (baseUrl) => {
    const invalidTodo = await request(baseUrl, '/api/todos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' })
    });
    assert.equal(invalidTodo.status, 400);
    assert.equal(invalidTodo.body.error, 'title은 비어있지 않은 문자열이어야 합니다.');

    const invalidNotice = await request(baseUrl, '/api/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '' })
    });
    assert.equal(invalidNotice.status, 400);
    assert.equal(invalidNotice.body.error, 'message는 비어있지 않은 문자열이어야 합니다.');

    const notFound = await request(baseUrl, '/not-found');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.error, '요청 경로를 찾을 수 없습니다.');
  });
});
