const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

let definition;
vm.runInNewContext(readFileSync(path.join(__dirname, '../src/js/both/data/Proxy.js'), 'utf8'), {
    Ext: { define: (_, config) => { definition = config; } }
});

function setup() {
    const processed = [];
    const proxy = {
        ...definition,
        callParent(args) {
            if (args.length === 4) processed.push({ success: args[0], operation: args[1] });
        },
        afterRequest() {}
    };
    const startRead = (store, addRecords = false) => {
        const operation = {
            isReadOperation: true,
            getInternalScope: () => store,
            getAddRecords: () => addRecords,
            setInternalCallback(callback) { this.internalCallback = callback; },
            setCallback(callback) { this.callback = callback; },
            setCompleted() { this.completed = true; },
            destroy() { this.destroyed = true; }
        };
        proxy.read(operation);
        return operation;
    };
    const respond = (operation, success = true) => proxy.processResponse(success, operation, {}, {});
    return { startRead, respond, processed };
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
    const { startRead, respond, processed } = setup();
    const store = { isStore: true };
    const older = startRead(store);
    const newer = startRead(store);

    respond(older, false);
    respond(newer, false);

    assert.deepEqual(processed, [{ success: false, operation: newer }]);
});

test('other stores, additive loads and model reads are not superseded', () => {
    const { startRead, respond, processed } = setup();
    const store = { isStore: true };
    const reads = [startRead(store), startRead({ isStore: true }), startRead(store, true), startRead({})];
    reads.forEach(operation => respond(operation));

    assert.deepEqual(processed.map(response => response.operation), reads);
});
