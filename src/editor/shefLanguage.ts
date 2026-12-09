import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { elements } from '../shef/elements';
import { zonePattern } from '../shef/time';

type State = { format: string; field: 'station' | 'date' | 'zone' | 'data'; body: boolean; value: boolean; series: boolean };

// A presentation lexer, not a second validator. Unrecognised text remains editable;
// the analyzer supplies diagnostics. Context distinguishes .B station IDs from values.
export const shefLanguage = StreamLanguage.define<State>({
  name: 'shef',
  startState: () => ({ format: '', field: 'data', body: false, value: false, series: false }),
  token(s, state) {
    if (s.sol()) {
      const header = s.match(/^\.([ABE])R?(\d+)?(?=\s|$)/i);
      if (header && typeof header !== 'boolean') {
        if (!header[2]) state.series = false;
        state.format = header[1]!.toUpperCase(); state.body = false;
        state.field = header[2] ? 'data' : 'station'; state.value = false;
        return 'keyword';
      }
      if (s.match(/^\.END\b/i)) { state.format = ''; return 'keyword'; }
      state.body = state.format === 'B'; state.field = state.body ? 'station' : 'data'; state.value = state.body;
    }
    if (s.eatSpace()) return null;
    if (s.match(/^:[^:]*(?::|$)/)) return 'comment';
    if (s.match(/^(['"])(.*?)(?:\1| {15}|$)/)) return 'string';
    if (s.eat('/')) { state.value = state.body; return 'punctuation'; }
    if (s.eat(',')) { if (state.body) state.field = 'station'; return 'punctuation'; }
    if (!s.match(/^[^\s/:,'"]+/)) { s.next(); return null; }
    const word = s.current().toUpperCase();
    if (state.field === 'station') {
      state.field = state.body ? 'data' : 'date';
      return 'variableName';
    }
    if (state.field === 'date') { state.field = 'zone'; return 'atom'; }
    if (state.field === 'zone') {
      state.field = 'data';
      // A zone must be a separate word, and a PE such as LS can introduce a value instead.
      const peFirst = elements[word] && ((state.format === 'A' && s.match(/^\s+(?:[+\-.\d]|(?:MM?|T)[A-Z]?\s*(?:\/|$))/i, false)) || s.eol());
      if (zonePattern.test(word) && (s.eol() || /\s/.test(s.peek()!)) && !peFirst) return 'atom';
    }
    if (/^D[STYJMDHNRIUCQV]/.test(word)) return 'operatorKeyword';
    const inValues = state.body || (state.format === 'E' ? state.series : state.value);
    if (!inValues && /^[A-Z]{2}[A-Z0-9]{0,5}$/.test(word) && elements[word.slice(0, 2)]) {
      state.value = true;
      if (state.format === 'E') state.series = true;
      return 'propertyName';
    }
    if (/^(?:MM?|[+-]|-0*9999(?:\.0*)?)[A-Z]?$/.test(word)) return 'null';
    if (/^(?:[+-]?(?:\d+(?:\.\d*)?|\.\d+)|T)[A-Z]?$/.test(word)) return 'number';
    return null;
  },
});

export const shefHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.keyword, class: 'shef-header' }, { tag: tags.variableName, class: 'shef-station' },
  { tag: tags.atom, class: 'shef-date' }, { tag: tags.operatorKeyword, class: 'shef-control' },
  { tag: tags.propertyName, class: 'shef-parameter' }, { tag: tags.number, class: 'shef-value' },
  { tag: tags.null, class: 'shef-missing' }, { tag: [tags.comment, tags.string], class: 'shef-comment' },
]));
