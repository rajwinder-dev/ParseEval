import fp from 'fastify-plugin';
import { db } from '@my-nx-repo/db';

declare module 'fastify' {
  interface FastifyInstance {
    db: typeof db;
  }
}

export default fp(async (app) => {
  app.decorate('db', db);
  app.addHook('onClose', async () => {
    await db.close();
  });
}, { name: 'db' });
