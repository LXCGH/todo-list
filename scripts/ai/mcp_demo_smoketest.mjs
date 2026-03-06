#!/usr/bin/env node
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const configPath = process.argv[2] || '.ai/mcp/mcp-servers.example.json';
const serverName = process.argv[3] || 'demo-local';
const timeoutMs = Number(process.env.MCP_DEMO_TIMEOUT_MS || 5000);

function readConfig() {
  const json = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const server = json?.servers?.[serverName];
  if (!server?.command) {
    throw new Error(`server "${serverName}" not found or invalid in ${configPath}`);
  }
  return {
    command: server.command,
    args: Array.isArray(server.args) ? server.args : []
  };
}

function frame(payload) {
  const text = JSON.stringify(payload);
  return `Content-Length: ${Buffer.byteLength(text, 'utf8')}\r\n\r\n${text}`;
}

function createParser(onMessage) {
  let buffer = Buffer.alloc(0);
  return (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (true) {
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd < 0) return;
      const headers = buffer.slice(0, headerEnd).toString('utf8');
      const lenLine = headers.split('\r\n').find((line) => line.toLowerCase().startsWith('content-length:'));
      const length = Number((lenLine || '').split(':')[1]?.trim());
      if (!Number.isFinite(length)) throw new Error('invalid content-length');
      const bodyStart = headerEnd + 4;
      const bodyEnd = bodyStart + length;
      if (buffer.length < bodyEnd) return;
      const body = buffer.slice(bodyStart, bodyEnd).toString('utf8');
      buffer = buffer.slice(bodyEnd);
      onMessage(JSON.parse(body));
    }
  };
}

async function main() {
  const cfg = readConfig();
  const child = spawn(cfg.command, cfg.args, { stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = new Map();
  let nextId = 1;
  let stderrText = '';

  child.stderr.on('data', (chunk) => {
    stderrText += String(chunk);
  });
  child.stdout.on('data', createParser((msg) => {
    if (Object.prototype.hasOwnProperty.call(msg, 'id') && pending.has(msg.id)) {
      const { resolve, reject, timer } = pending.get(msg.id);
      clearTimeout(timer);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'jsonrpc error'));
      else resolve(msg.result);
    }
  }));

  const request = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => reject(new Error(`timeout: ${method}`)), timeoutMs);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(frame({ jsonrpc: '2.0', id, method, params }));
  });

  const notify = (method, params = {}) => {
    child.stdin.write(frame({ jsonrpc: '2.0', method, params }));
  };

  try {
    await request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'ai-skill-smoke', version: '0.1.0' }
    });
    notify('notifications/initialized', {});

    const list = await request('tools/list', {});
    const names = (Array.isArray(list?.tools) ? list.tools : []).map((t) => t?.name).filter(Boolean);
    if (!names.includes('demo_echo') || !names.includes('demo_health')) {
      throw new Error('required tools missing: demo_echo/demo_health');
    }

    const echo = await request('tools/call', { name: 'demo_echo', arguments: { text: 'hello-foodlens' } });
    if (echo?.isError === true) {
      throw new Error('demo_echo returned error');
    }

    const health = await request('tools/call', { name: 'demo_health', arguments: {} });
    if (typeof health?.structuredContent?.uptimeSeconds !== 'number') {
      throw new Error('demo_health uptimeSeconds missing');
    }

    await request('shutdown', {});
    notify('exit', {});
    child.stdin.end();
    child.kill('SIGTERM');
    console.log(`[mcp-demo] PASS: server=${serverName}, tools=${names.join(',')}`);
  } catch (error) {
    console.error(`[mcp-demo] FAIL: ${error?.message || String(error)}`);
    if (stderrText) {
      console.error('--- server stderr ---');
      console.error(stderrText);
    }
    try { child.kill('SIGTERM'); } catch {}
    process.exit(1);
  }
}

main();
