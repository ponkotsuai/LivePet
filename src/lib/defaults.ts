import crypto from "node:crypto";
import type { PetSettings } from "@/types/domain";

export const DEFAULT_PET_NAME = "もちたま";

export const DEFAULT_SETTINGS: Pick<
  PetSettings,
  | "comment_exp"
  | "first_comment_exp"
  | "bits_exp_rate"
  | "follow_exp"
  | "sub_exp"
  | "like_exp"
  | "effects_enabled"
  | "event_background_enabled"
  | "obs_width"
  | "obs_height"
  | "display_position"
> = {
  comment_exp: 1,
  first_comment_exp: 5,
  bits_exp_rate: 10,
  follow_exp: 20,
  sub_exp: 100,
  like_exp: 1,
  effects_enabled: true,
  event_background_enabled: true,
  obs_width: 360,
  obs_height: 260,
  display_position: "bottom-right"
};

export function createOverlayToken() {
  return crypto.randomBytes(24).toString("base64url");
}
