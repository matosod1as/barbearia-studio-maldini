// Utilidades compartilhadas entre as páginas do site.

function maldiniFormatPreco(valor) {
  return "R$ " + valor.toFixed(2).replace(".", ",");
}

async function maldiniFetchJSON(caminho) {
  const resposta = await fetch(caminho, { credentials: "include" });
  if (!resposta.ok) throw new Error(`Falha ao carregar ${caminho}`);
  return resposta.json();
}

function maldiniSetYear() {
  const el = document.getElementById("year");
  if (el) el.textContent = new Date().getFullYear();
}

function maldiniEhEquipe(usuario) {
  return Boolean(usuario) && (usuario.role === "barbeiro" || usuario.role === "super_admin");
}

function maldiniInitNavToggle() {
  const toggle = document.querySelector(".nav-toggle");
  const links = document.querySelector(".nav-links");
  if (!toggle || !links) return;
  toggle.addEventListener("click", () => {
    links.classList.toggle("open");
  });
  links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => links.classList.remove("open"))
  );
}
