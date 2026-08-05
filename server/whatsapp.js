// Envio de confirmação de agendamento por WhatsApp, usando o próprio número
// da barbearia (conexão no estilo WhatsApp Web, via Baileys — não é a API
// oficial paga do WhatsApp Business).
//
// IMPORTANTE: por não ser a API oficial, isso está fora dos termos de uso
// do WhatsApp. Numa barbearia pequena o risco de bloqueio é baixo, mas existe.

const makeWASocket = require("@whiskeysockets/baileys").default;
const { DisconnectReason, fetchLatestBaileysVersion } = require("@whiskeysockets/baileys");
const QRCode = require("qrcode");
const { useDbAuthState } = require("./whatsapp-auth-store");

let sock = null;
let qrAtual = null;
let status = "desconectado"; // desconectado | conectando | aguardando_qr | conectado

async function iniciarWhatsapp() {
  status = "conectando";
  const { state, saveCreds } = await useDbAuthState();
  const { version } = await fetchLatestBaileysVersion();

  sock = makeWASocket({
    auth: state,
    version,
    printQRInTerminal: false,
    syncFullHistory: false
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      qrAtual = qr;
      status = "aguardando_qr";
    }

    if (connection === "open") {
      qrAtual = null;
      status = "conectado";
      console.log("WhatsApp conectado.");
    }

    if (connection === "close") {
      const motivo = lastDisconnect?.error?.output?.statusCode;
      if (motivo === DisconnectReason.loggedOut) {
        status = "desconectado";
        qrAtual = null;
        console.log("WhatsApp desconectado (logout). Escaneie o QR novamente em /admin/whatsapp/qr.");
      } else {
        status = "conectando";
        console.log("Conexão do WhatsApp caiu, tentando reconectar...");
        iniciarWhatsapp();
      }
    }
  });
}

function formatarNumeroBrasil(telefone) {
  const digitos = String(telefone || "").replace(/\D/g, "");
  if (!digitos) return null;
  if (digitos.startsWith("55") && digitos.length >= 12) return digitos;
  if (digitos.length >= 10) return `55${digitos}`;
  return null;
}

// Nunca lança erro — envio de WhatsApp é "melhor esforço" e jamais deve
// impedir ou atrasar a confirmação de um agendamento.
async function enviarMensagem(telefone, texto) {
  if (!sock || status !== "conectado") {
    console.warn("WhatsApp não conectado; mensagem de confirmação não enviada.");
    return false;
  }

  const numero = formatarNumeroBrasil(telefone);
  if (!numero) {
    console.warn("Telefone inválido para envio de WhatsApp:", telefone);
    return false;
  }

  try {
    await sock.sendMessage(`${numero}@s.whatsapp.net`, { text: texto });
    return true;
  } catch (err) {
    console.error("Falha ao enviar mensagem no WhatsApp:", err);
    return false;
  }
}

function statusAtual() {
  return { status, temQr: Boolean(qrAtual) };
}

async function qrComoImagemDataUrl() {
  if (!qrAtual) return null;
  return QRCode.toDataURL(qrAtual);
}

module.exports = { iniciarWhatsapp, enviarMensagem, statusAtual, qrComoImagemDataUrl };
