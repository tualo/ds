Ext.define('Tualo.DS.panel.Controller', {
    extend: 'Ext.app.ViewController',
    alias: 'controller.dspanelcontroller',
    mixins: {
        util: 'Tualo.DS.panel.mixins.ControllerTools',
        storeevenets: 'Tualo.DS.panel.mixins.ControllerStore',
        toolbarPermissions: 'Tualo.DS.panel.mixins.ToolbarPermissions'
    },
    constructor: function (config) {
        this.callParent([config]);
    },
    onBoxReady: function (x) {
        this.loadToolbarPermissions();
        this.initEvents();
        // window[this.getView().xtype]=this;
        this.getViewModel().bind('{isNew}', this.onIsNewChanged, this);
        if (this.getView().referencedList === true) {
            const list = this.getView().getComponent('list');
            if (list.loadListReplacement) {
                this.listReplacementRecordBinding = this.getReferencedView()?.getViewModel()?.bind(
                    '{record}', this.onReferencedRecordChange, this
                );
            } else if (!Ext.isEmpty(this.getReferencedRecord())) {
                this.getReferencedView().getViewModel().bind('{record}', this.onReferencedRecordChange, this);
            }
        }

    },

    destroy: function () {
        Ext.destroy(this.listReplacementRecordBinding);
        this.callParent(arguments);
    },


    toolbarBoxReady: function (toolbar) {
        let me = this;
        if (Ext.getApplication().getRequiredLoaded() === false) {
            Ext.getApplication().on('requiresloaded', function () {
                this.toolbarBoxReady(toolbar);
            }, this, { single: true });
            return;
        }
        let id = this.getView().getId(),
            tn = this.getViewModel().get('table_name');
        if (this.getView().additionalTools.length > 0) {


            this.getView().additionalTools.forEach(element => {

                if (element.redirectTo) {
                    toolbar.add({
                        xtype: "glyphtool",
                        glyph: element.iconCls,
                        handler: function () {
                            let tpl = new Ext.XTemplate(element.redirectTo)
                            let record = me.getViewModel().get('record');
                            let data = {}

                            console.log('redirectTo', tpl, record, me.getViewModel().get('record'));
                            if (!Ext.isEmpty(record)) {
                                data = Ext.apply({}, record.data, record.getAssociatedData());
                                for (var key in data) {
                                    data[key] = encodeURIComponent(data[key]);
                                }
                            }
                            console.log('redirectTo', tpl.apply(data));
                            try {
                                let parentRecord = me.getReferencedRecord();
                                if (!Ext.isEmpty(parentRecord)) {
                                    let x = Ext.apply({}, parentRecord.data, parentRecord.getAssociatedData());
                                    for (var key in x) {
                                        if (typeof data['parent_' + key] == 'undefined') {
                                            data['parent_' + key] = x[key];
                                        }
                                    }

                                }
                            } catch (e) { }

                            Ext.getApplication().currentView = me.getView();
                            console.log('redirectTo', tpl.apply(data));
                            Ext.getApplication().redirectTo(tpl.apply(data), { force: true });
                        },
                        tooltip: element.text
                    });

                } else {

                    if (!Ext.isEmpty(Ext.ClassManager.getByAlias('widget.' + element.defered))) {
                        if (!Ext.isEmpty(Ext.ClassManager.getByAlias('widget.' + element.defered).glyph)) {
                            element.glyph = Ext.ClassManager.getByAlias('widget.' + element.defered).glyph;
                        }
                        toolbar.add({
                            xtype: "glyphtool",
                            glyph: element.glyph,
                            handler: function () {
                                Ext.getApplication().redirectTo('dscommand/' + tn + '/' + element.defered + '/' + id);
                            },
                            tooltip: element.text
                        });
                    }
                }
            });

        }
    },
    onAddCommandClick: function () {
        var me = this,

            view = me.getView(),
            store = me.getStore()
            ;
        if (Ext.getApplication().getDebug() === true) console.log('onAddCommandClick', view, store, arguments);
    },
    onReferencedRecordChange: function (record) {
        const list = this.getView().getComponent('list');
        if (list.loadListReplacement) {
            list.clearListReplacement();
            this.getStore().load();
            return;
        }
        if (record) {
            if (Ext.getApplication().getDebug() === true) console.log('referenced record changed', this.$className, record);
            console.warn('onReferencedRecordChange', this.$className, record);
            // neue, noch ungespeicherte Datensätze haben keine referenzierbaren Inhalte
            if (record.phantom === true) return;
            this.getStore().load();
        }
    },
    // deaktiviert alle referencedList-Tabs solange der Datensatz neu (isNew) ist
    // und wechselt dabei auf den ersten Formular-Tab
    onIsNewChanged: function (isNew) {
        let me = this,
            wasNew = me._wasNew === true,
            form = me.getView().getComponent('form'),
            tabpanel = null,
            firstFormTab = null,
            activeTab = null;

        me._wasNew = (isNew === true);

        if (Ext.isEmpty(form) || Ext.isEmpty(form.items)) return;
        tabpanel = form.items.getAt(0);
        if (Ext.isEmpty(tabpanel) || Ext.isEmpty(tabpanel.items)) return;
        if (typeof tabpanel.setActiveTab !== 'function') return;

        activeTab = tabpanel.getActiveTab();
        tabpanel.items.each(function (tab) {
            if (tab.referencedList === true) {
                tab.setDisabled(isNew === true);
                try {
                    if (isNew === true) {
                        const list = tab.getComponent('list');
                        if (list?.loadListReplacement) list.clearListReplacement();
                        tab.getStore().loadData([]);
                    } else if (wasNew) {
                        tab.getController().onDeferedStoreLoad();
                    }
                } catch (e) {
                    console.error('onIsNewChanged', e);
                }
            } else if (firstFormTab === null) {
                firstFormTab = tab;
            }
        });

        if ((isNew === true) && (firstFormTab !== null) && (activeTab !== firstFormTab)) {
            tabpanel.setActiveTab(firstFormTab);
        }
    },
    getReferencedView: function () {
        let view = this.getView().up()?.up()?.up();
        if (Ext.getApplication().getDebug() === true) console.log('getReferencedView', this.getView().referencedList, view);
        return view;
    },
    getReferencedRecord: function () {
        if (
            this.getView().referencedList === true &&
            (this.getReferencedView()?.getViewModel())) {
            return this.getReferencedView().getViewModel().get('record');
        }

        return null;
    },
    onFormExpand: function () {
        let me = this,
            form = me.getView().getComponent('form');

        //form?.items?.getAt(0)?.activeTab?.getController()?.onDeferedStoreLoad();

        if ((form) && (form.items) && (form.items.getAt(0)) && (form.items.getAt(0).activeTab)) {
            setTimeout(() => {
                try {
                    if (form.items.getAt(0).activeTab.getController()) {
                        form.items.getAt(0).activeTab.getController().onDeferedStoreLoad();
                    }
                } catch (e) {
                    console.error(e);
                }
            }, 10);
        }

    },
    initEvents: function () {
        let c = this;

        let store = this.getStore(),
            list = this.getView().getComponent('list');

        console.log('initEvents', store, list);
        store.on('datachanged', this.onDataChanged, this);
        store.on('beforeload', this.onBeforeStoreLoad, this);
        store.on('beforesync', this.onBeforeStoreSync, this);
        store.on('write', this.onSyncStore, this);
        store.on('load', this.onStoreLoad, this);

        list.on('selectionchange', c.onListSelectionChange, this);
        list.on('select', c.onListSelect, this);

        let view = this.getView();
        if (typeof view.searchFor == 'string') {
            this.searchFor(view.searchFor);
        } else if (typeof view.filterBy == 'object') {
            this.filterBy(view.filterBy);
        } else {
            console.warn('Tualo.DS.panel.Controller', 'initEvents')
            store.load();
        }

    },

    searchFor: function (searchFor) {
        let view = this.getView(),
            store = view.getComponent('list').getStore();
        store.getProxy().setExtraParam("filter_by_search", 1);
        store.getProxy().setExtraParam("search", searchFor);
        view.down('dssearchfield').setValue(searchFor);
        view.getController().setViewType("list");
        console.warn('Tualo.DS.panel.Controller', 'searchFor')
        store.load();
    },

    filterBy: function (filterBy, cb) {
        let view = this.getView(),
            list = view.getComponent('list'),
            store = list.getStore(),
            storeFilters = store.getFilters(),
            columns = list.getColumns();
        filterBy.forEach(function (item) {

            if (item.property == '__id' || list.loadListReplacement) {
                storeFilters.add({
                    property: item.property,
                    operator: item.operator,
                    value: item.value
                });
            } else {
                console.log('filterBy', filterBy, columns);
                columns.forEach(function (column) {
                    if (item.property == column.dataIndex) {
                        column.filter.setActive(false);
                        try {
                            if ((column.filter.acceptedType === 'array') && (typeof item.value == 'string')) {
                                column.filter.filter.setValue([item.value]);
                            } else {
                                column.filter.filter.setValue(item.value);
                            }
                        } catch (e) {
                            console.error(e);
                        }
                        column.filter.setActive(true);
                    }
                })
            }
        });
        if (typeof cb == 'function') cb = () => { };

        console.warn('Tualo.DS.panel.Controller', 'filterBy')

        store.load({
            callback: cb
        });
    },

    onDropGrid: function () {
        this.numberRows();
    },

    numberRows: function () {
        var i,
            grid = this.getView(),
            model = this.getViewModel(),
            store = this.getStore(),
            records = store.getRange(),
            min = Number.POSITIVE_INFINITY,
            fld_name = model.get('reorderfield');
        if (!Ext.isEmpty(fld_name)) {
            //vc.getView().getComponent('list').getStore().getRange();


            for (i = 0; i < records.length; i++) {
                min = Math.min(min, records[i].get(fld_name));
            }
            min = 0;

            for (i = 0; i < records.length; i++) {
                console.log('onDropGrid', records[i], fld_name, min + i);
                records[i].set(fld_name, min + i);
            }
        }
    },
    onDataChanged: function (t, e) {
        let me = this,
            model = me.getViewModel(),
            store = me.getStore();


        // console.debug('onDataChanged', 'getModifiedRecords', store.getModifiedRecords(), e);

        me.lastChanges = (new Date()).getTime();
        model.set('isModified', store.getModifiedRecords().length != 0);

        if (store.getModifiedRecords().length == 0) {
            model.set('isNew', false);
        }

        if (me.getView().referencedList === true) {
            let ref = null,
                referencedRecord = this.getReferencedRecord();
            console.info('todo check parent status for', referencedRecord, me.getReferencedView(), me.getReferencedView().getViewModel());
            if (ref = me.getReferencedView()) {
                if (referencedRecord && (referencedRecord.phantom !== true)) {
                    ref.getController().refreshRecordFromRemote.bind(ref)(referencedRecord.get('__id'));
                }
            }
        }

        // me.getViewModel('saving', false);
        me.getViewModel('loading', false);

    },

    refreshRecordFromRemote: async function (id) {

        let rec = this.getComponent('list').getStore().findRecord('__id', id, 0, false, false, true);
        const response = await fetch('./ds/' + rec.get('__table_name') + '/read/' + rec.get('__id'), {
            method: 'GET'
        });
        const jsonData = await response.json();

        if (jsonData.success) {
            if (jsonData.data.length > 0) {
                let d = jsonData.data[0];
                for (var key in d) {
                    if (d.hasOwnProperty(key)) {
                        rec.set(key, d[key], { dirty: false });
                    }
                }
            }
        }
    },

    onBeforeStoreSync: function (options, evt) {
        let me = this,
            store = me.getStore();

        me.getViewModel().set('saving', true);
        console.log('beforesync', options, evt);
        /*
        if (me.syncDeferId) {
            Ext.undefer(me.syncDeferId);
            me.syncDeferId = null;
        }
        if (me.lastChanges && (new Date()).getTime() - me.lastChanges < 2000) {
            console.log('lastsync***');
            me.syncDeferId = Ext.defer(store.sync, 2000, store);
            return false;
        }
        */
        return true;
    },

    onSyncStore: function () {
        let me = this,
            store = me.getStore();
        console.debug('onSyncStore', this.alias, arguments);
        me.getViewModel().set('isNew', false);
        me.getViewModel().set('saving', false);
        return true;
    },

    onListSelect: function (selModel, recordX, eOpts) {
        // wird nur aufgerufen, wenn eine Auswahl im List-Component getroffen wird
        // bei leeren Listen, kann dies nicht genuztt werden.
        let me = this,
            view = me.getView(),
            model = me.getViewModel(),
            form = this.getView().getComponent('form'),
            list = this.getView().getComponent('list'),
            store = list.getStore(),
            record = selModel.getSelection()[0];

        console.log('onListSelect', store.tablename, record, selModel, selModel.getSelection());
        /*
        if (record) {
            //model.set('selectRecordRecordNumber', store.indexOf(record) + 1);
            //model.set('record', record);
            //if (!Ext.isEmpty(form)) {
            //    form.loadRecord(record);
            //}
            //}
        } else {
            //model.set('selectRecordRecordNumber', 0);
            //model.set('record', null);
            //view.fireEvent('recordselect', null);
        }
        model.set('disablePrev', model.get('selectRecordRecordNumber') <= 1);
        model.set('disableNext', model.get('selectRecordRecordNumber') >= store.getCount());
        model.set('pagerText', model.get('selectRecordRecordNumber') + '/' + store.getCount());

        // this.getView().fireEvent('recordselect', record);

        Ext.getApplication().updateWindowTitle();
        */


    },

    onListSelectionChange: function (selModel, selected, eOpts) {
        let me = this,
            model = me.getViewModel(),
            view = me.getView(),
            store = me.getStore(),
            form = this.getView().getComponent('form'),
            record = selModel.getSelection()[0];
        console.log('onListSelectionChange', store.tablename, selected);
        if (record) {
            model.set('record', record);
            model.set('selectRecordRecordNumber', store.indexOf(record) + 1);
            if (!Ext.isEmpty(form)) {
                form.loadRecord(record);
            }
        } else {
            model.set('selectRecordRecordNumber', 0);
            model.set('record', null);
        }
        model.set('disablePrev', model.get('selectRecordRecordNumber') <= 1);
        model.set('disableNext', model.get('selectRecordRecordNumber') >= store.getCount());
        model.set('pagerText', model.get('selectRecordRecordNumber') + '/' + store.getCount());
        view.fireEvent('recordselect', record);
        // Ext.getApplication().updateWindowTitle();
    },




    onItemDblClick: function (view, record, item, index, e, eOpts) {
        let me = this,
            model = me.getViewModel(),
            store = me.getStore(),
            tablename = model.get('table_name') || 'None',
            tablenamecase = tablename.toLocaleUpperCase().substring(0, 1) + tablename.toLowerCase().slice(1),

            form = this.getView().getComponent('form');

        console.log('onItemDblClick', tablename, model);

        if (!Ext.isEmpty(record)) {
            if (model.get('formToPanel') == true) {
                let formXType = model.get('formXType');
                if (formXType.indexOf('widget.') !== 0) {
                    formXType = 'widget.' + formXType;
                }

                let cls = Ext.ClassManager.getByAlias(formXType);
                let className = cls.$className;
                if (!cls) {
                    Ext.toast({
                        html: 'Class not found for alias: widget.' + formXType,
                        title: 'Fehler',
                        align: 't',
                        iconCls: 'fa fa-warning'
                    });
                    return
                }
                let f = Ext.getApplication().addView(
                    className,
                    {
                        record: record,
                        isNew: false,
                        viewTypeOnLoad: 'form',
                        bind: {
                            record: '{record}',
                        }
                    }
                );

                f.loadRecord(record);
                if (model.get('formOnDoubleClickFirstTab') == 1) {
                    this.selectFirstFormTab(f);
                }
            } else {
                model.set('record', record);
                if (!Ext.isEmpty(form)) {
                    form.loadRecord(record);
                }
                if (model.get('formOnDoubleClick') == true) {
                    if (model.get('formOnDoubleClickFirstTab') == 1) {
                        this.selectFirstFormTab(form);
                    }
                    this.setViewType('form');
                }

            }

        }


    },
    selectFirstFormTab: function (form) {
        let tabpanel = form && form.items && form.items.getAt(0),
            first = null;
        if (!tabpanel || !tabpanel.items || typeof tabpanel.setActiveTab !== 'function') return;
        tabpanel.items.each(function (tab) {
            if (!tab.referencedList) {
                first = tab;
                return false;
            }
        });
        if (first && tabpanel.getActiveTab() !== first) tabpanel.setActiveTab(first);
    },
    setViewType: function (view) {
        let v = this.getView().getComponent(view);
        if (this.getView().getLayout().type == 'accordion') {
            v.expand();
        } else {
            this.getView().setActiveItem(v);
        }
    },
    getStore: function () {
        return this.getView().getComponent('list').getStore();
    },



    onStoreLoad: function (store, records, successful, operation, eOpts) {

        let model = this.getViewModel();
        if (model.get('isNew')) {
            model.set('isNew', false);
            this.setViewType(model.get('viewTypeOnLoad'));
        }
        this.updatePager();
        this.preserveSelection();
        // bei leerer referencedList zur Listenansicht wechseln, damit keine
        // veralteten Formularinhalte aus vorangegangenen Arbeiten sichtbar bleiben
        if ((this.getView().referencedList === true) && (store.getCount() === 0)) {
            this.getViewModel().set('record', null);
            this.setViewType('list');
        }
    },

    preserveSelection: function () {
        let me = this,
            model = me.getViewModel(),
            store = me.getStore(),
            sels = [],
            selIndex = 0,
            keys = model.get('oldSelection');
        if (Ext.isEmpty(keys)) return;
        keys.forEach(function (key) {
            let record = me.getStore().getById(key);
            if (record) {
                sels.push(record);
            } else {
                if (sels.length == 0) selIndex++;
            }

        });
        if (sels.length == 0) {
            console.log('No selection to preserve', me);
            return;
        }
        if (Ext.isEmpty(model.get('record'))) return;

        if (me.getView().getComponent('list').getSelectionModel().type == "rowmodel") {
            me.getView().getComponent('list').getSelectionModel().select(sels);
            if (!Ext.isEmpty(me.getView().getComponent('form'))) {
                me.getView().getComponent('form').loadRecord(model.get('record'));
            }
        }
        if (me.getView().getComponent('list').getSelectionModel().type == "cellmodel") {
            selIndex = store.find('__id', keys[0]);
            setTimeout(() => {
                me.getView().getComponent('list').view.bufferedRenderer.scrollTo(0, true);
            }, 100);
            setTimeout(() => {
                me.getView().getComponent('list').view.bufferedRenderer.scrollTo(selIndex, true);
            }, 300);
            console.debug('preserveSelection', model.get('record'));
            if (!Ext.isEmpty(me.getView().getComponent('form'))) {
                me.getView().getComponent('form').loadRecord(model.get('record'));
            }
        }

    },

    preserveSelectionBeforeLoad: function () {
        let me = this,
            model = me.getViewModel(),
            sels = me.getView().getComponent('list').getSelection(),
            keys = sels.map((item) => { return item.getId() });
        model.set('oldSelection', keys);
    },


    updatePager: function () {

        let me = this,
            view = me.getView(),
            store = me.getStore(),
            range = store.getRange(),
            model = me.getViewModel(),
            selModel = me.getView().getComponent('list').getSelectionModel(),
            record = selModel.getSelection()[0];
        if (Ext.isEmpty(record) && (range.length > 0)) {
            record = range[0];
            selModel.select(record);
        }
    },

    onDeferedStoreLoad: function () {
        console.warn('Tualo.DS.panel.Controller', 'onDeferedStoreLoad')
        this.getStore().load();
    },

    getListReference: function (strict) {
        const record = this.getReferencedRecord();
        if (!record || record.phantom === true) return null;
        if (typeof record.get !== 'function') {
            console.error('Referenced record does not have a get function', record);
            return null;
        }
        const prefix = this.getViewModel().get('table_name') + '__';
        const entries = Object.entries(this.getView().referenced || {}).flatMap(([key, mapping]) => {
            const field = typeof mapping === 'string' ? mapping : mapping?.v;
            if (!strict && typeof field !== 'string') return [];
            return [[key.startsWith(prefix) ? key.slice(prefix.length) : key,
                typeof field === 'string' ? record.get(field) : undefined]];
        });
        if (strict && new Set(entries.map(([key]) => key)).size !== entries.length) return {};
        return Object.fromEntries(entries);
    },

    onBeforeStoreLoad: function (store) {
        const view = this.getView(),
            list = view.getComponent('list'),
            replacement = typeof list.loadListReplacement === 'function',
            filters = [];

        if (view.isVisible(true) == false) {
            if (replacement) list.clearListReplacement();
            view.un('show', this.onDeferedStoreLoad,);
            view.on({ show: { fn: this.onDeferedStoreLoad, scope: this, single: true } });

            return false;
        }

        if (!replacement) this.preserveSelectionBeforeLoad();
        store.getFilters().each(function (item) {
            let c = item.getConfig();
            try {
                if (c.value instanceof Date) {
                    console.debug('listfilter', 'Date', 'workaround')
                    c.serializer(c);
                }
            } catch (e) { }
            filters.push(c);
        });

        const extraParams = store.getProxy().getExtraParams() || {};
        const referencedList = view.referencedList === true;
        const reference = referencedList ? this.getListReference(replacement) : null;
        if (replacement) {
            list.loadListReplacement({ referencedList, reference, filters, extraParams });
            return false;
        }
        if (referencedList) {
            if (!reference) return false;
            extraParams.reference = Ext.JSON.encode(reference);
        }

        const sorters = [];
        store.getSorters().each(item => sorters.push(item.getConfig()));
        extraParams.filter = Ext.JSON.encode(filters);
        extraParams.sort = Ext.JSON.encode(sorters);
        store.getProxy().setExtraParams(extraParams);
        return true;

    },


    save: function (cb) {
        let model = this.getViewModel(),
            me = this,
            view = this.getView(),
            store = this.getStore(),
            wasNew = model.get('isNew'),
            keys = model.get('primaryKeys'),
            tablename = model.get('table_name'),
            form = this.getView().getComponent('form'),
            invalidFields = (Ext.isEmpty(form) ? [] : form.query("field{isValid()==false}")),
            ok = true;

        // Check if the beforesave event returns false, if so, abort the save operation
        if (view.fireEvent('beforesave', model.get('record')) === false) {
            return;
        }

        try {
            if (!Ext.isEmpty(form)) {
                if (form.isValid() == false) {
                    invalidFields.forEach(function (fld) {
                        if ((fld.hidden == false) && (tablename == fld.tablename)) {
                            Ext.toast({
                                html: 'Fehlerhafte Eingabe im Feld: ' + fld.fieldLabel + ' ',
                                title: 'Fehler',
                                width: 200,
                                align: 't',
                                iconCls: 'fa fa-warning'
                            });
                            ok = false;
                        }
                    });
                    if (ok === false) return;
                }
            }
        } catch (e) {
            console.error('invalidFields', e);
        }
        console.log('abc');
        if (!Ext.isEmpty(store.getModifiedRecords())) {
            model.set('saving', true);

            let delayedFileUpload = [];
            store.getModifiedRecords().forEach(function (record) {
                if (!Ext.isEmpty(record.get('__file_data'))) {
                    if (record.get('__file_data').length > 10 * 1024 * 1024) {
                        let o = { ...record.data };
                        o.internalId = record.internalId;
                        delayedFileUpload.push(o);
                        record.set('__file_data', 'chunks');
                    }
                }

            });


            store.sync({
                scope: this,
                dsErrorForm: form,
                failure: function () {
                    model.set('saving', false);
                },

                success: function (c, o) {
                    if (Ext.getApplication().getDebug() === true) console.log('save success', arguments);
                    if (o && o.operations && o.operations.create) {


                        o.operations.create.forEach(function (item) {
                            console.log('save success', item);
                            if (delayedFileUpload.length > 0) {

                                delayedFileUpload.forEach(function (record) {
                                    console.log('compare', record, item);
                                    if (record.internalId === item.internalId) {
                                        record.__id = item.get('__id')
                                        record.__file_id = item.get('__file_id')
                                        console.log('delayedFileUpload', record);
                                    }
                                });

                                me.uploadFileData(delayedFileUpload);
                            }
                        });
                    }
                    model.set('saving', false);
                    model.set('isNew', false);
                    model.set('isModified', store.getModifiedRecords().length != 0);
                }
            });
        } else {
            console.log('nothin to do');
            // this.saveSubStores();
            // model.set('saving',false);
        }



    },

    chunks: function (str, size) {
        let chunks = [];
        for (let i = 0; i < str.length; i += size) {
            chunks.push(str.slice(i, i + size));
        }
        return chunks;

    },

    uploadFileData: async function (filesData) {
        console.log('uploadFileData', filesData);
        let p = Ext.create('Ext.ProgressBar', {
            text: 'Dateiupload ...',
        })
        let t = Ext.toast({
            items: p,
            width: 300,
            layout: 'fit',
            alignment: 'tc-tc',
            hideDuration: 3000000,
            //timeout: 2000
        });
        t.show();
        for (let i = 0; i < filesData.length; i++) {
            let record = filesData[i];
            let maxChunkSize = 2 * 1024 * 1024;
            let dataChunks = this.chunks(record.__file_data, maxChunkSize);
            // filesData.forEach(async function (record) {
            //let dataChunks = record.__file_data.match(/.{1,20000}/g);
            for (let j = 0; j < dataChunks.length; j++) {
                let chunk = dataChunks[j],
                    index = j;

                // dataChunks.forEach(async function (chunk, index) {
                let res = await (await fetch('./dsfiles/' + record.__table_name + '/' + record.__file_id, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        data: {
                            __file_data: chunk,
                            page: index,
                            total: dataChunks.length,
                        }
                    })
                })).json();
                try {
                    p.updateValue(index / dataChunks.length);
                } catch (e) {
                    console.error(e);
                }
                console.log('uploadFileData res', res);
                if (res.success !== true) {
                    throw new Error(res.msg);
                }
            };
        };
        console.log('uploadFileData done');
        t.destroy();
        // 
    },

    forcedSave: function (cb) {
        let model = this.getViewModel(),
            store = this.getStore();
        console.log('forcedSave', arguments)
        store.sync({
            scope: this,
            dsErrorForm: this.getView().getComponent('form'),
            callback: function () {
                console.log('forcedSave', 'callback', arguments)
                model.set('saving', false);
            },
            success: function (c, o) {
                console.log('forcedSave', 'success', arguments)
                if (o && o.operations && o.operations.create) {
                    o.operations.create.forEach(function (item) {
                        console.log('save success', item);
                    });
                }
                model.set('saving', false);
                model.set('isNew', false);
                model.set('isModified', store.getModifiedRecords().length != 0);
                if (typeof cb == 'function') cb();
            }
        });
    },

    cloneRecord: function (item, evt) {
        var model = this.getViewModel(),
            useRecord = model.get('record'),
            fields = useRecord.getFields(),
            newRecord = null,
            values = {};




        for (var i = 0; i < fields.length; i++) {
            console.log('cloneRecord', fields[i].name, model.get('record').get(fields[i].name));
            if (fields[i].name.indexOf('__') != 0)
                values[fields[i].name] = model.get('record').get(fields[i].name);
        }
        newRecord = this.append();
        newRecord.set(values);


        return newRecord;

    },

    onFormFieldChanged: function (field, newValue, oldValue) {
        // console.log('Form field changed', field, newValue, oldValue);
    },



    saveSubStores: function () {
        var model = this.getViewModel();

    },
    filterField: function (field, id) {
        var me = this,
            view = me.getView(),
            store = me.getStore(),
            filterBy = [
                {
                    "property": field,
                    "value": id,
                    "operator": "="
                }
            ];
        console.log('filterField', field, id, filterBy);
        if (store.isLoading()) {
            console.log('filterField', 'store is loading');
        }
        else if (!store.isLoaded()) {
            this.filterBy(filterBy, () => {
                console.debug(this.$className, 'loadById', 'filterBy', 'form');
                this.setViewType('form');
            });
        } else {
            store.clearFilter();
            console.debug(this.$className, 'loadById', 'store.clearFilter()');
            this.filterBy(filterBy, () => {
                this.setViewType('form');
            });
        }
    },


    getToolbar: function () {
        var view = this.getView(),
            dockedItems = view.getDockedItems(),
            toolbar = null;
        if (dockedItems.length > 0) {
            toolbar = view.down('dstoolbar');
        }
        return toolbar;
    },
    onFormRegister: function (panel) {
        var me = this,
            view = me.getView(),
            toolbar = me.getToolbar();

        if (typeof panel.setDsPanel == 'function') {
            // Set the dsPanel for the form panel
            // add toolbar or other UI elements if needed before setting the dsPanel
            panel.setDsPanel(view, toolbar);
        }
        // Fired by the 'register' event of the form when the form is registered
        // handle here special logic when the form is registered, extra save ect.
    }
});