/**
 * Copyright © DMLab. All rights reserved.
 * Licensed under the Open Software License version 3.0 (OSL-3.0). See LICENSE.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const amd = require('./amd');
const hyva = require('./hyva');

const { lib, componentFactory } = hyva.load();
const luma = {
    hitMapper: amd.load('instant-search/hit-mapper.js'),
    request: amd.load('instant-search/request.js'),
    selection: amd.load('instant-search/selection.js')
};

const cfg = {
    priceField: 'price',
    taxFactors: { 0: 1, 2: 1.0825, 3: 1.19 },
    currencyRate: 1,
    baseUrl: 'https://magento.loc/',
    productUrlSuffix: '.html',
    mediaUrl: 'https://magento.loc/media/catalog/product/',
    displayFields: { title: true, sku: true, price: true, image: true }
};
const template = 'https://magento.loc/media/catalog/product/cache/abc/__DMLAB_IMAGE__';
const direct = {
    mode: 'direct',
    host: 'typesense.loc',
    apiKey: 'k/+=',
    collection: 'alias_1_public',
    queryBy: 'name,sku',
    queryByWeights: '5,3',
    resultLimit: 7,
    endpoint: 'https://magento.loc/dmlab_typesense/ajax/search/'
};
const formatter = (amount) => '$' + amount.toFixed(2);

const cases = {
    hitMapper: {
        price: [
            [{ price: 10, tax_class_id: 2 }, cfg],
            [{ price: 2.5, tax_class_id: 3 }, cfg],
            [{ price: 10, tax_class_id: [2] }, cfg],
            [{ price: 10, tax_class_id: 9 }, cfg],
            [{ price: 10 }, { priceField: 'price' }],
            [{ final_price: '19.99', tax_class_id: 2 }, { ...cfg, priceField: 'final_price' }],
            [{ price: 10, tax_class_id: 2 }, { ...cfg, currencyRate: 0.5 }],
            [{ price: 2.5, tax_class_id: 3 }, { ...cfg, currencyRate: '1.3' }],
            [{}, cfg],
            [{ price: null }, cfg],
            [{ price: 'x' }, cfg],
            [{ price: 0, tax_class_id: 2 }, cfg]
        ],
        title: [
            [{ name: 'Bag', sku: 'B1' }],
            [{ name: '', title: 'T', sku: 'B1' }],
            [{ name: null, sku: 42 }],
            [{}]
        ],
        productUrl: [
            [{ url_key: 'bag' }, cfg],
            [{ url_key: '/bag' }, { baseUrl: 'https://magento.loc///' }],
            [{ url_key: 'bag' }, {}],
            [{}, cfg],
            [{ url_key: '' }, cfg]
        ],
        imageUrl: [
            [{ thumbnail: '/m/b/bag.jpg' }, { imageUrlTemplate: template }],
            [{ thumbnail: 'm/b/bag.jpg' }, { imageUrlTemplate: template }],
            [{ thumbnail: '//m/b/$&.jpg' }, { imageUrlTemplate: template }],
            [{ thumbnail: '/b.jpg' }, { imageUrlTemplate: template.replace('abc/', '') + '?width=75' }],
            [{ thumbnail: '/m/b/bag.jpg' }, cfg],
            [{ thumbnail: '/m/b/bag.jpg' }, { ...cfg, imageUrlTemplate: 'https://x/no-token' }],
            [{ thumbnail: '/m/b/bag.jpg' }, {}],
            [{ thumbnail: 'no_selection' }, cfg],
            [{ image: '/m/b/bag.jpg' }, cfg]
        ],
        map: [
            [{ name: 'Bag', sku: 'B1', price: 10, tax_class_id: 2, thumbnail: '/b.jpg', url_key: 'bag' }, cfg, formatter],
            [{ name: 'Bag', sku: 'B1', price: 10, thumbnail: '/b.jpg' }, { ...cfg, displayFields: { title: true } }, formatter],
            [{ sku: 'B1', price: 2.5, tax_class_id: 3, thumbnail: 'no_selection', url_key: 'b' }, cfg, formatter],
            [{ name: 'Bag', price: 5 }, { ...cfg, displayFields: { sku: true, price: true } }, formatter],
            [{}, cfg, formatter],
            [{ name: 'Bag' }, { baseUrl: 'https://magento.loc/' }, formatter]
        ]
    },
    request: {
        build: [
            ['red shoe', direct, 'direct'],
            ['a', { ...direct, queryByWeights: '', resultLimit: 0 }, 'direct'],
            ['ä/&?', { ...direct, collection: 'a b' }, 'direct'],
            ['a b', direct, 'proxy'],
            ['x', { endpoint: 'https://magento.loc/s?___store=de' }, 'proxy']
        ],
        initialState: [
            [direct],
            [{ ...direct, apiKey: '' }],
            [{ ...direct, host: '' }],
            [{ ...direct, collection: '' }],
            [{ ...direct, mode: 'proxy' }],
            [{}]
        ],
        nextMode: [
            [{ mode: 'direct', pausedUntil: 0 }, { failed: true, now: 1000 }],
            [{ mode: 'direct', pausedUntil: 500 }, { failed: true, now: 1000 }],
            [{ mode: 'direct', pausedUntil: 0 }, { now: 1000 }],
            [{ mode: 'direct', pausedUntil: 0 }, { unavailable: true, now: 1000 }],
            [{ mode: 'proxy', pausedUntil: 0 }, { unavailable: true, now: 1000 }],
            [{ mode: 'proxy', pausedUntil: 0 }, { failed: true, now: 1000 }],
            [{ mode: 'proxy', pausedUntil: 0 }, { now: 1000 }]
        ],
        isPaused: [
            [{ pausedUntil: 31000 }, 30999],
            [{ pausedUntil: 31000 }, 31000],
            [{ pausedUntil: 0 }, 1000]
        ]
    },
    selection: {
        shouldNavigate: [
            [{ url: 'https://magento.loc/bag.html', hovered: false }, 'keyboard'],
            [{ url: 'https://magento.loc/bag.html', hovered: true }, 'pointer'],
            [{ url: 'https://magento.loc/bag.html', hovered: false }, 'pointer'],
            [null, 'keyboard'],
            [{ url: '', hovered: true }, 'keyboard'],
            [{ url: 'https://magento.loc/bag.html', hovered: true }, null]
        ],
        isNavigationKey: [[35], [36], [38], [40], [13], [27], [37], [39], [65]],
        optionName: [
            [{ title: 'Bag', sku: 'B1' }, 'ba'],
            [{ sku: 'B1' }, 'ba'],
            [{}, 'ba'],
            [{ sku: 42 }, 'ba'],
            [{}, undefined]
        ]
    }
};

for (const [module, methods] of Object.entries(cases)) {
    test(`${module} exposes the same API as the Luma module`, () => {
        assert.deepStrictEqual(Object.keys(lib[module]).sort(), Object.keys(luma[module]).sort());
        assert.deepStrictEqual(Object.keys(methods).sort(), Object.keys(luma[module]).filter(
            (key) => typeof luma[module][key] === 'function'
        ).sort());
    });

    for (const [method, fixtures] of Object.entries(methods)) {
        fixtures.forEach((args, index) => {
            test(`${module}.${method} #${index} matches Luma`, () => {
                assert.deepStrictEqual(lib[module][method](...args), luma[module][method](...args));
            });
        });
    }
}

test('request.PAUSE_MS matches Luma', () => {
    assert.equal(lib.request.PAUSE_MS, luma.request.PAUSE_MS);
});

test('price keeps the 2.5 × 1.19 half-cent rounding', () => {
    assert.equal(lib.hitMapper.price({ price: 2.5, tax_class_id: 3 }, cfg), 2.98);
});

test('the registered Alpine component is the exported factory', () => {
    assert.equal(componentFactory, lib.component);
});
