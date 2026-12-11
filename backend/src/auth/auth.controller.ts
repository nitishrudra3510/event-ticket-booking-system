import type { RequestHandler } from "express";
import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  AuthService
} from "./auth.service";
import {
  validateLoginInput,
  validateRegisterInput
} from "./auth.validators";
import { sendApiError } from "../http/api-error";

export function createAuthController(authService: AuthService) {
  const register: RequestHandler = async (req, res, next) => {
    const input = validateRegisterInput(req.body);
    if (!input.valid) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid registration data");
      return;
    }

    try {
      const user = await authService.register(input.value);
      res.status(201).json({ data: { user } });
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        sendApiError(
          res,
          409,
          "EMAIL_ALREADY_REGISTERED",
          "Email is already registered"
        );
        return;
      }
      next(error);
    }
  };

  const login: RequestHandler = async (req, res, next) => {
    const input = validateLoginInput(req.body);
    if (!input.valid) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid login data");
      return;
    }

    try {
      const result = await authService.login(input.value);
      res.status(200).json({ data: result });
    } catch (error) {
      if (error instanceof InvalidCredentialsError) {
        sendApiError(res, 401, "INVALID_CREDENTIALS", "Invalid email or password");
        return;
      }
      next(error);
    }
  };

  return { register, login };
}
