import { FastifyRequest } from "fastify";

export interface MulterFile {
  originalname: string;
  mimetype: string;
  size: number;
}

export type RequestWithFile = FastifyRequest & {
  file?: MulterFile;
};



