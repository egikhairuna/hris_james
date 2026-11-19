import pino from "pino";

export const logger = pino({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  redact: {
    paths: [
      "password",
      "secret",
      "headers.authorization",
      "headers.cookie",
      "token",
      "accessToken",
      "refreshToken",
    ],
    remove: true,
  },
  base: {
    env: process.env.NODE_ENV,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
