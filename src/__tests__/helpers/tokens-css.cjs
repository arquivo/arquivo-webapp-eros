// The one reader of the theme tokens for the Jest tests: src/ui/tokens.css as
// /ui/tokens.css serves it (src/ui/index.js builds it without comments or indentation,
// one declaration, selector or closing brace a line), read into its blocks.
//
// The extension is .cjs on purpose: jest.config.js runs every `__tests__/**/*.js` file
// as a test suite, and this file has no tests of its own.
'use strict';

const ui = require('../../ui');

// A theme's own block, :root[data-theme="<id>"].
const THEME_SELECTOR = /^:root\[data-theme="[a-z0-9-]+"\]$/;

/**
 * The blocks of built tokens, innermost first: each with its path (the at-rules around
 * it, then its selector) and its declarations, one a line.
 */
function blocks(css) {
    const open = [];
    const found = [];
    for (const line of css.split('\n')) {
        if (line.endsWith(' {')) {
            open.push({ path: [...(open.at(-1)?.path ?? []), line.slice(0, -2)], declarations: [] });
        } else if (line === '}') {
            found.push(open.pop());
        } else if (line) {
            open.at(-1).declarations.push(line);
        }
    }
    return found;
}

// The blocks of src/ui/tokens.css, built as it is served.
const tokenBlocks = () => blocks(ui.compact(ui.read(ui.TOKENS_CSS)));

const rootBlock = (found) => found.find(({ path }) => path.length === 1 && path[0] === ':root');
const themeBlocks = (found) => found.filter(({ path }) => THEME_SELECTOR.test(path.at(-1)));

/**
 * The custom properties that the blocks whose selector list has this selector set, in
 * order, as { name: value }. A selector no block has is an error: a theme with no block
 * would be checked with Default's tokens.
 */
function declarations(found, selector) {
    const rules = found.filter(({ path }) => path.at(-1).split(',').map((one) => one.trim()).includes(selector));
    if (rules.length === 0) {
        throw new Error(`tokens.css has no rule for ${selector}`);
    }
    return Object.fromEntries(rules.flatMap((rule) => [...rule.declarations.join('\n').matchAll(/(--aru-[a-z0-9-]+)\s*:\s*([^;]+);/g)])
        .map((match) => [match[1], match[2].trim()]));
}

module.exports = { THEME_SELECTOR, blocks, tokenBlocks, rootBlock, themeBlocks, declarations };
