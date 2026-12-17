<?php

namespace Tualo\Office\DS\Routes\DS;

use Exception;
use Tualo\Office\Basic\TualoApplication as App;
use Tualo\Office\Basic\Route;
use Tualo\Office\Basic\IRoute;
use Tualo\Office\DS\DSReadRoute;
use Tualo\Office\DS\DSTable;
use Tualo\Office\DS\ErrorLogger;
use Tualo\Office\DS\Routes\DSBase;
use Tualo\Office\DS\Routes\DefaultExpectedFields;
use Tualo\Office\DS\Scopes\DSReadScope;
use Tualo\Office\DSX\Read\StreamResponse;


class Read extends DSBase
{
    public static function scope(): string
    {
        return DSReadScope::identifier();
    }

    public static function register()
    {
        Route::add('/ds/(?P<tablename>\w+)/permissions', function ($matches) {
            $tablename = $matches['tablename'];
            $db = null;
            header('Cache-Control: no-store');
            App::contenttype('application/json');
            Route::$finished = true;
            try {
                self::assertTableScope(self::scope(), $tablename);
                $db = App::get('session')->getDB();
                $row = $db->singleRow(
                    'select coalesce(max(ds_access.`append` = 1), 0) as `append`,
                            coalesce(max(ds_access.`write` = 1), 0) as `write`,
                            coalesce(max(ds_access.`delete` = 1), 0) as `delete`
                     from ds_access
                     join view_session_groups on ds_access.role = view_session_groups.`group`
                     where ds_access.table_name = {tablename}',
                    ['tablename' => $tablename]
                );
                if ($row === false) {
                    throw new \RuntimeException('Datenstammrechte konnten nicht geladen werden.');
                }
                App::result('permissions', [
                    'append' => (int)$row['append'] === 1,
                    'write' => (int)$row['write'] === 1,
                    'delete' => (int)$row['delete'] === 1,
                ]);
                App::result('success', true);
            } catch (\Throwable $e) {
                http_response_code($e->getCode() === 15403 ? 403 : 500);
                ErrorLogger::log($db, 'permissions', $tablename, $e);
                App::result('success', false);
                App::result('msg', 'Datenstammrechte konnten nicht geladen werden.');
            }
        }, ['get'], true, [], self::scope());

        Route::add('/ds/(?P<tablename>\w+)/read', function ($matches) {
            $startTime = microtime(true);
            $tablename = $matches['tablename'];
            $db = null;
            $readInvoked = false;
            App::result('n', false);
            try {
                self::assertTableScope(self::scope(), $tablename);
                $db = App::get('session')->getDB();
                $request = $_REQUEST;
                if (!isset($request['request_options'])) {
                    $request['request_options'] = [];
                }
                $request['tablename'] = $tablename;
                if (!isset($request['count'])) $request['count'] = 0;
                if (!isset($request['comibedfieldname'])) $request['comibedfieldname'] = 0;
                $db->direct('set @request_options = {request_options};', ['request_options' => json_encode($request['request_options'])]);

                if (isset($request['reference'])) {
                    if (is_string($request['reference'])) {
                        App::setDatabaseRequestParameter(json_decode($request['reference'], true));
                    }
                }


                $sql = "select count(*) c from ds where table_name = 'ds_ftsearch_" . $tablename . "'";
                $count = (int)$db->singleValue($sql, [], 'c');
                if (!isset($request['fulltext'])) {

                    if ($count > 0 && !isset($request['query'])) {
                        $request['filter_by_search'] = 1;
                        $request['fulltext'] = 2;


                        if (isset($request['search'])) {
                            $wordCount = str_word_count($request['search'], 0, '+-_!');
                            if ($wordCount == 1) {
                                // suche über das klassiche suchfeld
                                unset($request['fulltext']);
                            }
                        }
                    }
                }

                if ($count === 0) {
                    unset($request['fulltext']);
                }

                $readInvoked = true;
                StreamResponse::send($db, $request, fn() => ['ft_count' => $count, 'execution_time' => microtime(true) - $startTime]);
                // response is sent, other routes for this path must not answer again
                return true;
            } catch (\Throwable $e) {
                if ($e->getCode() == 15403) {
                    http_response_code(403);
                }
                if (!$readInvoked || !class_exists(\Tualo\Office\DSX\ErrorLogger::class)) {
                    ErrorLogger::log($db, 'read', $tablename, $e);
                }
                App::result('success', false);
                App::result('last_sql', $db->last_sql ?? null);
                App::result('msg', $e->getMessage());
            }
            $endTime = microtime(true);
            App::result('execution_time', $endTime - $startTime);
            App::contenttype('application/json');
        }, ['get', 'post'], true, [
            'errorOnUnexpected' => false,
            'errorOnInvalid' => false,
            'fields' => DefaultExpectedFields::$Fields
        ], self::scope());


        Route::add('/.ds/(?P<tablename>\w+)/read', function ($matches) {
            $startTime = microtime(true);
            $tablename = $matches['tablename'];
            $db = null;
            ini_set('memory_limit', '8G');
            try {
                self::assertTableScope(self::scope(), $tablename);
                $db = App::get('session')->getDB();
                $db->tinyIntAsBoolean(true);
                self::setRequestParameter();
                //$db->direct('SET SESSION group_concat_max_len = 4294967295;');

                $input = json_decode(file_get_contents('php://input'), true);
                if (is_null($input)) {
                    $input = $_REQUEST;
                }


                if (!isset($input['request_options'])) {
                    $input['request_options'] = [];
                }
                $db->direct('set @request_options = {request_options};', ['request_options' => json_encode($input['request_options'])]);


                if (isset($input['filter_by_search']) && ($input['filter_by_search'] == 1) && !isset($input['fulltext'])) {
                    $sql = "select count(*) c from ds where table_name = 'ds_ftsearch_" . $tablename . "'";
                    $count = $db->singleValue($sql, [], 'c');
                    if ($count > 0) {
                        $input['filter_by_search'] = 2;
                        $input['fulltext'] = 2;
                    }
                }

                if (isset($input['search'])) {
                    $input['search'] = self::sanitizeInput($input['search']);
                }

                // fields is allways expected to include __id
                /*if (isset($input['fields'])) {
                    if (is_string($input['fields'])) {
                        $input['fields'] = json_decode($input['fields'], true);
                        $input['fields'][] = '__id';
                        $input['fields'] = json_encode(array_unique($input['fields']));
                    }
                }*/
                $read = DSReadRoute::read($db, $tablename, $input);
                App::result('fields', $input);
                App::result('data', $read['data']);
                App::result('total', $read['total']);
                App::result('input', $input);

                App::result('scope', self::scope());



                App::result('success', true);
            } catch (\Throwable $e) {
                App::result('success', false);
                ErrorLogger::log($db, 'read', $tablename, $e);
                // App::result('last_sql', $db->last_sql);
                if ($e->getCode() == 15403) {
                    http_response_code(403);
                }
                App::result('code', $e->getCode());
                App::result('msg', $e->getMessage());
            }

            Route::$finished = true;
            $endTime = microtime(true);
            App::result('execution_time', $endTime - $startTime);
            App::contenttype('application/json');
        }, ['get', 'post'], true, [
            'errorOnUnexpected' => false,
            'errorOnInvalid' => false,
            'fields' => DefaultExpectedFields::$Fields
        ], self::scope());


        Route::add('/ds/(?P<tablename>\w+)/read/(?P<id>.+)', function ($matches) {
            $tablename = $matches['tablename'];
            $db = null;
            ini_set('memory_limit', '8G');
            try {
                self::assertTableScope(self::scope(), $tablename);
                $db = App::get('session')->getDB();
                $db->tinyIntAsBoolean(true);
                self::setRequestParameter();
                // $db->direct('SET SESSION group_concat_max_len = 4294967295;');
                // $db->direct( 'SET GLOBAL max_allowed_packet = 50331648 ' . (48 * 1024 * 1024) );
                //$read = DSReadRoute::read($db, $tablename, $_REQUEST);
                $table = new DSTable($db, $tablename);
                $read = $table->f('__id', 'eq', $matches['id'])->get();
                if ($table->error()) {
                    App::result('success', false);
                    App::result('msg', $table->errorMessage());
                    Route::$finished = true;
                    App::contenttype('application/json');
                    return;
                }


                App::result('data', $read);
                //App::result('total', $read['total']);
                App::result('success', true);
            } catch (\Throwable $e) {
                App::result('success', false);
                App::result('code', $e->getCode());
                if ($e->getCode() == 15403) {
                    http_response_code(403);
                }
                ErrorLogger::log($db, 'read', $tablename, $e);
                App::result('msg', $e->getMessage());
                //App::result('dq', implode("\n",$GLOBALS['debug_query']));

            }

            Route::$finished = true;
            App::contenttype('application/json');
        }, ['get'], true, [], self::scope());
    }
}
