// src/plugins/error-handler.ts
import fp from "fastify-plugin";
import axios, { AxiosError } from "axios";
import type { FastifyError, FastifyInstance, FastifyRequest } from "fastify";

import { isStructuredError } from "@prisma/orm-postgres/utils/structured-error";
import { AppError } from "../lib/errorHandler.js";

const isProd = process.env.NODE_ENV === "production";

type ErrorResponse = {
  statusCode: number;
  error: string;
  message: string;
  code?: string;
  data?: unknown;
  stack?: string;
};

const PRISMA_CODE_MAP: Record<string, Omit<ErrorResponse, "code">> = {
  // P2002: {
  //   statusCode: 409,
  //   error: "Conflict",
  //   message: "Duplicate value",
  // },
};

// ---------- AppError ----------
function handleAppError(err: AppError): ErrorResponse {
  return {
    statusCode: err.statusCode,
    error: err.statusCode >= 500 ? "Internal Server Error" : "Request Error",
    message: err.message,
    code: err.code,
    ...(err.data !== undefined && { data: err.data }),
  };
}

// ---------- Axios ----------
function handleAxiosError(err: AxiosError): ErrorResponse {
  if (!err.response) {
    const timedOut = err.code === "ECONNABORTED" || err.code === "ETIMEDOUT";

    return {
      statusCode: timedOut ? 504 : 502,
      error: timedOut ? "Gateway Timeout" : "Bad Gateway",
      message: "External service is unreachable",
      code: err.code,
    };
  }

  const upstream = err.response.status;
  const isServerError = upstream >= 500;

  return {
    statusCode: isServerError ? 502 : 400,
    error: isServerError ? "Bad Gateway" : "Bad Request",
    message: "External service rejected the request",
    code: `UPSTREAM_${upstream}`,
  };
}

// ---------- Prisma ----------
function handlePrismaError(err: { code: string }): ErrorResponse {
  const mapped = PRISMA_CODE_MAP[err.code];

  if (mapped) {
    return { ...mapped, code: err.code };
  }

  return {
    statusCode: 500,
    error: "Internal Server Error",
    message: "Database error",
    code: err.code,
  };
}

// ---------- Logging ----------
function logError(req: FastifyRequest, err: Error) {
  if (err instanceof AppError) {
    // Expected application errors.
    if (err.statusCode >= 500) {
      req.log.error(
        { code: err.code, statusCode: err.statusCode },
        err.message,
      );
    }

    return;
  }

  if (axios.isAxiosError(err)) {
    req.log.error(
      {
        type: "axios",
        method: err.config?.method?.toUpperCase(),
        url: err.config?.url,
        status: err.response?.status,
        code: err.code,
        responseData: err.response?.data,
      },
      "External API error",
    );
  } else if (isStructuredError(err)) {
    const e = err as any;

    req.log.error(
      {
        type: "prisma",
        code: e.code,
        why: e.why,
        meta: e.meta,
        docsUrl: e.docsUrl,
      },
      "Database error",
    );
  } else {
    req.log.error({ err }, "Unhandled error");
  }
}

// ---------- Plugin ----------
export default fp(async function errorHandler(app: FastifyInstance) {
  app.setErrorHandler((err: FastifyError, req, reply) => {
    logError(req, err);

    let res: ErrorResponse;

    if (err instanceof AppError) {
      res = handleAppError(err);
    } else if (axios.isAxiosError(err)) {
      res = handleAxiosError(err);
    } else if (isStructuredError(err)) {
      res = handlePrismaError(err as { code: string });
    } else if (err.validation) {
      res = {
        statusCode: 400,
        error: "Bad Request",
        message: err.message,
      };
    } else {
      const statusCode = err.statusCode ?? 500;

      res = {
        statusCode,
        error: statusCode >= 500 ? "Internal Server Error" : "Request Error",
        message: statusCode >= 500 ? "Something went wrong" : err.message,
      };
    }

    reply.status(res.statusCode).send({
      ...res,
      ...(!isProd && { stack: err.stack }),
    });
  });
});
