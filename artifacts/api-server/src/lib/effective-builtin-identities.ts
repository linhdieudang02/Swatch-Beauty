import { productIdentityKey, productLinkKey, productLinks } from '@workspace/product-identity';
import { db, productMetadataOverridesTable as overrides } from '@workspace/db';
import { builtinIdentities } from './builtin-identities';

export async function effectiveBuiltinIdentities(reader: Pick<typeof db, 'select'> = db) {
  const rows = await reader.select().from(overrides);
  return builtinIdentities.map(builtin => {
    const override = rows.find(o => o.id === builtin.id);
    const identity = { ...builtin, ...override?.metadata } as typeof builtin;
    return {
      ...identity, identityKey: productIdentityKey(identity),
      keys: [...new Set([
        ...builtin.keys,
        ...productLinks(identity).map(productLinkKey),
      ])].filter(k => !override?.excludedLinks.includes(k)),
    };
  });
}
