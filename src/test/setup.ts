import '@testing-library/jest-dom/vitest';

// jsdom has no text layout. CodeMirror measures ranges on animation frames,
// including while a test is waiting for a local file read to finish.
if (!Range.prototype.getClientRects) Range.prototype.getClientRects = () => document.documentElement.getClientRects();
if (!Range.prototype.getBoundingClientRect) Range.prototype.getBoundingClientRect = () => new DOMRect();
