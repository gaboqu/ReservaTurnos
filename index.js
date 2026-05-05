import express from "express";
import { pool } from "./db/conexion.js";
import { testConexion } from "./db/test-conexion.js";

import { check } from "express-validator";
import { param } from "express-validator";
import { validarCampos } from "./middlewares/validarCampos.js";

const app = express();

await testConexion();

app.use(express.json());

// GET estado de la API
app.get("/", (req, res) => {
  res.status(200).send({ estado: true, msg: "API OK" });
});

// POST especialidades - crear nueva especialidad
app.post(
  "/especialidades",
  [check("nombre", "El nombre es obligatorio.").notEmpty(), validarCampos],
  async (req, res) => {
    try {
      const { nombre } = req.body;

      // verificar si ya existe activa
      const sqlActiva = `SELECT * FROM especialidades WHERE nombre = ? AND activo = 1`;
      const [activa] = await pool.execute(sqlActiva, [nombre]);

      if (activa.length > 0) {
        return res
          .status(409)
          .send({
            estado: false,
            msg: "Ya existe una especialidad activa con ese nombre.",
          });
      }

      // verificar si existe pero inactiva (soft deleted)
      const sqlInactiva = `SELECT * FROM especialidades WHERE nombre = ? AND activo = 0`;
      const [inactiva] = await pool.execute(sqlInactiva, [nombre]);

      if (inactiva.length > 0) {
        // reactivar en lugar de crear nueva, sino da error interno
        const sqlReactivar = `UPDATE especialidades SET activo = 1 WHERE id_especialidad = ?`;
        const [result] = await pool.execute(sqlReactivar, [
          inactiva[0].id_especialidad,
        ]);

        if (result.affectedRows > 0) {
          return res
            .status(200)
            .send({
              estado: true,
              msg: `Especialidad reactivada con ID ${inactiva[0].id_especialidad}`,
            });
        }

        return res
          .status(500)
          .send({
            estado: false,
            msg: "No se pudo reactivar la especialidad.",
          });
      }

      // si no existe ni estaba inactiva, crear nueva
      const sql = "INSERT INTO especialidades (nombre) VALUES (?)";
      const [result] = await pool.execute(sql, [nombre]);

      if (result.affectedRows > 0) {
        return res
          .status(201)
          .send({
            estado: true,
            msg: `Especialidad creada con ID ${result.insertId}`,
          });
      }

      return res
        .status(500)
        .send({ estado: false, msg: "No se pudo crear la especialidad." });
    } catch (error) {
      console.log(error);
      res.status(500).send({ estado: false, msg: "Error interno." });
    }
  },
);

// PUT especialidades/:id - modificar especialidad por ID
app.put(
  "/especialidades/:id_especialidad",
  [
    check("nombre")
      .notEmpty()
      .withMessage("El nombre es obligatorio.")
      .isLength({ max: 120 })
      .withMessage("El nombre no debe superar los 120 caracteres."),
    param("id_especialidad", "El parámetro debe ser entero").isInt(),
    validarCampos,
  ],
  async (req, res) => {
    try {
      const id_especialidad = req.params.id_especialidad;
      const sqlb = `SELECT * FROM especialidades WHERE activo = 1 AND id_especialidad = ?`;

      const [especialidades, fields] = await pool.execute(sqlb, [
        id_especialidad,
      ]);

      if (especialidades.length === 0) {
        return res
          .status(404)
          .send({ estado: false, msg: "Especialidad no encontrada" });
      }

      const { nombre } = req.body;

      const sql =
        "UPDATE especialidades SET nombre = ? WHERE id_especialidad = ?";

      const [result] = await pool.execute(sql, [nombre, id_especialidad]);

      if (result.affectedRows > 0) {
        res.status(200).send({ estado: true, msg: "Especialidad modificada" });
      }
    } catch (error) {
      console.log(error);
      res.status(500).send({ estado: false, msg: "Error interno." });
    }
  },
);

// DELETE especialidades/:id - eliminar especialidad por ID
app.delete(
  "/especialidades/:id_especialidad",
  [
    param("id_especialidad", "El parámetro debe ser entero").isInt(),
    validarCampos,
  ],
  async (req, res) => {
    try {
      const id_especialidad = req.params.id_especialidad;
      const sqlb = `SELECT * FROM especialidades WHERE activo = 1 AND id_especialidad = ?`;

      const [especialidades, fields] = await pool.execute(sqlb, [
        id_especialidad,
      ]);

      if (especialidades.length === 0) {
        return res
          .status(404)
          .send({ estado: false, msg: "Especialidad no encontrada" });
      }

      const sql =
        "UPDATE especialidades SET activo = 0 WHERE id_especialidad = ?";

      const [result] = await pool.execute(sql, [id_especialidad]);

      if (result.affectedRows > 0) {
        res.status(200).send({ estado: true, msg: "Especialidad eliminada." });
      }
    } catch (error) {
      console.log(error);
      res.status(500).send({ estado: false, msg: "Error interno." });
    }
  },
);

// GET especialidades - listar todas las especialidades activas
app.get("/especialidades", async (req, res) => {
  try {
    const sql = "SELECT * FROM especialidades WHERE activo = 1";
    const [especialidades, fields] = await pool.query(sql);

    console.log(fields);

    res.status(200).send({
      estado: true,
      especialidades: especialidades,
    });
  } catch (error) {
    console.log(error);
  }
});

// GET especialidades/:id - obtener especialidad por ID
app.get("/especialidades/:id_especialidades", async (req, res) => {
  try {
    const id_especialidad = req.params.id_especialidades;
    const sql = `SELECT * FROM especialidades WHERE activo = 1 AND id_especialidad = ?`;

    const [especialidades, fields] = await pool.execute(sql, [id_especialidad]);

    res.status(200).send({
      estado: true,
      especialidades: especialidades,
    });
  } catch (error) {
    console.log(error);
  }
});

// POST obras sociales - crear nueva obra social
app.post(
  "/obras-sociales",
  [
    check("nombre", "El nombre es obligatorio.")
      .notEmpty()
      .isLength({ max: 120 })
      .withMessage("El nombre no debe superar los 120 caracteres."),
    check("descripcion", "La descripción es obligatoria.")
      .notEmpty()
      .isLength({ max: 255 })
      .withMessage("La descripción no debe superar los 255 caracteres."),
    check("porcentaje_descuento", "El porcentaje de descuento es obligatorio.")
      .notEmpty()
      .isFloat({ min: 0, max: 100 })
      .withMessage("El porcentaje debe ser un número entre 0 y 100."),
    check("es_particular", "El campo es_particular es obligatorio.")
      .notEmpty()
      .isInt({ min: 0, max: 1 })
      .withMessage("El campo es_particular debe ser 0 o 1."),
    validarCampos,
  ],
  async (req, res) => {
    try {
      const { nombre, descripcion, porcentaje_descuento, es_particular } =
        req.body;

      // verificar si ya existe activa
      const sqlActiva = `SELECT * FROM obras_sociales WHERE nombre = ? AND activo = 1`;
      const [activa] = await pool.execute(sqlActiva, [nombre]);

      if (activa.length > 0) {
        return res
          .status(409)
          .send({
            estado: false,
            msg: "Ya existe una obra social activa con ese nombre.",
          });
      }

      // verificar si existe pero inactiva
      const sqlInactiva = `SELECT * FROM obras_sociales WHERE nombre = ? AND activo = 0`;
      const [inactiva] = await pool.execute(sqlInactiva, [nombre]);

      if (inactiva.length > 0) {
        // reactivar y actualizar todos los campos con los NUEVOS datos
        const sqlReactivar = `
                    UPDATE obras_sociales 
                    SET activo = 1, descripcion = ?, porcentaje_descuento = ?, es_particular = ?
                    WHERE id_obra_social = ?
                `;
        const [result] = await pool.execute(sqlReactivar, [
          descripcion,
          porcentaje_descuento,
          es_particular,
          inactiva[0].id_obra_social,
        ]);

        if (result.affectedRows > 0) {
          return res
            .status(200)
            .send({
              estado: true,
              msg: `Obra social reactivada con ID ${inactiva[0].id_obra_social}`,
            });
        }

        return res
          .status(500)
          .send({ estado: false, msg: "No se pudo reactivar la obra social." });
      }

      // no existe ni esta inactiva, crear nueva
      const sql = `INSERT INTO obras_sociales (nombre, descripcion, porcentaje_descuento, es_particular) 
                         VALUES (?, ?, ?, ?)`;
      const [result] = await pool.execute(sql, [
        nombre,
        descripcion,
        porcentaje_descuento,
        es_particular,
      ]);

      if (result.affectedRows > 0) {
        return res
          .status(201)
          .send({
            estado: true,
            msg: `Obra social creada con ID ${result.insertId}`,
          });
      }

      return res
        .status(500)
        .send({ estado: false, msg: "No se pudo crear la obra social." });
    } catch (error) {
      console.log(error);
      res.status(500).send({ estado: false, msg: "Error interno." });
    }
  },
);

// GET obras sociales - listar todas las obras sociales activas
app.get("/obras-sociales", async (req, res) => {
  try {
    const sql = "SELECT * FROM obras_sociales WHERE activo = 1";

      const [obras_sociales, fields] = await pool.query(sql);
      
      console.log(fields);

    res.status(200).send({
      estado: true,
      obras_sociales: obras_sociales,
    });
    
  } catch (error) {
    console.log(error);

    res.status(500).send({
      estado: false,
      msg: "Error interno",
    });
  }
});

// DELETE obras-sociales/:id_obra_social - eliminar obra social por ID
app.delete(
  "/obras-sociales/:id_obra_social",
  [
    param("id_obra_social", "El parámetro debe ser entero").isInt(),
    validarCampos,
  ],
  async (req, res) => {
    try {
      const id_obra_social = req.params.id_obra_social;
      const sqlb = `SELECT * FROM obras_sociales WHERE activo = 1 AND id_obra_social = ?`;

      const [obras_sociales, fields] = await pool.execute(sqlb, [
        id_obra_social,
      ]);

      if (obras_sociales.length === 0) {
        return res
          .status(404)
          .send({ estado: false, msg: "Obra social no encontrada" });
      }

      const sql = "UPDATE obras_sociales SET activo = 0 WHERE id_obra_social = ?";

      const [result] = await pool.execute(sql, [id_obra_social]);

      if (result.affectedRows > 0) {
        res.status(200).send({ estado: true, msg: "Obra social eliminada." });
      }
    } catch (error) {
      console.log(error);
      res.status(500).send({ estado: false, msg: "Error interno." });
    }
  },
);

process.loadEnvFile();
const PUERTO = process.env.PUERTO;

app.listen(PUERTO || 3000, () => {
  console.log(`servidor iniciado OK en puerto ${PUERTO}`);
});
