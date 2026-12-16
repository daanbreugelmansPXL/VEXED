import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

function collectTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(full));
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      files.push(full);
    }
  }
  return files;
}

describe('Architecture isolation (src/sim/)', () => {
  it('contains zero imports from pixi.js/react and zero browser/non-deterministic globals', () => {
    const simDir = fileURLToPath(new URL('../sim', import.meta.url));
    const files = collectTsFiles(simDir);
    expect(files.length).toBeGreaterThan(0);

    const forbiddenPatterns: Array<{ label: string; regex: RegExp }> = [
      { label: 'pixi.js import', regex: /from\s+['"]pixi\.js['"]|require\(['"]pixi\.js['"]\)/ },
      { label: 'react import', regex: /from\s+['"]react['"]|require\(['"]react['"]\)/ },
      { label: 'window reference', regex: /\bwindow\b/ },
      { label: 'document reference', regex: /\bdocument\b/ },
      { label: 'Math.random', regex: /\bMath\.random\b/ },
      { label: 'Date.now', regex: /\bDate\.now\b/ },
      { label: 'AudioContext', regex: /\bAudioContext\b/ },
      { label: 'webkitAudioContext', regex: /\bwebkitAudioContext\b/ },
      { label: 'localStorage', regex: /\blocalStorage\b/ },
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        expect(content, `${file} must not contain ${pattern.label}`).not.toMatch(pattern.regex);
      }
    }
  });
});
