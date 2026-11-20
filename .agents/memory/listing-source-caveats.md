---
name: Public beauty listing caveats
description: Variant pricing and text extraction ambiguities on official beauty product pages
---

Treat the default product offer on a brand page as variant-specific, not automatically a full-size price. Perfume pages can default to a sample even when their URL and heading describe the general fragrance.

**Why:** The 7 Virtues' Vanilla Woods page exposed a 1.7 mL sampler as its first structured product. Brand-owned pages are authoritative about their listed formula, but do not remove the need to verify size and variant.

**How to apply:** Confirm the selected size/concentration before publishing prices or size-specific claims. Otherwise leave pricing unknown and link to the brand.

Text extraction can concatenate note-pyramid headings without spaces, append “See all ingredients” to a note, or include educational explanations and related products.

**Why:** CLEAN, Skylar, and Henry Rose pages exhibited these patterns during real listing extraction; a successful fetch alone did not guarantee usable tags.

**How to apply:** Verify extracted values against their labeled product sections. Do not mistake navigation, explanations, customer reviews, or recommendation cards for product facts.
