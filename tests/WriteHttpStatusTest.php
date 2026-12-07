<?php

namespace Tualo\Office\Basic {
    class RouteWrapper {}
    class Route
    {
        public static array $handlers = [];
        public static bool $finished = false;
        public static function add(string $path, callable $handler, array $methods, bool $authenticated): void
        {
            self::$handlers[$path] = $handler;
        }
    }
    class TualoApplication
    {
        public static array $response = [];
        public static function get(string $key): object
        {
            return new class {
                public function getDB(): object
                {
                    return new class {
                        public function tinyIntAsBoolean(bool $value): void {}
                        public function singleValue(string $sql, array $params, string $key): string { return ''; }
                        public function getWarnings(): array { return []; }
                    };
                }
            };
        }
        public static function result(string $key, mixed $value): void { self::$response[$key] = $value; }
        public static function contenttype(string $value): void {}
        public static function deferredTrigger(): void {}
        public static function logger(string $name): object
        {
            return new class {
                public function debug(string $message): void {}
                public function error(string $message, array $context = []): void {}
            };
        }
    }
}

namespace Tualo\Office\DSX {
    class ErrorLogger
    {
        public static function log(mixed $db, string $operation, string $tablename, \Throwable $error): void {}
    }
}

namespace Tualo\Office\DSX\Write {
    class RestApiSet
    {
        public static function write(mixed $db, array $request): array
        {
            $mode = $request['data'][0]['mode'];
            if ($mode === 'denied') throw new \Exception('Sie haben kein Recht zum Ändern für `stimmzettel`.', 15403);
            if ($mode === 'other') throw new \Exception('Duplicate entry', 1062);
            return ['data' => $mode === 'read-denied' ? [['__id' => '1']] : []];
        }
    }
}

namespace Tualo\Office\DSX\Read {
    class RestApiGet
    {
        public static function read(mixed $db, array $request): array
        {
            throw new \Exception('Sie haben kein Leserecht.', 15403);
        }
    }
}

namespace {
    use Tualo\Office\Basic\Route;
    use Tualo\Office\Basic\TualoApplication as App;
    use Tualo\Office\DS\Routes\DS;

    require_once dirname(__DIR__) . '/src/ErrorLogger.php';
    require_once dirname(__DIR__) . '/src/DSTable.php';
    require_once dirname(__DIR__) . '/src/Routes/DS.php';

    if (PHP_SAPI === 'cli-server') {
        DS::register();
        $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
        $suffix = substr($path, strlen('/ds/stimmzettel'));
        $route = '/ds/(?P<tablename>\w+)' . $suffix;
        Route::$handlers[$route](['tablename' => 'stimmzettel']);
        header('Content-Type: application/json');
        echo json_encode(App::$response);
        return;
    }

    function check(bool $condition, string $message): void
    {
        if (!$condition) throw new \RuntimeException($message);
    }

    function request(string $address, string $method, string $suffix, string $mode): array
    {
        $connection = stream_socket_client('tcp://' . $address, $errno, $error, 2);
        if ($connection === false) throw new \RuntimeException($error, $errno);
        $body = json_encode([['mode' => $mode]], JSON_THROW_ON_ERROR);
        fwrite($connection, "$method /ds/stimmzettel$suffix HTTP/1.1\r\nHost: $address\r\n" .
            "Content-Type: application/json\r\nContent-Length: " . strlen($body) . "\r\nConnection: close\r\n\r\n" . $body);
        $response = stream_get_contents($connection);
        fclose($connection);
        check($response !== false && str_contains($response, "\r\n\r\n"), 'Invalid HTTP response');
        [$headers, $content] = explode("\r\n\r\n", $response, 2);
        return [(int)explode(' ', $headers)[1], json_decode($content, true, 512, JSON_THROW_ON_ERROR)];
    }

    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $error);
    if ($socket === false) throw new \RuntimeException($error, $errno);
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    $process = proc_open([PHP_BINARY, '-S', $address, __FILE__], [
        0 => ['file', '/dev/null', 'r'],
        1 => ['file', '/dev/null', 'w'],
        2 => ['file', '/dev/null', 'w'],
    ], $pipes);
    if (!is_resource($process)) throw new \RuntimeException('Could not start test server');

    try {
        $ready = false;
        for ($i = 0; $i < 100; $i++) {
            $connection = @stream_socket_client('tcp://' . $address, $errno, $error, 0.1);
            if ($connection !== false) {
                fclose($connection);
                $ready = true;
                break;
            }
            usleep(20000);
        }
        check($ready, 'Test server did not start');
        foreach ([
            ['POST', '/update'],
            ['POST', '/create'],
            ['POST', '/delete'],
            ['DELETE', ''],
        ] as [$method, $suffix]) {
            foreach (['denied', 'other', 'success'] as $mode) {
                [$status, $response] = request($address, $method, $suffix, $mode);
                check($status === ($mode === 'denied' ? 403 : 200), "$method $suffix $mode returned $status");
                check($response['success'] === ($mode === 'success'), "$method $suffix $mode returned wrong success");
                if ($mode !== 'success') {
                    check($response['code'] === ($mode === 'denied' ? 15403 : 1062), "$method $suffix $mode lost the error code");
                }
            }
        }
        foreach (['/update', '/create'] as $suffix) {
            [$status, $response] = request($address, 'POST', $suffix, 'read-denied');
            check($status === 403 && $response['code'] === 15403, "$suffix lost read permission error");
        }
        echo "Write HTTP status tests passed\n";
    } finally {
        proc_terminate($process);
        proc_close($process);
    }
}
