#!/usr/bin/env node
import process from 'node:process';

const startedAt = Date.now();
let buffer = Buffer.alloc(0);
let shutdownRequested = false;

function write(payload) {
  const text = JSON.stringify(payload);
  const body = Buffer.from(text, 'utf8');
  const head = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'utf8');
  process.stdout.write(Buffer.concat([head, body]));
}

function result(id, data) {
  write({ jsonrpc: '2.0', id, result: data });
}

function error(id, code, message) {
  write({ jsonrpc: '2.0', id, error: { code, message } });
}

function tools() {
  return [
    {
      name: 'demo_echo',
      description: 'Echo input text.',
      inputSchema: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false
      }
    },
    {
      name: 'demo_health',
      description: 'Return server health metadata.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false }
    }
  ];
}

function onRequest(msg) {
  const id = msg.id;
  const method = msg.method;
  const params = msg.params || {};

  if (method === 'initialize') {
    result(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'foodlens-mcp-demo', version: '0.1.0' }
    });
    return;
  }
  if (method === 'tools/list') {
    result(id, { tools: tools() });
    return;
  }
  if (method === 'tools/call') {
    if (params.name === 'demo_echo') {
      const text = String(params.arguments?.text || '');
      result(id, {
        content: [{ type: 'text', text: `[demo_echo] ${text}` }],
        structuredContent: { echoedText: text, now: new Date().toISOString() },
        isError: false
      });
      return;
    }
    if (params.name === 'demo_health') {
      result(id, {
        content: [{ type: 'text', text: '[demo_health] ok' }],
        structuredContent: {
          uptimeSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(3)),
          now: new Date().toISOString()
        },
        isError: false
      });
      return;
    }
    error(id, -32602, `Unknown tool: ${params.name || ''}`);
    return;
  }
  if (method === 'shutdown') {
    shutdownRequested = true;
    result(id, {});
    return;
  }
  if (method === 'ping') {
    result(id, { ok: true });
    return;
  }
  error(id, -32601, `Method not found: ${method}`);
}

function onNotification(msg) {
  if (msg.method === 'exit') {
    process.exit(shutdownRequested ? 0 : 1);
  }
}

function consume() {
  while (true) {
    const headerEnd = buffer.indexOf('\r\n\r\n');
    if (headerEnd < 0) return;
    const header = buffer.slice(0, headerEnd).toString('utf8');
    const lenLine = header.split('\r\n').find((line) => line.toLowerCase().startsWith('content-length:'));
    const length = Number((lenLine || '').split(':')[1]?.trim());
    if (!Number.isFinite(length)) {
      process.stderr.write('[mcp-demo] invalid content-length\n');
      process.exit(1);
      return;
    }
    const bodyStart = headerEnd + 4;
    const bodyEnd = bodyStart + length;
    if (buffer.length < bodyEnd) return;
    const bodyText = buffer.slice(bodyStart, bodyEnd).toString('utf8');
    buffer = buffer.slice(bodyEnd);
    let msg;
    try {
      msg = JSON.parse(bodyText);
    } catch {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(msg, 'id')) onRequest(msg);
    else onNotification(msg);
  }
}

process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  consume();
});

process.stdin.on('end', () => {
  process.exit(0);
});
