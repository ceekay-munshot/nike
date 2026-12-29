import { readShopifyStore } from '../lib/shopify-store.mjs';

export const read = (store, visitor, job) => readShopifyStore(store, visitor, job);
