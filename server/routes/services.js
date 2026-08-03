const express = require("express");
const { all } = require("../db");

const router = express.Router();

function paraPublico(s) {
  return {
    id: s.id,
    nome: s.nome,
    categoria: s.categoria,
    preco: Number(s.preco_centavos) / 100,
    duracao: Number(s.duracao_min),
    descricao: s.descricao,
    destaque: Boolean(s.destaque)
  };
}

router.get("/", async (_req, res) => {
  const servicos = await all("SELECT * FROM services ORDER BY rowid");
  res.json({ servicos: servicos.map(paraPublico) });
});

module.exports = router;
