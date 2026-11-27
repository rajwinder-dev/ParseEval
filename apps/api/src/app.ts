import Fastify, { type FastifyServerOptions } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import { config } from "./config.js";
import healthRoutes from "./routes/health.js";
import pdfparserRouter from "./module/pdfParser/router.js";
import usersRoutes from "./routes/users.js";
import db from "./plugins/db.js";
import { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import fastifyMultipart from "@fastify/multipart";
import errorHandler from "./plugins/error-handler.js";
import fastifySensible from "@fastify/sensible";
export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({
    logger:
      config.env === "development"
        ? { level: config.logLevel, transport: { target: "pino-pretty" } }
        : { level: config.logLevel },
    ...opts,

  }).withTypeProvider<TypeBoxTypeProvider>();

  await app.register(fastifySensible);
  await app.register(errorHandler);
  await app.register(helmet);
  await app.register(cors, { origin: config.corsOrigin });
  await app.register(fastifyMultipart, {
    limits: { fileSize: 50 * 1024 * 1024 },
  });

  await app.register(db);
  await app.register(healthRoutes);

  await app.register(usersRoutes, { prefix: "/users" });
  await app.register(pdfparserRouter, { prefix: "/parse" });
  return app;
}
