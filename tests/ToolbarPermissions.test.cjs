const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function setup(toolkit, fetch) {
    const classes = {};
    const errors = [];
    const context = {
        Ext: { define: (name, value) => { classes[name] = value; } },
        console: { error: (...args) => errors.push(args) },
        fetch
    };
    for (const file of [
        'both/ds/mixins/ToolbarPermissions.js',
        `${toolkit}/ds/Controller.js`,
        `${toolkit}/ds/Model.js`,
        `${toolkit}/ds/Toolbar.js`
    ]) {
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
    }

    const { data, formulas } = classes['Tualo.DS.panel.Model'];
    const values = { ...data, table_name: 'example' };
    const get = key => values[key];
    const model = { get, set: changes => Object.assign(values, changes), bind() {} };
    const controller = classes['Tualo.DS.panel.Controller'];
    const permissions = classes[controller.mixins.toolbarPermissions];
    const toolbar = classes['Tualo.DS.Toolbar'];
    return {
        errors,
        values,
        start() {
            let loading;
            controller.onBoxReady.call({
                getView: () => ({}),
                getViewModel: () => model,
                initEvents() {},
                loadToolbarPermissions() {
                    loading = permissions.loadToolbarPermissions.call(this);
                }
            });
            return loading;
        },
        hidden(action) {
            const item = toolbar.items.find(item => item.handler === action);
            const key = item.bind.hidden.slice(1, -1);
            return formulas[key] ? formulas[key](get) : get(key);
        }
    };
}

for (const toolkit of ['classic', 'modern']) {
    test(`${toolkit}: toolbar visibility follows the current dataset's permissions`, async () => {
        for (const [append, write, remove] of [
            [false, false, false],
            [true, false, false],
            [false, true, true],
            [true, true, true]
        ]) {
            const ui = setup(toolkit, async (url, options) => {
                assert.equal(url, './ds/example/permissions');
                assert.equal(options.cache, 'no-store');
                return {
                    ok: true,
                    json: async () => ({ success: true, permissions: { append, write, delete: remove } })
                };
            });
            const loading = ui.start();
            for (const action of ['append', 'upload', 'delete', 'save']) {
                assert.equal(ui.hidden(action), true, `${action} before permissions arrive`);
            }
            await loading;
            assert.deepEqual(ui.errors, []);
            assert.equal(ui.hidden('append'), !append);
            assert.equal(ui.hidden('upload'), !append);
            assert.equal(ui.hidden('delete'), !remove);
            assert.equal(ui.hidden('save'), !write);
            ui.values.isNew = true;
            assert.equal(ui.hidden('save'), !append);
        }
    });

    test(`${toolkit}: a failed permission request keeps the actions hidden`, async () => {
        const ui = setup(toolkit, async () => ({ ok: false, status: 500 }));
        await ui.start();
        for (const action of ['append', 'upload', 'delete', 'save']) {
            assert.equal(ui.hidden(action), true);
        }
        assert.equal(ui.errors.length, 1);
    });
}
