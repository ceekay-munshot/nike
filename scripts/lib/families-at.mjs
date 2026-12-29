import { FAMILY_SOURCES } from '../../config/families.mjs';
/** Which families we try to count at a store. */
export const familiesAt = (store) => store === 'nike'
  ? [...FAMILY_SOURCES.nike.walls.flatMap((w) => w.families), ...FAMILY_SOURCES.nike.groups.map((g) => g.family)]
  : Object.keys(FAMILY_SOURCES[store]);
