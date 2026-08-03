const express = require("express");
const { all } = require("../db");

const router = express.Router();

router.get("/", async (_req, res) => {
  const barbeiros = await all("SELECT id, nome, cargo FROM barbers ORDER BY rowid");
  res.json({ barbeiros });
});

module.exports = router;
