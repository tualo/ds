const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function record(id) {
    const data = { __id: id, __table_name: 'angebote', __displayfield: 'Angebot ' + id };
    return { get: key => data[key], getId: () => id };
}

function fixture() {
    const definitions = {};
    const requests = [];
    const context = {
        Ext: {
            define: (name, value) => { definitions[name] = value; },
            isEmpty: value => value == null || value === ''
        },
        Tualo: { Ajax: { request: config => requests.push(config), progress: { hide() {} } } }
    };
    for (const file of ['Renderer', 'RendererController']) {
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/js/both/ds', file + '.js'), 'utf8'), context);
    }

    const navigations = [];
    const frame = {
        src: 'about:blank',
        rendered: true,
        load(url) { this.src = url; navigations.push(url); }
    };
    const controller = {
        ...definitions['Tualo.DS.RendererController'],
        getView: () => view,
        mon(store, listeners) { store.listeners = listeners; }
    };
    const view = {
        ...definitions['Tualo.DS.Renderer'],
        getComponent: () => frame,
        getController: () => controller,
        getRecord() { return this.record; },
        setRecord(value) { this.record = value; this.updateRecord(value); },
        getTemplate: () => 'freigabe',
        getUseremote: () => false,
        getViewtype: () => 'pdf'
    };
    let rows = [];
    const store = {
        indexOf: entry => rows.indexOf(entry),
        getById: id => rows.find(entry => entry.getId() === id),
        replace(entries, event = 'datachanged') {
            rows = entries;
            this.listeners[event].call(this.listeners.scope);
        }
    };
    controller.bindDatasetStore(store);

    return { controller, view, frame, store, requests, navigations };
}

test('clears the iframe on deselection and does not reload the old PDF on refresh', () => {
    const { view, frame, store } = fixture();
    const entry = record(1);
    store.replace([entry]);
    view.loadRecord(entry);
    assert.equal(frame.src, './pugreportpdf/angebote/freigabe/1');
    view.loadRecord(null);
    view.loadFrame();
    assert.equal(frame.src, 'about:blank');
});

test('keeps the preview on reload of the same record but clears it when paging or filtering removes it', () => {
    const { view, frame, store, navigations } = fixture();
    const first = record(1);
    const next = record(2);
    store.replace([first]);
    view.loadRecord(first);
    store.replace([record(1)], 'refresh');
    assert.deepEqual(navigations, ['./pugreportpdf/angebote/freigabe/1']);

    store.replace([next]);
    assert.equal(frame.src, 'about:blank');
    view.loadFrame();
    assert.equal(frame.src, 'about:blank');
    view.loadRecord(next);
    assert.equal(frame.src, './pugreportpdf/angebote/freigabe/2');
});

test('on expansion loads only a still available record', () => {
    const { controller, view, frame, store } = fixture();
    const first = record(1);
    const next = record(2);
    store.replace([first, next]);
    view.loadRecord(first);
    view.collapsed = 'left';
    view.loadRecord(next);
    assert.equal(frame.src, 'about:blank');
    store.replace([first]);
    view.collapsed = false;
    controller[view.listeners.expand]();
    assert.equal(frame.src, 'about:blank');

    view.collapsed = 'left';
    view.loadRecord(first);
    view.collapsed = false;
    controller[view.listeners.expand]();
    assert.equal(frame.src, './pugreportpdf/angebote/freigabe/1');
});

test('clears a displayed bulk PDF and ignores a late bulk response when its records disappear', () => {
    const { view, frame, store, requests } = fixture();
    const entry = record(1);
    const other = record(2);
    store.replace([entry, other]);
    view.loadRecord(entry);

    function finishBulk(records) {
        view.loadBulk(records);
        const start = requests.shift();
        start.json.call(start.scope, { success: true, bulkpdf: 'batch' });
        records.forEach(() => {
            const page = requests.shift();
            page.success.call(page.scope);
        });
        const result = requests.shift();
        return () => result.json.call(result.scope, { file: './bulk.pdf' });
    }

    finishBulk([entry, other])();
    assert.equal(frame.src, './bulk.pdf');
    store.replace([entry]);
    assert.equal(frame.src, './pugreportpdf/angebote/freigabe/1');

    const respond = finishBulk([entry]);
    store.replace([]);
    respond();
    assert.equal(frame.src, 'about:blank');
});
