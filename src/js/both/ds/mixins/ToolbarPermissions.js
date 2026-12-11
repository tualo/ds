Ext.define('Tualo.DS.panel.mixins.ToolbarPermissions', {
    loadToolbarPermissions: async function () {
        const view = this.getView();
        const model = this.getViewModel();
        const tableName = model.get('table_name');
        if (!tableName) return;

        try {
            const response = await fetch('./ds/' + encodeURIComponent(tableName) + '/permissions', {
                cache: 'no-store'
            });
            if (!response.ok) throw new Error('HTTP ' + response.status);

            const { success, permissions } = await response.json();
            if (success !== true || !permissions ||
                typeof permissions.append !== 'boolean' || typeof permissions.write !== 'boolean' ||
                typeof permissions.delete !== 'boolean') {
                throw new Error('Datenstammrechte fehlen in der Antwort.');
            }
            if (view.destroyed || view.destroying) return;

            model.set({
                hideAppend: !permissions.append,
                hideDelete: !permissions.delete,
                canAppend: permissions.append,
                canWrite: permissions.write
            });
        } catch (error) {
            console.error('Datenstammrechte konnten nicht geladen werden:', tableName, error);
        }
    }
});
