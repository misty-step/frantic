export async function post(data, url = "/api/table") {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(8500),
  });
  const body = await response.json();
  if (!response.ok) {
    const err = new Error(body.error || "Please try again.");
    err.signIn = response.status === 401;
    err.denied = response.status === 409 || err.signIn;
    throw err;
  }
  return body.room;
}
