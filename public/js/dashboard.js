// Lógica da área do cliente: perfil, seleção de serviço/barbeiro/dia/horário,
// resumo e agendamentos.

const DIAS_ABREV = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DIAS_NA_ESTEIRA = 21; // quantos dias mostrar no seletor de data

let maldiniServicos = [];
let maldiniBarbeiros = [];
let maldiniNegocio = null;
let maldiniServicoSelecionado = null;
let maldiniBarbeiroSelecionadoId = ""; // "" = sem preferência
let maldiniDataSelecionada = null; // "AAAA-MM-DD"
let maldiniHoraSelecionada = null;

function maldiniFormatDataBR(isoDate) {
  const [ano, mes, dia] = isoDate.split("-");
  return `${dia}/${mes}/${ano}`;
}

function maldiniHojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function maldiniRenderPerfil(usuario) {
  document.getElementById("saudacao-nome").textContent = usuario.nome.split(" ")[0];
  document.getElementById("perfil-nome").textContent = usuario.nome;
  document.getElementById("perfil-email").textContent = usuario.email;
  document.getElementById("perfil-telefone").textContent = usuario.telefone || "—";
  document.getElementById("perfil-desde").textContent = new Date(usuario.criadoEm).toLocaleDateString("pt-BR");
}

async function maldiniCarregarDadosIniciais() {
  const [servicosResp, barbeirosResp, negocio] = await Promise.all([
    maldiniFetchJSON("/api/services"),
    maldiniFetchJSON("/api/barbers"),
    maldiniFetchJSON("/api/negocio")
  ]);
  maldiniServicos = servicosResp.servicos;
  maldiniBarbeiros = barbeirosResp.barbeiros;
  maldiniNegocio = negocio;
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
      maldiniAtualizarResumo();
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
      maldiniAtualizarResumo();
    });
  });
}

function maldiniRenderDateStrip() {
  const strip = document.getElementById("agendamento-data-strip");
  if (!strip || !maldiniNegocio) return;

  const hoje = new Date();
  const dias = [];
  for (let i = 0; i < DIAS_NA_ESTEIRA; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const weekday = d.getDay();
    const fechado = Boolean(maldiniNegocio.horarios[weekday]?.fechado);
    dias.push({ iso, weekday, dia: d.getDate(), fechado });
  }

  strip.innerHTML = dias.map((d) => `
    <button type="button" class="date-card ${d.fechado ? "disabled" : ""}" data-data="${d.iso}" ${d.fechado ? "disabled" : ""}>
      <span class="dow">${DIAS_ABREV[d.weekday]}</span>
      <span class="dom">${d.dia}</span>
    </button>
  `).join("");

  strip.querySelectorAll(".date-card:not(.disabled)").forEach((btn) => {
    btn.addEventListener("click", () => {
      maldiniDataSelecionada = btn.dataset.data;
      strip.querySelectorAll(".date-card").forEach((b) => b.classList.toggle("selected", b === btn));
      maldiniHoraSelecionada = null;
      maldiniAtualizarHorariosDisponiveis();
      maldiniAtualizarResumo();
    });
  });

  // Seleciona automaticamente o primeiro dia disponível (geralmente hoje).
  const primeiroDisponivel = strip.querySelector(".date-card:not(.disabled)");
  if (primeiroDisponivel) primeiroDisponivel.click();
}

function maldiniAgruparPorPeriodo(horarios) {
  const grupos = [
    { titulo: "Manhã", min: 0, max: 719, itens: [] },
    { titulo: "Tarde", min: 720, max: 1079, itens: [] },
    { titulo: "Noite", min: 1080, max: 1439, itens: [] }
  ];
  for (const h of horarios) {
    const [hh, mm] = h.split(":").map(Number);
    const minutos = hh * 60 + mm;
    const grupo = grupos.find((g) => minutos >= g.min && minutos <= g.max);
    if (grupo) grupo.itens.push(h);
  }
  return grupos.filter((g) => g.itens.length > 0);
}

async function maldiniAtualizarHorariosDisponiveis() {
  const wrap = document.getElementById("agendamento-horarios");
  if (!wrap) return;

  if (!maldiniServicoSelecionado || !maldiniDataSelecionada) {
    wrap.innerHTML = `<p class="empty-state" style="padding:14px 0">Escolha o serviço e o dia para ver os horários disponíveis.</p>`;
    return;
  }

  wrap.innerHTML = `<p class="empty-state" style="padding:14px 0">Carregando horários...</p>`;

  try {
    const query = new URLSearchParams({ data: maldiniDataSelecionada, servico_id: maldiniServicoSelecionado.id });
    if (maldiniBarbeiroSelecionadoId) query.set("barbeiro_id", maldiniBarbeiroSelecionadoId);

    const { horarios } = await maldiniFetchJSON(`/api/appointments/horarios-disponiveis?${query.toString()}`);

    if (horarios.length === 0) {
      wrap.innerHTML = `<p class="empty-state" style="padding:14px 0">Sem horários livres nesse dia. Escolha outro dia.</p>`;
      return;
    }

    const grupos = maldiniAgruparPorPeriodo(horarios);

    wrap.innerHTML = grupos.map((g) => `
      <div class="slot-group">
        <p class="slot-group-title">${g.titulo}</p>
        <div class="slot-chips">
          ${g.itens.map((h) => `
            <button type="button" class="slot-chip ${h === maldiniHoraSelecionada ? "selected" : ""}" data-hora="${h}">${h}</button>
          `).join("")}
        </div>
      </div>
    `).join("");

    wrap.querySelectorAll(".slot-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        maldiniHoraSelecionada = chip.dataset.hora;
        wrap.querySelectorAll(".slot-chip").forEach((c) => c.classList.toggle("selected", c === chip));
        maldiniAtualizarResumo();
      });
    });
  } catch {
    wrap.innerHTML = `<p class="empty-state" style="padding:14px 0">Não foi possível carregar os horários agora.</p>`;
  }
}

function maldiniAtualizarResumo() {
  const card = document.getElementById("booking-summary");
  if (!card) return;

  if (!maldiniServicoSelecionado) {
    card.hidden = true;
    return;
  }
  card.hidden = false;

  const nomeBarbeiro = maldiniBarbeiroSelecionadoId
    ? maldiniBarbeiros.find((b) => b.id === maldiniBarbeiroSelecionadoId)?.nome || "—"
    : "Sem preferência";

  document.getElementById("resumo-servico").textContent = maldiniServicoSelecionado.nome;
  document.getElementById("resumo-barbeiro").textContent = nomeBarbeiro;
  document.getElementById("resumo-data").textContent = maldiniDataSelecionada
    ? maldiniFormatDataBR(maldiniDataSelecionada)
    : "—";
  document.getElementById("resumo-horario").textContent = maldiniHoraSelecionada || "—";
  document.getElementById("resumo-preco").textContent = maldiniFormatPreco(maldiniServicoSelecionado.preco);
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

function maldiniResetarFormulario() {
  maldiniServicoSelecionado = null;
  maldiniBarbeiroSelecionadoId = "";
  maldiniHoraSelecionada = null;

  document.querySelectorAll(".service-option.selected").forEach((b) => b.classList.remove("selected"));
  document.querySelectorAll(".barber-option[data-id='']").forEach((b) => b.classList.add("selected"));
  document.getElementById("agendamento-horarios").innerHTML =
    `<p class="empty-state" style="padding:14px 0">Escolha o serviço e o dia para ver os horários disponíveis.</p>`;

  maldiniRenderDateStrip();
  maldiniAtualizarResumo();
}

function maldiniInitFormAgendamento() {
  const form = document.getElementById("form-agendamento");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = document.getElementById("agendamento-msg");

    if (!maldiniServicoSelecionado) {
      msg.textContent = "Selecione um serviço.";
      msg.className = "form-msg error";
      return;
    }
    if (!maldiniDataSelecionada) {
      msg.textContent = "Escolha o dia.";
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
          data: maldiniDataSelecionada,
          hora: maldiniHoraSelecionada
        })
      });

      msg.textContent = "Agendamento confirmado com sucesso!";
      msg.className = "form-msg success";

      maldiniResetarFormulario();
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

  const linkAdmin = document.getElementById("link-painel-admin");
  if (linkAdmin && maldiniEhEquipe(usuario)) linkAdmin.hidden = false;

  maldiniRenderPerfil(usuario);
  await maldiniCarregarDadosIniciais();
  maldiniRenderSeletorServicos();
  maldiniRenderSeletorBarbeiro();
  maldiniRenderDateStrip();
  maldiniInitFormAgendamento();
  maldiniAtualizarResumo();
  await maldiniRenderAgendamentos();

  const btnLogout = document.getElementById("btn-logout-dashboard");
  if (btnLogout) btnLogout.addEventListener("click", () => maldiniLogout());

  maldiniSetYear();
});
