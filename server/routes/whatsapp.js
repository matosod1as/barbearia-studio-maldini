const express = require("express");
const { statusAtual, qrComoImagemDataUrl } = require("../whatsapp");

const router = express.Router();

function exigirAdmin(req, res, next) {
  const segredo = process.env.ADMIN_SECRET;
  if (!segredo || req.query.secret !== segredo) {
    return res.status(403).send("Acesso negado.");
  }
  next();
}

router.get("/status", exigirAdmin, (_req, res) => {
  res.json(statusAtual());
});

router.get("/qr", exigirAdmin, async (req, res) => {
  const info = statusAtual();
  const qrDataUrl = await qrComoImagemDataUrl();
  const segredo = encodeURIComponent(req.query.secret);

  let corpo;
  if (info.status === "conectado") {
    corpo = `<p class="ok">✅ WhatsApp conectado — as confirmações de agendamento já são enviadas automaticamente.</p>`;
  } else if (qrDataUrl) {
    corpo = `
      <img src="${qrDataUrl}" width="280" height="280" alt="QR Code do WhatsApp" />
      <p>No celular da barbearia: abra o WhatsApp → <strong>Aparelhos conectados</strong> → <strong>Conectar um aparelho</strong> e escaneie este código.</p>
    `;
  } else {
    corpo = `<p>Gerando QR code... esta página atualiza sozinha.</p>`;
  }

  res.send(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Conectar WhatsApp — Barbearia Studio Maldini</title>
  <meta http-equiv="refresh" content="5;url=/admin/whatsapp/qr?secret=${segredo}" />
  <style>
    body { background:#0a0a0a; color:#f5f5f5; font-family:sans-serif; display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:100vh; gap:16px; text-align:center; padding:24px; margin:0; }
    img { border-radius:12px; background:#fff; padding:12px; }
    p { max-width: 360px; color:#a3a3a3; }
    .ok { color:#4caf7d; }
    h1 { font-size:1.3rem; }
  </style>
</head>
<body>
  <h1>Conectar WhatsApp da barbearia</h1>
  <p>Status atual: ${info.status}</p>
  ${corpo}
</body>
</html>`);
});

module.exports = router;
