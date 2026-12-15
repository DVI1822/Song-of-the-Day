// People taken off the leaderboards for a while (Derek, 2026-12-15), by
// username. While someone is listed here:
//   * they don't show up on any Leaderboard view (month, All time, Streaks),
//     so they never get the gold border, the all-time crown or the flame pin;
//   * crowns on their songs from `since` on don't count in their crown total;
//   * their streak counts only from `streakFrom` (0 until then; best ever stays).
// Take a name out of this list to put them back on the boards.
export const BOARD_PAUSE: Record<string, { since: string; streakFrom: string }> = {
  dvi22: { since: "2026-12-15", streakFrom: "2026-12-16" },
};

export const boardPause = (username: string | null | undefined) => (username ? BOARD_PAUSE[username] : undefined);
