const express = require("express");
const sql = require("mssql");
const path = require("path");
require("dotenv").config();

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  database: process.env.DB_DATABASE,
  port: Number(process.env.DB_PORT || 1433),
  options: {
    encrypt: false, // En Azure SQL normalmente se configura como true
    trustServerCertificate: true // Para desarrollo local
  }
};

let pool;

async function conectar() {
  pool = await sql.connect(config);
  console.log("Conectado a SQL Server");
}

// Leer todos
app.get("/api/productos", async (_req, res) => {
  try {
    const resultado = await pool.request().query(
      "SELECT Id, Nombre, Precio FROM Productos ORDER BY Id DESC"
    );
    res.json(resultado.recordset);
  } catch {
    res.status(500).json({ error: "No se pudieron consultar los productos" });
  }
});

// Crear
app.post("/api/productos", async (req, res) => {
  const { Nombre, Precio } = req.body;

  if (!Nombre || !Number.isFinite(Number(Precio))) {
    return res.status(400).json({ error: "Nombre y precio son obligatorios" });
  }

  try {
    const resultado = await pool.request()
      .input("Nombre", sql.NVarChar(100), Nombre)
      .input("Precio", sql.Decimal(10, 2), Number(Precio))
      .query(`
        INSERT INTO Productos (Nombre, Precio)
        OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Precio
        VALUES (@Nombre, @Precio)
      `);

    res.status(201).json(resultado.recordset[0]);
  } catch {
    res.status(500).json({ error: "No se pudo crear el producto" });
  }
});

// Actualizar
app.put("/api/productos/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { Nombre, Precio } = req.body;

  if (!Number.isInteger(id) || !Nombre || !Number.isFinite(Number(Precio))) {
    return res.status(400).json({ error: "Datos inválidos" });
  }

  try {
    const resultado = await pool.request()
      .input("Id", sql.Int, id)
      .input("Nombre", sql.NVarChar(100), Nombre)
      .input("Precio", sql.Decimal(10, 2), Number(Precio))
      .query(`
        UPDATE Productos
        SET Nombre = @Nombre, Precio = @Precio
        OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Precio
        WHERE Id = @Id
      `);

    if (!resultado.recordset.length) {
      return res.status(404).json({ error: "Producto no encontrado" });
    }

    res.json(resultado.recordset[0]);
  } catch {
    res.status(500).json({ error: "No se pudo actualizar el producto" });
  }
});

// Eliminar
app.delete("/api/productos/:id", async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Id inválido" });
  }

  try {
    const resultado = await pool.request()
      .input("Id", sql.Int, id)
      .query("DELETE FROM Productos WHERE Id = @Id");

    if (!resultado.rowsAffected[0]) {
      return res.status(404).json({ error: "Producto no encontrado" });
    }

    res.sendStatus(204);
  } catch {
    res.status(500).json({ error: "No se pudo eliminar el producto" });
  }
});

conectar()
  .then(() => app.listen(process.env.PORT || 3000, () => {
    console.log("Servidor en http://localhost:3000");
  }))
  .catch((error) => {
    console.error("Error al conectar con SQL Server:", error.message);
    process.exit(1);
  });
