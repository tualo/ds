Ext.define('Tualo.ds.lazy.controller.DeferedCommand', {
    extend: 'Ext.app.ViewController',
    alias: 'controller.lazy_ds_defered_command',


    boxready: function () {
        let me = this, range = [], record = null, sel = null;
        try {

            if (me.getView().record) {
                record = me.getView().record;
                range = [record];
                sel = [record];
            } else if (me.getView().calleeId) {
                let parentView = Ext.getCmp(me.getView().calleeId);

                sel = parentView.getList().getSelection();

                range = parentView.getList().getStore().getRange(),
                    record = ((!Ext.isEmpty(sel)) ? sel[0] : null);
            }

            me.c = Ext.create({
                xtype: me.getView().command,
                tablename: me.getView().tablename,
                calleeId: me.getView().calleeId,
                param: me.getView().param,
                listeners: {
                    enableNext: me.enableNext,
                    disableNext: me.disableNext
                }

            });

            me.c.loadRecord(record, range, sel);
            me.getView().add(me.c);
            me.getView().setActiveItem(me.c);
            me.getView().updateCommandWindowInfo(me.c);
            if (typeof me.c.getNextText == 'function') {


                me.getViewModel().set('enableNext', true);
                me.getViewModel().set('nextButtonText', me.c.getNextText());
            }
        } catch (e) {
            console.log(e);
            // Let the dashboard finish adding the panel and its breadcrumb.
            Ext.defer(() => me.returnToPreviousView(), 1);
        }
    },
    enableNext: function () {
        console.log('enableNext');
        this.getViewModel().set('enableNext', true);

    },
    disableNext: function () {
        console.log('disableNext');
        this.getViewModel().set('enableNext', false);
    },
    cancel: function () {
        this.returnToPreviousView();
    },
    returnToPreviousView: function () {
        const view = this.getView();
        if (!view || view.destroying || view.destroyed) return;

        Ext.util.History.back();
        Ext.getApplication().removeView(view);
    },
    prev: function () {


    },
    next: async function (btn) {
        var me = this;
        me.getViewModel().set('enableNext', false);
        try {
            await me.c.run(btn);
        } catch (e) {
            if (!me.getView()) return;

            me.getViewModel().set('enableNext', true);
            Ext.Msg.alert('Fehler', Ext.String.htmlEncode(e.message || String(e)));
            return;
        }

        me.returnToPreviousView();
    }
});