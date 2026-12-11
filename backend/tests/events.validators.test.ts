import {
  validateCreateEventInput,
  validateEventQuery,
  validateUpdateEventInput
} from "../src/events/event.validators";

const validEvent = {
  code: " EVT-2030-001 ",
  title: "  Technology Summit ",
  category: " Technology ",
  venue: " Main Hall ",
  description: "Annual technology conference",
  startsAt: "2030-04-15T18:00:00.000Z",
  endsAt: "2030-04-15T20:00:00.000Z",
  ticketPrice: 99.5,
  totalSeats: 120
};

describe("event validators", () => {
  describe("validateCreateEventInput", () => {
    it("normalizes valid event details and parses dates", () => {
      const result = validateCreateEventInput(validEvent);

      expect(result.valid).toBe(true);
      if (!result.valid) return;

      expect(result.value).toMatchObject({
        code: "EVT-2030-001",
        title: "Technology Summit",
        category: "Technology",
        venue: "Main Hall",
        description: "Annual technology conference",
        startsAt: new Date("2030-04-15T18:00:00.000Z"),
        endsAt: new Date("2030-04-15T20:00:00.000Z"),
        ticketPrice: 99.5,
        totalSeats: 120
      });
    });

    it.each([
      [{ ...validEvent, code: "" }],
      [{ ...validEvent, title: "" }],
      [{ ...validEvent, category: "" }],
      [{ ...validEvent, venue: "" }],
      [{ ...validEvent, startsAt: "not-a-date" }],
      [{ ...validEvent, ticketPrice: -1 }],
      [{ ...validEvent, ticketPrice: "99.50" }],
      [{ ...validEvent, totalSeats: 0 }],
      [{ ...validEvent, totalSeats: 1.5 }],
      [{ ...validEvent, endsAt: "2030-04-15T17:00:00.000Z" }]
    ])("rejects invalid event payloads", (payload) => {
      expect(validateCreateEventInput(payload)).toMatchObject({ valid: false });
    });
  });

  describe("validateUpdateEventInput", () => {
    it("accepts a valid partial update", () => {
      expect(validateUpdateEventInput({ title: "Updated Summit" })).toEqual({
        valid: true,
        value: { title: "Updated Summit" }
      });
    });

    it("rejects empty or invalid partial updates", () => {
      expect(validateUpdateEventInput({})).toMatchObject({ valid: false });
      expect(
        validateUpdateEventInput({ ticketPrice: Number.NaN })
      ).toMatchObject({ valid: false });
      expect(
        validateUpdateEventInput({ totalSeats: -10 })
      ).toMatchObject({ valid: false });
    });
  });

  describe("validateEventQuery", () => {
    it("normalizes supported search and filter parameters", () => {
      expect(
        validateEventQuery({
          name: " Tech ",
          venue: " Main ",
          category: " Technology ",
          date: "2030-04-15",
          minPrice: "10.00",
          maxPrice: "150"
        })
      ).toEqual({
        valid: true,
        value: {
          name: "Tech",
          venue: "Main",
          category: "Technology",
          date: "2030-04-15",
          minPrice: 10,
          maxPrice: 150
        }
      });
    });

    it.each([
      [{ date: "2030-02-30" }],
      [{ minPrice: "-1" }],
      [{ maxPrice: "not-a-price" }],
      [{ minPrice: "100", maxPrice: "50" }]
    ])("rejects invalid query parameters", (query) => {
      expect(validateEventQuery(query)).toMatchObject({ valid: false });
    });
  });
});
