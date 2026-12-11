import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type {
  LoginInput,
  RegisterInput,
  SafeUser,
  UserRecord,
  UserRepository
} from "./auth.types";

const passwordSaltRounds = 12;

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("Email is already registered");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function toSafeUser(user: UserRecord): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly jwtSecret: string
  ) {
    if (!jwtSecret.trim()) {
      throw new Error("JWT_SECRET must be configured");
    }
  }

  async register(input: RegisterInput): Promise<SafeUser> {
    const email = input.email.trim().toLowerCase();
    if (await this.users.findByEmail(email)) {
      throw new EmailAlreadyRegisteredError();
    }

    const passwordHash = await bcrypt.hash(input.password, passwordSaltRounds);

    try {
      const user = await this.users.create({
        name: input.name.trim(),
        email,
        passwordHash
      });
      return toSafeUser(user);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new EmailAlreadyRegisteredError();
      }
      throw error;
    }
  }

  async login(
    input: LoginInput
  ): Promise<{ user: SafeUser; accessToken: string }> {
    const email = input.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);

    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new InvalidCredentialsError();
    }

    const accessToken = jwt.sign(
      { role: user.role },
      this.jwtSecret,
      {
        algorithm: "HS256",
        expiresIn: "1h",
        subject: user.id
      }
    );

    return { user: toSafeUser(user), accessToken };
  }
}
