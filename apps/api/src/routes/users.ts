import type { FastifyPluginAsync } from 'fastify';

const usersRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async () => app.db.orm.public.User.all());

  app.post<{ Body: { email: string; name?: string } }>(
    '/',
    {
      schema: {
        body: {
          type: 'object',
          required: ['email'],
          additionalProperties: false,
          properties: {
            email: { type: 'string', format: 'email' },
            name: { type: 'string' },
          },
        },
      },
    },
    async (req, reply) => {
      const user = await app.db.orm.public.User.create({
        email: req.body.email,
        name: req.body.name ?? null,
      });
      return reply.status(201).send(user);
    },
  );
};

export default usersRoutes;
