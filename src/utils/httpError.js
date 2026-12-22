// An error with a status code. Its message is safe to show to the client.
export default class HttpError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}
