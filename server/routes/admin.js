const express = require("express");
const { get, all, run } = require("../db");
const { exigirSuperAdmin, exigirEquipe } = require("../admin");
const { enviarMensagem } = require("../whatsapp");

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

// ---------- Clientes que sumiram (para reengajamento por WhatsApp) ----------

function diasDesde(dataISO) {
  const [y, m, d] = dataISO.split("-").map(Number);
  const visita = new Date(y, m - 1, d);
  const hoje = new Date();
  const hojeSemHora = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((hojeSemHora - visita) / 86400000);
}

router.get("/clientes", exigirEquipe, async (_req, res) => {
  const d = new Date();
  const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // Considera só agendamentos já realizados (até hoje) — um horário futuro
  // não conta como "última visita", senão o cliente apareceria com dias
  // negativos mesmo já tendo voltado a agendar.
  const linhas = await all(
    `SELECT u.id, u.nome, u.telefone, u.email,
            a.data AS ultima_data, a.hora AS ultima_hora,
            s.nome AS ultimo_servico, b.nome AS ultimo_barbeiro
     FROM users u
     LEFT JOIN appointments a ON a.id = (
       SELECT a2.id FROM appointments a2
       WHERE a2.user_id = u.id AND a2.data <= ?
       ORDER BY a2.data DESC, a2.hora DESC
       LIMIT 1
     )
     LEFT JOIN services s ON s.id = a.service_id
     LEFT JOIN barbers b ON b.id = a.barber_id
     WHERE u.role = 'cliente'
     ORDER BY u.nome`,
    [hoje]
  );

  res.json({
    clientes: linhas.map((l) => ({
      id: l.id,
      nome: l.nome,
      telefone: l.telefone,
      email: l.email,
      ultimaVisita: l.ultima_data || null,
      ultimoServico: l.ultimo_servico || null,
      ultimoBarbeiro: l.ultimo_barbeiro || null,
      diasSemVir: l.ultima_data ? diasDesde(l.ultima_data) : null
    }))
  });
});

router.post("/clientes/:id/whatsapp", exigirEquipe, async (req, res) => {
  const cliente = await get("SELECT nome, telefone FROM users WHERE id = ? AND role = 'cliente'", [req.params.id]);
  if (!cliente) {
    return res.status(404).json({ erro: "Cliente não encontrado." });
  }
  if (!cliente.telefone) {
    return res.status(400).json({ erro: "Esse cliente não tem telefone cadastrado." });
  }

  const mensagem = String(req.body?.mensagem || "").trim();
  if (!mensagem) {
    return res.status(400).json({ erro: "Escreva uma mensagem antes de enviar." });
  }

  const enviado = await enviarMensagem(cliente.telefone, mensagem);
  if (!enviado) {
    return res.status(503).json({
      erro: "O WhatsApp da barbearia não está conectado agora. Verifique em /admin/whatsapp/qr."
    });
  }

  res.json({ ok: true });
});

module.exports = router;
