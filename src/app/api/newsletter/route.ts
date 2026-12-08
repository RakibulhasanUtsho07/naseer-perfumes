const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return Response.json({ message: "Please provide a valid email address." }, { status: 400 });
  }

  const email = payload && typeof payload === "object" && "email" in payload
    ? String((payload as { email: unknown }).email).trim()
    : "";

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return Response.json({ message: "Please provide a valid email address." }, { status: 400 });
  }

  // Preview endpoint only: intentionally does not store or send personal data.
  return Response.json({
    message: "Email format checked. Newsletter delivery is not connected, so no subscription has been saved.",
    subscriptionActive: false,
  }, { status: 202 });
}
