const express = require('express');
const cors = require('cors');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json());
app.use(cors());

app.listen(PORT, () => {
    console.log(`Servidor del taller JWT en http://localhost:${PORT}`);
});