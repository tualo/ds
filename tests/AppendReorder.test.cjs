const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function definitions(toolkit) {
    const classes = {};
    const context = {
        Ext: {
            define: (name, value) => { classes[name] = value; },
            isEmpty: value => value == null || value === ''
        },
        console: { log() {} }
    };
    for (const file of ['both/ds/mixins/Reorder.js', `${toolkit}/ds/mixins/ControllerTools.js`]) {
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
    }
    return {
        ...classes['Tualo.DS.panel.mixins.Reorder'],
        ...classes['Tualo.DS.panel.mixins.ControllerTools']
    };
}

function record(value, phantom = true) {
    const data = { position: value };
    return {
        phantom,
        data,
        get: key => data[key],
        set: (key, value) => { data[key] = value; }
    };
}

function setup(toolkit, field, initial) {
    const records = initial.map(value => record(value, false));
    const addedValues = [];
    const model = {
        values: { reorderfield: field, allowForm: 1 },
        get(key) { return this.values[key]; },
        set(key, value) { this.values[key] = value; }
    };
    const store = {
        getRange: () => records.slice(),
        getCount: () => records.length,
        add: value => {
            addedValues.push(value.get('position'));
            records.push(value);
        }
    };
    const list = { setSelection() {}, getView: () => ({ focusRow() {} }) };
    const controller = {
        ...definitions(toolkit),
        getViewModel: () => model,
        getStore: () => store,
        getView: () => ({ getComponent: () => list }),
        setViewType() {}
    };
    return { controller, records, addedValues };
}

for (const toolkit of ['classic', 'modern']) {
    test(`${toolkit}: appending assigns the next value before adding to the store`, () => {
        const { controller, records, addedValues } = setup(toolkit, 'position', [2, '9', 4, null]);
        const first = record(0);
        controller.appendRecord(first);
        assert.equal(first.data.position, 10);
        const second = record(0);
        controller.appendRecord(second);
        assert.equal(second.data.position, 11);
        assert.deepEqual(addedValues, [10, 11]);
        assert.equal(records.length, 6);
    });

    test(`${toolkit}: empty or nonnumeric values start at zero`, () => {
        for (const values of [[], [null, '', 'not-a-number']]) {
            const { controller } = setup(toolkit, 'position', values);
            const added = record(42);
            controller.appendRecord(added);
            assert.equal(added.data.position, 0);
        }
    });

    test(`${toolkit}: leaves records unchanged without a field or when not new`, () => {
        for (const [field, phantom] of [[null, true], ['', true], ['position', false]]) {
            const { controller } = setup(toolkit, field, [5]);
            const added = record(42, phantom);
            controller.appendRecord(added);
            assert.equal(added.data.position, 42);
        }
    });
}
