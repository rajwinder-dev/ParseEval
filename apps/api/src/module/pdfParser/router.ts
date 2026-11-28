import { parseParamsResultSchema, parseQuerySchema } from "./schema.js";
import {
  FastifyPluginAsyncTypebox,
  TypeBoxTypeProvider,
} from "@fastify/type-provider-typebox";
import { pdfParserService } from "./service.js";
import { getMultipartFieldValue, validateDatalabSchema } from "./util.js";
import { AppError } from "../../lib/errorHandler.js";
import { Type } from "@sinclair/typebox";
import { MOCK_API } from "packages/config/dist/index.js";
const pdfparserRouter: FastifyPluginAsyncTypebox = async (app) => {
  app
    .withTypeProvider<TypeBoxTypeProvider>()
    .post(
      "/",
      { schema: { querystring: parseQuerySchema } },
      async (req, reply) => {
        const config = req.query;
        const part = await req.file();
        const schema = getMultipartFieldValue(part?.fields.schema);
        const requiredSchema = schema ? JSON.parse(schema) : null;
        const validate = validateDatalabSchema(requiredSchema);
        if (!validate.valid)
          throw new AppError(400, "validation error", "VALIDATION_ERROR");
        if (MOCK_API)
          return {
            jobId: crypto.randomUUID(),
            MOCK_API,
          };
        if (!part) {
          return reply
            .status(400)
            .send({ error: "A file is required in the 'file' field" });
        }
        const buffer = await part.toBuffer();

        const file = {
          originalname: part.filename,
          mimetype: part.mimetype,
          size: buffer.length,
        };
        const output = await pdfParserService.parsePdf({
          file,
          buffer,
          config,
          requiredSchema,
        });
        return reply.status(201).send({
          jobId: output.jobId,
          received: true,
          provider: config.provider,
          file,
          output,
        });
      },
    );
  app.withTypeProvider<TypeBoxTypeProvider>().patch(
    "/:id",
    {
      schema: {
        params: parseParamsResultSchema,
        body: Type.Union([
          Type.Object({
            compareJSON: Type.Unknown(),
          }),
          Type.Null(),
        ]),
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const compareJSON  = req.body?.compareJSON;
      if (MOCK_API)
        return {
          cached: true,
          MOCK_API,
        };

      const output = await pdfParserService.parsedPdfResult({
        jobId: id,
        compareJSON,
      });

      reply.send({
        ...output.info,
        result: output.result,
        evalution: output.evaluation,
      });
    },
  );
  app
    .withTypeProvider<TypeBoxTypeProvider>()
    .get("/pending", async (_req, reply) => {
      const output = await pdfParserService.parsePendingResults();
      reply.send(output);
    });
};
export default pdfparserRouter;
