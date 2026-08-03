// Mapa de localização da barbearia (Leaflet + OpenStreetMap, sem API key).

function maldiniInitMap(negocio) {
  const el = document.getElementById("map");
  if (!el || typeof L === "undefined" || !negocio?.coordenadas) return;

  const { lat, lng } = negocio.coordenadas;
  const mapa = L.map(el, { scrollWheelZoom: false }).setView([lat, lng], 16);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> colaboradores',
    maxZoom: 19
  }).addTo(mapa);

  const iconeMaldini = L.divIcon({
    className: "maldini-map-pin",
    html: "<span>M</span>",
    iconSize: [36, 44],
    iconAnchor: [18, 44],
    popupAnchor: [0, -40]
  });

  L.marker([lat, lng], { icon: iconeMaldini })
    .addTo(mapa)
    .bindPopup(`<strong>${negocio.nomeCompleto}</strong><br>${negocio.endereco}`)
    .openPopup();
}
