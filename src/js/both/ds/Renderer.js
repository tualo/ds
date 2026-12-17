Ext.define('Tualo.DS.Renderer', {
    extend: 'Ext.panel.Panel',
    alias: 'widget.cmp_ds_pdfrendererpanel',
    requires: ['Tualo.DS.RendererController'],
    controller: 'ds_pdfrenderer',
    layout: 'fit',
    config: {
        record: null,
        useremote: false,
        template: '',
        viewtype: 'pdf'
    },
    publishes: {
        record: true,
        useremote: true,
        template: true,
        viewtype: true
    },
    listeners: {
        afterrender: 'syncPreview',
        expand: 'syncPreview'
    },
    tools: [{
        xtype: 'glyphtool',
        glyph: 'refresh',
        tooltip: 'Vorschau aktualisieren',
        handler: function (event, target, owner, tool) {
            tool.lookupController().loadFrame();
        }
    }],
    items: [{
        itemId: 'frame',
        xtype: 'tualoiframe',
        src: 'about:blank'
    }],
    loadRecord: function (record) {
        this.setRecord(record);
    },
    updateRecord: function () {
        this.getController()?.loadFrame();
    },
    loadFrame: function () {
        this.getController().loadFrame();
    },
    loadBulk: function (records) {
        this.getController().loadBulk(records);
    }
});
