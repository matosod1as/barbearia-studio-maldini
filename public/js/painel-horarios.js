// Edição do horário de funcionamento (dias abertos e horas de cada dia).
// Acesso: super_admin ou barbeiro.

function maldiniLinhaHorario(h) {
  return `
    <div class="horario-row" data-dia="${h.weekday}">
      <div class="horario-dia">${h.dia}</div>
      <label class="horario-fechado">
        <input type="checkbox" data-fechado="${h.weekday}" ${h.fechado ? "checked" : ""} />
        Fechado
      </label>
      <input type="time" class="role-select" data-abre="${h.weekday}" value="${h.abre || "10:00"}" ${h.fechado ? "disabled" : ""} />
      <span class="horario-ate">até</span>
      <input type="time" class="role-select" data-fecha="${h.weekday}" value="${h.fecha || "20:00"}" ${h.fechado ? "disabled" : ""} />
      <button type="button" class="btn btn-outline btn-sm" data-salvar="${h.weekday}">Salvar</button>
      <span class="form-msg" id="horario-msg-${h.weekday}"></span>
    </div>
  `;
}

function maldiniAtualizarEstadoCampos(weekday) {
  const row = document.querySelector(`.horario-row[data-dia="${weekday}"]`);
  const fechado = row.querySelector(`[data-fechado="${weekday}"]`).checked;
  row.querySelector(`[data-abre="${weekday}"]`).disabled = fechado;
  row.querySelector(`[data-fecha="${weekday}"]`).disabled = fechado;
}

async function maldiniCarregarHorarios() {
  const container = document.getElementById("horarios-lista");
  if (!container) return;

  container.innerHTML = `<p class="empty-state">Carregando...</p>`;

  try {
    const { horarios } = await maldiniFetchJSON("/api/admin/horario-funcionamento");
    container.innerHTML = horarios.map(maldiniLinhaHorario).join("");

    container.querySelectorAll("[data-fechado]").forEach((chk) => {
      chk.addEventListener("change", () => maldiniAtualizarEstadoCampos(chk.dataset.fechado));
    });

    container.querySelectorAll("[data-salvar]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const weekday = btn.dataset.salvar;
        const fechado = document.querySelector(`[data-fechado="${weekday}"]`).checked;
        const abre = document.querySelector(`[data-abre="${weekday}"]`).value;
        const fecha = document.querySelector(`[data-fecha="${weekday}"]`).value;
        const msg = document.getElementById(`horario-msg-${weekday}`);

        btn.disabled = true;
        msg.textContent = "";
        msg.className = "form-msg";

        try {
          await maldiniApi(`/api/admin/horario-funcionamento/${weekday}`, {
            method: "PUT",
            body: JSON.stringify({ fechado, abre, fecha })
          });
          msg.textContent = "Salvo ✅";
          msg.className = "form-msg success";
        } catch (err) {
          msg.textContent = err.message;
          msg.className = "form-msg error";
        } finally {
          btn.disabled = false;
        }
      });
    });
  } catch {
    container.innerHTML = `<p class="empty-state">Não foi possível carregar os horários agora.</p>`;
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

  await maldiniCarregarHorarios();

  const btnLogout = document.getElementById("btn-logout-horarios");
  if (btnLogout) btnLogout.addEventListener("click", () => maldiniLogout());

  maldiniSetYear();
});
