/**
 * Copyright © DMLab. All rights reserved.
 * Licensed under the Open Software License version 3.0 (OSL-3.0). See LICENSE.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const hyva = require('./hyva');

const ENDPOINT = 'https://magento.loc/dmlab_typesense/ajax/search/';
const proxyConfig = { mode: 'proxy', minQueryLength: 3, debounceMs: 100, endpoint: ENDPOINT };
const directConfig = {
    ...proxyConfig,
    mode: 'direct',
    host: 'typesense.loc',
    apiKey: 'key',
    collection: 'alias_1_public',
    queryBy: 'name,sku',
    baseUrl: 'https://magento.loc/',
    productUrlSuffix: '.html',
    priceFormat: { pattern: '$%s', precision: 2, requiredPrecision: 2, decimalSymbol: '.', groupSymbol: ',' },
    displayFields: { title: true, sku: true, price: true, image: false }
};
const proxyItems = [
    { title: 'Joust Bag', sku: 'MB01', price: '$34.00', url: 'https://magento.loc/joust-bag.html' },
    { title: 'MB02', sku: 'MB02', price: '$45.00', url: 'https://magento.loc/strive.html' },
    { title: 'No Url' }
];
const directHits = [
    { document: { name: 'Joust Bag', sku: 'MB01', price: 34, url_key: 'joust-bag' } },
    { document: { sku: 'MB02', price: 45, url_key: 'strive' } },
    { document: { name: 'No Url' } }
];
const dataset = {
    minSearchLength: '2',
    labelSuggestions: 'Search suggestions',
    labelCount: '%1 suggestions',
    labelNone: 'No suggestions',
    labelMinLength: 'Minimum Search query length is 2'
};

/** Resolve pending promise chains (setImmediate is not mocked). */
async function flush() {
    for (let i = 0; i < 10; i++) {
        await new Promise((resolve) => setImmediate(resolve));
    }
}

function json(body, ok = true) {
    return { ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) };
}

/**
 * @param {*} config parsed config, a raw string, or undefined for no config element
 * @param {Function} respond (url, call) → Promise of a response; default never settles until aborted
 */
function setup(config, respond) {
    const calls = [];
    const assigned = [];
    const submitted = [];
    const input = {
        value: '',
        validity: null,
        reported: 0,
        focused: 0,
        selected: 0,
        setCustomValidity(message) { this.validity = message; },
        reportValidity() { this.reported++; },
        focus() { this.focused++; },
        select() { this.selected++; }
    };
    const element = config === undefined ? null
        : { textContent: typeof config === 'string' ? config : JSON.stringify(config) };
    const fetch = (url, options) => {
        const call = { url, signal: options.signal };

        calls.push(call);

        return new Promise((resolve, reject) => {
            options.signal.addEventListener('abort', () => reject(new Error('aborted')));
            if (respond) {
                respond(url, call).then(resolve, reject);
            }
        });
    };
    const { componentFactory } = hyva.load({
        document: { getElementById: (id) => (id === 'dmlab-typesense-instant-search-config' ? element : null) },
        fetch,
        location: { assign: (url) => assigned.push(url) }
    });
    const c = componentFactory();

    c.$el = { dataset };
    c.$refs = { searchInput: input, form: { submit: () => submitted.push(input.value) } };
    c.init();

    const type = async (value, wait = 100) => {
        input.value = value;
        c.onInput();
        test.mock.timers.tick(wait);
        await flush();
    };
    const key = (name) => {
        const event = {
            key: name,
            prevented: false,
            stopped: false,
            preventDefault() { this.prevented = true; },
            stopPropagation() { this.stopped = true; }
        };

        c.onKeydown(event);

        return event;
    };
    const row = (index) => ({ currentTarget: { dataset: { index: String(index) } } });

    return { c, input, calls, assigned, submitted, type, key, row };
}

test.beforeEach(() => test.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000000 }));
test.afterEach(() => test.mock.timers.reset());

test('absent or invalid config: instant disabled, plain submit only', async () => {
    for (const config of [undefined, '', '{not json', { mode: 'proxy' }]) {
        const s = setup(config);

        assert.equal(s.c.minSearchLength, 2);
        assert.equal(s.c.labels.suggestions, 'Search suggestions');
        await s.type('jacket', 1000);
        assert.equal(s.calls.length, 0);
        assert.equal(s.c.open, false);
        s.c.onSubmit();
        assert.deepEqual(s.submitted, ['jacket']);
    }
});

test('debounce and min length from the config', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    assert.equal(s.c.minSearchLength, 2, 'submit keeps the catalog minimum');
    s.input.value = 'ja';
    s.c.onInput();
    s.input.value = 'jac';
    s.c.onInput();
    test.mock.timers.tick(99);
    await flush();
    assert.equal(s.calls.length, 0);
    test.mock.timers.tick(1);
    await flush();
    assert.equal(s.calls.length, 1);
    assert.equal(s.calls[0].url, ENDPOINT + '?q=jac');
    assert.equal(s.c.open, true);

    await s.type('ja');
    assert.equal(s.calls.length, 1);
    assert.equal(s.c.open, false);
    assert.deepEqual(s.c.items, []);
    assert.equal(s.c.status, '');
});

test('below min length aborts the in-flight request', async () => {
    const s = setup(proxyConfig);

    await s.type('jack');
    assert.equal(s.calls[0].signal.aborted, false);
    await s.type('j');
    assert.equal(s.calls[0].signal.aborted, true);
    assert.equal(s.c.open, false);
});

test('proxy and direct render identical items', async () => {
    const proxy = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));
    const direct = setup(directConfig, () => Promise.resolve(json({ hits: directHits })));

    await proxy.type('jack');
    await direct.type('jack');

    assert.match(direct.calls[0].url, /^https:\/\/typesense\.loc\/collections\/alias_1_public\/documents\/search\?q=jack&/);
    assert.deepEqual(direct.c.items, proxy.c.items);
    assert.deepEqual(JSON.parse(JSON.stringify(proxy.c.items)), [
        {
            id: 'qs-option-0', index: 0, url: 'https://magento.loc/joust-bag.html', name: 'Joust Bag',
            nameClass: '', image: '', sku: 'MB01', price: '$34.00', ariaSelected: 'false', rowClass: ''
        },
        {
            id: 'qs-option-1', index: 1, url: 'https://magento.loc/strive.html', name: 'MB02',
            nameClass: '', image: '', sku: 'MB02', price: '$45.00', ariaSelected: 'false', rowClass: ''
        },
        {
            id: 'qs-option-2', index: 2, url: '', name: 'No Url',
            nameClass: '', image: '', sku: '', price: '', ariaSelected: 'false', rowClass: ''
        }
    ]);
    assert.equal(proxy.c.open, true);
    assert.equal(proxy.c.activeIndex, -1);
    assert.equal(proxy.c.activeDescendant, null);
    assert.equal(proxy.c.status, '3 suggestions');
});

test('a row without a title shows the sku or term in a visually hidden name', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: [{ sku: 'MB02' }, { price: '$1.00' }] })));

    await s.type('jack');
    assert.deepEqual(s.c.items.map((item) => [item.name, item.nameClass]), [['MB02', 'sr-only'], ['jack', 'sr-only']]);
});

test('superseded response is ignored', async () => {
    const pending = [];
    const s = setup(proxyConfig, () => new Promise((resolve) => pending.push(resolve)));

    await s.type('jack');
    await s.type('jacket');
    assert.equal(s.calls.length, 2);
    assert.equal(s.calls[0].signal.aborted, true);
    pending[1](json({ items: proxyItems.slice(0, 1) }));
    await flush();
    assert.equal(s.c.items.length, 1);

    s.input.value = 'changed';
    s.c.search('jacket');
    await flush();
    pending[2](json({ items: proxyItems }));
    await flush();
    assert.equal(s.c.items.length, 1, 'term changed while in flight');
});

test('superseded direct request stays in direct mode', async () => {
    const pending = [];
    const s = setup(directConfig, () => new Promise((resolve) => pending.push(resolve)));

    await s.type('jack');
    await s.type('jacket');
    await s.type('j');
    await s.type('jackets');
    assert.equal(s.calls.length, 3);
    assert.ok(s.calls.every((call) => call.url.startsWith('https://typesense.loc/')), 'no proxy fallback');
    assert.ok(s.calls.slice(0, 2).every((call) => call.signal.aborted));
});

test('direct and proxy both failing hides without looping', async () => {
    const s = setup(directConfig, () => Promise.resolve(json({}, false)));

    await s.type('jack');
    assert.equal(s.calls.length, 2);
    assert.equal(s.calls[1].url, ENDPOINT + '?q=jack');
    assert.equal(s.c.open, false);
});

test('direct failure switches to the proxy and retries the term', async () => {
    const s = setup(directConfig, (url) => (url.startsWith('https://typesense.loc/')
        ? Promise.resolve(json({}, false))
        : Promise.resolve(json({ items: proxyItems }))));

    await s.type('jack');
    assert.equal(s.calls.length, 2);
    assert.equal(s.calls[1].url, ENDPOINT + '?q=jack');
    assert.equal(s.c.items.length, 3);

    await s.type('bag');
    assert.equal(s.calls.length, 3);
    assert.equal(s.calls[2].url, ENDPOINT + '?q=bag', 'stays on the proxy');
});

test('proxy unavailable pauses requests for 30 s', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ unavailable: true })));

    await s.type('jack');
    assert.equal(s.calls.length, 1);
    assert.equal(s.c.open, false);

    await s.type('jacket');
    assert.equal(s.calls.length, 1, 'paused');

    test.mock.timers.tick(30000);
    await s.type('jackets');
    assert.equal(s.calls.length, 2);
});

test('other proxy failures hide the dropdown silently', async () => {
    let fail = false;
    const s = setup(proxyConfig, () => (fail ? Promise.reject(new Error('net')) : Promise.resolve(json({ items: proxyItems }))));

    await s.type('jack');
    assert.equal(s.c.open, true);
    fail = true;
    await s.type('jacke');
    assert.equal(s.c.open, false);
    assert.equal(s.c.status, '');
    assert.equal(s.calls.length, 2);
});

test('timeout aborts the request after 2000 ms', async () => {
    const s = setup(directConfig, (url) => (url.startsWith('https://typesense.loc/')
        ? new Promise(() => {})
        : Promise.resolve(json({ items: proxyItems }))));

    await s.type('jack');
    assert.equal(s.calls.length, 1);
    test.mock.timers.tick(1999);
    await flush();
    assert.equal(s.calls[0].signal.aborted, false);
    test.mock.timers.tick(1);
    await flush();
    assert.equal(s.calls[0].signal.aborted, true);
    assert.equal(s.calls.length, 2, 'direct timeout retries on the proxy');
    assert.equal(s.c.items.length, 3);
});

test('keyboard navigation wraps in both directions and fills the input', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    await s.type('jack');

    const expectActive = (index, value) => {
        assert.equal(s.c.activeIndex, index);
        assert.equal(s.c.activeDescendant, 'qs-option-' + index);
        assert.equal(s.c.selectionSource, 'keyboard');
        assert.equal(s.input.value, value);
        s.c.items.forEach((item, i) => {
            assert.equal(item.ariaSelected, i === index ? 'true' : 'false');
            assert.equal(item.rowClass, i === index ? 'bg-gray-100' : '');
        });
    };

    assert.equal(s.key('ArrowDown').prevented, true);
    expectActive(0, 'Joust Bag');
    s.key('ArrowDown');
    expectActive(1, 'MB02');
    s.key('ArrowDown');
    expectActive(2, 'No Url');
    s.key('ArrowDown');
    expectActive(0, 'Joust Bag');
    s.key('ArrowUp');
    expectActive(2, 'No Url');
    s.key('ArrowUp');
    expectActive(1, 'MB02');
    s.key('Home');
    expectActive(0, 'Joust Bag');
    s.key('End');
    expectActive(2, 'No Url');

    s.c.onRowLeave();
    s.key('ArrowUp');
    expectActive(2, 'No Url');
    s.c.onRowLeave();
    s.key('ArrowDown');
    expectActive(0, 'Joust Bag');
});

test('navigation keys do nothing while closed; other keys pass through', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    assert.equal(s.key('ArrowDown').prevented, false);
    assert.equal(s.c.activeIndex, -1);
    await s.type('jack');
    assert.equal(s.key('a').prevented, false);
    assert.equal(s.key('Enter').prevented, false);
    assert.equal(s.c.activeIndex, -1);
});

test('Escape stops propagation only when open', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    await s.type('jack');
    s.key('ArrowDown');
    const first = s.key('Escape');

    assert.equal(first.stopped, true);
    assert.equal(s.c.open, false);
    assert.equal(s.c.activeDescendant, null);
    assert.equal(s.c.status, '');
    assert.equal(s.key('Escape').stopped, false);
});

test('Escape cancels a pending keystroke and request', async () => {
    const pending = [];
    const s = setup(proxyConfig, () => new Promise((resolve) => pending.push(resolve)));

    await s.type('jack');
    s.key('Escape');
    assert.equal(s.calls[0].signal.aborted, true);
    pending[0](json({ items: proxyItems }));
    await flush();
    assert.equal(s.c.open, false, 'late response does not reopen');

    s.input.value = 'jacket';
    s.c.onInput();
    s.key('Escape');
    test.mock.timers.tick(100);
    await flush();
    assert.equal(s.calls.length, 1, 'debounced search cancelled');
});

test('submit navigates on a keyboard choice', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    await s.type('jack');
    s.key('ArrowDown');
    s.c.onSubmit();
    assert.deepEqual(s.assigned, ['https://magento.loc/joust-bag.html']);
    assert.deepEqual(s.submitted, []);
});

test('typing clears the previous selection before new results arrive', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    await s.type('jack');
    s.key('ArrowDown');
    s.c.onRowEnter(s.row(1));
    s.input.value = 'pants';
    s.c.onInput();
    assert.equal(s.c.activeIndex, -1);
    assert.equal(s.c.selectionSource, null);
    assert.equal(s.c.activeDescendant, null);
    s.c.onSubmit();
    assert.deepEqual(s.assigned, []);
    assert.deepEqual(s.submitted, ['pants']);
});

test('submit navigates on a hovered pointer choice', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    await s.type('jack');
    s.c.onRowEnter(s.row(1));
    assert.equal(s.c.selectionSource, 'pointer');
    assert.equal(s.c.activeDescendant, 'qs-option-1');
    assert.equal(s.c.items[1].ariaSelected, 'true');
    s.c.onSubmit();
    assert.deepEqual(s.assigned, ['https://magento.loc/strive.html']);
});

test('submit without a navigable choice opens the results page', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    await s.type('jack');
    s.c.onSubmit();
    s.c.onRowEnter(s.row(0));
    s.c.onRowLeave();
    assert.equal(s.c.activeIndex, -1);
    assert.equal(s.c.selectionSource, null);
    s.c.onSubmit();
    s.key('End');
    s.c.onSubmit();

    assert.deepEqual(s.assigned, []);
    assert.deepEqual(s.submitted, ['jack', 'jack', 'No Url']);
    assert.equal(s.input.validity, '');
});

test('too-short submit sets the custom validity', async () => {
    const s = setup(proxyConfig);

    s.input.value = 'j';
    s.c.onSubmit();
    assert.equal(s.input.validity, 'Minimum Search query length is 2');
    assert.equal(s.input.reported, 1);
    assert.deepEqual(s.submitted, []);

    s.input.value = 'ja';
    s.c.onSubmit();
    assert.deepEqual(s.submitted, ['ja'], 'below the suggestion minimum still submits');

    s.input.value = 'jac';
    s.c.onInput();
    assert.equal(s.input.validity, '');
});

test('row click opens the URL or submits without one', async () => {
    const s = setup(proxyConfig, () => Promise.resolve(json({ items: proxyItems })));

    await s.type('jack');
    s.c.onRowClick(s.row(0));
    assert.deepEqual(s.assigned, ['https://magento.loc/joust-bag.html']);
    s.c.onRowEnter(s.row(2));
    s.c.onRowClick(s.row(2));
    assert.deepEqual(s.submitted, ['jack']);
});

test('status texts', async () => {
    let items = proxyItems;
    const s = setup(proxyConfig, () => Promise.resolve(json({ items })));

    await s.type('jack');
    assert.equal(s.c.status, '3 suggestions');
    items = [];
    await s.type('zzz');
    assert.equal(s.c.open, false);
    assert.equal(s.c.status, 'No suggestions');
    await s.type('z');
    assert.equal(s.c.status, '');
});

test('focusAfterOpen focuses and selects the input', () => {
    const s = setup(proxyConfig);

    s.c.focusAfterOpen();
    assert.equal(s.input.focused, 1);
    assert.equal(s.input.selected, 1);
});
