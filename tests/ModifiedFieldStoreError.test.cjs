const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('modified-field store displays message from a JSON response and fires proxyerror', () => {
    const classes = {};
    const toasts = [];
    const events = [];
    let config;
    const context = {
        Ext: {
            define(name, value) {
                classes[name] = value;
                if (name === 'Tualo.DataSets.data.ErrorMessage') {
                    context.Tualo = { DataSets: { data: { ErrorMessage: value.statics } } };
                }
            },
            apply: (defaults, extra) => Object.assign(defaults, extra),
            JSON: { decode: text => JSON.parse(text) },
            String: { htmlEncode: text => text.replaceAll('<', '&lt;') },
            toast: value => toasts.push(value.html)
        },
        console: { log() {} }
    };
    for (const file of ['ErrorMessage.js', 'ModifiedFieldStore.js']) {
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/js/both/data', file), 'utf8'), context);
    }
    const proxy = { setTimeout() {}, setApi() {} };
    const store = {
        proxy,
        getProxy: () => proxy,
        callParent: args => { config = args[0]; },
        fireEvent: (...args) => events.push(args)
    };
    classes['Tualo.DataSets.data.MofifiedFieldStore'].constructor.call(store, {});
    const response = { responseText: JSON.stringify({ success: false, message: 'Nicht erlaubt <hier>' }) };
    config.proxy.listeners.exception.call(store, proxy, response, {});
    assert.deepEqual(toasts, ['Nicht erlaubt &lt;hier>']);
    assert.deepEqual(events, [['proxyerror', response]]);
});
