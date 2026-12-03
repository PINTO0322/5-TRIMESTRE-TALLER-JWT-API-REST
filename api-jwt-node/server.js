const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { randomBytes } = require('node:crypto');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || randomBytes(32);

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

app.listen(PORT, '127.0.0.1', () => {
    console.log(`Servidor del taller JWT en http://127.0.0.1:${PORT}`);
});