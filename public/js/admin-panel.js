// Guarda de acesso do painel administrativo: precisa estar logado E ter
// role === "admin" (promovido automaticamente via ADMIN_EMAILS no servidor).

document.addEventListener("DOMContentLoaded", async () => {
  maldiniInitNavToggle();

  const usuario = await maldiniGetCurrentUser();

  if (!usuario) {
    window.location.href = "login.html";
    return;
  }
  if (usuario.role !== "admin") {
    window.location.href = "index.html";
    return;
  }

  document.documentElement.classList.remove("auth-pending");

  document.getElementById("admin-nome").textContent = usuario.nome;
  document.getElementById("admin-email").textContent = usuario.email;

  if (usuario.barbeiroId) {
    try {
      const { barbeiros } = await maldiniFetchJSON("/api/barbers");
      const barbeiro = barbeiros.find((b) => b.id === usuario.barbeiroId);
      document.getElementById("admin-barbeiro").textContent = barbeiro ? barbeiro.nome : usuario.barbeiroId;
    } catch {
      document.getElementById("admin-barbeiro").textContent = usuario.barbeiroId;
    }
  } else {
    document.getElementById("admin-barbeiro").textContent = "—";
  }

  const btnLogout = document.getElementById("btn-logout-admin");
  if (btnLogout) btnLogout.addEventListener("click", () => maldiniLogout());

  maldiniSetYear();
});
