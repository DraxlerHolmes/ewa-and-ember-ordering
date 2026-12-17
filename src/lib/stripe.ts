import Stripe from "stripe";

let stripeClient: Stripe | null = null;

/**
 * Returns a Stripe Test Mode client singleton.
 * Enforces that only test-mode secret keys (sk_test_*) are used in this demo project.
 */
export function getStripe(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error("Missing STRIPE_SECRET_KEY environment variable.");
  }

  if (secretKey.startsWith("sk_live_")) {
    throw new Error(
      "Live Stripe keys are forbidden by project rules. Use a sk_test_ key only."
    );
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey, {
      typescript: true,
    });
  }

  return stripeClient;
}
