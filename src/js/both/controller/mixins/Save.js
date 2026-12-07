Ext.define('Tualo.cmp.cmp_ds.controller.mixins.Save', {
    onSave: function () {
        const store = this.lookup('list').getStore();

        store.sync({
            scope: this,
            dsErrorForm: this.lookup('form'),
            success: this.onSaveSuccess
        });
    },
    onSaveSuccess: function () {
        let model = this.getViewModel(),
            view = this.getView(),
            form = this.lookup('form'),
            list = this.lookup('list'),
            store = list.getStore(),
            range = store.getRange();
        model.set('isNew', false);
    },
    valueRenderer: function (value, metaData, record, rowIndex, colIndex, store) {
        console.log('rendererValue', value, metaData, record, rowIndex, colIndex, store);
        if (value === null || value === undefined) return '';
        return value;
    }
});