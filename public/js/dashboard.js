// Lógica da área do cliente: perfil, seleção de serviço/barbeiro/horário e agendamentos.

let maldiniServicos = [];
let maldiniBarbeiros = [];
let maldiniServicoSelecionado = null;
let maldiniBarbeiroSelecionadoId = ""; // "" = sem preferência
let maldiniHoraSelecionada = null;

function maldiniFormatDataBR(isoDate) {
  const [ano, mes, dia] = isoDate.split("-");
  return `${dia}/${mes}/${ano}`;
}

function maldiniRenderPerfil(usuario) {
  document.getElementById("saudacao-nome").textContent = usuario.nome.split(" ")[0];
  document.getElementById("perfil-nome").textContent = usuario.nome;
  document.getElementById("perfil-email").textContent = usuario.email;
  document.getElementById("perfil-telefone").textContent = usuario.telefone || "—";
  document.getElementById("perfil-desde").textContent = new Date(usuario.criadoEm).toLocaleDateString("pt-BR");
}

async function maldiniCarregarServicosEBarbeiros() {
  const [servicosResp, barbeirosResp] = await Promise.all([
    maldiniFetchJSON("/api/services"),
    maldiniFetchJSON("/api/barbers")
  ]);
  maldiniServicos = servicosResp.servicos;
  maldiniBarbeiros = barbeirosResp.barbeiros;
}

function maldiniRenderSeletorServicos() {
  const grid = document.getElementById("service-select-grid");
  if (!grid) return;

  grid.innerHTML = maldiniServicos.map((s) => `
    <button type="button" class="service-option" data-id="${s.id}">
      <strong>${s.nome}</strong>
      <span>${maldiniFormatPreco(s.preco)} · ${s.duracao} min</span>
    </button>
  `).join("");

  grid.querySelectorAll(".service-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      maldiniServicoSelecionado = maldiniServicos.find((s) => s.id === btn.dataset.id) || null;
      grid.querySelectorAll(".service-option").forEach((b) => b.classList.toggle("selected", b === btn));
      maldiniHoraSelecionada = null;
      maldiniAtualizarHorariosDisponiveis();
    });
  });

  const params = new URLSearchParams(window.location.search);
  const servicoDaUrl = params.get("servico");
  if (servicoDaUrl) {
    const alvo = grid.querySelector(`[data-id="${servicoDaUrl}"]`);
    if (alvo) alvo.click();
  }
}

function maldiniRenderSeletorBarbeiro() {
  const grid = document.getElementById("barber-select-grid");
  if (!grid) return;

  const opcoes = [
    { id: "", nome: "Sem preferência", cargo: "Qualquer barbeiro disponível" },
    ...maldiniBarbeiros
  ];

  grid.innerHTML = opcoes.map((b) => `
    <button type="button" class="service-option barber-option ${b.id === "" ? "selected" : ""}" data-id="${b.id}">
      <strong>${b.nome}</strong>
      <span>${b.cargo || ""}</span>
    </button>
  `).join("");

  grid.querySelectorAll(".barber-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      maldiniBarbeiroSelecionadoId = btn.dataset.id;
      grid.querySelectorAll(".barber-option").forEach((b) => b.classList.toggle("selected", b === btn));
      maldiniHoraSelecionada = null;
      maldiniAtualizarHorariosDisponiveis();
    });
  });
}

async function maldiniAtualizarHorariosDisponiveis() {
  const wrap = document.getElementById("agendamento-horarios");
  if (!wrap) return;

  const data = document.getElementById("agendamento-data").value;

  if (!maldiniServicoSelecionado || !data) {
    wrap.innerHTML = `<p class="empty-state" style="padding:14px 0">Escolha o serviço e a data para ver os horários disponíveis.</p>`;
    return;
  }

  wrap.innerHTML = `<p class="empty-state" style="padding:14px 0">Carregando horários...</p>`;

  try {
    const query = new URLSearchParams({ data, servico_id: maldiniServicoSelecionado.id });
    if (maldiniBarbeiroSelecionadoId) query.set("barbeiro_id", maldiniBarbeiroSelecionadoId);

    const { horarios } = await maldiniFetchJSON(`/api/appointments/horarios-disponiveis?${query.toString()}`);

    if (horarios.length === 0) {
      wrap.innerHTML = `<p class="empty-state" style="padding:14px 0">Sem horários livres nesse dia. Tente outra data.</p>`;
      return;
    }

    wrap.innerHTML = horarios.map((h) => `
      <button type="button" class="slot-chip ${h === maldiniHoraSelecionada ? "selected" : ""}" data-hora="${h}">${h}</button>
    `).join("");

    wrap.querySelectorAll(".slot-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        maldiniHoraSelecionada = chip.dataset.hora;
        wrap.querySelectorAll(".slot-chip").forEach((c) => c.classList.toggle("selected", c === chip));
      });
    });
  } catch {
    wrap.innerHTML = `<p class="empty-state" style="padding:14px 0">Não foi possível carregar os horários agora.</p>`;
  }
}

async function maldiniRenderAgendamentos() {
  const lista = document.getElementById("appointments-list");
  if (!lista) return;

  try {
    const { agendamentos } = await maldiniFetchJSON("/api/appointments/minhas");

    if (agendamentos.length === 0) {
      lista.innerHTML = `<div class="empty-state">Você ainda não tem agendamentos. Escolha um serviço ao lado para marcar o seu horário.</div>`;
      return;
    }

    lista.innerHTML = agendamentos.map((a) => `
      <div class="appointment-item">
        <div class="info">
          <strong>${a.servico.nome}</strong>
          <span>${maldiniFormatDataBR(a.data)} às ${a.hora} · ${maldiniFormatPreco(a.servico.preco)}${a.barbeiro ? ` · com ${a.barbeiro.nome}` : ""}</span>
        </div>
        <span class="status">Confirmado</span>
        <button class="btn btn-danger btn-sm" data-cancelar="${a.id}">Cancelar</button>
      </div>
    `).join("");

    lista.querySelectorAll("[data-cancelar]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await maldiniApi(`/api/appointments/${btn.dataset.cancelar}`, { method: "DELETE" });
          await maldiniRenderAgendamentos();
          await maldiniAtualizarHorariosDisponiveis();
        } catch {
          btn.disabled = false;
        }
      });
    });
  } catch {
    lista.innerHTML = `<div class="empty-state">Não foi possível carregar seus agendamentos agora.</div>`;
  }
}

function maldiniInitFormAgendamento() {
  const form = document.getElementById("form-agendamento");
  if (!form) return;

  const inputData = document.getElementById("agendamento-data");
  inputData.min = new Date().toISOString().split("T")[0];
  inputData.addEventListener("change", () => {
    maldiniHoraSelecionada = null;
    maldiniAtualizarHorariosDisponiveis();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = document.getElementById("agendamento-msg");
    const data = inputData.value;

    if (!maldiniServicoSelecionado) {
      msg.textContent = "Selecione um serviço.";
      msg.className = "form-msg error";
      return;
    }
    if (!data) {
      msg.textContent = "Escolha a data.";
      msg.className = "form-msg error";
      return;
    }
    if (!maldiniHoraSelecionada) {
      msg.textContent = "Escolha um horário disponível.";
      msg.className = "form-msg error";
      return;
    }

    try {
      await maldiniApi("/api/appointments", {
        method: "POST",
        body: JSON.stringify({
          servico_id: maldiniServicoSelecionado.id,
          barbeiro_id: maldiniBarbeiroSelecionadoId || null,
          data,
          hora: maldiniHoraSelecionada
        })
      });

      msg.textContent = "Agendamento confirmado com sucesso!";
      msg.className = "form-msg success";

      maldiniServicoSelecionado = null;
      maldiniBarbeiroSelecionadoId = "";
      maldiniHoraSelecionada = null;
      form.reset();
      document.querySelectorAll(".service-option.selected").forEach((b) => b.classList.remove("selected"));
      document.querySelectorAll(".barber-option[data-id='']").forEach((b) => b.classList.add("selected"));
      document.getElementById("agendamento-horarios").innerHTML =
        `<p class="empty-state" style="padding:14px 0">Escolha o serviço e a data para ver os horários disponíveis.</p>`;

      await maldiniRenderAgendamentos();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = "form-msg error";
      maldiniAtualizarHorariosDisponiveis();
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  maldiniInitNavToggle();

  const usuario = await maldiniRequireAuth();
  if (!usuario) return;

  document.documentElement.classList.remove("auth-pending");

  maldiniRenderPerfil(usuario);
  await maldiniCarregarServicosEBarbeiros();
  maldiniRenderSeletorServicos();
  maldiniRenderSeletorBarbeiro();
  maldiniInitFormAgendamento();
  await maldiniRenderAgendamentos();

  const btnLogout = document.getElementById("btn-logout-dashboard");
  if (btnLogout) btnLogout.addEventListener("click", () => maldiniLogout());

  maldiniSetYear();
});
