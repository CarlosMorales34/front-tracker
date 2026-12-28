const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// Next rejects a CSS module selector without a local class or id, and neither tsc nor the other tests load CSS.
const files = fs.readdirSync(path.join(__dirname, '..', 'src'), { recursive: true }).filter((f) => f.endsWith('.module.css'));

test('every CSS module selector has a local class or id', () => {
  const impure = [];
  for (const file of files) {
    const css = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const stack = [];
    let buffer = '';
    for (const char of css) {
      if (char === '{') {
        const prelude = buffer.trim();
        const nested = stack.some((entry) => entry === 'rule' || entry === 'keyframes');
        if (prelude.startsWith('@')) stack.push(prelude.includes('keyframes') ? 'keyframes' : 'at');
        else {
          if (!nested) {
            for (const selector of prelude.split(/,(?![^()]*\))/)) {
              if (!/[.#][A-Za-z_-]/.test(selector.replace(/:global\([^)]*\)/g, ''))) impure.push(`${file}: ${selector.trim()}`);
            }
          }
          stack.push('rule');
        }
        buffer = '';
      } else if (char === '}') { stack.pop(); buffer = ''; } else if (char === ';') buffer = ''; else buffer += char;
    }
  }
  assert.deepStrictEqual(impure, []);
});
