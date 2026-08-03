// Brasão da Barbearia Studio Maldini — desenhado em SVG (coroa + monograma),
// inspirado na identidade visual oficial (preto & branco + coroa).
const MALDINI_LOGO_SVG = `
<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Brasão Barbearia Studio Maldini">
  <defs>
    <linearGradient id="maldiniGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#e4c97a" />
      <stop offset="100%" stop-color="#9c7c30" />
    </linearGradient>
  </defs>
  <circle cx="100" cy="100" r="92" fill="none" stroke="url(#maldiniGold)" stroke-width="2.5" />
  <circle cx="100" cy="100" r="80" fill="none" stroke="url(#maldiniGold)" stroke-width="1" stroke-dasharray="1 5" />
  <g transform="translate(73,32)" fill="url(#maldiniGold)">
    <path d="M0,34 L0,10 L14,22 L27,0 L40,22 L54,10 L54,34 Z" />
    <rect x="-4" y="34" width="62" height="10" />
    <circle cx="0" cy="10" r="4.5" />
    <circle cx="27" cy="0" r="4.5" />
    <circle cx="54" cy="10" r="4.5" />
  </g>
  <text x="100" y="128" text-anchor="middle" font-family="'Cinzel', serif" font-weight="700" font-size="30" fill="#f6f1e6" letter-spacing="2">MALDINI</text>
  <line x1="55" y1="144" x2="80" y2="144" stroke="url(#maldiniGold)" stroke-width="1" />
  <text x="100" y="149" text-anchor="middle" font-family="'Poppins', sans-serif" font-size="9" fill="url(#maldiniGold)" letter-spacing="4">BARBEARIA STUDIO</text>
  <line x1="120" y1="144" x2="145" y2="144" stroke="url(#maldiniGold)" stroke-width="1" />
</svg>`;

function maldiniMountLogos() {
  document.querySelectorAll("[data-maldini-logo]").forEach((el) => {
    el.innerHTML = MALDINI_LOGO_SVG;
  });
}

document.addEventListener("DOMContentLoaded", maldiniMountLogos);
