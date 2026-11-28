
import { FastifyPluginAsync } from 'fastify';
import { db } from '@ocr-banchmark/db';

const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async (_request, reply) => {
    try {
      const ping = db.raw.sql`SELECT 1 AS ok`
        .returnsRow({ ok: 'pg/int4@1' })
        .build();

      await app.db.query(ping);

      return { status: 'ok', database: 'connected', uptime: process.uptime() };
    } catch (error) {
      app.log.error(error, 'Database health check failed');
      return reply.status(503).send({
        status: 'error',
        database: 'disconnected',
        uptime: process.uptime(),
      });
    }
  });
};

export default healthRoutes;

