const express = require("express");
const { get, all, run } = require("../db");
const { exigirSuperAdmin } = require("../admin");

const router = express.Router();

router.get("/usuarios", exigirSuperAdmin, async (_req, res) => {
  const usuarios = await all(
    `SELECT id, nome, email, role, barber_id, criado_em FROM users ORDER BY criado_em DESC`
  );
  res.json({
    usuarios: usuarios.map((u) => ({
      id: u.id,
      nome: u.nome,
      email: u.email,
      role: u.role,
      barbeiroId: u.barber_id,
      criadoEm: u.criado_em
    }))
  });
});

router.put("/usuarios/:id/role", exigirSuperAdmin, async (req, res) => {
  const alvo = await get("SELECT * FROM users WHERE id = ?", [req.params.id]);
  if (!alvo) {
    return res.status(404).json({ erro: "Usuário não encontrado." });
  }
  if (alvo.role === "super_admin") {
    return res.status(400).json({ erro: "Não é possível alterar o administrador principal." });
  }

  const novoRole = String(req.body?.role || "");
  if (!["cliente", "barbeiro"].includes(novoRole)) {
    return res.status(400).json({ erro: "Papel inválido." });
  }

  let barberId = null;
  if (novoRole === "barbeiro") {
    barberId = String(req.body?.barber_id || "");
    const barbeiroExiste = await get("SELECT id FROM barbers WHERE id = ?", [barberId]);
    if (!barbeiroExiste) {
      return res.status(400).json({ erro: "Selecione qual barbeiro esta conta é." });
    }
  }

  await run("UPDATE users SET role = ?, barber_id = ? WHERE id = ?", [novoRole, barberId, alvo.id]);
  res.json({ usuario: { id: alvo.id, role: novoRole, barbeiroId: barberId } });
});

module.exports = router;
