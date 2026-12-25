'use strict';

// e2e/contrast.js, which the colour-contrast and focus specs (e2e/webapp/accessibility)
// use to measure what axe leaves undecided: the layers it reads at a point, and the
// lowest contrast of a colour over them, gradients included.

const { parseColour, contrastRatio, layersAt, lowestContrast, onThePattern } = require('../e2e/contrast');

const WHITE = parseColour('rgb(255, 255, 255)');
const BLACK = parseColour('rgb(0, 0, 0)');

/**
 * The layers layersAt reads at one point over elements with these computed background
 * colours and images, from the top down, with a stand-in for the page's document.
 */
function layersOver(elements) {
    const styles = new Map(elements.map((style) => [style, {
        opacity: '1',
        backgroundColor: 'rgba(0, 0, 0, 0)',
        backgroundImage: 'none',
        backgroundPosition: '0% 0%',
        ...style,
    }]));
    global.document = { elementsFromPoint: () => elements };
    global.getComputedStyle = (element, pseudo) => (pseudo ? { content: 'none' } : styles.get(element));
    try {
        return layersAt([{ x: 0, y: 0 }])[0];
    } finally {
        delete global.document;
        delete global.getComputedStyle;
    }
}

const bar = (backgroundImage) => layersOver([{ backgroundImage, backgroundColor: 'rgb(10, 36, 106)' }]);

describe('layersAt', () => {
    it('records no gradient for a plain background colour or an image file', () => {
        expect(bar('none')[0].gradient).toBeUndefined();
        expect(bar('url("magnifier.svg")')[0]).toMatchObject({ image: 'magnifier.svg', gradient: undefined });
    });

    it('records the colour stops of a gradient, with their positions', () => {
        expect(bar('linear-gradient(to right, rgb(10, 36, 106), rgb(42, 90, 150))')[0].gradient)
            .toEqual([{ colour: 'rgb(10, 36, 106)', at: undefined }, { colour: 'rgb(42, 90, 150)', at: undefined }]);
        expect(bar('linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.3) 50%, rgba(255, 255, 255, 0) 50%, rgba(255, 255, 255, 0.2))')[0].gradient)
            .toEqual([
                { colour: 'rgba(255, 255, 255, 0.7)', at: undefined },
                { colour: 'rgba(255, 255, 255, 0.3)', at: 50 },
                { colour: 'rgba(255, 255, 255, 0)', at: 50 },
                { colour: 'rgba(255, 255, 255, 0.2)', at: undefined },
            ]);
    });

    it('records a stop with two positions as two stops, and a position that isn\'t a percentage as null', () => {
        expect(bar('linear-gradient(rgb(0, 0, 0) 10% 40%, rgb(1, 1, 1) 12px)')[0].gradient)
            .toEqual([{ colour: 'rgb(0, 0, 0)', at: 10 }, { colour: 'rgb(0, 0, 0)', at: 40 }, { colour: 'rgb(1, 1, 1)', at: null }]);
        expect(bar('radial-gradient(circle, rgba(0, 0, 0, 0) 0%, 30%, color(srgb 1 1 1) calc(50% + 2px))')[0].gradient)
            .toEqual([{ colour: 'rgba(0, 0, 0, 0)', at: 0 }, { colour: 'color(srgb 1 1 1)', at: null }]);
    });

    it.each([
        ['a colour in another notation', 'linear-gradient(to right, rgb(10, 36, 106), oklch(0.9 0.05 250))'],
        ['a colour in another colour space', 'linear-gradient(rgb(10, 36, 106), color(display-p3 1 1 1))'],
        ['another interpolation space', 'linear-gradient(in oklab to right, rgb(10, 36, 106), rgb(42, 90, 150))'],
        ['several gradients', 'linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1)), linear-gradient(rgb(2, 2, 2), rgb(3, 3, 3))'],
        ['a gradient over an image', 'url("magnifier.svg"), linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1))'],
    ])('marks a gradient it can\'t read, with %s, as unreadable', (_, image) => {
        expect(bar(image)[0].gradient).toBeNull();
    });
});

describe('lowestContrast', () => {
    it('is the contrast on the background colour when there is no gradient', () => {
        const lowest = lowestContrast(WHITE, bar('none'));

        expect(lowest.ratio).toBeCloseTo(contrastRatio(WHITE, parseColour('rgb(10, 36, 106)')), 5);
    });

    it('measures every stop of a gradient, inner stops included', () => {
        const lowest = lowestContrast(WHITE, bar('linear-gradient(to right, rgb(10, 36, 106), rgb(192, 192, 192), rgb(42, 90, 150))'));

        expect(lowest.ratio).toBeCloseTo(1.82, 2);
        expect(lowest.background).toEqual({ r: 192, g: 192, b: 192, a: 1 });
    });

    it('measures between the stops, where a mix of two colours can be darker than both', () => {
        const ends = ['rgb(255, 0, 0)', 'rgb(0, 255, 0)'].map((stop) => contrastRatio(BLACK, parseColour(stop)));
        const lowest = lowestContrast(BLACK, bar('linear-gradient(rgb(255, 0, 0), rgb(0, 255, 0))'));

        expect(lowest.ratio).toBeLessThan(Math.min(...ends));
    });

    it('mixes nothing across a hard stop, where the gradient goes from one colour to the next at once', () => {
        // Black text on red, then green: a mix of the two, never drawn, would be darker
        // than both.
        const red = contrastRatio(BLACK, parseColour('rgb(255, 0, 0)'));

        for (const image of [
            'linear-gradient(rgb(255, 0, 0) 50%, rgb(0, 255, 0) 50%)',
            'linear-gradient(rgb(255, 0, 0) 60%, rgb(0, 255, 0) 40%)',
            'linear-gradient(rgb(255, 0, 0) 50%, rgb(0, 255, 0), rgb(0, 255, 0) 50%)',
            'linear-gradient(rgb(255, 0, 0) 0% 50%, rgb(0, 255, 0) 50% 100%)',
        ]) {
            expect([image, lowestContrast(BLACK, bar(image)).ratio]).toEqual([image, red]);
        }
    });

    it('measures the stops on each side of a hard stop', () => {
        // A button's gloss, a white highlight on its top half over the button's colour,
        // with the stop that starts its bottom half made dark: the text reads least there.
        const gloss = 'linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.3) 50%, rgba(0, 0, 0, 0.5) 50%, rgba(255, 255, 255, 0.2))';
        const lime = layersOver([{ backgroundImage: gloss, backgroundColor: 'rgb(164, 214, 94)' }]);
        const lowest = lowestContrast(parseColour('rgb(30, 61, 0)'), lime);

        expect(lowest.background).toEqual({ r: 82, g: 107, b: 47, a: 1 });
        expect(lowest.ratio).toBeCloseTo(2.03, 2);
    });

    it('measures between the soft stops of a gradient with a hard stop', () => {
        const ends = ['rgb(255, 0, 0)', 'rgb(0, 255, 0)'].map((stop) => contrastRatio(BLACK, parseColour(stop)));
        const lowest = lowestContrast(BLACK, bar('linear-gradient(rgb(255, 0, 0), rgb(0, 255, 0) 50%, rgb(255, 255, 255) 50%)'));

        expect(lowest.ratio).toBeLessThan(Math.min(...ends));
    });

    it('mixes every two stops when a position can\'t be placed without the element\'s size', () => {
        const ends = ['rgb(255, 0, 0)', 'rgb(0, 255, 0)'].map((stop) => contrastRatio(BLACK, parseColour(stop)));
        const lowest = lowestContrast(BLACK, bar('linear-gradient(rgb(255, 0, 0) 10px, rgb(0, 255, 0) 10px)'));

        expect(lowest.ratio).toBeLessThan(Math.min(...ends));
    });

    it('composites a translucent stop over the colour below it', () => {
        const lowest = lowestContrast(WHITE, bar('linear-gradient(rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.5))'));

        expect(lowest.ratio).toBeLessThan(contrastRatio(WHITE, parseColour('rgb(10, 36, 106)')));
        expect(lowest.background).toEqual({ r: 132.5, g: 145.5, b: 180.5, a: 1 });
    });

    it('mixes the stops premultiplied by their alpha, as browsers draw them', () => {
        // From transparent to white over a white page is white all along; mixed without
        // the alpha, the steps would be greys.
        const page = layersOver([{ backgroundImage: 'linear-gradient(rgba(0, 0, 0, 0), rgb(255, 255, 255))', backgroundColor: 'rgb(255, 255, 255)' }]);

        expect(lowestContrast(BLACK, page).ratio).toBeCloseTo(21, 5);
    });

    it('can\'t tell over a gradient it can\'t read', () => {
        expect(lowestContrast(WHITE, bar('linear-gradient(rgb(10, 36, 106), oklch(0.9 0.05 250))'))).toBeUndefined();
    });
});

describe('a pattern drawn behind the page', () => {
    const STARS = { content: '""', backgroundImage: 'radial-gradient(circle, rgb(255, 255, 255) 0px 1px, rgba(0, 0, 0, 0) 1.6px)' };

    // A page whose root draws stars on its ::before, as GeoCities does, with `above`
    // over the root at the point, from the top down; `inert` when a modal has made the
    // page under it inert.
    function layersOverPattern(above, { rootBefore = STARS, inert = false } = {}) {
        const root = { root: true };
        const styles = new Map([...above, root].map((element) => [element, {
            opacity: '1',
            backgroundColor: element === root ? 'rgb(246, 240, 255)' : 'rgba(0, 0, 0, 0)',
            backgroundImage: 'none',
            backgroundPosition: '0% 0%',
            ...element.style,
        }]));
        global.document = {
            documentElement: root,
            body: { querySelector: (selector) => (selector === ':scope > [inert]' && inert ? {} : null) },
            elementsFromPoint: () => [...above, root],
        };
        global.getComputedStyle = (element, pseudo) => {
            if (pseudo) {
                return element === root ? rootBefore : { content: 'none' };
            }
            return styles.get(element);
        };
        try {
            return layersAt([{ x: 0, y: 0 }])[0];
        } finally {
            delete global.document;
            delete global.getComputedStyle;
        }
    }

    it('ends the layers of a point that reaches it, and leaves the contrast there undecided', () => {
        const layers = layersOverPattern([{ style: {} }]);

        expect(layers.at(-1)).toEqual({ pattern: true });
        expect(onThePattern(layers)).toBe(true);
        expect(lowestContrast(BLACK, layers)).toBeUndefined();
    });

    it('is not reached through an opaque background', () => {
        const layers = layersOverPattern([{ style: { backgroundColor: 'rgb(246, 240, 255)' } }]);

        expect(onThePattern(layers)).toBe(false);
        expect(lowestContrast(BLACK, layers).ratio).toBeCloseTo(18.83, 2);
    });

    it('is reached through translucent layers', () => {
        const layers = layersOverPattern([{ style: { backgroundColor: 'rgba(246, 240, 255, 0.9)' } }, { style: {} }]);

        expect(onThePattern(layers)).toBe(true);
        expect(lowestContrast(BLACK, layers)).toBeUndefined();
    });

    it('takes the root\'s background under a modal\'s overlay, over the inert page', () => {
        const layers = layersOverPattern([{ style: { backgroundColor: 'rgba(0, 0, 0, 0.65)' } }], { inert: true });

        expect(onThePattern(layers)).toBe(false);
        expect(layers.at(-1).colour).toBe('rgb(246, 240, 255)');
    });

    it('is reached with nothing drawn above it, also while a modal is open', () => {
        expect(onThePattern(layersOverPattern([{ style: {} }], { inert: true }))).toBe(true);
    });

    it('is not there when the root draws nothing on its ::before', () => {
        expect(onThePattern(layersOverPattern([{ style: {} }], { rootBefore: { content: 'none', backgroundImage: 'none' } }))).toBe(false);
    });
});
