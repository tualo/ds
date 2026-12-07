const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

async function deleteWithResponse(toolkit, response) {
    const classes = {};
    const toasts = [];
    let confirmation;
    const context = {
        Ext: {
            define(name, value) {
                classes[name] = value;
                if (name === 'Tualo.DataSets.data.ErrorMessage') {
                    context.Tualo = { DataSets: { data: { ErrorMessage: value.statics } } };
                }
            },
            MessageBox: { confirm: (title, text, callback, scope) => { confirmation = () => callback.call(scope, 'yes'); } },
            String: { htmlEncode: text => text.replaceAll('<', '&lt;') },
            toast: value => toasts.push(value.html)
        },
        console: { log() {} },
        fetch: async () => ({ json: async () => response })
    };
    for (const file of ['both/data/ErrorMessage.js', `${toolkit}/ds/mixins/ControllerTools.js`]) {
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
    }
    const record = { phantom: false, get: () => 1 };
    const list = { getSelectionModel: () => ({ getSelection: () => [record] }) };
    const store = { getModel: () => ({ getFields: () => [{ critical: true, name: 'id' }] }) };
    const controller = {
        ...classes['Tualo.DS.panel.mixins.ControllerTools'],
        getViewModel: () => ({ get: () => 'example' }),
        getView: () => ({ getComponent: () => list, fireEvent: () => true }),
        getStore: () => store,
        setViewType() {}
    };
    controller.delete();
    await confirmation();
    return toasts;
}

for (const toolkit of ['classic', 'modern']) {
    test(`${toolkit}: delete displays both error message formats safely`, async () => {
        assert.deepEqual(await deleteWithResponse(toolkit, { success: false, msg: 'Kann nicht gelöscht werden' }),
            ['Kann nicht gelöscht werden']);
        assert.deepEqual(await deleteWithResponse(toolkit, { success: false, message: 'Nicht erlaubt <hier>' }),
            ['Nicht erlaubt &lt;hier>']);
        assert.deepEqual(await deleteWithResponse(toolkit, { success: false }),
            ['Leider ist ein unbekannter Fehler aufgetreten.']);
    });
}
