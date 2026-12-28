'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function mkdir(dir) {
  fs.mkdirSync(path.join(root, dir), { recursive: true });
}

function copy(src, dest) {
  fs.copyFileSync(path.join(root, 'node_modules', src), path.join(root, dest));
}

// Copies a file with each [from, to, count] of patches applied: every `from` replaced by
// `to`, after checking it appears exactly `count` times, so that a new version of the file
// fails the copy instead of going out unpatched.
function copyPatched(src, dest, patches) {
  let code = fs.readFileSync(path.join(root, 'node_modules', src), 'utf8');
  for (const [from, to, count] of patches) {
    const parts = code.split(from);
    if (parts.length - 1 !== count) {
      throw new Error(`${src}: expected ${count} of ${JSON.stringify(from)}, found ${parts.length - 1}`);
    }
    code = parts.join(to);
  }
  fs.writeFileSync(path.join(root, dest), code);
}

function copyDir(src, dest) {
  const srcPath = path.join(root, 'node_modules', src);
  const destPath = path.join(root, dest);
  fs.mkdirSync(destPath, { recursive: true });
  for (const entry of fs.readdirSync(srcPath, { withFileTypes: true })) {
    if (entry.isFile()) {
      fs.copyFileSync(path.join(srcPath, entry.name), path.join(destPath, entry.name));
    }
  }
}

mkdir('public/vendor/js');
mkdir('public/vendor/css');
mkdir('public/vendor/fonts');

// jQuery
copy('jquery/dist/jquery.js', 'public/vendor/js/jquery.js');

// jQuery UI (pre-built distribution)
copy('jquery-ui/dist/jquery-ui.js', 'public/vendor/js/jquery-ui.js');
copy('jquery-ui/dist/themes/base/jquery-ui.min.css', 'public/vendor/css/jquery-ui.min.css');

// jQuery UI Touch Punch, its last release, with the jQuery methods deprecated since
// jQuery 3 (.bind, .unbind, $.proxy) replaced by their equivalents
copyPatched('jquery-ui-touch-punch/jquery.ui.touch-punch.min.js', 'public/vendor/js/jquery.ui.touch-punch.min.js', [
  [
    'b.element.bind({touchstart:a.proxy(b,"_touchStart"),touchmove:a.proxy(b,"_touchMove"),touchend:a.proxy(b,"_touchEnd")})',
    'b._touchHandlers={touchstart:b._touchStart.bind(b),touchmove:b._touchMove.bind(b),touchend:b._touchEnd.bind(b)},b.element.on(b._touchHandlers)',
    1,
  ],
  [
    'b.element.unbind({touchstart:a.proxy(b,"_touchStart"),touchmove:a.proxy(b,"_touchMove"),touchend:a.proxy(b,"_touchEnd")})',
    'b.element.off(b._touchHandlers)',
    1,
  ],
]);

// jQuery Modal. Its open(), the one part that uses event shorthands deprecated since
// jQuery 3.3, is replaced by public/js/jquery.modal.override.js.
copy('jquery-modal/jquery.modal.min.js', 'public/vendor/js/jquery.modal.min.js');
copy('jquery-modal/jquery.modal.min.css', 'public/vendor/css/jquery.modal.min.css');

// AnyPicker, its last release, with the event shorthands deprecated since jQuery 3.3
// replaced by .on
copyPatched('anypicker/dist/anypicker.min.js', 'public/vendor/js/anypicker.min.js', [
  ['.click(function(', '.on("click",function(', 3],
  ['.resize(function(', '.on("resize",function(', 1],
]);
copy('anypicker/dist/anypicker.min.css', 'public/vendor/css/anypicker.min.css');
copy('anypicker/dist/anypicker-ios.css', 'public/vendor/css/anypicker-ios.css');

// InputMask
copy('inputmask/dist/jquery.inputmask.js', 'public/vendor/js/jquery.inputmask.js');

// SheetJS
copy('xlsx/dist/xlsx.full.min.js', 'public/vendor/js/xlsx.full.min.js');

// Roboto via Fontsource — CSS files alongside their files/ directory
mkdir('public/vendor/fonts/roboto');
for (const weight of ['300', '400', '500', '700']) {
  copy(`@fontsource/roboto/${weight}.css`, `public/vendor/fonts/roboto/${weight}.css`);
}
copyDir('@fontsource/roboto/files', 'public/vendor/fonts/roboto/files');

// Font Awesome 6 Free — CSS + webfonts (served locally, no CDN kit)
mkdir('public/vendor/webfonts');
copy('@fortawesome/fontawesome-free/css/all.min.css', 'public/vendor/css/fontawesome-all.min.css');
copyDir('@fortawesome/fontawesome-free/webfonts', 'public/vendor/webfonts');

console.log('vendor assets copied to public/vendor/');
