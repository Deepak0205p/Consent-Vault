export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string"
      ? (error as { code: string }).code
      : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Incorrect email or password.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Password is too weak. Use at least 8 characters with 1 uppercase letter and 1 number.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Please wait a minute and try again.";
    case "auth/network-request-failed":
      return "Network issue. Check your connection and retry.";
    case "auth/operation-not-allowed":
      return "Email/Password sign-in is not enabled in Firebase Console yet.";
    default:
      return "Something went wrong. Please try again in a moment.";
  }
}
