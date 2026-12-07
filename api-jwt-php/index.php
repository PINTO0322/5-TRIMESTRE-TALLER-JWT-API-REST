<?php

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

use Firebase\JWT\JWT;
use Firebase\JWT\Key;

header('Content-Type: application/json; charset=UTF-8');

function responder(int $estado, array $contenido): never
{
    http_response_code($estado);

    echo json_encode(
        ['success' => $estado < 400, 'status' => $estado] + $contenido,
        JSON_UNESCAPED_UNICODE
    );

    exit;
}

function errorApi(int $estado, string $error, string $mensaje): never
{
    responder($estado, ['error' => $error, 'message' => $mensaje]);
}

function leerCuerpo(): array
{
    try {
        $datos = json_decode(
            file_get_contents('php://input'),
            true,
            512,
            JSON_THROW_ON_ERROR
        );
    } catch (JsonException) {
        errorApi(400, 'Bad Request', 'El cuerpo debe ser un JSON válido');
    }

    if (!is_array($datos) || array_is_list($datos)) {
        errorApi(400, 'Bad Request', 'Envía un objeto JSON con los datos');
    }

    return $datos;
}

function guardarTareas(string $archivo, array $tareas): void
{
    $contenido = json_encode(
        $tareas,
        JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
    ) . PHP_EOL;

    $temporal = $archivo . '.tmp';

    if (@file_put_contents($temporal, $contenido) !== strlen($contenido)
        || !@rename($temporal, $archivo)
    ) {
        throw new RuntimeException('No se pudieron guardar las tareas');
    }
}

$metodo = $_SERVER['REQUEST_METHOD'];
$ruta = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$archivo = __DIR__ . '/data.json';
$clave = getenv('JWT_SECRET_PHP');

if ($clave === false || strlen($clave) < 32) {
    errorApi(500, 'Internal Server Error', 'Falta configurar JWT_SECRET_PHP');
}

if ($metodo === 'POST' && $ruta === '/index.php/login') {
    $datos = leerCuerpo();

    if (($datos['username'] ?? null) !== 'admin'
        || ($datos['password'] ?? null) !== '123456'
    ) {
        errorApi(401, 'Unauthorized', 'Credenciales inválidas');
    }

    $ahora = time();
    $token = JWT::encode([
        'userId' => 1,
        'username' => 'admin',
        'role' => 'administrador',
        'iat' => $ahora,
        'exp' => $ahora + 3600,
    ], $clave, 'HS256');

    responder(200, [
        'message' => 'Autenticación exitosa. Token generado.',
        'token' => $token,
    ]);
}

if (!preg_match('#^/index\.php/tareas(?:/([1-9][0-9]*))?$#D', $ruta ?? '', $partes)) {
    errorApi(404, 'Not Found', 'Ruta no encontrada');
}

$autorizacion = $_SERVER['HTTP_AUTHORIZATION'] ?? '';

if (!preg_match('/^Bearer\s+(\S+)$/iD', $autorizacion, $partesToken)) {
    errorApi(401, 'Unauthorized', 'Envía el token en Authorization como Bearer Token');
}

try {
    JWT::decode($partesToken[1], new Key($clave, 'HS256'));
} catch (UnexpectedValueException | InvalidArgumentException) {
    errorApi(401, 'Unauthorized', 'Token inválido o expirado');
}

$id = isset($partes[1]) ? filter_var($partes[1], FILTER_VALIDATE_INT) : null;

if ($id === false) {
    errorApi(400, 'Bad Request', 'El ID debe ser un número entero válido');
}

$permitidos = $id === null ? ['GET', 'POST'] : ['PUT', 'DELETE'];

if (!in_array($metodo, $permitidos, true)) {
    header('Allow: ' . implode(', ', $permitidos));
    errorApi(405, 'Method Not Allowed', 'Método no permitido para esta ruta');
}

try {
    $contenido = @file_get_contents($archivo);

    if ($contenido === false) {
        throw new RuntimeException('No se pudieron leer las tareas');
    }

    $tareas = json_decode($contenido, true, 512, JSON_THROW_ON_ERROR);

    if (!is_array($tareas) || !array_is_list($tareas)) {
        throw new RuntimeException('El archivo de tareas tiene un formato incorrecto');
    }

    if ($metodo === 'GET') {
        responder(200, [
            'message' => 'Tareas consultadas correctamente',
            'total' => count($tareas),
            'data' => $tareas,
        ]);
    }

    if ($metodo === 'POST') {
        $datos = leerCuerpo();
        $titulo = $datos['titulo'] ?? null;

        if (!is_string($titulo) || trim($titulo) === '') {
            errorApi(400, 'Bad Request', 'El campo titulo es obligatorio');
        }

        $tarea = [
            'id' => max([0, ...array_column($tareas, 'id')]) + 1,
            'titulo' => trim($titulo),
            'completado' => false,
        ];

        $tareas[] = $tarea;
        guardarTareas($archivo, $tareas);

        responder(201, ['message' => 'Tarea creada con éxito', 'data' => $tarea]);
    }

    $indice = array_search($id, array_column($tareas, 'id'), true);

    if ($indice === false) {
        errorApi(404, 'Not Found', "No se encontró la tarea con ID {$id}");
    }

    if ($metodo === 'DELETE') {
        [$tarea] = array_splice($tareas, $indice, 1);
        guardarTareas($archivo, $tareas);

        responder(200, ['message' => 'Tarea eliminada correctamente', 'data' => $tarea]);
    }

    $datos = leerCuerpo();
    $cambiaTitulo = array_key_exists('titulo', $datos);
    $cambiaEstado = array_key_exists('completado', $datos);

    if (!$cambiaTitulo && !$cambiaEstado) {
        errorApi(400, 'Bad Request', 'Envía titulo, completado o ambos');
    }

    if ($cambiaTitulo) {
        if (!is_string($datos['titulo']) || trim($datos['titulo']) === '') {
            errorApi(400, 'Bad Request', 'El campo titulo debe contener texto');
        }
        $tareas[$indice]['titulo'] = trim($datos['titulo']);
    }

    if ($cambiaEstado) {
        if (!is_bool($datos['completado'])) {
            errorApi(400, 'Bad Request', 'El campo completado debe ser true o false');
        }
        $tareas[$indice]['completado'] = $datos['completado'];
    }

    guardarTareas($archivo, $tareas);

    responder(200, [
        'message' => 'Tarea actualizada correctamente',
        'data' => $tareas[$indice],
    ]);
} catch (JsonException | RuntimeException) {
    errorApi(500, 'Internal Server Error', 'No se pudieron procesar las tareas');
}