// The five open stores. "origin" is the only website each reader may visit.
export const STORES = [
  { id: 'nike', name: 'Nike.com', origin: 'https://www.nike.com' },
  { id: 'footlocker', name: 'Foot Locker', origin: 'https://www.footlocker.com' },
  { id: 'champs', name: 'Champs Sports', origin: 'https://www.champssports.com' },
  { id: 'shoepalace', name: 'Shoe Palace', origin: 'https://www.shoepalace.com', owner: 'JD Sports' },
  { id: 'dtlr', name: 'DTLR', origin: 'https://www.dtlr.com', owner: 'JD Sports' },
];
export const storeById = (id) => STORES.find((s) => s.id === id);
