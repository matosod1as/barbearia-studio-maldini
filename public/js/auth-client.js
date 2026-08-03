// Cliente de autenticação da Barbearia Studio Maldini.
// Fala com o backend real (Express + node:sqlite) via fetch. A sessão fica
// num cookie httpOnly definido pelo servidor — este arquivo nunca lida com
// senha nem token diretamente.

let maldiniUsuarioAtualPromise = null;

async function maldiniApi(caminho, opcoes = {}) {
  const resposta = await fetch(caminho, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...opcoes
  });

  let dados = null;
  const texto = await resposta.text();
  if (texto) {
    try {
      dados = JSON.parse(texto);
    } catch {
      dados = null;
    }
  }

  if (!resposta.ok) {
    throw new Error(dados?.erro || "Ocorreu um erro inesperado. Tente novamente.");
  }

  return dados;
}

async function maldiniRegister({ nome, email, telefone, senha }) {
  const dados = await maldiniApi("/api/auth/registro", {
    method: "POST",
    body: JSON.stringify({ nome, email, telefone, senha })
  });
  maldiniUsuarioAtualPromise = Promise.resolve(dados.usuario);
  return dados.usuario;
}

async function maldiniLogin({ email, senha }) {
  const dados = await maldiniApi("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, senha })
  });
  maldiniUsuarioAtualPromise = Promise.resolve(dados.usuario);
  return dados.usuario;
}

async function maldiniLogout() {
  try {
    await maldiniApi("/api/auth/logout", { method: "POST" });
  } finally {
    maldiniUsuarioAtualPromise = Promise.resolve(null);
    window.location.href = "index.html";
  }
}

// Busca o usuário logado (via cookie de sessão). Resultado é cacheado por
// carregamento de página para evitar chamadas repetidas de cada componente.
function maldiniGetCurrentUser({ forcar = false } = {}) {
  if (forcar) maldiniUsuarioAtualPromise = null;
  if (!maldiniUsuarioAtualPromise) {
    maldiniUsuarioAtualPromise = fetch("/api/auth/eu", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((dados) => (dados ? dados.usuario : null))
      .catch(() => null);
  }
  return maldiniUsuarioAtualPromise;
}

// Usado em páginas protegidas: redireciona para o login se não houver sessão.
async function maldiniRequireAuth() {
  const usuario = await maldiniGetCurrentUser();
  if (!usuario) {
    window.location.href = "login.html";
    return null;
  }
  return usuario;
}
