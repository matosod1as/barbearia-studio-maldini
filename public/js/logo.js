// Logo oficial da Barbearia Studio Maldini (extraída do perfil no Booksy),
// exibida dentro de um selo branco circular para ficar legível sobre o
// fundo preto do site.
const MALDINI_LOGO_HTML = `
  <img class="maldini-logo-img" src="/assets/logo-maldini.jpeg" alt="Barbearia Studio Maldini" />
`;

function maldiniMontarLogos() {
  document.querySelectorAll("[data-maldini-logo]").forEach((el) => {
    el.innerHTML = MALDINI_LOGO_HTML;
  });
}

document.addEventListener("DOMContentLoaded", maldiniMontarLogos);
