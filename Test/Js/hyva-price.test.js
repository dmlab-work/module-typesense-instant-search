/**
 * Copyright © DMLab. All rights reserved.
 * Licensed under the Open Software License version 3.0 (OSL-3.0). See LICENSE.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./hyva');

const { formatPrice } = load().lib;

const usd = {
    pattern: '$%s', precision: 2, requiredPrecision: 2, decimalSymbol: '.', groupSymbol: ',', groupLength: 3,
    integerRequired: false
};
const eur = { ...usd, pattern: '%s €', decimalSymbol: ',', groupSymbol: '.' };
const jpy = { ...usd, pattern: '¥%s', precision: 0, requiredPrecision: 0 };

test('en_US USD', () => {
    assert.equal(formatPrice(1234.5, usd), '$1,234.50');
    assert.equal(formatPrice(1234567.891, usd), '$1,234,567.89');
    assert.equal(formatPrice(0.5, usd), '$0.50');
    assert.equal(formatPrice(1.005, usd), '$1.01');
    assert.equal(formatPrice(10, usd), '$10.00');
});

test('de_DE EUR', () => {
    assert.equal(formatPrice(1234.5, eur), '1.234,50 €');
    assert.equal(formatPrice(999, eur), '999,00 €');
});

test('JPY with precision 0 has no decimals', () => {
    assert.equal(formatPrice(1234.5, jpy), '¥1,235');
    assert.equal(formatPrice(12, jpy), '¥12');
});

test('precision falls back from requiredPrecision to precision to 2', () => {
    assert.equal(formatPrice(1.5, { ...usd, requiredPrecision: undefined, precision: 0 }), '$2');
    assert.equal(formatPrice(1.5, { pattern: '$%s', decimalSymbol: '.', groupSymbol: ',' }), '$1.50');
});

test('groupLength 0 disables grouping, absent groups by 3', () => {
    assert.equal(formatPrice(1234567.5, { ...usd, groupLength: 0 }), '$1234567.50');
    assert.equal(formatPrice(1234567.5, { ...usd, groupLength: undefined }), '$1,234,567.50');
    assert.equal(formatPrice(1234567.5, { ...usd, groupLength: 2 }), '$1,23,45,67.50');
});

test('integerRequired pads the integer part', () => {
    assert.equal(formatPrice(0.5, { ...usd, integerRequired: 3 }), '$000.50');
});

test('negative amounts get a leading sign or the {sign} slot', () => {
    assert.equal(formatPrice(-1234.5, usd), '-$1,234.50');
    assert.equal(formatPrice(-5, { ...eur, pattern: '{sign}%s €' }), '-5,00 €');
    assert.equal(formatPrice(5, { ...eur, pattern: '{sign}%s €' }), '5,00 €');
});

test('missing format returns the raw value', () => {
    assert.equal(formatPrice(10.83, null), '10.83');
    assert.equal(formatPrice(10.83, undefined), '10.83');
    assert.equal(formatPrice(5, ''), '5');
});
