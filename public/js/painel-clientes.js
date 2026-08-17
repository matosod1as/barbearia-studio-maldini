// Painel "clientes que sumiram" — agrupa por dias desde a última visita e
// permite mandar uma mensagem de reengajamento por WhatsApp direto da lista.

const MALDINI_GRUPOS_CLIENTES = [
  { chave: "quarenta_mais", titulo: "Mais de 40 dias sem vir" },
  { chave: "trinta1_40", titulo: "31–40 dias sem vir" },
  { chave: "vinte1_30", titulo: "21–30 dias sem vir" },
  { chave: "onze20", titulo: "11–20 dias sem vir" },
  { chave: "ate10", titulo: "Até 10 dias sem vir" },
  { chave: "nunca", titulo: "Nunca agendaram" }
];

function maldiniBucketDias(dias) {
  if (dias === null) return "nunca";
  if (dias <= 10) return "ate10";
  if (dias <= 20) return "onze20";
  if (dias <= 30) return "vinte1_30";
  if (dias <= 40) return "trinta1_40";
  return "quarenta_mais";
}

function maldiniFormatDataBR(iso) {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function maldiniMensagemPadrao(cliente) {
  const primeiroNome = cliente.nome.trim().split(" ")[0];
  if (cliente.diasSemVir === null) {
    return `Olá, ${primeiroNome}! Vimos que você se cadastrou no nosso site mas ainda não agendou um horário. Vem conhecer a Barbearia Studio Maldini! 💈`;
  }
  return `Olá, ${primeiroNome}! Faz ${cliente.diasSemVir} dias que você não aparece na Barbearia Studio Maldini 💈 Que tal agendar um horário? Estamos te esperando!`;
}

function maldiniLinhaCliente(c) {
  const infoVisita = c.ultimaVisita
    ? `Última vez: ${maldiniFormatDataBR(c.ultimaVisita)} (${c.ultimoServico}${c.ultimoBarbeiro ? " com " + c.ultimoBarbeiro : ""}) · ${c.diasSemVir} dias sem vir`
    : "Nunca agendou";

  return `
    <div class="cliente-item">
      <div class="appointment-item">
        <div class="info">
          <strong>${c.nome}</strong>
          <span>${c.telefone || "sem telefone cadastrado"} · ${infoVisita}</span>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-toggle-msg="${c.id}" ${c.telefone ? "" : "disabled"}>Enviar WhatsApp</button>
      </div>
      <div class="msg-composer" id="composer-${c.id}" hidden>
        <textarea class="msg-textarea" id="texto-${c.id}" rows="3"></textarea>
        <div class="msg-composer-actions">
          <button type="button" class="btn btn-primary btn-sm" data-enviar="${c.id}">Enviar mensagem</button>
          <button type="button" class="btn btn-outline btn-sm" data-cancelar-msg="${c.id}">Cancelar</button>
        </div>
        <p class="form-msg" id="msg-status-${c.id}"></p>
      </div>
    </div>
  `;
}

function maldiniWireBotoesClientes(clientes) {
  document.querySelectorAll("[data-toggle-msg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.toggleMsg;
      const composer = document.getElementById(`composer-${id}`);
      const jaAberto = !composer.hidden;

      document.querySelectorAll(".msg-composer").forEach((c) => { c.hidden = true; });

      if (!jaAberto) {
        const cliente = clientes.find((c) => c.id === id);
        const textarea = document.getElementById(`texto-${id}`);
        textarea.value = maldiniMensagemPadrao(cliente);
        composer.hidden = false;
        textarea.focus();
      }
    });
  });

  document.querySelectorAll("[data-cancelar-msg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById(`composer-${btn.dataset.cancelarMsg}`).hidden = true;
    });
  });

  document.querySelectorAll("[data-enviar]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.enviar;
      const texto = document.getElementById(`texto-${id}`).value.trim();
      const status = document.getElementById(`msg-status-${id}`);

      if (!texto) {
        status.textContent = "Escreva uma mensagem.";
        status.className = "form-msg error";
        return;
      }

      btn.disabled = true;
      status.textContent = "Enviando...";
      status.className = "form-msg";

      try {
        await maldiniApi(`/api/admin/clientes/${id}/whatsapp`, {
          method: "POST",
          body: JSON.stringify({ mensagem: texto })
        });
        status.textContent = "Mensagem enviada! ✅";
        status.className = "form-msg success";
      } catch (err) {
        status.textContent = err.message;
        status.className = "form-msg error";
      } finally {
        btn.disabled = false;
      }
    });
  });
}

async function maldiniCarregarClientes() {
  const container = document.getElementById("grupos-clientes");
  if (!container) return;

  container.innerHTML = `<p class="empty-state">Carregando...</p>`;

  try {
    const { clientes } = await maldiniFetchJSON("/api/admin/clientes");

    const grupos = {};
    MALDINI_GRUPOS_CLIENTES.forEach((g) => { grupos[g.chave] = []; });
    clientes.forEach((c) => grupos[maldiniBucketDias(c.diasSemVir)].push(c));

    container.innerHTML = MALDINI_GRUPOS_CLIENTES.map((g) => {
      const itens = grupos[g.chave];
      return `
        <div class="card" style="margin-bottom:20px">
          <h2>${g.titulo} <span class="grupo-contagem">(${itens.length})</span></h2>
          ${itens.length === 0
            ? `<p class="empty-state">Ninguém nessa faixa.</p>`
            : itens.map(maldiniLinhaCliente).join("")}
        </div>
      `;
    }).join("");

    maldiniWireBotoesClientes(clientes);
  } catch {
    container.innerHTML = `<p class="empty-state">Não foi possível carregar os clientes agora.</p>`;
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

  await maldiniCarregarClientes();

  const btnLogout = document.getElementById("btn-logout-clientes");
  if (btnLogout) btnLogout.addEventListener("click", () => maldiniLogout());

  maldiniSetYear();
});
