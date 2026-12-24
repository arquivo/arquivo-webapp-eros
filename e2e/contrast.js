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
 * Runs in the page. What is drawn at a point, from the top down to the first opaque
 * background colour: each element's background colour and the file name of its
 * background image, if it has one.
 */
function layersAt({ x, y }) {
    const layers = [];
    for (const element of document.elementsFromPoint(x, y)) {
        const style = getComputedStyle(element);
        if (style.opacity === '0') {
            continue;
        }
        const image = /url\(["']?[^"')]*?([^/"')]+)["']?\)/.exec(style.backgroundImage);
        layers.push({ colour: style.backgroundColor, image: image?.[1] });
        if (/^rgb\(/.test(style.backgroundColor)) {
            break;
        }
    }
    return layers;
}

/**
 * The opaque colour the layers make, or undefined if a background image is drawn
 * there. `images` gives the colour of a background image (a fill no token sets), or
 * null for one that is never drawn under what is measured.
 */
function backdrop(layers, images = {}) {
    const colours = [];
    for (const { colour, image } of layers) {
        if (image && images[image] === undefined) {
            return undefined;
        }
        if (image && images[image] !== null) {
            colours.push(parseColour(images[image]));
            break;
        }
        colours.push(parseColour(colour));
    }
    return flatten(colours);
}

module.exports = { parseColour, contrastRatio, hex, layersAt, backdrop };
