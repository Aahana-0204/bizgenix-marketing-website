export function googleCalendarHostEmails(value: string) {
  return value.split(",").map((email) => email.trim().toLowerCase());
}

export function googleCalendarHostName(email: string) {
  const name = email.split("@")[0].replace(/[._-]+/g, " ");
  return name.replace(/\b\w/g, (letter) => letter.toUpperCase());
}
