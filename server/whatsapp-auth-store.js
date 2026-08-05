// Guarda a sessão do WhatsApp (Baileys) no banco em vez de arquivos locais.
// Isso é essencial porque o disco da Render é apagado a cada deploy/reinício
// do plano gratuito — sem isso, seria preciso escanear o QR code de novo
// toda vez que o serviço reiniciasse.

const { initAuthCreds, BufferJSON, proto } = require("@whiskeysockets/baileys");
const { get, run } = require("./db");

async function lerChave(chave) {
  const linha = await get("SELECT valor FROM whatsapp_auth WHERE chave = ?", [chave]);
  if (!linha) return null;
  return JSON.parse(linha.valor, BufferJSON.reviver);
}

async function salvarChave(chave, dado) {
  const valor = JSON.stringify(dado, BufferJSON.replacer);
  await run(
    `INSERT INTO whatsapp_auth (chave, valor) VALUES (?, ?)
     ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor`,
    [chave, valor]
  );
}

async function removerChave(chave) {
  await run("DELETE FROM whatsapp_auth WHERE chave = ?", [chave]);
}

async function useDbAuthState() {
  const credsSalvas = await lerChave("creds");
  const creds = credsSalvas || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (tipo, ids) => {
          const dados = {};
          await Promise.all(
            ids.map(async (id) => {
              let valor = await lerChave(`${tipo}-${id}`);
              if (tipo === "app-state-sync-key" && valor) {
                valor = proto.Message.AppStateSyncKeyData.fromObject(valor);
              }
              dados[id] = valor;
            })
          );
          return dados;
        },
        set: async (dados) => {
          const tarefas = [];
          for (const categoria in dados) {
            for (const id in dados[categoria]) {
              const valor = dados[categoria][id];
              const chave = `${categoria}-${id}`;
              tarefas.push(valor ? salvarChave(chave, valor) : removerChave(chave));
            }
          }
          await Promise.all(tarefas);
        }
      }
    },
    saveCreds: () => salvarChave("creds", creds),
    limparSessao: async () => {
      await run("DELETE FROM whatsapp_auth");
    }
  };
}

module.exports = { useDbAuthState };
