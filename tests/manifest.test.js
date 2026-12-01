import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { manifest } from '../pwa/manifest.js';

describe('PWA manifest', () => {
  it('names Comrade AI and uses installable display settings', () => {
    expect(manifest.name).toBe('Comrade AI');
    expect(manifest.short_name).toBe('Comrade');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.background_color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(manifest.theme_color).toBe('#0B1F3A');
    expect(manifest.lang).toBe('en-IN');
    expect(manifest.description.toLowerCase()).toContain('printed english');
    expect(manifest.description.toLowerCase()).toContain('not navigation');
    expect(manifest.description.toLowerCase()).not.toContain('not available yet');
  });

  it('points at real icon files with sizes and purpose', () => {
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    for (const icon of manifest.icons) {
      expect(icon.sizes).toMatch(/^\d+x\d+$/);
      expect(icon.type).toBe('image/png');
      expect(icon.purpose).toMatch(/any|maskable/);
      const relativePath = icon.src.replace(/^\//, '');
      expect(existsSync(resolve('public', relativePath))).toBe(true);
    }
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  });

  it('keeps the document ready for a mobile install', () => {
    const html = readFileSync(resolve('index.html'), 'utf8');
    expect(html).toContain('width=device-width');
    expect(html).not.toContain('user-scalable=no');
    expect(html).toContain('theme-color');
    expect(html).toContain('apple-touch-icon');
    expect(html).toContain('<div id="root">');
  });
});
