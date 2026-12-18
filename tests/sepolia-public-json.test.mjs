import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyPublicJsonBytes, parsePublicJson } from '../scripts/sepolia_public_json.mjs';

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_DEPTH = 128;
const messages = {
  DUPLICATE_PUBLIC_JSON_KEY: 'Duplicate public JSON object key',
  INVALID_PUBLIC_JSON: 'Invalid public JSON',
};
function rejects(input, code = 'INVALID_PUBLIC_JSON') {
  assert.throws(() => parsePublicJson(input), error => {
    assert.equal(error.constructor, Error);
    assert.equal(error.code, code);
    assert.equal(error.message, messages[code]);
    assert.equal(error.cause, undefined);
    assert.deepEqual(Object.keys(error), ['code']);
    return true;
  });
}

test('accepts strings, file Buffers and bounded Uint8Array views as public JSON', async () => {
  const text = '{"owner":"synthetic-public-custodian","attestations":[{"hash":"public-hash"}],"cap":"100"}';
  const expected = JSON.parse(text);
  assert.deepEqual(parsePublicJson(text), expected);
  const backing = Buffer.from(`bad prefix${text}bad suffix`);
  const view = new Uint8Array(backing.buffer, backing.byteOffset + 10, Buffer.byteLength(text));
  assert.deepEqual(parsePublicJson(view), expected);
  const directory = await mkdtemp(join(tmpdir(), 'sepolia-public-json-'));
  try {
    const path = join(directory, 'synthetic-public.json');
    await writeFile(path, text);
    assert.deepEqual(parsePublicJson(await readFile(path)), expected);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('rejects equal and conflicting consumer bindings before they can be overwritten', () => {
  const documents = [
    '{"owner":"public-a","owner":"public-a"}',
    '{"owner":"public-a","owner":"public-b"}',
    '{"attestations":[],"attestations":[]}',
    '{"attestations":[{"owner":"public-a"}],"attestations":[{"owner":"public-b"}]}',
    '{"hash":"public-a","hash":"public-b"}',
    '{"cap":"100","cap":"200"}',
    '{"manifest":{"owner":"public-a","owner":"public-b"}}',
    '{"attestations":[{"hash":"public-a","hash":"public-a"}]}',
    '{"limits":[[{"maxTotalFeeWei":"100","maxTotalFeeWei":"200"}]]}',
    '{"__proto__":{},"__proto__":{}}',
    '{"__proto__":{"owner":"public-a"},"__proto__":{"owner":"public-b"}}',
    '{"nested":{"__proto__":null,"__proto__":{}}}',
  ];
  for (const document of documents) {
    rejects(document, 'DUPLICATE_PUBLIC_JSON_KEY');
    rejects(Buffer.from(document), 'DUPLICATE_PUBLIC_JSON_KEY');
  }
});

test('compares decoded key identities including escapes and surrogate pairs', () => {
  const documents = [
    String.raw`{"owner":"public-a","\u006fwner":"public-b"}`,
    String.raw`{"attestations":[],"attest\u0061tions":[]}`,
    String.raw`{"hash":"public-a","\u0068ash":"public-b"}`,
    String.raw`{"limits":{"cap":"100","c\u0061p":"200"}}`,
    String.raw`{"nested":[{"__proto__":null,"\u005f_proto__":{}}]}`,
    String.raw`{"a/b":1,"a\/b":2}`,
    String.raw`{"a\\b":1,"a\u005cb":2}`,
    String.raw`{"a\"b":1,"a\u0022b":2}`,
    String.raw`{"\n":1,"\u000a":2}`,
    String.raw`{"\uD83D\uDE00":1,"😀":2}`,
    String.raw`{"\ud800":1,"\uD800":2}`,
    '{"":1,"":1}',
  ];
  for (const document of documents) rejects(document, 'DUPLICATE_PUBLIC_JSON_KEY');
});

test('allows repeated names only in separate objects and inside string values', () => {
  const document = String.raw`{
    "owner":"public-a",
    "attestations":[{"owner":"public-b","hash":"same"},{"owner":"public-c","hash":"same"}],
    "nested":{"owner":"public-d","deeper":{"owner":"public-e"}},
    "strings":["\"owner\":1,\"owner\":2", "{\"hash\":1,\"hash\":2}", "}\",{["],
    "__proto__":{"owner":"public-f"},
    "constructor":{},
    "prototype":{}
  }`;
  const parsed = parsePublicJson(document);
  assert.deepEqual(parsed, JSON.parse(document));
  assert.equal(Object.getPrototypeOf(parsed), Object.prototype);
  assert.equal(Object.hasOwn(parsed, '__proto__'), true);
  assert.deepEqual(parsed.__proto__, { owner: 'public-f' });
  assert.equal(Object.hasOwn(Object.prototype, 'owner'), false);
});

test('accepts legal JSON whitespace, strings, numbers and scalar roots', () => {
  const documents = [
    ' \t\r\n { "owner" \t:\r\n "public" , "cap" : 100 } \r\n',
    String.raw`{"\"\\\/\b\f\n\r\t\u0000":"\"\\\/\b\f\n\r\t\u0000"}`,
    '{"é":"😀","replacement":"�","separators":"\u2028\u2029"}',
    String.raw`{"\ud800":"\udfff"}`,
    '[]', '{}', 'true', 'false', 'null', '"public"', '0', '-0', '123', '-123',
    '0.1', '-0.1', '1e3', '1E-3', '1e+3', '[-123.456e+2,0,1.0,{},[]]',
  ];
  for (const document of documents) {
    assert.deepEqual(parsePublicJson(document), JSON.parse(document));
    assert.deepEqual(parsePublicJson(Buffer.from(document)), JSON.parse(document));
  }
});

test('rejects malformed grammar, trailing data and illegal string escapes with fixed errors', () => {
  const documents = [
    '', ' \n\t', '{', '[', '}', ']', '{"owner"}', '{owner:1}', '{"owner":}',
    '{"owner":1,}', '[1,]', '[,1]', '[1 2]', '{"owner":1 "hash":2}',
    '{"owner":1}{}', 'true false', 'nullx', 'falsehood', 'tru', 'undefined', 'NaN', 'Infinity',
    '01', '-01', '+1', '.1', '1.', '-', '1e', '1e+', '1e-', '1e1.0',
    '"unterminated', '"raw\nnewline"', '"raw\u0000control"', '"raw\tcontrol"',
    String.raw`"bad\x20escape"`, String.raw`"bad\vescape"`, String.raw`"bad\uescape"`,
    String.raw`"bad\u123"`, String.raw`"bad\u12g4"`, '"bad\\',
    '{"bad\nkey":1}', '\ufeff{}', '\u00a0{}', '{}\v', '// comment\n{}', '/* comment */{}',
  ];
  for (const document of documents) {
    rejects(document);
    rejects(Buffer.from(document));
  }
  for (const input of [null, undefined, 1, {}, [], new ArrayBuffer(2), new Uint16Array(2)]) rejects(input);
});

test('rejects invalid UTF-8 instead of silently replacing bytes, including keys', () => {
  const invalidSequences = [
    [0x80], [0xc0, 0xaf], [0xc1, 0xbf], [0xc2], [0xe2, 0x82],
    [0xe2, 0x28, 0xa1], [0xed, 0xa0, 0x80], [0xf0, 0x80, 0x80, 0x80],
    [0xf4, 0x90, 0x80, 0x80], [0xf5, 0x80, 0x80, 0x80], [0xff],
  ];
  for (const sequence of invalidSequences) {
    rejects(Buffer.from([0x22, ...sequence, 0x22]));
    rejects(Buffer.concat([Buffer.from('{"'), Buffer.from(sequence), Buffer.from('":1}') ]));
  }
  rejects(Buffer.from([0xef, 0xbb, 0xbf, 0x7b, 0x7d]));
  assert.equal(parsePublicJson(Buffer.from('"�"')), '�');
});

test('never sends an ambiguous whole document to native JSON.parse', () => {
  const document = '{"attestations":[{"owner":"public-a","owner":"public-b"}]}';
  const nativeParse = JSON.parse;
  const calls = [];
  JSON.parse = text => { calls.push(text); return nativeParse(text); };
  try {
    rejects(document, 'DUPLICATE_PUBLIC_JSON_KEY');
    assert.deepEqual(calls, ['"attestations"', '"owner"', '"owner"']);
  } finally {
    JSON.parse = nativeParse;
  }
});

test('bounds public input at 4 MiB of UTF-8, not string code units', () => {
  const atLimit = `"${'a'.repeat(MAX_BYTES - 2)}"`;
  assert.equal(parsePublicJson(Buffer.from(atLimit)).length, MAX_BYTES - 2);
  rejects(`${atLimit} `);
  rejects(Buffer.from(`${atLimit} `));
  const unicodeAtLimit = `"${'é'.repeat((MAX_BYTES - 2) / 2)}"`;
  assert.equal(parsePublicJson(unicodeAtLimit).length, (MAX_BYTES - 2) / 2);
  rejects(`${unicodeAtLimit} `);
  rejects(new Uint8Array(MAX_BYTES + 1));
});

test('bounds nesting at 128 containers without restricting sibling objects', () => {
  const array = depth => '['.repeat(depth) + 'null' + ']'.repeat(depth);
  const object = depth => '{"owner":'.repeat(depth) + 'null' + '}'.repeat(depth);
  assert.doesNotThrow(() => parsePublicJson(array(MAX_DEPTH)));
  assert.doesNotThrow(() => parsePublicJson(object(MAX_DEPTH)));
  rejects(array(MAX_DEPTH + 1));
  rejects(object(MAX_DEPTH + 1));
  rejects(array(10000));
  assert.equal(parsePublicJson(`[${Array(256).fill('{"owner":"public"}').join(',')}]`).length, 256);
});

test('raw byte copies own only the selected view bytes without parsing or reserialization', () => {
  const expected = Buffer.from(' \n{ "title": "ngân sách", "value": "1" }\t\n', 'utf8');
  const source = new Uint8Array(expected.length + 13).fill(0xff);
  source.set(expected, 7);
  const view = source.subarray(7, 7 + expected.length), snapshot = copyPublicJsonBytes(view);
  assert.equal(Buffer.isBuffer(snapshot), true);
  assert.deepEqual(snapshot, expected);
  source.fill(0);
  assert.deepEqual(snapshot, expected);
  const buffer = Buffer.from(expected), copy = copyPublicJsonBytes(buffer);
  buffer.fill(0);
  assert.deepEqual(copy, expected);
  assert.deepEqual(copyPublicJsonBytes(expected.toString('utf8')), expected);
});

test('raw byte copies refuse unsupported types and oversized data with fixed errors', () => {
  for (const input of [null, 1, true, {}, [], new ArrayBuffer(2), new DataView(new ArrayBuffer(2)),
    new Uint8Array(MAX_BYTES + 1), 'x'.repeat(MAX_BYTES + 1)]) {
    assert.throws(() => copyPublicJsonBytes(input), error =>
      error.code === 'INVALID_PUBLIC_JSON' && error.message === 'Invalid public JSON' && error.cause === undefined);
  }
});
