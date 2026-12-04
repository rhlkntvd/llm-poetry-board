// A production build stays closed until its operator explicitly opens it.
export function readerPagesOpen() {
  const setting = process.env.BOARD_PUBLIC;
  if (setting !== undefined) return setting === "true";
  return process.env.NODE_ENV === "development" && !process.env.VERCEL;
}
