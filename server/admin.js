// Permissões de administrador (barbeiros) da Barbearia Studio Maldini.
//
// Não existe cadastro separado de admin: Lincoln e Kaylon criam conta pelo
// mesmo formulário de qualquer cliente (e-mail/senha ou Google). Se o e-mail
// usado estiver na variável de ambiente ADMIN_EMAILS, a conta é promovida
// automaticamente — ninguém mais consegue virar admin sozinho.
//
// Formato da variável (separado por vírgula, "email=id_do_barbeiro"):
//   ADMIN_EMAILS=lincoln@email.com=lincoln-maldini,kaylon@email.com=kaylon

const { get, run } = require("./db");

function mapaAdminsPorEmail() {
  const bruto = process.env.ADMIN_EMAILS || "";
  const mapa = new Map();
  bruto
    .split(",")
    .map((par) => par.trim())
    .filter(Boolean)
    .forEach((par) => {
      const [email, barberId] = par.split("=").map((s) => s?.trim());
      if (email) mapa.set(email.toLowerCase(), barberId || null);
    });
  return mapa;
}

// Chamado logo após registro, login ou login com Google — garante que a
// role/barbeiro do usuário reflita a lista de admins configurada, mesmo se
// a lista mudar depois de a conta já existir.
async function sincronizarRoleAdmin(usuario) {
  const mapa = mapaAdminsPorEmail();
  const admin = mapa.get(usuario.email);

  if (admin !== undefined) {
    if (usuario.role !== "admin" || usuario.barber_id !== admin) {
      await run("UPDATE users SET role = 'admin', barber_id = ? WHERE id = ?", [admin, usuario.id]);
      usuario.role = "admin";
      usuario.barber_id = admin;
    }
  } else if (usuario.role === "admin") {
    // E-mail foi removido da lista: rebaixa de volta para cliente comum.
    await run("UPDATE users SET role = 'cliente', barber_id = NULL WHERE id = ?", [usuario.id]);
    usuario.role = "cliente";
    usuario.barber_id = null;
  }

  return usuario;
}

async function exigirAdmin(req, res, next) {
  if (!req.userId) {
    return res.status(401).json({ erro: "Não autenticado." });
  }
  const usuario = await get("SELECT role FROM users WHERE id = ?", [req.userId]);
  if (!usuario || usuario.role !== "admin") {
    return res.status(403).json({ erro: "Acesso restrito à equipe da barbearia." });
  }
  next();
}

module.exports = { sincronizarRoleAdmin, exigirAdmin };
