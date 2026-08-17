// Guarda de acesso do painel: precisa estar logado E ser barbeiro ou
// super_admin. A seção de gerenciar equipe só aparece para o super_admin.

function maldiniNomeBarbeiro(barbeiros, id) {
  const b = barbeiros.find((x) => x.id === id);
  return b ? b.nome : id;
}

function maldiniLinhaUsuario(usuario, barbeiros) {
  const ehBarbeiro = usuario.role === "barbeiro";
  const detalhe = ehBarbeiro ? ` · Barbeiro: ${maldiniNomeBarbeiro(barbeiros, usuario.barbeiroId)}` : "";

  const acao = ehBarbeiro
    ? `<button type="button" class="btn btn-danger btn-sm" data-remover="${usuario.id}">Remover tag</button>`
    : `
      <select class="role-select" data-marcar="${usuario.id}">
        <option value="">Marcar como barbeiro...</option>
        ${barbeiros.map((b) => `<option value="${b.id}">${b.nome}</option>`).join("")}
      </select>
    `;

  return `
    <div class="appointment-item">
      <div class="info">
        <strong>${usuario.nome}</strong>
        <span>${usuario.email}${detalhe}</span>
      </div>
      ${acao}
    </div>
  `;
}

async function maldiniRenderGestaoEquipe() {
  const secao = document.getElementById("secao-equipe");
  const tabela = document.getElementById("tabela-usuarios");
  if (!secao || !tabela) return;

  secao.hidden = false;
  tabela.innerHTML = `<p class="empty-state">Carregando...</p>`;

  try {
    const [{ usuarios }, { barbeiros }] = await Promise.all([
      maldiniFetchJSON("/api/admin/usuarios"),
      maldiniFetchJSON("/api/barbers")
    ]);

    const relevantes = usuarios.filter((u) => u.role !== "super_admin");
    if (relevantes.length === 0) {
      tabela.innerHTML = `<p class="empty-state">Nenhum cliente cadastrado ainda.</p>`;
      return;
    }

    tabela.innerHTML = relevantes.map((u) => maldiniLinhaUsuario(u, barbeiros)).join("");

    tabela.querySelectorAll("[data-marcar]").forEach((select) => {
      select.addEventListener("change", async () => {
        const barberId = select.value;
        if (!barberId) return;
        select.disabled = true;
        try {
          await maldiniApi(`/api/admin/usuarios/${select.dataset.marcar}/role`, {
            method: "PUT",
            body: JSON.stringify({ role: "barbeiro", barber_id: barberId })
          });
          await maldiniRenderGestaoEquipe();
        } catch (err) {
          alert(err.message);
          select.disabled = false;
        }
      });
    });

    tabela.querySelectorAll("[data-remover]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await maldiniApi(`/api/admin/usuarios/${btn.dataset.remover}/role`, {
            method: "PUT",
            body: JSON.stringify({ role: "cliente" })
          });
          await maldiniRenderGestaoEquipe();
        } catch (err) {
          alert(err.message);
          btn.disabled = false;
        }
      });
    });
  } catch {
    tabela.innerHTML = `<p class="empty-state">Não foi possível carregar a lista de usuários.</p>`;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  maldiniInitNavToggle();

  const usuario = await maldiniGetCurrentUser();

  if (!usuario) {
    window.location.href = "login.html";
    return;
  }
  if (!maldiniEhEquipe(usuario)) {
    window.location.href = "index.html";
    return;
  }

  document.documentElement.classList.remove("auth-pending");

  document.getElementById("admin-nome").textContent = usuario.nome;
  document.getElementById("admin-email").textContent = usuario.email;

  const campoVinculo = document.getElementById("admin-barbeiro");
  if (usuario.role === "super_admin") {
    campoVinculo.textContent = "Administrador principal";
    await maldiniRenderGestaoEquipe();
  } else if (usuario.barbeiroId) {
    try {
      const { barbeiros } = await maldiniFetchJSON("/api/barbers");
      campoVinculo.textContent = maldiniNomeBarbeiro(barbeiros, usuario.barbeiroId);
    } catch {
      campoVinculo.textContent = usuario.barbeiroId;
    }
  } else {
    campoVinculo.textContent = "—";
  }

  const btnLogout = document.getElementById("btn-logout-admin");
  if (btnLogout) btnLogout.addEventListener("click", () => maldiniLogout());

  maldiniSetYear();
});
