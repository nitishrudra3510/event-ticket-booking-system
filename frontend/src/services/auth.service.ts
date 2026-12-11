import { api } from "./api";
import type { SafeUser } from "../types/api";

interface LoginResponse {
  data: {
    user: SafeUser;
    accessToken: string;
  };
}

interface RegisterResponse {
  data: {
    user: SafeUser;
  };
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  name: string;
}

export async function login(input: LoginInput): Promise<LoginResponse["data"]> {
  const response = await api.post<LoginResponse>("/auth/login", input);
  return response.data.data;
}

export async function register(
  input: RegisterInput
): Promise<SafeUser> {
  const response = await api.post<RegisterResponse>("/auth/register", input);
  return response.data.data.user;
}
