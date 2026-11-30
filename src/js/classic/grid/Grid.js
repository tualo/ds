
Ext.define('Tualo.DataSets.grid.Grid', {
    extend: 'Ext.grid.Panel',
    alias: 'widget.dsgrid',

    mixins: ['Tualo.DataSets.grid.mixins.Contextmenu'],


    getParent: function () {
        let parent = this.up('dsview_' + this.tablename);
        if (parent) return parent;
        return null;
    },



    constructor: function (config) {
        let store = Ext.data.StoreManager.lookup('ds_' + this.tablename),
            storeConst = Ext.ClassManager.getByAlias('store.ds_' + this.tablename);
        if (typeof store == 'undefined') {
            new storeConst();
        }
        console.log('constructor config', 'ds_' + this.tablename, config);
        if (Ext.getApplication().getDebug() === true) console.debug(this.$className, 'constructor')
        this.callParent([config]);

        this.createContextMenu();
    },


    stateful: true,



    initComponent: function () {
        console.log('initComponent', 'dsgrid_' + this.tablename);
        window.lastgrid = this;
        this.stateId = 'dsgrid_' + this.tablename;

        var me = this;
        me.callParent(arguments);

        if (me.tablename === 'blg_pos_partialcalculation') {
            me.on('afterrender', function () {
                const store = me.getStore();

                if (store && (store.getGrouper() || store.getGroupers(false))) {
                    store.clearGrouping();
                    store.load();
                }
            }, me, { single: true });
        }

        me.getView().getRowClass = function (record, rowIndex, rowParams, store) {
            // console.log('getRowClass', record, rowIndex, rowParams, store);
            if ((rowIndex % 2 == 0) && (typeof record.get("_rowclass_even") == "string")) {
                return record.get("_rowclass_even");
            } else if ((rowIndex % 2 == 1) && (typeof record.get("_rowclass_odd") == "string")) {
                return record.get("_rowclass_odd");
            }

            let o = { record: record, rowIndex: rowIndex, rowParams: rowParams, store: store, return: '' };
            me.fireEvent('rowclass', o);
            if (o.return != '') return o.return;

            return '';
        };
        this.on('itemcontextmenu', this.onContextmenu, this);
        this.on('cellcontextmenu', (me, td, cellIndex, record, tr, rowIndex, e, eOpts) => {
            this.onContextmenu.apply(this, [me, record, me, rowIndex, e, eOpts]);
        }, this);



    }
});


Ext.define('Tualo.DataSets.grid.SummaryGrid', {
    extend: 'Tualo.DataSets.grid.Grid',
    alias: 'widget.ds_summary_grid',
    features: [
        {
            "ftype": "summary",
            "dock": "bottom"
        }
    ]
});
