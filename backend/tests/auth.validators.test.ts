import {
  validateLoginInput,
  validateRegisterInput
} from "../src/auth/auth.validators";

describe("authentication request validators", () => {
  describe("validateRegisterInput", () => {
    it("accepts a complete registration payload and normalizes name and email", () => {
      expect(
        validateRegisterInput({
          name: "  Ada Lovelace  ",
          email: " ADA@example.com ",
          password: "correct horse battery staple"
        })
      ).toEqual({
        valid: true,
        value: {
          name: "Ada Lovelace",
          email: "ada@example.com",
          password: "correct horse battery staple"
        }
      });
    });

    it.each([
      [{ email: "ada@example.com", password: "password" }],
      [{ name: "Ada", password: "password" }],
      [{ name: "Ada", email: "ada@example.com" }],
      [{ name: " ", email: "ada@example.com", password: "password" }],
      [{ name: "Ada", email: "not-an-email", password: "password" }],
      [{ name: "Ada", email: "ada@example.com", password: " " }],
      [{ name: "Ada", email: "ada@example.com", password: "a".repeat(73) }]
    ])("rejects invalid registration payloads", (payload) => {
      expect(validateRegisterInput(payload)).toMatchObject({ valid: false });
    });
  });

  describe("validateLoginInput", () => {
    it("normalizes the email and preserves the password", () => {
      expect(
        validateLoginInput({
          email: " ADA@example.com ",
          password: "  exact password  "
        })
      ).toEqual({
        valid: true,
        value: {
          email: "ada@example.com",
          password: "  exact password  "
        }
      });
    });

    it.each([
      [{}],
      [{ email: "invalid", password: "password" }],
      [{ email: "ada@example.com", password: "" }],
      [{ email: "ada@example.com", password: "a".repeat(73) }]
    ])("rejects invalid login payloads", (payload) => {
      expect(validateLoginInput(payload)).toMatchObject({ valid: false });
    });
  });
});
