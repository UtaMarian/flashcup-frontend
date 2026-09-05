/* ---------------------------------------------------------
   DRILL CONFIG — the single source that parametrizes TrainingScene.
   One entry per trainable attribute (1:1 with ui.jsx TRAIT_LIST).
   Adding a drill = one row here + one <XxxProps> shape component.
--------------------------------------------------------- */

/**
 * @typedef {Object} DrillConfig
 * @property {'speed'|'technique'|'passing'|'physical'|'defense'|'attack'} id
 * @property {string} traitKey   i18n key suffix — `attr.<traitKey>` + api.train(traitKey)
 * @property {string} field      User model field the value lives on
 * @property {string} accentColor Attribute colour, drives the whole scene tint
 * @property {'lines'|'burst'|'arc'|'dust'|'shield'|'net'} impactShape
 * @property {string} sfx        Declared for a later pass — unused for now (no audio assets)
 */

/** @type {ReadonlyArray<DrillConfig>} */
export const DRILLS = Object.freeze([
  { id: "speed",     traitKey: "viteza",  field: "attrSpeed",     accentColor: "#F2A93B", impactShape: "lines",  sfx: "speed.mp3" },
  { id: "technique", traitKey: "tehnica", field: "attrTechnique", accentColor: "#7C5CFF", impactShape: "burst",  sfx: "technique.mp3" },
  { id: "passing",   traitKey: "pase",    field: "attrPassing",   accentColor: "#1F6F4A", impactShape: "arc",    sfx: "passing.mp3" },
  { id: "physical",  traitKey: "fizic",   field: "attrPhysical",  accentColor: "#C4483C", impactShape: "dust",   sfx: "physical.mp3" },
  { id: "defense",   traitKey: "aparare", field: "attrDefense",   accentColor: "#3B82F6", impactShape: "shield", sfx: "defense.mp3" },
  { id: "attack",    traitKey: "atac",    field: "attrAttack",    accentColor: "#EF4444", impactShape: "net",    sfx: "attack.mp3" },
].map(Object.freeze));

/** Lookup a drill by its trait key (the value api.train() expects). */
export function drillForTrait(traitKey) {
  return DRILLS.find((d) => d.traitKey === traitKey) || null;
}
