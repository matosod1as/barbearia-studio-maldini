// Agenda: mostra os horários marcados (a partir de hoje), com filtro por
// barbeiro. Acesso: super_admin ou barbeiro.

function maldiniFormatDataAgendaBR(iso) {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function maldiniAgruparPorData(agendamentos) {
  const grupos = new Map();
  agendamentos.forEach((a) => {
    if (!grupos.has(a.data)) grupos.set(a.data, []);
    grupos.get(a.data).push(a);
  });
  return [...grupos.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function maldiniLinhaAgendamento(a) {
  return `
    <div class="appointment-item">
      <div class="info">
        <strong>${a.hora} · ${a.cliente.nome}</strong>
        <span>${a.cliente.telefone || "sem telefone"} · ${a.servico.nome} (${a.servico.duracao} min)${a.barbeiro ? " · com " + a.barbeiro.nome : ""}</span>
      </div>
      <span class="status">Confirmado</span>
    </div>
  `;
}

async function maldiniCarregarAgenda(barbeiroId) {
  const container = document.getElementById("agenda-dias");
  if (!container) return;

  container.innerHTML = `<p class="empty-state">Carregando...</p>`;

  try {
    const query = barbeiroId ? `?barbeiro_id=${encodeURIComponent(barbeiroId)}` : "";
    const { agendamentos } = await maldiniFetchJSON(`/api/admin/agenda${query}`);

    if (agendamentos.length === 0) {
      container.innerHTML = `<p class="empty-state">Nenhum horário marcado a partir de hoje.</p>`;
      return;
    }

    const grupos = maldiniAgruparPorData(agendamentos);
    container.innerHTML = grupos.map(([data, itens]) => `
      <div class="card" style="margin-bottom:20px">
        <h2>${maldiniFormatDataAgendaBR(data)} <span class="grupo-contagem">(${itens.length})</span></h2>
        ${itens.map(maldiniLinhaAgendamento).join("")}
      </div>
    `).join("");
  } catch {
    container.innerHTML = `<p class="empty-state">Não foi possível carregar a agenda agora.</p>`;
  }
}

async function maldiniInitFiltroBarbeiro() {
  const select = document.getElementById("filtro-barbeiro");
  if (!select) return;

  try {
    const { barbeiros } = await maldiniFetchJSON("/api/barbers");
    select.innerHTML = `
      <option value="">Todos os barbeiros</option>
      ${barbeiros.map((b) => `<option value="${b.id}">${b.nome}</option>`).join("")}
    `;
  } catch {
    select.innerHTML = `<option value="">Todos os barbeiros</option>`;
  }

  select.addEventListener("change", () => maldiniCarregarAgenda(select.value));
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

  await maldiniInitFiltroBarbeiro();
  await maldiniCarregarAgenda("");

  const btnLogout = document.getElementById("btn-logout-agenda");
  if (btnLogout) btnLogout.addEventListener("click", () => maldiniLogout());

  maldiniSetYear();
});
