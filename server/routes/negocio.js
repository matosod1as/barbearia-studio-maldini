const express = require("express");
const { all } = require("../db");

const router = express.Router();

const DIAS = [
  "Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira",
  "Quinta-feira", "Sexta-feira", "Sábado"
];

// Dados fixos do negócio (não fazem parte da lógica de agendamento, então não
// precisam de tabela própria — vieram do perfil real no Booksy).
const INFO_ESTATICA = {
  nomeCompleto: "Barbearia • Studio Maldini",
  slogan: "Excelência & Exclusividade",
  endereco: "R. Várzea da Palma, 135 - Sala 101, Esquina, Três Marias - MG, 39205-000",
  telefone: "(31) 99841-6716",
  nota: 5.0,
  totalAvaliacoes: 142,
  comodidades: ["Pagamento com cartão de crédito", "Wi-Fi"],
  politica: "Cancelamento gratuito com até 2 horas de antecedência. Em caso de ausência sem aviso prévio, é cobrado 50% do valor do serviço agendado.",
  coordenadas: { lat: -18.20548989172845, lng: -45.22695478051901 }
};

router.get("/", async (_req, res) => {
  const linhas = await all("SELECT * FROM business_hours ORDER BY weekday");
  const horarios = linhas.map((l) => ({
    dia: DIAS[Number(l.weekday)],
    fechado: Boolean(l.fechado),
    abre: l.abre,
    fecha: l.fecha
  }));
  res.json({ ...INFO_ESTATICA, horarios });
});

module.exports = router;
