const express = require("express");
const bcrypt = require("bcryptjs");
const { uuid, get, run } = require("../db");
const {
  assinarToken,
  definirCookieSessao,
  limparCookieSessao,
  exigirAutenticacao
} = require("../middleware/auth");

const router = express.Router();

function paraPublico(usuario) {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    telefone: usuario.telefone,
    criadoEm: usuario.criado_em
  };
}

router.post("/registro", async (req, res) => {
  const nome = String(req.body?.nome || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const telefone = String(req.body?.telefone || "").trim();
  const senha = String(req.body?.senha || "");

  if (!nome || !email || !telefone || senha.length < 6) {
    return res.status(400).json({
      erro: "Preencha nome, e-mail, telefone e uma senha com pelo menos 6 caracteres."
    });
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ erro: "E-mail inválido." });
  }

  const existente = await get("SELECT id FROM users WHERE email = ?", [email]);
  if (existente) {
    return res.status(409).json({ erro: "Já existe uma conta com este e-mail." });
  }

  const senhaHash = await bcrypt.hash(senha, 10);
  const usuario = {
    id: uuid(),
    nome,
    email,
    telefone,
    senha_hash: senhaHash,
    criado_em: new Date().toISOString()
  };

  await run(
    `INSERT INTO users (id, nome, email, telefone, senha_hash, criado_em) VALUES (?, ?, ?, ?, ?, ?)`,
    [usuario.id, usuario.nome, usuario.email, usuario.telefone, usuario.senha_hash, usuario.criado_em]
  );

  const token = assinarToken(usuario);
  definirCookieSessao(res, token);
  res.status(201).json({ usuario: paraPublico(usuario) });
});

router.post("/login", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const senha = String(req.body?.senha || "");

  const usuario = await get("SELECT * FROM users WHERE email = ?", [email]);
  if (!usuario) {
    return res.status(401).json({ erro: "E-mail ou senha inválidos." });
  }

  const senhaConfere = await bcrypt.compare(senha, usuario.senha_hash);
  if (!senhaConfere) {
    return res.status(401).json({ erro: "E-mail ou senha inválidos." });
  }

  const token = assinarToken(usuario);
  definirCookieSessao(res, token);
  res.json({ usuario: paraPublico(usuario) });
});

router.post("/logout", (_req, res) => {
  limparCookieSessao(res);
  res.status(204).end();
});

router.get("/eu", exigirAutenticacao, async (req, res) => {
  const usuario = await get("SELECT * FROM users WHERE id = ?", [req.userId]);
  if (!usuario) {
    return res.status(401).json({ erro: "Não autenticado." });
  }
  res.json({ usuario: paraPublico(usuario) });
});

module.exports = router;
