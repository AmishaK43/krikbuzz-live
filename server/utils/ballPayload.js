import { gzipSync, gunzipSync } from 'node:zlib';

const ENCODING = 'gzip-base64-v1';

export function encodeBallPayload(payload) {
  const original = JSON.stringify(payload);

  const compressed = {
    encoding: ENCODING,
    data: gzipSync(original).toString('base64')
  };

  return Buffer.byteLength(JSON.stringify(compressed)) <
    Buffer.byteLength(original)
    ? compressed
    : payload;
}

export function decodeBallPayload(payload) {
  if (payload?.encoding !== ENCODING) {
    return payload;
  }

  return JSON.parse(
    gunzipSync(
      Buffer.from(payload.data, 'base64')
    ).toString('utf8')
  );
}