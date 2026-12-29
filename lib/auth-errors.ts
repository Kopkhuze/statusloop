// Turns a Better Auth error into a message people can act on.
export function authErrorMessage(error: {
  code?: string;
  message?: string;
}): string {
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Wrong email or password.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Log in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Your password must be at least 8 characters.";
    case "PASSWORD_TOO_LONG":
      return "Your password is too long.";
    case "INVALID_EMAIL":
      return "Enter a valid email address.";
    default:
      return error.message || "Something went wrong. Please try again.";
  }
}
