export class EventConflictError extends Error {
  constructor() {
    super("Event conflicts with existing data");
    this.name = "EventConflictError";
  }
}

export class EventNotFoundError extends Error {
  constructor() {
    super("Event was not found");
    this.name = "EventNotFoundError";
  }
}

export class EventValidationError extends Error {
  constructor() {
    super("Event data is invalid");
    this.name = "EventValidationError";
  }
}
