'use strict';

// '<', '>' and '&', which could end the <script> element or open a comment in it, and the line
// and paragraph separators, which JavaScript before ES2019 rejects in strings
const UNSAFE_IN_SCRIPT = /[<>&\u2028\u2029]/g;

/**
 * A value as JSON to write unescaped inside a <script type="application/json"> element.
 * '<', '>', '&' and the line and paragraph separators become \u escapes, so text from
 * outside (such as an archived URL holding '</script>') can't end the element early,
 * and JSON.parse reads back the same value.
 *
 * @param {*} value - Any value JSON.stringify accepts
 * @returns {string} The JSON text
 */
module.exports = function scriptJson(value) {
    return JSON.stringify(value).replace(UNSAFE_IN_SCRIPT,
        (character) => String.raw`\u` + character.codePointAt(0).toString(16).padStart(4, '0'));
};
