/**
 * Copyright © DMLab. All rights reserved.
 * Licensed under the Open Software License version 3.0 (OSL-3.0). See LICENSE.
 *
 * Loads the Hyvä inline script: evaluates its single `<script>` body with `vm` in this realm against a fake
 * `window` and an `Alpine.data` stub, then fires the captured `alpine:init` listener.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILE = path.resolve(__dirname, '../../view/frontend/templates/hyva/js/instant-search.phtml');

/**
 * @param {Object<string,*>} globals extra properties of the fake `window`
 * @return {{lib: Object, componentFactory: Function, window: Object}}
 */
function load(globals = {}) {
    const source = fs.readFileSync(FILE, 'utf8');
    const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)];

    assert.equal(scripts.length, 1, 'exactly one <script> block');
    assert.equal(source.split('<script').length, 2, 'no other <script> tag');
    assert.equal(scripts[0][1].includes('<?'), false, 'no PHP inside the script');
    assert.match(source, /<\/script>\s*<\?php if \(isset\(\$hyvaCsp\)\) \{ \$hyvaCsp->registerInlineScript\(\); \} \?>\s*$/,
        'CSP registration right after the script');

    const listeners = [];
    const registered = {};
    const window = {
        ...globals,
        addEventListener: (type, listener, options) => listeners.push({ type, listener, options })
    };
    const Alpine = { data: (name, factory) => { registered[name] = factory; } };

    vm.runInThisContext(`(function (window, Alpine) {${scripts[0][1]}\n})`, { filename: FILE })(window, Alpine);

    assert.equal(listeners.length, 1, 'one alpine:init listener');
    assert.equal(listeners[0].type, 'alpine:init');
    assert.deepEqual(listeners[0].options, { once: true });
    listeners[0].listener();

    return {
        lib: window.dmlabTypesenseInstantSearch,
        componentFactory: registered.dmlabTypesenseInstantSearch,
        window
    };
}

module.exports = { load };
