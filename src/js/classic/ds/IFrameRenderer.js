
Ext.define('Tualo.DS.IFrameRenderer', {
  extend: 'Ext.panel.Panel',
  alias: 'widget.ds_iframe_renderer_panel',
  requires: [],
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
  // ToDo, ds Toolbar anbinden
  tools: [
    {
      xtype: "glyphtool",
      glyph: "refresh",
      handler: function (me) {
        if (
          this.up('ds_iframe_renderer_panel')
          && this.up('ds_iframe_renderer_panel').up()
          && this.up('ds_iframe_renderer_panel').up().getComponent('list')
        ) {
          this.up('ds_iframe_renderer_panel').loadFrame();
          /*
          let list = this.up('cmp_ds_pdfrendererpanel').up().getComponent('list');
          this.up('cmp_ds_pdfrendererpanel').loadBulk( list.getSelection() );
          */
        } else {
          Ext.toast({
            html: 'Die Funktion steht hier leider nicht zur Verfügung',
            title: 'Fehler',
            width: 200,
            align: 't',
            iconCls: 'fa fa-warning'
          });
        }
      },
      tooltip: "Auswahl"
    }
  ],
  updateRecord: function (record) {

    if (this.isVisible() && ((this.collapsed === true) || (this.collapsed == 'left'))) {
      this.getComponent('framepanel').getComponent('frame').src = 'about:blank';
      this.on({
        expand: { fn: this.loadFrame, scope: this, single: true }
      });
    } else {
      this.loadFrame();
    }
  },
  loadFrame: function () {
    if (this.record) {
      let id = this.record.get('__id'),
        url = './pugreporthtml/' + this.record.get('__table_name') + '/' + this.template + '';

      if (Ext.isEmpty(this.record.get('__id'))) {
        id = this.record.get('__displayfield');
      }
      this.getComponent('framepanel').getComponent('frame').load(url + '/' + id);
    }
  },
  items: [
    {
      tbar: {
        items: [
          {
            xtype: 'button',
            text: 'Drucken',
            iconCls: 'fa fa-print',
            handler: function (me) {
              let p = this.up('ds_iframe_renderer_panel');
              p.down('tualoiframe').getEl().dom.querySelector('iframe').contentWindow.print();
            }
          },
          {
            xtype: 'button',
            text: 'Speichern',
            iconCls: 'fa fa-save',
            handler: async function (me) {
              let p = this.up('ds_iframe_renderer_panel');
              this.setLoading(true);
              let result = await p.down('tualoiframe').getEl().dom.querySelector('iframe').contentWindow.save();
              this.setLoading(false);
              if (result.success) {
                Ext.toast({
                  html: 'Speichern erfolgreich',
                  title: 'Info',
                  width: 200,
                  align: 't'
                });
              } else {
                Ext.toast({
                  html: 'Speichern fehlgeschlagen: ' + (result.msg || ''),
                  title: 'Fehler',
                  width: 200,
                  align: 't'
                });
              }
            }
          }
        ]
      },
      xtype: 'panel',
      layout: 'fit',
      border: false,
      bodyBorder: false,
      itemId: 'framepanel',
      items: [
        {
          itemId: 'frame',
          xtype: 'tualoiframe',
          src: 'about:blank'
        }
      ]
    }
  ]
});