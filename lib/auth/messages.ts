/**
 * Auth copy, taken verbatim from the Figma frames. Nothing here is written by
 * hand — if a string is needed that is not in a frame, that is a question for
 * Sam, not a licence to write one.
 *
 * Sources:
 *   Login                  380:10315
 *   Register               380:10529
 *   OTP — enter code       5647:7354
 *   OTP — wrong code       5647:7726
 *   OTP — code expired     5647:7912
 *   Session expired        5647:8656 (light), 5656:9025 (dark)
 */
export const authCopy = {
  greeting: "Hello There",
  headline: "Learn smarter. Grasp anything.",

  login: {
    emailLabel: "Email Address",
    emailPlaceholder: "Enter email address",
    passwordLabel: "Password",
    forgot: "Forgot Password?",
    submit: "Sign In",
    divider: "Or login with",
    google: "Sign in with Google",
    switchPrompt: "Don't have an account ?",
    switchAction: "Sign Up",
  },

  register: {
    nameLabel: "Full Name",
    namePlaceholder: "Enter name",
    emailLabel: "Email Address",
    emailPlaceholder: "Enter email address",
    passwordLabel: "Password",
    confirmLabel: "Confirm Password",
    submit: "Create account",
    divider: "Or login with",
    google: "Sign up with Google",
    switchPrompt: "Already have an account?",
    switchAction: "Sign In",
  },

  verify: {
    title: "Check your email",
    // The email address is interpolated; the sentence is the design's.
    body: (email: string) =>
      `We sent a 6-digit code to ${email}. It expires in 10 minutes.`,
    resendPrompt: "Didn't get it?",
    resendAction: "Resend code",
    submit: "Verify",
    back: "Back to login",

    // The frame reads "That code isn't right. 2 attempts left before we lock
    // this for 15 minutes." The second sentence is dropped permanently —
    // nothing counts attempts or locks anything — and Sam is removing it from
    // the frame too.
    wrong: "That code isn’t right.",

    expiredTitle: "That code has expired",
    expiredBody:
      "Codes last 10 minutes. Ask for a new one and we will email it straight away.",
    expiredHint: "The old code no longer works, even if you find it later.",
    expiredSubmit: "Send a new code",
  },

  /**
   * "Session expired", verbatim. The second sentence makes two promises the product cannot always keep: that the person was away, and
   * that everything they had open is saved (an unsaved recording lives only in its tab). It is the design's wording, used as drawn.
   */
  sessionEnded: {
    title: "You've been signed out",
    body: "You were away long enough that we ended the session. Everything you had open is saved.",
    action: "Sign in again",
  },

  panel: {
    /**
     * Three slides, in the order the product happens: bring something in,
     * get something back you can check, then test yourself on it.
     */
    slides: [
      {
        headline: "Bring anything you need to read.",
        body: "PDFs, recordings, videos, links.",
      },
      {
        headline: "Get a summary you can check.",
        body: "Every line shows the page it came from.",
      },
      {
        headline: "Then test yourself on it.",
        body: "Quizzes and flashcards, made from your own material.",
      },
    ],
  },
} as const;
