const express = require("express");
const bcrypt = require("bcryptjs");
const { uuid, get, run } = require("../db");
const { sincronizarRoleAdmin } = require("../admin");
const {
  assinarToken,
  definirCookieSessao,
  limparCookieSessao,
  exigirAutenticacao
} = require("../middleware/auth");

const router = express.Router();

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_STATE_COOKIE = "google_oauth_state";

function paraPublico(usuario) {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    telefone: usuario.telefone,
    criadoEm: usuario.criado_em,
    role: usuario.role || "cliente",
    barbeiroId: usuario.barber_id || null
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
  await sincronizarRoleAdmin(usuario);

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

  await sincronizarRoleAdmin(usuario);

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
  await sincronizarRoleAdmin(usuario);
  res.json({ usuario: paraPublico(usuario) });
});

// ---------- Login com Google (OAuth 2.0, Authorization Code) ----------

function redirectUriGoogle(req) {
  return `${req.protocol}://${req.get("host")}/api/auth/google/callback`;
}

router.get("/google", (req, res) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    return res.redirect("/login.html?erro=google_nao_configurado");
  }

  const stateAleatorio = uuid();
  const servico = String(req.query.servico || "");

  res.cookie(GOOGLE_STATE_COOKIE, stateAleatorio, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 5 * 60 * 1000
  });

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUriGoogle(req),
    response_type: "code",
    scope: "openid email profile",
    state: `${stateAleatorio}.${servico}`,
    prompt: "select_account"
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get("/google/callback", async (req, res) => {
  const { code, state } = req.query;
  const stateCookie = req.cookies?.[GOOGLE_STATE_COOKIE];
  res.clearCookie(GOOGLE_STATE_COOKIE);

  const [stateRecebido, servico] = String(state || "").split(".");

  if (!code || !stateCookie || stateRecebido !== stateCookie) {
    return res.redirect("/login.html?erro=google");
  }

  try {
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUriGoogle(req),
        grant_type: "authorization_code"
      })
    });
    if (!tokenResp.ok) throw new Error(`Falha na troca do código: ${await tokenResp.text()}`);
    const { access_token: accessToken } = await tokenResp.json();

    const perfilResp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!perfilResp.ok) throw new Error("Falha ao buscar perfil do Google.");
    const perfil = await perfilResp.json();

    if (!perfil.email || !perfil.email_verified) {
      return res.redirect("/login.html?erro=google_email");
    }

    const emailNormalizado = perfil.email.toLowerCase();
    let usuario = await get("SELECT * FROM users WHERE google_id = ?", [perfil.sub]);

    if (!usuario) {
      usuario = await get("SELECT * FROM users WHERE email = ?", [emailNormalizado]);

      if (usuario) {
        // Já existia conta com esse e-mail (cadastro tradicional) — vincula ao Google.
        await run("UPDATE users SET google_id = ? WHERE id = ?", [perfil.sub, usuario.id]);
      } else {
        const senhaPlaceholder = await bcrypt.hash(uuid(), 10);
        usuario = {
          id: uuid(),
          nome: perfil.name || emailNormalizado.split("@")[0],
          email: emailNormalizado,
          telefone: null,
          senha_hash: senhaPlaceholder,
          criado_em: new Date().toISOString()
        };
        await run(
          `INSERT INTO users (id, nome, email, telefone, senha_hash, criado_em, google_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [usuario.id, usuario.nome, usuario.email, usuario.telefone, usuario.senha_hash, usuario.criado_em, perfil.sub]
        );
      }
    }

    await sincronizarRoleAdmin(usuario);

    const token = assinarToken(usuario);
    definirCookieSessao(res, token);

    const destino = servico ? `/area-cliente.html?servico=${encodeURIComponent(servico)}` : "/area-cliente.html";
    res.redirect(destino);
  } catch (err) {
    console.error("Erro no login com Google:", err);
    res.redirect("/login.html?erro=google");
  }
});

module.exports = router;
