export class ApiError extends Error {
  constructor(
    message,
    {
      kind = "http",
      status = 0,
      code = null,
      details = null,
      data = null,
      outcomeUnknown = false,
      cause,
    } = {},
  ) {
    super(message, { cause });
    this.name = kind === "aborted" ? "AbortError" : "ApiError";
    this.kind = kind;
    this.status = status;
    this.code = code;
    this.details = details;
    this.data = data;
    // A mutation may have committed even if its response was lost or unreadable.
    this.outcomeUnknown = outcomeUnknown;
  }
}

export function isAbortError(error) {
  return error?.name === "AbortError";
}
