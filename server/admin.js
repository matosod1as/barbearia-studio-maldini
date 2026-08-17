// Permissões de acesso restrito da Barbearia Studio Maldini.
//
// Dois níveis, os dois usando a mesma conta de cliente (e-mail/senha ou
// Google), sem cadastro separado:
//
//  - "super_admin": o dono do negócio. Um único e-mail fixo, configurado
//    pela variável SUPER_ADMIN_EMAIL — promovido automaticamente no
//    registro/login. É o único que gerencia quem é barbeiro.
//  - "barbeiro": Lincoln e Kaylon. Não vem de variável de ambiente — o
//    super_admin marca essa tag pelo painel (/api/admin/usuarios), vinculando
//    a conta a um id da tabela "barbers".

const { get, run } = require("./db");

function ehSuperAdminEmail(email) {
  const superEmail = (process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  return Boolean(superEmail) && email === superEmail;
}

// Chamado logo após registro, login ou login com Google.
async function sincronizarRoleAdmin(usuario) {
  if (ehSuperAdminEmail(usuario.email) && usuario.role !== "super_admin") {
    await run("UPDATE users SET role = 'super_admin', barber_id = NULL WHERE id = ?", [usuario.id]);
    usuario.role = "super_admin";
    usuario.barber_id = null;
  }
  // Contas marcadas como "barbeiro" pelo painel não são mexidas aqui — essa
  // tag só muda quando o super_admin altera pelo painel.
  return usuario;
}

// Acesso ao painel em geral: barbeiro ou super_admin.
async function exigirEquipe(req, res, next) {
  if (!req.userId) {
    return res.status(401).json({ erro: "Não autenticado." });
  }
  const usuario = await get("SELECT role FROM users WHERE id = ?", [req.userId]);
  if (!usuario || (usuario.role !== "barbeiro" && usuario.role !== "super_admin")) {
    return res.status(403).json({ erro: "Acesso restrito à equipe da barbearia." });
  }
  next();
}

// Ações de gestão (marcar/desmarcar barbeiro): só o super_admin.
async function exigirSuperAdmin(req, res, next) {
  if (!req.userId) {
    return res.status(401).json({ erro: "Não autenticado." });
  }
  const usuario = await get("SELECT role FROM users WHERE id = ?", [req.userId]);
  if (!usuario || usuario.role !== "super_admin") {
    return res.status(403).json({ erro: "Acesso restrito ao administrador." });
  }
  next();
}

module.exports = { sincronizarRoleAdmin, exigirEquipe, exigirSuperAdmin };
