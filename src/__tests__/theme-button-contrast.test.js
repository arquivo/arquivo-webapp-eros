'use strict';

// The text of the buttons in each theme of THEME_IDS, at rest, on hover and pressed, on
// the colours src/ui/tokens.css gives them, with the theme's button gradient drawn over
// them (docs/themes.md, "Contrast"). The colour-contrast spec sees the buttons at rest
// only; these states are checked here, from the tokens.

const fs = require('node:fs');
const path = require('node:path');
const { THEME_IDS } = require('../ui/theme');
const { contrastRatio, lowestContrast, parseColour } = require('../../e2e/contrast');

const CSS = fs.readFileSync(path.join(__dirname, '..', 'ui', 'tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// The custom properties the rules whose selector list has this selector set, in order.
// A selector no rule has is an error: its theme would be checked with Default's tokens.
const declarations = (selector) => {
    const rules = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selectors]) => selectors.split(',').map((one) => one.trim()).includes(selector));
    if (rules.length === 0) {
        throw new Error(`tokens.css has no rule for ${selector}`);
    }
    return Object.fromEntries(rules.flatMap(([, , body]) => [...body.matchAll(/(--aru-[a-z0-9-]+)\s*:\s*([^;]+);/g)])
        .map((match) => [match[1], match[2].trim()]));
};
const ROOT = declarations(':root');

// The tokens of a theme: Default's, with the theme's own over them, and every var()
// resolved in the theme.
function tokens(theme) {
    const values = { ...ROOT, ...(theme === 'default' ? {} : declarations(`:root[data-theme="${theme}"]`)) };
    const resolve = (value) => value.replace(/var\((--aru-[a-z0-9-]+)\)/g, (_, name) => resolve(values[name]));
    return (name) => resolve(values[name]);
}

const NAMED = { white: '#ffffff', black: '#000000', transparent: '#00000000' };
// A colour as written in tokens.css, as the rgba() the browser computes.
function computed(value) {
    const colour = NAMED[value] ?? value;
    const hex = /^#([\da-f]{3,8})$/i.exec(colour);
    if (hex) {
        const digits = hex[1].length <= 4 ? [...hex[1]].map((digit) => digit + digit) : hex[1].match(/../g);
        const [r, g, b, a = 255] = digits.map((pair) => Number.parseInt(pair, 16));
        return `rgba(${r}, ${g}, ${b}, ${a / 255})`;
    }
    const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(colour);
    if (!rgb) {
        throw new Error(`Not a colour tokens.css should use: ${value}`);
    }
    const alpha = rgb[4] === undefined ? 1 : Number(rgb[4]) / (rgb[5] ? 100 : 1);
    return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
}

// The stops of a gradient token, as e2e/contrast.js reads them in the page.
function stops(value) {
    if (value === 'none') {
        return undefined;
    }
    return [...value.matchAll(/(rgba?\([^)]*\)|#[\da-f]+|white|black|transparent)((?:\s+-?[\d.]+%)*)/gi)]
        .flatMap(([, colour, positions]) => {
            const at = positions.trim().split(/\s+/).filter(Boolean).map(Number.parseFloat);
            return (at.length > 0 ? at : [undefined]).map((position) => ({ colour: computed(colour), at: position }));
        });
}

const STATES = [
    ['at rest', '--aru-color-button-text', '--aru-color-button-bg'],
    ['on hover', '--aru-color-button-hover-text', '--aru-color-button-hover-bg'],
    ['pressed', '--aru-color-button-pressed-text', '--aru-color-button-pressed-bg'],
];

describe.each(THEME_IDS.filter((id) => id !== 'system'))('the buttons of the %s theme', (theme) => {
    const token = tokens(theme);

    it.each(STATES)('have text that reads %s, on the button gradient too', (_, text, background) => {
        // From the top down: the gradient over the button's colour, over the page.
        const layers = [
            { colour: computed(token(background)), gradient: stops(token('--aru-gradient-button')) },
            { colour: computed(token('--aru-color-background')) },
        ];
        const lowest = lowestContrast(parseColour(computed(token(text))), layers);

        expect(lowest.ratio).toBeGreaterThanOrEqual(4.5);
    });
});

describe('the token reader', () => {
    it('reads a theme from a rule with a selector list, and fails for a theme with no rule', () => {
        expect(() => declarations(':root[data-theme="not-a-theme"]')).toThrow('tokens.css has no rule for :root[data-theme="not-a-theme"]');
        for (const theme of THEME_IDS.filter((id) => !['default', 'system'].includes(id))) {
            expect(Object.keys(declarations(`:root[data-theme="${theme}"]`)).length).toBeGreaterThan(0);
        }
    });

    it('reads the notations tokens.css uses', () => {
        expect(['#fff', '#e3effad1', 'rgb(0 0 0 / 25%)', 'rgba(0, 0, 0, 0.65)', 'white'].map(computed))
            .toEqual(['rgba(255, 255, 255, 1)', 'rgba(227, 239, 250, 0.8196078431372549)', 'rgba(0, 0, 0, 0.25)', 'rgba(0, 0, 0, 0.65)', 'rgba(255, 255, 255, 1)']);
        expect(stops('linear-gradient(rgb(255 255 255 / 70%), rgb(255 255 255 / 0%) 50%)'))
            .toEqual([{ colour: 'rgba(255, 255, 255, 0.7)', at: undefined }, { colour: 'rgba(255, 255, 255, 0)', at: 50 }]);
    });

    it('measures the gradient over the button\'s colour', () => {
        const darkened = [
            { colour: computed('#a4d65e'), gradient: stops('linear-gradient(rgb(0 0 0 / 0%), rgb(0 0 0 / 60%) 50%)') },
            { colour: computed('#fff') },
        ];

        expect(lowestContrast(parseColour(computed('#1e3d00')), darkened).ratio)
            .toBeLessThan(contrastRatio(parseColour(computed('#1e3d00')), parseColour(computed('#a4d65e'))));
    });
});
