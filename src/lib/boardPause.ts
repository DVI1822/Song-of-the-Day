// People taken off the leaderboards for a while (Derek, 2026-12-15), by
// username. While someone is listed here:
//   * they don't show up on any Leaderboard view (month, All time, Streaks),
//     so they never get the gold border, the all-time crown or the flame pin;
//   * their profile sticker still shows their real crowns and streak, just
//     without a rank (Derek, 2026-12-16).
// Take a name out of this list to put them back on the boards.
export const BOARD_PAUSE: Record<string, { since: string }> = {
  dvi22: { since: "2026-12-15" },
};

export const boardPause = (username: string | null | undefined) => (username ? BOARD_PAUSE[username] : undefined);
