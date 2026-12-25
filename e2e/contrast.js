'use strict';

// WCAG 2.1 contrast ratios of the colours the browser computes, for the specs that
// decide what axe leaves undecided (e2e/webapp/accessibility).

// A computed colour, `rgb(r, g, b)`, `rgba(r, g, b, a)`, `color(srgb r g b / a)` (Firefox's
// placeholders) or `#rrggbb`, as { r, g, b, a }.
function parseColour(value) {
    const srgb = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(value.trim());
    if (srgb) {
        const [r, g, b] = srgb.slice(1, 4).map((channel) => Number(channel) * 255);
        return { r, g, b, a: srgb[4] === undefined ? 1 : Number(srgb[4]) };
    }
    const hexMatch = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value.trim());
    if (hexMatch) {
        const [r, g, b] = hexMatch.slice(1).map((pair) => Number.parseInt(pair, 16));
        return { r, g, b, a: 1 };
    }
    const match = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(value.trim());
    if (!match) {
        throw new Error(`Not a computed colour: ${value}`);
    }
    const [r, g, b] = match.slice(1, 4).map(Number);
    return { r, g, b, a: match[4] === undefined ? 1 : Number(match[4]) };
}

// A colour drawn over an opaque one.
function composite(top, bottom) {
    const mix = (channel) => top[channel] * top.a + bottom[channel] * (1 - top.a);
    return { r: mix('r'), g: mix('g'), b: mix('b'), a: 1 };
}

// Layers from the top down, composited over white (axe's canvas) below the last one.
function flatten(layers) {
    return layers.reduceRight((below, layer) => composite(layer, below), { r: 255, g: 255, b: 255, a: 1 });
}

function luminance({ r, g, b }) {
    const linear = (channel) => {
        const c = channel / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

// The contrast ratio of a colour (translucent or not) drawn on an opaque background.
function contrastRatio(foreground, background) {
    const [lighter, darker] = [luminance(composite(foreground, background)), luminance(background)]
        .sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
}

const hex = ({ r, g, b }) => `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

/**
 * Runs in the page. What is drawn at each point, from the top down to the first opaque
 * background colour: each element's background colour, the file name and position of
 * its background image, if it has one, and the colour stops of its gradients, if it has
 * any. A ::before drawn through a mask image, behind the element's content (the date
 * slider's boxes), comes before the element's own background, with its colour and the
 * file name and position of the mask. A pattern a theme draws behind the page, on the
 * root's ::before (GeoCities' stars, docs/themes.md), is drawn above the root's
 * background and below everything else: a point that reaches it, through translucent
 * layers or none, ends with { pattern: true } instead of the root's background. The
 * one exception is a modal's overlay: a modal makes the page under it inert (the
 * children of <body> but the modal's own), which puts that page out of
 * elementsFromPoint's reach, so there the root's background stands for the page under
 * the overlay, as in every theme.
 */
function layersAt(points) {
    const FILE = /url\(["']?[^"')]*?([^/"')]+)["']?\)/;
    const COLOUR = /rgba?\([^)]*\)|color\(srgb [^)]*\)/g;
    // The arguments of a function's text, split at the commas outside brackets.
    const args = (text) => {
        const found = [''];
        let depth = 0;
        for (const character of text) {
            depth += { '(': 1, ')': -1 }[character] ?? 0;
            if (character === ',' && depth === 0) {
                found.push('');
            } else {
                found[found.length - 1] += character;
            }
        }
        return found;
    };
    // The colour stops of a background image that is one gradient, as browsers compute
    // it, mixed in sRGB: each colour (rgb(), rgba(), color(srgb …)) with its position,
    // { colour, at }. `at` is a percentage, undefined for a stop with no position, or
    // null for a position that isn't a percentage (a length, calc()); a stop with two
    // positions is two stops. Undefined for no gradient. null when it can't be read that
    // way: several images, a gradient mixed in another colour space (`in oklab`), or a
    // colour written otherwise (oklch(), lab(), color(display-p3 …)).
    const stops = (image) => {
        const gradients = image.match(/gradient\(/g)?.length ?? 0;
        if (gradients === 0) {
            return undefined;
        }
        const colours = image.match(COLOUR) ?? [];
        const rest = colours.reduce((left, colour) => left.replace(colour, ''), image);
        const functions = [...rest.matchAll(/([a-z-]+)\(/g)].map((match) => match[1]);
        const known = /^((repeating-)?(linear|radial|conic)-gradient|calc|min|max|clamp)$/;
        const interpolation = /^[a-z-]*gradient\(([^,]*)/.exec(image)?.[1] ?? '';
        if (gradients > 1 || colours.length === 0 || !functions.every((name) => known.test(name))
            || /(^|\s)in\s/.test(interpolation)) {
            return null;
        }
        // The arguments with no colour are the direction or shape, and the
        // interpolation hints, which only move the mix between two stops.
        return args(/^[a-z-]*gradient\((.*)\)$/s.exec(image.trim())[1]).flatMap((argument) => {
            const colour = argument.match(COLOUR)?.[0];
            if (!colour) {
                return [];
            }
            const positions = argument.replace(colour, '').trim();
            if (positions.includes('(')) {
                return [{ colour, at: null }];
            }
            const at = positions.split(/\s+/).filter(Boolean)
                .map((position) => (/^-?[\d.]+%$/.test(position) ? Number.parseFloat(position) : null));
            return (at.length > 0 ? at : [undefined]).map((position) => ({ colour, at: position }));
        });
    };
    const root = document.documentElement;
    const rootBefore = root && getComputedStyle(root, '::before');
    const pattern = Boolean(rootBefore) && rootBefore.content !== 'none' && rootBefore.backgroundImage !== 'none';
    const underModal = Boolean(document.body?.querySelector(':scope > [inert]'));
    const drawsNothing = ({ colour, image, mask, gradient }) => !image && !mask && !gradient && /^rgba\(.*, 0\)$/.test(colour);
    return points.map(({ x, y }) => {
        const layers = [];
        for (const element of document.elementsFromPoint(x, y)) {
            if (element === root && pattern && !(underModal && !layers.every(drawsNothing))) {
                layers.push({ pattern: true });
                break;
            }
            const style = getComputedStyle(element);
            if (style.opacity === '0') {
                continue;
            }
            const before = getComputedStyle(element, '::before');
            const mask = FILE.exec(before.maskImage || before.webkitMaskImage || '');
            if (before.content !== 'none' && mask) {
                layers.push({ colour: before.backgroundColor, mask: mask[1], position: before.maskPosition || before.webkitMaskPosition });
            }
            const image = FILE.exec(style.backgroundImage);
            layers.push({
                colour: style.backgroundColor,
                image: image?.[1],
                position: style.backgroundPosition,
                gradient: stops(style.backgroundImage),
            });
            if (/^rgb\(/.test(style.backgroundColor)) {
                break;
            }
        }
        return layers;
    });
}

// Background images that draw nothing under the text and outlines the specs measure,
// so that the element's own background colour shows: the search field's magnifier
// (magnifier-mobile.svg in the dark theme) is an icon at its left end, beside its text
// and away from its outline.
const BACKGROUND_IMAGES = new Set(['magnifier.svg', 'magnifier-mobile.svg']);

// Mask images, by whether they let the ::before's colour show under the text and
// outlines, for each mask position: the date slider's boxes are calendar.svg, a sprite
// that shows the full box (centred) and while pressed (`0px 0.5px`), and only its frame
// while hovered (`0px -124px`).
const MASKS = {
    'calendar.svg': { '50% 50%': true, '0px -124px': false, '0px 0.5px': true },
};

// The colour a layer draws: a colour, null for none, or undefined if unknown (a
// background image not in BACKGROUND_IMAGES, a mask or position not in MASKS).
function layerColour({ colour, image, mask, position }) {
    if (mask) {
        const shown = MASKS[mask]?.[position];
        return shown === undefined ? undefined : (shown ? colour : null);
    }
    if (image) {
        return BACKGROUND_IMAGES.has(image) ? colour : undefined;
    }
    return colour;
}

// Whether the layers reach the pattern a theme draws behind the page, where nothing
// with a contrast to keep may be drawn.
const onThePattern = (layers) => layers.some((layer) => layer.pattern);

// Between two stops at different places a gradient goes through other colours, and a
// colour between two light ones can be darker than both: it is measured at this many
// steps between them. Two stops at the same place are a hard stop: the gradient goes
// from one colour to the other at once, and draws nothing between them.
const GRADIENT_STEPS = 8;

// Where each stop is drawn along the gradient, in percent, as browsers place them: a
// first and last stop with no position at 0% and 100%, a position before an earlier
// one at that one, and the other stops with no position spread evenly between their
// neighbours. Undefined if a position isn't a percentage, which only the element's size
// would place.
function placed(stops) {
    if (stops.some(({ at }) => at === null)) {
        return undefined;
    }
    const at = stops.map((stop) => stop.at);
    at[0] ??= 0;
    at[at.length - 1] ??= 100;
    let furthest = at[0];
    for (const [index, position] of at.entries()) {
        if (position !== undefined) {
            furthest = Math.max(furthest, position);
            at[index] = furthest;
        }
    }
    for (let index = 1; index < at.length; index += 1) {
        if (at[index] === undefined) {
            const next = at.findIndex((position, later) => later > index && position !== undefined);
            const step = (at[next] - at[index - 1]) / (next - index + 1);
            for (let between = index; between < next; between += 1) {
                at[between] = at[index - 1] + step * (between - index + 1);
            }
        }
    }
    return at;
}

// A colour on the way from one stop to the next, as browsers mix them: premultiplied by
// their alpha, in sRGB.
function mix(from, to, t) {
    const a = from.a + (to.a - from.a) * t;
    if (a === 0) {
        return { r: 0, g: 0, b: 0, a: 0 };
    }
    const channel = (c) => (from[c] * from.a + (to[c] * to.a - from[c] * from.a) * t) / a;
    return { r: channel('r'), g: channel('g'), b: channel('b'), a };
}

// The colours a gradient goes through: each of its stops, and the steps between two
// stops that aren't a hard stop. Where a stop can't be placed, every two stops are mixed.
function gradientColours(stops) {
    const colours = stops.map(({ colour }) => parseColour(colour));
    const at = placed(stops);
    return colours.flatMap((colour, index) => (index === 0 || (at && at[index] === at[index - 1])
        ? [colour]
        : Array.from({ length: GRADIENT_STEPS }, (_, step) => mix(colours[index - 1], colour, (step + 1) / GRADIENT_STEPS))));
}

/**
 * The opaque colours the layers make: one, or, under a gradient, one for each colour it
 * goes through, since the point measured may be anywhere along it. Undefined if they
 * can't tell: no layers (the point is off screen), an image or mask that
 * BACKGROUND_IMAGES or MASKS doesn't know, a gradient layersAt can't read, or a theme's
 * pattern (onThePattern).
 */
function backdrops(layers) {
    if (layers.length === 0 || onThePattern(layers)) {
        return undefined;
    }
    // Each list of colours, from the top down, that the layers can draw.
    let stacks = [[]];
    for (const layer of layers) {
        const drawn = layerColour(layer);
        if (drawn === undefined || layer.gradient === null) {
            return undefined;
        }
        if (layer.gradient) {
            const colours = gradientColours(layer.gradient);
            stacks = stacks.flatMap((stack) => colours.map((colour) => [...stack, colour]));
        }
        if (drawn !== null) {
            stacks = stacks.map((stack) => [...stack, parseColour(drawn)]);
        }
    }
    return stacks.map(flatten);
}

/**
 * The lowest contrast of a colour drawn over the layers, and the background it has
 * there, as { ratio, background }: under a gradient, where it reads least. Undefined if
 * backdrops(layers) can't tell what is drawn.
 */
function lowestContrast(foreground, layers) {
    const backgrounds = backdrops(layers);
    if (!backgrounds) {
        return undefined;
    }
    return backgrounds
        .map((background) => ({ ratio: contrastRatio(foreground, background), background }))
        .reduce((lowest, candidate) => (candidate.ratio < lowest.ratio ? candidate : lowest));
}

module.exports = { parseColour, contrastRatio, hex, layersAt, lowestContrast, onThePattern };
