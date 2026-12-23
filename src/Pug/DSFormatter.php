<?php

namespace Tualo\Office\DS\Pug;

use Tualo\Office\PUG\IPUGFunction;
use Tualo\Office\Basic\TualoApplication as App;


class DSFormatter implements IPUGFunction
{
    public static array $valueMap = [];

    public static function register(): array
    {
        return [
            'pug_name' => 'dsDisplayData',
            'function' => DSFormatter::fn(...)
        ];
    }

    /**
     * 
     * Als XType kann zum bsp. combobox_<table>_<field> verwendet werden.
     */
    public static function fn(string $xtype, string|int|float|null $value)
    {
        if (isset(self::$valueMap[$xtype]) && isset(self::$valueMap[$xtype][$value])) {
            return self::$valueMap[$xtype][$value];
        }
        $db = App::get('session')->getDB();
        $parts = explode('_', $xtype);
        if (count($parts) < 3) {
            return $value;
        }
        //$prefix = array_slice($parts, 0, 1)[0];
        // prefix entfernen
        array_shift($parts); // remove the prefix
        // Query the database for the renderer matching the xtype
        $renderer = $db->singleRow('select table_name,idfield,displayfield from view_ds_renderer where renderername = {name}', ['name' => 'ds_' . implode('_', $parts)]);
        if (!$renderer) {
            return $xtype . '.renderer.' . implode('_', $parts);
        }

        $map = $db->directMap(
            'select     `' . $renderer['idfield'] . '`, `' . $renderer['displayfield'] . '`  from `' . $renderer['table_name'] . '` limit 100',
            [],
            $renderer['idfield'],
            $renderer['displayfield']
        );

        if (!isset(self::$valueMap[$xtype])) {
            self::$valueMap[$xtype] = $map;
        }

        if (isset(self::$valueMap[$xtype]) && isset(self::$valueMap[$xtype][$value])) {
            return self::$valueMap[$xtype][$value];
        }
        return $value;
    }
}
