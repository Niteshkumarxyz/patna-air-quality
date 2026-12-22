import { Buffer } from 'node:buffer';

export async function readJson(response, provider, kib) {
  if (response.status !== 200) throw new Error(`${provider} HTTP ${response.status}`);
  // Bound decoded bytes even without Content-Length.
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > kib * 1024) throw new Error('Forecast response too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
