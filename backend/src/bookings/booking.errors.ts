export class BookingValidationError extends Error {
  constructor() {
    super("Booking data is invalid");
    this.name = "BookingValidationError";
  }
}

export class BookingEventNotFoundError extends Error {
  constructor() {
    super("Event was not found");
    this.name = "BookingEventNotFoundError";
  }
}

export class BookingEventStartedError extends Error {
  constructor() {
    super("The event has already started");
    this.name = "BookingEventStartedError";
  }
}

export class BookingInsufficientSeatsError extends Error {
  constructor() {
    super("Not enough seats are available");
    this.name = "BookingInsufficientSeatsError";
  }
}

export class BookingAlreadyCancelledError extends Error {
  constructor() {
    super("Booking has already been cancelled");
    this.name = "BookingAlreadyCancelledError";
  }
}

export class BookingRefundRequiredError extends Error {
  constructor() {
    super("A successful payment must be refunded before cancellation");
    this.name = "BookingRefundRequiredError";
  }
}

export class BookingSeatInvariantError extends Error {
  constructor() {
    super("Booking seat counts could not be updated consistently");
    this.name = "BookingSeatInvariantError";
  }
}
