# Pyramid glyph catalog

`src/han_compose/pyramid-glyphs.json` and `js/src/pyramid-glyphs.json` hold the attested
one-over-two repeated-component characters found in `data/vocab/han-ids.tsv` (built from
`ids-input`). Run `python3 scripts/build_pyramid_glyphs.py` to regenerate both files, or add
`--check` to verify them.

The generator accepts an explicit lower pair or an encoded pair such as 林 in 森 and 𱋁 in 麤.
The positional equivalents 牜/牛, 釒/金, 訁/言 and 𤣩/王 are folded, retaining 犇, 鑫, 譶 and
similar triples. Approximate IDS are excluded.

Each entry records its character, repeated part, source description and lower pair. The composer
recognizes the source description, its expanded pair, and its three equal full components.
Missing or excluded glyphs retain component composition.

Source: `data/vocab/han-ids.tsv` (`ids-input`, built by `scripts/build_han_ids.py`).
