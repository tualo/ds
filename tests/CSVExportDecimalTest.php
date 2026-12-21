<?php

use Tualo\Office\DS\DSExporterHelper;

require dirname(__DIR__) . '/src/DSExporterHelper.php';

$path = tempnam(sys_get_temp_dir(), 'ds-csv-decimal-');
if ($path === false) {
    throw new RuntimeException('Could not create CSV test file');
}
$filename = basename($path);
$directory = dirname($path) . '/';
$columns = ['ust_bestimmung' => ['label' => 'USt.', 'data_type' => 'decimal']];
$export = static function (array $rows) use ($columns, $directory, &$filename): void {
    DSExporterHelper::exportDataToXSLX_CsvWriter(null, 'fixture', $columns, $rows, $directory, $filename, $columns);
};

try {
    $export([
        ['ust_bestimmung' => '19,00'],
        ['ust_bestimmung' => '-1.234,567'],
        ['ust_bestimmung' => '1234.5'],
        ['ust_bestimmung' => null],
    ]);
    $expected = "USt.\n19,00\n-1.234,57\n1.234,50\n\n";
    if (file_get_contents($path) !== $expected) {
        throw new RuntimeException('CSV export did not preserve decimal values and empty cells');
    }

    try {
        $export([['ust_bestimmung' => '1.23,00']]);
        throw new LogicException('Malformed localized decimal was accepted');
    } catch (RuntimeException $exception) {
        if (!str_contains($exception->getMessage(), 'fixture.ust_bestimmung')) {
            throw $exception;
        }
    }
} finally {
    unlink($path);
}

echo "CSV decimal export tests passed\n";
