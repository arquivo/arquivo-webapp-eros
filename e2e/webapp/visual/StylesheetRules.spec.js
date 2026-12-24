'use strict';

const { test, expect } = require('../../fixtures');
const { SNAPSHOT_PAGES } = require('../../audited-pages');

// Every rule of the webapp's own stylesheets that the snapshot pages load, with each
// var() of a custom property replaced by the value the stylesheets define for it and
// every colour written the same way, compared with the text snapshots next to this
// file. It sees the rules the computed-style snapshot can't reach: states (:hover,
// :focus, :visited), what is hidden when a page loads (menus, modals, date pickers,
// dialogs), scrollbars and every @media range. What it sees and when the snapshots may
// be updated: docs/themes.md.

/**
 * Runs in the page. Returns the rules of each stylesheet text as lines: the selector or
 * at-rule, then one declaration per line, with nested rules indented. A var() of a
 * custom property that the stylesheets define once outside a theme's block is replaced
 * by that value (the Default theme's), custom property definitions and a theme's block
 * of values (custom properties and color-scheme) are left out, and colours are written
 * as the browser computes them, so `#1c75c0`, `rgb(28, 117, 192)` and a token whose
 * value is `#1c75c0` give the same text. A stylesheet that only defines custom
 * properties and themes' blocks gives no lines.
 */
function serialiseStylesheets(texts) {
    const parse = (text) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(text);
        return sheet.cssRules;
    };

    // The Default theme's values: a theme's block, exactly :root[data-theme="<name>"]
    // for a name other than default, is skipped.
    const THEME_BLOCK = /^:root\[data-theme="(?!default")[^"]+"\]$/;
    const defined = new Map();
    const collect = (rules) => {
        for (const rule of rules) {
            if (THEME_BLOCK.test(rule.selectorText ?? '')) {
                continue;
            }
            for (const name of rule.style ?? []) {
                if (name.startsWith('--')) {
                    defined.set(name, new Set(defined.get(name)).add(rule.style.getPropertyValue(name).trim()));
                }
            }
            collect(rule.cssRules ?? []);
        }
    };
    texts.forEach((text) => collect(parse(text)));
    const resolve = (text, depth = 0) => text.replace(/var\(\s*(--[\w-]+)\s*\)/g, (match, name) => {
        const values = defined.get(name);
        return values?.size === 1 && depth < 10 ? resolve([...values][0], depth + 1) : match;
    });

    const probe = document.createElement('i');
    document.body.append(probe);
    const KEYWORDS = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'currentcolor']);
    const asComputed = (value) => {
        if (/^[a-z-]+$/i.test(value) && (KEYWORDS.has(value.toLowerCase()) || !CSS.supports('color', value))) {
            return value;
        }
        probe.style.color = '';
        probe.style.color = value;
        return probe.style.color ? getComputedStyle(probe).color : value;
    };
    const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|\b[a-z-]+\b/gi;
    // The colours of a value, outside quoted strings such as url("…").
    const normalise = (text) => text.split(/("(?:[^"\\]|\\.)*")/)
        .map((part, index) => (index % 2 ? part : part.replace(COLOUR, asComputed))).join('');

    const write = (rules, indent, lines) => {
        for (const rule of rules) {
            // A theme's block holds its values: custom properties and its color-scheme.
            if (THEME_BLOCK.test(rule.selectorText ?? '')
                && [...rule.style].every((name) => name.startsWith('--') || name === 'color-scheme')) {
                continue;
            }
            const prelude = rule.selectorText ?? rule.keyText ?? rule.cssText.split('{')[0].trim();
            const style = rule.style;
            for (const name of [...style ?? []].filter((property) => property.startsWith('--'))) {
                style.removeProperty(name);
            }
            const declarations = (style?.cssText ?? '').split(/;\s*(?=-?[a-z][a-z-]*:|$)/).filter(Boolean)
                .map((declaration) => declaration.replace(/:(.*)$/s, (_, value) => `:${normalise(value)}`));
            const nested = write(rule.cssRules ?? [], `${indent}    `, []);
            if (declarations.length || nested.length) {
                lines.push(`${indent}${prelude} {`, ...declarations.map((line) => `${indent}    ${line};`), ...nested, `${indent}}`);
            } else if (!style && !rule.cssRules) {
                lines.push(indent + normalise(rule.cssText));
            }
        }
        return lines;
    };

    const result = texts.map((text) => write(parse(resolve(text)), '', []).join('\n'));
    probe.remove();
    return result;
}

test('the stylesheets keep their rules', async ({ page }) => {
    // The webapp's own stylesheets (not public/vendor/), and the pages that load them.
    const loadedBy = new Map();
    for (const snapshotPage of SNAPSHOT_PAGES) {
        await page.goto(snapshotPage.path);
        const files = await page.evaluate(() => [...document.styleSheets]
            .map((sheet) => sheet.href && new URL(sheet.href))
            .filter((url) => url && url.origin === location.origin && !url.pathname.startsWith('/vendor/'))
            .map((url) => url.pathname));
        for (const file of files) {
            loadedBy.set(file, [...loadedBy.get(file) ?? [], snapshotPage.name]);
        }
    }
    const files = [...loadedBy.keys()].sort();
    const texts = await Promise.all(files.map(async (file) => (await page.request.get(file)).text()));
    const rules = await page.evaluate(serialiseStylesheets, texts);

    const listed = [];
    files.forEach((file, index) => {
        if (rules[index]) {
            listed.push(`${file}: ${loadedBy.get(file).join(', ')}`);
            expect.soft(`${rules[index]}\n`).toMatchSnapshot(`${file.slice(1).replace(/\W+/g, '-')}.txt`);
        }
    });
    expect(`${listed.join('\n')}\n`).toMatchSnapshot('stylesheets.txt');
});
