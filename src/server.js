const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

function createStore() {
  return {
    todos: [],
    notices: [],
    nextTodoId: 1,
    nextNoticeId: 1
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function sendText(res, statusCode, body, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(statusCode, {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';

    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject({ statusCode: 413, message: '요청 본문이 너무 큽니다.' });
        req.destroy();
      }
    });

    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch {
        reject({ statusCode: 400, message: '유효한 JSON 본문이 필요합니다.' });
      }
    });

    req.on('error', () => {
      reject({ statusCode: 400, message: '요청 처리 중 오류가 발생했습니다.' });
    });
  });
}

function getIndexHtml() {
  const htmlPath = path.join(__dirname, 'index.html');
  return fs.readFileSync(htmlPath, 'utf8');
}

function findEntityById(list, id) {
  const index = list.findIndex((item) => item.id === id);
  if (index < 0) {
    return null;
  }

  return {
    index,
    value: list[index]
  };
}

function createServer(options = {}) {
  const store = options.store || createStore();
  const indexHtml = options.indexHtml || getIndexHtml();

  return http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const host = req.headers.host || 'localhost';
    const url = new URL(req.url || '/', `http://${host}`);
    const pathname = url.pathname;

    if (method === 'GET' && pathname === '/') {
      sendText(res, 200, indexHtml, 'text/html; charset=utf-8');
      return;
    }

    if (method === 'GET' && pathname === '/health') {
      sendJson(res, 200, { status: 'ok' });
      return;
    }

    if (method === 'GET' && pathname === '/api/todos') {
      sendJson(res, 200, store.todos);
      return;
    }

    if (method === 'POST' && pathname === '/api/todos') {
      try {
        const body = await readJsonBody(req);
        if (!isNonEmptyString(body.title)) {
          sendJson(res, 400, { error: 'title은 비어있지 않은 문자열이어야 합니다.' });
          return;
        }

        const todo = {
          id: store.nextTodoId++,
          title: body.title.trim(),
          completed: false,
          createdAt: new Date().toISOString()
        };

        store.todos.push(todo);
        sendJson(res, 201, todo);
      } catch (error) {
        sendJson(res, error.statusCode || 500, { error: error.message || '서버 오류' });
      }
      return;
    }

    const todoIdMatch = pathname.match(/^\/api\/todos\/(\d+)$/);
    if (todoIdMatch) {
      const todoId = Number(todoIdMatch[1]);
      const target = findEntityById(store.todos, todoId);

      if (!target) {
        sendJson(res, 404, { error: 'TODO를 찾을 수 없습니다.' });
        return;
      }

      if (method === 'GET') {
        sendJson(res, 200, target.value);
        return;
      }

      if (method === 'PATCH') {
        try {
          const body = await readJsonBody(req);
          let changed = false;

          if (typeof body.completed === 'boolean') {
            target.value.completed = body.completed;
            changed = true;
          }

          if (Object.prototype.hasOwnProperty.call(body, 'title')) {
            if (!isNonEmptyString(body.title)) {
              sendJson(res, 400, { error: 'title은 비어있지 않은 문자열이어야 합니다.' });
              return;
            }
            target.value.title = body.title.trim();
            changed = true;
          }

          if (!changed) {
            sendJson(res, 400, { error: '수정할 필드(title 또는 completed)가 필요합니다.' });
            return;
          }

          sendJson(res, 200, target.value);
        } catch (error) {
          sendJson(res, error.statusCode || 500, { error: error.message || '서버 오류' });
        }
        return;
      }

      if (method === 'DELETE') {
        store.todos.splice(target.index, 1);
        res.writeHead(204);
        res.end();
        return;
      }
    }

    if (method === 'GET' && pathname === '/api/notices') {
      sendJson(res, 200, store.notices);
      return;
    }

    if (method === 'POST' && pathname === '/api/notices') {
      try {
        const body = await readJsonBody(req);
        if (!isNonEmptyString(body.message)) {
          sendJson(res, 400, { error: 'message는 비어있지 않은 문자열이어야 합니다.' });
          return;
        }

        const notice = {
          id: store.nextNoticeId++,
          message: body.message.trim(),
          createdAt: new Date().toISOString()
        };

        store.notices.unshift(notice);
        sendJson(res, 201, notice);
      } catch (error) {
        sendJson(res, error.statusCode || 500, { error: error.message || '서버 오류' });
      }
      return;
    }

    const noticeIdMatch = pathname.match(/^\/api\/notices\/(\d+)$/);
    if (noticeIdMatch) {
      const noticeId = Number(noticeIdMatch[1]);
      const target = findEntityById(store.notices, noticeId);

      if (!target) {
        sendJson(res, 404, { error: '공지를 찾을 수 없습니다.' });
        return;
      }

      if (method === 'GET') {
        sendJson(res, 200, target.value);
        return;
      }

      if (method === 'PATCH' || method === 'PUT') {
        try {
          const body = await readJsonBody(req);
          if (!Object.prototype.hasOwnProperty.call(body, 'message')) {
            sendJson(res, 400, { error: '수정할 필드(message)가 필요합니다.' });
            return;
          }

          if (!isNonEmptyString(body.message)) {
            sendJson(res, 400, { error: 'message는 비어있지 않은 문자열이어야 합니다.' });
            return;
          }

          target.value.message = body.message.trim();
          sendJson(res, 200, target.value);
        } catch (error) {
          sendJson(res, error.statusCode || 500, { error: error.message || '서버 오류' });
        }
        return;
      }

      if (method === 'DELETE') {
        store.notices.splice(target.index, 1);
        res.writeHead(204);
        res.end();
        return;
      }
    }

    sendJson(res, 404, { error: '요청 경로를 찾을 수 없습니다.' });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = createServer();
  server.listen(port, () => {
    console.log(`Server started at http://localhost:${port}`);
  });
}

module.exports = {
  createServer,
  createStore
};
