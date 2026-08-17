require("dotenv").config();

const path = require("node:path");
const express = require("express");
const cookieParser = require("cookie-parser");

const { initDb } = require("./db");
const { iniciarWhatsapp } = require("./whatsapp");
const { autenticacaoOpcional } = require("./middleware/auth");
const authRoutes = require("./routes/auth");
const servicesRoutes = require("./routes/services");
const barbersRoutes = require("./routes/barbers");
const appointmentsRoutes = require("./routes/appointments");
const negocioRoutes = require("./routes/negocio");
const whatsappRoutes = require("./routes/whatsapp");
const adminRoutes = require("./routes/admin");

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET não definido. Configure o arquivo .env (ou as variáveis de ambiente) antes de iniciar o servidor.");
}

async function main() {
  await initDb();

  // Não bloqueia a subida do servidor: a conexão do WhatsApp acontece em
  // segundo plano e pode nem estar vinculada ainda (ver /admin/whatsapp/qr).
  iniciarWhatsapp().catch((err) => console.error("Falha ao iniciar WhatsApp:", err));

  const app = express();

  // Necessário atrás do proxy da Render para req.protocol refletir "https"
  // corretamente (usado para montar a redirect_uri do login com Google).
  app.set("trust proxy", 1);

  app.use(express.json());
  app.use(cookieParser());
  app.use(autenticacaoOpcional);

  app.use("/api/auth", authRoutes);
  app.use("/api/services", servicesRoutes);
  app.use("/api/barbers", barbersRoutes);
  app.use("/api/appointments", appointmentsRoutes);
  app.use("/api/negocio", negocioRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/admin/whatsapp", whatsappRoutes);

  app.use(express.static(path.join(__dirname, "..", "public")));

  app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ erro: "Não encontrado." });
    }
    res.status(404).sendFile(path.join(__dirname, "..", "public", "index.html"));
  });

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ erro: "Erro interno do servidor." });
  });

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Barbearia Studio Maldini rodando em http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error("Falha ao iniciar o servidor:", err);
  process.exit(1);
});
