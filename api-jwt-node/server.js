const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { randomBytes } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || randomBytes(32);
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json());
app.use(cors());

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

app.get('/api/tareas', verificarToken, async (req, res) => {
    try {
        const contenido = await readFile(DATA_FILE, 'utf8');
        const tareas = JSON.parse(contenido);

        return res.status(200).json({
            success: true,
            status: 200,
            message: 'Tareas consultadas correctamente',
            data: tareas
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

app.listen(PORT, '127.0.0.1', () => {
    console.log(`Servidor del taller JWT en http://127.0.0.1:${PORT}`);
});