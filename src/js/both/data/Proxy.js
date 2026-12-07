Ext.define("Tualo.DataSets.proxy.Proxy", {
    extend: 'Ext.data.proxy.Ajax',
    alias: 'proxy.tualo_datasets_json',
    requires: [
        'Ext.data.Batch',
        'Ext.data.proxy.Ajax',
        'Ext.data.reader.Json',
        'Ext.data.writer.Json',
        'Tualo.DataSets.data.ErrorMessage'
    ],

    constructor: function () {
        this.callParent(arguments);
        this.errorForms = new WeakMap();
        this.on('exception', this.onDatasetException, this, { priority: 100 });
    },

    batch: function (options) {
        if (options.dsErrorForm && !options.batch) {
            options.batch = new Ext.data.Batch({ proxy: this, listeners: options.listeners });
            options.batch.dsErrorForm = options.dsErrorForm;
        }
        return this.callParent(arguments);
    },

    read: function (operation) {
        const store = operation.getInternalScope();
        if (store && store.isStore && !operation.getAddRecords()) {
            if (!this.latestStoreReads) this.latestStoreReads = new WeakMap();
            this.latestStoreReads.set(store, operation);
        }
        return this.callParent(arguments);
    },

    processResponse: function (success, operation, request, response) {
        if (this.destroying || this.destroyed) return;

        const store = operation.isReadOperation && operation.getInternalScope();
        if (this.latestStoreReads && store && store.isStore && !operation.getAddRecords()) {
            if (this.latestStoreReads.get(store) !== operation) {
                // Complete the superseded operation without firing load or caller callbacks.
                operation.setInternalCallback(null);
                operation.setCallback(null);
                operation.setCompleted();
                if (!operation.$destroyOwner) operation.destroy();
                this.afterRequest(request, success);
                return;
            }
            this.latestStoreReads.delete(store);
        }
        // Ext may destroy the batch before firing the proxy's exception event.
        const form = operation.getBatch()?.dsErrorForm;
        if (form) this.errorForms.set(operation, form);
        try {
            return this.callParent(arguments);
        } finally {
            if (form) this.errorForms.delete(operation);
        }
    },

    isCached: function (tablename) {
        if (
            (typeof Tualo == 'object') &&
            (typeof Tualo.ds == 'object') &&
            (typeof Tualo.ds.Cached == 'object') &&
            (typeof Tualo.ds.Cached.cached == 'object') &&
            (typeof Tualo.ds.Cached.cached[tablename] == 'object') &&
            (typeof Tualo.ds.Cached.cached[tablename]['data'] != 'undefined')
        ) {
            return true;
        }
        return false;
    },


    doRequest: function (operation) {
        var me = this,
            tablename = me.tablename,
            action = operation.getAction();
        if (action === 'read') {

            if (me.isCached(tablename)) {
                let request = me.buildRequest(operation);

                id = operation.getId ? operation.getId() : null;
                method = (result, event) => {
                    let payload = Tualo.ds.Cached.cached[tablename];
                    let success = true;
                    response = {
                        request: request,
                        status: 200,
                        statusText: 'OK',
                        responseText: Ext.JSON.encode(payload),
                        responseJson: payload
                    }

                    me.processResponse(success, operation, request, response);
                }
                args = [tablename, id];
                console.log('Tualo.DataSets.proxy.Proxy', '>>>>>>>>>>><', tablename, 'isCached');
                method.apply(window, args);
                return request;
            }
        }
        return me.callParent(arguments);
    },

    onDatasetException: function (proxy, response, operation) {
        const payload = response.responseJson ||
            (response.responseText && Ext.JSON.decode(response.responseText, true));
        const message = Tualo.DataSets.data.ErrorMessage.get(payload);
        const action = operation.getAction();
        const text = this.getDatasetErrorText(message, payload?.code, response.status, action,
            this.errorForms.get(operation));

        console.error('DS-Anfrage fehlgeschlagen', action, this.tablename, response.status, payload?.code,
            message || response.statusText);
        Ext.toast(Ext.String.htmlEncode(text));
    },

    getDatasetErrorText: function (message, code, status, action, form) {
        const foreignKey = message.match(/\bFOREIGN\s+KEY\s*\(([^)]+)\)/i);
        if (Number(code) === 1451 || /Cannot delete or update a parent row/i.test(message) ||
            (action === 'destroy' && (foreignKey || /foreign key constraint fails/i.test(message)))) {
            return action === 'destroy'
                ? 'Der Datensatz kann nicht gelöscht werden, weil andere Datensätze ihn noch verwenden.'
                : 'Der Datensatz kann nicht geändert werden, weil andere Datensätze ihn noch verwenden.';
        }

        if (Number(code) === 1062 || /\bDuplicate\s+entry\b/i.test(message)) {
            return 'Es gibt bereits einen Eintrag mit diesen Angaben.';
        }

        if (foreignKey || Number(code) === 1452 || /foreign key constraint fails/i.test(message)) {
            const columns = foreignKey ? foreignKey[1].split(',').map(name => name.trim().replace(/^`|`$/g, '')) : [];
            const labels = this.markDatasetFields(form, columns);
            return labels.length
                ? 'Die Auswahl ist nicht mehr gültig. Bitte prüfen Sie: ' + labels.join(', ') + '.'
                : 'Eine Auswahl verweist auf einen nicht vorhandenen Datensatz. Bitte prüfen Sie Ihre Auswahl.';
        }

        const required = message.match(/\bColumn '([^']+)' cannot be null\b/i) ||
            message.match(/\bField '([^']+)' doesn't have a default value\b/i);
        if (required) {
            const labels = this.markDatasetFields(form, [required[1]]);
            return labels.length
                ? 'Bitte füllen Sie das Pflichtfeld „' + labels[0] + '“ aus.'
                : 'Eine Pflichtangabe fehlt. Bitte prüfen Sie Ihre Eingaben.';
        }

        if (status === 0) return 'Der Server ist nicht erreichbar. Bitte versuchen Sie es erneut.';
        if (message.trim()) return message;
        if (status === 401) return 'Bitte melden Sie sich erneut an.';
        if (status === 403 || Number(code) === 15403) return 'Sie haben keine Berechtigung für diese Aktion.';
        if (action === 'read') return 'Die Daten konnten nicht geladen werden. Bitte versuchen Sie es erneut.';
        if (action === 'destroy') return 'Der Datensatz konnte nicht gelöscht werden. Bitte versuchen Sie es erneut.';
        return 'Das Speichern konnte nicht bestätigt werden. Bitte laden Sie die Daten neu und prüfen Sie Ihre Änderungen.';
    },

    markDatasetFields: function (form, columns) {
        if (!form || form.destroyed || !columns.length) return [];

        const labels = new Set();
        form.query('field').forEach(field => {
            if (!columns.includes(field.getName?.()) || field.isHidden?.(true)) return;

            field.addCls('label-shake');
            Ext.defer(() => {
                if (!field.destroyed) field.removeCls('label-shake');
            }, 2000);
            const label = field.getFieldLabel?.() || field.getLabel?.() ||
                field.getPlaceholder?.() || field.placeholder;
            if (typeof label === 'string' && label.trim()) labels.add(label.trim());
        });
        return [...labels];
    }
});
