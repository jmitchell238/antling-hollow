import { describe, expect, it } from 'vitest';
import { inlineCss } from '../tools/inline-css';

const page = '<head>\n<script type="module" src="/g/assets/a.js"></script>\n<link rel="stylesheet" crossorigin href="/g/assets/a.css">\n<link rel="manifest" href="/g/m.webmanifest">\n</head>';

describe('styles built into the page', () => {
  it('leaves no separate stylesheet to lose', () => {
    const out = inlineCss(page, { 'assets/a.css': '.x::after { content: "$&" }' });
    expect(out).toContain('<style>.x::after { content: "$&" }</style>');
    expect(out).not.toContain('rel="stylesheet"');
    expect(out).toContain('rel="manifest"');
  });
  it('fails the build rather than ship a page with a missing stylesheet', () => {
    expect(() => inlineCss(page, {})).toThrow('assets/a.css');
  });
});
