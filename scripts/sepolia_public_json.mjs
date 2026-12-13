const MAX_BYTES = 4 * 1024 * 1024;
const MAX_DEPTH = 128;
const INVALID = Symbol('invalid public JSON');
const DUPLICATE = Symbol('duplicate public JSON key');
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** Own exactly the approved bytes, including only the selected portion of a byte view. */
export function copyPublicJsonBytes(value) {
  if ((typeof value !== 'string' && !(value instanceof Uint8Array)) ||
      (typeof value === 'string' ? Buffer.byteLength(value, 'utf8') : value.byteLength) > MAX_BYTES) {
    const error = new Error('Invalid public JSON');
    error.code = 'INVALID_PUBLIC_JSON';
    throw error;
  }
  return Buffer.from(value);
}

/** Parse public JSON only: at most 4 MiB of UTF-8 and 128 nested containers. */
export function parsePublicJson(bytes) {
  try {
    let text;
    if (typeof bytes === 'string') {
      if (Buffer.byteLength(bytes, 'utf8') > MAX_BYTES) throw INVALID;
      text = bytes;
    } else if (bytes instanceof Uint8Array) {
      if (bytes.byteLength > MAX_BYTES) throw INVALID;
      text = decoder.decode(bytes);
    } else {
      throw INVALID;
    }

    let index = 0;
    const digit = code => code >= 48 && code <= 57;
    function whitespace() {
      while (index < text.length) {
        const code = text.charCodeAt(index);
        if (code !== 32 && code !== 9 && code !== 10 && code !== 13) break;
        index++;
      }
    }
    function string() {
      if (text[index++] !== '"') throw INVALID;
      while (index < text.length) {
        const code = text.charCodeAt(index++);
        if (code === 34) return;
        if (code < 32) throw INVALID;
        if (code !== 92) continue;
        const escape = text[index++];
        if (escape === 'u') {
          for (let offset = 0; offset < 4; offset++) {
            const hex = text.charCodeAt(index++);
            if (!digit(hex) && !(hex >= 65 && hex <= 70) && !(hex >= 97 && hex <= 102)) throw INVALID;
          }
        } else if (escape !== '"' && escape !== '\\' && escape !== '/' && escape !== 'b' &&
          escape !== 'f' && escape !== 'n' && escape !== 'r' && escape !== 't') {
          throw INVALID;
        }
      }
      throw INVALID;
    }
    function number() {
      if (text[index] === '-') index++;
      if (text[index] === '0') index++;
      else {
        const first = text.charCodeAt(index);
        if (!(first >= 49 && first <= 57)) throw INVALID;
        do { index++; } while (digit(text.charCodeAt(index)));
      }
      if (text[index] === '.') {
        index++;
        if (!digit(text.charCodeAt(index))) throw INVALID;
        do { index++; } while (digit(text.charCodeAt(index)));
      }
      if (text[index] === 'e' || text[index] === 'E') {
        index++;
        if (text[index] === '+' || text[index] === '-') index++;
        if (!digit(text.charCodeAt(index))) throw INVALID;
        do { index++; } while (digit(text.charCodeAt(index)));
      }
    }
    function value(depth) {
      whitespace();
      const token = text[index];
      if (token === '{' || token === '[') {
        if (depth >= MAX_DEPTH) throw INVALID;
        index++;
        whitespace();
        const end = token === '{' ? '}' : ']';
        if (text[index] === end) { index++; return; }
        const keys = token === '{' ? new Set() : null;
        while (true) {
          if (keys) {
            const start = index;
            string();
            // Decode just the key, never an object whose duplicates could be lost.
            const key = JSON.parse(text.slice(start, index));
            if (keys.has(key)) throw DUPLICATE;
            keys.add(key);
            whitespace();
            if (text[index++] !== ':') throw INVALID;
          }
          value(depth + 1);
          whitespace();
          if (text[index] === end) { index++; return; }
          if (text[index++] !== ',') throw INVALID;
          whitespace();
        }
      }
      if (token === '"') { string(); return; }
      const literal = token === 't' ? 'true' : token === 'f' ? 'false' : token === 'n' ? 'null' : null;
      if (literal !== null && text.startsWith(literal, index)) {
        index += literal.length;
        return;
      }
      number();
    }

    value(0);
    whitespace();
    if (index !== text.length) throw INVALID;
    return JSON.parse(text);
  } catch (error) {
    const duplicate = error === DUPLICATE;
    const failure = new Error(duplicate ? 'Duplicate public JSON object key' : 'Invalid public JSON');
    failure.code = duplicate ? 'DUPLICATE_PUBLIC_JSON_KEY' : 'INVALID_PUBLIC_JSON';
    throw failure;
  }
}
