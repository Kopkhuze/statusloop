// Stakeholder ratings on an update. Shared by the server and the client.
export const ratingNames = ["on_track", "at_risk", "off_track"] as const;
export type Rating = (typeof ratingNames)[number];

export const ratingLabels: Record<Rating, string> = {
  on_track: "On track",
  at_risk: "At risk",
  off_track: "Off track",
};
