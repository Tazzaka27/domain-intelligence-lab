const DNS_QUERY_NAME_RE = /^(?=.{1,253}$)(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)|(?:_[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?))(?:\.(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)|(?:_[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?)))*\.(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;

export function isValidDnsQueryName(value) {
  return typeof value === "string" && DNS_QUERY_NAME_RE.test(value);
}

export const DNS_QUERY_NAME = DNS_QUERY_NAME_RE;
