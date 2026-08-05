const express = require("express");
const { uuid, get, all, run } = require("../db");
const { exigirAutenticacao } = require("../middleware/auth");
const { enviarMensagem } = require("../whatsapp");

const router = express.Router();

const PASSO_MIN = 30; // granularidade dos horários oferecidos

function paraMinutos(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function paraHHMM(minutos) {
  const h = String(Math.floor(minutos / 60)).padStart(2, "0");
  const m = String(minutos % 60).padStart(2, "0");
  return `${h}:${m}`;
}

// Constrói a data localmente a partir dos componentes (evita o bug clássico de
// `new Date("YYYY-MM-DD")` interpretar como UTC e "voltar" um dia em fusos negativos).
function dataLocal(dataStr) {
  const [y, m, d] = dataStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function hojeStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function agoraMinutos() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function horarioValido(str) {
  return /^\d{2}:\d{2}$/.test(str);
}

function dataValida(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function formatarDataBR(iso) {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function montarMensagemConfirmacao({ nomeCliente, servico, barbeiro, data, hora, preco }) {
  const precoBR = "R$ " + preco.toFixed(2).replace(".", ",");
  const primeiroNome = String(nomeCliente || "").trim().split(" ")[0] || "cliente";
  return `Olá, ${primeiroNome}! 💈

Seu horário na *Barbearia Studio Maldini* foi confirmado:

*Serviço:* ${servico}
*Barbeiro:* ${barbeiro || "a definir"}
*Data:* ${formatarDataBR(data)} às ${hora}
*Valor:* ${precoBR}

📍 R. Várzea da Palma, 135 - Sala 101, Esquina, Três Marias - MG

Cancelamento gratuito com até 2h de antecedência. Até lá!`;
}

async function buscarHorarioFuncionamento(dataStr) {
  const weekday = dataLocal(dataStr).getDay();
  return get("SELECT * FROM business_hours WHERE weekday = ?", [weekday]);
}

function gerarSlotsCandidatos(abre, fecha, duracaoMin) {
  const slots = [];
  const fechaMin = paraMinutos(fecha);
  for (let atual = paraMinutos(abre); atual + duracaoMin <= fechaMin; atual += PASSO_MIN) {
    slots.push(paraHHMM(atual));
  }
  return slots;
}

async function listarBarbeiros() {
  return all("SELECT id, nome, cargo FROM barbers ORDER BY rowid");
}

// Agendamentos existentes numa data, com a duração do serviço já resolvida.
async function agendamentosDoDia(dataStr) {
  return all(
    `SELECT a.id, a.barber_id, a.hora, s.duracao_min
     FROM appointments a
     JOIN services s ON s.id = a.service_id
     WHERE a.data = ?`,
    [dataStr]
  );
}

function haConflito(agendamentos, barberId, inicioMin, duracaoMin) {
  const fimMin = inicioMin + duracaoMin;
  return agendamentos.some((a) => {
    if (a.barber_id !== barberId) return false;
    const aInicio = paraMinutos(a.hora);
    const aFim = aInicio + Number(a.duracao_min);
    // Duas faixas [inicio, fim) se sobrepõem quando uma começa antes da outra terminar.
    return inicioMin < aFim && aInicio < fimMin;
  });
}

router.get("/horarios-disponiveis", async (req, res) => {
  const { data, servico_id: servicoId, barbeiro_id: barbeiroId } = req.query;

  if (!dataValida(data || "")) {
    return res.status(400).json({ erro: "Parâmetro 'data' inválido (use AAAA-MM-DD)." });
  }
  const servico = await get("SELECT * FROM services WHERE id = ?", [servicoId]);
  if (!servico) {
    return res.status(400).json({ erro: "Serviço inválido." });
  }
  const duracaoMin = Number(servico.duracao_min);

  const horarioFuncionamento = await buscarHorarioFuncionamento(data);
  if (!horarioFuncionamento || horarioFuncionamento.fechado) {
    return res.json({ horarios: [] });
  }

  const candidatos = gerarSlotsCandidatos(horarioFuncionamento.abre, horarioFuncionamento.fecha, duracaoMin);
  const agendamentos = await agendamentosDoDia(data);
  const barbeiros = await listarBarbeiros();
  const ehHoje = data === hojeStr();
  const agora = agoraMinutos();

  const barbeirosParaChecar = barbeiroId ? [barbeiroId] : barbeiros.map((b) => b.id);

  const horarios = candidatos.filter((slot) => {
    const inicioMin = paraMinutos(slot);
    if (ehHoje && inicioMin <= agora) return false;
    return barbeirosParaChecar.some(
      (bId) => !haConflito(agendamentos, bId, inicioMin, duracaoMin)
    );
  });

  res.json({ horarios });
});

router.get("/minhas", exigirAutenticacao, async (req, res) => {
  const linhas = await all(
    `SELECT a.id, a.data, a.hora, a.status, a.criado_em,
            s.id AS servico_id, s.nome AS servico_nome, s.preco_centavos, s.duracao_min,
            b.id AS barbeiro_id, b.nome AS barbeiro_nome
     FROM appointments a
     JOIN services s ON s.id = a.service_id
     LEFT JOIN barbers b ON b.id = a.barber_id
     WHERE a.user_id = ?
     ORDER BY a.data, a.hora`,
    [req.userId]
  );

  res.json({
    agendamentos: linhas.map((l) => ({
      id: l.id,
      data: l.data,
      hora: l.hora,
      status: l.status,
      servico: { id: l.servico_id, nome: l.servico_nome, preco: Number(l.preco_centavos) / 100, duracao: Number(l.duracao_min) },
      barbeiro: l.barbeiro_id ? { id: l.barbeiro_id, nome: l.barbeiro_nome } : null
    }))
  });
});

router.post("/", exigirAutenticacao, async (req, res) => {
  const servicoId = String(req.body?.servico_id || "");
  const barbeiroIdPedido = req.body?.barbeiro_id ? String(req.body.barbeiro_id) : null;
  const data = String(req.body?.data || "");
  const hora = String(req.body?.hora || "");

  if (!dataValida(data) || !horarioValido(hora)) {
    return res.status(400).json({ erro: "Data ou horário inválidos." });
  }

  const servico = await get("SELECT * FROM services WHERE id = ?", [servicoId]);
  if (!servico) {
    return res.status(400).json({ erro: "Serviço inválido." });
  }
  const duracaoMin = Number(servico.duracao_min);

  if (barbeiroIdPedido) {
    const barbeiroExiste = await get("SELECT id FROM barbers WHERE id = ?", [barbeiroIdPedido]);
    if (!barbeiroExiste) {
      return res.status(400).json({ erro: "Barbeiro inválido." });
    }
  }

  const horarioFuncionamento = await buscarHorarioFuncionamento(data);
  if (!horarioFuncionamento || horarioFuncionamento.fechado) {
    return res.status(409).json({ erro: "A barbearia está fechada nesse dia." });
  }

  const inicioMin = paraMinutos(hora);
  const fimMin = inicioMin + duracaoMin;
  if (inicioMin < paraMinutos(horarioFuncionamento.abre) || fimMin > paraMinutos(horarioFuncionamento.fecha)) {
    return res.status(409).json({ erro: "Horário fora do funcionamento da barbearia para esse serviço." });
  }

  if (data === hojeStr() && inicioMin <= agoraMinutos()) {
    return res.status(409).json({ erro: "Esse horário já passou." });
  }

  // Revalida disponibilidade no servidor (nunca confia no horário vindo do cliente).
  const agendamentos = await agendamentosDoDia(data);
  let barbeiroFinal = barbeiroIdPedido;

  if (barbeiroFinal) {
    if (haConflito(agendamentos, barbeiroFinal, inicioMin, duracaoMin)) {
      return res.status(409).json({ erro: "Esse barbeiro já está ocupado nesse horário. Escolha outro horário." });
    }
  } else {
    const barbeiros = await listarBarbeiros();
    const livre = barbeiros.find((b) => !haConflito(agendamentos, b.id, inicioMin, duracaoMin));
    if (!livre) {
      return res.status(409).json({ erro: "Nenhum barbeiro está disponível nesse horário. Escolha outro horário." });
    }
    barbeiroFinal = livre.id;
  }

  const agendamento = {
    id: uuid(),
    user_id: req.userId,
    service_id: servico.id,
    barber_id: barbeiroFinal,
    data,
    hora,
    status: "confirmado",
    criado_em: new Date().toISOString()
  };

  await run(
    `INSERT INTO appointments (id, user_id, service_id, barber_id, data, hora, status, criado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      agendamento.id, agendamento.user_id, agendamento.service_id, agendamento.barber_id,
      agendamento.data, agendamento.hora, agendamento.status, agendamento.criado_em
    ]
  );

  const barbeiro = await get("SELECT id, nome FROM barbers WHERE id = ?", [barbeiroFinal]);

  res.status(201).json({
    agendamento: {
      id: agendamento.id,
      data: agendamento.data,
      hora: agendamento.hora,
      status: agendamento.status,
      servico: { id: servico.id, nome: servico.nome, preco: Number(servico.preco_centavos) / 100, duracao: duracaoMin },
      barbeiro
    }
  });

  // Confirmação por WhatsApp é "melhor esforço": roda depois da resposta e
  // nunca deve afetar o agendamento em si, mesmo se falhar.
  get("SELECT nome, telefone FROM users WHERE id = ?", [req.userId])
    .then((usuario) => {
      if (!usuario?.telefone) return;
      const mensagem = montarMensagemConfirmacao({
        nomeCliente: usuario.nome,
        servico: servico.nome,
        barbeiro: barbeiro?.nome,
        data: agendamento.data,
        hora: agendamento.hora,
        preco: Number(servico.preco_centavos) / 100
      });
      return enviarMensagem(usuario.telefone, mensagem);
    })
    .catch((err) => console.error("Erro ao enviar confirmação por WhatsApp:", err));
});

router.delete("/:id", exigirAutenticacao, async (req, res) => {
  const agendamento = await get("SELECT * FROM appointments WHERE id = ?", [req.params.id]);
  if (!agendamento || agendamento.user_id !== req.userId) {
    return res.status(404).json({ erro: "Agendamento não encontrado." });
  }
  await run("DELETE FROM appointments WHERE id = ?", [req.params.id]);
  res.status(204).end();
});

module.exports = router;
