// Comportamento geral do site (menu, header dinâmico, listagens vindas da API)
// Depende de js/utils.js (maldiniFetchJSON, maldiniFormatPreco, maldiniSetYear, maldiniInitNavToggle)

function maldiniRenderHeaderAuth(usuario) {
  const slot = document.querySelector("[data-auth-slot]");
  if (!slot) return;

  if (usuario) {
    const inicial = usuario.nome.trim().charAt(0).toUpperCase();
    const linkAdmin = maldiniEhEquipe(usuario)
      ? `<a href="painel-admin.html" class="btn btn-outline btn-sm nav-btn-secondary">Painel Admin</a>`
      : "";
    slot.innerHTML = `
      <a href="area-cliente.html" class="user-chip">
        <span class="avatar">${inicial}</span>
        <span class="long">${usuario.nome.split(" ")[0]}</span>
      </a>
      ${linkAdmin}
      <button class="btn btn-outline btn-sm nav-btn-secondary" id="btn-logout">Sair</button>
    `;
    const btnLogout = document.getElementById("btn-logout");
    if (btnLogout) btnLogout.addEventListener("click", () => maldiniLogout());
  } else {
    slot.innerHTML = `
      <a href="login.html" class="btn btn-outline btn-sm nav-btn-secondary">Entrar</a>
      <a href="login.html#cadastro" class="btn btn-primary btn-sm">Agendar horário</a>
    `;
  }
}

function maldiniServiceCardHTML(servico, usuario) {
  const linkDestino = usuario
    ? `area-cliente.html?servico=${servico.id}`
    : `login.html?servico=${servico.id}`;

  return `
    <article class="service-card ${servico.destaque ? "destaque" : ""}">
      ${servico.destaque ? '<span class="tag">Mais pedido</span>' : ""}
      <h3>${servico.nome}</h3>
      <p>${servico.descricao}</p>
      <div class="service-meta">
        <span class="service-price">${maldiniFormatPreco(servico.preco)}</span>
        <span class="service-duration">${servico.duracao} min</span>
      </div>
      <a href="${linkDestino}" class="btn btn-outline btn-block btn-sm">Agendar</a>
    </article>
  `;
}

async function maldiniRenderServices(usuario) {
  const grid = document.getElementById("services-grid");
  if (!grid) return;
  try {
    const { servicos } = await maldiniFetchJSON("/api/services");
    grid.innerHTML = servicos.map((s) => maldiniServiceCardHTML(s, usuario)).join("");
  } catch {
    grid.innerHTML = `<p>Não foi possível carregar os serviços agora. Tente recarregar a página.</p>`;
  }
}

// Fotos reais da equipe (extraídas do perfil no Booksy).
const MALDINI_FOTOS_BARBEIRO = {
  "lincoln-maldini": "assets/equipe/lincoln-maldini.jpeg",
  "kaylon": "assets/equipe/kaylon.jpeg"
};

async function maldiniRenderTeam() {
  const grid = document.getElementById("team-grid");
  if (!grid) return;
  try {
    const { barbeiros } = await maldiniFetchJSON("/api/barbers");
    grid.innerHTML = barbeiros.map((b) => {
      const foto = MALDINI_FOTOS_BARBEIRO[b.id];
      const avatar = foto
        ? `<img class="team-avatar team-avatar-photo" src="${foto}" alt="${b.nome}" loading="lazy" />`
        : `<div class="team-avatar">${b.nome.trim().charAt(0).toUpperCase()}</div>`;
      return `
        <div class="team-card">
          ${avatar}
          <h3>${b.nome}</h3>
          <span>${b.cargo}</span>
        </div>
      `;
    }).join("");
  } catch {
    grid.innerHTML = "";
  }
}

function maldiniInitLightbox() {
  const lightbox = document.getElementById("lightbox");
  const img = document.getElementById("lightbox-img");
  const btnFechar = document.getElementById("lightbox-close");
  if (!lightbox || !img) return;

  function abrir(src, alt) {
    img.src = src;
    img.alt = alt || "";
    lightbox.hidden = false;
  }

  function fechar() {
    lightbox.hidden = true;
    img.src = "";
  }

  document.querySelectorAll(".portfolio-item").forEach((item) => {
    item.addEventListener("click", () => {
      abrir(item.dataset.full, item.querySelector("img")?.alt);
    });
  });

  btnFechar?.addEventListener("click", fechar);
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) fechar();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !lightbox.hidden) fechar();
  });
}

function maldiniRenderReviews() {
  const grid = document.getElementById("reviews-grid");
  if (!grid || typeof MALDINI_DEPOIMENTOS === "undefined") return;
  grid.innerHTML = MALDINI_DEPOIMENTOS.map((r) => `
    <div class="review-card">
      <div class="stars">★★★★★</div>
      <p>“${r.texto}”</p>
      <div class="review-author">
        <strong>${r.nome}</strong>
        <span>${r.servico}</span>
      </div>
    </div>
  `).join("");
}

async function maldiniRenderNegocio() {
  const table = document.getElementById("hours-table");
  const amenityList = document.getElementById("amenity-list");
  const mapEl = document.getElementById("map");
  if (!table && !amenityList && !mapEl) return null;

  try {
    const negocio = await maldiniFetchJSON("/api/negocio");

    if (table) {
      table.innerHTML = negocio.horarios.map((h) => `
        <tr><td>${h.dia}</td><td>${h.fechado ? "Fechado" : `${h.abre} – ${h.fecha}`}</td></tr>
      `).join("");
    }

    if (amenityList) {
      amenityList.innerHTML = negocio.comodidades.map((a) => `
        <li><span class="icon">✓</span> ${a}</li>
      `).join("");
    }

    document.querySelectorAll("[data-negocio-telefone]").forEach((el) => {
      el.textContent = negocio.telefone;
    });

    return negocio;
  } catch {
    return null;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  maldiniInitNavToggle();

  const usuario = await maldiniGetCurrentUser();
  maldiniRenderHeaderAuth(usuario);

  maldiniRenderServices(usuario);
  maldiniRenderTeam();
  maldiniRenderReviews();
  maldiniInitLightbox();

  const negocio = await maldiniRenderNegocio();
  if (negocio && typeof maldiniInitMap === "function") {
    maldiniInitMap(negocio);
  }

  maldiniSetYear();
});
