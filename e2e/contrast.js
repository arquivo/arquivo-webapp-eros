'use strict';

// WCAG 2.1 contrast ratios of the colours the browser computes, for the specs that
// decide what axe leaves undecided (e2e/webapp/accessibility).

// A computed colour, `rgb(r, g, b)` or `rgba(r, g, b, a)`, or `#rrggbb`, as { r, g, b, a }.
function parseColour(value) {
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
 * background colour: each element's background colour, and the file name and position
 * of its background image, if it has one.
 */
function layersAt(points) {
    return points.map(({ x, y }) => {
        const layers = [];
        for (const element of document.elementsFromPoint(x, y)) {
            const style = getComputedStyle(element);
            if (style.opacity === '0') {
                continue;
            }
            const image = /url\(["']?[^"')]*?([^/"')]+)["']?\)/.exec(style.backgroundImage);
            layers.push({ colour: style.backgroundColor, image: image?.[1], position: style.backgroundPosition });
            if (/^rgb\(/.test(style.backgroundColor)) {
                break;
            }
        }
        return layers;
    });
}

// Background images, by the colour they draw under the text and outlines the specs
// measure, or null where they draw nothing there and the element's own background
// colour shows:
// - the date slider's boxes are calendar.svg, a sprite no token sets, chosen by
//   background-position: the box filled with `#1C73BA` (centred), only its frame while
//   hovered (`0px -124px`) and filled with `#184171` while pressed (`0px 0.5px`);
// - the search field's magnifier.svg is an icon at its left end, beside its text and
//   away from its outline.
const BACKGROUND_IMAGES = {
    'calendar.svg': { '50% 50%': '#1c73ba', '0px -124px': null, '0px 0.5px': '#184171' },
    'magnifier.svg': null,
};

// The colour a layer's background image draws (see BACKGROUND_IMAGES): a colour, null
// for none, or undefined if unknown.
function imageColour({ image, position }) {
    const known = BACKGROUND_IMAGES[image];
    return known !== null && typeof known === 'object' ? known[position] : known;
}

/**
 * The opaque colour the layers make, or undefined if they can't tell: no layers (the
 * point is off screen) or a background image that BACKGROUND_IMAGES doesn't name.
 */
function backdrop(layers) {
    if (layers.length === 0) {
        return undefined;
    }
    const colours = [];
    for (const layer of layers) {
        const drawn = layer.image ? imageColour(layer) : null;
        if (drawn === undefined) {
            return undefined;
        }
        if (drawn !== null) {
            colours.push(parseColour(drawn));
            break;
        }
        colours.push(parseColour(layer.colour));
    }
    return flatten(colours);
}

module.exports = { parseColour, contrastRatio, hex, layersAt, backdrop };
