import { Router } from "express";
import { healthRouter } from "./health.js";

export const router = Router();

router.use("/health", healthRouter);

// Add more routes here:
// import { usersRouter } from "./users.js";
// router.use("/users", usersRouter);
