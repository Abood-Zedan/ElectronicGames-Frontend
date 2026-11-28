import { ApiError } from "../api/ApiError.js";

export function invalidResponse(field) {
  throw new ApiError(`The API returned an invalid ${field}.`, { kind: "protocol", code: "INVALID_RESPONSE" });
}
export function record(value, field = "record") {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalidResponse(field);
  return value;
}
export function array(value, field = 'collection') {
  if (!Array.isArray(value)) invalidResponse(field);
  return value;
}
export function boolean(value, field) {
  if (typeof value !== 'boolean') invalidResponse(field);
  return value;
}
export function numericId(value, field = "identifier") {
  if (!Number.isSafeInteger(value) || value <= 0) invalidResponse(field);
  return value;
}
export function routeId(value) {
  const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new ApiError("A positive numeric identifier is required.", { kind: "configuration", code: "INVALID_ID" });
  }
  return number;
}
export function text(value, field) {
  if (typeof value !== "string") invalidResponse(field);
  return value;
}
export function amount(value, field) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) invalidResponse(field);
  return value;
}
export function quantity(value, field = "quantity") {
  if (!Number.isSafeInteger(value) || value < 0) invalidResponse(field);
  return value;
}
export function list(value, adapt) {
  array(value);
  return [...new Map(value.map((entry) => {
    const item = adapt(entry);
    return [item.id, item];
  })).values()];
}
export function page(value, adapt) {
  record(value, "page");
  return { items: list(value.items, adapt), page: numericId(value.page, "page number"),
    pageSize: numericId(value.pageSize, "page size"), totalCount: quantity(value.totalCount, "total count"),
    ...(value.totalPages == null ? {} : { totalPages: quantity(value.totalPages, "total pages") }),
    ...(value.hasNextPage == null ? {} : { hasNextPage: boolean(value.hasNextPage, "next page flag") }),
    ...(value.hasPreviousPage == null ? {} : { hasPreviousPage: boolean(value.hasPreviousPage, "previous page flag") }) };
}
