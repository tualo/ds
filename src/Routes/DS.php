<?php

namespace Tualo\Office\DS\Routes;

use Exception;
use Tualo\Office\Basic\TualoApplication as App;
use Tualo\Office\Basic\Route;
use Tualo\Office\Basic\IRoute;
use Tualo\Office\DS\DSReadRoute;
use Tualo\Office\DS\DSTable;
use Tualo\Office\DSX\Read\RestApiGet;


class DS extends \Tualo\Office\Basic\RouteWrapper
{
    private static function reportWriteError(DSTable $table): void
    {
        $code = $table->errorCode();
        if ($code === 15403) http_response_code(403);
        App::result('code', $code);
        App::result('msg', $table->errorMessage());
    }

    public static function readWrittenRows($db, string $tablename, array $result): array
    {
        $written = $result['data'] ?? [];
        $ids = [];
        foreach ($written as $row) {
            if (isset($row['__id']) && is_scalar($row['__id'])) {
                $ids[] = (string)$row['__id'];
            }
        }
        $ids = array_values(array_unique($ids));
        if (count($ids) === 0) return [];

        $read = RestApiGet::read($db, [
            'tablename' => $tablename,
            'start' => 0,
            'limit' => count($ids),
            'comibedfieldname' => 0,
            'filter' => [[
                'property' => '__id',
                'operator' => 'in',
                'value' => $ids,
            ]],
        ]);

        $rowsById = [];
        foreach ($read['data'] ?? [] as $row) {
            if (isset($row['__id'])) $rowsById[(string)$row['__id']] = $row;
        }

        $rows = [];
        foreach ($written as $writtenRow) {
            $id = isset($writtenRow['__id']) && is_scalar($writtenRow['__id'])
                ? (string)$writtenRow['__id']
                : null;
            if (is_null($id) || !isset($rowsById[$id])) continue;
            $row = $rowsById[$id];
            $row['__clientid'] = $writtenRow['__clientid'] ?? null;
            $rows[] = $row;
        }
        return $rows;
    }

    const DefaultExpectedFields  = [
        'page' => [
            'required' => false,
            'type' => 'int',
            'min' => 0,
            'max' => 10000000
        ],
        'start' => [
            'required' => false,
            'type' => 'int',
            'min' => 0,
            'max' => 10000000
        ],

        'limit' => [
            'required' => false,
            'type' => 'int',
            'min' => 0,
            'max' => 10000000
        ],
        'sort' => [
            'required' => false,
            'type' => 'array|string',
        ],
        'filter' => [
            'required' => false,
            'type' => 'array|string',
        ],

        'filter_by_search' => [
            'required' => false,
            'type' => 'int',
            'min' => 0,
            'max' => 2
        ],

        'search' => [
            'required' => false,
            'type' => 'string',
            'minlength' => 0,
            'maxlength' => 1000
        ],
        'fulltext' => [
            'required' => false,
            'type' => 'int',
            'min' => 0,
            'max' => 2
        ],
        'concat_set_table' => [
            'required' => false,
            'type' => 'int',
            'min' => 0,
            'max' => 1
        ],
        'tablename' => [
            'required' => false,
            'type' => 'string',
            'minlength' => 1,
            'maxlength' => 128,
            'pattern' => '/^[a-zA-Z0-9_]+$/'
        ],
        'query' => [
            'required' => false,
            'type' => 'string',
            'minlength' => 0,
            'maxlength' => 10000
        ],
        'reference' => [
            'required' => false,
            'type' => 'string',
            'minlength' => 0,
            'maxlength' => 10000
        ],
        '_dc' => [
            'required' => false,
            'type' => 'string',
            'minlength' => 0,
            'maxlength' => 10000
        ],
    ];

    private static function sanitizeInput($input)
    {
        return preg_replace('/[\'";#]/', '', $input);
    }

    public static function setRequestParameter()
    {
        $db = App::get('session')->getDB();
        if (isset($_REQUEST['query_parameter'])) {
            $json = json_decode($_REQUEST['query_parameter'], true);
            if (!is_null($json)) {
                $db->execute('set @request_parameter={request_parameter}', [
                    'request_parameter' => json_encode($json)
                ]);
            }
        }
    }

    public static function register()
    {


        Route::add('/ds/(?P<tablename>\w+)/update', function ($matches) {
            App::contenttype('application/json');

            $db = App::get('session')->getDB();

            $tablename = $matches['tablename'];
            $table = null;
            try {
                $db->tinyIntAsBoolean(true);
                // $db->direct('SET SESSION group_concat_max_len = 4294967295;');
                self::setRequestParameter();

                $input = json_decode(file_get_contents('php://input'), true);

                if (is_null($input)) throw new Exception("Error Processing Request", 1);
                $table = new DSTable($db, $tablename);
                $o = [];
                if ($db->singleValue('select ifnull(read_table,"") v from ds where table_name = {tablename} and use_insert_for_update=1', ['tablename' => $tablename], 'v') != '') {
                    $o = ['useInsertUpdate' => true];
                }

                App::result('line', __LINE__);

                App::logger('dstable')->debug('Input for update: ' . json_encode($input));
                if (($result = $table->update($input, $o)) !== false) {
                    App::logger('dstable')->debug('After update');

                    if ($table->error()) {
                        throw new \Exception($table->errorMessage());
                    }
                    App::result('warnings', $table->warnings());
                    App::result('moreResults', $table->moreResults());
                    // App::deferredTrigger();
                    // if (isset($result['data'])) App::result('data', $table->prepareRecords($result['data']));
                    App::result('success', true);
                    App::result('result', $result);
                    App::logger('dstable')->debug('Result after update: ' . json_encode($result));
                    App::result('data', self::readWrittenRows($db, $tablename, $result));
                    App::logger('dstable')->debug('Update with result: ' . json_encode($result));
                } else {

                    App::result('success', false);

                    if (!is_null($table)) {
                        App::result('warnings', $table->warnings());
                        App::result('moreResults', $table->moreResults());
                    }

                    self::reportWriteError($table);
                }
            } catch (\Exception $e) {
                App::result('success', false);
                App::result('code', $e->getCode());
                if ($e->getCode() === 15403) http_response_code(403);
                App::logger('dstable')->error($e->getMessage(), [
                    'operation' => 'update',
                    'tablename' => $tablename,
                    'code' => $e->getCode(),
                ]);
                App::result('msg', $e->getMessage());
            }
            Route::$finished = true;
        }, ['post'], true);

        Route::add('/ds/(?P<tablename>\w+)/create', function ($matches) {
            App::contenttype('application/json');

            $db = App::get('session')->getDB();

            $tablename = $matches['tablename'];
            try {
                $db->tinyIntAsBoolean(true);
                // $db->direct('SET SESSION group_concat_max_len = 4294967295;');
                self::setRequestParameter();

                $input = json_decode(file_get_contents('php://input'), true);
                if (is_null($input)) throw new Exception("Error Processing Request", 1);
                $table = new DSTable($db, $tablename);
                if (($result = $table->insert($input)) !== false) {
                    if ($table->error()) {
                        throw new \Exception($table->errorMessage());
                    }

                    App::result('warnings', $table->warnings());
                    App::result('moreResults', $table->moreResults());




                    App::deferredTrigger();
                    App::result('success', true);
                    App::result('data', self::readWrittenRows($db, $tablename, $result));
                } else {
                    App::result('success', false);
                    App::result('warnings', $table->warnings());
                    App::result('moreResults', $table->moreResults());
                    self::reportWriteError($table);
                }
            } catch (\Exception $e) {
                App::result('success', false);
                App::result('code', $e->getCode());
                if ($e->getCode() === 15403) http_response_code(403);
                App::logger('dstable')->error($e->getMessage(), [
                    'operation' => 'create',
                    'tablename' => $tablename,
                    'code' => $e->getCode(),
                ]);
                App::result('msg', $e->getMessage());
            }
            Route::$finished = true;
        }, ['post'], true);


        Route::add('/ds/(?P<tablename>\w+)/delete', function ($matches) {
            App::contenttype('application/json');

            $db = App::get('session')->getDB();
            $tablename = $matches['tablename'];
            try {
                $db->tinyIntAsBoolean(true);
                // $db->direct('SET SESSION group_concat_max_len = 4294967295;');
                self::setRequestParameter();

                $input = json_decode(file_get_contents('php://input'), true);
                if (is_null($input)) throw new Exception("Error Processing Request", 1);
                $table = new DSTable($db, $tablename);
                if ($table->delete($input) !== false) {
                    if ($table->error()) {
                        throw new \Exception($table->errorMessage());
                    }
                    App::deferredTrigger();
                    App::result('success', true);
                } else {
                    App::result('success', false);
                    self::reportWriteError($table);
                }
            } catch (\Exception $e) {
                App::result('success', false);
                App::result('code', $e->getCode());
                if ($e->getCode() === 15403) http_response_code(403);
                App::logger('dstable')->error($e->getMessage(), [
                    'operation' => 'delete',
                    'tablename' => $tablename,
                    'code' => $e->getCode(),
                ]);
                App::result('msg', $e->getMessage());
            }
            Route::$finished = true;
        }, ['post'], true);


        Route::add('/ds/(?P<tablename>\w+)', function ($matches) {
            App::contenttype('application/json');

            $db = App::get('session')->getDB();
            $tablename = $matches['tablename'];
            try {
                $db->tinyIntAsBoolean(true);
                // $db->direct('SET SESSION group_concat_max_len = 4294967295;');

                $input = json_decode(file_get_contents('php://input'), true);
                if (is_null($input)) throw new Exception("Error Processing Request", 1);
                $table = new DSTable($db, $tablename);
                if ($table->delete($input) !== false) {
                    if ($table->error()) {
                        throw new \Exception($table->errorMessage());
                    }
                    App::deferredTrigger();
                    App::result('success', true);
                } else {
                    App::result('success', false);
                    self::reportWriteError($table);
                }
            } catch (\Exception $e) {
                App::result('success', false);
                App::result('code', $e->getCode());
                if ($e->getCode() === 15403) http_response_code(403);
                App::logger('dstable')->error($e->getMessage(), [
                    'operation' => 'delete',
                    'tablename' => $tablename,
                    'code' => $e->getCode(),
                ]);
                App::result('msg', $e->getMessage());
            }
            Route::$finished = true;
        }, ['delete'], true);
    }
};
