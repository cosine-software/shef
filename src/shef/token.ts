// Every token carries its absolute offset into the unmodified editor buffer.
export type Token = { text: string; start: number };
export function slice(t: Token, from: number, to?: number): Token {
  return { text: t.text.slice(from, to), start: t.start + from };
}
export function trim(t: Token): Token {
  return { text: t.text.trim(), start: t.start + t.text.length - t.text.trimStart().length };
}
export function split(t: Token, delimiter: string): Token[] {
  let start = t.start;
  return t.text.split(delimiter).map(text => {
    const token = trim({ text, start }); start += text.length + 1; return token;
  });
}
export class Issue extends Error {
  constructor(readonly token: Token, message: string, readonly kind: 'scope' | 'error' = 'error') { super(message); }
}
export function fail(token: Token, message: string): never { throw new Issue(token, message); }

// Mask internal comments with blanks (preserving columns). Mask retained
// comments with a marker so their embedded slashes/commas never split fields.
export function mask(line: Token, comments: Map<number, string>, errors: Map<number, Issue>): Token {
  if (new TextEncoder().encode(line.text).length > 1000) {
    errors.set(line.start, new Issue(line, 'A SHEF record may contain at most 1000 bytes.'));
  }
  const text = line.text.replace(/:[^:]*(?::|$)|(['"])(.*?)(?:\1| {15}|$)| {51,}/g, (match, quote, content, at: number) => {
    if (match[0] === ' ') {
      errors.set(line.start, new Issue(slice(line, at, at + match.length), 'At most 50 consecutive blanks are allowed.'));
      return match;
    }
    if (!quote) return ' '.repeat(match.length);
    comments.set(line.start + at, content);
    return '\ufffc' + ' '.repeat(match.length - 1);
  });
  return { text, start: line.start };
}
