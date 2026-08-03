const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET;
const COOKIE_NAME = "maldini_token";

function assinarToken(usuario) {
  return jwt.sign({ sub: usuario.id }, JWT_SECRET, { expiresIn: "7d" });
}

function definirCookieSessao(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function limparCookieSessao(res) {
  res.clearCookie(COOKIE_NAME);
}

// Popula req.userId quando houver um cookie de sessão válido, sem bloquear a rota.
function autenticacaoOpcional(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      req.userId = payload.sub;
    } catch {
      // token inválido/expirado: segue sem usuário autenticado
    }
  }
  next();
}

// Exige sessão válida; responde 401 se não houver.
function exigirAutenticacao(req, res, next) {
  if (!req.userId) {
    return res.status(401).json({ erro: "Não autenticado." });
  }
  next();
}

module.exports = {
  COOKIE_NAME,
  assinarToken,
  definirCookieSessao,
  limparCookieSessao,
  autenticacaoOpcional,
  exigirAutenticacao
};
