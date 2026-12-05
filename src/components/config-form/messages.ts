/** Plain messages for a pattern mismatch. The patterns are in `src/lib/config.ts`. */
export const FORMAT = {
  name: "Use letters, digits, spaces, dots, dashes, or underscores. Start with a letter or a digit.",
  slug: "Use letters, digits, dots, dashes, or underscores. Start with a letter or a digit.",
  host: "Enter a host name, for example app.example.com.",
  envKey: "Start with a letter or an underscore. Then use letters, digits, or underscores.",
  oneLine: "Use one line only.",
  cron: "Enter five cron fields, for example 0 3 * * *.",
  email: "Enter an email address, for example ops@example.com.",
  url: "Enter a full URL, for example https://s3.amazonaws.com.",
  image: "Enter an image name without spaces, for example nginx:alpine.",
} as const;
