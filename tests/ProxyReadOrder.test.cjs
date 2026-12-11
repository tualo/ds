const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function setup() {
    const processed = [];
    const toasts = [];
    const logs = [];
    const deferred = [];
    const definitions = {};
    const listeners = {};
    const window = {};
    const sandbox = {
        Ext: {
            define: (name, config) => {
                definitions[name] = config;
                if (name === 'Tualo.DataSets.data.ErrorMessage') {
                    sandbox.Tualo = { DataSets: { data: { ErrorMessage: config.statics } } };
                }
            },
            data: { Batch: class { constructor(config) { Object.assign(this, config); } } },
            JSON: {
                encode: JSON.stringify,
                decode(text, safe) {
                    try { return JSON.parse(text); }
                    catch (error) { if (!safe) throw error; return null; }
                }
            },
            String: { htmlEncode: text => text.replaceAll('<', '&lt;') },
            toast: text => toasts.push(text),
            defer: fn => deferred.push(fn)
        },
        console: { error: (...args) => logs.push(args) },
        window
    };
    for (const file of ['ErrorMessage.js', 'Proxy.js', 'Direct.js']) {
        vm.runInNewContext(readFileSync(path.join(__dirname, '../src/js/both/data', file), 'utf8'), sandbox);
    }
    const proxy = {
        ...definitions['Tualo.DataSets.proxy.Proxy'],
        on(event, fn, scope) { listeners[event] = fn.bind(scope); },
        callParent(args) {
            if (args.length === 1) return args[0].batch;
            if (args.length !== 4) return;
            const [success, operation, , response] = args;
            processed.push({ success, operation });
            if (response && (!success || response.responseText?.includes('"success":false'))) {
                operation.destroyBatch?.();
                listeners.exception(this, response, operation);
            }
        },
        afterRequest() {}
    };
    proxy.constructor();
    const startRead = (store, addRecords = false) => {
        const operation = {
            isReadOperation: true,
            getInternalScope: () => store,
            getAddRecords: () => addRecords,
            getBatch: () => null,
            getAction: () => 'read',
            setInternalCallback(callback) { this.internalCallback = callback; },
            setCallback(callback) { this.callback = callback; },
            setCompleted() { this.completed = true; },
            destroy() { this.destroyed = true; }
        };
        proxy.read(operation);
        return operation;
    };
    const respond = (operation, success = true, response = {}) => proxy.processResponse(success, operation, {}, response);
    return { startRead, respond, processed, proxy, toasts, logs, deferred, direct: definitions['Tualo.DataSets.proxy.Direct'] };
}

test('a late response cannot overwrite a newer store load', () => {
    const { startRead, respond, processed } = setup();
    const store = { isStore: true };
    const older = startRead(store);
    const newer = startRead(store);

    respond(newer);
    respond(older);

    assert.deepEqual(processed, [{ success: true, operation: newer }]);
    assert.equal(older.internalCallback, null);
    assert.equal(older.callback, null);
    assert.equal(older.completed, true);
    assert.equal(older.destroyed, true);
});

test('only the current load can report an error', () => {
    const { startRead, respond, processed, toasts } = setup();
    const store = { isStore: true };
    const older = startRead(store);
    const newer = startRead(store);

    respond(older, false);
    respond(newer, false);

    assert.deepEqual(processed, [{ success: false, operation: newer }]);
    assert.equal(toasts.length, 1);
});

test('Ajax form errors name and mark visible fields even after the batch is destroyed', () => {
    const { proxy, respond, toasts, deferred } = setup();
    const marked = [];
    const field = {
        getName: () => 'customer_id',
        getFieldLabel: () => 'Kunde <extern>',
        addCls: cls => marked.push(cls),
        removeCls: cls => marked.splice(marked.indexOf(cls), 1)
    };
    const hidden = { getName: () => 'branch_id', isHidden: () => true };
    const form = { query: () => [field, hidden] };
    const listeners = { exception() {} };
    let batch = proxy.batch({ dsErrorForm: form, listeners });
    assert.equal(batch.listeners, listeners);
    const operation = { getBatch: () => batch, getAction: () => 'update', destroyBatch: () => { batch = null; } };
    const msg = 'Cannot add or update a child row: a foreign key constraint fails (FOREIGN KEY (`customer_id`, `branch_id`))';

    respond(operation, true, { status: 200, responseText: JSON.stringify({ success: false, msg }) });

    assert.deepEqual(toasts, ['Die Auswahl ist nicht mehr gültig. Bitte prüfen Sie: Kunde &lt;extern>.']);
    assert.deepEqual(marked, ['label-shake']);
    deferred[0]();
    assert.deepEqual(marked, []);
});

test('Direct uses the exception message when there is no result', () => {
    const { direct, proxy, toasts } = setup();
    const request = { getJsonData: () => ({}) };
    Object.assign(proxy, {
        directApi: () => ({
            destroy(table, data, callback) {
                callback(undefined, { status: false, message: 'Cannot delete or update a parent row' });
            }
        }),
        directTablename: () => 'customers',
        buildRequest: () => request,
        getWriter: () => null
    });
    direct.doRequest.call(proxy, { getBatch: () => null, getAction: () => 'destroy' });
    assert.deepEqual(toasts, ['Der Datensatz kann nicht gelöscht werden, weil andere Datensätze ihn noch verwenden.']);
});

test('Ajax displays msg and message failures, including HTTP 200 responses', () => {
    const { respond, toasts, logs } = setup();
    const operation = { getBatch: () => null, getAction: () => 'update' };
    respond(operation, true, { status: 200, responseText: JSON.stringify({ success: false, message: 'Nicht erlaubt <hier>' }) });
    respond(operation, false, { status: 400, responseJson: { success: false, msg: 'Bitte prüfen', message: 'Anderer Text' } });
    respond(operation, false, { status: 400, responseJson: { success: false, msg: ' ', message: 'Zweite Meldung' } });
    respond(operation, false, { status: 400, responseJson: { success: false, message: '' } });
    assert.deepEqual(toasts, [
        'Nicht erlaubt &lt;hier>',
        'Bitte prüfen',
        'Zweite Meldung',
        'Das Speichern konnte nicht bestätigt werden. Bitte laden Sie die Daten neu und prüfen Sie Ihre Änderungen.'
    ]);
    assert.equal(logs[0].at(-1), 'Nicht erlaubt <hier>');
});

test('Direct preserves the result message instead of the event fallback', () => {
    const { direct, proxy, toasts } = setup();
    const request = { getJsonData: () => ({}) };
    Object.assign(proxy, {
        directApi: () => ({
            update(table, data, callback) {
                callback({ success: false, message: 'Änderung nicht möglich' }, { status: false, message: 'Ext.Direct exception' });
            }
        }),
        directTablename: () => 'customers',
        buildRequest: () => request,
        getWriter: () => null
    });
    direct.doRequest.call(proxy, { getBatch: () => null, getAction: () => 'update' });
    assert.deepEqual(toasts, ['Änderung nicht möglich']);
});

test('missing fields, duplicates and non-JSON failures get understandable feedback', () => {
    const { respond, toasts, logs } = setup();
    const operation = { getBatch: () => null, getAction: () => 'create' };

    respond(operation, false, { responseJson: { msg: "Column 'customer_id' cannot be null" } });
    respond(operation, false, { responseJson: { msg: "Field 'branch_id' doesn't have a default value" } });
    respond(operation, false, { responseJson: { msg: "Duplicate entry 'internal-value'" } });
    respond(operation, false, { status: 0, responseText: '<html>' });

    assert.deepEqual(toasts, [
        'Bitte füllen Sie das Pflichtfeld „customer_id“ aus.',
        'Bitte füllen Sie das Pflichtfeld „branch_id“ aus.',
        'Es gibt bereits einen Eintrag mit diesen Angaben.',
        'Der Server ist nicht erreichbar. Bitte versuchen Sie es erneut.'
    ]);
    assert.match(logs[2].at(-1), /internal-value/);
});

test('other stores, additive loads and model reads are not superseded', () => {
    const { startRead, respond, processed } = setup();
    const store = { isStore: true };
    const reads = [startRead(store), startRead({ isStore: true }), startRead(store, true), startRead({})];
    reads.forEach(operation => respond(operation));

    assert.deepEqual(processed.map(response => response.operation), reads);
});
