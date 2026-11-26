/* api.js - talking to the Flask backend */

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data || {}; }
}

export async function request(method, url, body) {
  const options = { method, headers: { "X-Requested-With": "uni-life" } };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  let response;
  try { response = await fetch(url, options); }
  catch (e) { throw new ApiError("Can't reach UNI Life right now. Is it still running?", 0); }
  let data = {};
  try { data = await response.json(); } catch (e) { /* not JSON */ }
  if (response.status === 401 && data.login) { location.href = "/login"; throw new ApiError("Please log in.", 401, data); }
  if (!response.ok || data.ok === false) throw new ApiError(data.error || "Something went wrong.", response.status, data);
  return data;
}

export const api = {
  get: (url) => request("GET", url),
  post: (url, body = {}) => request("POST", url, body),
  put: (url, body = {}) => request("PUT", url, body),
  del: (url) => request("DELETE", url),
};
