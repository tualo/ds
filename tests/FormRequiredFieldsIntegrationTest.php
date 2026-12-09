<?php

$host = getenv('DS_TEST_MYSQL_HOST');
$port = getenv('DS_TEST_MYSQL_PORT');
if ($host === false || $port === false) {
    echo "Skipped: set DS_TEST_MYSQL_HOST and DS_TEST_MYSQL_PORT for an isolated test server\n";
    exit(0);
}

$db = new mysqli(
    $host,
    getenv('DS_TEST_MYSQL_USER') ?: 'root',
    getenv('DS_TEST_MYSQL_PASSWORD') ?: '',
    '',
    (int)$port
);
$schema = 'ds_required_test_' . bin2hex(random_bytes(6));
$db->query("CREATE DATABASE `$schema`");

function checkRequired(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

try {
    $db->select_db($schema);
    $db->query("SET SESSION sql_mode = ''");
    $db->query("CREATE TABLE ds_column (
        table_name VARCHAR(128), column_name VARCHAR(128), is_nullable VARCHAR(20),
        existsreal INT, writeable INT, is_generated VARCHAR(20), default_value TEXT,
        referenced_table VARCHAR(128)
    )");
    $db->query("CREATE TABLE ds_column_form_label (
        table_name VARCHAR(128), column_name VARCHAR(128), language VARCHAR(10),
        label VARCHAR(100), xtype VARCHAR(100), field_path VARCHAR(100), position INT,
        hidden INT, flex DECIMAL(5,2), active INT, allowempty INT, fieldgroup VARCHAR(50)
    )");
    $db->query("CREATE TABLE ds_form_field_additional_config (
        table_name VARCHAR(128), column_name VARCHAR(128), config JSON
    )");
    $db->query("CREATE TABLE view_readtable_all_types_classic (
        type VARCHAR(100), typeclass VARCHAR(20), id VARCHAR(100)
    )");
    $db->query("INSERT INTO view_readtable_all_types_classic VALUES
        ('textfield', 'widget', 'Text'), ('displayfield', 'widget', 'Display')");

    $rows = [
        ['required', 'NO', '', 'NEVER', 1, 'textfield', null, '', ''],
        ['nullable_fk', 'YES', '', 'NEVER', 1, 'textfield', null, '', 'parent'],
        ['required_fk', 'NO', '', 'NEVER', 1, 'textfield', null, '', 'parent'],
        ['defaulted', 'NO', 'value', 'NEVER', 1, 'textfield', null, '', ''],
        ['zero_default', 'NO', '0', 'NEVER', 1, 'textfield', null, '', ''],
        ['serial', 'NO', '{#serial}', 'NEVER', 1, 'textfield', null, '', ''],
        ['generated', 'NO', '', 'ALWAYS', 1, 'textfield', null, '', ''],
        ['readonly', 'NO', '', 'NEVER', 1, 'textfield', '{"readOnly":true}', '', ''],
        ['display', 'NO', '', 'NEVER', 1, 'displayfield', null, '', ''],
        ['forced', 'YES', '', 'NEVER', 1, 'textfield', '{"dsRequired":true}', '', 'parent'],
        ['suppressed', 'NO', '', 'NEVER', 1, 'textfield', '{"dsRequired":false}', '', ''],
        ['existing_tpl', 'NO', '', 'NEVER', 1, 'textfield', '{"afterLabelTextTpl":"existing","allowBlank":true}', '', ''],
        ['array_tpl', 'NO', '', 'NEVER', 1, 'textfield', '{"afterLabelTextTpl":["first","second"]}', '', ''],
        ['null_tpl', 'NO', '', 'NEVER', 1, 'textfield', '{"afterLabelTextTpl":null}', '', ''],
        ['group_required', 'NO', '', 'NEVER', 1, 'textfield', null, 'combined', ''],
        ['group_optional', 'YES', '', 'NEVER', 1, 'textfield', null, 'combined', ''],
        ['group_forced', 'YES', '', 'NEVER', 1, 'textfield', '{"dsRequired":true}', 'combined', 'parent'],
    ];
    $column = $db->prepare('INSERT INTO ds_column VALUES (?, ?, ?, 1, ?, ?, ?, ?)');
    $label = $db->prepare("INSERT INTO ds_column_form_label VALUES
        (?, ?, 'DE', ?, ?, 'General/Fields', ?, 0, 1, 1, 1, ?)");
    $config = $db->prepare('INSERT INTO ds_form_field_additional_config VALUES (?, ?, ?)');
    $table = 'example';
    foreach ($rows as $position => [$name, $nullable, $default, $generated, $writable, $xtype, $json, $group, $reference]) {
        $column->bind_param('sssisss', $table, $name, $nullable, $writable, $generated, $default, $reference);
        $column->execute();
        $label->bind_param('ssssis', $table, $name, $name, $xtype, $position, $group);
        $label->execute();
        if ($json !== null) {
            $config->bind_param('sss', $table, $name, $json);
            $config->execute();
        }
    }

    $source = file_get_contents(__DIR__ . '/../src/sql/main/500-ui/060-form/064.view_ds_formfieldgroups.sql');
    $start = strpos($source, 'create or replace view view_ds_formfieldgroups as');
    checkRequired($start !== false, 'Form field view not found');
    $db->query(substr($source, $start));

    $result = $db->query('SELECT column_name, c, jsfield FROM view_ds_formfieldgroups');
    $fields = [];
    $group = null;
    while ($row = $result->fetch_assoc()) {
        $field = json_decode($row['jsfield'], true, 512, JSON_THROW_ON_ERROR);
        if ((int)$row['c'] > 1) $group = $field;
        else $fields[$row['column_name']] = $field;
    }

    foreach (['required', 'required_fk', 'forced', 'existing_tpl', 'array_tpl', 'null_tpl'] as $name) {
        checkRequired(str_contains(json_encode($fields[$name]['afterLabelTextTpl'] ?? ''), 'ds-required-marker'), "$name should be marked");
    }
    foreach (['nullable_fk', 'defaulted', 'zero_default', 'serial', 'generated', 'readonly', 'display', 'suppressed'] as $name) {
        checkRequired(!isset($fields[$name]['afterLabelTextTpl']), "$name should not be marked");
    }
    checkRequired($fields['existing_tpl']['afterLabelTextTpl'][0] === 'existing', 'Existing label template was lost');
    checkRequired(array_slice($fields['array_tpl']['afterLabelTextTpl'], 0, 2) === ['first', 'second'], 'Existing label template array was lost');
    checkRequired(count($fields['null_tpl']['afterLabelTextTpl']) === 1, 'Null label template was not replaced');
    checkRequired($fields['existing_tpl']['allowBlank'] === true, 'Existing validation config was changed');
    checkRequired($fields['required']['fieldLabel'] === 'required', 'Field label must remain unchanged');
    checkRequired($group !== null, 'Grouped fields not generated');
    checkRequired(substr_count($group['fieldLabel'], 'ds-required-marker') === 2, 'Grouped field markers are incorrect');
    checkRequired(str_contains($group['fieldLabel'], 'group_required <span'), 'Required grouped field is not marked');
    checkRequired(str_contains($group['fieldLabel'], 'group_optional |'), 'Optional grouped field was marked');
    checkRequired(str_contains($group['fieldLabel'], 'group_forced <span'), 'Overridden grouped field is not marked');
    checkRequired(count($group['items']) === 3, 'Grouped fields were lost');

    $db->query('CREATE TABLE ds (table_name VARCHAR(128), title VARCHAR(128))');
    $db->query('CREATE TABLE ds_reference_tables (table_name VARCHAR(128), reference_table_name VARCHAR(128), active INT)');
    $db->query('CREATE TABLE view_ds_formtabs_pertable (table_name VARCHAR(128), js JSON)');
    $db->query("CREATE FUNCTION doublequote(value TEXT) RETURNS TEXT DETERMINISTIC RETURN JSON_QUOTE(value)");
    $db->query("INSERT INTO ds VALUES ('example', 'Example')");
    $db->query("INSERT INTO view_ds_formtabs_pertable VALUES ('example', '[]')");
    $source = file_get_contents(__DIR__ . '/../src/sql/main/500-ui/060-form/066.view_ds_form.sql');
    $start = strpos($source, 'create or replace view view_ds_form_requires as');
    $end = strpos($source, ';', $start);
    checkRequired($start !== false && $end !== false, 'Form requires view not found');
    $db->query(substr($source, $start, $end - $start));
    $start = strpos($source, 'create or replace view view_ds_form as', $end);
    checkRequired($start !== false, 'Form view not found');
    $db->query(substr($source, $start));
    $form = $db->query("SELECT js FROM view_ds_form WHERE table_name = 'example'")->fetch_assoc()['js'];
    checkRequired(str_contains($form, 'ds-required-legend'), 'Form legend not generated');
    checkRequired(str_contains($form, 'Pflichtfeld'), 'Form legend text not generated');
    echo "Form required-field integration test passed\n";
} finally {
    $db->query("DROP DATABASE `$schema`");
    $db->close();
}
