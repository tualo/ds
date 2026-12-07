Ext.define('Tualo.DS.panel.mixins.Reorder', {
    assignNextReorderValue: function (record, store, field) {
        if (!record.phantom || Ext.isEmpty(field)) return;

        let max = null;
        store.getRange().forEach(existing => {
            const value = existing.get(field);
            if (value === null || value === undefined || value === '') return;
            const number = Number(value);
            if (Number.isFinite(number) && (max === null || number > max)) max = number;
        });
        record.set(field, max === null ? 0 : max + 1);
    }
});
