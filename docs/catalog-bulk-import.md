# Bulk catalog import API

Use `POST /api/products/catalog/bulk` to add makeup, skincare, haircare, or fragrance metadata to the shared catalog.

## Access

The API uses the existing Swatch session cookie. Sign in with a verified account that has an explicitly granted `catalog_reviewer`, `admin`, or `developer` role. Ordinary accounts cannot bulk import. No API-key authentication is implemented; do not send account passwords in import files.

The request affects the database for the server you call: preview and the published app are different environments. Adding development records does not itself add production records.

## Request

Send JSON with a `products` array of 1–100 registration objects. The current API JSON body limit is 100 KB, so split large descriptions or large batches into smaller requests. More than five bulk requests per minute per account returns `429`; this limit is process-local and resets on restart.

Each registration has:

- `product`: the existing `CatalogProductInput` object.
- `sourceUrls`: optional list of up to three additional product URLs for identity matching.
- `confirmDistinct`: optional boolean; leave false or omitted unless a human has reviewed the possible matches and confirmed a genuinely different product.

Required product fields: `name`, `brand`, `domain`, `category`, `type`, `price`, `img`, `desc`, `finish`, `aesthetics`, and `shades`. Use `price: 0` and `priceKnown: false` for an unknown price, `finish: "unspecified"` for an unknown finish, and empty arrays for unknown shades or aesthetics. Use `/img/product-placeholder.svg` when there is no image.

Domain/category combinations:

| Domain | Categories |
| --- | --- |
| `makeup` | Lips, Cheeks, Eyes, Face, Brows, Setting |
| `skincare` | Cleansers, Toners, Essences, Serums, Moisturizers, Sunscreen, Masks, Eye Care, Treatments |
| `haircare` | Shampoos, Conditioners, Hair Masks, Leave-In Care, Hair Oils, Scalp Care, Styling, Heat Protection, Dry Shampoo |
| `fragrance` | Perfume, Body Mist, Fragrance Oil |

Optional fields include `currency` (three uppercase letters), `sourceUrl`, `retailers`, `skincare`, `haircare`, and `fragranceNotes`. Only supply factual, source-backed suitability or ingredient information; unknown fields should remain unspecified. See `lib/api-spec/openapi.yaml` for the complete schemas and limits.

Example (fictional placeholders for format only; replace before importing):

```json
{
  "products": [
    {
      "product": {
        "name": "Example Lip Color",
        "brand": "Example Brand",
        "domain": "makeup",
        "category": "Lips",
        "type": "Lipstick",
        "price": 0,
        "priceKnown": false,
        "img": "/img/product-placeholder.svg",
        "desc": "",
        "finish": "unspecified",
        "aesthetics": [],
        "shades": []
      }
    },
    {
      "product": {
        "name": "Example Cleanser",
        "brand": "Example Brand",
        "domain": "skincare",
        "category": "Cleansers",
        "type": "Cleanser",
        "price": 0,
        "priceKnown": false,
        "img": "/img/product-placeholder.svg",
        "desc": "",
        "finish": "unspecified",
        "aesthetics": [],
        "shades": []
      }
    },
    {
      "product": {
        "name": "Example Shampoo",
        "brand": "Example Brand",
        "domain": "haircare",
        "category": "Shampoos",
        "type": "Shampoo",
        "price": 0,
        "priceKnown": false,
        "img": "/img/product-placeholder.svg",
        "desc": "",
        "finish": "unspecified",
        "aesthetics": [],
        "shades": []
      }
    }
  ]
}
```

In a signed-in browser on the target app, send a prepared batch using the API. For a script or API client, use a securely stored session cookie for that environment; never commit cookie values. A generated client function `bulkRegisterCatalogProducts` and React mutation hook `useBulkRegisterCatalogProducts` are available from `@workspace/api-client-react`.

For example, in the browser console on the Swatch app, assign your JSON object to `batch`, then run:

```js
const response = await fetch('/api/products/catalog/bulk', {
  method: 'POST',
  credentials: 'same-origin',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(batch),
});
const result = await response.json();
if (!response.ok) throw new Error(result.error || `Import failed (${response.status})`);
console.table(result.items);
console.log(result);
```

This uses the same `/api` service path as the existing Swatch app. Never paste code or batches you do not trust into the console.

## Results and safe retries

HTTP `200` means the batch was processed, **not** that every row succeeded. Read the counts and every item's status:

```json
{
  "total": 3,
  "created": 1,
  "duplicates": 1,
  "conflicts": 1,
  "failed": 0,
  "items": [
    { "index": 0, "status": "created", "id": "product-example" },
    { "index": 1, "status": "duplicate", "id": "product-example" },
    {
      "index": 2,
      "status": "conflict",
      "candidates": [{ "id": "product-example" }],
      "message": "This may already be in Swatch. Choose a match or confirm this is a different product."
    }
  ]
}
```

- `index` is the zero-based index in the submitted array.
- `created`: a new record was saved.
- `duplicate`: an existing exact product was reused; additional matching URL aliases may be recorded. Existing metadata is not overwritten.
- `conflict`: no new product was saved for this item; review `candidates` before retrying with `confirmDistinct: true`.
- `failed`: the item was not confirmed saved; inspect the data and retry. Exact identities and canonical links are reused on retries, including after a connection interruption.

Items run sequentially in independent transactions. A later error does not undo earlier saves. Invalid JSON/schema or a batch outside the allowed size returns `400` before any product writes; oversized HTTP bodies return `413`. Domain/category mismatches and invalid URL values are reported per item.

Product IDs, dates, and rating counters are server-owned. Imports create metadata only, not shelves, reviews, or ratings. They never merge personal collections. This endpoint does not fetch retailer pages or automatically enrich listing evidence; use the existing catalog-enrichment workflow separately when needed.
