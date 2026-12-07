Ext.define('Tualo.DataSets.data.ErrorMessage', {
    statics: {
        get: function (payload) {
            if (typeof payload?.msg === 'string' && payload.msg.trim()) return payload.msg;
            if (typeof payload?.message === 'string' && payload.message.trim()) return payload.message;
            return '';
        }
    }
});
