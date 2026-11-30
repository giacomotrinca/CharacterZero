const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const themeCss = fs.readFileSync(
  path.join(__dirname, '..', 'web', 'css', 'theme.css'),
  'utf8',
);

function readHexToken(name) {
  const match = themeCss.match(new RegExp(`^\\s*${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`, 'm'));
  assert.ok(match, `missing six-digit color token ${name}`);
  return match[1];
}

function luminance(hex) {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map(value =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const [lighter, darker] = [luminance(foreground), luminance(background)]
    .sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

test('text color tokens meet WCAG AA contrast on dark surfaces', () => {
  const backgrounds = [
    readHexToken('--bg'),
    readHexToken('--bg-elevated'),
    '#181522', // Representative brighter card surface over the page gradients.
  ];
  const textTokens = ['--ink', '--ink-soft', '--ink-muted', '--ink-faint'];

  for (const token of textTokens) {
    const foreground = readHexToken(token);
    for (const background of backgrounds) {
      const ratio = contrastRatio(foreground, background);
      assert.ok(
        ratio >= 4.5,
        `${token} has ${ratio.toFixed(2)}:1 contrast on ${background}; expected at least 4.5:1`,
      );
    }
  }
});
