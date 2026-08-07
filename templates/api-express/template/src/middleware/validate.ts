import type { RequestHandler } from "express";
import type { ZodSchema } from "zod";

export function validate(schema: ZodSchema, target: "body" | "query" | "params" = "body"): RequestHandler {
  return (req, _res, next) => {
    schema.parse(req[target]);
    next();
  };
}
