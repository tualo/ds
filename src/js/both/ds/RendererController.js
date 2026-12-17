Ext.define('Tualo.DS.RendererController', {
    extend: 'Ext.app.ViewController',
    alias: 'controller.ds_pdfrenderer',

    bindDatasetStore: function (store) {
        this.datasetStore = store;
        this.mon(store, {
            datachanged: this.syncPreview,
            refresh: this.syncPreview,
            scope: this
        });
        this.syncPreview();
    },

    findRecord: function (record) {
        const store = this.datasetStore;
        if (!record || !store || store.indexOf(record) !== -1) return record;
        const current = store.getById(record.getId());
        return current && store.indexOf(current) !== -1 ? current : null;
    },

    syncPreview: function () {
        if (this.bulkRequest?.some(record => !this.findRecord(record))) {
            this.bulkRequest = null;
        }
        if (this.previewRecords?.some(record => !this.findRecord(record))) {
            this.clearPreview();
        }
        if (!this.previewRecords) {
            this.showRecord(this.findRecord(this.getView().getRecord()));
        }
    },

    clearPreview: function () {
        this.previewRecords = null;
        this.navigate('about:blank');
    },

    navigate: function (url, force) {
        const view = this.getView();
        const frame = view.items && view.getComponent('frame');
        if (!frame) return false;
        if (force || frame.src !== url) {
            if (frame.rendered) {
                frame.load(url);
            } else {
                frame.src = url;
            }
        }
        return true;
    },

    loadFrame: function () {
        this.bulkRequest = null;
        this.previewRecords = null;
        const record = this.findRecord(this.getView().getRecord());
        if (!this.showRecord(record)) this.clearPreview();
    },

    showRecord: function (record) {
        const view = this.getView();
        if (!record || (view.getCollapsed ? view.getCollapsed() : view.collapsed)) return false;

        const id = record.get('__id');
        const endpoint = view.getUseremote() == true ? './remote/' : './pugreport';
        const url = endpoint + view.getViewtype() + '/' + record.get('__table_name') + '/' +
            view.getTemplate() + '/' + (Ext.isEmpty(id) ? record.get('__displayfield') : id);
        if (!this.navigate(url, true)) return false;
        this.previewRecords = [record];
        return true;
    },

    loadBulk: function (records) {
        const request = records.slice();
        this.bulkRequest = request;
        Tualo.Ajax.request({
            url: './pugreportpdf_bulkpdf',
            showWait: false,
            showProgress: true,
            progressLength: request.length,
            timeout: 300000,
            scope: this,
            json: function (result) {
                if (result.success == true) {
                    this.appendBulk(request, result.bulkpdf, 0);
                } else {
                    if (request === this.bulkRequest) this.bulkRequest = null;
                    Ext.toast({ html: result.msg, title: 'Fehler', width: 200, align: 't', iconCls: 'fa fa-warning' });
                }
            }
        });
    },

    appendBulk: function (request, bulkpdf, index) {
        const view = this.getView();
        if (!view || request !== this.bulkRequest) {
            Tualo.Ajax.progress.hide();
            return;
        }
        const record = request[index];
        const endpoint = view.getUseremote() == true ? './remote/pdf/' : './pugreportpdf/';
        Tualo.Ajax.request({
            url: record
                ? endpoint + record.get('__table_name') + '/' + view.getTemplate() + '/' + record.get('__id')
                : './pugreportpdf_bulkpdf',
            showWait: false,
            showProgress: true,
            progressIndex: index,
            progressLength: request.length,
            timeout: 300000,
            params: { bulkpdf: bulkpdf },
            scope: this,
            ...(record ? {
                success: function () {
                    this.appendBulk(request, bulkpdf, index + 1);
                }
            } : {
                json: function (result) {
                    Tualo.Ajax.progress.hide();
                    if (this.getView() && request === this.bulkRequest && request.every(record => this.findRecord(record))) {
                        this.bulkRequest = null;
                        if (result.file) {
                            if (this.navigate(result.file)) this.previewRecords = request;
                        } else {
                            Ext.toast({ html: result.msg || 'Die PDF-Vorschau konnte nicht geladen werden.', title: 'Fehler', width: 200, align: 't', iconCls: 'fa fa-warning' });
                        }
                    }
                }
            })
        });
    }
});
