const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { randomBytes } = require('node:crypto');
const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const path = require('node:path');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || randomBytes(32);
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json());
app.use(cors());

function leerTareas() {
    return JSON.parse(readFileSync(DATA_FILE, 'utf8'));
}

function guardarTareas(tareas) {
    const archivoTemporal = `${DATA_FILE}.tmp`;
    const contenido = `${JSON.stringify(tareas, null, 2)}\n`;

    writeFileSync(archivoTemporal, contenido, 'utf8');
    renameSync(archivoTemporal, DATA_FILE);
}

app.post('/api/login', (req, res) => {
    const { username, password } = req.body ?? {};

    if (username !== 'admin' || password !== '123456') {
        return res.status(401).json({
            success: false,
            status: 401,
            error: 'Unauthorized',
            message: 'Credenciales inválidas'
        });
    }

    const token = jwt.sign(
        { userId: 1, username, role: 'administrador' },
        JWT_SECRET,
        { algorithm: 'HS256', expiresIn: '1h' }
    );

    return res.status(200).json({
        success: true,
        status: 200,
        message: 'Autenticación exitosa. Token generado.',
        token
    });
});

function verificarToken(req, res, next) {
    const authorization = req.get('Authorization') ?? '';
    const coincidencia = /^Bearer\s+(\S+)$/i.exec(authorization);

    if (!coincidencia) {
        return res.status(401).json({
            success: false,
            status: 401,
            error: 'Unauthorized',
            message: 'Envía el token en Authorization: Bearer <token>'
        });
    }

    try {
        jwt.verify(coincidencia[1], JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
        return res.status(401).json({
            success: false,
            status: 401,
            error: 'Unauthorized',
            message: 'Token inválido o expirado'
        });
    }

    next();
}

app.get('/api/tareas', verificarToken, (req, res) => {
    try {
        return res.status(200).json({
            success: true,
            status: 200,
            message: 'Tareas consultadas correctamente',
            data: leerTareas()
        });
    } catch {
        return res.status(500).json({
            success: false,
            status: 500,
            error: 'Internal Server Error',
            message: 'No se pudieron leer las tareas'
        });
    }
});

app.post('/api/tareas', verificarToken, (req, res) => {
    const { titulo } = req.body ?? {};

    if (typeof titulo !== 'string' || titulo.trim() === '') {
        return res.status(400).json({
            success: false,
            status: 400,
            error: 'Bad Request',
            message: 'El campo "titulo" es obligatorio'
        });
    }

    try {
        const tareas = leerTareas();
        const ultimoId = tareas.reduce(
            (mayor, tarea) => Math.max(mayor, tarea.id),
            0
        );

        const nuevaTarea = {
            id: ultimoId + 1,
            titulo: titulo.trim(),
            completado: false
        };

        tareas.push(nuevaTarea);
        guardarTareas(tareas);

        return res.status(201).json({
            success: true,
            status: 201,
            message: 'Tarea creada con éxito',
            data: nuevaTarea
        });
    } catch {
        return res.status(500).json({
            success: false,
            status: 500,
            error: 'Internal Server Error',
            message: 'No se pudo guardar la tarea'
        });
    }
});

app.put('/api/tareas/:id', verificarToken, (req, res) => {
    const id = Number(req.params.id);
    const { titulo, completado } = req.body ?? {};

    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
        return res.status(400).json({
            success: false,
            status: 400,
            error: 'Bad Request',
            message: 'El ID debe ser un número entero positivo'
        });
    }

    const tituloInvalido = titulo !== undefined
        && (typeof titulo !== 'string' || titulo.trim() === '');
    const estadoInvalido = completado !== undefined
        && typeof completado !== 'boolean';

    if (
        tituloInvalido
        || estadoInvalido
        || (titulo === undefined && completado === undefined)
    ) {
        return res.status(400).json({
            success: false,
            status: 400,
            error: 'Bad Request',
            message: 'Envía un título válido, un estado booleano o ambos'
        });
    }

    try {
        const tareas = leerTareas();
        const tarea = tareas.find(elemento => elemento.id === id);

        if (!tarea) {
            return res.status(404).json({
                success: false,
                status: 404,
                error: 'Not Found',
                message: `No se encontró la tarea con ID ${id}`
            });
        }

        if (titulo !== undefined) {
            tarea.titulo = titulo.trim();
        }

        if (completado !== undefined) {
            tarea.completado = completado;
        }

        guardarTareas(tareas);

        return res.status(200).json({
            success: true,
            status: 200,
            message: 'Tarea actualizada correctamente',
            data: tarea
        });
    } catch {
        return res.status(500).json({
            success: false,
            status: 500,
            error: 'Internal Server Error',
            message: 'No se pudo actualizar la tarea'
        });
    }
});

app.delete('/api/tareas/:id', verificarToken, (req, res) => {
    const id = Number(req.params.id);

    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
        return res.status(400).json({
            success: false,
            status: 400,
            error: 'Bad Request',
            message: 'El ID debe ser un número entero positivo'
        });
    }

    try {
        const tareas = leerTareas();
        const indice = tareas.findIndex(tarea => tarea.id === id);

        if (indice === -1) {
            return res.status(404).json({
                success: false,
                status: 404,
                error: 'Not Found',
                message: `No se encontró la tarea con ID ${id}`
            });
        }

        const [tareaEliminada] = tareas.splice(indice, 1);
        guardarTareas(tareas);

        return res.status(200).json({
            success: true,
            status: 200,
            message: 'Tarea eliminada con éxito',
            data: tareaEliminada
        });
    } catch {
        return res.status(500).json({
            success: false,
            status: 500,
            error: 'Internal Server Error',
            message: 'No se pudo eliminar la tarea'
        });
    }
});

app.listen(PORT, '127.0.0.1', () => {
    console.log(`Servidor del taller JWT en http://127.0.0.1:${PORT}`);
});