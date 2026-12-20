/**
 * Pexels photo IDs used on the demo. Kept in a file with no imports so next.config.ts can read it:
 * the image optimiser accepts exactly these photos and no others.
 */
export const PHOTO_IDS = {
  womanDoctor: 7904416,
  womanDoctor2: 7904463,
  manDoctor: 5452268,
  manDoctor2: 5722163,
  reception: 7108284,
  receptionTeam: 4269274,
  consult: 7579831,
  consultRoom: 7108327,
  appointment: 7108319,
  videoCall: 7195091,
  videoCall2: 7195424,
  reassure: 6129446, // doctor comforting a patient: "you are looked after"
  bloodPressure: 7108334, // health check in a calm consulting room (same shoot as consultRoom)
  bpCheck: 5215000, // blood pressure being taken
  heartListen: 5214992, // doctor listening to a woman's heart
  cardioTest: 8460228, // cardiologist with a patient during a heart test
  womanConsult: 7579823, // female doctor talking with a woman patient
  manConsult: 6129444, // male doctor going through results with a man
  privateTalk: 4266948, // one-to-one, discreet conversation
  skinCheck: 7446661, // doctor examining a mole
  bandage: 5721552, // clinician dressing a hand injury
  infusion: 6753445, // supervised IV drip
  chestListen: 5215016, // doctor listening to a man's chest
} as const;

/** The one source size the optimiser fetches from Pexels (it makes every smaller size from it). */
export const PEXELS_SOURCE_QUERY = "?auto=compress&cs=tinysrgb&w=1920";

export const pexelsUrl = (id: number) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg${PEXELS_SOURCE_QUERY}`;
