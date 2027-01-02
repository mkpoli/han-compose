"""Draw a character Unicode lacks from its Ideographic Description Sequence, in one of six styles.

`sans` draws in GenZui Sans, which takes its ideographs unchanged from Noto Sans JP at weight 400,
which in turn draws them as Noto Sans CJK JP does. The composer reads Noto Sans CJK JP, the variable
font that draws 30,289 ideographs to Noto Sans JP's 13,742 with the same outlines, so each outline is
known at weight 400 and at the style's heavy weight with the same points. `serif` reads Noto Serif
CJK JP, the variable Source Han Serif, the same way. `woodblock` reads Nôm Na Tống, a Song face in
the manner of woodblock-printed books, at one static weight, and draws nothing that font lacks. `regular` reads TW-Kai, the CNS 11643 Kai, at
one static weight, with its Extension B and G faces drawing what the BMP face lacks. `pen-writing`
reads Kureedo, the Klee One design extended with historical kana, at one static weight, with GenZui
Sans drawing characters Kureedo lacks. `fangsong` reads Zhuque Fangsong the same way, with Jigmo
(`STYLES`). Every layout and every part comes
from a character a type designer drew; a sequence (⿰亻哥) is drawn in three steps:

1. Teacher. For each node, the drawn character with a node of the same operator whose operands are
   most like the target's (written the same, else holding about as much ink in about the same
   proportions) is cut into its operands (`split` along the operator's axis where no outline
   crosses; `enclosures` round an enclosed operand). Its layout is a designer's balance for such
   operands. An operand written there as the target writes it is used as the teacher drew it.
2. Parts. Any other operand is cut from a host: a drawn character with that operand, or its
   positional form (王 on the left as 𤣩, 水 as 氵), in the same position, at any depth of the
   host's sequence, beside siblings holding about as much ink. It takes the teacher's share along
   the operator's axis and the extent its own host gave it across. A cut is used only when each
   piece looks like its operand. With no host, a nested sequence is drawn the same way, and a
   character from its own glyph.
3. Weight. A font thins a part drawn smaller than its glyph, by less than scaling does
   (`Style.part_stems`). Each part is moved towards the heavy master, along x and along y apart,
   until its strokes have the width the font gives a part of its scale; a lone stroke keeps that
   width without scaling.

The result is a set of closed outlines in the font's 1000-unit em, y up, drawn out by `svg_path`.
Operands drawn across each other (⿻) are laid out as characters that overlay the same operands do.
A side-by-side pair over a part with one middle stem is seated either side of it (⿻丅⿰ab as ⿸⿹丅ab).
"""

from __future__ import annotations

import hashlib
import base64
import json
import math
import os
import re
import unicodedata
import weakref
from collections import Counter, OrderedDict
from collections.abc import Callable, Iterable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field, replace
from functools import cache, cached_property, lru_cache
from itertools import combinations, islice, pairwise
from pathlib import Path
from typing import Self

import numpy as np
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.ttLib import TTFont

from . import door_frames, flat_doors, stroke_check, yu_forms
from ._raster import facing_gaps as _mask_gaps
from ._raster import fill
from ._raster import grown_mask as _grown_mask
from ._raster import ring as _ring
from ._raster import room as _mask_room
from .enclosure_gaps import enclosure_gaps, gap_index
from .halberd_frame import BOXES, GAINED, HALBERD_FRAMES, NARROWER, OWN_STROKES, aired_box, inset_box, is_dense, is_flat, opened_across, room_for
from .falling_top import FALLING_TOP, FALLS, falling_top, seat_falling_top
from .filled_frames import FILLED_FRAMES, HELD_STROKE, held_box, raised_inside
from .ga_contact import ContactSpec, ga_modifier_at, is_ga_modifier, parse_contact_modifier
from .head_tick import TICK, TICK_HOST, ink_across, seat_tick, ticked_frame
from .one_dot_walk import ONE_DOT_WALK, TWO_DOT_WALK, seat_one_dot, seat_two_dots, whole_glyph
from .lone_dot import (
    DOT_HELD_PARTS,
    DOT_MOST,
    DOT_SIZE,
    LONE_DOTS,
    SEAT_GRID,
    SHAPE_GRID,
    SPOTS,
    TIGHT_REACH,
    TRIES,
    WIDTHS,
    dot_seat,
    narrowed,
    on_side,
    squeezed,
    touching,
    well_seated,
)
from .rate_forms import contains_rate_form, rate_part
from .spine_weight import grow_spine_aware
from .bent_stroke import THREE, Bent, bent_part, bent_room, bent_seat, bent_stroke
from .swept_foot import SIZE as FOOT_SIZE
from .swept_foot import foot_of, holds, passed
from .turned_parts import ANGLE, Upright, balance_upright, is_weighted, mirrored, turn_angle, turn_parts, turned_room, turned_spacing
from .variant_witness import variant_witness_ok
from .vocab import BINARY, ROOT, TERNARY, UNARY, read_rows
from .yen_forms import STRETCH as YEN_STRETCH
from .yen_forms import (
    dan_dot,
    dot_share,
    draws_yen,
    is_dot_bar,
    jiong_lid,
    on_yen,
    opened_room,
    wall_bar,
    yen_bar,
    yen_cells,
    yen_foot,
    yen_points,
    yen_spread,
    yen_twin,
)

_WHEAT_FACE_CUTS = json.loads(Path(__file__).with_name("wheat-face-cuts.json").read_text(encoding="utf-8"))
_JI_VARIANT_KEY = "卽\U000E0102"
_JI_VARIANT = json.loads(Path(__file__).with_name("ji-variant.json").read_text(encoding="utf-8"))

# Generated from the pinned BabelStone IDS catalog; see docs/pyramid-glyphs.md.
_PYRAMID_GLYPHS = {
    sequence: row["char"]
    for row in json.loads(Path(__file__).with_name("pyramid-glyphs.json").read_text(encoding="utf-8"))["entries"]
    for sequence in (row["sequence"], f"⿱{row['part']}{row['pair']}",
                     f"⿱{row['part']}⿰{row['part']}{row['part']}")
}

@dataclass(frozen=True)
class Source:
    """A font file the composer reads, fetched once into `<cache>/fonts/<file>` and pinned by SHA-256.
    With `member`, `url` is a zip archive pinned by `archive_sha256`, and the file is that member."""

    file: str
    url: str
    sha256: str
    licence: str
    member: str | None = None
    archive_sha256: str | None = None
    #: Path relative to the repository root for a font bundled directly in `data/sources/`.
    bundled: str | None = None
    #: A copyright the font's outlines carry that its `name` table does not state.
    also: str = ""
    #: Whether a fallback draws in the main font's design (`None` inherits `Style.kindred`).
    kindred: bool | None = None
    #: Fallback family name grouping split-plane files (e.g. WenJinMincho P0/P2/P3, Jigmo 1/2/3).
    family: str = ""


@dataclass(frozen=True)
class Style:
    """A design the composer draws in: a variable font with a `wght` axis, read at 400 and at `heavy`,
    and static fonts drawing what it lacks.

    `stem_curve` is the variable font's stroke width at 400 against a glyph's density (`calibrate`).
    `synthetic_y` grows the heavy master's horizontals synthetically, for a font whose horizontals
    keep their width at every weight. `kindred` fallbacks draw in the variable font's own design
    (Plangothic extends Source Han Sans): the layout learns from their characters too, and each
    fallback glyph's stroke widths are measured on it. Fallbacks of another design (WenJin Mincho,
    Jigmo) are left out of the layout's examples, and a glyph of theirs takes the stroke widths its
    family's 丨 and 一 have against the variable font's, thinned with density as the variable font
    thins: a Mincho's thin horizontals are lost among the short runs of ink between them (𡉵
    measured 65 units across y, its horizontals 20). A face whose typographic ascent sits below the
    composer's leaves its glyphs low; `y_shift` lifts them after scaling."""

    name: str
    font: Source
    fallbacks: tuple[Source, ...]
    stem_curve: tuple[tuple[float, float], tuple[float, float]]
    heavy: int = 900
    synthetic_y: bool = False
    kindred: bool = True
    #: Whether hosts come only from the main font, so a fallback never supplies a piece.
    own_hosts: bool = False
    #: How far up the style's glyphs move to meet the composer's em, in 1000-unit units.
    y_shift: float = 0.0
    #: Least gap two neighbouring parts keep at their closest strokes, side by side and stacked:
    #: the gap three in four of the font's own characters keep there (`calibrate-gaps`). A touching
    #: pair reads 4, one raster cell: Noto's stacked parts interlock, a brush face's stand apart.
    facing_least: tuple[float, float] = (12.0, 8.0)
    #: The powers (across x, across y) of a part's scale its stroke width is brought to, measured by
    #: `calibrate-parts`: a part drawn at 0.5 of its glyph keeps 0.5 ** k of its stem. They are the
    #: powers the font's own characters follow, brought toward plain scaling as far as makes a
    #: weighted glyph hold the ink of the font's own part. None weights by density alone
    #: (`stem_curve`).
    part_stems: tuple[float, float] | None = None
    #: How far the stroke widths of two parts of one character differ in the font's own characters,
    #: the wider over the narrower across x and across y, in four of five of them
    #: (`calibrate-parts`). Parts drawn from hosts of unlike weight are held within it. None leaves
    #: each part at the width `part_stems` gives it.
    part_spread: tuple[float, float] | None = None

    def is_kindred(self, source: Source) -> bool:
        """Whether `source` draws in this style's own design."""
        return self.kindred if source.kindred is None else source.kindred


OFL = "SIL OFL 1.1"
#: The licence Taiwan's open data platform applies by default; its Exhibit asks for the provider,
#: the release and its version, and the licence's address where a work derived from the data is used.
OGL = "Open Government Data License 1.0"
MIT = "MIT"
#: Plangothic P1 and P2 draw the CJK extensions in the Source Han Sans design Noto Sans CJK shares:
#: the source of components Noto lacks (𦒱, 𡉵). Pinned as `scripts/build_vi_hani.py` pins them.
PLANGOTHIC_URL = "https://github.com/Fitzgerald-Porthmouth-Koenigsegg/Plangothic-Project/releases/download/V2.9.5795"
_PLANGOTHIC = (
    Source("PlangothicP1-Regular.ttf", f"{PLANGOTHIC_URL}/PlangothicP1-Regular.ttf",
           "550b5d0775b15405946b18f4843df439a51e69508d7e6778d94c1f7a53dc5ad6", OFL,
           kindred=True, family="Plangothic"),
    Source("PlangothicP2-Regular.ttf", f"{PLANGOTHIC_URL}/PlangothicP2-Regular.ttf",
           "681933370adfe0fc7253f77735275a82fea09fe4f8adba907bdeb46c110daf8f", OFL,
           kindred=True, family="Plangothic"),
)
#: WenJin Mincho v2.101 (SIL OFL 1.1, derived from Source Han Serif and modified KAGE outlines)
#: covers Plane 0, Plane 2 and Plane 3 through Extension J on Noto Serif CJK's 1000-unit em.
WENJIN_URL = "https://github.com/takushun-wu/WenJinMincho/raw/v2.101/ttf"
_WENJIN_ALSO = (
    "Copyright 2010-2025 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'. "
    "All Rights Reserved. Source is a trademark of Adobe in the United States and/or other countries.\n"
    "Copyright 2021-2025 Tamcy (https://github.com/chiron-fonts/chiron-sung-hk).\n"
    "Copyright 2022-2025 Shanggu Fonts (https://github.com/GuiWonder/Shanggu).\n"
    "© 2007–2024 Adobe, But Ko, CMEX, Creative Commons Corporation, GlyphWiki & Night Koo.\n"
    "Copyright 2022 The Noto Project Authors (https://github.com/notofonts/). Noto is a trademark of Google Inc.\n"
    "Copyright © 2015 Google Inc.\n"
    "Saudi Riyal Font © Emran Alhaddad - Used under SIL Open Font License 1.1"
)
_WENJIN = tuple(
    Source(name, f"{WENJIN_URL}/{name}", sha, OFL, also=_WENJIN_ALSO, kindred=False, family="WenJinMincho")
    for name, sha in (
        ("WenJinMinchoP0-Regular.ttf", "dcfba47ed994c4326bc9e36f2a1d9b6ebf9272a19841b7b50a5a489f259351b9"),
        ("WenJinMinchoP2-Regular.ttf", "f15903a01ebf4c2cad9406721484284916458f1cf7ccdaa9845c941890cd7772"),
        ("WenJinMinchoP3-Regular.ttf", "847078e7481fc6d986f64db9296f76008e44f13c4fce65fafa262bda3ec968ee"),
    )
)
#: Jigmo (CC0 1.0, from GlyphWiki's KAGE outlines) draws every CJK unified ideograph through
#: Extension J in one Mincho weight: Jigmo2 the SIP (B to F, I), Jigmo3 the TIP (G, H, J), Jigmo the
#: BMP. Its site gives the archive's SHA-1, 2fb963ee7bba1d23ccfe81b228422f22da9dc574.
JIGMO_URL = "https://kamichikoichi.github.io/jigmo/Jigmo-20250912.zip"
JIGMO_SHA256 = "5744c7386d129475d87607ca66d043c8793c65448adeaedc921b6931890e5d0b"
_JIGMO = tuple(Source(f"Jigmo-20250912-{name}", JIGMO_URL, sha, "CC0 1.0", member=name, archive_sha256=JIGMO_SHA256,
                      kindred=False, family="Jigmo")
               for name, sha in (("Jigmo2.ttf", "5da3582efe77e22073b86b3b86b556d7111148a76b957cfb53318a91da2efff0"),
                                 ("Jigmo3.ttf", "815b18c1c670103723fe743090559208fdea47dc587ecb057a5a4721ee8dfeff"),
                                 ("Jigmo.ttf", "c8f295b9bd8f9f117a76b3a454aaaa1bb5b4babc18e254978c6deb88464e40cf")))
#: Jujak Batang: Hangul companion for Zhuque Fangsong, carrying the 25 upstream Zhuque Hangul
#: drafts plus Fangsong-styled Hangul syllables in the same 1000-unit em box.
_JUJAK_BATANG = Source(
    "JujakBatang-Regular.otf",
    "",
    "fac62d0fe3fa7c71b87f175b3d426754e901a2d11e3dbf4a0eb179557943f47f",
    OFL,
    bundled="data/sources/jujak-batang/JujakBatang-Regular.otf",
    kindred=True,
)
#: TW-Kai, the CNS 11643 Kai: the BMP face and the Extension B and G faces that draw what it lacks.
#: The open data set offers either Taiwan's Open Government Data License 1.0 or the OFL 1.1; the
#: export takes the OGL, and its Exhibit's release line joins the copyright the name table carries.
TW_KAI_URL = "https://www.cns11643.gov.tw/opendata/Fonts_Kai.zip"
TW_KAI_SHA256 = "c602f1518f496252184ffd38f3cc8dc0a2d50fef4815e9340edda71dd501920f"
_TW_KAI_ALSO = ("數位發展部 (Ministry of Digital Affairs), CNS11643中文標準交換碼全字庫, fonts version 11510.1, "
                "https://www.cns11643.gov.tw")
_TW_KAI_MAIN = Source("TW-Kai.ttf", TW_KAI_URL, "9b502e5197d52a946552bef100b9a3d601befcf896fb2b64f28f862314bea337", OGL,
                      member="TW-Kai.ttf", archive_sha256=TW_KAI_SHA256, also=_TW_KAI_ALSO)
_TW_KAI_EXT = (Source("TW-Kai-Ext-B.ttf", TW_KAI_URL, "c6782c10a9a19426e3f4c51f1b2d3079a74a91a2d604a44bffc5819014ac1735", OGL,
                      member="TW-Kai-Ext-B.ttf", archive_sha256=TW_KAI_SHA256, also=_TW_KAI_ALSO),
               Source("TW-Kai-Ext-G.ttf", TW_KAI_URL, "9464ed6341d40fe8c5dfa0ec07224359915c5f6d0b64a14456734cacebe19414", OGL,
                      member="TW-Kai-Ext-G.ttf", archive_sha256=TW_KAI_SHA256, also=_TW_KAI_ALSO))

STYLES = {
    # Noto Sans CJK JP 2.004: GenZui Sans takes its ideographs unchanged from Noto Sans JP, which
    # draws them as this font does. Stroke widths fitted on 1,500 of its ideographs: it thins its
    # strokes as a character fills up, the horizontals more than the verticals.
    "sans": Style(
        "sans",
        Source("NotoSansCJKjp-VF-2.004.ttf",
               "https://github.com/notofonts/noto-cjk/raw/Sans2.004/Sans/Variable/TTF/NotoSansCJKjp-VF.ttf",
               "240c9b83bf7b386edbae39995ae7e068ed4583f484d92e4a74c34158b5f27b1a", OFL),
        _PLANGOTHIC,
        ((85.34, -1.324), (86.93, -1.914)),
        part_stems=(0.348, 0.448),
        part_spread=(1.13, 1.24),
    ),
    # Noto Serif CJK JP 2.003 (Source Han Serif's design), whose horizontals stay about 30 units at
    # every weight from 200 to 900 while its verticals grow from 45 to 145. WenJin Mincho (Source
    # Han Serif + KAGE) extends it across BMP and Planes 2–3, with Jigmo as a last-resort fallback.
    "serif": Style(
        "serif",
        Source("NotoSerifCJKjp-VF-2.003.ttf",
               "https://github.com/notofonts/noto-cjk/raw/Serif2.003/Serif/Variable/TTF/NotoSerifCJKjp-VF.ttf",
               "c2ff7cffb6ef75193d4406b030eab5aa6503c48004acec6b040327e2fe1e9e51", OFL),
        (*_WENJIN, *_JIGMO),
        # Fitted on 1,500 of its ideographs: its verticals thin a little as a character fills up, its
        # horizontals not at all.
        ((67.77, -0.463), (22.31, 0.164)),
        synthetic_y=True,
        kindred=False,
        part_stems=(0.147, 0.013),
        part_spread=(1.09, 1.09),
        facing_least=(8.0, 4.0),
    ),
    # Nôm Na Tống 5.20 (Nôm Na Group, Vietnamese Nôm Preservation Foundation): a static Song face cut
    # after woodblock printing, the reference font for Hán-Nôm encoding. No other font fills in
    # what it lacks.
    "woodblock": Style(
        "woodblock",
        Source("NomNaTong-Regular-5.20.ttf",
               "https://github.com/nomfoundation/font/releases/download/v5.20/NomNaTong-Regular.ttf",
               "67a1a68a85566275bbbf72b3501714bbe24628e74f1762ea812a5bd3a8d606e1", MIT),
        (),
        # Fitted on 1,500 of its ideographs (`calibrate`).
        ((65.09, -1.129), (28.14, -0.417)),
        heavy=400,
        kindred=False,
        own_hosts=True,
        # A part drawn smaller than its glyph is grown from the one weight the font has
        # (`STATIC_GROW`) toward the stem the font gives such a part, as far as its ink matches the
        # ink of the font's own parts (`calibrate-parts`, on 1,983 parts).
        part_stems=(0.370, 0.295),
        part_spread=(1.13, 1.26),
        # Its full ideographs span -151 to 848 of the em, Noto Serif's -78 to 837: the lift centres
        # them where Noto Serif's stand. They fill the em's whole height, so a stroke at the top
        # or the foot can pass its edge by a few units.
        y_shift=31.0,
        facing_least=(24.0, 21.0),
    ),
    # Zhuque Fangsong 0.212 (technical preview), recut from the 1932 南宋 type. It is a static font, so
    # 400 is also the heavy master; Jujak Batang supplies its Fangsong-styled Hangul companion, and
    # missing ideographs are composed from native Zhuque Fangsong components and strokes (no foreign CJK fallback).
    "fangsong": Style(
        "fangsong",
        Source("ZhuqueFangsong-v0.212-Regular.ttf",
               "https://github.com/TrionesType/zhuque/releases/download/v0.212/ZhuqueFangsong-v0.212.zip",
               "558c62730844fe54ba220146ed62f859d4e2880188d92d985f8921c6e3743bc4", OFL,
               member="ZhuqueFangsong-Regular.ttf",
               archive_sha256="bb8b661a7643d2296a72d9d10530a00949419c4e527fb61783f73c2ba1a8c062",
               also="Its Latin, Cyrillic and Greek glyphs: Copyright 2011 The Alegreya Project Authors (https://github.com/huertatipografica/Alegreya)"),
        (_JUJAK_BATANG,),
        # Fitted on 1,500 of its ideographs (`calibrate`).
        ((57.51, 0.271), (39.61, -1.297)),
        heavy=400,
        kindred=False,
        part_stems=(0.364, 0.315),
        part_spread=(1.11, 1.17),
        own_hosts=True,
        facing_least=(16.0, 16.0),
    ),
    # TW-Kai (CNS 11643 Kai, fonts version 11510.1): a static brush face whose Extension B and G
    # faces draw the ideographs the BMP face lacks, in the same design.
    "regular": Style(
        "regular",
        _TW_KAI_MAIN,
        _TW_KAI_EXT,
        # Fitted on 1,500 of its ideographs (`calibrate`).
        ((60.87, -1.34), (53.83, -1.756)),
        heavy=400,
        kindred=True,
        part_stems=(0.417, 0.407),
        part_spread=(1.29, 1.46),
        own_hosts=True,
        # TW-Kai's typographic ascent is 820 on its 1024-unit em: 880 - 820 * 1000 / 1024.
        y_shift=79.2,
        facing_least=(24.0, 20.0),
    ),
    # Kureedo 0.5.0 Full: Klee One's kaisho and historical kana, with every public code point LXGW
    # WenKai Light 1.530 has and Klee lacks. It is a static font, so 400 is also the heavy master;
    # GenZui Sans draws ideographs neither carries.
    "pen-writing": Style(
        "pen-writing",
        Source("KureedoFull-Regular.ttf",
               "https://github.com/mkpoli/kureedo/releases/download/v0.5.0/KureedoFull-Regular.zip",
               "737f04de3b2b222664b5386628b0a15b009c7dd69086a1050dac0e507117c5d6", OFL,
               member="KureedoFull-Regular.ttf",
               archive_sha256="d3c100319c1263abc0b7bbcbeb51be42d1a15ea97c90a00bf15ed71043aaec75"),
        (Source("GenZuiSans-Regular.ttf",
                "https://github.com/mkpoli/GenZui/releases/download/sans-v0.105/GenZuiSans-Regular.ttf",
                "121871ee522380b1f591fc6871850416cb74e075a534438eb5180b43094ebe0f", OFL),),
        # Kureedo's stems measured at 400; the static font has no weight axis to thin them.
        ((70.0, 0.0), (70.0, 0.0)),
        heavy=400,
        kindred=False,
        part_stems=(0.328, 0.368),
        part_spread=(1.16, 1.26),
        own_hosts=True,
        facing_least=(25.0, 24.0),
    ),

}
DEFAULT_STYLE = "sans"
EM = 1000
#: How far a static style's outlines grow on every side to make its heavy master.
STATIC_GROW = 20.0
#: The em's top in the font's units: an SVG path is drawn from here down.
ASCENT = 880
#: The operators a part is cut from its host along: x for side by side, y for stacked.
AXIS = {"⿰": 0, "⿲": 0, "⿱": 1, "⿳": 1}

#: Covers the region cut can take as one stroke. `covers()` holds every cover the bar fitter knows;
#: a region cut can only produce 冖, whose bar is one outline.
_STACK_COVERS = frozenset({"冖"})
#: Interior spellings of 𰻞 (everything inside 辶), reused as one body when 𰻞 encloses another part.
_BIANG_INTERIORS = frozenset({
    "⿳穴⿲月⿱𮘎⿰長𮪉刂心",
    "⿳穴⿰月⿰⿲⿱幺長⿱言馬⿱幺長刂心",
    "⿳穴⿲月⿱⿲幺言幺⿲長馬長刂心",
})
#: The sides an enclosing operand closes, y up: ⿸ 厂 closes the left and the top.
ENCLOSE = {"⿴": "LRBT", "⿵": "LRT", "⿶": "LRB", "⿷": "LBT", "⿸": "LT", "⿹": "RT", "⿺": "LB",
           "⿼": "RBT", "⿽": "RB"}
#: Where an enclosed operand sits when no host shows it, as shares of the region (x0, y0, x1, y1).
INSIDE = {"⿴": (0.2, 0.15, 0.8, 0.8), "⿵": (0.2, 0.0, 0.8, 0.8), "⿶": (0.2, 0.2, 0.8, 1.0),
          "⿷": (0.2, 0.15, 1.0, 0.85), "⿸": (0.3, 0.0, 1.0, 0.78), "⿹": (0.0, 0.0, 0.75, 0.78),
          "⿺": (0.3, 0.25, 1.0, 1.0), "⿼": (0.0, 0.15, 0.8, 0.85), "⿽": (0.0, 0.25, 0.7, 1.0)}
#: Least likeness of a cut piece to its operand's own glyph.
LIKENESS = 0.45
#: How far a piece's proportions may be from its operand's glyph's, as the log of the ratio of their
#: aspects; and how far when the piece is squashed along the axis its node stacks on.
ASPECT = 1.2
ASPECT_STACKED = 1.7
#: The share of its opening an enclosed part drawn there takes: designers leave it room (the inner
#: 口 of 回 spans 57% of its opening, the 玉 of 国 75%).
OPENING_SHARE = 0.85
#: The least share of the em a learned enclosing part's box may cover at the root.
ENCLOSING_LEAST = 0.5
#: How far an enclosing part's host piece may change its proportions in its learned box before the
#: part is drawn from its own glyph instead.
ENCLOSING_STRETCH = 1.4
#: How far an atomic character taken from another may change its proportions in its own box.
ALONE_STRETCH = 1.6
#: How much of the enclosing box a kin cut must span before its upper room needs no narrowing.
KIN_NARROW = 0.8
#: How far a learned box may change the proportions of a part a character draws at its top level
#: before the part keeps that character's extent across the axis it is split along: 弓 beside 丨 in
#: 引 stands as tall as in 弘, where the network shortened it.
HOST_EXTENT = 1.25
#: Below this the learned box only nudges such a part, and the part keeps that character's extent
#: as well: 訁 cut short from 訌 stays short in 討, where the network gives 訁's usual height.
#: Jōyō, redrawn without their glyphs: 0.7338 → 0.7387 (331 better, 224 worse; 信 +0.41, 訂 +0.28).
HOST_SNAP = 1.05
#: How many levels of components `Composer._expanded` writes out from their own sequences.
EXPAND_DEPTH = 2
#: Below how many characters writing a part out its hosts are sought inside components too.
EXPAND_FEW = 3
#: How many characters the searches for single operands may read (`Hosts`), as a multiple of how
#: many sequences there are, before every sequence is indexed at once: reading a character costs a
#: search far less than indexing it, and one drawing's searches read under half as many.
SEARCHED = 1.0
#: An enclosure cut by its enclosing operand's template (`Composer._guided`): how many KanjiVG cuts
#: make the template, at what size, grown by how many pixels, and how much of an outline must lie on
#: it to go with the enclosing part.
#: Enclosing frames whose KanjiVG hosts use a regional/simplified twin with the same silhouette
#: (`_enclosing_ink`): KanjiVG labels 房/扉/雇/扇 with 戸, so 戶 and 户 borrow 戸's mask to guide
#: cutting their own native hosts (戾, 扃, 扆, 戽, 扅, 扊) without substituting contours.
ENCLOSING_TEMPLATE_PEERS: dict[tuple[str, str], tuple[str, ...]] = {
    ("⿸", "戶"): ("戸",),
    ("⿸", "户"): ("戸",),
    ("⿵", "门"): ("門",),
    ("⿵", "风"): ("風",),
    ("⿺", "风"): ("風",),
    ("⿺", "麥"): ("麦",),
}

TEMPLATES = 5
TEMPLATE_SIZE = 48
TEMPLATE_GROW = 1
TEMPLATE_ON = 0.6
#: Enclosures whose enclosing part's box holds the enclosed part's (`covering`).
COVERING = frozenset("⿴⿵⿶⿷")
#: Frames a font sets as a left half and a right half: the halves stand at the sides of the cell
#: and the enclosed part sits between them (𦥑 in ⿴𦥑囟 / ⿴𦥑𦣻, read as ⿲).
SPLIT_FRAMES = frozenset({"𦥑"})
#: Filled ⿵ frames whose existing interior shares the opening above the new operand.
FILLED_TOP_FRAMES: dict[str, tuple[str, str]] = {
    "戌": ("戊", "一"),
    "戍": ("戊", "丶"),
    "成": ("戊", "𠃌"),
    "咸": ("戊", "𠮛"),
    "内": ("冂", "人"),
    "冈": ("冂", "㐅"),
    "夙": ("𠘨", "歹"),
    "𦉪": ("冂", "儿"),
    "風": ("𠘨", "䖝"),
    "风": ("𠘨", "乂"),
}
#: Chevron roofs that stand above a stack rather than framing a filled top enclosure.
ROOF_OUTERS = frozenset({"入", "人", "𠆢", "八"})
#: Covers whose bar below is drawn inside their width: 宀, 冖, 穴, 雨.
COVER_ROOTS = frozenset({"冖", "宀", "穴", "雨"})


def _leaf_chars(node: Node) -> tuple[str, ...]:
    if isinstance(node, str):
        return (node,)
    return tuple(ch for child in node[1:] for ch in _leaf_chars(child))


def _derived_covers(roots: frozenset[str]) -> frozenset[str]:
    out = set(roots)
    seqs = japanese_sequences()
    for _ in range(3):
        for char, sequence in seqs.items():
            if not sequence.startswith("⿱") or (sequence[-1] not in out and sequence[-2:] not in out):
                continue
            try:
                tree = parse(sequence)
            except (ValueError, StopIteration):
                continue
            if isinstance(tree, tuple) and tree[0] == "⿱" and isinstance(tree[2], str) and tree[2] in out:
                out.add(char)
    return frozenset(out)


@cache
def covers() -> frozenset[str]:
    """Every component that is 冖-shaped: the roots, and a component whose sequence ends in one
    (宀 is 丶 over 冖; 龸 is ⺌ over 冖; 𤇾, 𫇦, 𰃮 and 𦥯 likewise). The shape is what the layout
    follows, so the table is derived from the sequence rather than listing each rare component.
    Only a sequence that starts with ⿱ and ends in a cover found so far is parsed: its last operand
    is its last character, with a variation selector its last two."""
    return _derived_covers(COVER_ROOTS)


@cache
def canopy_covers() -> frozenset[str]:
    """Covers with an open canopy beneath their bar (宀, 冖, 穴 and sequences ending in one).
    Excludes 雨, which is a filled rectangular crown whose lower parts keep full bar width."""
    return _derived_covers(COVER_ROOTS - {"雨"})


#: Width of the bar under a cover, as a share of the cover's width (0.70 in 定, 0.72 in 甍).
COVER_BAR = 0.72
#: How far a cover's ink overlaps the part under it, in font units: the font tucks the lower
#: part under 冖 (受 -28, 牽 -20), where a free gap reads as loose.
COVER_GAP = -24.0
#: Least hosts in a place a kin enclosing part needs to stand for another (`_kin_outer`).
KIN_OUTER_HOSTS = 3
#: Hosts of a kin enclosing part tried, best first, for one KanjiVG can cut (`_kin_outer`).
KIN_TRIED = 16
#: Characters holding an enclosing part on their left tried for its upper part (`_upper`).
UPPER_HOSTS = 8
#: An enclosed part's learned box is kept when at least this share of it lies in the opening.
ROOM_TRUST = 0.5
#: Likeness at which an enclosing part is taken as certain, whatever its enclosed part looks like.
SURE = 0.9
#: Most a cut piece's outline length for its size may differ from its operand's glyph's.
DENSER = 1.7
#: Characters whose median box is the box a full ideograph fills.
FULL = "國圖體觀讀鬱識護議變顯襲驚響露臨"

Node = str | tuple
Box = tuple[float, float, float, float]


def _fetched(source: Source, cache: Path | None) -> Path:
    import io
    import zipfile

    import httpx

    from .vocab import cache_root

    if source.bundled is not None:
        bundled = ROOT / source.bundled
        if hashlib.sha256(bundled.read_bytes()).hexdigest() != source.sha256:
            raise ValueError(f"{bundled} does not match its pinned SHA-256.")
        return bundled

    path = (cache or cache_root()) / "fonts" / source.file
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        if source.member is not None:
            # The archive is kept beside its members, so the others extract without fetching it again.
            archive = path.parent / source.url.rsplit("/", 1)[-1]
            data = archive.read_bytes() if archive.exists() else httpx.get(source.url, follow_redirects=True, timeout=600).content
            if hashlib.sha256(data).hexdigest() != source.archive_sha256:
                raise ValueError(f"{source.url} does not match its pinned SHA-256.")
            archive.write_bytes(data)
            data = zipfile.ZipFile(io.BytesIO(data)).read(source.member)
        else:
            data = httpx.get(source.url, follow_redirects=True, timeout=600).content
        if hashlib.sha256(data).hexdigest() != source.sha256:
            raise ValueError(f"{source.url} ({source.member or source.file}) does not match its pinned SHA-256.")
        path.write_bytes(data)
    return path


def font_file(cache: Path | None = None, style: str = DEFAULT_STYLE) -> Path:
    """The style's variable font under `<cache>/fonts`, fetched and checked against its SHA-256 when missing."""
    return _fetched(STYLES[style].font, cache)


def fallback_files(cache: Path | None = None, style: str = DEFAULT_STYLE) -> list[Path]:
    """The style's fallback fonts under `<cache>/fonts`, fetched and checked the same way."""
    return [_fetched(source, cache) for source in STYLES[style].fallbacks]


def styled(name: str, style: str) -> str:
    """A cached model's file name for a style: the name itself for the default, `<stem>-<style><suffix>`
    for another, so that models fitted on one design never load for another."""
    if style == DEFAULT_STYLE:
        return name
    path = Path(name)
    return f"{path.stem}-{style}{path.suffix}"


# ------------------------------------------------------------------ sequences
def _selector(char: str) -> bool:
    point = ord(char)
    return 0xFE00 <= point <= 0xFE0F or 0xE0100 <= point <= 0xE01EF


def _variant_base(key: object) -> str | None:
    """The base character of a variation sequence (`衣󠄁` -> `衣`), or None."""
    if isinstance(key, str) and len(key) == 2 and _selector(key[1]):
        return key[0]
    return None


@cache
def _compatibility_by_base() -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}
    for first, last in ((0xF900, 0xFAFF), (0x2F800, 0x2FA1F)):
        for point in range(first, last + 1):
            char = chr(point)
            unified = unicodedata.normalize("NFC", char)
            if unified != char:
                found.setdefault(unified, []).append(char)
    return found


def compatibility_ideograph(key: str) -> str | None:
    """The CJK compatibility ideograph a standardized variation sequence stands for: 艹 U+8279 U+FE01
    is 艹 U+FA5E, 勺 U+52FA U+FE01 is 勺 U+2F828. StandardizedVariants.txt gives each compatibility
    ideograph its unified ideograph with U+FE00 onward, counted in code point order among the
    compatibility ideographs of that unified ideograph. A description reads the sequence as that
    code point, which more fonts draw. None for any other key."""
    if len(key) != 2 or not 0xFE00 <= ord(key[1]) <= 0xFE0F:
        return None
    found = _compatibility_by_base().get(key[0], [])
    index = ord(key[1]) - 0xFE00
    return found[index] if index < len(found) else None


#: A component written in full where characters write its positional form: `&HC-u91d1-full;` is
#: 金 as it stands alone, on the left too, where plain 金 is drawn as 釒.
FULL_FORM = re.compile(r"&HC-u([0-9a-f]{4,6})-full;")
#: The longest entity, in code points, as `js/` reads one (`CUSTOM_LONGEST`).
ENTITY_LONGEST = 48


#: The character a zi.tools stroke chain names, by its contents (without `#(` and `)`), as `js/`
#: reads one (`STROKE_CHAINS`). Source: NightFurySL2001, （白式）IDS 延展语法导论,
#: <https://nightfurySl2001.github.io/bai-ids/>, §5.3.
STROKE_CHAINS = {
    "H": "一", "S": "丨", "P": "丿", "N": "乀", "D": "丶", "T": "㇀", "SZ": "㇘",
    "Qa": "◝", "Qb": "◞", "Qc": "◟", "Qd": "◜",
    "HNg": "⺄", "Wg": "㇁", "Ng": "㇂", "SHw": "㇄", "HSH": "㇅", "HP": "㇇", "HSHwg": "㇈", "SHSg": "㇉",
    "HST": "㇊", "HSHP": "㇋", "HPWg": "㇌", "HSHw": "㇍", "HSHS": "㇎", "HN": "乁", "J": "㇝", "Pg": "㇢",
    "HPHwg": "乙", "SHwg": "乚", "Hg": "乛", "Sg": "亅", "SH": "𠃊", "PH": "𠃋", "HSg": "𠃌", "HS": "𠃍",
    "SHS": "𠃑", "ST": "𠄌", "HSHSg": "𠄎", "◟◜◝◞z": "〇",
    "丿丿": "𠂆", "-一𠃊": "匚", "-𠃊㇈": "𠤬", "-𠃊㇎z": "𱍫", "𠃍-一㇉": "弓", "𠃍-一乚": "己",
    "一-𠃍乚": "巳", "-丨𠃍-一z": "口", "-乀x1㇇": "又",
}
#: What a stroke chain may hold, and its longest spelling in code points (`js/`'s `CUSTOM_LONGEST`).
CHAIN_BODY = re.compile(r"[^\s()\[\]{}#&;]+")
CHAIN_LONGEST = 128


def _chain(chars: list[str], at: int) -> tuple[str, int] | None:
    """The stroke chain (`#(-𠃌㇉)`, 白式 IDS §5) starting at `chars[at]` and where it ends: the
    character it names where the grammar gives it one, else the chain as written. None where no
    chain starts there."""
    if chars[at] != "#" or at + 1 >= len(chars) or chars[at + 1] != "(":
        return None
    close = next((k for k in range(at + 2, min(len(chars), at + CHAIN_LONGEST + 1)) if chars[k] == ")"), None)
    if close is None:
        return None
    body = "".join(chars[at + 2:close])
    if body in STROKE_CHAINS:
        return STROKE_CHAINS[body], close + 1
    return (f"#({body})", close + 1) if CHAIN_BODY.fullmatch(body) else None


#: Obsolete chain spellings whose stated joins conflict, or whose single old stroke name has no
#: modern reading, with the reference spelling `js/` draws them by (`chain-corrections.js`).
#: Yi Bai, ids_lv0.txt before and after the explicit-join revision:
#: https://github.com/yi-bai/ids/commit/078797d20191d3901d9067fd744961690f4e0af0
CHAIN_CORRECTIONS = {
    "#(𠄌一𠃑v^)": "#(𠃑-一𠄌)",
    "#(丿丿乀乀^>v,0>3)": "#(-乀-丿乀丿z)",
    "#(乀丿乀丿>^>,0v3)": "#(-乀-丿乀丿z)",
    "#(丨𠃍一丨一一乚𠃍^v>>,0>5,3v7,5>6)": "#(𠃍-𠃊一-𠃍𠃊乚)",
    "#(Qc,Qd,Qa,Qb>>>,0>3)": "#(◟◜◝◞z)",
    "#(丨㇎一一丨^v,0v3,2>4,3^4)": "#(-丨一-丨㇎-一z)",
    "#(丨㇎一丨一^v>^,0v4)": "#(-丨一-丨㇎-一z)",
    "#(PHPHwg)": "#(丿乙)",
}


@cache
def _regular_latin() -> dict[str, tuple[Part, float]]:
    """Matched OFL Fraunces Latin outlines and optical scale for Regular Kai (`data/sources/regular-latin/outlines.json.gz`)."""
    import base64
    import gzip
    from .decompose_cuts import _decode_ops

    path = ROOT / "data" / "sources" / "regular-latin" / "outlines.json.gz"
    if not path.exists():
        return {}
    payload = json.loads(gzip.decompress(path.read_bytes()).decode("utf-8"))
    out: dict[str, tuple[Part, float]] = {}
    for ch, rec in payload.get("records", {}).items():
        g = rec.get("G")
        if not g or not g.get("p"):
            continue
        w = tuple(float(v) for v in g["w"]) if g.get("w") else None
        contours = []
        for ops_s, light_b64, delta_b64 in g["p"]:
            light = np.frombuffer(base64.b64decode(light_b64), dtype="<i2").astype(float).reshape(-1, 2) / 4.0
            delta = np.frombuffer(base64.b64decode(delta_b64), dtype="<i2").astype(float).reshape(-1, 2) / 4.0
            contours.append(Contour(_decode_ops(ops_s), light, light + delta, width=w))
        if contours:
            out[ch] = (Part(contours), float(rec.get("os", 1.0)))
    return out


@cache
def _open_chong(style: str) -> tuple[tuple[str, ...], Part] | None:
    """The open 䖝 cut from each face that lacks 𭕿, shared with the JS composer."""
    from .decompose_cuts import _decode_ops

    path = ROOT / "js" / "src" / "open-kou-chong-forms.json"
    form = json.loads(path.read_text(encoding="utf-8")).get(style)
    if not form:
        return None
    contours = []
    for ops, coords in form["contours"]:
        points = np.asarray(coords, dtype=float).reshape(-1, 2)
        contours.append(Contour(_decode_ops(ops), points, points))
    donors = tuple(form.get("donors") or (form["donor"], "凵"))
    return donors, Part(contours)


@cache
def _chain_catalogues() -> tuple[dict, dict]:
    """`js/`'s recorded and historical chain catalogues, read once."""
    folder = ROOT / "js" / "src"
    return tuple(json.loads((folder / name).read_text(encoding="utf-8"))
                 for name in ("recorded-chains.json", "historical-chains.json"))


def drawing_chain(chain: str) -> str:
    """A chain's drawable spelling: its correction, then its verified modern equivalent."""
    aliases = _chain_catalogues()[1]["aliases"]
    chain = CHAIN_CORRECTIONS.get(chain, chain)
    return aliases.get(chain, chain)


def recorded_chain_char(text: str) -> str | None:
    """The one native character attested for a description written with a stroke chain, exactly as
    written (Yi Bai's level-0 IDS, `js/`'s `recordedDonor`): ⿱丿⿹⿷#(一-𠃍丨b𠃌)一灬 is 烏. None
    for any other."""
    if "#(" not in text:
        return None
    recorded, historical = _chain_catalogues()
    normalized = re.sub(r"#\([^()]*\)", lambda m: drawing_chain(m[0]), text)
    if normalized in recorded["native"]:
        return recorded["native"][normalized][0]
    if text in historical["nativeIdentities"]:
        return historical["nativeIdentities"][text]["char"]
    if normalized.startswith("#(") and normalized.endswith(")") and normalized.count("#(") == 1:
        return STROKE_CHAINS.get(normalized[2:-1])
    return None


#: Chains whose host cut is checked against the Noto outline too, where a brush face draws the host
#: from Noto (`js/`'s `notoFallbackFrames`). Yi Bai, ids_lv2.txt at 2597437b: 馬 is ⿹⿷#(-一丨b𠃌)𰀁灬
#: and 島 is ⿱丿⿹⿷⿴#(一-𠃍丨b𠃌)一一山. https://github.com/yi-bai/ids/blob/2597437b/ids_lv2.txt
NOTO_FALLBACK_FRAMES = frozenset({"#(-一丨b𠃌)", "#(一-𠃍丨b𠃌)"})


_BOW_FRAME = "⿴⿻弓𠃊⿴囗⿻⿰丿丿丶"


@cache
def _bow_frames() -> dict:
    return json.loads(Path(__file__).with_name("bow-frame.json").read_text(encoding="utf-8"))


@cache
def _jian_variants_data() -> dict[str, list[dict]]:
    """Native swept-foot 幵 E0102/E0103 outlines built per face from each face's own 开/幵."""
    path = ROOT / "js" / "src" / "jian-variants.json"
    if not path.is_file():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


_PACKED_OPS_RE = re.compile(r"M|L|Q(\d+)(\*?)")


def _decode_packed_part(record: dict) -> Part:
    """Decode a quadratic `web_export.part_record` as a native part."""
    import base64

    width = tuple(float(v) for v in record["w"]) if "w" in record else None
    contours: list[Contour] = []
    for ops_str, light_b64, delta_b64 in record["p"]:
        ops: list[tuple[str, int, bool]] = []
        for match in _PACKED_OPS_RE.finditer(ops_str):
            tok = match.group(0)
            if tok == "M":
                ops.append(("moveTo", 1, False))
            elif tok == "L":
                ops.append(("lineTo", 1, False))
            else:
                ops.append(("qCurveTo", int(match.group(1)), bool(match.group(2))))
        light = np.frombuffer(base64.b64decode(light_b64), dtype="<i2").astype(float).reshape(-1, 2) / 4.0
        delta = np.frombuffer(base64.b64decode(delta_b64), dtype="<i2").astype(float).reshape(-1, 2) / 4.0
        contours.append(Contour(ops, light, light + delta, width, kindred=False, foreign=False))
    return Part(contours)


def _jian_variant_part(style: str, char: str) -> Part | None:
    """Native 幵 E0102 (rising) or E0103 (level) outline for `style`, never falling back to another font."""
    if char not in ("幵\U000e0102", "幵\U000e0103"):
        return None
    pair = _jian_variants_data().get(style)
    if not pair or len(pair) < 2:
        return None
    return _decode_packed_part(pair[0 if char == "幵\U000e0102" else 1])


@cache
def _pig_branches() -> dict:
    """Middle and lower branches of each face's native 豕, in writing order."""
    return json.loads((ROOT / "js" / "src" / "pig-branches.json").read_text(encoding="utf-8"))


@cache
def _host_chain_cuts() -> dict:
    """`js/`'s host chain cuts: per chain, per style, its host, the host's outline digest and the
    contours, or runs of segments, that draw the chain."""
    return json.loads((ROOT / "js" / "src" / "host-chain-cuts.json").read_text(encoding="utf-8"))


def reconnected(contours: list[Contour], runs: list[list[int]]) -> Contour:
    """One contour joined from runs of segments, each `[contour, first, last]`: from the end of
    segment `first` along every segment to `last` (`js/`'s `reconnectStroke`)."""
    commands = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo", "C": "curveTo"}

    def outline(master: str) -> list[tuple[str, list[np.ndarray]]]:
        out = []
        for i, (index, first, last) in enumerate(runs):
            contour = contours[index]
            path = _segments(contour.ops, getattr(contour, master))
            out.append(("L" if i else "M", [path[first][1][-1]]))
            out.extend(path[first + 1:last + 1])
        return out

    light, heavy = outline("light"), outline("heavy")
    source = contours[runs[0][0]]
    return Contour([(commands[op], len(points), False) for op, points in light],
                   np.array([p for _, points in light for p in points], dtype=float),
                   np.array([p for _, points in heavy for p in points], dtype=float),
                   width=source.width, foreign=source.foreign, kindred=source.kindred)


def fit_stroke_spans(piece: Part, spans: list, box: Box, hook_run: list | None = None,
                     pen: dict | None = None) -> Part:
    """`piece` brought to the size of `box` by stretching only its registered spans, `[lo, hi]` on
    each axis, so its strokes keep their width (`js/`'s `fitStrokeSpans`). A hook run
    `[contour, first point, last point, anchor point]` moves across with its anchor; a pen's scale
    and rise give a wide standalone form the rising bars of its host (Kai 㠯 from 官)."""
    scale = pen["scale"] if pen else 1.0
    growth = [(box[a + 2] - box[a]) / scale - (piece.box[a + 2] - piece.box[a]) for a in (0, 1)]
    rise = (pen or {}).get("rise", 0.0) if growth[0] > 0 else 0.0
    growth[1] -= growth[0] * rise
    shifts = [max(growth[a] / len(spans[a]), *(lo - hi for lo, hi in spans[a])) for a in (0, 1)]

    def shift_at(axis: int, station: np.ndarray) -> np.ndarray:
        return sum(shifts[axis] * np.clip((station - lo) / (hi - lo), 0, 1) for lo, hi in spans[axis])

    contours = []
    for index, contour in enumerate(piece.contours):
        hook = hook_run if hook_run and hook_run[0] == index else None
        light = contour.light

        def stretch(points: np.ndarray) -> np.ndarray:
            # A hook's contour is shifted by its light master's stations, so the grown master keeps
            # its brush weight.
            stations = light.copy() if hook else points.copy()
            if hook:
                stations[hook[1]:hook[2] + 1, 0] = light[hook[3], 0]
            out = points.copy()
            out[:, 0] += shift_at(0, stations[:, 0])
            out[:, 1] += shift_at(1, stations[:, 1]) + (rise * shift_at(0, points[:, 0]) if rise else 0)
            return out

        contours.append(Contour(contour.ops, stretch(light), stretch(contour.heavy), width=contour.width,
                                foreign=contour.foreign, kindred=contour.kindred))
    return Part(contours)


def widen_upright_gap(piece: Part, gap: list[float], box: Box) -> Part:
    """`piece` widened to the proportions of `box` inside the clear strip `gap` between its two
    uprights, so the strokes either side keep one scale (`js/`'s `widenUprightGap`, for 亞's sides)."""
    x0, y0, x1, y1 = piece.box
    extra = (y1 - y0) * (box[2] - box[0]) / (box[3] - box[1]) - (x1 - x0)
    if extra <= 0:
        return piece
    left, right = gap

    def spread(points: np.ndarray) -> np.ndarray:
        out = points.copy()
        out[:, 0] += extra * np.clip((points[:, 0] - left) / (right - left), 0, 1)
        return out

    return Part([Contour(c.ops, spread(c.light), spread(c.heavy), width=c.width, foreign=c.foreign, kindred=c.kindred)
                 for c in piece.contours])


def fit_nested_host_chains(placed: list[Placed]) -> None:
    """Each host chain cut with spans refitted to its final box with one pen scale, keeping at least
    half of every span so its bars keep room between their joins (`js/`'s `fitNestedHostChains`)."""
    for part in placed:
        if getattr(part, "spans", None) is None:
            continue
        spans, hook_run = part.spans
        part.spans = None
        widths = (part.target[2] - part.target[0], part.target[3] - part.target[1])
        if min(widths) <= 0:
            continue
        native = part.part
        scale = 1.0
        for axis, ranges in enumerate(spans):
            extent = native.box[axis + 2] - native.box[axis]
            # A moved hook reaches into the span beside its stem: a narrow box scales it evenly.
            if axis == 0 and hook_run:
                scale = min(scale, widths[axis] / extent)
            else:
                shortest = min(hi - lo for lo, hi in ranges)
                scale = min(scale, widths[axis] / (extent - len(ranges) * shortest / 2))
        outline = fit_stroke_spans(native, spans, (0, 0, widths[0] / scale, widths[1] / scale), hook_run)
        part.part, part.source = outline, outline.box


def host_chain_piece(glyph: Part, cuts: list) -> Part:
    """The contours of `glyph` a host cut names: whole contours by index, the rest joined from runs."""
    return Part([glyph.contours[c] if isinstance(c, int) else reconnected(glyph.contours, c) for c in cuts])


@cache
def full_form(text: str) -> str | None:
    """The character an entity writes in full (`FULL_FORM`), None for anything else."""
    found = FULL_FORM.fullmatch(text) if text.startswith("&") else None
    return chr(int(found[1], 16)) if found else None


#: The operators that take a modifier after them: an overlay's matrix (`⿻[1:]丨日`), an enclosure's index,
#: a turn's angle (`⿿[90]足`).
MODIFIABLE = frozenset("⿻⿴⿵⿶⿷⿼㇯⿿")
MODIFIER = re.compile(r"[0-9:,._xabcdlr|-]+")
#: The longest modifier read, in characters between its brackets.
MODIFIER_LONGEST = 64


class Noted(tuple):
    """A node whose operator carries a zi.tools modifier (`note`) and/or a GA-IDS modifier (`ga`).
    The modifier says how the operands lie on each other, which occurrence ㇯ removes, or how
    interface strokes make contact. The node, written with its modifier, is no character's sequence."""

    note: str
    ga: str

    def __new__(cls, items: tuple, note: str = "", ga: str = "") -> Self:
        node = super().__new__(cls, items)
        node.note = note
        node.ga = ga
        return node

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Noted) and self.note == other.note and self.ga == other.ga and tuple.__eq__(self, other)

    def __ne__(self, other: object) -> bool:
        return not self == other

    def __hash__(self) -> int:
        return hash((tuple.__hash__(self), self.note, self.ga))

    def __getnewargs__(self) -> tuple:
        return tuple(self), self.note, self.ga


def renoded(node: tuple, operands: Iterable[Node]) -> tuple:
    """`node` with other operands, its operator's modifier kept."""
    items = (node[0], *operands)
    return Noted(items, node.note, node.ga) if isinstance(node, Noted) else items


def has_ga(node: Node) -> bool:
    """Whether `node` or any descendant carries a GA-IDS `[@…]` modifier."""
    if not isinstance(node, tuple):
        return False
    return bool(isinstance(node, Noted) and node.ga) or any(has_ga(child) for child in node[1:])


def strip_ga(node: Node) -> Node:
    """Copy `node` with all GA-IDS `[@…]` modifiers removed, preserving `.note`."""
    if not isinstance(node, tuple):
        return node
    items = (node[0], *(strip_ga(child) for child in node[1:]))
    return Noted(items, node.note) if isinstance(node, Noted) and node.note else items


def _modifier(chars: list[str], at: int) -> str:
    """The modifier written at `chars[at]`, without its brackets; '' where none starts there."""
    if at >= len(chars) or chars[at] != "[":
        return ""
    try:
        close = chars.index("]", at + 1, at + MODIFIER_LONGEST + 2)
    except ValueError:
        return ""
    text = "".join(chars[at + 1:close])
    if chars[at - 1] == SUBTRACT and text in ("首", "末"):
        return text
    return text if (ANGLE if chars[at - 1] == "⿿" else MODIFIER).fullmatch(text) else ""


#: The conjoining Hangul jamo by class: initials, medials, finals. The two fillers form no syllable.
JAMO = (("L", 0x1100, 0x115E), ("L", 0xA960, 0xA97C), ("V", 0x1161, 0x11A7), ("V", 0xD7B0, 0xD7C6),
        ("T", 0x11A8, 0x11FF), ("T", 0xD7CB, 0xD7FB))
#: The medials written under their initial, and those that are a dot there (아래아).
BELOW_VOWELS = frozenset("\u1169\u116d\u116e\u1172\u1173")
DOT_VOWELS = frozenset("\u119e\u119f")


def jamo_class(char: str) -> str | None:
    """Which part of a syllable a conjoining jamo writes: L, V or T; None for anything else."""
    point = ord(char) if len(char) == 1 else -1
    return next((name for name, first, last in JAMO if first <= point <= last and point not in (0x115F, 0x1160)), None)


def _jamo_run(chars: list[str], at: int) -> int | None:
    """Where the run of conjoining jamo that starts at `chars[at]` and forms one syllable ends
    (initials, medials, then any finals); None where none starts there."""
    end = at
    for name, needed in (("L", True), ("V", True), ("T", False)):
        start = end
        while end < len(chars) and jamo_class(chars[end]) == name:
            end += 1
        if needed and end == start:
            return None
    return end


def is_jamo_run(text: str) -> bool:
    """Whether `text` is one run of conjoining jamo that forms a syllable no code point spells."""
    chars = list(text)
    return len(chars) > 1 and _jamo_run(chars, 0) == len(chars)


ENCODED_CUSTOM_COMPONENTS: dict[str, str] = {
    "{35}": "𲋄",
    "&X-00035;": "𲋄",
    "\U000f0023": "𲋄",
    "\uf2c3": "𲋄",
}


def _read(chars: list[str], at: int, sequence: str) -> tuple[Node, int]:
    """The node starting at `chars[at]`, and where the next one starts."""
    if at >= len(chars):
        raise ValueError(f"{sequence} is missing a component.")
    char = chars[at]
    at += 1
    arity = 2 if char in BINARY else 3 if char in TERNARY else 1 if char in UNARY else 0
    if char == "&":
        # An entity (`&HC-u91d1-full;`) is one component, normalized if since encoded in Unicode.
        end = next((k for k in range(at, min(len(chars), at + ENTITY_LONGEST)) if chars[k] == ";"), None)
        if end is not None and re.fullmatch(r"[A-Za-z][A-Za-z0-9+_-]*", "".join(chars[at:end])):
            token = "".join(chars[at - 1:end + 1])
            return ENCODED_CUSTOM_COMPONENTS.get(token, token), end + 1
    if char == "{":
        end = next((k for k in range(at, min(len(chars), at + 6)) if chars[k] == "}"), None)
        if end is not None and re.fullmatch(r"[0-9]{1,4}", "".join(chars[at:end])):
            token = "".join(chars[at - 1:end + 1])
            return ENCODED_CUSTOM_COMPONENTS.get(token, token), end + 1
    if char in ENCODED_CUSTOM_COMPONENTS:
        return ENCODED_CUSTOM_COMPONENTS[char], at
    if char == "#" and (chain := _chain(chars, at - 1)) is not None:
        # A stroke chain is one component: the character it names, which takes a variation
        # selector like one, else the chain as written.
        char, at = chain
        if len(char) == 1 and at < len(chars) and _selector(chars[at]):
            char += chars[at]
            at += 1
        return char, at
    if not arity:
        # Only an initial opens a run: every other leaf is spared the look.
        end = _jamo_run(chars, at - 1) if "\u1100" <= char <= "\u115e" or "\ua960" <= char <= "\ua97c" else None
        if end is not None:
            # A syllable written as jamo is one component: the syllable itself where a code point
            # spells it (한), else the run.
            run = "".join(chars[at - 1:end])
            whole = unicodedata.normalize("NFC", run)
            # With a variation selector after it the run is kept as written, as `js/` keeps it.
            selected = end < len(chars) and _selector(chars[end])
            char, at = whole if len(whole) == 1 and not selected else run, end
        if at < len(chars) and _selector(chars[at]):
            char = compatibility_ideograph(char + chars[at]) or char + chars[at]
            at += 1
        return char, at
    note = _modifier(chars, at) if char in MODIFIABLE else ""
    if note:
        at += len(note) + 2
        # A written half turn is the plain ⿿.
        if char == "⿿" and turn_angle(note) == 180:
            note = ""
    ga = ga_modifier_at(chars, at)
    if ga:
        at += len(ga) + 3
    operands = []
    for _ in range(arity):
        operand, at = _read(chars, at, sequence)
        operands.append(operand)
    return (Noted((char, *operands), note, ga) if (note or ga) else (char, *operands)), at


@cache
def parse(sequence: str) -> Node:
    """`⿰亻⿱亠女` as ('⿰', '亻', ('⿱', '亠', '女')); a character, with any variation selector, stands for itself.
    A sequence is read once: the composer reads every sequence it knows several times over, and a
    tree, made of tuples and strings, is the same whoever holds it."""
    chars = list(sequence)
    tree, at = _read(chars, 0, sequence)
    if at != len(chars):
        raise ValueError(f"{sequence} has more components than its operators take.")
    return tree


#: The Middle Korean tone marks, which name the tone of the syllable they follow.
TONES = "\u302e\u302f"


@cache
def _mark_ranges() -> tuple[tuple[int, int], ...]:
    ranges = json.loads((ROOT / "data" / "unicode" / "properties.json").read_text(encoding="utf-8"))["marks"]
    return tuple((first, last) for first, last in ranges)


def is_mark(char: str) -> bool:
    """Whether `char` may trail a description as a loose mark: a combining mark, a modifier letter,
    an accent or tone-letter symbol, a superscript or subscript digit, as `data/unicode/properties.json`
    lists them. A tone mark of a Hangul syllable is that syllable's and is not one."""
    point = ord(char)
    return char not in TONES and any(first <= point <= last for first, last in _mark_ranges())


#: Frames whose J/K stacked sequence (⿱鹿X) is re-keyed to the G/H/T/P enclosure spelling
#: (⿸鹿X) for physically enclosing deer characters (`ENCLOSED_DEER`), leaving stacked spellings
#: like `⿱鹿米` and `⿱鹿金` distinct from enclosed 麋 and 鏖.
TWIN_FRAMES = frozenset("鹿")
#: Characters drawn with an enclosing ⿸鹿 frame across faces whose J/K sequence in han-ids.tsv
#: spells the frame stacked as ⿱鹿 (leaving truly stacked 麤 = ⿱鹿𱋁 untouched).
ENCLOSED_DEER = frozenset("臕麂麅麋麌麑麕麝麞𪊽𬸽")


def _drawn_sequence(char: str, seq: str) -> str:
    """Return the enclosing `⿸鹿` sequence for an `ENCLOSED_DEER` character whose J/K sequence
    spells the frame stacked as `⿱鹿`, so host indexing matches the drawn geometry."""
    return seq.replace("⿱鹿", "⿸鹿") if char in ENCLOSED_DEER and "⿱鹿" in seq else seq
#: At most this many twin frames in one sequence are respelled, which bounds the twins to 2^n - 1.
MAX_TWIN_FRAMES = 3


def spelling_twins(sequence: str) -> list[str]:
    """The enclosure (⿸) spellings for a stacked (⿱) twin frame at any depth (⿱鹿米 as ⿸鹿米,
    ⿰月⿱鹿灬 as ⿰月⿸鹿灬); empty when it has none or too many. Enclosure frames (⿸鹿金) are
    not rewritten to ⿱ so stacked sequences remain distinct from enclosed characters."""
    at = [i for i in range(len(sequence) - 1) if sequence[i] == "⿱" and sequence[i + 1] in TWIN_FRAMES]
    if not at or len(at) > MAX_TWIN_FRAMES:
        return []
    out = []
    for mask in range(1, 1 << len(at)):
        chars = list(sequence)
        for bit, i in enumerate(at):
            if mask & (1 << bit):
                chars[i] = "⿸"
        out.append("".join(chars))
    return out


#: Operands drawn the same in a slot under two code points, each with the other: 言 on the left is
#: 訁. A sequence spelled with either names the character spelled with the other.
SAME_SHAPE = {"L": {"言": "訁", "訁": "言"}}


def same_shape_twins(sequence: str) -> list[str]:
    """`sequence` respelled with operands of the same shape where they stand (`SAME_SHAPE`), every
    choice of them: ⿰訁冝 as ⿰言冝; empty when it has none, too many (`MAX_TWIN_FRAMES`) or does
    not parse."""
    if not any(c in sequence for forms in SAME_SHAPE.values() for c in forms):
        return []
    try:
        tree = parse(sequence)
    except ValueError:
        return []
    paths: list[tuple[tuple[int, ...], str]] = []

    def find(node: Node, path: tuple[int, ...]) -> None:
        if isinstance(node, str):
            return
        for i, child in enumerate(node[1:]):
            twin = SAME_SHAPE.get(slot(node[0], i), {}).get(child) if isinstance(child, str) else None
            if twin is not None:
                paths.append(((*path, i), twin))
            find(child, (*path, i))

    find(tree, ())
    if not paths or len(paths) > MAX_TWIN_FRAMES:
        return []

    def respelled(node: Node, path: tuple[int, ...], chosen: dict[tuple[int, ...], str]) -> Node:
        if path in chosen:
            return chosen[path]
        if isinstance(node, str):
            return node
        return renoded(node, (respelled(child, (*path, i), chosen) for i, child in enumerate(node[1:])))

    return [key(respelled(tree, (), {path: twin for bit, (path, twin) in enumerate(paths) if mask & (1 << bit)}))
            for mask in range(1, 1 << len(paths))]


def described(sequence: str) -> tuple[Node, str]:
    """A sequence's tree (`parse`) and the loose marks written after it: `⿰木口́` as ⿰木口 and ́.
    A mark where an operand is due is that operand (⿰木́)."""
    chars = list(sequence)
    end = len(chars)
    while end > 1 and is_mark(chars[end - 1]):
        end -= 1
    _, at = _read(chars, 0, sequence)
    if at < end or at == len(chars):
        return parse(sequence), ""
    return parse("".join(chars[:at])), "".join(chars[at:])


def operator(node: tuple) -> str:
    """A node's operator as it is written, with its modifiers."""
    if isinstance(node, Noted):
        bai = f"[{node.note}]" if node.note else ""
        ga = f"[@{node.ga}]" if node.ga else ""
        return f"{node[0]}{bai}{ga}"
    return node[0]


@lru_cache(maxsize=1 << 16)
def key(node: Node) -> str:
    """A node written out again as a sequence."""
    return node if isinstance(node, str) else operator(node) + "".join(key(n) for n in node[1:])


def under_halberd(place: str, tree: Node, path: tuple[int, ...]) -> bool:
    """Whether a host holds its part at `place` inside one of `HALBERD_ENCLOSURES`; `path` leads
    from the host's `tree` to the node the part is an operand of."""
    if place != "⿹1":
        return False
    for step in path:
        tree = tree[1 + step]
    return not isinstance(tree, str) and key(tree[1]) in HALBERD_ENCLOSURES


#: A sequence's source regions: (GJ), (G[B]) or (UTC2003).
REGIONS = re.compile(r"^(.*?)\(([A-Z0-9\[\]]+)\)$")


@cache
def _japanese() -> tuple[dict[str, str], frozenset[str]]:
    """What `data/vocab/han-ids.tsv` says of Japan, read once for both: each ideograph's sequence for
    Japan, else its first, and the ideographs with a Japanese IRG source."""
    sequences, characters = {}, set()
    for row in read_rows("han-ids.tsv"):
        char, chosen = row[1], None
        for item in row[2].split():
            match = REGIONS.match(item)
            text, regions = (match.group(1), match.group(2)) if match else (item, "")
            if "J" in regions:
                chosen = text
                characters.add(char)
                break
            chosen = chosen or text
        if chosen and chosen != char and "{" not in chosen and "？" not in chosen:
            sequences[char] = chosen
    return sequences, frozenset(characters)


def japanese_characters() -> set[str]:
    """The ideographs with a sequence for Japan in `data/vocab/han-ids.tsv`."""
    return set(_japanese()[1])


def hand_forms() -> dict[str, str]:
    """The stroke of the hand 𠂇 a character spelled ⿸𠂇X writes first, 丿 (右) or 一 (左), as
    KanjiVG records it (`data/vocab/han-hand-forms.tsv`): the font draws the two hands differently."""
    return {row[0]: row[1] for row in read_rows("han-hand-forms.tsv")}


def atomic_characters() -> set[str]:
    """The ideographs drawn whole, never composed from their sequence: those hfhchan/ids leaves
    undecomposed as productive components (日, 二, 工, 万; `data/vocab/han-atomic.tsv`), and those
    `data/vocab/han-ids-drawn.tsv` draws whole (㐧)."""
    return {row[0] for row in read_rows("han-atomic.tsv")} | {
        row[0] for row in read_rows("han-ids-drawn.tsv") if row[1] == row[0]}


@cache
def constructs() -> dict[str, dict]:
    """Sequences whose last operands are one known construct, by sequence: the host character, the
    piece to keep (top or bottom of its glyph) and how many of the sequence's parts to keep."""
    out = {}
    for sequence, host, keep, keep_parts, note in read_rows("han-constructs.tsv"):
        out[sequence] = {"host": host, "keep": keep, "keep_parts": int(keep_parts), "note": note}
    return out


def japanese_sequences() -> dict[str, str]:
    """Each ideograph's sequence for Japan, else its first, from `data/vocab/han-ids.tsv` (built
    from `ids-input`: `ids-project.tsv` + `zi-tools-rows.tsv.gz` lv0). A sequence in
    `data/vocab/han-ids-drawn.tsv` replaces the source's where its operands are not the shapes the
    glyph draws (㞙 as ⿸尸⿱毛水)."""
    out = dict(_japanese()[0])
    for char, sequence, _source, _note in read_rows("han-ids-drawn.tsv"):
        if sequence == char:
            out.pop(char, None)
        else:
            out[char] = sequence
    return out


def drawn_sequences(style: str) -> dict[str, str]:
    """The descriptions used to index and draw the glyphs in this style."""
    sequences = japanese_sequences()
    if style == "fangsong":
        # Zhuque draws both with 柬. Indexing the Japanese forms lets 練 donate 柬 to ⿰山東.
        # It has no 朩 of its own, and draws 茶 with one: the Japanese form, with 木, hides its only donor.
        sequences.update({"練": "⿰糹柬", "煉": "⿰火柬", "茶": "⿱𦫸朩"})
    return sequences


def common_rank(ch: str) -> tuple[int, int]:
    """How common a character's block is, then its code point: of the characters that share a
    sequence, the lowest names it (⿸虍文 is 虔, not 𪪐)."""
    cp = ord(ch[0])
    if 0x4E00 <= cp <= 0x9FFF:
        return (0, cp)
    if 0x3400 <= cp <= 0x4DBF:
        return (1, cp)
    return (2 if cp >= 0x20000 else 3, cp)


#: BabelStone's tag for another analysis of the same shape, not a glyph of its own (主 as ⿱亠土).
ANALYSIS = "X"


def regional_sequences() -> dict[str, list[tuple[str, str]]]:
    """The ideographs `data/vocab/han-ids.tsv` gives more than one sequence by source region, each
    distinct sequence with the regions that write it, Japan's first: 侮 → [('⿰亻毎', 'J'), ('⿰亻每', 'GHTKP')].
    Another analysis of the same shape (tagged `ANALYSIS`) is left out; Japan's is the sequence
    `japanese_sequences` draws."""
    japanese = japanese_sequences()
    out = {}
    for row in read_rows("han-ids.tsv"):
        char, merged = row[1], {}
        for item in row[2].split():
            match = REGIONS.match(item)
            if not match:
                continue
            text, regions = match.group(1), "".join(r for r in match.group(2) if r.isalnum())
            regions = regions.replace(ANALYSIS, "")
            if not regions or text == char or "{" in text or "？" in text:
                continue
            if "J" in regions and char in japanese:
                text = japanese[char]
            merged[text] = merged.get(text, "") + "".join(r for r in regions if r not in merged.get(text, ""))
        if len(merged) > 1:
            out[char] = sorted(merged.items(), key=lambda form: "J" not in form[1])
    return out


def spelled_nodes() -> set[str]:
    """The nodes written out inside `data/vocab/han-ids-drawn.tsv`'s sequences: each is composed
    from its operands, never drawn as the character it describes (実's ⿻三人, not 春's 𡗗)."""
    out = set()

    def walk(node: Node, root: bool) -> None:
        if isinstance(node, tuple):
            if not root:
                out.add(key(node))
            for kid in node[1:]:
                walk(kid, False)

    for char, sequence, _source, _note in read_rows("han-ids-drawn.tsv"):
        if sequence != char:
            walk(parse(sequence), True)
    return out


# ------------------------------------------------------------------ outlines
#: Stands for a contour's heavy points or stroke width until its glyph works them out (`Contour.weigh`).
LATER = object()
_REQUIRED = object()


class _Weighed:
    """A field of a contour that its glyph may leave for later (`LATER`): reading it works out the
    heavy points and the stroke width of every contour of the glyph (`Contour.weigh`)."""

    def __init__(self, default=_REQUIRED):
        self.default = default

    def __set_name__(self, owner: type, name: str) -> None:
        self.name = "_" + name

    def __get__(self, contour: Contour | None, owner: type | None = None):
        if contour is None:
            # What a dataclass reads for the field's default: none unless one was given.
            if self.default is _REQUIRED:
                raise AttributeError(self.name)
            return self.default
        if contour.weigh is not None:
            contour.weigh()
        return contour.__dict__[self.name]

    def __set__(self, contour: Contour, value) -> None:
        if contour.__dict__.get("weigh") is not None:
            # Weighed first, so that what is set here is not worked out over.
            contour.weigh()
        contour.__dict__[self.name] = value


@dataclass
class Contour:
    """One closed contour: its pen commands (command, points, whether it closes on an implied
    point), and its points at weight 400 and at the style's heavy weight. A contour of a fallback font
    also carries its glyph's stroke width as measured, across x and across y, which the style's
    `stem_curve` (fitted on its variable font's outlines) does not predict for another design.

    A font leaves the heavy points and the stroke width of a glyph it reads for later (`LATER`):
    hosts are ranked and cut by their outlines at weight 400, and few of them are drawn."""

    ops: list[tuple[str, int, bool]]
    light: np.ndarray
    heavy: np.ndarray = _Weighed()
    width: tuple[float, float] | None = _Weighed(None)
    #: Works out `heavy` and `width` for every contour of the glyph, where they were left for later.
    weigh: Callable[[], None] | None = field(default=None, repr=False, compare=False)
    #: Whether the contour is a fallback's of another design than the style's own font: its stroke
    #: width is brought to the font's, where a part of the font's own keeps its glyph's.
    foreign: bool = False
    #: The scale already drawn into the points (and into `width`), across x and across y, where a
    #: part's contours were set at the size they are drawn at: its weight counts it with the
    #: placement's.
    scaled: tuple[float, float] = (1.0, 1.0)
    #: Whether the contour is a kindred fallback's (`Style.kindred`): drawn in the variable font's
    #: design, its strokes joined into outlines as that fallback joins them.
    kindred: bool = False
    #: The contour before ⿿ turned it by an angle, for weighting it upright.
    upright: Upright | None = field(default=None, repr=False, compare=False)

    @property
    def measured(self) -> bool:
        """Whether the contour carries its glyph's stroke width, known before it is worked out."""
        return self.__dict__["_width"] is not None

    @cached_property
    def box(self) -> Box:
        return (*self.light.min(axis=0), *self.light.max(axis=0))

    @cached_property
    def has_cubic(self) -> bool:
        return any(op == "curveTo" for op, _, _ in self.ops)

    @cached_property
    def length(self) -> float:
        """The closed polygon's perimeter through every point at weight 400."""
        return float(np.linalg.norm(np.diff(np.vstack([self.light, self.light[:1]]), axis=0), axis=1).sum())


def _contours(pen: DecomposingRecordingPen, *, quadratic: bool = False) -> list[tuple[list, np.ndarray]]:
    commands = pen.value
    if quadratic and any(op == "curveTo" for op, _ in commands):
        quad = RecordingPen()
        pen.replay(Cu2QuPen(quad, max_err=1.0, reverse_direction=False))
        commands = quad.value
    out, ops, points = [], [], []
    for op, args in commands:
        if op in ("closePath", "endPath"):
            out.append((ops, np.array(points, dtype=float)))
            ops, points = [], []
            continue
        real = [p for p in args if p is not None]
        ops.append((op, len(real), bool(args) and args[-1] is None))
        points.extend(real)
    return out


@dataclass
class Part:
    """The contours of a glyph, or of an operand cut from one."""

    contours: list[Contour]

    def split(self, indices: list[int]) -> tuple[Part, Part]:
        """This part's contours at `indices`, and the rest, both in the original order."""
        take = set(indices)
        return (Part([c for k, c in enumerate(self.contours) if k in take]),
                Part([c for k, c in enumerate(self.contours) if k not in take]))

    @cached_property
    def box(self) -> Box:
        boxes = np.array([c.box for c in self.contours])
        return boxes[:, 0].min(), boxes[:, 1].min(), boxes[:, 2].max(), boxes[:, 3].max()


def _winding(part: Part) -> float:
    """The direction the largest outline of `part` runs, as a sign."""
    return float(np.sign(max((_signed_area(c.light) for c in part.contours), key=abs)))


def _bottom_dots(part: Part) -> list[Box]:
    """Bounds of small outer contours sitting in the bottom band of `part` (the dots of 魚, 糹, …)."""
    if not part.contours:
        return []
    box = part.box
    width, height = box[2] - box[0], box[3] - box[1]
    if width <= 0 or height <= 0:
        return []
    boxes = [c.box for c in part.contours]
    out: list[Box] = []
    for i, b in enumerate(boxes):
        if b[3] > box[1] + 0.35 * height or (b[2] - b[0]) >= 0.35 * width or (b[3] - b[1]) >= 0.35 * height:
            continue
        if any(
            j != i and o[0] < b[0] and o[1] < b[1] and o[2] > b[2] and o[3] > b[3]
            for j, o in enumerate(boxes)
        ):
            continue
        out.append(b)
    return out


class Fallback:
    """A static font that draws what a style's main font lacks. Its glyphs are opened when one is
    first drawn: a drawing made of the main font's glyphs opens none."""

    def __init__(self, path: Path, em: int, kindred: bool = False, family: str = ""):
        self.path, self.opener = path, os.getpid()
        self.kindred, self.family_name = kindred, family
        self.font = TTFont(path)
        self.cmap = self.font.getBestCmap()
        #: What brings its em to the composer's 1000-unit em (Jigmo draws on 1,024 units).
        self.scale = em / self.font["head"].unitsPerEm

    @cached_property
    def sha256(self) -> str:
        with self.path.open("rb") as stream:
            return hashlib.file_digest(stream, "sha256").hexdigest()

    @cached_property
    def glyphs(self):
        # A process forked since the font was opened shares its file with the others forked from
        # it, and reading the tables there would move the file under them: it opens the font again.
        return (self.font if os.getpid() == self.opener else TTFont(self.path)).getGlyphSet()


_MAO_VARIANTS: dict | None = None
_OPS_TOKEN = re.compile(r"M|L|Q(\d+)(\*?)")


def _mao_variants() -> dict:
    global _MAO_VARIANTS
    if _MAO_VARIANTS is None:
        packaged = Path(__file__).with_name("mao-variants.json")
        path = packaged if packaged.exists() else ROOT / "js/src/mao-variants.json"
        _MAO_VARIANTS = json.loads(path.read_text()) if path.exists() else {}
    return _MAO_VARIANTS


def _decode_part_record(record: dict) -> Part:
    contours = []
    width = tuple(record["w"]) if "w" in record else None
    for ops_str, light_b64, delta_b64 in record["p"]:
        ops: list[tuple[str, int, bool]] = []
        for m in _OPS_TOKEN.finditer(ops_str):
            tok = m.group(0)
            if tok == "M":
                ops.append(("moveTo", 1, False))
            elif tok == "L":
                ops.append(("lineTo", 1, False))
            else:
                ops.append(("qCurveTo", int(m.group(1)), bool(m.group(2))))
        lo = np.frombuffer(base64.b64decode(light_b64), dtype="<i2").astype(float).reshape(-1, 2)
        d = np.frombuffer(base64.b64decode(delta_b64), dtype="<i2").astype(float).reshape(-1, 2)
        contours.append(Contour(ops, lo / 4.0, (lo + d) / 4.0, width=width))
    return Part(contours)


_EXTENSIONS = frozenset("𪜀𱺵𢀛𤍾𡥦𠮚𭰏")


@cache
def _extension_forms() -> dict:
    data = json.loads(Path(__file__).with_name("extension-forms.json").read_text(encoding="utf-8"))
    # The browser already keeps the four editable cuts of 爨 in reading order.
    path = ROOT / "js" / "src" / "cuan-forms.json"
    cuan = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    for style in ("regular", "pen-writing"):
        face = data[style]
        layers = []
        if style in cuan:
            for ch, group in zip("𦥑同冖𤍾", cuan[style]["groups"], strict=True):
                face["forms"]["爨" + ch] = {**group, "donors": "爨"}
                layers.append([ch, "爨" + ch])
        face["layouts"]["⿱⿱⿴𦥑同冖𤍾"] = layers or [["爨", "爨"]]
    return data


class Font:
    """A style's variable font with a `wght` axis, read at weight 400 and at the style's `heavy`, and
    static fonts that draw what it lacks: a glyph from one of those has one set of points, and its
    heavy outline is grown from it synthetically."""

    def __init__(self, path: Path, fallbacks: list[Path] = (), style: str = DEFAULT_STYLE):
        self.style_name = style
        self.style = STYLES[style]
        self.path = path
        self.font = TTFont(path)
        by_file = {source.file: source for source in self.style.fallbacks}
        self.fallbacks = [
            Fallback(
                f,
                EM,
                kindred=self.style.is_kindred(source) if (source := by_file.get(f.name)) is not None else self.style.kindred,
                family=source.family if source is not None else "",
            )
            for f in fallbacks
        ]
        self._families: dict[str, tuple[float, float]] = {}
        self.cmap = self.font.getBestCmap()
        #: What brings the main font's em to the composer's 1000-unit em (TW-Kai draws on 1,024).
        self.scale = EM / self.font["head"].unitsPerEm
        #: The style's vertical correction, applied to every glyph after scaling.
        self.shift = np.array([0.0, self.style.y_shift])
        self.static = "fvar" not in self.font
        # Ideographic variation sequences: (base, selector) → glyph name, None for the base's own glyph.
        self.variants = {(base, selector): name for table in self.font["cmap"].tables if table.format == 14
                         for selector, pairs in table.uvsDict.items() for base, name in pairs}
        self.light = self.font.getGlyphSet(location={"wght": 400})
        self.heavy = self.light if self.static else self.font.getGlyphSet(location={"wght": self.style.heavy})
        self._parts: dict[str, Part | None] = {}
        # Stem widths at 400 and at heavy: 丨's width across x, 一's height across y, each across the
        # middle of the stroke, clear of the serifs at its ends.
        across_x, across_y = self._stem("丨", 0), self._stem("一", 1)
        #: How far the heavy master's outlines are grown along y where the font's own do not grow there.
        self.grow_y = 0.0
        if self.style.synthetic_y:
            # Horizontals grown in the proportion the verticals grow in.
            self.grow_y = across_y[0] * (across_x[1] / across_x[0] - 1) / 2
            across_y = (across_y[0], across_y[0] + 2 * self.grow_y)
        if self.static:
            across_x = (across_x[0], across_x[1] + 2 * STATIC_GROW)
            across_y = (across_y[0], across_y[1] + 2 * STATIC_GROW)
        self.stem = (across_x, across_y)

    def _family_ratio(self, fallback: Fallback) -> tuple[float, float] | None:
        """`fallback`'s family stroke widths against this font's at 400, across x and across y: None
        where the fallback is of this font's design. Measured when a glyph of that family is first
        weighed."""
        if fallback.kindred:
            return None
        key = fallback.family_name or fallback.path.name
        if key not in self._families:
            sample = next(
                (f for f in self.fallbacks if not f.kindred
                 and (not fallback.family_name or f.family_name == fallback.family_name)
                 and ord("丨") in f.cmap and ord("一") in f.cmap),
                None,
            ) or next((f for f in self.fallbacks if not f.kindred and ord("丨") in f.cmap and ord("一") in f.cmap), None)
            if sample is None:
                self._families[key] = None
                return None
            widths = []
            for char, axis in (("丨", 0), ("一", 1)):
                pen = DecomposingRecordingPen(sample.glyphs)
                sample.glyphs[sample.cmap[ord(char)]].draw(pen)
                flat = [Contour(ops, p * sample.scale, p * sample.scale) for ops, p in _contours(pen)]
                widths.append(_across(_rings(flat, [c.light for c in flat], steps=8), axis) / self.stem[axis][0])
            self._families[key] = (widths[0], widths[1])
        return self._families[key]

    @cached_property
    def family(self) -> tuple[float, float] | None:
        """The first non-kindred fallback family's stroke widths against this font's at 400, across x
        and across y: None where every fallback is of this font's design."""
        first = next((f for f in self.fallbacks if not f.kindred), None)
        return None if first is None else self._family_ratio(first)

    def open_fallbacks(self) -> None:
        """Open every fallback's glyphs now: before workers fork, so that they share them."""
        for fallback in self.fallbacks:
            fallback.glyphs

    @classmethod
    def of(cls, style: str = DEFAULT_STYLE, cache: Path | None = None) -> Font:
        """The style's fonts, fetched into `<cache>/fonts` when missing."""
        return cls(font_file(cache, style), fallback_files(cache, style), style)

    def _stem(self, char: str, axis: int) -> tuple[float, float]:
        name = self.cmap[ord(char)]
        out = []
        for glyphs in (self.light, self.heavy):
            pen = DecomposingRecordingPen(glyphs)
            glyphs[name].draw(pen)
            scale = self.scale
            flat = [Contour(ops, p * scale, p * scale) for ops, p in _contours(pen)]
            out.append(_across(_rings(flat, [c.light for c in flat], steps=8), axis))
        return out[0], out[1]

    def width(self, density: float, axis: int) -> float:
        """The stroke width the font draws in a glyph of `density`, along `axis`'s stems."""
        intercept, slope = self.style.stem_curve[axis]
        return intercept + slope * density / 1000

    def _name(self, char: str) -> str | None:
        """The glyph a character draws with, with a variation selector only as the font maps that sequence."""
        if len(char) == 1:
            return self.cmap.get(ord(char))
        if (whole := full_form(char)) is not None:
            return self.cmap.get(ord(whole))
        if len(char) == 2 and _selector(char[1]) and (ord(char[0]), ord(char[1])) in self.variants:
            return self.variants[(ord(char[0]), ord(char[1]))] or self.cmap.get(ord(char[0]))
        return None

    def selected(self, char: str) -> list[str]:
        """`char` with each variation selector the font maps to a glyph of its own, not its base's."""
        base = self.cmap.get(ord(char))
        return [char + chr(selector) for (point, selector), name in sorted(self.variants.items())
                if point == ord(char) and name is not None and name != base]

    def _has_ji_variant(self, char: str) -> bool:
        return (char == _JI_VARIANT_KEY and self.style_name in _JI_VARIANT
                and self.sha256 == self.style.font.sha256)

    def _mao_variant(self, char: str) -> dict | None:
        if char not in ("冒\U000E0101", "冒\U000E0103"):
            return None
        pair = _mao_variants().get(self.style.name)
        return pair[0 if char == "冒\U000E0101" else 1] if pair else None

    @cached_property
    def extension_forms(self) -> dict:
        face = _extension_forms().get(self.style_name)
        return face if face and face["sha256"] == self.sha256 else {}

    def extension(self, char: str) -> dict | None:
        if char in _EXTENSIONS and self._name(char) is None:
            return self.extension_forms.get("forms", {}).get(char)
        return None

    def own(self, char: str) -> bool:
        """Whether the variable font itself draws `char`: its strokes can be weighted."""
        return (self._name(char) is not None
                or self._has_ji_variant(char)
                or self._mao_variant(char) is not None
                or _jian_variant_part(self.style_name, char) is not None
                or self.extension(char) is not None)

    def kindred(self, char: str) -> bool:
        """Whether the main font or a kindred fallback draws `char`."""
        if self.own(char):
            return True
        if len(char) == 1:
            for fallback in self.fallbacks:
                if ord(char) in fallback.cmap:
                    return fallback.kindred
        return False

    def has(self, char: str) -> bool:
        char = full_form(char) or char
        return self.own(char) or (len(char) == 1 and any(ord(char) in f.cmap for f in self.fallbacks))

    @cached_property
    def sha256(self) -> str:
        """Digest of the opened font file, including manually supplied fonts."""
        with self.path.open("rb") as stream:
            return hashlib.file_digest(stream, "sha256").hexdigest()

    def source_sha256(self, char: str) -> str | None:
        """Digest of the actual font supplying this exact glyph, including IVS."""
        char = full_form(char) or char
        if self._name(char) is not None or self._has_ji_variant(char) or self.extension(char) is not None:
            return self.sha256
        if len(char) == 1:
            for fallback in self.fallbacks:
                if ord(char) in fallback.cmap:
                    return fallback.sha256 or None
        return None

    def glyph(self, char: str) -> Part | None:
        """The glyph's outline at weight 400. Its heavy outline, and its stroke width where that is
        measured, are worked out when a contour is first asked for either (`Contour.weigh`)."""
        if char in self._parts:
            return self._parts[char]
        if (whole := full_form(char)) is not None:
            return self.glyph(whole)
        part = None
        name = self._name(char)
        if name is None and self._has_ji_variant(char):
            part = _decode_part_record(_JI_VARIANT[self.style_name])
        elif name is None and (variant := self._mao_variant(char)) is not None:
            part = _decode_part_record(variant)
        elif name is None and (native_jian := _jian_variant_part(self.style_name, char)) is not None:
            self._parts[char] = native_jian
            return native_jian
        elif name is None and (extension := self.extension(char)) is not None:
            part = _decode_packed_part(extension)
        elif name is None and len(char) == 1:
            for fallback in self.fallbacks:
                if ord(char) in fallback.cmap:
                    scale = fallback.scale
                    pen = DecomposingRecordingPen(fallback.glyphs)
                    fallback.glyphs[fallback.cmap[ord(char)]].draw(pen)
                    contours = [Contour(ops, p * scale + self.shift, LATER, LATER, kindred=fallback.kindred, foreign=not fallback.kindred) for ops, p in _contours(pen, quadratic=True)]
                    self._later(contours, lambda contours=contours, fallback=fallback: self._grown_heavy(contours, fallback))
                    part = Part(contours) if contours else None
                    break
        if name is not None:
            light = DecomposingRecordingPen(self.light)
            self.light[name].draw(light)
            scale = self.scale
            contours = [Contour(ops, p * scale + self.shift, LATER, LATER if self.static else None)
                        for ops, p in _contours(light, quadratic=self.static)]
            self._later(contours, lambda contours=contours: self._own_heavy(name, contours))
            part = Part(contours) if contours else None
        self._parts[char] = part
        return self._parts[char]

    @staticmethod
    def _later(contours: list[Contour], work: Callable[[], tuple[list[np.ndarray], tuple[float, float] | None]]) -> None:
        """Leave the contours' heavy points and stroke width to `work`, called when one is first read."""
        def weigh() -> None:
            heavy, width = work()
            for contour, points in zip(contours, heavy, strict=True):
                contour.weigh = None
                contour.heavy, contour.width = points, width

        for contour in contours:
            contour.weigh = weigh

    def _measured(self, contours: list[Contour]) -> tuple[float, float]:
        """The stroke width measured on a glyph's ink, this font's own stem where none can be."""
        mask = fill(_rings(contours, [c.light for c in contours], steps=2), 200, (0.0, ASCENT - EM, EM, ASCENT))
        return tuple(w if np.isfinite(w) else self.stem[axis][0] for axis, w in enumerate(stems(mask, EM / 200)))

    def _grown_heavy(self, contours: list[Contour], fallback: Fallback | None = None) -> tuple[list[np.ndarray], tuple[float, float]]:
        """A fallback glyph's heavy outline and stroke width. A static font has one weight: its heavy
        outline is the light one grown by as much as this font's stems of the same width grow at
        heavy, so its parts are thinned and thickened like the font's own."""
        ratio = self._family_ratio(fallback) if fallback is not None else self.family
        if ratio is not None:
            density = sum(c.length for c in contours)
            width = tuple(ratio[axis] * self.width(density, axis) for axis in (0, 1))
        else:
            width = self._measured(contours)
        grow = tuple(width[axis] * (self.stem[axis][1] / self.stem[axis][0] - 1) / 2 for axis in (0, 1))
        return [_grown(c.light, grow) for c in contours], width

    def _own_heavy(self, name: str, contours: list[Contour]) -> tuple[list[np.ndarray], tuple[float, float] | None]:
        """The heavy outline of a glyph of the style's own font, with its stroke width where the
        font is static."""
        width = None
        if self.static:
            # Spine-aware growth moves paired stem walls outward while attenuating end caps,
            # serifs (ウロコ), tapered tips, and dots, and capping by local counter clearance.
            by = -STATIC_GROW if _ink_on_left(contours) else STATIC_GROW
            width = self._measured(contours)
            rings = _rings(contours, [c.light for c in contours], steps=4)
            heavy = grow_spine_aware(contours, rings, (by, by), width)
        else:
            pen = DecomposingRecordingPen(self.heavy)
            self.heavy[name].draw(pen)
            heavy = [points for _, points in _contours(pen)]
        if self.grow_y:
            heavy = [np.column_stack([points[:, 0], _grown(c.light, (0.0, self.grow_y))[:, 1]])
                     for c, points in zip(contours, heavy, strict=True)]
        return heavy, width


def _across(rings: list[np.ndarray], axis: int) -> float:
    """A single stroke's width along `axis`: the median extent of its ink along `axis` on nine lines
    across its middle two fifths, so that serifs and the triangles at a stroke's end do not count."""
    points = np.concatenate(rings)
    other = 1 - axis
    low, high = points[:, other].min(), points[:, other].max()
    widths = []
    for at in low + (high - low) * np.linspace(0.3, 0.7, 9):
        hits = []
        for ring in rings:
            a, b = ring, np.roll(ring, -1, axis=0)
            on = ((a[:, other] <= at) & (b[:, other] > at)) | ((a[:, other] > at) & (b[:, other] <= at))
            t = (at - a[on, other]) / (b[on, other] - a[on, other])
            hits.extend(a[on, axis] + t * (b[on, axis] - a[on, axis]))
        if len(hits) >= 2:
            widths.append(max(hits) - min(hits))
    if not widths:
        raise ValueError("No line across the stroke's middle meets its outline twice.")
    return float(np.median(widths))


def _ink_on_left(contours: list[Contour]) -> bool:
    """Whether a glyph's ink lies to the left of its contours' direction: its largest contour, an
    outer one, runs anticlockwise with y up. TrueType winds outer contours clockwise, PostScript
    anticlockwise, and a font converted from one keeps the other's direction."""
    def area(points: np.ndarray) -> float:
        x, y = points[:, 0], points[:, 1]
        return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))
    areas = [area(c.light) for c in contours if len(c.light) >= 3]
    return bool(areas) and max(areas, key=abs) > 0


def _grown(points: np.ndarray, by: tuple[float, float]) -> np.ndarray:
    """A contour's points moved outward from its ink by `by` (along x, along y), each along the
    bisector of its two edges, as far as keeps the edges `by` away; a point stays put where its
    edges fold back on each other. Ink lies to the right of a contour's direction in a font.

    A font writes a contour's closing return as a copy of its first point, and writes corners that
    way too. A copy is the same vertex, so the vertices are grown once and each point takes the place
    of the vertex it copies: grown apart, the copies would tear the contour open at the seam."""
    if len(points) < 3:
        return points.copy()
    closing = np.array_equal(points[0], points[-1])
    body = points[:-1] if closing else points
    kept = np.ones(len(body), bool)
    kept[1:] = np.any(body[1:] != body[:-1], axis=1)
    vertices = body[kept]
    if len(vertices) < 3:
        return points.copy()
    before = vertices - np.roll(vertices, 1, axis=0)
    after = np.roll(vertices, -1, axis=0) - vertices
    def left(v: np.ndarray) -> np.ndarray:
        n = np.stack([-v[:, 1], v[:, 0]], axis=1)
        length = np.linalg.norm(n, axis=1, keepdims=True)
        return np.divide(n, length, out=np.zeros_like(n), where=length > 1e-9)
    a, b = left(before), left(after)
    bisector = a + b
    size = np.linalg.norm(bisector, axis=1, keepdims=True)
    unit = np.divide(bisector, size, out=np.zeros_like(bisector), where=size > 1e-9)
    # Moving along the bisector by d / cos(half the turn) keeps each edge d away; capped at a sharp turn.
    cos_half = np.clip((unit * a).sum(axis=1, keepdims=True), 0.35, 1.0)
    grown = vertices + unit / cos_half * np.array(by)
    out = np.empty_like(points)
    out[:len(body)] = grown[np.maximum.accumulate(np.cumsum(kept) - 1)]
    if closing:
        out[-1] = out[0]
    return out


def _units(contours: list[Contour]) -> list[list[Contour]]:
    """Contours grouped with those inside them: a counter goes with the smallest contour winding the
    other way whose box holds it. A stroke that only lies within another's box (the strokes inside
    the 冂 of 図) winds the same way and is a shape of its own, as is one inside a counter (回)."""
    order = {id(c): k for k, c in enumerate(contours)}
    area = lambda c: (c.box[2] - c.box[0]) * (c.box[3] - c.box[1])
    winding = {id(c): np.sign(_signed_area(c.light)) for c in contours}

    def inside(a: Contour, b: Contour) -> bool:
        # Of two contours with the same box, the earlier holds the later, so no two hold each other.
        if winding[id(a)] == winding[id(b)]:
            return False
        held = a.box[0] >= b.box[0] and a.box[1] >= b.box[1] and a.box[2] <= b.box[2] and a.box[3] <= b.box[3]
        return held and (area(a) < area(b) or (area(a) == area(b) and order[id(b)] < order[id(a)]))

    owner = {}
    for c in contours:
        holders = [d for d in contours if inside(c, d)]
        if holders:
            owner[id(c)] = min(holders, key=lambda d: (d.box[2] - d.box[0]) * (d.box[3] - d.box[1]))

    def depth(c: Contour) -> int:
        n = 0
        while id(c) in owner:
            c, n = owner[id(c)], n + 1
        return n

    def root(c: Contour) -> Contour:
        # A counter (odd depth) goes with the outline holding it; an outline, however deep, is its own.
        return owner[id(c)] if depth(c) % 2 else c

    groups: dict[int, list[Contour]] = {}
    for c in contours:
        groups.setdefault(id(root(c)), []).append(c)
    return list(groups.values())


def _signed_area(points: np.ndarray) -> float:
    x, y = points[:, 0], points[:, 1]
    return float(np.dot(x, np.roll(y, -1)) - np.dot(np.roll(x, -1), y)) / 2


def _span(unit: list[Contour], axis: int) -> tuple[float, float]:
    return min(c.box[axis] for c in unit), max(c.box[axis + 2] for c in unit)


#: A cut may pass through an outline that lies at least this share on one side of it, which goes with
#: that side: a stroke reaching under its neighbour, as 正's last stroke rises under 攵 in 政.
SIDED = 0.8


def split(part: Part, axis: int, pieces: int) -> list[Part] | None:
    """`part` cut into `pieces` along `axis` (x 0, y 1), in reading order: left to right, top to bottom.

    The cuts are where the fewest outlines cross them, and those least; an outline a cut passes
    through goes with the side that holds at least `SIDED` of it. A cut through the middle of an
    outline gives None, as does an empty piece.
    """
    best = min(_linear_partitions(part, axis, pieces), key=lambda candidate: candidate[:2], default=None)
    return None if best is None else best[2]


def _linear_partitions(part: Part, axis: int, pieces: int) -> Iterator[tuple[tuple[int, float], tuple[float, ...], list[Part]]]:
    """Nonempty partitions respecting counter ownership and the SIDED crossing limit."""
    units = _units(part.contours)
    if len(units) < pieces:
        return
    spans = [_span(u, axis) for u in units]
    centres = sorted({(a + b) / 2 for a, b in spans})

    def cost(cut: float) -> tuple[int, float]:
        through = [(cut - a) / max(b - a, 1) for a, b in spans if a < cut < b]
        return sum(1 for share in through if 1 - SIDED < share < SIDED), sum(min(s, 1 - s) for s in through)

    def placed(low: float, high: float) -> float:
        """The midpoint of two neighbouring centres; in a kindred fallback's glyph, where the midpoint
        passes through an outline, the place between them that crosses fewest: every cut there
        parts the units alike (火's right dot in Plangothic's 𰟵, ⿰火默, lies 79.7% left of the
        midpoint, and wholly enough left of a cut 4 units over). The style's own fonts keep the
        midpoint: their hosts were chosen and their layout learned with it, and a cut beside it can
        give a joined dot away (魚's in Kureedo's 鰖)."""
        middle = (low + high) / 2
        if not part.contours[0].kindred:
            return middle
        # The crossings change only where a cut meets an outline's `SIDED` marks: one cut inside each
        # stretch between them stands for the stretch, clear of the marks' rounding.
        marks = sorted({low, high} | {x for a, b in spans for share in (1 - SIDED, SIDED)
                                      if low < (x := a + share * max(b - a, 1)) < high})
        inside = [(marks[k] + marks[k + 1]) / 2 for k in range(len(marks) - 1)]
        return min([middle, *inside], key=lambda x: (cost(x)[0], x != middle, cost(x)[1], abs(x - middle)))

    cuts = [placed(centres[k], centres[k + 1]) for k in range(len(centres) - 1)]

    def total(chosen: tuple[float, ...]) -> tuple[int, float]:
        costs = [cost(c) for c in chosen]
        return sum(c[0] for c in costs), sum(c[1] for c in costs)

    for chosen in combinations(cuts, pieces - 1):
        crossing = total(chosen)
        if crossing[0]:
            continue
        bounds = [-math.inf, *chosen, math.inf]
        groups: list[list[Contour]] = [[] for _ in range(pieces)]
        for unit, (a, b) in zip(units, spans):
            centre = (a + b) / 2
            groups[next(i for i in range(pieces) if bounds[i] <= centre < bounds[i + 1])].extend(unit)
        if any(not g for g in groups):
            continue
        parts = [Part(g) for g in groups]
        yield crossing, chosen, parts[::-1] if axis == 1 else parts


def cover_stack_pieces(part: Part) -> list[Part] | None:
    """A ``⿳`` with a cover in the middle, cut by region: the widest thin stroke near mid-height is
    the cover; the cut is at its lowest y, and every unit reaching below that goes with the part
    under it; the rest is the part above. None when no such stroke separates the bands."""
    units = _units(part.contours)
    if len(units) < 3:
        return None
    x0, y0, x1, y1 = part.box
    width, height = x1 - x0, y1 - y0
    eligible = [i for i, unit in enumerate(units)
                if _span(unit, 0)[1] - _span(unit, 0)[0] >= 0.55 * width
                and _span(unit, 1)[1] - _span(unit, 1)[0] <= 0.3 * height
                and 0.3 * height <= (_span(unit, 1)[0] + _span(unit, 1)[1]) / 2 - y0 <= 0.7 * height]
    if not eligible:
        return None
    mid = max(eligible, key=lambda i: _span(units[i], 0)[1] - _span(units[i], 0)[0])
    bottom_y = _span(units[mid], 1)[0]
    bottom = [i for i in range(len(units)) if i != mid and _span(units[i], 1)[0] < bottom_y]
    top = [i for i in range(len(units)) if i != mid and i not in bottom]
    if not top or not bottom:
        return None
    return [Part([ct for i in top for ct in units[i]]),
            Part(list(units[mid])),
            Part([ct for i in bottom for ct in units[i]])]


def enclosures(part: Part, op: str) -> list[tuple[Part, Part]]:
    """The ways `part` may be cut into an enclosing and an enclosed operand under `op`: its outlines
    ranked by how far inside the closed sides they lie, the innermost k taken as the enclosed one."""
    units = _units(part.contours)
    X0, Y0, X1, Y1 = part.box

    def depth(unit: list[Contour]) -> float:
        (x0, x1), (y0, y1) = _span(unit, 0), _span(unit, 1)
        far = {"L": x0 - X0, "R": X1 - x1, "B": y0 - Y0, "T": Y1 - y1}
        return min(far[side] for side in ENCLOSE[op])

    ranked = sorted(units, key=depth, reverse=True)
    cuts = [(Part([c for u in ranked[k:] for c in u]), Part([c for u in ranked[:k] for c in u]))
            for k in range(1, len(ranked))]
    if op == "⿺":
        # In lower-left enclosures with a tall left body and a low sweep (風, 鬼, 走), low inner
        # strokes sit closer to Y0 than the outer's upper-left body, so `min(L, B)` mixes them.
        # Keep bottom-sweeping units in outer and rank remaining units right-to-left by x-centre.
        w, h = X1 - X0, Y1 - Y0
        sweeps, others = [], []
        for u in units:
            (ux0, ux1), (uy0, _) = _span(u, 0), _span(u, 1)
            if ux1 - ux0 > 0.45 * w and uy0 < Y0 + 0.30 * h and ux1 > X0 + 0.65 * w:
                sweeps.append(u)
            else:
                others.append(u)
        if sweeps and len(others) >= 2:
            by_x = sorted(others, key=lambda u: (_span(u, 0)[0] + _span(u, 0)[1]) / 2, reverse=True)
            seen = {frozenset(id(c) for c in inn.contours) for _, inn in cuts}
            for k in range(1, len(by_x)):
                inn_cs = [c for u in by_x[:k] for c in u]
                key_set = frozenset(id(c) for c in inn_cs)
                if key_set in seen:
                    continue
                seen.add(key_set)
                cuts.append((Part([c for u in sweeps + by_x[k:] for c in u]), Part(inn_cs)))
    return cuts


def side_enclosures(part: Part, op: str) -> list[tuple[Part, Part]]:
    """More ways to cut `part` under an `op` closed on two or three sides: its outlines ranked by
    how far they lie from one closed side alone. A part held from several sides may lie far from
    one and near another: 甲 hangs under 猒 in 厴 (⿸厭甲) with its 冂 nearer the left edge than ⺝
    is to the top, so depth from the nearest side (`enclosures`) never takes 甲 whole. ⿺ has its
    own further cuts there."""
    sides = ENCLOSE[op]
    if op == "⿺" or not 1 < len(sides) < 4:
        return []
    units = _units(part.contours)
    X0, Y0, X1, Y1 = part.box

    def far(unit: list[Contour], side: str) -> float:
        (x0, x1), (y0, y1) = _span(unit, 0), _span(unit, 1)
        return {"L": x0 - X0, "R": X1 - x1, "B": y0 - Y0, "T": Y1 - y1}[side]

    seen = {frozenset(id(c) for c in inner.contours) for _, inner in enclosures(part, op)}
    cuts = []
    for side in sides:
        ranked = sorted(units, key=lambda u: far(u, side), reverse=True)
        for k in range(1, len(ranked)):
            inner = [c for u in ranked[:k] for c in u]
            held = frozenset(id(c) for c in inner)
            if held not in seen:
                seen.add(held)
                cuts.append((Part([c for u in ranked[k:] for c in u]), Part(inner)))
    return cuts


# The ideographs that are one stroke, beside the CJK Strokes block (㇒, ㇇).
STROKE_IDEOGRAPHS = frozenset("一丨丶丿乙亅乚𠃌𠃍𠃊𠄌乛𠃎」")
VERTICAL_STROKES = frozenset("丨亅丿㇑㇚㇒㇓")
HORIZONTAL_STROKES = frozenset("一㇐㇀")
CORNER_STROKES = frozenset("𠃊𠃎」㇄㇗")
DOT_STROKES = frozenset("丶㇔")
FALLING_STROKES = frozenset("丿㇒㇓")


def _is_stroke(node: Node) -> bool:
    """Whether an operand is a single stroke."""
    return isinstance(node, str) and (0x31C0 <= ord(node[0]) <= 0x31EF or node in STROKE_IDEOGRAPHS)


def _selected_strokes(count: int, order: tuple[int | None, ...]) -> list[int]:
    """Original positions of successive one-based cuts. None means the last
    remaining match. A missing position invalidates the combined cut."""
    available = list(range(count))
    selected = []
    for number in order:
        number = len(available) if number is None else number
        if not 1 <= number <= len(available):
            return []
        selected.append(available.pop(number - 1))
    return selected


def _unwrap_variant(node: Node) -> Node:
    """Strip leading `〾` variant marks from `node`."""
    while isinstance(node, tuple) and len(node) == 2 and node[0] == VARIANT:
        node = node[1]
    return node


def _aligned_strokes(node: Node, axis: int) -> bool:
    """A stroke or a row of strokes aligned along the same axis, including variant marks."""
    node = _unwrap_variant(node)
    return (_is_stroke(node) or isinstance(node, tuple) and AXIS.get(node[0]) == axis
            and all(_aligned_strokes(child, axis) for child in node[1:]))


def _can_fill_stroke(node: Node, box: Box) -> bool:
    """Whether `node` may stretch to fill a narrow-row cell `box`: vertical strokes fill tall
    columns and horizontal strokes fill wide bands, while dots and corner/bent strokes keep their
    own proportions."""
    node = _unwrap_variant(node)
    if not _is_stroke(node):
        return True
    bw, bh = box[2] - box[0], box[3] - box[1]
    if node in VERTICAL_STROKES:
        return bh >= bw
    if node in HORIZONTAL_STROKES:
        return bw >= bh
    return False


#: The strokes that slant.
SLANTING = frozenset("丿㇒丶乀㇏")


def _crossing_strokes(node: Node) -> bool:
    """Whether a sequence is bare strokes drawn across each other (𠂇, 乂)."""
    return isinstance(node, tuple) and node[0] == OVERLAY and all(_is_stroke(_unwrap_variant(c)) for c in node[1:])


def _names_stroke(node: Node) -> bool:
    """Whether a sequence names a CJK Strokes character (㇇) among its operands."""
    if isinstance(node, str):
        return 0x31C0 <= ord(node[0]) <= 0x31EF
    return any(_names_stroke(n) for n in node[1:])


#: Least characters holding an enclosing part whose enclosed parts tell its room (`_enclosed_room`).
ROOM_HOSTS = 3


def _moved_into(box: Box, room: Box) -> Box:
    """`box` moved the least way that brings it inside `room`, shrunk about its centre in its own
    proportions first where it is wider or taller than the room."""
    width, height = box[2] - box[0], box[3] - box[1]
    scale = min(1.0, (room[2] - room[0]) / max(width, 1e-9), (room[3] - room[1]) / max(height, 1e-9))
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    width, height = width * scale, height * scale
    x0 = min(max(cx - width / 2, room[0]), room[2] - width)
    y0 = min(max(cy - height / 2, room[1]), room[3] - height)
    return (x0, y0, x0 + width, y0 + height)


#: The least extent a part's scale is measured over: a lone stroke's width says little of its scale.
EVEN_LEAST = 60.0


def _evenness(parts: list[Placed]) -> float:
    """How evenly a drawing scales its parts: the least scale any part takes along x or y over the
    greatest, 1 where every part keeps the proportions and the relative size its source drew."""
    scales = [(p.target[k + 2] - p.target[k]) / (p.source[k + 2] - p.source[k])
              for p in parts if not p.cut for k in (0, 1) if p.source[k + 2] - p.source[k] >= EVEN_LEAST]
    return min(scales) / max(scales) if scales and min(scales) > 0 else 0.0


def mapped(box: Box, frame: Box, region: Box) -> Box:
    """`box`, drawn within `frame`, carried into `region` in proportion."""
    sx = (region[2] - region[0]) / max(frame[2] - frame[0], 1)
    sy = (region[3] - region[1]) / max(frame[3] - frame[1], 1)
    return (region[0] + (box[0] - frame[0]) * sx, region[1] + (box[1] - frame[1]) * sy,
            region[0] + (box[2] - frame[0]) * sx, region[1] + (box[3] - frame[1]) * sy)


# ------------------------------------------------------------------ composing
#: The positions an operand takes, by operator: left, centre, right; top, middle, bottom.
SLOTS = {"⿰": "LR", "⿲": "LCR", "⿱": "TB", "⿳": "TMB"}
#: The share of a component's own outline points under which a cut with fewer outlines is a scrap of it.
#: Sound cuts of 77 common components keep 0.36 or more in all six faces; the scraps keep 0.32 or less.
FRAGMENT = 1 / 3
#: The table's position names for a radical's positional form.
FORM_POSITION = {"left": "L", "right": "R", "top": "T", "bottom": "B"}
#: A piece's stroke count must be at least this share of its operand's most common count in that
#: place (馬 on the left has 10 strokes in most hosts and 9 in many; 其 never 5), over the first
#: `STROKE_HOSTS` hosts, once `STROKE_EVIDENCE` of them have been cut.
STROKE_SHARE = 0.25
STROKE_HOSTS = 60
#: A cut piece scaled to a `TYPICAL_SIZE` square against its fellows': the hosts looked at, how many
#: are enough to compare with, and the share of its ink it may have where a fellow has none, or of
#: the fellow's it may lack, to agree with it (𠟻's 貝 cut as 目, 噟's 口 as two bars, agreeing with
#: none). A piece agreeing with a third of them, and at least `TYPICAL_AGREE`, passes, so that a form
#: several hosts share (辶 with one dot or two) stands. Fewer hosts are measured against the operand's
#: own glyph, which stands alone: ink it lacks is as strictly kept to, what it has more loosely.
TYPICAL_SIZE = 32
TYPICAL_HOSTS = 24
TYPICAL_FEW = 4
TYPICAL_EXTRA, TYPICAL_MISSING = 0.10, 0.10
TYPICAL_AGREE = 2
TYPICAL_GLYPH = 0.2
TYPICAL_SHARE = 1 / 3
#: As many frames are taken from what hosts leave (`_left_frames`), and no more than `FRAMES_READ`
#: hosts are read for them, found among the first `FRAMES_TRIED` listed, since each try cuts a host.
FRAMES_ENOUGH, FRAMES_READ, FRAMES_TRIED = 3, 8, 80
#: A frame left by a host opens far enough where this share of the held part's box lies in its opening.
FRAME_OPEN = 0.6
#: A cut of 儿 is read from the width of its right stroke's foot, as a share of the region's ink.
ER_SIZE = 40
ER_RASTER = 64
ER_TOP = 0.18
ER_FOOT = 0.18
#: How much wider 儿's foot must be than 八's in a face before a cut is read by it.
ER_GAP = 0.08
XIAO_GAP = 0.06
STROKE_EVIDENCE = 4
#: How much an instance taken whole is ranked down per e-fold its area must grow.
GROWN = 1.0
#: How much an instance taken whole is ranked down per e-fold its proportions must change.
STRETCHED = 4.0
#: The least share of its operand's own outlines a cut piece keeps (strokes merge when written
#: together, never down to a fraction).
KEPT = 0.5
#: How many outlines a piece the variable font draws may have beyond those it draws its operand with
#: (`_own_outlines`), each stroke an outline of its own: one or two more is a stroke drawn in two (豊
#: in 鄷), more took strokes from a neighbour (𭃌 cut from 𪘂 with 止 of 歯).
EXTRA_OUTLINES = 2
#: For a half-enclosure's enclosed part, the place whose hosts write it the same way, how many
#: of them are looked at, and what a host from there costs against one from the place itself.
KIN_PLACES = {"⿺1": "R", "⿸1": "R"}
KIN_HOSTS = 24
KIN_COST = 0.5
#: For a part on one side that only characters a fallback font draws hold there, the facing side
#: whose hosts the variable font draws in its own design (半 left of 刂 in 判, held there only by
#: Plangothic's Chinese 半, whose stem bends; this font's 伴 and 畔 hold it on the right).
FACING_PLACES = {"L": "R", "R": "L", "T": "B", "B": "T"}
PLACE_AXIS = {"L": 0, "C": 0, "R": 0, "T": 1, "M": 1, "B": 1}
#: Max ratio of stroke thickness to stroke length along a place's axis for parallel-stroke glyphs.
ACROSS_THICK = 0.3
#: How much a host a fallback font draws is ranked down: its strokes are merged into fewer outlines
#: and drawn to another design (令 in 𧰾, whose foot is not this font's 卩).
FOREIGN_COST = 0.5
# A host whose neighbours hold none of this part's neighbours' components pays this much more than
# one whose neighbours hold them all (⿳士冖一 beside the 王 of 瑴, for the 王 under ⿱士冖 in 㲄).
# A tie-breaker: 0.1 picks 㲄's donors and leaves the 75 crown drawings it was measured on unchanged.
NEIGHBOUR_UNLIKE = 0.1
#: How much a host with no Japanese sequence is ranked down: it may write a part in a form Japan does
#: not (奐 in 㬇, 免 in 睌, a stroke short of 喚's and 勉's).
UNJAPANESE_COST = 0.5
#: Places whose parts take positional forms, so an instance there does not stand for the part elsewhere.
SIDED_PLACES = frozenset({"L", "T"})
#: Frames round the upper right whose sweep runs down past the part they hold, so that part's last
#: horizontal stroke rises as it does on the left (工 in 式, ⿱口䒑 in 鐡): a positional form.
HALBERD_ENCLOSURES = frozenset({"戈", "弋", "𢦏", "𢦒", "戉", "戊", "戌", "戋", "㦮", "㦰", "或"})
#: Places round another part whose parts take a combining form unlike the one they stand alone in:
#: round the lower left a sweep runs out under the other part (走 under 召 in 超, 瓦 under 十 in 瓧).
#: Above or round the upper left the form is kept (厂 in 原, 疒 in 病).
COMBINING_PLACES = frozenset({"⿺0"})
#: Places where a character wraps round another part and takes an enclosing form (戊 round 臣 in
#: 蒧, 戸 over 羽 in 扇): like a positional form, an instance there stands for it only when no
#: other place yields one.
ENCLOSING_PLACES = frozenset(op + "0" for op in ENCLOSE) - COMBINING_PLACES
#: Operands drawn across each other.
OVERLAY = "⿻"
#: 〾 marks a variant of its operand, which is drawn as it is.
VARIANT = "〾"
#: ㇯ draws its second operand where it lies in the first, as a cut taken out of it.
SUBTRACT = "㇯"
#: Least likeness of a piece whose operand is overlaid: its sketch, the operands' own glyphs laid
#: over each other, is far from a designed shape (⿻干二 cut from 拜 scores 0.41).
LIKENESS_OVERLAID = 0.35
#: The least share of its region the opening of an overlay's first operand must take for that
#: operand to hold the other in it.
OPEN_ROOM = 0.15
#: Characters that are nothing but horizontal bars, by how many.
BAR_COUNTS = {"一": 1, "二": 2, "𠄠": 2, "三": 3}
#: Where bars cross a frame open below, from the top down, as shares of its height: 册 for one, 冄
#: for two. A frame open above (凵) has its own bar at the foot, and is crossed higher.
BAR_HEIGHTS = {1: (0.54,), 2: (0.68, 0.38), 3: (0.74, 0.52, 0.3)}
BAR_HEIGHTS_OPEN_ABOVE = {1: (0.56,), 2: (0.76, 0.44), 3: (0.82, 0.58, 0.34)}
#: Characters that are frames crossed by bars already: the frames, and how many bars.
BARRED_CHARACTERS = {"册": (["⺆", "⺆"], 1), "冊": (["𦉫"], 1), "冄": (["冂"], 2), "𠕁": (["𦉫"], 1)}
#: The characters a falling stroke stands on as a short tick, besides those written ⿴囗. 罒 has a crown
#: of its own (衆).
TICKED_FRAMES = frozenset("冂⺆𦉫冊冄𠕁囗")
#: Those whose own bar ends at the outer legs, above any bar laid across the frame (⿻𠕁一, 𠕋).
BAR_HELD = "𠕁"
#: The note that says the same of the first of two bars across 𦉫: it crosses the inner stems alone.
HELD_NOTE = "_xx_,"
#: Where the two inner stems of 𦉫 stand between the outer edges of its legs, their feet, as a share of the
#: frame's height, and how high the legs are read: over the sweep of ⺆.
INNER_STEMS, INNER_STEM_FOOT, LEGS_AT = (0.355, 0.655), 0.04, 0.75
#: How far two stems laid over 冄 (𨱸) rise above its frame, as a share of the height.
STEM_RISE = 0.13
#: Where four legs in a row stand (卌), as shares of the width, how high the bar crosses them, and how far
#: the inner two stop short of the outer ones at the head and the foot in the brush-drawn faces, as shares
#: of the height.
FOUR_LEGS, FOUR_LEGS_BAR = (0.2, 0.41, 0.62, 0.83), 0.46
INNER_HEAD, INNER_FOOT = 0.05, 0.09
#: How much of the space between the right inner stem and the leg beside it the leg's hook leaves clear.
HOOK_CLEAR = 0.2
#: How far a bar runs past the outer legs, as a share of the region's width.
BAR_REACH = 0.1
#: How far inside the frame a held bar starts and ends, as a share of a 丨's width.
HELD_INSET = 0.6
#: The same at the right, where a brush ends its bar in a raised knob.
HELD_INSET_RIGHT = 0.8
#: The frames whose bare bars run from leg to leg, and which bars: 三 in 冂 is the body of 具 and of the
#: 月 of 前, 二 and 三 in 𠀃 those of 且 and 直, 二 in 𠃌 the half of 羽, 二 between the stems of 艹 the head
#: of 甚. 二 in 冂 is 冃, whose bars stand free.
JOINED_BARS = {("⿵", "冂"): "三", ("⿵", "⺆"): "三", ("⿵", "𠔼"): "三", ("⿴", "𠀃"): "二三", ("⿹", "𠃌"): "二", ("⿵", "艹"): "二"}
#: The parts that start on the frame round them: 丁 on the sweep of 戊 (成), コ on the stem of 工 (巨).
TOUCHING = frozenset({("⿵", "戊", "丁"), ("⿷", "工", "コ"), ("⿸", "𠂇", "月")})
#: How far under the top of 𠂇 the 月 it holds begins, as in 有, and where its right side stands, in shares of 𠂇.
MOON_TOP, MOON_RIGHT = 0.4, 0.88
#: The most of the height that コ takes on the stem of 工.
HELD_KO = 0.5
#: The share of the height that stands over the bar of 艹 where it holds bars between its stems.
GRASS_HEADS = 0.2
#: The most a joined bar takes of the way from one bar to the next, which leaves the white between bars wider
#: than a bar, as the fonts draw 具 and 眞.
BAR_PITCH = 0.44
#: How far the open side of 𠃌 stays from the edge of its cell in a row (羽), as a share of a leg's width.
OPEN_SIDE = 0.8
#: The faces that end a bar in a triangle, which a bar running into a leg goes without.
TRIANGLE_ENDS = frozenset({"serif", "woodblock"})
#: The space between two frames in a row, as a share of a frame's width.
FRAME_GAP = 0.24
#: The least share of the region each cell of a divided opening takes.
CELL_ROOM = 0.06
#: How far a part may change its proportions to fill its cell.
CELL_STRETCH = 2.2
#: How far, as a share of the region's width, a stem's room may stop short of the stem and of the
#: part's outer edge: a T's (丅) reaches both, 廾's stops at a leg and 山's at an outer stem.
STEM_REACH = 0.12
#: The widest a bare stem (丨) is against its height.
STEM_ASPECT = 0.3
#: The corner enclosures, whose runs over one frame (⿸⿹丅ab) seat each operand in its own corner.
CORNERS = frozenset("⿸⿹⿺⿽")
#: The enclosures a run over one frame is made of.
ENCLOSURES = CORNERS | frozenset("⿴⿵⿶⿷⿼")
#: The least side of a corner's room, as a share of the frame's raster (`_ink_room`).
CORNER_SIDE = 0.14
#: The least height of a stem's room against the part's: 十 has 0.44 under its bar, 大 0.25 over its
#: arms, too little to hold anything.
STEM_ROOM = 0.3
#: How many times larger than the opposite opening that opening must be (山 0.17 against 0.01).
OPEN_ONE_SIDE = 4.0
#: Characters overlaying the same first operand looked at, and how many agree an overlaid layout.
OVERLAY_HOSTS = 24
#: The place an overlay's KanjiVG groups are listed under (`kanjivg_cuts.group_index`), by their
#: components, sorted and joined: the overlay drawn whole in another character.
OVERLAY_GROUPS = "⿻*"
#: The least share of the smaller operand's extent, along each axis, by which the two operands of
#: an overlay cross in a group that stands for it: at a half, the middle of the smaller lies inside
#: the other. Over the overlays the sequence table writes, the groups KanjiVG makes of their
#: components cross by under 0.3 (306, stacks and rows such as 呆 and 早) or by over 0.5 (809);
#: the 15 between are a bar or a dot resting on the other operand (丙, 兀, 主).
OVERLAY_CROSS = 0.5
TEACHERS_OVERLAY = 3
#: How many overlays of any operands are averaged when none share an operand.
OVERLAY_ANY = 60
#: Most a teacher's operand and the one it stands for may differ in ink, either way.
OVERLAY_INK = 2.0
#: The operator an overlay with no teacher is drawn as.
AXIS_STACK = "⿱"
#: The least share of its parts' outlines an instance of a sequence keeps (strokes may merge
#: when drawn whole, a part may not go missing).
INSTANCE_KEPT = 0.75
#: How many characters the variable font draws must hold a redrawn character whole, and how little
#: its composition may overlap the instance taken from them, for the instance to replace it.
HELD_OFTEN = 8
HELD_AGREE = 0.5
#: How many hosts after the first `Composer.rerank` tries for a ⿰ or ⿱ character's second part,
#: and its weights on (ranking score, agreement with the other drawings, rank, 1), both against
#: the first drawing: a linear fit of the overlap each drawing gains (`cache/fit_rerank.py`).
RERANK = 2
RERANK_WEIGHTS = (-0.0193, 0.3709, 0.004, 0.0014)
#: How many hosts of each place an instance of a sequence is looked for in.
INSTANCE_HOSTS = 12
#: An enclosed part's room stays this many stroke widths clear of the enclosing part's ink: drawn
#: parts come within half a stroke of it (枼 under the sweep of 尸 in 屟, 合 inside 匸 in 匼).
ROOM_MARGIN = 0.4
#: The parts that hold another at their lower right, also as the right half of a pair (广 of 𫩕).
CORNER_FRAMES = frozenset("厂广尸户戶戸疒麻厤厭产歹𠃜屵庚")
#: Spelled-out halves that have a named cut-bearing component even when not folded via a standalone glyph.
COMPOUND_HALVES = {"⿻丷夫": "龹", "⿻火二": "龹"}
#: The least white between a swept foot and the part it holds, in shares of the smaller side of the glyph
#: it belongs to, and the grid it is measured on.
SWEEP_CLEAR, SETTLE_SIZE = 0.032, 96
#: Share of an enclosed part's ink over the enclosing part's above which it is fitted clear of it.
COLLIDE = 0.03
#: How much of a part's ink may lie on the ⿸ frame round it before it is fitted into the opening.
OPEN_SEAT_TOUCH = 0.005
#: A stroke of a part drawn round the lower left of another sweeps under it when it reaches this
#: share of the part's width from its right edge and of its height from its foot (毛's last stroke).
SWEEP_REACH = (0.15, 0.25)
#: The least share of its width a swept part's other strokes keep, and the share of its width at the
#: sweep's end (the hook up) moved whole rather than drawn out.
SWEEP_PRESSED = 0.4
SWEEP_END = 0.12
#: The least share of its part's height a sweep rises by.
SWEEP_RISE = 0.3
#: The least share of its part's width a sweep runs along the foot, in its lowest fifth: 毛's 乚 runs
#: 0.62 of 毛, 九's 0.34; 瓜's last stroke falls to the right at 0.12 and does not sweep.
SWEEP_FOOT = 0.3
#: How far right of a sweep's left edge it turns along its foot, past its stem.
STEM_SPAN = 90.0
#: Enclosures whose enclosed part is kept clear of the enclosing ink: under a corner's sweep (君's 口
#: below 尹, ⿸) the part tucks against it by design.
CLEARED = frozenset("⿴⿵⿶⿷⿺")
#: Least gap two neighbouring parts keep where they face each other, side by side and stacked: the
#: median gap along their facing edges, as 95% of drawn characters keep it (measured on 800).
FACING = (72.0, 53.0)
#: Least gap two neighbouring parts keep at their closest strokes, side by side and stacked, where
#: a style measures none of its own (`Style.facing_least`).
FACING_LEAST = (12.0, 12.0)
#: Most of its length a part gives up to make room for its neighbour.
SQUEEZE = 0.15
#: The least share of an enclosing stack's width its upper part stands in, beside the part held.
STACK_COLUMN = 0.44
#: How far past the heavy master a part squeezed into a narrow box may grow: its stems keep the
#: width the character's density calls for even when the box is a fraction of its own.
WEIGHT_GROWTH = 3.0
#: The smallest scale `Style.part_stems` is fitted on (`calibrate-parts`): a part drawn smaller
#: still is weighted as one at this scale, and thins with it.
PART_SCALE_LEAST = 0.2
#: Fallback allocation for unreadable nested linear compounds: ink exponent, projected-crossing
#: exponent, middle-operand multiplier, and inter-box gap as a fraction of the available axis.
#: Negative gaps allow bounding boxes to overlap; `_space` checks their facing outlines afterwards.
#: Reference sketches and non-linear operands retain the ink-only allocation.
SHARES = {("⿰", 2): (0.5, 0.2, 1.0, -0.034), ("⿱", 2): (0.3, 0.5, 1.0, -0.015),
          ("⿲", 3): (0.5, 0.2, 0.85, -0.009), ("⿳", 3): (0.5, 0.4, 0.75, -0.006)}
#: The ink-only shares, used wherever the operands can be read and at the top of a drawing: fitted
#: on the drawn characters of each operator that cut cleanly (56 ⿳, 72 ⿲), a stacked middle part
#: compressed and a centre column not.
SHARES_OLD = {("⿳", 3): (0.85, 0.75), ("⿲", 3): (0.5, 0.95)}
#: The size of the raster a glyph's strokes are counted on (`crossings`).
CROSSING_SIZE = 64
#: The share of its width a positional form gives up at a time in the box of the base it stands
#: for (`_no_more_crossing`), and the raster its crossings are counted on.
FORM_NARROW = 0.05
FORM_SIZE = 128
#: The least cells of that raster 木 or 朩 at the foot of a stack keeps clear of the legs above it, and the
#: cells asked for first in a variable face, whose strokes are still thin when they are laid out.
FORM_CLEAR, FORM_CLEAR_THIN = 3, 5
#: The parts whose bar meets those legs, and the share of their width, about the middle, where a touch is
#: the stem's and no narrowing clears it.
BARRED_FEET = ("木", "朩")
LEGLESS = 0.4
#: Fewest characters the learned layout saw writing a positional form in a place for it to lay
#: that form out there itself; below it, the form stands where its base does (`_form_sibling`).
FORM_LEARNED = 3
#: Choosing a part for a box in the em: font units of mean edge distance that count as one unit of
#: mismatch, and the mismatch a part drawn inside a nested node counts as, its em place unknown.
PLACED_UNITS = 40.0
PLACED_NESTED = 0.5
#: For a transplant: how many hosts each operand is looked for in, how many cut cleanly are weighed,
#: and how far, in font units, a pair of neighbours may stand from the gap their own hosts keep
#: (ink-ratio mismatch of their siblings counted at 40 units per unit of log ratio).
TRANSPLANT_HOSTS = 80
TRANSPLANT_CANDIDATES = 20
TRANSPLANT_TOLERANCE = 40.0
#: Least number of Japanese characters that must write a positional form in a place for it to be used there.
JAPANESE_USE = 3
#: Most an operand may differ from the teacher's, in ink or in proportions, for the teacher's layout to hold.
UNLIKE = 2.0
#: Most an enclosed part's or a whole glyph's proportions may change on the way into its box.
STRETCH = 1.6
#: The same in a row of three, whose parts a designer flattens or narrows much further (大 in 器):
#: on the 19 drawn ⿳ and ⿲ characters that place a whole glyph, 0.392 at `STRETCH`, 0.513 at 4.
#: Two operands gain nothing from it (⿱ 0.640 → 0.639, ⿰ 0.652 → 0.654 on 382).
ROW_STRETCH = 4.0
#: The share of a narrow row's cell the parts of a character drawn from its description cover, under
#: which the character's glyph fills the cell instead (`_fill_cell`).
CELL_FILLED = 0.85


def slot(op: str, index: int) -> str:
    """An operand's position: L C R T M B for the aligned operators, the operator and index for the rest."""
    return SLOTS[op][index] if op in SLOTS else f"{op}{index}"


def positional_forms() -> dict[str, list[tuple[str, str | None]]]:
    """character → its radical variants and where each stands, None where the table names no place:
    水 → [(氵, L), (氺, B)], 玉 → [(王, None), (𤣩, L)]."""
    out: dict[str, list[tuple[str, str | None]]] = {}
    for form, char, source, detail in read_rows("han-component-forms.tsv"):
        if source == "cjkvi-variants":
            out.setdefault(char, []).append((form, FORM_POSITION.get(detail.rsplit(" ", 1)[-1])))
    return out


@lru_cache(maxsize=1)
def radical_places() -> dict[str, list[tuple[str, str]]]:
    """form → (base, place) for each radical variant the table places, in its order, the
    simplified ones (纟 for 糸) left out: 朩 → [(木, B)]. `js/src/positional-forms.json` holds the
    same rows."""
    out: dict[str, list[tuple[str, str]]] = {}
    for form, char, source, detail in read_rows("han-component-forms.tsv"):
        kind, _, where = detail.partition(" ")
        if source == "cjkvi-variants" and kind == "radical-variant" and where in FORM_POSITION:
            out.setdefault(form, []).append((char, FORM_POSITION[where]))
    return out


def _leaves(node: Node) -> list[str]:
    """The leaves of a tree in reading order."""
    if isinstance(node, tuple):
        return [leaf for child in node[1:] for leaf in _leaves(child)]
    return [node]


def _shared(want: list[str], have: list[str]) -> float:
    """The share of `want`'s components that `have` also holds, each counted once."""
    left = list(have)
    n = 0
    for ch in want:
        if ch in left:
            left.remove(ch)
            n += 1
    return n / len(want)


def fitted(source: Box, target: Box, stretch: float = 0.0) -> Box:
    """`target` narrowed about its centre so that a part from `source` changes its proportions by
    at most `stretch` (`STRETCH` unless given)."""
    stretch = stretch or STRETCH
    sx = (target[2] - target[0]) / max(source[2] - source[0], 1)
    sy = (target[3] - target[1]) / max(source[3] - source[1], 1)
    x0, y0, x1, y1 = target
    if sx > sy * stretch:
        half = sy * stretch * (source[2] - source[0]) / 2
        middle = (x0 + x1) / 2
        x0, x1 = middle - half, middle + half
    elif sy > sx * stretch:
        half = sx * stretch * (source[3] - source[1]) / 2
        middle = (y0 + y1) / 2
        y0, y1 = middle - half, middle + half
    return x0, y0, x1, y1


@dataclass
class Placed:
    """A part drawn into `target` from `source`, thickened by `weight`: the share of the way to
    the heavy master its points move, along x and along y. `native` is the density of the glyph the part
    was drawn in, which set its strokes' width."""

    part: Part
    source: Box
    target: Box
    weight: tuple[float, float] = (0.0, 0.0)
    native: float = 0.0
    #: Where the part comes from: "teacher 謌", "host 何" or "glyph 王".
    origin: str = ""
    #: Whether the part is taken out of the ink it lies on (㇯) instead of being drawn.
    cut: bool = False
    #: Whether the part keeps the size and weight it was placed at, whatever the character's density.
    fixed: bool = False
    #: The box of the whole glyph a stroke is weighted as part of, where its own is too narrow to weight.
    balance_box: Box | None = None
    #: Half the width and height of that box as it stood before ⿿ turned the part by an angle.
    balance_half: tuple[float, float] | None = None
    #: A host chain cut's stretchable spans and hook run, fitted to `target` once layout has settled
    #: it (`fit_nested_host_chains`).
    spans: tuple | None = None
    #: The stroke width it is brought to, as a share of what a part of its size is drawn with.
    lighter: float = 1.0

    @property
    def scale(self) -> tuple[float, float]:
        return ((self.target[2] - self.target[0]) / max(self.source[2] - self.source[0], 1),
                (self.target[3] - self.target[1]) / max(self.source[3] - self.source[1], 1))

    def contours(self) -> list[np.ndarray]:
        scale = np.array(self.scale)
        centre = np.array([(self.source[0] + self.source[2]) / 2, (self.source[1] + self.source[3]) / 2])
        goal = np.array([(self.target[0] + self.target[2]) / 2, (self.target[1] + self.target[3]) / 2])
        weight = np.array(self.weight)
        return [(c.light + (c.heavy - c.light) * weight - centre) * scale + goal for c in self.part.contours]


def _paths(tree: Node, wanted: str, at: tuple[int, ...] = ()) -> list[tuple[int, ...]]:
    """The path to each node under `tree` written as `wanted`, in reading order."""
    if isinstance(tree, str):
        return []
    out = []
    for step, child in enumerate(tree[1:]):
        if key(child) == wanted:
            out.append((*at, step))
        else:
            out.extend(_paths(child, wanted, (*at, step)))
    return out


def _share(box: Box, frame: Box) -> Box:
    """`box` as shares of `frame`: (0, 0, 1, 1) fills it."""
    w, h = max(frame[2] - frame[0], 1), max(frame[3] - frame[1], 1)
    return ((box[0] - frame[0]) / w, (box[1] - frame[1]) / h, (box[2] - frame[0]) / w, (box[3] - frame[1]) / h)


@dataclass
class Host:
    """A node of a drawn character cut into its operands: the character, the pieces, the box of the
    node's ink, and the mean gap between the pieces. A teacher also carries `layout`, each
    operand's box as shares of the node's, agreed among the closest teachers."""

    char: str
    pieces: list[Part]
    frame: Box
    gap: float
    layout: list[Box] | None = None
    #: Whether the node is the whole character, so its pieces stand where the designer put them in the em.
    whole: bool = False
    #: Operator of the host node (`⿰`, `⿺`, ...), when known.
    op: str = ""
    #: The part the host holds, where the piece is what it leaves without it (`_left_frames`).
    left: str = ""


class _FittedEnclosure(list[Placed]):
    """Root hosted enclosure with a feasible bare-inner fit before balancing or guidance."""


class _Exclusion(set):
    """Excluded characters that note, for each cache entry being computed, every character asked
    about; iterating or sizing the set notes None, a dependence on all of it."""

    def __init__(self, items=(), frames: list[set] | None = None):
        super().__init__(items)
        self.frames = frames if frames is not None else []

    def _note(self, item) -> None:
        if self.frames:
            self.frames[-1].add(item)

    def __contains__(self, item) -> bool:
        self._note(item)
        return set.__contains__(self, item)

    def __iter__(self):
        self._note(None)
        return set.__iter__(self)

    def __len__(self) -> int:
        self._note(None)
        return set.__len__(self)

    def __bool__(self) -> bool:
        self._note(None)
        return set.__len__(self) > 0

    def __and__(self, other):
        self._note(None)
        return set(set.__iter__(self)) & other

    __rand__ = __and__


#: The description operators: nearly every sequence names one, so none helps find an operand's hosts.
_OPERATORS = frozenset(BINARY | TERNARY | UNARY)


def _barred_body(children: Sequence[Node]) -> int | None:
    """Where a stack writes 三 in 冂 with a 一 right under it (the body of 具), or None."""
    return next((i for i, child in enumerate(children[:-1]) if isinstance(child, tuple) and not isinstance(child, Noted)
                 and child == ("⿵", "冂", "三") and children[i + 1] == "一"), None)


def _parsed(sequence: str) -> Node | None:
    """A sequence's tree (`parse`), or None for a malformed one."""
    try:
        return parse(sequence)
    except ValueError:
        return None


def _held(char: str, tree: tuple, node: Node, path: tuple, wanted: Node, written: str, names: dict, found: dict) -> None:
    """`Composer._indexed`'s walk for one operand: `found[place]` gains an entry for each laid-out
    node under `node` that holds `wanted` there, or a component named `written` that `names`
    records as written out."""
    if not isinstance(node, tuple) or (node[0] not in AXIS and node[0] not in ENCLOSE and node[0] != OVERLAY):
        return
    for i, child in enumerate(node[1:]):
        if child == wanted or (names and names.get(id(child)) == written):
            found.setdefault(slot(node[0], i), []).append((char, tree, path, i))
        _held(char, tree, child, path + (i,), wanted, written, names, found)


def _laid_out(char: str, tree: tuple, node: Node, path: tuple, op: str, found: list) -> None:
    """`Composer._indexed`'s walk for one operator: `found` gains each node of `op` under `node`."""
    if not isinstance(node, tuple) or (node[0] not in AXIS and node[0] not in ENCLOSE and node[0] != OVERLAY):
        return
    if node[0] == op:
        found.append((char, tree, path))
    for i, child in enumerate(node[1:]):
        _laid_out(char, tree, child, path + (i,), op, found)


class _Read(Mapping):
    """A mapping whose values are found when asked for: `find` answers one key with a list, empty
    for a key it does not hold, and `every` gives the mapping whole, for whatever reads all of it."""

    def __init__(self, find: Callable[[object], list], every: Callable[[], dict]):
        self.find, self.every = find, every

    def __getitem__(self, name) -> list:
        found = self.find(name)
        if not found:
            raise KeyError(name)
        return found

    def __iter__(self):
        return iter(self.every())

    def __len__(self) -> int:
        return len(self.every())


class _Usage(dict):
    """(place, operand) → how many of its hosts have a Japanese sequence, counted when first asked."""

    def __init__(self, hosts: Mapping, japanese: set[str]):
        self.hosts, self.japanese = hosts, japanese

    def __missing__(self, place: tuple[str, str]) -> int:
        self[place] = sum(1 for char, *_ in self.hosts.get(place, ()) if char in self.japanese)
        return self[place]


class Hosts(Mapping):
    """(place, operand) → the drawn characters holding that operand there, as `Composer._indexed`
    lists them, found one operand at a time.

    A drawing asks about a few dozen of the tens of thousands of operands the characters hold. An
    operand's hosts are read from the characters whose sequences name its rarest component; where
    fewer than `EXPAND_FEW` of them write it out, also from those that hold it inside a component:
    the characters naming a character that names that component, `EXPAND_DEPTH` components down.
    Whatever reads every operand indexes every sequence at once instead (`whole`), as do searches
    once they have read `SEARCHED` times as many characters as there are sequences.
    """

    def __init__(self, composer: Composer, drawn: Callable[[str], bool]):
        self.composer, self.drawn = composer, drawn
        self._whole: tuple[dict, dict] | None = None
        #: operand → place → entries: where characters write the operand out, and where they hold
        #: it inside a component written out.
        self._written: dict[str, dict[str, list]] = {}
        self._inside: dict[str, dict[str, list]] = {}
        self._entries: dict[tuple[str, str], list] = {}
        self._nodes: dict[str, list] = {}
        self._by_operand: dict[str, list[tuple[str, str]]] | None = None
        #: How many characters the searches have read.
        self._read = 0

    @property
    def whole(self) -> tuple[dict, dict]:
        """Every operand's hosts and every operator's nodes, indexed at once (`Composer._indexed`)."""
        if self._whole is None:
            self._whole = self.composer._indexed(self.drawn)
        return self._whole

    @cached_property
    def templates(self) -> Mapping[str, list]:
        """operator → the drawn characters with a node of it, each with its tree and the path to the node."""
        return _Read(self.nodes, lambda: self.whole[1])

    @cached_property
    def by_operand(self) -> Mapping[str, list[tuple[str, str]]]:
        """operand → the (place, operand) keys it is held under, in the order of the keys."""
        return _Read(self.places, self._every_place)

    @cached_property
    def _naming(self) -> tuple[dict[str, list[str]], dict[str, int]]:
        """component → the characters whose sequences name it, drawn or not, in the order of the
        sequences; and each character's position in that order."""
        naming: dict[str, list[str]] = {}
        order: dict[str, int] = {}
        for char, sequence in self.composer.sequences.items():
            order[char] = len(order)
            for component in set(sequence):
                if component not in _OPERATORS:
                    naming.setdefault(component, []).append(char)
        return naming, order

    def _candidates(self, written: str) -> list[str]:
        """The characters whose sequences name the rarest component of `written`: every character
        that holds `written` is among them."""
        naming, _ = self._naming
        return min((naming.get(component, []) for component in written if component not in _OPERATORS), key=len, default=[])

    def _afford(self, characters: int) -> bool:
        """Count `characters` more read by a search; False once every sequence is indexed instead."""
        self._read += characters
        if self._read > SEARCHED * len(self.composer.sequences):
            _ = self.whole
        return self._whole is None

    def _writers(self, written: str) -> dict[str, list] | None:
        """place → the entries of the characters that write `written` out as an operand; None once
        every sequence is indexed instead."""
        if written not in self._written:
            sequences = self.composer.sequences
            # An operand's key is the stretch of the sequence it was read from.
            named = [char for char in self._candidates(written) if written in _drawn_sequence(char, sequences[char])]
            if not self._afford(len(named)):
                return None
            wanted, found = _parsed(written), {}
            for char in named if wanted is not None else ():
                if self.drawn(char):
                    tree = _parsed(_drawn_sequence(char, sequences[char]))
                    if tree is not None:
                        _held(char, tree, tree, (), wanted, written, {}, found)
            self._written[written] = found
        return self._written[written]

    def _holders(self, written: str) -> dict[str, list] | None:
        """place → the entries of the characters that hold `written` inside a component written out
        from its own sequence (`Composer._expanded`); None once every sequence is indexed instead."""
        if written not in self._inside:
            composer = self.composer
            _, order = self._naming
            # Such a character names a component written out, whose sequence names the operand's
            # rarest component or a component written out that does.
            reach = set(self._candidates(written))
            front = reach
            for _ in range(EXPAND_DEPTH):
                front = {char for component in front if composer._written_out(component) is not None
                         for char in self._candidates(component)} - reach
                reach |= front
            if not self._afford(len(reach)):
                return None
            wanted, found = _parsed(written), {}
            for char in sorted(reach, key=order.__getitem__) if wanted is not None else ():
                if self.drawn(char):
                    tree = _parsed(_drawn_sequence(char, composer.sequences[char]))
                    if tree is not None:
                        names: dict = {}
                        expanded = composer._expanded(tree, char, names, EXPAND_DEPTH)
                        if names:
                            _held(char, expanded, expanded, (), wanted, written, names, found)
            self._inside[written] = found
        return self._inside[written]

    def _search(self, place: str, written: str) -> list | None:
        """The entries under (place, written); None once every sequence is indexed instead."""
        writers = self._writers(written)
        if writers is None:
            return None
        entries = writers.get(place, [])
        if len(entries) < EXPAND_FEW:
            holders = self._holders(written)
            if holders is None:
                return None
            have = {entry[0] for entry in entries}
            entries = entries + [entry for entry in holders.get(place, ()) if entry[0] not in have]
        return entries

    def __getitem__(self, key: tuple[str, str]) -> list:
        if self._whole is None and key not in self._entries:
            found = self._search(*key)
            if found is not None:
                self._entries[key] = found
        entries = (self._entries if self._whole is None else self._whole[0]).get(key)
        if not entries:
            raise KeyError(key)
        return entries

    def __iter__(self):
        return iter(self.whole[0])

    def __len__(self) -> int:
        return len(self.whole[0])

    def places(self, written: str) -> list[tuple[str, str]]:
        """The (place, operand) keys `written` is held under, in the order of the keys."""
        if self._whole is None:
            writers = self._writers(written)
            holders = None if writers is None else self._holders(written)
            if holders is not None:
                return [(place, written) for place in dict.fromkeys([*writers, *holders])]
        return self._every_place().get(written, [])

    def _every_place(self) -> dict[str, list[tuple[str, str]]]:
        if self._by_operand is None:
            self._by_operand = {}
            for place, written in self.whole[0]:
                self._by_operand.setdefault(written, []).append((place, written))
        return self._by_operand

    def nodes(self, op: str) -> list[tuple[str, tuple, tuple]]:
        """The drawn characters with a node of `op`, each with its tree and the path to the node."""
        if self._whole is None and op not in self._nodes:
            sequences = self.composer.sequences
            named = [char for char, sequence in sequences.items() if op in _drawn_sequence(char, sequence)]
            if self._afford(len(named)):
                found: list = []
                for char in named:
                    if self.drawn(char):
                        tree = _parsed(_drawn_sequence(char, sequences[char]))
                        if tree is not None:
                            _laid_out(char, tree, tree, (), op, found)
                self._nodes[op] = found
        return self._nodes[op] if self._whole is None else self._whole[1].get(op, [])


@dataclass
class Composer:
    font: Font
    sequences: dict[str, str]
    #: Characters nothing is taken from: the character being drawn, when an encoded one is redrawn to test.
    exclude: set[str] = field(default_factory=set)
    #: Whether layouts and parts come from drawn characters, and whether strokes are brought to the
    #: weight the result's density calls for. With both off, each operand's own glyph is squeezed
    #: into its share, the plainest way to compose, for comparison.
    hosted: bool = True
    weighted: bool = True
    #: How many of the closest teachers the layout is agreed among.
    teachers: int = 3
    #: A learned layout (`compose_layout.LayoutModel`) for a whole character's two operands, when loaded.
    layout: object | None = None
    #: Where a character stands alone (`compose_standalone.StandaloneModel`), when loaded.
    standalone: object | None = None
    #: A `kanjivg_cuts.Cutter` cutting hosts along KanjiVG's component groups, when set.
    kvg: object | None = None
    #: A `decompose_cuts.DecomposeCutter` supplying pre-cut contours from a `han-decompose` release.
    decompose: object | None = None
    #: Whether an encoded character redrawn without its glyph that the learned layout cannot place
    #: whole from hosts is taken whole from where other characters draw it; an atomic one always is.
    reuse: bool = True
    #: A `compose_guide.Guide` whose ink each stroke group is nudged toward at the end, when set.
    guide: object | None = None
    #: Whether a two-part ⿰ or ⿱ character is also drawn with its second part from the hosts ranked
    #: next (`RERANK`), and the drawing `RERANK_WEIGHTS` expect to match its glyph best is kept. It
    #: draws each such character three times, so it suits builds that store their results.
    rerank: bool = False
    #: Internal comparison sketches keep the ink-only shares at every depth.
    #: How many drawings of a part beside its dot the one at work is nested in (`_dot_held`).
    _dots_deep: int = field(default=0, init=False, repr=False)
    _reference_only: bool = field(default=False, init=False, repr=False)
    _rank_pick: int = field(default=0, init=False, repr=False)
    _columns: list = field(default_factory=list, init=False, repr=False)
    #: Swept feet with the parts they hold, settled once the drawing is weighted.
    _sweeps: list = field(default_factory=list, init=False, repr=False)
    _spaced: list = field(default_factory=list, init=False, repr=False)
    #: Shared frames and joined parts (by id), disabled while measuring the ordinary drawing.
    _shared_frames: set[int] = field(default_factory=set, init=False, repr=False)
    _measuring_bends: bool = field(default=False, init=False, repr=False)
    _shared_off: bool = field(default=False, init=False, repr=False)
    _root_ranks: list[float] = field(default_factory=list, init=False, repr=False)
    _expanding: set[str] = field(default_factory=set, init=False, repr=False)
    _touched: set[tuple] = field(default_factory=set, init=False, repr=False)
    _inks: dict[str, float] = field(default_factory=dict, init=False, repr=False)
    _ink_values: dict[tuple, tuple] = field(default_factory=dict, init=False, repr=False)
    _aspects: dict[tuple, tuple] = field(default_factory=dict, init=False, repr=False)
    _crossed: dict[tuple[str, int], float] = field(default_factory=dict, init=False, repr=False)
    _own_counts: dict[str, int | None] = field(default_factory=dict, init=False, repr=False)
    #: Entries that depend on the exclusion, each as (value, characters its computation asked about).
    _any_overlays: dict[None, tuple] = field(default_factory=dict, init=False, repr=False)
    _faces: dict[None, tuple] = field(default_factory=dict, init=False, repr=False)
    #: The box a character is carried into beside its loose marks, while it is drawn.
    _beside: Box | None = field(default=None, init=False, repr=False)
    #: The pairs written as operands of a row along their own axis, and their operand lists, by id,
    #: held while the drawing lasts (`_narrow_row`).
    _beside_rows: dict[int, object] = field(default_factory=dict, init=False, repr=False)
    _hosts: dict[tuple, tuple] = field(default_factory=dict, init=False, repr=False)
    _frames_left: dict[tuple[str, str], tuple] = field(default_factory=dict, init=False, repr=False)
    _sketches: dict[str, tuple] = field(default_factory=dict, init=False, repr=False)
    _strokes: dict[tuple[str, str], tuple] = field(default_factory=dict, init=False, repr=False)
    _templates: dict[tuple[str, str], tuple] = field(default_factory=dict, init=False, repr=False)
    _typical: dict[tuple[str, str], tuple] = field(default_factory=dict, init=False, repr=False)
    _frames: list[set] = field(default_factory=list, init=False, repr=False)
    _reference_exclude: frozenset[str] = field(default_factory=frozenset, init=False, repr=False)

    @cached_property
    def by_sequence(self) -> dict[str, str]:
        """The drawn character each sequence describes. Characters in `ENCLOSED_DEER` whose J/K
        sequence spells an enclosing ⿸鹿 frame as stacked ⿱鹿 are re-keyed to their enclosure
        twins (`spelling_twins`) where no character, drawn or not, owns that twin, leaving stacked
        queries like `⿱鹿米` and `⿱鹿金` free to compose stacked. A sequence also names its
        character under its same-shape spellings (`same_shape_twins`: ⿰言冝 for 𧨏 ⿰訁冝) that no
        character owns. An editorial spelling in `han-ids-drawn.tsv` also names its character under
        the source spelling it replaces, where that spelling is no character's own."""
        found: dict[str, str] = {}
        rekeyed: list[tuple[str, str]] = []
        owned = set(self.sequences.values())

        for char, seq in self.sequences.items():
            if not self.font.has(char):
                continue
            if char in ENCLOSED_DEER and "⿱鹿" in seq:
                rekeyed.append((seq, char))
            elif seq not in found or common_rank(char) < common_rank(found[seq]):
                found[seq] = char
        for seq, char in rekeyed:
            for twin in spelling_twins(seq):
                if twin not in owned:
                    found.setdefault(twin, char)
        for char, _seq, source, _note in read_rows("han-ids-drawn.tsv"):
            if source and source not in owned and char in self.sequences and self.font.has(char):
                found.setdefault(source, char)
        for seq, char in list(found.items()):
            for twin in same_shape_twins(seq):
                if twin not in owned:
                    found.setdefault(twin, char)
        return found

    @cached_property
    def twins(self) -> dict[str, frozenset[str]]:
        """Characters the font draws alike, each with the others: one glyph under two code points, or
        one sequence drawn with the same outlines twice (胶 and 㬵). A character redrawn to test takes
        its twins out with it, or it would be drawn from its own glyph under another name."""
        groups: dict = {}
        by_seq: dict[str, list[str]] = {}
        cmap = getattr(self.font, "cmap", {})
        for char, seq in self.sequences.items():
            if len(char) == 1 and self.font.has(char):
                by_seq.setdefault(seq, []).append(char)
                name = cmap.get(ord(char))
                if name is not None:
                    groups.setdefault(("name", name), set()).add(char)
        for seq, chars in by_seq.items():
            if len(chars) > 1:
                for char in chars:
                    glyph = self.font.glyph(char)
                    contours = getattr(glyph, "contours", None)
                    outline = tuple(np.round(np.concatenate([c.light for c in contours]).ravel(), 1)) if contours else None
                    if outline is not None:
                        groups.setdefault(("outline", seq, outline), set()).add(char)
        out: dict[str, set[str]] = {}
        for chars in groups.values():
            if len(chars) > 1:
                for char in chars:
                    out.setdefault(char, set()).update(chars - {char})
        return {char: frozenset(others) for char, others in out.items()}

    @cached_property
    def forms(self) -> dict[str, list[tuple[str, str | None]]]:
        return positional_forms()

    @cached_property
    def _index(self) -> tuple[Mapping, Mapping]:
        """(slot, operand) → drawn characters holding that operand there, and operator → drawn
        characters with a node of it; each with its tree and the path of positions to the node.
        A style that keeps its own hosts indexes no character a fallback font draws. Both are
        found as they are asked for (`Hosts`)."""
        own = getattr(getattr(self.font, "style", None), "own_hosts", False)
        hosts = Hosts(self, self.font.own if own else self.font.has)
        return hosts, hosts.templates

    @cached_property
    def operands(self) -> set[tuple[str, str]]:
        """Every (slot, operand) of every character the fonts draw, whichever may serve as a host: a
        character is written as an operand whether or not a piece can be cut for it."""
        return set(self._indexed(self.font.has)[0])

    def _indexed(self, drawn: Callable[[str], bool]) -> tuple[dict, dict]:
        hosts: dict[tuple[str, str], list] = {}
        templates: dict[str, list] = {}

        def walk(char: str, tree: tuple, node: Node, path: tuple, names: dict, hosts: dict, templates: dict) -> None:
            if not isinstance(node, tuple) or (node[0] not in AXIS and node[0] not in ENCLOSE and node[0] != OVERLAY):
                return
            templates.setdefault(node[0], []).append((char, tree, path))
            for i, child in enumerate(node[1:]):
                entry = (char, tree, path, i)
                hosts.setdefault((slot(node[0], i), key(child)), []).append(entry)
                if id(child) in names:
                    # A component written out from its own sequence is found under its name too.
                    hosts.setdefault((slot(node[0], i), names[id(child)]), []).append(entry)
                walk(char, tree, child, path + (i,), names, hosts, templates)

        trees = {}
        for char, seq in self.sequences.items():
            if drawn(char):
                try:
                    trees[char] = parse(_drawn_sequence(char, seq))
                except ValueError:
                    continue
                walk(char, trees[char], trees[char], (), {}, hosts, templates)
        # A part fewer than `EXPAND_FEW` characters write out is also found inside components
        # that hold it whole (夂 in 拠's 処). Only there: cutting every character along its
        # components' own sequences cuts it finer than it is drawn.
        expanded_hosts: dict = {}
        for char, tree in trees.items():
            names: dict = {}
            expanded = self._expanded(tree, char, names, EXPAND_DEPTH)
            if names:
                walk(char, expanded, expanded, (), names, expanded_hosts, {})
        for k, entries in expanded_hosts.items():
            if len(hosts.get(k, ())) < EXPAND_FEW:
                have = {e[0] for e in hosts.get(k, ())}
                hosts.setdefault(k, []).extend(e for e in entries if e[0] not in have)
        return hosts, templates

    def _expanded(self, node: Node, char: str, names: dict, depth: int) -> Node:
        """`node` with each compound component written out from its own sequence, `depth` levels
        down (拠 ⿰扌処 as ⿰扌⿺夂几), so a character holding a component whole is a host for its
        parts. Single-body characters stay whole. `names` records each written-out node's name."""
        if isinstance(node, tuple):
            return renoded(node, (self._expanded(k, char, names, depth) for k in node[1:]))
        own = None if depth <= 0 or node == char else self._written_out(node)
        if own is None:
            return node
        out = self._expanded(own, char, names, depth - 1)
        names[id(out)] = node
        return out

    def _written_out(self, component: str) -> tuple | None:
        """The sequence `_expanded` writes a compound component out from; None for an atomic or
        single-body character and for one with no sequence to read."""
        if component in self.atomic or component not in self.sequences:
            return None
        own = _parsed(_drawn_sequence(component, self.sequences[component]))
        return own if isinstance(own, tuple) and (own[0] in AXIS or own[0] in ENCLOSE) else None

    @cached_property
    def _places(self) -> Mapping[str, list[tuple[str, str]]]:
        """operand → the (place, operand) keys it is held under."""
        hosts, _ = self._index
        if isinstance(hosts, Hosts):
            return hosts.by_operand
        # An index given whole is read through.
        out: dict[str, list[tuple[str, str]]] = {}
        for place, written in hosts:
            out.setdefault(written, []).append((place, written))
        return out

    @cached_property
    def spelled(self) -> set[str]:
        return spelled_nodes()

    @cached_property
    def hands(self) -> dict[str, str]:
        return hand_forms()

    @cached_property
    def atomic(self) -> set[str]:
        return atomic_characters()

    @property
    def face(self) -> Box:
        """The median box of permitted full ideographs, or the em when none are available."""
        def median() -> Box:
            boxes = [g.box for char in FULL if char not in self.exclude if (g := self.font.glyph(char)) is not None]
            return tuple(float(v) for v in np.median(np.array(boxes), axis=0)) if boxes else (0.0, ASCENT - EM, EM, ASCENT)
        return self._memo(self._faces, None, median)

    def _rate_metric(self, node: Node) -> Part | None:
        style = getattr(getattr(self.font, "style", None), "name", None)
        return rate_part(key(node), style, self.exclude, metric=True)

    def _rate_leaves(self, node: Node) -> Node:
        if isinstance(node, str):
            return node
        if self._rate_metric(node) is not None:
            return key(node)
        return renoded(node, (self._rate_leaves(child) for child in node[1:]))

    def ink(self, node: Node, part: Part | None = None, seen: frozenset[str] = frozenset()) -> float:
        """Permitted outline length, or an IDS estimate for missing and excluded glyphs. Unknown
        analyses use permitted 永, or one em of nominal outline when it is unavailable."""
        if part is not None:
            return sum(c.length for c in part.contours)
        # A host memo must observe this call's reference reads. Replaying a metric's earlier
        # initialization reads can invalidate different cuts when the exclusion changes.
        if self._frames:
            self._reference_context()
            return self._ink(node, seen)
        return self._memo(self._ink_values, (node, seen), lambda: self._ink(node, seen))

    def _biang_interior_cut(self) -> Part | None:
        """Native interior of 𰻞 (everything inside 辶) cut from the face's own 𰻞 glyph.
        Every 辶 contour starts along the left edge (within 12% of the glyph width), while all
        interior contours (including 月's left stroke) begin further right."""
        if not self.hosted or "𰻞" in self.exclude or not self.font.own("𰻞"):
            return None
        if hasattr(self, "_biang_interior_cached"):
            return self._biang_interior_cached
        glyph = self.font.glyph("𰻞")
        if glyph is None or not glyph.contours:
            self._biang_interior_cached = None
            return None
        x0, _, x1, _ = glyph.box
        cutoff = x0 + 0.12 * (x1 - x0)
        interior = [c for c in glyph.contours if float(c.light[:, 0].min()) >= cutoff]
        piece = Part(interior) if 0 < len(interior) < len(glyph.contours) else None
        self._biang_interior_cached = piece
        return piece

    def _biang_interior(self, region: Box) -> list[Placed] | None:
        piece = self._biang_interior_cut()
        if piece is None:
            return None
        return [Placed(piece, piece.box, region, 0.0, self.ink("𰻞", piece), "host 𰻞", fixed=True)]

    def _ink(self, node: Node, seen: frozenset[str]) -> float:
        if (part := self._rate_metric(node)) is not None:
            return sum(c.length for c in part.contours)
        if isinstance(node, tuple):
            if key(node) in _BIANG_INTERIORS and "𰻞" not in self.exclude:
                return 11000.0
            # A description that spells a drawn character holds that character's ink (⿰女馬 as 媽),
            # which is less than its parts hold standing alone: as `js/` measures it (`ink`).
            name = None if key(node) in self.spelled else self.by_sequence.get(key(self._joined(node)))
            if name is not None and name not in seen and name not in self.exclude and self.font.glyph(name) is not None:
                return self.ink(name, seen=seen)
            return sum(self.ink(n, seen=seen) for n in node[1:])
        if node not in self.exclude and not self._variant_donor_excluded(node):
            # A stroke the face draws from a donor holds the donor's ink. Which donor serves depends
            # on what is excluded, so that ink is not kept.
            if len(node) == 1 and (drawn := self._leaf_glyph(node)) is not None and drawn is not self.font.glyph(node):
                return self.ink(node, drawn)
            if node not in self._inks:
                glyph = self.font.glyph(node)
                if glyph is not None:
                    self._inks[node] = self.ink(node, glyph)
            if node in self._inks:
                return self._inks[node]
        if node in self.sequences and node not in seen:
            try:
                return self.ink(parse(self.sequences[node]), seen=seen | {node})
            except ValueError:
                pass
        # Unknown or cyclic analyses use permitted 永; without it, one em of nominal outline.
        glyph = self.font.glyph("永") if "永" not in self.exclude else None
        return self.ink("", glyph) if glyph is not None else float(EM)

    def crossings(self, node: Node, axis: int, seen: frozenset[str] = frozenset()) -> float:
        """The most strokes a line along `axis` crosses in an operand: down a column for a stack (axis
        1), along a row for a row (0), counted on its glyph (`CROSSING_SIZE` px). A sequence with no
        glyph to read adds its operands' along that axis, and takes the most of operands side by
        side across it; an enclosed or overlaid part adds to its enclosing one. Unknown analyses
        count as 永."""
        if (rate := self._rate_metric(node)) is not None:
            return _crossings(rate, axis)
        self._reference_context()
        if isinstance(node, tuple):
            encoded = self.by_sequence.get(key(node))
            if encoded is not None and encoded not in self.exclude and self.font.glyph(encoded) is not None:
                return self.crossings(encoded, axis, seen)
            counts = [self.crossings(n, axis, seen) for n in node[1:]]
            split_horizontal = node[0] == "⿴" and isinstance(node[1], str) and node[1] in SPLIT_FRAMES
            along = axis == 0 if split_horizontal else AXIS.get(node[0], axis) == axis
            return sum(counts) if along else max(counts)
        if node not in self.exclude and not self._variant_donor_excluded(node):
            if (node, axis) not in self._crossed:
                glyph = self.font.glyph(node)
                if glyph is not None:
                    self._crossed[node, axis] = _crossings(glyph, axis)
            if (node, axis) in self._crossed:
                return self._crossed[node, axis]
        if node in self.sequences and node not in seen:
            try:
                return self.crossings(parse(self.sequences[node]), axis, seen | {node})
            except ValueError:
                pass
        glyph = self.font.glyph("永") if "永" not in self.exclude else None
        return _crossings(glyph, axis) if glyph is not None else 1.0

    def _unknown(self, node: Node) -> bool:
        """Whether a compound operand has no permitted glyph encoding."""
        if not isinstance(node, tuple) or self._rate_metric(node) is not None:
            return False
        encoded = self.by_sequence.get(key(node))
        return encoded is None or encoded in self.exclude or self.font.glyph(encoded) is None

    def _unknown_aligned(self, node: Node, axis: int | None = None) -> bool:
        """An unreadable linear compound, optionally expanding along a particular axis."""
        return (isinstance(node, tuple) and node[0] in AXIS
                and (axis is None or AXIS[node[0]] == axis) and self._unknown(node))

    def aspect(self, node: Node, seen: frozenset[str] = frozenset()) -> float:
        """An operand's natural width over height: its glyph's, or for a sequence the operands'
        put side by side or stacked; an enclosure takes its enclosing operand's."""
        if self._frames:
            self._reference_context()
            return self._aspect(node, seen)
        return self._memo(self._aspects, (node, seen), lambda: self._aspect(node, seen))

    def _aspect(self, node: Node, seen: frozenset[str]) -> float:
        if (rate := self._rate_metric(node)) is not None:
            return max(rate.box[2] - rate.box[0], 1) / max(rate.box[3] - rate.box[1], 1)
        if isinstance(node, str):
            glyph = self.font.glyph(node) if node not in self.exclude and not self._variant_donor_excluded(node) else None
            if glyph is not None:
                return max(glyph.box[2] - glyph.box[0], 1) / max(glyph.box[3] - glyph.box[1], 1)
            if node in self.sequences and node not in seen:
                try:
                    return self.aspect(parse(self.sequences[node]), seen | {node})
                except ValueError:
                    pass
            return 1.0
        encoded = self.by_sequence.get(key(node))
        if encoded is not None and encoded not in self.exclude and encoded not in seen:
            return self.aspect(encoded, seen)
        parts = [self.aspect(n, seen) for n in node[1:]]
        if node[0] in ("⿰", "⿲"):
            return sum(parts)
        if node[0] in ("⿱", "⿳"):
            return 1 / sum(1 / a for a in parts)
        return parts[0]

    @cached_property
    def _plain(self) -> Composer:
        # The plain composer asks the same exclusion, so what it reads joins the entry being computed.
        font, excluded = self.font, _Exclusion(set.__iter__(self.exclude), self._frames)

        class ReferenceFont:
            def glyph(self, char: str) -> Part | None:
                if char in excluded:
                    raise LookupError(f"Excluded reference glyph: {char}")
                return font.glyph(char)

            def has(self, char: str) -> bool:
                return char not in excluded and font.has(char)

            def __getattr__(self, name):
                return getattr(font, name)

        plain = Composer(ReferenceFont(), self.sequences, hosted=False, weighted=False, exclude=excluded)
        plain._reference_only = True
        plain._frames = self._frames
        # With nothing excluded the reference font draws what this one draws.
        if not self.exclude:
            plain.by_sequence = self.by_sequence
        return plain

    def _sketch(self, node: tuple) -> Part | None:
        """A sequence drawn on its own the plain way, from its operands' own glyphs, as one part to
        compare pieces with; None when it cannot be drawn."""
        def draw() -> Part | None:
            try:
                self._plain._beside_rows.clear()
                placed = self._plain._node(node, self._plain.face)
            except LookupError:
                return None
            # What ㇯ leaves is no set of contours, so a subtraction has no sketch.
            if any(p.cut for p in placed):
                return None
            contours = [Contour(c.ops, points, points) for p in placed for c, points in zip(p.part.contours, p.contours())]
            return Part(contours) if contours else None
        return self._memo(self._sketches, key(node), draw, pending=True)

    def likeness(self, part: Part, node: Node) -> float:
        """How much a piece looks like its operand's own glyph, each stretched to fill a square; 1
        for an operand with no glyph. An operand written as a sequence is compared with that sequence
        drawn on its own. Proportions far from the operand's (a lone stroke of 口) count
        as no likeness, since stretching would hide them."""
        own = self._operand_shape(node)
        if own is None:
            return 0.0 if isinstance(node, tuple) and (key(node) not in self.by_sequence or self.by_sequence[key(node)] in self.exclude) else 1.0
        return self._shape_likeness(part, own)

    def _operand_shape(self, node: Node) -> Part | None:
        """A comparison glyph or a sketch of an unencoded sequence."""
        self._reference_context()
        encoded = self.by_sequence.get(key(node)) if isinstance(node, tuple) else node
        if isinstance(node, tuple) and (encoded is None or encoded in self.exclude):
            return self._sketch(node)
        return None if encoded in self.exclude or self._variant_donor_excluded(encoded) else self.font.glyph(encoded)

    def _shape_likeness(self, part: Part, own: Part, axis: int | None = None, squashed_to: float = ASPECT_STACKED) -> float:
        """Overlap with a reference, guarded by aspect and outline-density differences. A piece cut
        along `axis` may be squashed along it as far as `squashed_to`, further than its proportions
        may differ otherwise: the 山 of 嵩 is 4.8 times as flat as 山."""
        aspect = lambda box: max(box[2] - box[0], 1) / max(box[3] - box[1], 1)
        flatter = math.log(aspect(part.box) / aspect(own.box))
        squashed = flatter if axis == 1 else -flatter if axis == 0 else 0.0
        if abs(flatter) > (squashed_to if squashed > 0 else ASPECT):
            return 0.0
        # As much outline for its size as the operand's: one dot of 馬 is not 馬.
        density = lambda p: self.ink("", p) / max(p.box[2] - p.box[0] + p.box[3] - p.box[1], 1)
        # A piece or reference with no outline length is like nothing (a serif cut of 固 met one).
        if min(density(part), density(own)) <= 0 or abs(math.log(density(part) / density(own))) > math.log(DENSER):
            return 0.0
        a, b = _shape(part), _shape(own)
        return float((a & b).sum()) / max(float((a | b).sum()), 1.0)

    def _linear(self, part: Part, node: tuple, squashed_to: float = ASPECT_STACKED) -> list[Part] | None:
        """Choose boundaries by the operands' geometry, with crossing cost breaking ties."""
        references = [self._operand_shape(n) for n in node[1:]]
        if any(reference is None and isinstance(n, tuple)
               and (key(n) not in self.by_sequence or self.by_sequence[key(n)] in self.exclude)
               for n, reference in zip(node[1:], references)):
            return None
        top_rain = (self.font.glyph("⻗")
                    if node[0] in ("⿱", "⿳") and node[1] == "雨" and "⻗" not in self.exclude else None)
        least = [LIKENESS_OVERLAID if OVERLAY in key(n) else LIKENESS for n in node[1:]]
        scores: dict[tuple[int, tuple[int, ...]], float] = {}
        best = None
        for crossing, cuts, pieces in _linear_partitions(part, AXIS[node[0]], len(node) - 1):
            known = []
            for i, (piece, reference) in enumerate(zip(pieces, references)):
                if reference is None:
                    continue
                if i == 0 and top_rain is not None and len(piece.contours) < min(5, len(top_rain.contours)):
                    break
                group = (i, tuple(id(c) for c in piece.contours))
                if group not in scores:
                    s = self._shape_likeness(piece, reference, AXIS[node[0]], squashed_to)
                    if i == 0 and top_rain is not None:
                        s = max(s, self._shape_likeness(piece, top_rain, AXIS[node[0]], squashed_to))
                    scores[group] = s
                score = scores[group]
                if score < least[i]:
                    break
                known.append(score)
            else:
                # Maximize total likeness across operands rather than minimax: a positional form
                # (e.g. top 雨) naturally scores lower against its standalone glyph than its sibling
                # (乎 in 雽), so minimax rewards stealing a stroke from the sibling to pad the lower
                # score. Subtract a small crossing penalty so negligible likeness gains cannot
                # justify a boundary that cuts across strokes (e.g. 䴍, 鳪).
                rank = (-(sum(known) - 0.15 * crossing[1]), -min(known, default=0.0), crossing, cuts)
                if best is None or rank < best[0]:
                    best = rank, pieces
        return None if best is None else best[1]

    def _cut(self, part: Part, node: tuple, strict: bool = True,
             host: str | None = None) -> tuple[list[Part], float] | None:
        """`part`, drawn as `node`, cut into its operands with the mean gap between them; None when
        no clean cut exists or a piece does not look like its operand. Strictly, each piece must
        also have as many strokes as that operand usually has in that place (`strokes`): the
        variable font keeps each stroke an outline of its own, so a piece with a stroke too many
        or too few took one from its neighbour or left one behind. `host` names the character
        `part` belongs to, which its pieces are not compared with."""
        if node[0] not in AXIS and node[0] not in ENCLOSE:
            return None
        if node[0] in ENCLOSE:
            best = None
            guided = self._guided(part, node)
            by_side = [(outer, inner) for outer, inner in side_enclosures(part, node[0])
                       if self._drawn_whole(inner, node[2])
                       and (isinstance(node[2], str) or self._drawn_whole(outer, node[1]))]
            for outer, inner in ([guided[:2]] if guided else []) + enclosures(part, node[0]) + by_side:
                if strict and not (self._counted(outer, node[0], 0, node[1], host) and self._counted(inner, node[0], 1, node[2], host)):
                    continue
                # A piece with under half its operand's own strokes is a stroke or two of something
                # else (one stroke of 鬼 taken for 厶); a positional form keeps most of them (忄, 氵).
                if any(isinstance(n, str) and 2 * len(p.contours) < self._outlines(n) for p, n in ((outer, node[1]), (inner, node[2]))):
                    continue
                if node[0] == "⿺" and (
                    outer.box[2] < (inner.box[0] + inner.box[2]) / 2
                    or (inner.box[0] + inner.box[2]) / 2 < outer.box[0] + 0.4 * (outer.box[2] - outer.box[0])
                ):
                    # The part round the lower left sweeps under the other, past its middle, and the
                    # enclosed part sits in the upper-right bay rather than inside the outer's left
                    # body (e.g. 風's own 虫 mistaken for 叟 in 颼).
                    continue
                # The guided cut's enclosing part is measured against the enclosing form it was cut
                # by: an operand's own glyph (走's short sweep) is far from that form.
                a = guided[2] if guided and outer is guided[0] else self.likeness(outer, node[1])
                b = self.likeness(inner, node[2])
                if a >= SURE and isinstance(node[2], tuple) and len(inner.contours) == self._outlines(node[2]):
                    # The enclosing part is unmistakable and what it holds has the inner sequence's
                    # strokes: a sketch of that sequence (⺀ stacked on 㐅) cannot show how a
                    # designer interlocked them (図).
                    b = max(b, LIKENESS)
                if a >= LIKENESS and b >= LIKENESS and (best is None or a + b > best[0]):
                    best = (a + b, [outer, inner])
            return None if best is None else (best[1], 0.0)
        axis = AXIS[node[0]]
        pieces = self._linear(part, node)
        if pieces is None:
            pieces = self._matched(part, node) if len(node) == 3 and OVERLAY in key(node) else None
            if pieces is None:
                return None
        if strict:
            def counted(cut: list[Part]) -> bool:
                return all(self._counted(p, node[0], i, n, host) for i, (p, n) in enumerate(zip(cut, node[1:])))

            if not counted(pieces):
                # A squashed piece may look like its operand with a stroke missing (口 without its
                # last one in Noto Serif's 𠵯): the cut without such a piece stands then.
                pieces = self._linear(part, node, ASPECT)
                if pieces is None or not counted(pieces):
                    return None
        if node[0] in ("⿰", "⿲") and any(
            self._fused_bottom_dot(pieces[i], node[1 + i], pieces[i + 1])
            for i in range(len(pieces) - 1)
        ):
            return None
        spans = sorted((p.box[axis], p.box[axis + 2]) for p in pieces)
        return pieces, float(np.mean([spans[k + 1][0] - spans[k][1] for k in range(len(spans) - 1)]))

    def _fused_bottom_dot(self, left_piece: Part, left_node: Node, right_piece: Part) -> bool:
        """Whether a static-outline `left_piece` is missing a rightmost bottom dot that
        `right_piece` carries inside the vacated bottom-right corner (as in Plangothic's 𬵞 ⿰魚𣶒,
        where 魚's fourth 灬 dot is one outline with 𣶒)."""
        if not isinstance(left_node, str) or left_node in self.exclude:
            return False
        if not (left_piece.contours and left_piece.contours[0].measured and right_piece.contours):
            return False
        glyph_fn = getattr(self.font, "glyph", None)
        ref = glyph_fn(left_node) if glyph_fn is not None else None
        if ref is None or len(ref.contours) < 4:
            return False
        ref_box = ref.box
        ref_dots = _bottom_dots(ref)
        if len(ref_dots) < 3 or max(d[2] for d in ref_dots) < ref_box[0] + 0.80 * (ref_box[2] - ref_box[0]):
            return False
        left_box = left_piece.box
        left_dots = _bottom_dots(left_piece)
        if not left_dots or len(left_dots) >= len(ref_dots):
            return False
        dots_right = max(d[2] for d in left_dots)
        dots_top = max(d[3] for d in left_dots)
        if dots_right > left_box[2] - 0.12 * (left_box[2] - left_box[0]):
            return False
        gap = (dots_right, left_box[1], left_box[2], dots_top)
        if gap[2] <= gap[0] or gap[3] <= gap[1]:
            return False
        right_box = right_piece.box
        if right_box[0] >= gap[2] or right_box[2] <= gap[0] or right_box[1] >= gap[3] or right_box[3] <= gap[1]:
            return False
        if float(fill(_rings(left_piece.contours, [c.light for c in left_piece.contours], steps=2), 8, gap).mean()) >= 0.05:
            return False
        return float(fill(_rings(right_piece.contours, [c.light for c in right_piece.contours], steps=2), 8, gap).mean()) > 0.03

    def _drawn_whole(self, piece: Part, node: Node) -> bool:
        """Whether a piece has as many outlines as the character it stands for has alone. A cut by
        one closed side (`side_enclosures`) is taken only with its enclosed piece whole: an enclosing
        part short of a stroke in this glyph (尸, 門) would take the nearest stroke of what it holds.
        An enclosed part written as a sequence needs its enclosing part whole too, since a font often
        joins its strokes in another way there (要 has 10 outlines alone and 12 in Noto Serif's 闄)."""
        held = self.by_sequence.get(key(node)) if isinstance(node, tuple) else node
        return (held is not None and bool(piece.contours) and not piece.contours[0].measured
                and len(piece.contours) == self._own_outlines(held))

    def _reference_context(self) -> None:
        """Keep reference masks and the cuts derived from them in the current exclusion context: an
        entry stays while every character its computation asked about is excluded as it was."""
        if not isinstance(self.exclude, _Exclusion) or self.exclude.frames is not self._frames:
            self.exclude = _Exclusion(set.__iter__(self.exclude) if isinstance(self.exclude, _Exclusion) else self.exclude, self._frames)
        if not self._reference_exclude and not set.__len__(self.exclude):
            return
        excluded = frozenset(set.__iter__(self.exclude))
        if excluded:
            grown = excluded.union(*(self.twins.get(c, ()) for c in excluded))
            if grown != excluded:
                set.update(self.exclude, grown)
                excluded = grown
        changed = excluded ^ self._reference_exclude
        if changed:
            for store in (self._templates, self._typical, self._strokes, self._sketches, self._faces, self._any_overlays, self._hosts, self._frames_left,
                          self._ink_values, self._aspects):
                for k in [k for k, (_, asked) in store.items() if None in asked or not asked.isdisjoint(changed)]:
                    del store[k]
            self.__dict__.pop("_plain", None)
            self._reference_exclude = excluded

    def _memo(self, store: dict, name, compute, pending: bool = False):
        """`store[name]`, computed in the current exclusion context and kept with the characters its
        computation asked about; those join any entry being computed around it. With `pending`, a
        computation that reaches its own entry gets None."""
        self._reference_context()
        if name in store:
            value, asked = store[name]
        else:
            if pending:
                store[name] = (None, set())
            self._frames.append(set())
            try:
                value = compute()
            except BaseException:
                store.pop(name, None)
                raise
            finally:
                asked = self._frames.pop()
            store[name] = (value, asked)
        if self._frames:
            self._frames[-1].update(asked)
        return value

    def _enclosing_ink(self, op: str, operand: str) -> np.ndarray | None:
        """Where an enclosing operand's ink lies in its node's frame, as the mean of up to
        `TEMPLATES` masks of it cut by KanjiVG's groups (走 from 赴 起 超 …), or None without them.
        A mean of several keeps any one character's glyph from deciding how others are cut."""
        def mean() -> np.ndarray | None:
            hosts, _ = self._index
            masks = []
            for peer in (operand, *ENCLOSING_TEMPLATE_PEERS.get((op, operand), ())):
                if len(masks) >= 3:
                    break
                for char, tree, path, i in hosts.get((slot(op, 0), peer), []) if self.kvg is not None else []:
                    if len(masks) >= TEMPLATES:
                        break
                    if char in self.exclude:
                        continue
                    found = self.kvg.host_node(char, tree, path)
                    if found is not None and len(found.pieces) == 2:
                        piece = found.pieces[i]
                        frame = Part([c for p in found.pieces for c in p.contours]).box
                        masks.append(fill(_rings(piece.contours, [c.light for c in piece.contours], steps=2), TEMPLATE_SIZE, frame))
            return np.mean(masks, axis=0) if len(masks) >= 3 else None
        return self._memo(self._templates, (op, operand), mean)

    @cached_property
    def _by_lower(self) -> dict[str, list[tuple[str, Node]]]:
        """lower operand → the characters written as something over it (走 and 足 over 龰), with their trees."""
        out: dict[str, list[tuple[str, Node]]] = {}
        for char, seq in self.sequences.items():
            try:
                tree = parse(_drawn_sequence(char, seq))
            except ValueError:
                continue
            if isinstance(tree, tuple) and tree[0] == "⿱" and isinstance(tree[2], str):
                out.setdefault(tree[2], []).append((char, tree))
        return out

    @cached_property
    def _by_named_lower(self) -> dict[str, list[tuple[str, Node]]]:
        """lower part as KanjiVG names it → the characters of `_by_lower` written over another: 麦,
        written over 夊, whose lower group KanjiVG names 夂."""
        out: dict[str, list[tuple[str, Node]]] = {}
        for written, kin in self._by_lower.items():
            for char, tree in kin:
                entry = self.kvg.entries.get(char)
                groups = entry.root.groups if entry is not None else []
                if len(groups) == 2 and groups[1].position == "bottom" and groups[1].element not in (None, written):
                    out.setdefault(groups[1].element, []).append((char, tree))
        return out

    def _kin_candidates(self, lower: str) -> list[tuple[str, Node]]:
        """The characters `_kin` weighs for an enclosing part over `lower`, in its order, with their trees."""
        return self._by_lower.get(lower, []) + self._by_named_lower.get(lower, [])

    def _kin_cut(self, entry: tuple, tree: Node) -> Host | None:
        """A kin's node in one of its hosts (an index entry) cut along KanjiVG into its two parts, the
        kin written `tree`; None where KanjiVG does not cut it so."""
        char, host_tree, path, i = entry
        cut = self.kvg.host_node(char, _replaced(host_tree, path + (i,), tree), path + (i,))
        return cut if cut is not None and len(cut.pieces) == 2 else None

    def _kin(self, op: str, outer: Node) -> tuple[str, tuple, tuple] | None:
        """The kin an enclosing part no character draws in that place is drawn as: a character
        written over the same lower part that many hold there (走 for 足, 麥 for ⿱𡗗夂), with the
        kin's tree and the outer's own. None when the outer is written otherwise or has no such kin."""
        if isinstance(outer, str):
            if outer not in self.sequences:
                return None
            try:
                own = parse(self.sequences[outer])
            except ValueError:
                return None
        elif op == "⿺":
            # A described outer only round a part held beside its upper part, over its sweep, where
            # a stack leaves that part no room; under ⿸ (⿱丷厂) the stack already holds it.
            own = outer
        else:
            return None
        if not (isinstance(own, tuple) and own[0] == "⿱" and isinstance(own[2], str)) or self.kvg is None:
            return None
        hosts, _ = self._index
        place, best = slot(op, 0), None
        for other, tree in self._kin_candidates(own[2]):
            count = sum(1 for e in hosts.get((place, other), []) if e[0] not in self.exclude)
            if other != outer and count >= KIN_OUTER_HOSTS and (best is None or count > best[0]):
                best = (count, other, tree)
        return None if best is None else (best[1], best[2], own)

    def _tuck_sweep_upper(self, parts: list[Placed], low: Box, inner_left: float, limit: float) -> list[Placed] | None:
        """Horizontally tuck a sweeping foot whose upper stroke leans past `limit` (serif/regular 𬼂):
        linearly compresses `[left_ink, top_max_x]` into `[left_ink, limit]` and stretches the bottom
        tail `[top_max_x, right_ink]` across `[limit, right_ink]` so straight strokes stay straight and
        brush curves keep their form. Returns None when no tuck is needed."""
        x0, y0, _, y1 = low
        if limit <= x0 or y1 <= y0:
            return None
        mid_y = y0 + (y1 - y0) * 0.45
        top_max_x, r_max, l_min, found = x0, x0, float("inf"), False
        for p in parts:
            if p.target[0] >= inner_left or p.target[2] <= inner_left:
                continue
            rings = _rings(p.part.contours, p.contours())
            if not rings:
                continue
            pts = np.vstack(rings)
            if not len(pts):
                continue
            rx = float(pts[:, 0].max())
            lx = float(pts[:, 0].min())
            upper = pts[pts[:, 1] >= mid_y]
            tx = float(upper[:, 0].max()) if len(upper) else x0
            # Only a sweeping foot (bottom extends noticeably past its upper stroke) is tucked.
            if rx > inner_left and tx < rx - (rx - x0) * 0.1 and tx > top_max_x:
                top_max_x, r_max, l_min, found = tx, rx, lx, True
        if not found or top_max_x <= limit or r_max <= top_max_x or limit <= l_min:
            return None
        s_left = (limit - l_min) / max(1.0, top_max_x - l_min)
        s_right = (r_max - limit) / max(1.0, r_max - top_max_x)

        def warp(arr: np.ndarray, src: Box, tgt: Box) -> np.ndarray:
            sx = (tgt[2] - tgt[0]) / max(1.0, src[2] - src[0])
            if sx <= 0:
                return arr
            tx = tgt[0] + (arr[:, 0] - src[0]) * sx
            ntx = np.where(tx <= top_max_x, l_min + (tx - l_min) * s_left,
                           np.where(tx <= r_max, limit + (tx - top_max_x) * s_right, tx))
            out = arr.copy()
            out[:, 0] = src[0] + (ntx - tgt[0]) / sx
            return out

        out_parts: list[Placed] = []
        for p in parts:
            if p.target[0] >= inner_left:
                out_parts.append(p)
                continue
            contours = [
                Contour(c.ops, warp(c.light, p.source, p.target), warp(c.heavy, p.source, p.target),
                        width=c.width, foreign=c.foreign, scaled=c.scaled, kindred=c.kindred)
                for c in p.part.contours
            ]
            part = Part(contours)
            nb = part.box
            sx = (p.target[2] - p.target[0]) / max(1.0, p.source[2] - p.source[0])
            sy = (p.target[3] - p.target[1]) / max(1.0, p.source[3] - p.source[1])
            new_target = (
                p.target[0] + (nb[0] - p.source[0]) * sx,
                p.target[1] + (nb[1] - p.source[1]) * sy,
                p.target[0] + (nb[2] - p.source[0]) * sx,
                p.target[1] + (nb[3] - p.source[1]) * sy,
            )
            out_parts.append(Placed(part, nb, new_target, p.weight, p.native, p.origin, p.cut, p.fixed, p.spans))
        return out_parts

    def _described_sweep(self, op: str, outer: Node, box: Box, inner: Node, inner_box: Box,
                         region: Box) -> tuple[list[Placed], Box] | None:
        """A described lower-left enclosing part no kin draws (⿱日⿽𬼂丶 round 頁, R+1C14): its upper part in
        the column left of the enclosed part's box, its lower part along the foot where the stack
        sets it, so the enclosed part stands beside the upper part over the foot: the parts, and
        the enclosed part's box cut to the room they leave it. None for any other outer."""
        outer = _over_foot(outer)
        if op != "⿺" or outer is None:
            return None
        stack = self._learned_boxes("⿱", [key(outer[1]), key(outer[2])], box)
        if not stack:
            return None
        top, raw_low = stack
        drawn_foot = self._enclosing_foot(outer[2], inner)
        if drawn_foot is not None:
            # The upper part keeps a column no narrower than the one its foot rises in.
            inner_box = (max(inner_box[0], box[0] + STACK_COLUMN * (box[2] - box[0])), *inner_box[1:])
        right = min(top[2], inner_box[0] - FACING[0])
        if right - box[0] < (box[2] - box[0]) / 4:
            return None
        # Keep the foot clear of the upper part's underside when the learned stack overlaps them.
        low_top = min(raw_low[3], top[1] - FACING[1] * 0.5)
        low = (raw_low[0], raw_low[1], raw_low[2], low_top) if low_top > raw_low[1] else raw_low
        foot_node = outer[2]
        raw_below = (self._node(foot_node, low) if drawn_foot is None
                     else [replace(drawn_foot, target=(box[0], low[1], box[2], low[3]))])
        tucked = self._tuck_sweep_upper(raw_below, low, inner_box[0], right)
        below = tucked if tucked is not None else raw_below
        # For a lower-right surround foot (⿽𬼂丶) that needed tucking, seat the inner dot natively in the tucked sweep's cavity.
        if tucked is not None and isinstance(foot_node, tuple) and len(foot_node) == 3 and foot_node[0] == "⿽":
            tucked_sweep = self._tuck_sweep_upper(self._node(foot_node[1], low), low, inner_box[0], right)
            if tucked_sweep is not None:
                sweep_y0 = min(p.target[1] for p in tucked_sweep)
                sweep_y1 = max(p.target[3] for p in tucked_sweep)
                dot_room = self._room("⿽", tucked_sweep, (low[0], max(low[1], sweep_y0), right, min(low[3], sweep_y1)))
                dot_box = dot_room or (low[0], low[1] + (low[3] - low[1]) * 0.35,
                                       min(right, low[0] + (right - low[0]) * 0.55), low[3])
                max_w, max_h = (right - low[0]) * 0.45, (low[3] - low[1]) * 0.48
                dw, dh = dot_box[2] - dot_box[0], dot_box[3] - dot_box[1]
                if dw > max_w or dh > max_h:
                    nw, nh = min(dw, max_w), min(dh, max_h)
                    cx, cy = (dot_box[0] + dot_box[2]) / 2, (dot_box[1] + dot_box[3]) / 2
                    dot_box = (cx - nw / 2, cy - nh / 2, cx + nw / 2, cy + nh / 2)
                below = tucked_sweep + self._node(foot_node[2], dot_box)
        parts = below + self._node(outer[1], (box[0], top[1], right, top[3]))
        # A lower part rising at the right leaves the enclosed part only the room above it.
        room = self._room(op, parts, region)
        if room is None:
            return parts, inner_box
        cut = (max(room[0], inner_box[0]), max(room[1], inner_box[1]),
               min(room[2], inner_box[2]), min(room[3], inner_box[3]))
        return parts, cut if cut[0] < cut[2] and cut[1] < cut[3] else inner_box

    def _enclosing_foot(self, foot: Node, inner: Node) -> Placed | None:
        """The foot of a stack as a character draws it round a part, its tail running under that part
        (九 of 旭 for ⿺⿱日九见). None where no character draws it so."""
        if not isinstance(foot, str) or foot in self.exclude:
            return None
        found = self._host("⿺", 0, foot, [inner], self.face)
        if found is None:
            return None
        host, k = found
        piece = host.pieces[k]
        return Placed(piece, piece.box, piece.box, native=self.ink(host.char), origin=f"host {host.char}")

    def _kin_outer(self, op: str, outer: Node, kin: tuple[str, tuple, tuple], inner: Node, box: Box,
                   inner_box: Box) -> list[Placed] | None:
        """An enclosing part drawn as its kin's (`_kin`): 足 round 羽 in 䟳 as 走's sweep, cut from a
        host, under 口 in 土's place; ⿱𡗗夂 round 面 as 麥's sweep, under 𡗗 in 來's place."""
        other, tree, own = kin
        hosts, _ = self._index
        place = slot(op, 0)
        entries = {e[0]: e for e in hosts.get((place, other), []) if e[0] not in self.exclude}
        # The kin cut along KanjiVG's groups of its own two parts (走 into 土 and 龰), whose outlines
        # interlock too closely for a geometric cut: so only from characters KanjiVG draws, the
        # best ranked first (the best ranked are often rarer than it covers).
        ranked = [found.char for _, found, _ in self._ranked(op, 0, other, [inner], box, placed=True)]
        chars = list(dict.fromkeys(ranked + list(entries)))
        candidates = []
        for char in [ch for ch in chars if ch in self.kvg.entries and self.font.own(ch)][:KIN_TRIED]:
            cut = self._kin_cut(entries[char], tree)
            if cut is None:
                continue
            top, lower = cut.pieces
            frame = Part(top.contours + lower.contours).box
            candidates.append((char, cut, top, lower, frame))
        if not candidates:
            return None
        # A ranked host is the one the place scores best. The export's list is otherwise unranked,
        # and a cut splitting the kin at the wrong height leaves the upper operand too little room
        # (Zhuque's 麩 keeps 來's legs in the sweep): take the split nearest the middle of those
        # listed.
        chosen = next((c for c in candidates if c[0] in ranked), None)
        if chosen is None:
            shares = sorted((c[2].box[3] - c[2].box[1]) / max(c[4][3] - c[4][1], 1) for c in candidates)
            middle = shares[len(shares) // 2] if len(shares) % 2 else (shares[len(shares) // 2 - 1] + shares[len(shares) // 2]) / 2
            # With two listed cuts each stands as far from their midpoint; the one nearer an even
            # split is the safer of the two (麪's 0.670 over 麩's 0.686).
            chosen = min(candidates, key=lambda c: (abs((c[2].box[3] - c[2].box[1]) / max(c[4][3] - c[4][1], 1) - middle),
                                                    abs((c[2].box[3] - c[2].box[1]) / max(c[4][3] - c[4][1], 1) - 0.5)))
        char, cut, top, lower, frame = chosen
        native = self.ink(char)
        placed = [Placed(lower, lower.box, mapped(lower.box, frame, box), native=native, origin=f"kin {char}")]
        room = mapped(top.box, frame, box)
        # A cut holding only the outer's left half (Zhuque's 麩 keeps no room for 面) is carried
        # across the enclosing box as it stands, and the upper part keeps clear of the enclosed
        # part's box; a cut spanning the box already leaves that room.
        narrow = (frame[2] - frame[0]) < KIN_NARROW * (box[2] - box[0])
        right = min(room[2], inner_box[0] - FACING[0]) if op in "⿺⿸" else room[2]
        upper = self._upper(outer, own) if isinstance(outer, str) else None
        # An enclosing character's own upper part always stands narrow over its sweep; a described
        # one keeps the cut's width unless the cut spans only part of the box.
        left = max(right, room[0] + (room[2] - room[0]) / 3) if upper is not None or narrow else room[2]
        if upper is not None:
            # In the kin's upper part's room, short of the enclosed part's box by the gap neighbours
            # keep, its proportions kept within `STRETCH`.
            part, source = upper
            target = fitted(part.box, (room[0], room[1], left, room[3]))
            upper_parts = [Placed(part, part.box, target, native=self.ink(source), origin=f"kin {source}")]
        else:
            upper_parts = self._node(own[1], (room[0], room[1], left, room[3]))
        return placed + self._settled(upper_parts, Placed(top, top.box, room), placed)

    def _settled(self, upper: list[Placed], kin_top: Placed, lower: list[Placed]) -> list[Placed]:
        """An upper part drawn into a kin's upper room, its foot lowered as far as it stands short of
        the lower part where the kin's own upper part stands: 𡗗's 人 ends above 夊 where 來's
        legs reach into it in 麥. Its proportions stay within `STRETCH`."""
        # Each part's own gap: a part ending lower than its neighbours is not lowered into the sweep
        # by their median.
        gaps = [g for p in upper if (g := _facing([p], lower, 1)) is not None]
        kin = _facing([kin_top], lower, 1)
        if not gaps or kin is None or min(gaps) <= kin:
            return upper
        drawn = min(gaps)
        x0, y0, x1, y1 = (min(p.target[0] for p in upper), min(p.target[1] for p in upper),
                          max(p.target[2] for p in upper), max(p.target[3] for p in upper))
        lowered = (x0, y0 - (drawn - kin), x1, y1)
        out = [replace(p, target=mapped(p.target, (x0, y0, x1, y1), lowered)) for p in upper]
        return out if all(self._stretch(p.source, q.target) <= STRETCH for p, q in zip(upper, out)) else upper

    def _upper(self, outer: str, own: tuple) -> tuple[Part, str] | None:
        """The upper part of `outer` (written `own`, ⿱ over its lower part) as characters holding
        `outer` on their left draw it, narrow as it stands over a sweep (⻊'s 口), cut along
        KanjiVG's groups; with the character it comes from."""
        hosts, _ = self._index
        entries = [e for written in self.alternatives(outer, "L") for e in hosts.get(("L", written), [])
                   if e[0] not in self.exclude and e[0] in self.kvg.entries and self.font.own(e[0])]
        for char, tree, path, i in entries[:UPPER_HOSTS]:
            cut = self.kvg.host_node(char, _replaced(tree, path + (i,), own), path + (i,))
            if cut is not None and len(cut.pieces) == 2:
                return cut.pieces[0], char
        return None

    def _guided(self, part: Part, node: tuple) -> tuple[Part, Part, float] | None:
        """An enclosure cut along where its enclosing operand's clean cuts have ink (`_enclosing_ink`):
        each outline lying mostly there goes to the enclosing part, which is answered with its overlap
        with the template's ink. The geometric cut ranks outlines
        by their distance from the closed sides, so strokes of the enclosed part that rest on them
        (支's lower strokes on 走's sweep) go with the enclosing part."""
        if not isinstance(node[1], str):
            return None
        template = self._enclosing_ink(node[0], node[1])
        if template is None:
            return None
        ink = form = template >= 0.5
        for _ in range(TEMPLATE_GROW):
            grown = ink.copy()
            grown[1:] |= ink[:-1]; grown[:-1] |= ink[1:]; grown[:, 1:] |= ink[:, :-1]; grown[:, :-1] |= ink[:, 1:]
            ink = grown
        outer, inner, drawn = [], [], np.zeros_like(form)
        for unit in _units(part.contours):
            mask = fill(_rings(unit, [c.light for c in unit], steps=2), TEMPLATE_SIZE, part.box)
            on = float((mask & ink).sum()) / max(float(mask.sum()), 1.0)
            if on >= TEMPLATE_ON:
                outer.extend(unit)
                drawn |= mask
            else:
                inner.extend(unit)
        if not outer or not inner:
            return None
        return Part(outer), Part(inner), float((drawn & form).sum()) / max(float((drawn | form).sum()), 1.0)

    def _matched(self, part: Part, node: tuple) -> list[Part] | None:
        """`part` cut into two operands, one of them drawn across something (⿻), by shape where no
        clean line separates them (傘's 𠆢 resting on the overlaid strokes): outlines taken in
        reading order, the first k given to the first operand, at the k whose two pieces look most
        like their operands."""
        axis = AXIS[node[0]]
        units = sorted(_units(part.contours), key=lambda u: sum(_span(u, axis)) * (-1 if axis else 1))
        best = None
        for k in range(1, len(units)):
            pieces = [Part([c for u in units[:k] for c in u]), Part([c for u in units[k:] for c in u])]
            scores = [self.likeness(p, n) for p, n in zip(pieces, node[1:])]
            least = [LIKENESS_OVERLAID if OVERLAY in key(n) else LIKENESS for n in node[1:]]
            if all(a >= b for a, b in zip(scores, least)) and (best is None or sum(scores) > best[0]):
                best = (sum(scores), pieces)
        return None if best is None else best[1]

    def _counted(self, piece: Part, op: str, index: int, node: Node, host: str | None = None) -> bool:
        """Whether a piece of `host` has a number of strokes its operand commonly has in that place."""
        if not isinstance(node, str):
            return True
        expected = self._own_outlines(node)
        if (piece.contours and not piece.contours[0].measured and expected
                and len(piece.contours) > expected + EXTRA_OUTLINES):
            return False
        if not self._like_fellows(piece, slot(op, index), node, host):
            return False
        if piece.contours and not piece.contours[0].measured and len(piece.contours) == expected:
            # Drawn with its operand's own strokes, whatever most hosts there draw (巳 left of 攵 in
            # 攺, where most hosts nest a smaller 巳 atop another part, as in 巽).
            return True
        if piece.contours and piece.contours[0].kindred:
            # A kindred fallback joins strokes as its designer chose (Plangothic draws the left 火 of
            # 𰟵 in three outlines, where hosts in the variable font have four): the count others
            # take says nothing of its pieces. A fallback of another design (Jigmo beside Noto Serif)
            # keeps the test, so that the style's own hosts stay ahead of it.
            return True
        counts = self.strokes(slot(op, index), node)
        if sum(counts.values()) < STROKE_EVIDENCE:
            return True
        common = max(counts.values())
        if counts.get(len(piece.contours), 0) >= STROKE_SHARE * common:
            return True
        if piece.contours and not piece.contours[0].measured:
            # A large population of merged static outlines can outvote an intact variable-font
            # variant. Require independent support from separate-stroke peers to rescue it.
            strokes = self.strokes(slot(op, index), node, stroke_grain=True)
            return (sum(strokes.values()) >= STROKE_EVIDENCE
                    and strokes.get(len(piece.contours), 0) >= STROKE_SHARE * max(strokes.values()))
        return False

    def _like_fellows(self, piece: Part, place: str, operand: str, host: str | None = None) -> bool:
        """Whether a piece, scaled to a square, keeps to the shape the operand's other pieces in that
        place take there, or to its own glyph's where few hosts hold it."""
        reference = self._consensus(place, operand)
        if reference is None:
            return True
        shapes, fellows = reference
        mask = _square(piece)
        if not mask.any():
            return True
        grown = _grown_mask(mask, 2)

        def agrees(shape: np.ndarray, extra: float, missing: float) -> bool:
            return ((mask & ~_grown_mask(shape, 2)).sum() <= extra * mask.sum()
                    and (shape & ~grown).sum() <= missing * max(shape.sum(), 1))

        if fellows:
            need = max(TYPICAL_AGREE, math.ceil(TYPICAL_SHARE * len(shapes)))
            if sum(agrees(shape, TYPICAL_EXTRA, TYPICAL_MISSING) for shape in shapes) < need:
                return False
        elif not agrees(shapes[0], TYPICAL_EXTRA, TYPICAL_GLYPH):
            return False
        return self._strokes_kept(piece, place, operand, host)

    def _strokes_kept(self, piece: Part, place: str, operand: str, host: str | None = None) -> bool:
        """Whether a piece neither lost a stroke of its operand nor took one of its neighbour's
        (`stroke_check`): a share of all ink misses the foot of 貝 lost from 債. It holds the
        strokes of the operand's own glyph, or those of enough of the operand's other pieces in that
        place. Its own host `host` gives no other piece; with no host named, the fellow cut the same
        as the piece is left out."""
        if not piece.contours:
            return True
        fellows = self._memo(self._typical, (place, operand), lambda: self._fellows(place, operand))
        if host is not None:
            others = [part for char, _, part in fellows if char != host]
        else:
            sign = _stroke_sign(piece)
            mine = next((k for k, (_, _, part) in enumerate(fellows) if _stroke_sign(part) == sign), None)
            others = [part for k, (_, _, part) in enumerate(fellows) if k != mine]
        others = others[:stroke_check.PEERS]
        glyph = None
        if place not in COMBINING_PLACES and operand not in self.exclude and self.font.own(operand):
            glyph = self.font.glyph(operand)
        own = glyph if glyph is not None and glyph.contours else None
        return stroke_check.kept(piece, own, others, _stroke_drawing, _aspect_of(piece),
                                 TYPICAL_FEW, TYPICAL_AGREE, TYPICAL_SHARE)

    def _fellows(self, place: str, operand: str) -> list[tuple[str, np.ndarray, Part]]:
        """Up to `TYPICAL_HOSTS` pieces of an operand in a place, one per host, cut without the checks
        that compare them, each with its host and its shape."""
        hosts, _ = self._index
        found = []
        seen = set()
        for char, tree, path, i in hosts.get((place, operand), []):
            if char in seen or char in self.exclude:
                continue
            host = self._host_node(char, tree, path, strict=False)
            if host is not None:
                mask = _square(host.pieces[i])
                if mask.any():
                    found.append((char, mask, host.pieces[i]))
                    seen.add(char)
                    if len(found) >= TYPICAL_HOSTS:
                        break
        return found

    def _consensus(self, place: str, operand: str) -> tuple[list[np.ndarray], bool] | None:
        """The shapes of an operand's pieces in a place, cut without this check, and whether they come
        from them; else its own glyph's alone (except for `COMBINING_PLACES`, whose enclosing form
        diverges from the standalone glyph); None for neither."""
        masks = [mask for _, mask, _ in self._memo(self._typical, (place, operand), lambda: self._fellows(place, operand))]
        if len(masks) >= TYPICAL_FEW:
            return masks, True
        if place in COMBINING_PLACES:
            # A lower-left enclosing form reshapes its glyph to sweep under the inner part
            # (e.g. ⿺風 in 颺 shifts 虫 left and extends its tail), so comparing against the
            # standalone glyph rejects valid hosts when fewer than `TYPICAL_FEW` cut.
            return None
        glyph = self.font.glyph(operand) if operand not in self.exclude and self.font.own(operand) else None
        return ([_square(glyph)], False) if glyph is not None else None

    def _kept(self, piece: Part, node: Node) -> bool:
        """Whether a piece keeps enough of its operand's own outlines to be it: a cut that gives 戈
        one outline of its four took the rest elsewhere."""
        own = self._outlines(node)
        return not own or KEPT * own <= len(piece.contours)

    def strokes(self, place: str, operand: str, *, stroke_grain: bool = False) -> Counter:
        """How many strokes (outlines) an operand's piece has, over the drawn characters holding it
        in `place`, each cut without this check; optionally only separate-stroke outlines."""
        def count() -> Counter:
            hosts, _ = self._index
            counts: Counter = Counter()
            usable = 0
            for char, tree, path, i in hosts.get((place, operand), []):
                if char in self.exclude:
                    continue
                if stroke_grain and (self.font.static or not self.font.own(char)):
                    continue
                found = self._host_node(char, tree, path, strict=False)
                if found is not None:
                    if stroke_grain and found.pieces[i].contours[0].measured:
                        continue
                    counts[len(found.pieces[i].contours)] += 1
                    usable += 1
                    if usable >= STROKE_HOSTS:
                        break
            return counts
        cache_key = (place, operand, "stroke") if stroke_grain else (place, operand)
        return self._memo(self._strokes, cache_key, count)

    def _door_agrees(self, node: Node, char: str) -> bool:
        """Whether `char`'s glyph can stand for `node`, or lend its cut of it, keeping a flat door
        the node asks for (`flat_doors.flat_door_agrees`). Only the part asked for counts: 掮 lends
        its 扌 whatever door its 肩 has."""
        return flat_doors.flat_door_agrees(self._style_name, key(node), char)

    def _shape_agrees(self, piece: Part, node: Node) -> bool:
        """Whether a piece draws the 儿, 小 or 円 its operand writes, not the shape a face may put there."""
        return not ((_has_top_er(node) and not self._er_agrees(piece, node))
                    or (_has_xiao(node) and not self._xiao_agrees(piece, node))
                    or (node == "円" and not draws_yen(_rings(piece.contours, [c.light for c in piece.contours]), piece.box)))

    def _host_node(self, char: str, tree: tuple, path: tuple, strict: bool = True) -> Host | None:
        """The node at `path`, cut using release contours, KanjiVG groups, or geometry."""
        def cut() -> Host | None:
            here = tree
            for step in path:
                here = here[1 + step]
            # 𥩚 (U+25A5A) draws 玄 (with final dot 丶) across faces, never the Kangxi taboo form 𤣥.
            if char == "𥩚" and "𤣥" in key(here):
                return None
            # Regular's 詼 joins the left dot of 火 to the sweep of 𠂇.
            if char == "詼" and here[0] == "⿸" and here[1] == "𠂇" and self.font.style.name == "regular":
                return None
            found = self._cut_host(char, tree, path, strict)
            if found is None or not strict:
                return found
            if isinstance(here, tuple) and len(here) - 1 == len(found.pieces) and not all(
                    self._shape_agrees(piece, child) for child, piece in zip(here[1:], found.pieces)):
                return None
            return found

        return self._memo(self._hosts, (char, key(tree), path, strict), cut)

    @cached_property
    def _er_threshold(self) -> float | None:
        """The foot width between this face's 儿 and 八, or None where it does not tell them apart."""
        if "儿" in self.exclude or "八" in self.exclude:
            return None
        try:
            er = self.font.glyph("儿")
            ba = self.font.glyph("八")
        except LookupError:
            return None
        if er is None or ba is None:
            return None
        a, b = _er_foot(er, er.box), _er_foot(ba, ba.box)
        if a is None or b is None or a - b < ER_GAP:
            return None
        return (a + b) / 2

    def _shu_agrees(self, part: Part, node: Node) -> bool:
        """Whether `part`, drawn for `node`, draws 朮 (𣎳+丶) rather than 术 (木+丶) when `node`
        explicitly writes 朮 on the right of ⿰. In faces where 朮 has more contours than 术
        (4 vs 2 in Woodblock, FangSong, Regular, Pen Writing), a glyph with at most 术's contour
        count in its right side draws 术, not 朮."""
        if not (isinstance(node, tuple) and len(node) == 3 and node[0] == "⿰"):
            return True
        rhs = node[2]
        if rhs != "朮" and rhs != ("⿺", "𣎳", "丶"):
            return True
        g_zhu, g_shu = self.font.glyph("朮"), self.font.glyph("术")
        if g_zhu is None or g_shu is None or len(g_zhu.contours) <= len(g_shu.contours):
            return True
        x0, _, x1, _ = part.box
        cut_x = x0 + 0.35 * (x1 - x0)
        right = sum(
            1 for c in part.contours
            if (float(c.light[:, 0].min()) + float(c.light[:, 0].max())) / 2 > cut_x
        )
        return right > len(g_shu.contours)

    @cached_property
    def _xiao_threshold(self) -> float | None:
        """The hook threshold between this face's 小 (hooked) and 𡭔 (hookless), or None where 小 has no hook."""
        if "小" in self.exclude:
            return None
        try:
            xiao = self.font.glyph("小")
        except LookupError:
            return None
        if xiao is None:
            return None
        a = _xiao_hook(xiao, xiao.box)
        if a is None or a < XIAO_GAP:
            return None
        straight = None
        if "𡭔" not in self.exclude:
            try:
                straight = self.font.glyph("𡭔")
            except LookupError:
                straight = None
        b = _xiao_hook(straight, straight.box) if straight is not None else None
        if b is not None and a - b >= XIAO_GAP:
            return (a + b) / 2
        if b is None:
            return a / 2
        return None

    def _xiao_agrees(self, part: Part, node: Node) -> bool:
        """Whether `part`, drawn for `node`, gives every 小 a leftward hook and every 𡭔 none."""
        if not _has_xiao(node):
            return True
        threshold = self._xiao_threshold
        if threshold is None:
            return True

        def check(piece: Part, child: Node, box: Box) -> bool:
            if isinstance(child, str):
                if child not in ("小", "𡭔"):
                    return True
                hook = _xiao_hook(piece, box)
                if hook is None:
                    return False
                return hook >= threshold if child == "小" else hook < threshold
            if not isinstance(child, tuple) or len(child) < 2:
                return True
            op = child[0]
            axis = AXIS.get(op)
            if axis is not None:
                children = child[1:]
                span = (box[axis + 2] - box[axis]) / len(children)
                for i, operand in enumerate(children):
                    if not _has_xiao(operand):
                        continue
                    sub = list(box)
                    if axis == 1:
                        sub[axis], sub[axis + 2] = box[axis + 2] - span * (i + 1), box[axis + 2] - span * i
                    else:
                        sub[axis], sub[axis + 2] = box[axis] + span * i, box[axis] + span * (i + 1)
                    if not check(piece, operand, tuple(sub)):
                        return False
                return True
            if len(child) == 3:
                inner = _xiao_enclosure_inner(op, box)
                if inner is not None and _has_xiao(child[2]):
                    return check(piece, child[2], inner)
            if op == "⿻":
                return all(not _has_xiao(operand) or check(piece, operand, box) for operand in child[1:])
            return True

        return check(part, node, part.box)

    @cached_property
    def _er_expects_curve(self) -> bool:
        """Whether this face's standalone 儿 draws its right stroke with curves."""
        if "儿" in self.exclude:
            return False
        try:
            er = self.font.glyph("儿")
        except LookupError:
            return False
        return er is not None and _er_curved(er, er.box) is True

    def _er_agrees(self, part: Part, node: Node) -> bool:
        """Whether `part`, drawn for `node`, gives its topmost 儿 the foot this face draws 儿 with:
        a 谷-top 八 or a 穴-top 八 in some faces has no foot and is no drawing of 儿, and a sharp
        pure-polygon L-corner (as in Plangothic's 𱦎) does not match a curved 儿."""
        if not _has_top_er(node):
            return True
        threshold = self._er_threshold
        if threshold is None:
            return True

        def check(piece: Part, child: Node, box: Box) -> bool:
            if isinstance(child, str):
                if child != "儿":
                    return True
                width = _er_foot(piece, box)
                if width is None or width < threshold:
                    return False
                if self._er_expects_curve and _er_curved(piece, box) is False:
                    return False
                return True
            if not isinstance(child, tuple):
                return True
            axis = AXIS.get(child[0])
            if axis is None or len(child) < 2:
                return True
            children = child[1:]
            span = (box[axis + 2] - box[axis]) / len(children)
            for i, operand in enumerate(children):
                if i and not isinstance(operand, tuple):
                    continue
                sub = list(box)
                if axis == 1:
                    sub[axis], sub[axis + 2] = box[axis + 2] - span * (i + 1), box[axis + 2] - span * i
                else:
                    sub[axis], sub[axis + 2] = box[axis] + span * i, box[axis] + span * (i + 1)
                if not check(piece, operand, tuple(sub)):
                    return False
            return True

        return check(part, node, part.box)

    def _top_er_hosts(self, op: str, siblings: list[Node], box: Box, placed: bool,
                      want: float, want_leaves: list[str], aspect: float) -> list[tuple[tuple, Host, int]]:
        """Compact footed 儿 cuts from glyphs that draw a flat top or middle 儿 (鎫, 沿, 船, 鉛),
        used when a face has no usable top-slot 儿 host (TW-Kai's 冏 and 詹 draw 八 and merge strokes)."""
        found_all: list[tuple[tuple, Host, int]] = []
        sibling_keys = [key(s) for s in siblings]
        for char, donor_op, donor_siblings, mode in _TOP_ER_DONORS:
            if char in self.exclude or not self.font.own(char):
                continue
            try:
                glyph = self.font.glyph(char)
            except LookupError:
                continue
            piece = _cut_top_er_donor(glyph, mode)
            if piece is None or not self._er_agrees(piece, "儿"):
                continue
            found = Host(char=char, pieces=[piece], frame=piece.box, gap=0.0, whole=False, op=donor_op)
            exact = donor_op == op and list(donor_siblings) == sibling_keys and char in self.japanese
            ratio = abs(math.log(max(sum(self.ink(s) for s in donor_siblings), 1) / max(want, 1)))
            if not exact and want_leaves:
                ratio += NEIGHBOUR_UNLIKE * (1 - _shared(want_leaves, [leaf for n in donor_siblings for leaf in _leaves(n)]))
            pb = piece.box
            shape = abs(math.log(((pb[2] - pb[0]) / max(pb[3] - pb[1], 1)) / aspect))
            size = abs(math.log(max(pb[2] - pb[0], 1) * max(pb[3] - pb[1], 1)
                                / max((box[2] - box[0]) * (box[3] - box[1]), 1)))
            s = Composer._stretch(pb, box)
            stretch_pen = 2.0 * math.log(s / STRETCH) if s > STRETCH else 0.0
            near = PLACED_NESTED if placed else 0.0
            score = (not exact, ratio + shape + 0.5 * size + stretch_pen + 0.1 + near
                     + FOREIGN_COST * (not self.font.own(char))
                     + UNJAPANESE_COST * (char not in self.japanese))
            found_all.append((score, found, 0))
        return found_all

    @cached_property
    def wrong_cuts(self) -> dict[str, frozenset[str]]:
        """host → the nodes `data/vocab/han-wrong-cuts.tsv` lists its cut of as wrong in this style's font."""
        style = getattr(getattr(self.font, "style", None), "name", None)
        out: dict[str, set[str]] = {}
        for name, char, node, *_ in read_rows("han-wrong-cuts.tsv"):
            if name == style:
                out.setdefault(char, set()).add(node)
        return {char: frozenset(nodes) for char, nodes in out.items()}

    def wrong_cut(self, char: str, tree: Node | None = None, path: tuple = ()) -> bool:
        """Whether a cut of `char` along `tree` down `path` passes through a node the table lists:
        a listed sequence of the character itself spoils every cut of it, however its operands are
        written out (鮐 cut as ⿰魚⿱厶口) and however deep, and every ㇯ taken out of it."""
        listed = self.wrong_cuts.get(char)
        if not listed:
            return False
        if self.sequences.get(char) in listed:
            return True
        if tree is None:
            return False
        node = tree
        for step in (None, *path):
            if step is not None:
                if not isinstance(node, tuple):
                    return False
                node = node[1 + step]
            if key(node) in listed:
                return True
        return False

    def _cut_host(self, char: str, tree: tuple, path: tuple, strict: bool) -> Host | None:
        if self.wrong_cut(char, tree, path):
            # A cut checked and found wrong in this font (Zhuque's 鰨 draws 魚's last dot and 𦐇 as one
            # outline): the host gives no piece of the node.
            return None
        if self.decompose is not None:
            node = tree
            for step in path:
                node = node[1 + step]
            own_var = self.font.own(char) and not self.font.static
            for found in self.decompose.host_nodes(char, tree, path):
                if (len(found.pieces) == len(node) - 1
                        and all(variant_witness_ok(p, n, self.font.glyph, _square)
                                for p, n in zip(found.pieces, node[1:]) if isinstance(n, str))
                        and (not own_var or all(self._kept(p, n) for p, n in zip(found.pieces, node[1:])))
                        and not self._traded(found.pieces, node[1:])
                        and (not strict or all(self._counted(p, node[0], k, n, char)
                                               for k, (p, n) in enumerate(zip(found.pieces, node[1:]))))):
                    return found
        if self.kvg is not None:
            found = self.kvg.host_node(char, tree, path)
            node = tree
            for step in path:
                node = node[1 + step]
            if (found is not None and all(self._kept(p, n) for p, n in zip(found.pieces, node[1:]))
                    and not self._traded(found.pieces, node[1:])
                    and (not strict or all(self._like_fellows(p, slot(node[0], k), n, char) for k, (p, n) in enumerate(zip(found.pieces, node[1:]))
                                           if isinstance(n, str)))):
                return found
        part, node = self.font.glyph(char), tree
        for step in path:
            cut = self._cut(part, node, strict, char)
            if cut is None:
                return None
            part, node = cut[0][step], node[1 + step]
        cut = self._cut(part, node, strict, char)
        if cut is None or self._traded(cut[0], node[1:]):
            return self._cover_stack_host(char, tree, path, strict)
        return Host(char, cut[0], part.box, cut[1], whole=not path, op=node[0])



    def _cover_stack_host(self, char: str, tree: tuple, path: tuple, strict: bool = True) -> Host | None:
        """A ⿳ whose middle is a cover, cut by region: the widest stroke is the cover, the
        units below it are the part under it, the rest the part above. Used when no axis cut
        separates the interlocking bands."""
        if path:
            return None
        node = tree
        if not isinstance(node, tuple) or len(node) != 4 or node[0] != "⿳":
            return None
        if not (isinstance(node[2], str) and node[2] in _STACK_COVERS):
            return None
        glyph = self.font.glyph(char)
        pieces = cover_stack_pieces(glyph)
        if pieces is None:
            return None
        operands = node[1:]
        if self._traded(pieces, operands):
            return None
        if not all(self._kept(piece, operand) for piece, operand in zip(pieces, operands)):
            return None
        if strict and not all(self._counted(piece, node[0], k, operand, char)
                              for k, (piece, operand) in enumerate(zip(pieces, operands))):
            return None
        if strict and not all(self._like_fellows(piece, slot(node[0], k), operand, char)
                              for k, (piece, operand) in enumerate(zip(pieces, operands))
                              if isinstance(operand, str)):
            return None
        gap = ((pieces[0].box[1] - pieces[1].box[3]) + (pieces[1].box[1] - pieces[2].box[3])) / 2
        return Host(char, pieces, glyph.box, gap, whole=True, op=node[0])

    def _traded(self, pieces: list[Part], operands: list[Node]) -> bool:
        """Whether pieces the variable font draws traded a stroke: one has fewer outlines than its
        operand is drawn with while another has more (囗's bottom stroke cut into ⺀㐅 in 図)."""
        if not all(p.contours and not p.contours[0].measured for p in pieces):
            return False
        expected = [self._own_outlines(n) for n in operands]
        if not all(expected):
            return False
        short = any(len(p.contours) < e for p, e in zip(pieces, expected))
        over = any(len(p.contours) > e for p, e in zip(pieces, expected))
        return short and over

    def alternatives(self, node: Node, place: str) -> list[str]:
        """What an operand may be drawn as in `place`: itself, then its positional forms there
        (王 on the left as 𤣩, 水 on the left as 氵)."""
        out = [key(node)]
        if isinstance(node, tuple) and key(node) in self.by_sequence:
            # A sequence that describes a drawn character may be found as that character (⿰生生 as 甡).
            node = self.by_sequence[key(node)]
            out.append(node)
        if isinstance(node, str):
            # The operand's own positional forms, then those of the character it is a variant of (王 of
            # 玉), as Japanese characters write them there: the table also lists Chinese simplified
            # forms (讠 beside 訁), which a Japanese font does not draw in these places.
            forms = []
            # A form the table places elsewhere stays as written: 氺, 水 at the bottom, is not 氵 on the left.
            placed = {where for _, where in radical_places().get(node, ())}
            bases = () if placed and place not in placed else self.bases.get(node, ())
            for base in (node, *bases):
                forms.extend(form for form, where in self.forms.get(base, []) if where == place and form not in out + forms)
            used = sorted((f for f in forms if self.usage[(place, f)] >= JAPANESE_USE), key=lambda f: -self.usage[(place, f)])
            out.extend(used)
        return out

    @cached_property
    def japanese(self) -> set[str]:
        """The characters with a Japanese sequence (`japanese_characters`)."""
        return japanese_characters()

    @cached_property
    def usage(self) -> Mapping[tuple[str, str], int]:
        """(position, operand) → how many characters with a Japanese sequence write that operand
        there, counted for a position when it is first asked about."""
        return _Usage(self._index[0], self.japanese)

    @cached_property
    def bases(self) -> dict[str, list[str]]:
        """variant → the characters the table gives it as a radical variant of: 王 → [玉]."""
        out: dict[str, list[str]] = {}
        for char, forms in self.forms.items():
            for form, _ in forms:
                out.setdefault(form, []).append(char)
        return out

    #: Kangxi 羽 (two slant-left strokes per wing): IVS U+E0100, SVS U+FE00, and U+FA1E.
    _KANGXI_YU = yu_forms.KANGXI_YU
    _KANGXI_YU_TOP_DONORS = yu_forms.KANGXI_YU_TOP_DONORS

    def _raw_own_glyph(self, char: str) -> Part | None:
        if char in self.exclude or not self.font.own(char):
            return None
        return self.font.glyph(char)

    def _door_form(self, op: str, node: Node) -> Part | None:
        """戶 or 户 raised over the part it frames, in a face whose cuts draw another door."""
        style = getattr(getattr(self.font, "style", None), "name", None) or "sans"
        frame = door_frames.door_frame(style, node) if op == "⿸" else None
        glyph = self._raw_own_glyph(node) if frame is not None else None
        return door_frames.raised_door(Part, glyph, frame) if glyph is not None else None

    def _yu_form_glyph(self, char: str) -> tuple[Part, str] | None:
        """Differentiated standalone 羽 (冫 ticks) vs Kangxi 羽 (羽󠄀/羽︀/羽, ノノ slants) on brush faces."""
        if not (yu_forms.is_plain_yu(char) or yu_forms.is_kangxi_yu(char)):
            return None
        style = getattr(getattr(self.font, "style", None), "name", None) or "sans"
        if style in ("sans", "serif") or "羽" in self.exclude:
            return None
        if yu_forms.is_plain_yu(char):
            if style != "woodblock":
                return None
            part = yu_forms.twin_xi_wings(Part, self._raw_own_glyph("习"), top=False)
            return (part, "习") if part is not None else None
        if style == "woodblock":
            own = self._raw_own_glyph("羽")
            return (own, "羽") if own is not None else None
        if style == "fangsong":
            part = yu_forms.twin_xi_slants(Part, self._raw_own_glyph("习"), self._raw_own_glyph("彡"))
            return (part, "习") if part is not None else None
        if style == "regular":
            part = yu_forms.swap_yu_inners(Part, self._raw_own_glyph("羽"), self._raw_own_glyph("彡"), "slants")
            return (part, "羽") if part is not None else None
        if style == "pen-writing":
            part = yu_forms.yu_slants_from_tick(Part, self._raw_own_glyph("羽"))
            return (part, "羽") if part is not None else None
        return None

    def _kangxi_yu_top_cut(self, box: Box, pen_writing: bool = False) -> tuple[Host, int] | None:
        """Top-position Kangxi 羽 cut from native 翣 or 羿 (whose top 羽 draws the slant-left form)."""
        donors = yu_forms.PEN_KANGXI_YU_TOP_DONORS if pen_writing else self._KANGXI_YU_TOP_DONORS
        min_contours = 2 if pen_writing else 6
        best: tuple[Host, int] | None = None
        best_stretch = float("inf")
        for char, min_y in donors:
            glyph = self._raw_own_glyph(char)
            if glyph is None:
                continue
            top = [c for c in glyph.contours if c.light[:, 1].min() > min_y]
            if len(top) < min_contours:
                continue
            piece = Part(top)
            if piece.box[2] - piece.box[0] <= 500 or piece.box[3] - piece.box[1] <= 200:
                continue
            stretch = self._stretch(piece.box, box)
            if stretch < best_stretch:
                best_stretch = stretch
                best = (Host(char, [piece], glyph.box, 0.0, whole=True, op="⿱"), 0)
        return best

    def _yu_host_cut(self, op: str, index: int, node: str, siblings: list[Node], box: Box,
                     placed: bool) -> tuple[bool, tuple[Host, int] | None]:
        """Differentiated 羽 (冫) and Kangxi 羽 (ノノ) host cuts across all six faces and positions.
        Returns `(True, cut)` to short-circuit `_host()` (`cut` may be `None` to fall back to standalone),
        or `(False, None)` to let ordinary `_host()` ranking run."""
        style = getattr(getattr(self.font, "style", None), "name", None) or "sans"
        is_top = op in ("⿱", "⿳") and index == 0
        is_flat = op in ("⿱", "⿳")
        plain_set = yu_forms.plain_yu_host_set(style)
        if yu_forms.is_kangxi_yu(node):
            if is_top:
                if style in ("sans", "serif", "pen-writing"):
                    return (True, self._kangxi_yu_top_cut(box, pen_writing=(style == "pen-writing")))
                if style == "fangsong":
                    piece = yu_forms.twin_xi_slants(Part, self._raw_own_glyph("习"), self._raw_own_glyph("彡"), top=True)
                    return (True, (Host("习", [piece], piece.box, 0.0, whole=True, op="⿱"), 0) if piece is not None else None)
                if style == "regular":
                    piece = yu_forms.swap_yu_inners(Part, self._raw_own_glyph("羿"), self._raw_own_glyph("彡"), "slants", 350.0)
                    return (True, (Host("羿", [piece], piece.box, 0.0, whole=True, op="⿱"), 0) if piece is not None else None)
                # woodblock: native top-羽 hosts already draw Kangxi ノノ.
                ranked = self._ranked(op, index, "羽", siblings, box, placed)
                if ranked:
                    return (True, (ranked[0][1], ranked[0][2]))
                if style == "woodblock":
                    yi = self._raw_own_glyph("羿")
                    top = [c for c in yi.contours if float(c.light[:, 1].min()) > 410.0] if yi is not None else []
                    if len(top) >= 2:
                        piece = Part(top)
                        return (True, (Host("羿", [piece], yi.box, 0.0, whole=True, op="⿱"), 0))
                return (True, None)
            if style == "woodblock":
                ranked = self._ranked(op, index, "羽", siblings, box, placed)
                return (True, (ranked[0][1], ranked[0][2]) if ranked else None)
            if plain_set is not None:
                for _, host, part_i in self._ranked(op, index, "羽", siblings, box, placed):
                    if host.char not in plain_set:
                        return (True, (host, part_i))
                return (True, None)
            return (True, None)
        if yu_forms.is_plain_yu(node):
            if style == "woodblock":
                piece = yu_forms.twin_xi_wings(Part, self._raw_own_glyph("习"), top=is_flat)
                return (True, (Host("习", [piece], piece.box, 0.0, whole=True, op=op), 0) if piece is not None else None)
            if style == "fangsong" and is_top:
                piece = yu_forms.twin_xi_wings(Part, self._raw_own_glyph("习"), top=True)
                return (True, (Host("习", [piece], piece.box, 0.0, whole=True, op="⿱"), 0) if piece is not None else None)
            if style == "pen-writing" and is_top:
                cui = self._raw_own_glyph("翠")
                top = [c for c in cui.contours if float(c.light[:, 1].min()) > 440.0] if cui is not None else []
                if len(top) >= 6:
                    piece = Part(top)
                    return (True, (Host("翠", [piece], cui.box, 0.0, whole=True, op="⿱"), 0))
                return (True, None)
            if plain_set is not None:
                for _, host, part_i in self._ranked(op, index, "羽", siblings, box, placed):
                    if host.char in plain_set:
                        return (True, (host, part_i))
                return (True, None)
        return (False, None)

    def _fragment(self, node: Node, piece: Part) -> bool:
        """Whether a cut keeps only a scrap of `node`: fewer outlines than the face's own glyph of it,
        and under `FRAGMENT` of their points. FangSong's 錢 joins its two 戈, and the cut of one is its dot."""
        if not isinstance(node, str) or not piece.contours or node in self.exclude:
            return False
        own = self.font.glyph(node) if self.font.has(node) else None
        if own is None or len(piece.contours) >= len(own.contours):
            return False
        return sum(len(c.light) for c in piece.contours) < FRAGMENT * sum(len(c.light) for c in own.contours)

    def _you_host_cut(self, op: str, index: int, node: Node, siblings: list[Node], box: Box,
                      placed: bool) -> tuple[Host, int] | None:
        """The cut 又 takes in this place with the Korean entry attached, where `node` is the hooked 又."""
        from .you_chain import PARTS, hook_piece, is_you_chain

        if not is_you_chain(node) or self.exclude.intersection(PARTS):
            return None
        first, stroke = self._host(op, index, "又", siblings, box, placed), self._rising_stroke()
        if first is None or stroke is None:
            return None

        # On the left 乀 may be a short 丶 below the bar. Elsewhere it meets the bar, as the whole glyph's does.
        left, within = index == 0 and op in ("⿰", "⿲"), index == 1 and op == "⿸"

        def cuts():
            yield first
            # A cut that stops 丶 just short of the bar takes no entry: the next closest is tried.
            for _, host, i in self._ranked(op, index, "又", siblings, box, placed) if left else ():
                if self._stretch(host.pieces[i].box, box) <= STRETCH:
                    yield host, i

        for host, i in cuts():
            if (piece := hook_piece(host.pieces[i], stroke, self._style_name, left, within)) is not None:
                return replace(host, pieces=[*host.pieces[:i], piece, *host.pieces[i + 1:]]), i
        return None

    def _host(self, op: str, index: int, node: Node, siblings: list[Node], box: Box,
              placed: bool = False) -> tuple[Host, int] | None:
        """The drawn part closest to what `node` needs at `index` of `op` inside `box`: written as the
        operand or a positional form of it, beside siblings that hold about as much ink, at about
        the size and proportions of `box`. With `placed`, `box` is in the em, and a part a character
        draws at its top level close to that very box is preferred: it needs the least scaling."""
        # 戶 and 户 frame a part as themselves: a face's cuts of one can draw the other's top.
        door = self._door_form(op, node) if self.hosted and index == 0 else None
        if door is not None:
            return Host(node, [door], door.box, 0.0, whole=True, op=op), 0
        if self.hosted and isinstance(node, str) and (yu_forms.is_kangxi_yu(node) or yu_forms.is_plain_yu(node)):
            handled, cut = self._yu_host_cut(op, index, node, siblings, box, placed)
            if handled:
                return cut
        if self.hosted and (hooked := self._you_host_cut(op, index, node, siblings, box, placed)) is not None:
            return hooked
        ranked = [r for r in self._ranked(op, index, node, siblings, box, placed)
                  if not self._fragment(node, r[1].pieces[r[2]])]
        if not ranked:
            if node == "𮝾" and not self.font.has("𮝾") and not any(ch in self.exclude for ch in ("𮝾", "辰", "丨")):
                gun = self.font.glyph("丨")
                chen_found = self._host(op, index, "辰", siblings, box, placed) if gun is not None else None
                if chen_found is not None and gun is not None:
                    chen_host, chen_i = chen_found
                    bridged = self._bridge_chen_to_2e77e(chen_host.pieces[chen_i], gun)
                    if bridged is not None:
                        pieces = list(chen_host.pieces)
                        pieces[chen_i] = bridged
                        return replace(chen_host, pieces=pieces), chen_i
            return None
        # A composite body carries a face's own joins and stroke forms. Prefer a native
        # cut that fits over an inexact fallback, before recording reranking positions.
        if (op in AXIS and isinstance(node, tuple) and AXIS.get(node[0]) == AXIS[op]
                and ranked[0][0][0] and not self.font.own(ranked[0][1].char)):
            native = [r for r in ranked if self.font.own(r[1].char)
                      and self._stretch(r[1].pieces[r[2]].box, box) <= STRETCH]
            if native:
                ranked = native
        if placed and index == 1:
            self._root_ranks = [float(score[1]) for score, _, _ in ranked[:RERANK + 1]]
            if 0 < self._rank_pick < len(ranked):
                return ranked[self._rank_pick][1], ranked[self._rank_pick][2]
        best_host, best_i = ranked[0][1], ranked[0][2]
        if op in AXIS and isinstance(node, str) and node not in self.exclude:
            glyph_fn = getattr(self.font, "glyph", None)
            own = glyph_fn(node) if glyph_fn is not None else None
            if own is not None:
                host_stretch = self._stretch(best_host.pieces[best_i].box, box)
                own_stretch = self._stretch(own.box, box)
                if host_stretch > STRETCH and own_stretch <= STRETCH and own_stretch < host_stretch:
                    return None
        return best_host, best_i

    def _left_frames(self, op: str, entries: list[tuple], written: str | None = None) -> dict[str, Host]:
        """For a frame none of whose cuts is sound, its uncut hosts with what stays of their glyph when
        the strokes of the part they hold are taken out: Zhuque Fangsong joins 木 to 𢦏 in 栽 and 火 to
        屵 in 炭, which leaves these frames no cut of their own. Only the first few are read."""
        framed = ((char, tree, path) for char, tree, path, i in entries
                  if not path and i == 0 and tree[0] == op and len(tree) == 3 and char not in self.exclude
                  and self.font.own(char))
        listed = ((char, key(tree[2])) for char, tree, path in islice(framed, FRAMES_TRIED)
                  if self._host_node(char, tree, path) is None)
        stacked = self._stacked_frames(op, written) if written is not None else []
        found: dict[str, Host] = {}
        if stacked and written not in self.exclude and self.font.own(written):
            # The face's own glyph of such a stack is the frame itself, and is drawn as before.
            return found
        for hosts in (stacked, listed):
            for char, held in islice(hosts, FRAMES_READ):
                left = self._memo(self._frames_left, (char, held), lambda char=char, held=held: self._frame_left(char, held))
                if left is not None:
                    found[char] = Host(char, [left], self.font.glyph(char).box, 0.0, whole=True, op=op, left=held)
                    if len(found) == FRAMES_ENOUGH:
                        break
            if found:
                break
        return found

    def _open_frame(self, op: str, children: list[Node], box: Box, held: Box, region: Box, placed: bool) -> tuple[Host, int] | None:
        """Of the frames hosts leave (`_left_frames`), the closest that opens as far as the box the part
        it holds is given: Fangsong 虎 leaves 虍 low over its 几, and 膚 leaves it open for a tall part
        like 言."""
        best, most = None, 0.0
        for _, host, i in self._ranked(op, 0, children[0], children[1:], box, placed):
            piece = host.pieces[i]
            if not host.left or self._stretch(piece.box, box) > STRETCH:
                continue
            room = self._room(op, [Placed(piece, piece.box, box, native=self.ink(host.char), origin=f"learned {host.char}")], region)
            share = _within(held, room) if room is not None else 0.0
            if share >= FRAME_OPEN:
                return host, i
            if share > most:
                best, most = (host, i), share
        return best

    def _stacked_frames(self, op: str, written: str) -> list[tuple[str, str]]:
        """The hosts that write a frame's head over the rest of it, each with the part it holds: 屵 is 山
        over 厂, so 岸 (⿱山厈) and 崖 (⿱山厓) draw it round 干 and 圭. They come before the hosts listed
        for it, as 炭 draws 𠂇 below its 山."""
        def parsed(node: Node) -> Node | None:
            if not isinstance(node, str):
                return node
            try:
                return parse(self.sequences[node]) if node in self.sequences else None
            except ValueError:
                return None

        frame = None if op in AXIS or op == "⿺" else parsed(written)
        if not (isinstance(frame, tuple) and len(frame) == 3 and frame[0] == "⿱" and all(isinstance(n, str) for n in frame[1:])):
            return []
        out = []
        for char, tree, path, i in self._index[0].get(("T", frame[1]), []):
            if path or i != 0 or tree[0] != "⿱" or len(tree) != 3 or char in self.exclude or not self.font.own(char):
                continue
            rest = parsed(tree[2])
            if isinstance(rest, tuple) and len(rest) == 3 and rest[0] == op and rest[1] == frame[2]:
                out.append((char, key(rest[2])))
        return out

    def _frame_left(self, char: str, held: str) -> Part | None:
        """`char`'s glyph without the part it holds, or None where KanjiVG does not name that part in it."""
        if self.kvg is None or self.wrong_cut(char):
            return None
        return self.kvg.less(char, held) or self.kvg.less_overlap(char, held)

    def _ranked(self, op: str, index: int, node: Node, siblings: list[Node], box: Box,
                placed: bool = False) -> list[tuple[tuple, Host, int]]:
        """Every host `_host` weighs, best first, for the first form of the operand that has any."""
        if not self.hosted:
            return []
        hosts, _ = self._index
        want = sum(self.ink(s) for s in siblings)
        # The components a host's neighbours share with this part's (士 and 冖 of ⿳士冖一 for ⿱士冖).
        want_leaves = [leaf for s in siblings for leaf in _leaves(s)]
        aspect = (box[2] - box[0]) / max(box[3] - box[1], 1)
        # The hand 𠂇 of 右 is not that of 左: where KanjiVG tells which this one is, it comes only
        # from hosts KanjiVG shows writing the same (布's from 右 or 有, never 友 or the unlisted 㔫).
        hand = None
        if node == "𠂇":
            drawn = (op, *siblings[:index], node, *siblings[index:])
            # Never from the record of a character being redrawn to test: it would choose by itself.
            char = self.by_sequence.get(key(drawn), "")
            hand = self.hands.get(char) if char not in self.exclude else None
        from .stroke_chain import STROKE_ALIASES
        stroke_key = lambda n: STROKE_ALIASES.get(key(n), key(n)) if _is_stroke(node) else key(n)
        def weighed(candidates: list, facing: bool = False, empty_slot: bool = False,
                    frames: dict[str, Host] | None = None) -> list[tuple[tuple, Host, int]]:
            scored = []
            for (char, tree, path, i), alien in candidates:
                if char in self.exclude or not self._door_agrees(node, char):
                    continue
                here = tree
                for step in path:
                    here = here[1 + step]
                if hand is not None and self.hands.get(self.by_sequence.get(key(here), char if not path else "")) != hand:
                    continue
                others = [n for k, n in enumerate(here[1:]) if k != i]
                exact = here[0] == op and [stroke_key(n) for n in others] == [stroke_key(s) for s in siblings]
                # A host beside the very same parts is first only if Japan writes it: the simplified
                # 摇 holds 䍃 beside 扌 as 搖 does, drawn to the Chinese design. A single
                # native stroke has no regional component form to substitute.
                exact = exact and (char in self.japanese or (_is_stroke(node) and self.font.own(char)))
                ratio = abs(math.log(max(sum(self.ink(s) for s in others), 1) / max(want, 1)))
                if not exact and want_leaves:
                    ratio += NEIGHBOUR_UNLIKE * (1 - _shared(want_leaves, [leaf for n in others for leaf in _leaves(n)]))
                scored.append((not exact, alien, ratio, len(path), char, tree, path, i))
            found_all = []
            # As many hosts the variable font draws as others: where most hosts of a part are
            # characters only a fallback font draws (辶 round heavy parts), `FOREIGN_COST` still
            # weighs the font's own against them.
            ordered = sorted(scored, key=lambda r: r[:4])
            limit = 32 if placed else 16
            own_all = [r for r in ordered if self.font.own(r[4])]
            foreign_all = [r for r in ordered if not self.font.own(r[4])]

            def score_candidate(row):
                exact, alien, ratio, depth, char, tree, path, i = row
                found = self._host_node(char, tree, path) if frames is None else frames[char]
                if found is None:
                    return None
                if place in ("M", "C") and getattr(found, "op", "") == op and i == 1:
                    b, fr = found.pieces[i].box, found.frame
                    ax = 1 if place == "M" else 0
                    span = fr[ax + 2] - fr[ax]
                    if span > 0 and (
                        (b[ax + 2] >= fr[ax + 2] - 0.02 * span and b[ax] > fr[ax] + 0.5 * span)
                        or (b[ax] <= fr[ax] + 0.02 * span and b[ax + 2] < fr[ax] + 0.5 * span)
                    ):
                        return None
                if alien:
                    need = self._outlines(node)
                    count = len(found.pieces[i].contours)
                    if empty_slot:
                        if need and (count < INSTANCE_KEPT * need or count > need + EXTRA_OUTLINES):
                            return None
                    elif count != need:
                        return None
                piece = found.pieces[i].box
                shape = abs(math.log(((piece[2] - piece[0]) / max(piece[3] - piece[1], 1)) / aspect))
                size = abs(math.log(max(piece[2] - piece[0], 1) * max(piece[3] - piece[1], 1)
                                    / max((box[2] - box[0]) * (box[3] - box[1]), 1)))
                s = Composer._stretch(piece, box)
                if empty_slot:
                    placed_box = box
                    host_op = getattr(found, "op", "")
                    same_slot = not host_op or slot(host_op, i) == place
                    if placed and found.whole and op in AXIS and same_slot and not HOST_SNAP < s <= HOST_EXTENT:
                        across = 1 - AXIS[op]
                        placed_box = tuple(piece[k] if k % 2 == across else box[k] for k in range(4))
                    if Composer._stretch(piece, placed_box) > STRETCH:
                        return None
                stretch_pen = 2.0 * math.log(s / STRETCH) if s > STRETCH else 0.0
                near = 0.0
                if placed:
                    # A piece from the facing side stands across the em from its box wherever it is drawn.
                    near = (float(np.mean(np.abs(np.array(piece) - np.array(box)))) / PLACED_UNITS if found.whole and not facing
                            else PLACED_NESTED)
                return ((exact, ratio + shape + 0.5 * size + stretch_pen + 0.1 * depth + near + KIN_COST * alien
                         + FOREIGN_COST * (not self.font.own(found.char))
                         + UNJAPANESE_COST * (found.char not in self.japanese)), found, i)

            for row in sorted(own_all[:limit] + foreign_all[:limit], key=lambda r: r[:4]):
                entry = score_candidate(row)
                if entry is not None:
                    found_all.append(entry)
            # When the top `limit` own hosts all fail to cut (e.g. heavy-sibling ⿺風 hosts),
            # continue scanning a bounded tail of own hosts until we recover valid native cuts.
            if len(own_all) > limit and not any(self.font.own(f.char) for _, f, _ in found_all):
                extra_own = 0
                for row in own_all[limit : limit + 64]:
                    entry = score_candidate(row)
                    if entry is not None:
                        found_all.append(entry)
                        extra_own += 1
                        if extra_own >= 4:
                            break
            return found_all

        place = slot(op, index)
        facing = FACING_PLACES.get(place)

        def finalize(found_all: list[tuple[tuple, Host, int]], written: str | None = None) -> list[tuple[tuple, Host, int]]:
            native_logs = [math.log(max(f.pieces[k].box[2] - f.pieces[k].box[0], 1) / max(f.pieces[k].box[3] - f.pieces[k].box[1], 1))
                           for _, f, k in found_all if self.font.own(f.char)]
            if len(native_logs) >= 3:
                consensus = float(np.median(native_logs))
                target_log = math.log(aspect)
                adjusted = []
                for score, f, k in found_all:
                    b = f.pieces[k].box
                    cut_log = math.log(max(b[2] - b[0], 1) / max(b[3] - b[1], 1))
                    pen = (0.35 * abs(cut_log - consensus)
                           if abs(cut_log - target_log) > abs(consensus - target_log) else 0.0)
                    adjusted.append(((score[0], score[1] + pen), f, k))
                found_all = adjusted
            ordered = sorted(found_all, key=lambda r: r[0])
            complete_native = getattr(self, "_complete_native", None)
            ranked = complete_native(ordered, written, place) if complete_native is not None else ordered
            return self._native_shapes(ranked)

        strokes_along = getattr(self, "_strokes_along", None)
        for written in self.alternatives(node, place):
            kin = KIN_PLACES.get(place)
            candidates = [(entry, False) for entry in hosts.get((place, written), [])]
            if _is_stroke(node) and written == key(node):
                canonical = STROKE_ALIASES.get(written, written)
                aliases = {canonical, *(a for a, b in STROKE_ALIASES.items() if b == canonical)} - {written}
                candidates += [(entry, False) for alias in sorted(aliases)
                               for entry in hosts.get((place, alias), [])]
            if kin:
                # Few characters hold a part inside a half-enclosure; many write it whole where it
                # stands the same way (頁 on the right for 題's lower right).
                candidates += [(entry, True) for entry in hosts.get((kin, written), [])[:KIN_HOSTS]]
            found_all = weighed(candidates)
            if written == "儿" and place == "T":
                own_found = [row for row in found_all if self.font.own(row[1].char)]
                if len(own_found) < TYPICAL_FEW:
                    have = {row[1].char for row in found_all}
                    cave = []
                    for entry in hosts.get(("B", "儿"), []):
                        char, tree, path, idx = entry
                        if char in have or not self.font.own(char):
                            continue
                        here = tree
                        for step in path:
                            here = here[1 + step]
                        if isinstance(here, tuple) and here[0] == "⿱" and len(here) == 3 and here[1] == "宀":
                            cave.append((entry, False))
                    if cave:
                        found_all = found_all + weighed(cave)
                if not found_all:
                    found_all = self._top_er_hosts(op, siblings, box, placed, want, want_leaves, aspect)
            if facing and found_all and not any(self.font.own(f.char) for _, f, _ in found_all):
                if strokes_along is not None and strokes_along(written, PLACE_AXIS.get(place)):
                    return []
                found_all += weighed([(entry, True) for entry in hosts.get((facing, written), [])
                                      if self.font.own(entry[0])][:KIN_HOSTS], facing=True)
                local = [row for row in found_all if self.font.own(row[1].char) and row[1].char in self.japanese]
                found_all = local or found_all
            kept = finalize(found_all, written) if found_all else []
            if index == 0 and op in ENCLOSE and not any(self.font.own(f.char) for _, f, _ in kept):
                entries = hosts.get((place, written), [])
                left = self._left_frames(op, entries, written)
                if left:
                    # 岸 (⿱山厈) holds 干 in 屵, whatever its own sequence reads.
                    rows = [((char, (op, written, parse(host.left)), (), 0), False) for char, host in left.items()]
                    kept_left = finalize(weighed(rows, frames=left), written)
                    if kept_left:
                        return kept_left
            if (op in ENCLOSE and isinstance(node, str) and self.font.own(node) and found_all
                    and not any(self.font.own(f.char) for _, f, _ in found_all)):
                # In or round an enclosure only fallback glyphs hold it: the font's own glyph keeps
                # its design, where theirs draws another (人 in 𱎠 for 囚, 井 in 𡈇 for 囲).
                return []
            if kept:
                return kept
        # When no positional alternative yields any usable cut in `place`, borrow native cuts from
        # non-sided, non-enclosing places (e.g. R, B, ⿺1) rather than collapsing to a squeezed square glyph.
        stroked_fn = getattr(self, "stroked", None)
        if (facing and facing not in SIDED_PLACES and op not in ENCLOSE
                and isinstance(node, str)
                and not (stroked_fn is not None and stroked_fn(node))
                and not (strokes_along is not None and strokes_along(node, PLACE_AXIS.get(place)))):
            written = key(node)
            places_map = getattr(self, "_places", None)
            extra_places = [facing]
            if places_map is not None:
                for p, w in places_map.get(written, ()):
                    if (w == written and p != facing and p not in SIDED_PLACES
                            and p not in ENCLOSING_PLACES and p not in COMBINING_PLACES
                            and not p.startswith("⿻") and p not in extra_places):
                        extra_places.append(p)
            cand_rows = []
            for p in extra_places:
                cand_rows += [(entry, True) for entry in hosts.get((p, written), [])
                              if self.font.own(entry[0]) and not under_halberd(p, entry[1], entry[2])][:KIN_HOSTS]
            found_all = weighed(cand_rows, facing=True, empty_slot=True)
            if found_all:
                kept = finalize(found_all, written)
                if kept:
                    return kept
        return []

    def _strokes_along(self, ch: str, axis: int | None) -> bool:
        """Whether the face's own glyph of `ch` consists solely of strokes running along `axis`
        (level strokes in a row, upright ones in a stack), each no thicker than `ACROSS_THICK`."""
        own = getattr(self.font, "own", None)
        if not isinstance(ch, str) or axis is None or not (own is not None and own(ch)) or ch in self.exclude:
            return False
        glyph_fn = getattr(self.font, "glyph", None)
        glyph = glyph_fn(ch) if glyph_fn is not None else None
        if glyph is None or not glyph.contours:
            return False
        for contour in glyph.contours:
            pts = contour.light
            box = (float(pts[:, 0].min()), float(pts[:, 1].min()),
                   float(pts[:, 0].max()), float(pts[:, 1].max()))
            along = box[2 + axis] - box[axis]
            thick = box[3 - axis] - box[1 - axis]
            if not (along > 0 and thick <= ACROSS_THICK * along):
                return False
        return True

    def _complete_native(
        self,
        ranked: list[tuple[tuple, Host, int]],
        written: str | None = None,
        place: str | None = None,
    ) -> list[tuple[tuple, Host, int]]:
        """Reject isolated truncated native cuts missing strokes vs standalone without peer consensus
        (such as 雽's 乎 missing top 丿, or 厴's 甲 missing an interior stroke)."""
        if not (
            isinstance(written, str)
            and len(written) == 1
            and place is not None
            and place not in COMBINING_PLACES
            and place not in ENCLOSING_PLACES
            and not place.startswith(OVERLAY)
            and written not in self.exclude
            and self.font.own(written)
        ):
            return ranked
        ref = self.font.glyph(written)
        if ref is None or not ref.contours or ref.contours[0].measured:
            return ranked
        ref_mask = _square(ref, 64)
        ref_total = int(ref_mask.sum())
        if ref_total <= 0:
            return ranked
        ref_exp = _grown_mask(ref_mask, 2)
        own_rows = [row for row in ranked if self.font.own(row[1].char)]
        own_masks = [
            (row[1].char, m, int(m.sum()))
            for row in own_rows
            for m in (_square(row[1].pieces[row[2]], 64),)
            if m.any()
        ]
        bad_own: set[int] = set()
        for row in own_rows:
            piece = row[1].pieces[row[2]]
            if not (piece.contours and not piece.contours[0].measured and len(piece.contours) < len(ref.contours)):
                continue
            m = _square(piece, 64)
            total = int(m.sum())
            if not total:
                bad_own.add(id(row))
                continue
            g = _grown_mask(m, 2)
            missing_frac = float((ref_mask & ~g).sum()) / ref_total
            extra_frac = float((m & ~ref_exp).sum()) / total
            # Reject outer-stroke truncation (missing > 20% + shifted/stretched extra > 15%)
            # or severe interior-stroke loss inside the same bounding box (missing > 25%).
            if not ((missing_frac > TYPICAL_GLYPH and extra_frac > 0.15) or missing_frac > 0.25):
                continue
            # Keep legitimate positional variants supported by another native peer.
            peer_agrees = any(
                float((pm & ~g).sum()) / pt <= 0.15
                for pch, pm, pt in own_masks
                if pch != row[1].char
            )
            if not peer_agrees:
                bad_own.add(id(row))
        return [row for row in ranked if id(row) not in bad_own] if bad_own else ranked

    def _native_shapes(self, ranked: list[tuple[tuple, Host, int]]) -> list[tuple[tuple, Host, int]]:
        """Reject a fallback cut missing structure or carrying a detached bar absent from native cuts.
        A finer mask catches the horizontal taken from 鬲 into 羔 in 𩱋 and missing parts like 宀 in 𦈅."""
        own_rows = [row for row in ranked if self.font.own(row[1].char)]
        if len(own_rows) == 1:
            _, host, i = own_rows[0]
            piece = host.pieces[i]
            ref = self.font.glyph(host.operand(i)) if hasattr(host, "operand") else None
            if ref is not None and len(ref.contours) == 1 and len(piece.contours) > 1:
                boxes = [c.box for c in piece.contours]
                main = max(boxes, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]))
                main_area = (main[2] - main[0]) * (main[3] - main[1])
                if any(
                    b is not main
                    and (b[2] - b[0]) * (b[3] - b[1]) < 0.12 * main_area
                    and max(0.0, min(b[2], main[2]) - max(b[0], main[0])) < 0.25 * max(b[2] - b[0], 1.0)
                    for b in boxes
                ):
                    ranked = [row for row in ranked if row is not own_rows[0]]
        native = [_square(host.pieces[i], 64) for _, host, i in ranked if self.font.own(host.char)]
        if not native or all(self.font.own(host.char) for _, host, _ in ranked):
            return ranked
        references = [(mask, _grown_mask(mask, 2), int(mask.sum())) for mask in native if mask.any()]
        if not references:
            return ranked
        kept = []
        for row in ranked:
            _, host, i = row
            if self.font.own(host.char):
                kept.append(row)
                continue
            piece = host.pieces[i]
            mask = _square(piece, 64)
            total = int(mask.sum())
            if not total:
                continue
            grown = _grown_mask(mask, 2)
            agrees = False
            complete = False
            for reference, expanded, ref_total in references:
                extra_frac = float((mask & ~expanded).sum()) / total
                missing_frac = float((reference & ~grown).sum()) / ref_total
                if extra_frac <= TYPICAL_EXTRA and missing_frac <= TYPICAL_GLYPH:
                    agrees = True
                    break
                if missing_frac <= TYPICAL_GLYPH and not (
                    missing_frac > TYPICAL_EXTRA and extra_frac + missing_frac > TYPICAL_EXTRA + TYPICAL_GLYPH
                ):
                    complete = True
            if agrees or (complete and not _extra_bar(piece, mask, [expanded for _, expanded, _ in references])):
                kept.append(row)
        return kept

    def _template(self, op: str, children: list[Node], region: Box, absolute: bool = False) -> tuple[Host, list[bool]] | None:
        """A drawn character with a node of `op` whose operands are most like `children`, cut into
        them: its layout is a type designer's balance for operands like these. Each flag says
        whether that operand is written there as the target writes it, so its piece is used as is."""
        if not self.hosted:
            return None
        _, templates = self._index
        places = [slot(op, i) for i in range(len(children))]
        wanted = [set(self.alternatives(c, p)) for c, p in zip(children, places)]
        inks = [max(self.ink(c), 1) for c in children]
        aspects = [self.aspect(c) for c in children]
        aspect = (region[2] - region[0]) / max(region[3] - region[1], 1)
        scored = []
        # Many teachers share operands. Their metrics have the same exclusion context throughout
        # this scan, and their dependencies have already reached its enclosing memo frame.
        metrics = {}
        for char, tree, path in templates.get(op, []):
            if char in self.exclude:
                continue
            here = tree
            for step in path:
                here = here[1 + step]
            if len(here) != len(children) + 1:
                continue
            same = [key(t) in w and self._door_agrees(c, char) for t, w, c in zip(here[1:], wanted, children)]
            if len(children) > 2 and not any(same):
                # Three operands all unlike the teacher's are better shared as `SHARES` has it.
                continue
            gaps = []
            for t, i, a in zip(here[1:], inks, aspects):
                if t not in metrics:
                    metrics[t] = max(self.ink(t), 1), self.aspect(t)
                ink, natural_aspect = metrics[t]
                gaps.append((abs(math.log(ink / i)), abs(math.log(natural_aspect / a))))
            if any(not s and max(g) > math.log(UNLIKE) for s, g in zip(same, gaps)):
                continue
            unlike = sum(0 if s else 1 + g[0] + g[1] for s, g in zip(same, gaps))
            scored.append((unlike, len(path), char, tree, path, same))
        found_all = []
        for unlike, depth, char, tree, path, same in sorted(scored, key=lambda r: r[:2])[:24]:
            found = self._host_node(char, tree, path)
            if found is None:
                continue
            frame = found.frame
            shape = abs(math.log(((frame[2] - frame[0]) / max(frame[3] - frame[1], 1)) / aspect))
            found_all.append((unlike + shape + 0.1 * depth, found, same))
        if not found_all:
            return None
        found_all.sort(key=lambda r: r[0])
        rank, best, same = found_all[0]
        # The layout is the teachers' consensus: each operand's box, as a share of its teacher's
        # frame, averaged over the closest teachers, the closer weighing more.
        chosen = found_all[:self.teachers]
        weights = np.array([math.exp(rank - r) for r, _, _ in chosen])
        if absolute:
            # A whole character: boxes in the em as its teachers' designers placed them, a teacher
            # node within a character carried into the full character's box.
            em = (0.0, ASCENT - EM, EM, ASCENT)
            shares = np.array([[_share(p.box if f.whole else mapped(p.box, f.frame, region), em) for p in f.pieces]
                               for _, f, _ in chosen])
        else:
            shares = np.array([[_share(p.box, f.frame) for p in f.pieces] for _, f, _ in chosen])
        layout = [tuple(float(v) for v in row) for row in np.tensordot(weights / weights.sum(), shares, axes=1)]
        return replace(best, layout=layout), same

    def _requested_enclosure(self, node: Node) -> Node:
        """Literal insertion conventions (須, 攸, 𪧇, 朕, 髟) and ⿸耂 -> ⿱耂 equivalence."""
        if isinstance(node, tuple) and len(node) == 3 and not getattr(node, "note", None):
            op, outer, inner = node
            if op == "⿹" and key(outer) in ("須", "⿰彡頁"):
                return ("⿰", ("⿱", "彡", inner), "頁")
            if op == "⿸" and key(outer) in ("攸", "⿲亻丨攵"):
                return ("⿲", "亻", "丨", ("⿱", "攵", inner))
            if op == "⿸" and key(outer) in ("𪧇", "⿱宀爿"):
                return ("⿱", "宀", ("⿰", "爿", inner))
            if op == "⿸" and key(outer) in ("朕", "⿰月关"):
                return ("⿰", "月", ("⿱", "关", inner))
            if op == "⿸" and key(outer) in ("髟", "⾽", "⿰镸彡"):
                return ("⿰", "镸", ("⿱", "彡", inner))
            if op == "⿸" and isinstance(outer, str) and outer in ("耂", "⺹"):
                return ("⿱", outer, inner)
        return node

    def _normalize_requested_enclosures(self, node: Node) -> Node:
        """Use the expanded form for lookup and parent geometry, including nested requests."""
        if isinstance(node, str):
            return node
        rebuilt = renoded(node, (self._normalize_requested_enclosures(child) for child in node[1:]))
        return self._requested_enclosure(rebuilt)

    def _base_surround(self, node: Node) -> Node | None:
        """Base-normalized surround `(op, outer_base, inner)` when an IVS or compatibility outer is split."""
        if type(node) is not tuple or len(node) != 3 or not isinstance(node[1], str):
            return None
        outer_base = unicodedata.normalize("NFC", _variant_base(node[1]) or node[1])
        if outer_base == node[1] or self._respelled(node) == node:
            return None
        return (node[0], outer_base, node[2])

    def _respelled(self, node: Node) -> Node:
        """Rendering layout for a part under a character that is itself drawn under a corner (原 in
        愿, 庚 in 賡): the character's inner part stacked above the new one, both under its corner
        (⿸厂⿱泉心), since a whole character leaves no room inside it: on the 17 audited, 0.491 →
        0.523 (9 better, 5 worse: 魔 摩 贋 lose the corner part their hosts drew). The source
        sequence and encoded identity remain unchanged."""
        requested = self._requested_enclosure(node)
        if requested != node:
            return requested
        # A frame whose own inside is raised (`_filled_frame`) makes the room, and keeps its glyph.
        if isinstance(node, tuple) and node[0] == "⿵" and len(node) == 3 and isinstance(node[1], str) and node[1] in FILLED_FRAMES:
            return node
        # A door with a frame of its own leaves the room, and keeps its bars joined to its leg.
        if isinstance(node, tuple) and self._door_form(node[0], node[1]) is not None:
            return node
        for part in "口火又水屮":
            if key(node) == f"⿰⿱{part}{part}⿱{part}{part}":
                return ("⿱", ("⿰", part, part), ("⿰", part, part))
        # Explicit insertion layouts; the original two-part IDS keeps its identity.
        if isinstance(node, tuple) and len(node) == 3:
            op, outer, inner = node
            if op == "⿵" and key(outer) == "⿲彳⿱山一攵":
                return ("⿲", "彳", ("⿱", ("⿱", "山", "一"), inner), "攵")
            if op == "⿴" and key(outer) == "⿰彳亍":
                return ('⿲', '彳', inner, '亍')
            if op == "⿴" and key(outer) == "⿰弓弓":
                return ('⿲', '弓', inner, '弓')
            if op == "⿴" and key(outer) == "⿰𤣩王":
                return ('⿲', '𤣩', inner, '王')
            if op == "⿴" and key(outer) == "⿰辛辛":
                return ('⿲', '辛', inner, '辛')
            if op == "⿴" and key(outer) == "⿰隹隹":
                return ('⿲', '隹', inner, '隹')
            if op == "⿴" and key(outer) == "⿱亠𧘇":
                return ('⿳', '亠', inner, '𧘇')
            if op == "⿸" and key(outer) == "⿰方𠂉":
                return ('⿰', '方', ('⿱', '𠂉', inner))
            if op == "⿹" and key(outer) == "⿰匕頁":
                return ('⿰', ('⿱', '匕', inner), '頁')
            if op == "⿸" and key(outer) == "⿰𠦝𠆢":
                return ('⿰', '𠦝', ('⿱', '𠆢', inner))
            if op == "⿶" and key(outer) == "⿱⿰弓弓鬲":
                return ('⿱', ('⿲', '弓', inner, '弓'), '鬲')
            if op == "⿹" and key(outer) == "⿰⿳士冖一殳":
                return ('⿰', ('⿱', ('⿳', '士', '冖', '一'), inner), '殳')
            outer_base = unicodedata.normalize("NFC", _variant_base(outer) or outer) if isinstance(outer, str) else None
            if op == "⿴" and (outer_base == "林" or key(outer) == "⿰木木"):
                return ("⿲", "木", inner, "木")
            sides = {"行": ("彳", "亍"), "弜": ("弓", "弓"), "玨": ("𤣩", "王"),
                     "辡": ("辛", "辛"), "雔": ("隹", "隹")}
            if op == "⿴" and outer_base in sides:
                left, right = sides[outer_base]
                return ("⿲", left, inner, right)
            if (op, outer_base) == ("⿴", "衣"):
                return ("⿳", "亠", inner, "𧘇")
            if (op, outer_base) == ("⿸", "𭤨"):
                return ("⿰", "方", ("⿱", "𠂉", inner))
            if op == "⿴" and (outer_base == "𨺅" or key(outer) == "⿰𨸏⿾𨸏"):
                return ("⿲", "𨸏", inner, ("⿾", "𨸏"))
            if (op, outer_base) == ("⿹", "頃"):
                return ("⿰", ("⿱", "匕", inner), "頁")
            if op == "⿴" and key(outer) in ("⿰⿱口口⿱口口", "⿱⿰口口⿰口口"):
                return ("⿳", ("⿰", "口", "口"), inner, ("⿰", "口", "口"))
            if (op, outer_base) == ("⿴", "㗊"):
                return ("⿳", "吅", inner, "吅")
            if (op, outer) == ("⿸", "倝"):
                return ("⿰", "𠦝", ("⿱", "𠆢", inner))
            if (op, outer) == ("⿶", "𩰲"):
                return ("⿱", ("⿲", "弓", inner, "弓"), "鬲")
            # 𲻋 is the frame of 興 without what it holds: 𦥑 over 一 over 八 (CHISE writes 𮍫 as
            # ⿶𲻋夕 where BabelStone writes ⿳⿴𦥑夕一八).
            if op == "⿶" and (outer == "𲻋" or key(outer) == "⿳𦥑一八"):
                return ("⿳", ("⿴", "𦥑", inner), "一", "八")
            if (op, outer) == ("⿹", "𣪊"):
                return ("⿰", ("⿱", ("⿳", "士", "冖", "一"), inner), "殳")
            if op == "⿵" and not isinstance(node, Noted):
                filled: tuple[Node, Node] | None = None
                if isinstance(outer, tuple) and len(outer) == 3 and outer[0] == "⿵" and not isinstance(outer, Noted):
                    filled = (outer[1], outer[2])
                elif isinstance(outer, str):
                    filled = FILLED_TOP_FRAMES.get(outer)
                    if filled is None and outer not in ROOF_OUTERS and not self._written_round.get(("⿵", outer)):
                        try:
                            parsed = parse(self.sequences.get(outer, ""))
                        except (ValueError, StopIteration):
                            parsed = None
                        if (isinstance(parsed, tuple) and len(parsed) == 3 and parsed[0] == "⿵"
                                and not _is_stroke(parsed[1]) and not _is_stroke(parsed[2])
                                and parsed[1] != outer
                                and not (isinstance(parsed[1], str)
                                         and parsed[1] not in FILLED_TOP_FRAMES
                                         and self.sequences.get(parsed[1], "").startswith("⿵"))):
                            filled = (parsed[1], parsed[2])
                if filled is not None:
                    shell, top = filled
                    if all(ch not in self.exclude for part in filled for ch in _leaf_chars(part)):
                        next_node: Node = ("⿵", shell, ("⿱", top, inner))
                        if isinstance(shell, str) and shell in FILLED_TOP_FRAMES:
                            return self._respelled(next_node)
                        return next_node
        if not isinstance(node, tuple) or len(node) != 3 or not isinstance(node[1], str):
            return node
        try:
            outer = parse(self.sequences.get(node[1], ""))
        except (ValueError, StopIteration):
            return node
        if not isinstance(outer, tuple) or len(outer) != 3:
            return node
        # One level only: a corner that is itself spelled as a corner (甲 ⿸乙口, 乙 ⿸甲木) is a cycle.
        if node[0] == "⿸" and outer[0] == "⿸":
            if isinstance(outer[1], str) and self.sequences.get(outer[1], "").startswith("⿸"):
                return node
            return ("⿸", outer[1], ("⿱", outer[2], node[2]))
        return self._split_between(node, outer)

    def _split_between(self, node: Node, outer: Node) -> Node:
        """An enclosure round a character that two parts spell (`outer`) and no character is
        written round: a whole character leaves no room inside it, so the enclosed part stands
        between its two parts or beside the one on the open side (⿴排字 as ⿲扌字非, ⿸早一 as
        ⿱日⿰十一, ⿸𰮤言 as ⿰月⿱龹言). A right half that is a frame holds the part itself
        (⿸㕧毛 as ⿰口⿸尸毛). A character ending in a part that characters are written round on the lower
        left holds the enclosed part there, whatever is written round the whole (⿺礼X as
        ⿰礻⿺乚X). Strokes spell a frame (勹 as ㇒𠃌, 厂 as 一丿), which stays whole, as does a
        character with a part the font cannot draw, and one whose pocket the sequence numbers."""
        op, inner = node[0], node[2]
        head, raw_first, raw_second = outer

        def _fold_half(part: Node) -> Node:
            if not isinstance(part, tuple):
                return part
            joined = self._joined(part)
            if isinstance(joined, str):
                return joined
            alias = COMPOUND_HALVES.get(key(joined))
            return alias if alias and alias not in self.exclude and self._draws(alias) else joined

        first, second = _fold_half(raw_first), _fold_half(raw_second)
        if op not in ENCLOSE or isinstance(node, Noted) or not (self._draws(first) and self._draws(second)):
            return node
        if (op, head) == ("⿺", "⿰") and isinstance(second, str) and self._written_round.get(("⿺", second)):
            return ("⿰", first, ("⿺", second, inner))
        # Characters written round the pair (謄 as ⿸𰮤言) stand the same way, so they do not make it a frame.
        if (op, head) == ("⿸", "⿰") and node[1] not in CORNER_FRAMES and not (_is_stroke(first) or _is_stroke(second)):
            return ("⿰", first, ("⿸" if second in CORNER_FRAMES else "⿱", second, inner))
        if self._written_round.get((op, node[1])) or _is_stroke(first) or _is_stroke(second):
            return node
        if (op, head) == ("⿴", "⿰"):
            return ("⿲", first, inner, second)
        if (op, head) == ("⿴", "⿱"):
            return ("⿳", first, inner, second)
        if (op, head) == ("⿸", "⿱"):
            return ("⿱", first, ("⿰", second, inner))
        if (op, head) == ("⿹", "⿰"):
            return ("⿰", ("⿱", first, inner), second)
        if (op, head) == ("⿷", "⿸"):
            return ("⿸", first, ("⿱", inner, second))
        if (op, head) == ("⿺", "⿺"):
            if isinstance(first, str) and self.sequences.get(first, "").startswith("⿺"):
                return node
            return ("⿺", first, ("⿰", second, inner))
        return node

    def _draws(self, node: Node) -> bool:
        """Whether every leaf of `node` has a glyph or a sequence to be drawn from."""
        if isinstance(node, tuple):
            return all(self._draws(child) for child in node[1:])
        return self.font.glyph(node) is not None or node in self.sequences

    def _normalize_repeated_grids(self, node: Node) -> Node:
        """Use one grid spelling for glyph/host lookup without changing the source IDS."""
        if isinstance(node, str):
            return node
        for part in "口火又水屮":
            if key(node) == f"⿰⿱{part}{part}⿱{part}{part}":
                return ("⿱", ("⿰", part, part), ("⿰", part, part))
        return renoded(node, (self._normalize_repeated_grids(child) for child in node[1:]))

    def _cancel_transforms(self, node: Node) -> Node:
        """Cancel paired mirrors, and make turns in a row one turn, before glyph lookup and layout."""
        if isinstance(node, str):
            return node
        kids = tuple(self._cancel_transforms(child) for child in node[1:])
        inner = kids[0] if node[0] in ("⿾", "⿿") and isinstance(kids[0], tuple) and kids[0][0] == node[0] else None
        if node[0] == "⿾" and inner is not None:
            return inner[1]
        if node[0] == "⿿":
            angle = sum(turn_angle(n.note) if isinstance(n, Noted) else 180 for n in (node, inner) if n is not None) % 360
            child = kids[0] if inner is None else inner[1]
            return child if angle == 0 else ("⿿", child) if angle == 180 else Noted(("⿿", child), str(angle))
        return renoded(node, kids)

    def _standalone_expanded_overlay(self, node: Node) -> Node:
        """Use an attested whole glyph for an expanded overlays; keep missing or excluded glyphs decomposed."""
        self._reference_context()
        equivalents = {'⿻大⿰人人': '夾', '⿻工⿰人人': '巫', '⿻⿰人人土': '坐'}
        char = equivalents.get(key(node))
        return char if char and char not in self.exclude and self.font.has(char) else node

    def _standalone_pyramid(self, node: Node) -> Node:
        """Use an attested whole glyph for an expanded pyramid-glyphs; keep missing or excluded glyphs decomposed."""
        self._reference_context()
        char = _PYRAMID_GLYPHS.get(key(node))
        return char if char and char not in self.exclude and self.font.has(char) else node

    def _standalone_repeated_grid(self, node: Node) -> Node:
        """Use the designed glyph for a complete attested four-part grid."""
        self._reference_context()
        for part, char in {"口": "㗊", "火": "燚", "又": "叕", "水": "㵘", "屮": "茻"}.items():
            if (key(node) in {f"⿰⿱{part}{part}⿱{part}{part}", f"⿱⿰{part}{part}⿰{part}{part}"}
                    and char not in self.exclude and self.font.has(char)):
                return char
        return node

    def _construct(self, spec: dict, out: list[Placed]) -> list[Placed]:
        """The first `keep_parts` parts, and the host's kept piece where the rest went."""
        host = self.font.glyph(spec["host"]) if spec["host"] not in self.exclude else None
        if host is None or (getattr(getattr(self.font, "style", None), "own_hosts", False) and not self.font.own(spec["host"])):
            return out
        pieces = split(host, 1, 2)
        if not pieces:
            return out
        body = pieces[0] if spec["keep"] == "top" else pieces[1]
        kept = out[:spec["keep_parts"]]
        rest = out[spec["keep_parts"]:]
        if not rest:
            # A font drew the whole sequence: its designed glyph stands over the construct fallback.
            return out
        box = (min(p.target[0] for p in rest), min(p.target[1] for p in rest),
               max(p.target[2] for p in rest), max(p.target[3] for p in rest))
        return [*kept, Placed(body, body.box, box, native=0.0, origin=f"construct {spec['host']} {spec['keep']}")]

    def _extension_layout(self, sequence: str) -> list[Placed] | None:
        """Use the same crown and cuts as the browser, retaining editable operands."""
        if _EXTENSIONS.isdisjoint(sequence) or not isinstance(self.font, Font):
            return None
        data = self.font.extension_forms
        layout = data.get("layouts", {}).get(sequence)
        if len(sequence) == 1 and self.font.extension(sequence):
            layout = [[sequence, sequence]]
        if not layout:
            return None
        if sequence in self.exclude or not self.exclude.isdisjoint(sequence):
            raise LookupError(f"Excluded operand of {sequence}")
        result = []
        for name, source, *fit in layout:
            rec = data["forms"].get(source)
            if name in self.exclude or (rec and not self.exclude.isdisjoint(rec["donors"])):
                raise LookupError(f"Excluded component of {sequence}")
            part = (_decode_packed_part(rec) if rec and len(source) > 1
                    else self._raw_own_glyph(source))
            if part is None:
                raise LookupError(f"No primary outline for {source}")
            target = tuple(fit[0]) if fit else part.box
            weight = tuple(fit[1]) if self.weighted and len(fit) > 1 else (0, 0)
            result.append(Placed(part, part.box, target, weight=weight, native=self.ink("", part),
                                 origin=f"glyph {name}", fixed=True))
        return result

    def compose(self, sequence: str) -> list[Placed]:
        """The parts that draw `sequence`, with the loose marks written after it (⿰木口́): a mark
        beside the drawing takes a margin the character shrinks out of, and none takes part in its
        layout or weight. LookupError when an operand can be drawn no way."""
        self._columns.clear()
        self._sweeps = []
        self._spaced.clear()
        self._beside_rows.clear()
        self._shared_frames.clear()
        tree, marks = described(sequence)
        if marks:
            from .marks import marked
            return marked(self, key(tree), marks)
        if (extension := self._extension_layout(sequence)) is not None:
            return extension
        if contains_rate_form(sequence):
            tree = self._rate_leaves(tree)
        tree = self._standalone_expanded_overlay(self._standalone_pyramid(
            self._standalone_repeated_grid(self._normalize_repeated_grids(
                self._normalize_requested_enclosures(self._cancel_transforms(tree))))))
        dot_pairs = []
        if (("半" in sequence or "肖" in sequence) and self.weighted and self.hosted
                and self._style_name in ("sans", "serif")):
            from .dot_pairs import prepare_pairs
            tree, dot_pairs = prepare_pairs(tree, self)
        placed = self._node(tree, self.face, at_root=True)
        if self.rerank:
            options = self._reranked(tree, placed)
            if options:
                placed = max(options, key=lambda o: o[0])[1]
        encoded = self.by_sequence.get(key(tree)) if isinstance(tree, tuple) else None
        if self.reuse and encoded in self.exclude and not all(p.origin.startswith(("learned", "alone", "kin")) for p in placed):
            # A character redrawn without its glyph whose parts could not all be placed by the
            # learned layout from hosts: whole, from another character that draws it, if one does
            # (戒 from 誡); an enclosing part drawn from kin keeps the composition. Measured on the
            # jōyō kanji, this helps where the composer fell back on
            # teachers, bare glyphs or instances, and hurts where the learned layout placed every part.
            # A character composed of parts stands for itself better than a form it takes round
            # or beside another part (茂 wrapped round 占 in 蒧).
            if not isinstance(placed, _FittedEnclosure):
                held = self._instances(encoded, forms=False) if self.standalone is not None and self.hosted else []
                alone = self._alone(encoded, fallback=self._unhosted(tree), found=held)
                if alone is not None:
                    placed = [alone]
        elif self.reuse and encoded in self.exclude and self.standalone is not None and self.hosted:
            # Where the learned layout placed every part, a character many others draw whole still
            # comes from them when it and they disagree: they hold a layout its sequence does not
            # tell (包's 己 hanging below 勹, as in 泡 抱 砲; 有's short 丿).
            found = self._instances(encoded, forms=False)
            if sum(self.font.own(h) for *_, h in found) >= HELD_OFTEN:
                alone = self._alone(encoded, found=found)
                if alone is not None:
                    composed, whole = raster(placed, 96), raster([alone], 96)
                    if (composed & whole).sum() < HELD_AGREE * max((composed | whole).sum(), 1):
                        placed = [alone]
        self._stand_on_yen(tree, placed)
        if self._beside is not None:
            # The character as it is laid out in the whole face, carried into what its marks leave:
            # whatever placed its parts (a glyph, hosts, the learned layout), it shrinks as one.
            carried = {id(p): replace(p, target=mapped(p.target, self.face, self._beside)) for p in placed}
            self._columns = [[[carried.get(id(p), p) for p in group] for group in row] for row in self._columns]
            self._spaced = [(axis, *([carried.get(id(p), p) for p in group] for group in pair)) for axis, *pair in self._spaced]
            self._sweeps = [[[carried.get(id(p), p) for p in group] for group in pair] for pair in self._sweeps]
            placed = type(placed)(carried[id(p)] for p in placed)
        fit_nested_host_chains(placed)
        if self.weighted:
            balance_upright(placed, self._balance)
            self._clear(placed)
            # A part made smaller over a swept foot is weighted again at the size it now stands.
            if self._sweeps and _settle_sweeps(self._sweeps, placed, self.font.stem[0][0]):
                self._balance(placed)
                _settle_sweeps(self._sweeps, placed, self.font.stem[0][0])
        # The guide's ink is the character in the whole face, not in what marks beside it leave.
        if self.guide is not None and self._beside is None:
            placed = self.guide.fit(self, key(tree), placed)
        spec = constructs().get(sequence)
        if spec:
            placed = self._construct(spec, placed)
        if self._columns and SUBTRACT not in sequence:
            least = getattr(getattr(self.font, "style", None), "facing_least", FACING_LEAST)[0]
            _settle_columns(self._columns, placed, COLUMN_CLEARANCE[self.font.style.name], least)
        if self._shared_frames:
            self._keep_shared_extent(sequence, placed)
        if "⿵[@" in sequence and getattr(getattr(self.font, "style", None), "name", None) == "fangsong":
            from .di_contact import fit_contact_donors
            fit_contact_donors(self, tree, placed)
        pen = not self._measuring_bends and any(p.origin.endswith(", pen") for p in placed)
        if pen:
            self._keep_bent_extent(sequence, placed, tree)
        if dot_pairs and len(placed) == len(_leaves(tree)):
            from .dot_pairs import fit_dot_pair
            for first, spec in dot_pairs:
                placed[first:first + 2] = fit_dot_pair(self, spec, placed[first:first + 2])
        if pen and any(b and b.lying_wave for b in map(bent_stroke, _leaves(tree))):
            _keep_wave_inside(placed)
        return placed

    def _keep_bent_extent(self, sequence: str, placed: list[Placed], tree: Node) -> None:
        """Fit the joined pen drawing to the ordinary chain's visible size, including its neighbours."""
        if self._measuring_bends or any(p.cut for p in placed):
            return
        # Two isolated strokes take their own compact height, like a wave on its own.
        if isinstance(tree, tuple) and tree[0] == "⿱" and len(placed) == 2 and placed[1].fixed:
            head, foot = (bent_stroke(child) if isinstance(child, str) else None for child in tree[1:])
            if foot and foot.lying_wave and (_is_stroke(tree[1]) or (head and head.lying_wave)):
                return
        self._measuring_bends = True
        try:
            before = self.compose(sequence)
        except LookupError:
            return
        finally:
            self._measuring_bends = False

        def ink(group: list[Placed]) -> Box:
            rings = [r for p in group for r in _rings(p.part.contours, p.contours(), steps=32)]
            if not rings:
                return (0., 0., 0., 0.)
            points = np.concatenate(rings)
            return (*points.min(axis=0), *points.max(axis=0))

        target = ink(before)
        solo = bent_stroke(sequence)
        if solo and solo.lying_wave:
            target = bent_room(solo, target)
        if sequence == THREE and len(placed) == 1 and _area(target) > 0:
            # Keep the native pen width when drawing a narrow bowl.
            part = bent_part(bent_stroke(THREE), self.font.style.name, target, self.font.stem[0])
            placed[0] = replace(placed[0], part=part, source=part.box, target=part.box,
                                native=self.ink(sequence, part))

        def fit() -> None:
            source = ink(placed)
            if _area(source) > 0 and _area(target) > 0:
                for p in placed:
                    p.target = mapped(p.target, source, target)

        fit()
        # Set the horizontal pen at the final span. Only the overshoot of the round ends remains.
        if not isinstance(tree, tuple) or tree[0] != "⿱" or getattr(tree, "ga", None) or len(placed) < 2:
            return
        head, foot = (bent_stroke(child) if isinstance(child, str) else None for child in tree[1:])
        if foot and foot.lying_wave and placed[-1].origin.endswith(", pen"):
            groups = [placed[:-1], [placed[-1]]]
            self._fit_above_wave(groups, foot, target, tree[1])
            placed[0], placed[-1] = groups[0][0], groups[1][0]
        elif head and head.lying_wave and placed[0].origin.endswith(", pen"):
            groups = [[placed[0]], placed[1:]]
            self._fit_under_wave(groups, head)
            placed[0] = groups[0][0]
        else:
            return
        fit()

    def _keep_shared_extent(self, sequence: str, placed: list[Placed]) -> None:
        """Shared frames and joined strokes keep the ink extent of the ordinary layout."""
        if self._shared_off or not any(id(p) in self._shared_frames for p in placed) or any(p.cut for p in placed):
            return
        self._shared_off = True
        try:
            baseline = self.compose(sequence)
        except LookupError:
            return
        finally:
            self._shared_off = False
        before, after = _ink_box(baseline), _ink_box(placed)
        if min(before[2] - before[0], before[3] - before[1], after[2] - after[0], after[3] - after[1]) <= 0:
            return
        for part in placed:
            part.target = mapped(part.target, after, before)
    def _reranked(self, tree: Node, placed: list[Placed]) -> list[tuple[float, list[Placed], list[float]]]:
        """A two-part ⿰ or ⿱ character drawn by the learned layout from two hosts, and drawn again
        with its second part from each of the next `RERANK` hosts: each drawing with its expected
        gain in overlap (`RERANK_WEIGHTS` over its ranking score and its agreement with the others,
        both against the first's) and those features. Empty when the character is not so drawn."""
        learned = lambda p: len(p) == 2 and all(q.origin.startswith("learned") for q in p)
        if not (isinstance(tree, tuple) and tree[0] in ("⿰", "⿱") and len(tree) == 3 and learned(placed)):
            return []
        ranks = list(self._root_ranks)
        drawings = [(0, placed)]
        for pick in range(1, min(RERANK + 1, len(ranks))):
            self._rank_pick = pick
            try:
                other = self._node(tree, self.face, at_root=True)
            except LookupError:
                continue
            finally:
                self._rank_pick = 0
            if learned(other):
                drawings.append((pick, other))
        self._root_ranks = ranks
        if len(drawings) < 2:
            return []
        masks = [raster(p, 96) for _, p in drawings]
        overlap = lambda a, b: float((a & b).sum()) / max(float((a | b).sum()), 1.0)
        agree = [sum(overlap(m, o) for k, o in enumerate(masks) if k != n) / (len(masks) - 1) for n, m in enumerate(masks)]
        out = []
        for n, (pick, drawing) in enumerate(drawings):
            features = [ranks[pick] - ranks[0], agree[n] - agree[0], float(pick)]
            gain = 0.0 if pick == 0 else float(np.dot(RERANK_WEIGHTS, [*features, 1.0]))
            out.append((gain, drawing, features))
        return out

    _COMPAT_L = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"
    _COMPAT_V = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"
    _COMPAT_T = "ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"

    @classmethod
    def _jamo_compat_char(cls, ch: str) -> str | None:
        cp = ord(ch)
        if 0x1100 <= cp <= 0x1112:
            return cls._COMPAT_L[cp - 0x1100]
        if 0x1161 <= cp <= 0x1175:
            return cls._COMPAT_V[cp - 0x1161]
        if 0x11A8 <= cp <= 0x11C2:
            return cls._COMPAT_T[cp - 0x11A8]
        return None

    def _jamo_syllable(self, run: str, region: Box) -> list[Placed]:
        """A run of conjoining jamo no glyph spells, its letters stood where a syllable sets them:
        the initial above a medial written under it or left of one written beside it, the finals
        below, and 아래아 a dot of its own size under the initial. Several initials, medials or
        finals share their place side by side. `js/` (`runLeaf`) sets them in the same boxes."""
        x0, y0, x1, y1 = region
        w, h = x1 - x0, y1 - y0
        letters = {name: [c for c in run if jamo_class(c) == name] for name in "LVT"}
        below, last = letters["V"][0] in BELOW_VOWELS | DOT_VOWELS, bool(letters["T"])
        font = getattr(self, "font", None)
        exclude = getattr(self, "exclude", ())

        def _jamo_letter(ch: str) -> str:
            if font is not None and not font.own(ch):
                compat = self._jamo_compat_char(ch)
                if compat is not None and compat not in exclude and font.own(compat):
                    return compat
            return ch

        span_w = min(w, h * 1.40) if not below and not last else w
        sx0 = x0 + (w - span_w) / 2.0
        places = {
            "L": ((0.14, 0.54, 0.86, 0.98) if last else (0.14, 0.28, 0.86, 0.98)) if below
                 else ((0.02, 0.24, 0.50, 0.90) if last else (0.01, 0.12, 0.52, 0.88)),
            "V": ((0.10, 0.34, 0.90, 0.56) if last else (0.10, 0.14, 0.90, 0.42)) if below
                 else ((0.50, 0.34, 0.98, 0.98) if last else (0.56, 0.06, 0.98, 0.96)),
            "T": (0.18, 0.02, 0.82, 0.32),
        }
        out: list[Placed] = []
        for name in "LVT":
            a, b, c, d = places[name]
            if name == "V" and letters["V"][0] in DOT_VOWELS:
                # A dot stretched to a letter's room would be a blob: it keeps a size of its own.
                side, y = min(w, h) * 0.15, y0 + (0.40 if last else 0.04) * h
                dot = self._node(letters["V"][0], (x0 + w / 2 - side / 2, y, x0 + w / 2 + side / 2, y + side))
                for part in dot:
                    # A dot has no stem for the weight pass to bring to the character's.
                    part.fixed = True
                out.extend(dot)
                continue
            bx0, bw = (sx0, span_w) if name in ("L", "V") and not below and not last else (x0, w)
            box = (bx0 + a * bw, y0 + b * h, bx0 + c * bw, y0 + d * h)
            if name == "L" and below and len(letters["L"]) == 1 and w > h * 1.15:
                ih, iw = box[3] - box[1], box[2] - box[0]
                capped_w = min(iw, ih * 1.18)
                cx = (box[0] + box[2]) / 2.0
                box = (cx - capped_w / 2.0, box[1], cx + capped_w / 2.0, box[3])
            for k, letter in enumerate(letters[name]):
                left = box[0] + (box[2] - box[0]) * k / len(letters[name])
                right = box[0] + (box[2] - box[0]) * (k + 1) / len(letters[name])
                drawn = self._node(_jamo_letter(letter), (left, box[1], right, box[3]))
                if name == "V" and not below and len(letters["V"]) == 1 and len(drawn) == 1:
                    vp = drawn[0]
                    sx0v, sy0v, sx1v, sy1v = vp.source
                    nat_w = (sx1v - sx0v) / max(sy1v - sy0v, 1.0) * (box[3] - box[1])
                    if 0 < nat_w < right - left:
                        vp.target = (left, box[1], left + nat_w, box[3])
                out.extend(drawn)
        return out

    def _balance(self, placed: list[Placed]) -> None:
        """Each part's strokes brought to the width the font gives a part of its scale
        (`Style.part_stems`): one squeezed along an axis is thickened along it, short of its
        glyph's width. A font without that law brings every part to the width the whole character's
        density calls for. A part no thicker than a stroke along an axis keeps its weight there.
        A part squeezed into a narrow box may grow past the heavy master, up to `WEIGHT_GROWTH`."""
        density = sum(self.ink("", p.part) * (p.scale[0] + p.scale[1]) / 2 for p in placed)
        ratio = [self.font.stem[axis][1] / self.font.stem[axis][0] - 1 for axis in (0, 1)]
        powers = getattr(getattr(self.font, "style", None), "part_stems", None)
        spread = getattr(getattr(self.font, "style", None), "part_spread", None)
        # Per axis, each weighted part with the stroke width it is drawn at before weighting and
        # how far a weight of 1 widens it.
        drawn: tuple[list, list] = ([], [])
        for p in placed:
            if p.fixed:
                continue
            weight, target = [], list(p.target)
            first = p.part.contours[0]
            # A static face's own outline is grown by one amount whatever the stroke, so its weight
            # is counted against its glyph's stem. A fallback's is grown in proportion to its stem.
            flat = getattr(self.font, "static", False) and first.width is not None and not (first.kindred or first.foreign)
            for axis, s in enumerate(p.scale):
                whole = p.balance_box or p.source
                extent = whole[axis + 2] - whole[axis]
                # A turned part comes with its size in its outlines: whether it is one stroke is asked of
                # its glyph.
                if (extent if first.upright is None else extent / first.scaled[axis]) <= 2 * self.font.stem[axis][0]:
                    # A lone stroke across this axis: drawn at the width the density calls for, not
                    # scaled; in a face weighted by scale, at the width its length's scale calls for.
                    if powers is not None:
                        along = max(p.scale[1 - axis] * first.scaled[1 - axis], PART_SCALE_LEAST)
                        width = extent / first.scaled[axis] * along ** powers[axis]
                    else:
                        width = extent * self.font.width(density, axis) / self.font.width(p.native, axis)
                    middle = (target[axis] + target[axis + 2]) / 2
                    target[axis], target[axis + 2] = middle - width / 2, middle + width / 2
                    weight.append(0.0)
                    continue
                measured = first.width
                if powers is not None:
                    # The stem the font gives a part at this scale, over the stem plain scaling
                    # leaves. A glyph of another design starts from the stem the font draws at its
                    # density, over its own.
                    own = None if measured is None else measured[axis] / first.scaled[axis]
                    lift = self.font.width(p.native, axis) / own if own is not None and first.foreign else 1.0
                    grown = ratio[axis]
                    if flat:
                        grown = (self.font.stem[axis][1] - self.font.stem[axis][0]) / own
                    elif axis == 1 and own is None and getattr(self.font, "grow_y", 0.0):
                        # Horizontals grown synthetically grow by one amount too.
                        grown = (self.font.stem[1][1] - self.font.stem[1][0]) / self.font.width(p.native, 1)
                    at = max(s * first.scaled[axis], PART_SCALE_LEAST)
                    weight.append(float(np.clip((lift * at ** (powers[axis] - 1) - 1) / grown, -0.6, WEIGHT_GROWTH)))
                    stated = measured[axis] if measured is not None else self.font.width(p.native, axis) * first.scaled[axis]
                    drawn[axis].append((p, stated * s, grown))
                    continue
                own = measured[axis] if measured is not None else self.font.width(p.native, axis)
                weight.append(float(np.clip((self.font.width(density, axis) / (s * own) - 1) / ratio[axis], -0.6, WEIGHT_GROWTH)))
            p.target = tuple(target)
            p.weight = (weight[0], weight[1])
        if spread is not None:
            self._even(drawn, spread)
        for axis in (0, 1):
            for p, _, grown in drawn[axis]:
                if p.lighter != 1:
                    weight = list(p.weight)
                    weight[axis] = max(-0.6, ((1 + weight[axis] * grown) * p.lighter - 1) / grown)
                    p.weight = (weight[0], weight[1])

    def _even(self, drawn: tuple[list, list], spread: tuple[float, float]) -> None:
        """Parts of one character held within the font's own spread of a common stroke width. A
        character's parts are drawn with one stroke width in the font, whatever their sizes; parts
        cut from hosts of unlike weight (雲 from 霻, 龍龍 from the crowded 龘) come out further
        apart than any two parts of the font's own characters. The common width is the mean of the
        parts' widths by their ink, and a part outside the spread about it is weighted to its edge."""
        for axis in (0, 1):
            parts = drawn[axis]
            if len(parts) < 2:
                continue
            widths = np.array([base * (1 + p.weight[axis] * grown) for p, base, grown in parts])
            inks = np.array([self.ink("", p.part) * (p.scale[0] + p.scale[1]) / 2 for p, _, _ in parts])
            if (widths <= 0).any() or inks.sum() <= 0:
                continue
            common = float(np.exp((inks * np.log(widths)).sum() / inks.sum()))
            # Two parts each within the root of the spread of the common width are within the spread.
            edge = math.sqrt(spread[axis])
            for (p, base, grown), width in zip(parts, widths):
                held = float(np.clip(width, common / edge, common * edge))
                if held != width:
                    weight = list(p.weight)
                    weight[axis] = float(np.clip((held / base - 1) / grown, -0.6, WEIGHT_GROWTH))
                    p.weight = (weight[0], weight[1])

    def _excludes_leaf(self, node: Node) -> bool:
        """Whether the description, any component of it, or any stroke a chain in it names is
        excluded: an attested whole glyph would draw what was excluded."""
        if key(node) in self.exclude:
            return True
        if isinstance(node, tuple):
            return any(self._excludes_leaf(child) for child in node[1:])
        # A chain's strokes as written and as drawn, after its correction or alias.
        spellings = (node, drawing_chain(node)) if node.startswith("#(") else ()
        strokes = [ch for text in spellings for ch in text[2:-1] if ord(ch) > 0x7F]
        return node in self.exclude or any(ch in self.exclude for ch in strokes)

    def _host_chain(self, node: str, region: Box, at_root: bool) -> list[Placed] | None:
        """A stroke chain cut from the character that draws it (`#(一-𠃍丨b𠃌)` from 島), where the
        host's outline is the one the cut was read against (`js/`'s `hostChainParts`)."""
        from .web_export import outline_digest, part_record

        chain = drawing_chain(node)
        source = _host_chain_cuts().get(chain)
        if source is None:
            return None
        style = getattr(getattr(self.font, "style", None), "name", None) or "sans"
        cut = source["faces"].get(style)
        char = cut[0] if cut else source["host"] if chain in NOTO_FALLBACK_FRAMES else None
        if not char or self._excludes_leaf(node) or {chain, char, source["host"]} & self.exclude:
            return None
        glyph = self.font.glyph(char) if self.font.own(char) else None
        if glyph is None:
            return None
        digest = outline_digest(part_record(glyph)["p"])
        faces = (style, "sans", "serif") if chain in NOTO_FALLBACK_FRAMES else (style,)

        def matches(face: str) -> bool:
            expected = source["faces"].get(face, (None, None))[1]
            return digest in expected if isinstance(expected, list) else digest == expected

        face = next((f for f in faces if matches(f)), None)
        if face is None:
            return None
        native = host_chain_piece(glyph, source["faces"][face][2])
        origin = f"chain {node}, cut from {char}"
        if at_root and source.get("standaloneNativeSize"):
            # The turn of 乐 spans its character: alone, it keeps its size and weight, its centre
            # moved to the face's.
            shift = [(self.face[a] + self.face[a + 2] - native.box[a] - native.box[a + 2]) / 2 for a in (0, 1)]
            frame = tuple(edge + shift[i % 2] for i, edge in enumerate(native.box))
            target = fitted(native.box, mapped(frame, self.face, region), 1.0)
            return [Placed(native, native.box, target, native=self.ink(node, native), origin=origin, fixed=True)]
        spans = source.get("strokeSpans", {}).get(face)
        hook_run = source.get("hookRun", {}).get(face)
        pen = source.get("standalonePen", {}).get(face)
        gap = source.get("uprightGap", {}).get(style)
        # Alone, a cut that can stretch fills the writing face, as the ink `js/`'s published exports
        # drew it with (`chain-ink-metrics.json`) does; a pen frames it by its host's own box.
        frame = None
        if at_root and pen:
            host = self.font.glyph(source["host"]) if self.font.own(source["host"]) else None
            frame = fitted(host.box if host is not None else native.box, self.face)
        elif at_root and (spans or gap):
            frame = self.face
        piece = (fit_stroke_spans(native, spans, frame, hook_run, pen) if spans and frame
                 else widen_upright_gap(native, gap, frame) if gap and frame else native)
        # At the root the cut keeps where it stands in its host; inside a description it fills its box.
        target = mapped(frame or piece.box, self.face, region) if at_root else region
        return [Placed(piece, piece.box, target, native=self.ink(node, piece), origin=origin,
                       spans=(spans, hook_run) if spans and not at_root else None)]

    @property
    def _style_name(self) -> str:
        return getattr(getattr(self.font, "style", None), "name", None) or "sans"

    def _own_glyph(self, char: str) -> Part | None:
        return self.font.glyph(char) if self.font.own(char) else None

    def _donated(self, stroke) -> Part | None:
        """A stroke outline from `stroke_donors`, wound the way the face's own glyphs are."""
        if stroke is None:
            return None
        from .marks import _reversed
        from .stroke_donors import winds_back

        # The winding is the font's, read from any of its plain glyphs the drawing may use.
        like = next((g for ch in "一二十口" if ch not in self.exclude and (g := self._own_glyph(ch)) is not None), None)
        if like is None or winds_back(stroke.part) == winds_back(like):
            return stroke.part
        return Part([_reversed(c) for c in stroke.part.contours])

    def _cut_stroke(self, char: str) -> Part | None:
        """A stroke the face's bundled outlines or one of its own characters supply whole (㇉ from 马)."""
        from .stroke_donors import native_stroke, stroke_donor

        host = stroke_donor(char, self._style_name)
        if host is not None and host in self.exclude:
            return None
        cuts = self.__dict__.setdefault("_cut_strokes", {})
        if char not in cuts:
            cuts[char] = self._donated(native_stroke(char, self._style_name, self._own_glyph))
        return cuts[char]

    def _chain_stroke(self, char: str) -> Part | None:
        """A stroke a chain is joined from: the face's own glyph, else one cut from a donor or rebuilt
        from other strokes, else another font's glyph (`js/`'s `chainStroke`)."""
        from .stroke_donors import reconstruct_stroke

        if char in self.exclude:
            return None
        if (own := self._own_glyph(char)) is not None:
            return own
        return (self._cut_stroke(char) or self._donated(reconstruct_stroke(char, self._style_name, self._chain_stroke))
                or self.font.glyph(char))

    def _rising_stroke(self) -> Part | None:
        """The face's own ㇀, or the one cut from its donor: no other font's joins its 又."""
        return self._own_glyph("㇀") or self._cut_stroke("㇀")

    def _face_stroke(self, char: str) -> str:
        """A CJK stroke the face lacks, drawn as the unified ideograph of the same stroke (㇕ as 𠃍)."""
        from .stroke_chain import STROKE_ALIASES

        own = STROKE_ALIASES.get(char)
        if own is None or self._style_name == "sans" or char in self.exclude or own in self.exclude or self.font.own(char):
            return char
        return own if self._leaf_glyph(own) is not None else char

    def _joined_stroke(self, stroke: str, char: str) -> Part | None:
        """A CJK stroke (U+31C0–U+31EF) the face has no glyph of, cut from a character that holds it,
        or joined end to end from other strokes where the face has neither."""
        from .stroke_chain import STROKE_ALIASES

        if (len(stroke) != 1 or not 0x31C0 <= ord(stroke) <= 0x31EF or self._style_name == "sans"
                or stroke in self.exclude or self.font.own(char)):
            return None
        own = STROKE_ALIASES.get(stroke, stroke)
        if own in self.exclude:
            return None
        return self._cut_stroke(own) or (self._chain_stroke(own) if char == stroke else None)

    @staticmethod
    def _bridge_chen_to_2e77e(chen: Part, gun: Part) -> Part | None:
        """Bridge the two middle horizontal bars of a 辰 glyph or host cut with an unscaled-width 丨."""
        x0, _, x1, _ = chen.box
        cx = x0 + 0.54 * (x1 - x0)
        ys = []
        for contour in chen.contours:
            pts = contour.light
            n = len(pts)
            for i in range(n):
                ax, ay = pts[i]
                bx, by = pts[(i + 1) % n]
                if (ax <= cx < bx) or (bx <= cx < ax):
                    ys.append(ay + (cx - ax) / (bx - ax) * (by - ay))
        ys.sort()
        bars = sorted(
            ((ys[i], ys[i + 1]) for i in range(0, len(ys) - 1, 2) if ys[i + 1] - ys[i] > 10),
            key=lambda b: b[0],
            reverse=True,
        )
        if len(bars) < 3:
            return None
        y_hi = (bars[1][0] + bars[1][1]) / 2
        y_lo = (bars[2][0] + bars[2][1]) / 2
        if y_hi <= y_lo:
            return None
        gx0, gy0, gx1, gy1 = gun.box
        gcx, gh = (gx0 + gx1) / 2, max(1e-6, gy1 - gy0)

        def xf(arr: np.ndarray) -> np.ndarray:
            out = arr.copy()
            out[:, 0] = cx + (out[:, 0] - gcx)
            out[:, 1] = y_lo + (out[:, 1] - gy0) * ((y_hi - y_lo) / gh)
            return out

        stem = [replace(c, light=xf(c.light), heavy=xf(c.heavy)) for c in gun.contours]
        return Part(list(chen.contours) + stem)

    def _native_2e77e(self) -> Part | None:
        """Synthesize 𮝾 (⿸厂⿱工{25}) from the face's own 辰 plus an undistorted vertical stem 丨
        bridging 辰's two middle horizontal bars when the face lacks a native 𮝾 glyph."""
        if self.font.has("𮝾") or any(ch in self.exclude for ch in ("𮝾", "辰", "丨")):
            return None
        chen, gun = self.font.glyph("辰"), self.font.glyph("丨")
        return self._bridge_chen_to_2e77e(chen, gun) if chen and gun else None

    def _yen_glyph(self) -> Part | None:
        """円 of a face without one, opened out from the foot of its own 靑 to the size of its 冂."""
        if self.font.own("円") or any(ch in self.exclude for ch in ("円", "靑", "冂")):
            return None
        if not (self.font.own("靑") and self.font.own("冂")):
            return None
        if not hasattr(self, "_yen_opened"):
            qing, frame = self.font.glyph("靑"), self.font.glyph("冂")
            drawn = qing is not None and frame is not None and qing.contours and frame.contours
            opened = yen_points([c.light for c in qing.contours], [c.box for c in qing.contours], frame.box) if drawn else None
            self._yen_opened = opened and Part([
                replace(qing.contours[i], light=qing.contours[i].light + shift, heavy=qing.contours[i].heavy + shift,
                        width=qing.contours[i].width, weigh=None)
                for i, shift in opened])
        return self._yen_opened

    def _yen_fits(self, box: Box) -> bool:
        """Whether `box` is near enough the shape of the 円 opened out from 靑 to take it whole; a flat
        cell takes the foot of 靑 as cut."""
        own = self._yen_glyph()
        return own is not None and self._stretch(own.box, box) <= YEN_STRETCH

    def _variant_donor_excluded(self, char: str) -> bool:
        if char == _JI_VARIANT_KEY and self.font._name(char) is None:
            record = _JI_VARIANT.get(self.font.style_name)
            return char in self.exclude or record is None or any(donor in self.exclude for donor in record["donors"])
        if char not in ("冒\U000E0101", "冒\U000E0103"):
            return False
        if self.font._name(char) is not None:
            return False
        return (char in self.exclude or "冒" in self.exclude
                or (self._style_name == "pen-writing" and "二" in self.exclude))

    def _chuo_variant_glyph(self, char: str) -> Part | None:
        """Build native ⻌ (1-dot), ⻍ (2-dot), and ⻎ (1-dot double-bend) from the face's own 辶/⻌
        (and 廴 for ⻎) when the face lacks a native glyph (Fangsong), carries a mismatched
        non-Kai codepoint (Regular), or draws ⻎ as a single-bend ⻌ clone (Pen Writing)."""
        if char not in self._CHUO_VARIANTS or char in self.exclude:
            return None
        override = self._style_name == "regular" or (self._style_name == "pen-writing" and char == "⻎")
        if not override and self.font.own(char):
            return None
        base_char = "⻌" if (self._style_name == "pen-writing" and char == "⻎"
                           and "⻌" not in self.exclude and self.font.own("⻌")) else "辶"
        if base_char in self.exclude or not self.font.own(base_char):
            return None
        g_chuo = self.font.glyph(base_char)
        if g_chuo is None or len(g_chuo.contours) < 2:
            return None
        if char == "⻌":
            return g_chuo

        def _shift(c: Contour, dx: float, dy: float, sx: float = 1.0, sy: float = 1.0, ox: float = 0.0, oy: float = 0.0) -> Contour:
            def _xf(pts: np.ndarray) -> np.ndarray:
                out = pts.copy()
                out[:, 0] = ox + (out[:, 0] - ox) * sx + dx
                out[:, 1] = oy + (out[:, 1] - oy) * sy + dy
                return out
            width = (c.width[0] * sx, c.width[1] * sy) if c.width is not None else None
            scaled = (c.scaled[0] * sx, c.scaled[1] * sy)
            return replace(c, light=_xf(c.light), heavy=_xf(c.heavy), width=width, scaled=scaled, upright=None)

        dot = min(g_chuo.contours, key=lambda c: c.box[2] - c.box[0])
        body_contours = [c for c in g_chuo.contours if c is not dot]
        bx0 = min(c.box[0] for c in body_contours)
        by0 = min(c.box[1] for c in body_contours)
        bx1 = max(c.box[2] for c in body_contours)
        dx0, dy0, dx1, dy1 = dot.box
        dw, dh = dx1 - dx0, dy1 - dy0
        if char == "⻍":
            gap = max(dh * 0.25, 34.0)
            body_scaled = [_shift(c, 0.0, 0.0, 1.0, 0.90, bx0, by0) for c in body_contours]
            sby1 = max(c.box[3] for c in body_scaled)
            dcx, dcy = (dx0 + dx1) / 2.0, (dy0 + dy1) / 2.0
            low_dot = _shift(dot, -dw * 0.20, (sby1 + gap * 0.9) - dy0, 0.94, 0.94, dcx, dcy)
            hi_dot = _shift(dot, dw * 0.12, (low_dot.box[3] + gap * 0.85) - dy0, 0.94, 0.94, dcx, dcy)
            return Part([hi_dot, low_dot, *body_scaled])
        if char == "⻎":
            # Prefer the enclosing 廴 contour from native 建 (already shaped to wrap an inner
            # component with authentic brush curvature and baseline sweep), falling back to 廴.
            yin_contours: list[Contour] | None = None
            yin_box: Box | None = None
            if "建" not in self.exclude and self.font.own("建"):
                g_jian = self.font.glyph("建")
                if g_jian is not None and g_jian.contours:
                    jx0, jy0, jx1, _ = g_jian.box
                    jw = max(jx1 - jx0, 1.0)
                    cands = [
                        c for c in g_jian.contours
                        if (c.box[2] - c.box[0]) >= 0.78 * jw and c.box[0] <= jx0 + 50.0 and c.box[1] <= jy0 + 50.0
                    ]
                    if cands:
                        best = max(cands, key=lambda c: c.box[2] - c.box[0])
                        yin_contours = [best]
                        yin_box = best.box
            if yin_contours is None or yin_box is None:
                if "廴" in self.exclude or not self.font.own("廴"):
                    return None
                g_yin = self.font.glyph("廴")
                if g_yin is None or not g_yin.contours:
                    return None
                yin_contours = list(g_yin.contours)
                yin_box = g_yin.box
            yx0, yy0, yx1, yy1 = yin_box
            yw, yh = max(yx1 - yx0, 1.0), max(yy1 - yy0, 1.0)
            bw = bx1 - bx0
            dot_lift = max(dh * 0.20, 24.0)
            gap = max(dh * 0.30, 42.0)
            target_y1 = (dy0 + dot_lift) - gap
            target_h = max(target_y1 - by0, 1.0)
            sx = bw / yw
            sy = min(1.0, target_h / yh)
            def _trim_yin_left_overshoot(sc: Contour) -> Contour:
                """Trim the left-crossing overshoot peninsula of 建/廴 so ⻎'s lower-left joins cleanly without crossing over."""
                if not sc.ops or len(sc.light) == 0:
                    return sc
                sbx0, sby0, sbx1, sby1 = sc.box
                sbw, sbh = max(sbx1 - sbx0, 1.0), max(sby1 - sby0, 1.0)
                spans = []
                off = 0
                for oi, op in enumerate(sc.ops):
                    n = op[1] if isinstance(op, tuple) else (0 if op == "Z" else 1)
                    p0, p1 = off, off + n
                    off = p1
                    if n > 0:
                        seg = sc.light[p0:p1]
                        xmin = float(seg[:, 0].min())
                        ymid = float((seg[:, 1].min() + seg[:, 1].max()) / 2.0)
                        ex, ey = float(seg[-1, 0]), float(seg[-1, 1])
                        spans.append((oi, p0, p1, xmin, ymid, ex, ey))
                best_idx, best_x = -1, float("inf")
                for si in range(1, len(spans)):
                    _, _, _, xmin, ymid, _, _ = spans[si]
                    if sby0 + 0.20 * sbh <= ymid <= sby0 + 0.48 * sbh and xmin < sbx0 + 0.10 * sbw and xmin < best_x:
                        best_x = xmin
                        best_idx = si
                if best_idx > 0:
                    def _in_band(s: tuple) -> bool:
                        return s[5] < sbx0 + 0.16 * sbw and sby0 + 0.18 * sbh <= s[6] <= sby0 + 0.50 * sbh
                    start = best_idx
                    while start > 1 and _in_band(spans[start - 1]):
                        start -= 1
                    end = best_idx
                    while end + 1 < len(spans) and _in_band(spans[end]):
                        end += 1
                    entry, exit_s = spans[start - 1], spans[end]
                    if (start > 0 and end > start and end < len(spans)
                            and entry[5] >= sbx0 + 0.15 * sbw and exit_s[5] >= sbx0 + 0.15 * sbw
                            and abs(entry[6] - exit_s[6]) <= 0.14 * sbh and abs(entry[5] - exit_s[5]) <= 0.10 * sbw):
                        first_op, last_op = spans[start][0], spans[end][0]
                        cut_p0, exit_end = spans[start][1], spans[end][2]
                        new_ops = [*sc.ops[:first_op], ("lineTo", 1, False), *sc.ops[last_op + 1:]]
                        new_light = np.vstack([sc.light[:cut_p0], sc.light[exit_end - 1:exit_end], sc.light[exit_end:]])
                        new_heavy = np.vstack([sc.heavy[:cut_p0], sc.heavy[exit_end - 1:exit_end], sc.heavy[exit_end:]])
                        return replace(sc, ops=new_ops, light=new_light, heavy=new_heavy, upright=None)
                return sc

            yin_shaped = [_trim_yin_left_overshoot(_shift(c, bx0 - yx0, by0 - yy0, sx, sy, yx0, yy0)) for c in yin_contours]
            # Align the dot horizontally over the upper double-bend of the shaped 廴.
            scaled_top_y = by0 + yh * sy
            top_cut = by0 + 0.72 * (scaled_top_y - by0)
            top_xs = [float(x) for c in yin_shaped for x, y in c.light.tolist() if y >= top_cut]
            dcx, dcy = (dx0 + dx1) / 2.0, (dy0 + dy1) / 2.0
            dot_dx = max(-0.35 * dw, min(0.35 * dw, (min(top_xs) + max(top_xs)) / 2.0 - dcx)) if top_xs else 0.0
            hi_dot = _shift(dot, dot_dx, dot_lift, 0.96, 0.96, dcx, dcy)
            return Part([hi_dot, *yin_shaped])
        return None

    def _leaf_glyph(self, char: str) -> Part | None:
        """The outline a single character is drawn with (`js/`'s `drawnGlyph`): a stroke the face lacks
        comes from a donor in the face itself (◝ from its 〇) before another font's glyph."""
        stroke, char = char, self._face_stroke(char)
        if self._variant_donor_excluded(char):
            return None
        if char in _EXTENSIONS and isinstance(self.font, Font) and (record := self.font.extension(char)):
            if self._excludes_leaf(char) or any(self._excludes_leaf(ch) for ch in record["donors"]):
                return None
        if char in ("幵\U000e0102", "幵\U000e0103") and self.font._name(char) is None:
            rising = char == "幵\U000e0102"
            takes_foot = self._style_name != "woodblock" or not rising
            if (self._excludes_leaf(char)
                    or (self._style_name != "fangsong" and self._excludes_leaf("幵"))
                    or (takes_foot and self._excludes_leaf("开"))):
                return None
        if char in self._CHUO_VARIANTS and (chuo := self._chuo_variant_glyph(char)) is not None:
            return chuo
        if char == "𮝾" and (native := self._native_2e77e()) is not None:
            return native
        if char == "円" and (yen := self._yen_glyph()) is not None:
            return yen
        if (joined := self._joined_stroke(stroke, char)) is not None:
            return joined
        if self._style_name == "regular" and char not in self.exclude and (latin := _regular_latin().get(char)) is not None:
            return latin[0]
        from .stroke_donors import stroke_donor

        glyph = self.font.glyph(char)
        if glyph is None and char == "㐅" and "㐅" not in self.exclude and "乂" not in self.exclude:
            return self._leaf_glyph("乂")
        if glyph is None and char == "夊" and "夊" not in self.exclude and "夂" not in self.exclude:
            return self._leaf_glyph("夂")
        if stroke_donor(char, self._style_name) is None or char in self.exclude or (glyph is not None and self.font.own(char)):
            return glyph
        return self._cut_stroke(char) or glyph

    def _you_chain(self, node: str, region: Box, at_root: bool) -> list[Placed] | None:
        """The Korean hooked 又 drawn from the face's 又 and ㇀ (`js/`'s `youChainParts`)."""
        from .you_chain import PARTS, is_you_chain, whole_glyph

        if not is_you_chain(node) or self._excludes_leaf(node) or self.exclude.intersection(PARTS):
            return None
        glyph, stroke = self._own_glyph("又"), self._rising_stroke()
        if glyph is None or stroke is None:
            return None
        box = glyph.box
        room = fitted(box, region)
        scale = None if at_root else ((room[2] - room[0]) / (box[2] - box[0]), (room[3] - room[1]) / (box[3] - box[1]))
        parts = whole_glyph(glyph, stroke, self._style_name, scale)
        if parts is None:
            return None
        frame = tuple(pick(p.box[k] for p in parts) for k, pick in enumerate((min, min, max, max)))
        target = mapped(frame, self.face, region) if at_root else fitted(frame, region)
        return [Placed(part, part.box, mapped(part.box, frame, target), native=self.ink(node, part),
                       origin=f"chain {node}, glyphs 又 and ㇀", fixed=at_root) for part in parts]

    def _bent_stroke(self, node: str, region: Box) -> list[Placed] | None:
        """A stroke of several bends, drawn with the pen of `bent_stroke` at the size of its room."""
        from .stroke_chain import parse_chain

        if self._measuring_bends:
            return None
        bent = bent_stroke(node)
        if (bent is None or self._excludes_leaf(node) or drawing_chain(node) in self.exclude
                or any(stroke.char in self.exclude for stroke in parse_chain(node)[0])):
            return None
        style = getattr(getattr(self.font, "style", None), "name", None)
        # In a stack the 3 stands clear of the bar over or under it.
        x0, y0, x1, y1 = region
        clear = min(0.45 * self.font.stem[0][0], 0.12 * (y1 - y0)) if bent.kind == "three" and y1 - y0 < 0.85 * (x1 - x0) else 0
        part = bent_part(bent, style, bent_room(bent, (x0, y0 + clear, x1, y1 - clear)), self.font.stem[1 if bent.lying_wave else 0], upright=self.font.stem[0])
        placed = Placed(part, part.box, part.box, origin=f"chain {node}, pen")
        placed.native = self.ink(node, part)
        return [placed]

    def _under_cover(self, op: str, children: list[Node], groups: list[list[Placed]], region: Box | None = None) -> None:
        """The part under a lying bent stroke, or under a cover, brought to it."""
        if self._measuring_bends:
            return _fit_under_cover(op, children, groups)
        if op == "⿰" and len(children) == 2:
            self._fit_beside_bent(children, groups)
        if op == "⿱" and len(groups) == 2 and groups[0] and groups[1]:
            foot = bent_stroke(children[1]) if isinstance(children[1], str) else None
            if len(groups[1]) == 1 and groups[1][0].origin.endswith(", pen") and foot and foot.lying_wave:
                self._fit_above_wave(groups, foot, region, children[0])
                return
            head = bent_stroke(children[0]) if isinstance(children[0], str) else None
            if len(groups[0]) == 1 and head and head.kind == "lie":
                self._fit_under_wave(groups, head)
                return
        _fit_under_cover(op, children, groups)

    def _fit_beside_bent(self, children: list[Node], groups: list[list[Placed]]) -> None:
        """An upright bent stroke beside a part: as high as that part's ink."""
        bent = [bent_stroke(child) if isinstance(child, str) else None for child in children]
        i = next((i for i, b in enumerate(bent) if b is not None and b.kind == "up"), None)
        if (i is None or bent[1 - i] is not None or len(groups[i]) != 1 or not groups[1 - i]
                or not groups[i][0].origin.endswith(", pen")):
            return
        x0, y0, x1, y1 = _ink_box(groups[i])
        _, low, _, high = _ink_box(groups[1 - i])
        if high - low < 0.5 * (y1 - y0):
            return
        style = getattr(getattr(self.font, "style", None), "name", None)
        part = bent_part(bent[i], style, (x0, low, x1, high), self.font.stem[0])
        groups[i][0] = replace(groups[i][0], part=part, source=part.box, target=part.box,
                               native=self.ink(children[i], part))

    def _fit_above_wave(self, groups: list[list[Placed]], bent: Bent, region: Box | None, head: Node) -> None:
        """A low wave below a group leaves the rest of the column for the upper ink."""
        upper, wave = groups[0], groups[1][0]
        base = _ink_box(upper)
        if _area(base) <= 0:
            return
        left, low, right, high = _ink_box([*upper, wave])
        bottom, top = (region[1], region[3]) if region else (low, high)
        stem = self.font.stem[1]
        other = bent_stroke(head) if isinstance(head, str) else None
        pair = other and other.lying_wave and len(upper) == 1 and upper[0].origin.endswith(", pen")
        stroke = _is_stroke(head)
        inset = 0 if pair or stroke else (right - left) * 0.035
        room = bent_room(bent, (left + inset, bottom, right - inset, top))
        height = min(room[3] - room[1], (top - bottom) * 0.4)
        gap = min(0.2 * (top - bottom), max(0.055 * (top - bottom), WAVE_GAP * stem[0]))
        spare = top - bottom - height - gap
        if spare <= 0:
            return
        head_room = bent_room(other, (left, bottom, right, top)) if pair else base
        head_height = min(head_room[3] - head_room[1], (top - bottom) * 0.4) if pair else base[3] - base[1]
        pad = max(0, (spare - head_height) / 2) if pair or stroke else 0
        foot = bottom + pad + height + gap

        def draw(p: Placed, shape: Bent, y: float, size: float) -> Placed:
            part = bent_part(shape, self.font.style.name, (room[0], y, room[2], y + size), stem, upright=self.font.stem[0])
            return replace(p, part=part, source=part.box, target=part.box, fixed=True,
                           native=sum(c.length for c in part.contours))

        groups[1][0] = draw(wave, bent, bottom + pad, height)
        if pair:
            upper[0] = draw(upper[0], other, top - pad - head_height, head_height)
            return
        # Keep a single dot or bar at its own size.
        growth = 1 if stroke else WAVE_GROWTH
        width = min(right - left, growth * (base[2] - base[0]))
        mid = (left + right) / 2
        goal = (mid - width / 2, max(foot, top - pad - growth * (base[3] - base[1])), mid + width / 2, top - pad)
        for p in upper:
            p.target = mapped(p.target, base, goal)

    def _fit_under_wave(self, groups: list[list[Placed]], bent: Bent) -> None:
        """A lying bent stroke over `groups[1]`: as wide as the top bar under it and no higher than a
        written one, the part below growing into the room it leaves. Its last leg, where it falls, comes
        down on the right end of that bar, as the wave over 平 is printed (吳德壽 1997, p. 111)."""
        lower, stem = groups[1], self.font.stem[1 if bent.lying_wave else 0]
        base, wave = _ink_box(lower), _ink_box(groups[0])
        frame = (min(base[0], wave[0]), min(base[1], wave[1]), max(base[2], wave[2]), max(base[3], wave[3]))
        if base[3] <= base[1]:
            return

        # Thickening can close the slit below a short sloping bar in the mask (Regular 平).
        bar = _top_bar(lower)
        if bar is None and bent.lying_wave and any(any(p.weight) for p in lower):
            bar = _top_bar([replace(p, weight=(0., 0.)) for p in lower])
        bar = bar or base
        # As wide as the bar, or as a bar of common length where a brush writes it short.
        spread = min(1.35, (frame[2] - frame[0]) / (base[2] - base[0]))
        wide = spread * max(bar[2] - bar[0], WAVE_WIDTH * (base[2] - base[0]))
        room = bent_room(bent, (0, frame[1], wide, frame[3]))
        landing = bent.ends_low and len(bar) > 4 and bar[5] < WAVE_LEVEL * self.font.stem[1][0]
        high = min(room[3] - room[1], 0.3 * (frame[3] - frame[1]))
        gap = 0.45 * stem[0] if bent.lying_wave and landing else self.font.stem[0][0] * WAVE_GAP
        top = frame[3] - high - gap
        if top <= base[1]:
            return
        share = min((top - base[1]) / (base[3] - base[1]), WAVE_GROWTH)
        # The part grows into the room both ways about its own middle, inside the frame.
        across, middle = max(1, min(spread, share)), (base[0] + base[2]) / 2
        goal = max(frame[0], min(middle - (base[2] - base[0]) * across / 2, frame[2] - (base[2] - base[0]) * across))
        for p in lower:
            x0, y0, x1, y1 = p.target
            p.target = (goal + (x0 - base[0]) * across, base[1] + (y0 - base[1]) * share,
                        goal + (x1 - base[0]) * across, base[1] + (y1 - base[1]) * share)
        # Carry the same bar and landing through the change of scale.
        if bent.lying_wave:
            edge = bar[4] if landing else bar[3]
            bar = (goal + (bar[0] - base[0]) * across, base[1] + (bar[1] - base[1]) * share,
                   goal + (bar[2] - base[0]) * across, base[1] + (bar[3] - base[1]) * share,
                   base[1] + (edge - base[1]) * share)
        else:
            bar = _top_bar(lower) or _ink_box(lower)
        grown = _ink_box(lower)
        foot, wide = grown[3] + gap, max(bar[2] - bar[0], WAVE_WIDTH * (grown[2] - grown[0]))
        # Its right end stays over the end of the bar, for the last leg to come down there.
        middle_x = (grown[0] + grown[2]) / 2
        left = max(grown[0], min(bar[2] + 0.02 * (grown[2] - grown[0]) - wide / 2, middle_x) - wide / 2)
        # The fall lands on a bar that is the top of its part. Over a dot or a stem (康, 華) the wave stands clear.
        lands = landing if bent.lying_wave else bent.ends_low and len(bar) > 4 and bar[5] < WAVE_LEVEL * self.font.stem[1][0]
        style = getattr(getattr(self.font, "style", None), "name", None)
        part = bent_part(bent, style, (left, foot, left + wide, foot + high), stem,
                         (bar[2] - 0.65 * self.font.stem[0][0], bar[4] - WAVE_REACH * stem[0]) if lands else None, self.font.stem[0])
        groups[0][0] = replace(groups[0][0], part=part, source=part.box, target=part.box, fixed=bent.lying_wave,
                               native=sum(c.length for c in part.contours))
        if lands:
            # The two are written touching, so `_clear` keeps no gap between them.
            self._spaced[:] = [row for row in self._spaced if row[1] is not groups[0] or row[2] is not lower]

    def _chain_form(self, node: str, region: Box, at_root: bool) -> list[Placed] | None:
        """A stroke chain no host draws, joined from the face's own strokes (`js/`'s `chainParts`):
        alone it keeps its own size within the face; inside a description it fills its box."""
        from .stroke_chain import chain_form

        if self._excludes_leaf(node) or drawing_chain(node) in self.exclude:
            return None
        # Which strokes and donors a chain is joined from depends on what is excluded.
        forms = self.__dict__.setdefault("_chain_forms", {})
        if (node, frozenset(self.exclude)) not in forms:
            forms[node, frozenset(self.exclude)] = chain_form(node, self._chain_stroke)
        form = forms[node, frozenset(self.exclude)]
        if form is None:
            return None
        x0, y0, x1, y1 = mapped(form["frame"], self.face, region)
        target = (max(x0, region[0]), max(y0, region[1]), min(x1, region[2]), min(y1, region[3])) if at_root else region
        corrected = CHAIN_CORRECTIONS.get(node)
        origin = f"chain {node}, reference {corrected}" if corrected else f"chain {node}"
        return [Placed(part, part.box, mapped(part.box, form["frame"], target), native=form["ink"], origin=origin)
                for part in form["parts"]]

    def _wheat_face(self, region: Box) -> list[Placed]:
        """The checked 榛, sweep and 麺 cuts for the described enclosure in Zhuque, TW-Kai and Nôm Na Tống."""
        from .web_export import decode_part, outline_digest, part_record

        cuts = _WHEAT_FACE_CUTS.get(getattr(getattr(self.font, "style", None), "name", None), ())
        parts = []
        for cut in cuts:
            host = cut["host"]
            if host in self.exclude or (glyph := self.font.glyph(host)) is None:
                return []
            if outline_digest(part_record(glyph)["p"]) != cut["digest"]:
                return []
            if "body" in cut:
                body = cut["body"]
                width = tuple(body["w"]) if "w" in body else None
                ops_map = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo"}
                contours = [
                    Contour(
                        [(ops_map[op], int(n or 1), bool(star)) for op, n, star in re.findall(r"([MLQ])(\d*)(\*?)", ops)],
                        light,
                        heavy,
                        width=width,
                    )
                    for ops, light, heavy in decode_part(body)
                ]
                part = Part(contours)
            else:
                part = Part([glyph.contours[i] for i in cut["contours"]])
            weight = tuple(cut["weight"]) if "weight" in cut else (0.0, 0.0)
            parts.append(
                Placed(
                    part,
                    part.box,
                    tuple(cut["box"]),
                    origin=f"construct {cut['label']}",
                    weight=weight,
                    fixed="weight" in cut,
                )
            )
        if parts:
            frame = self.font.glyph("麺").box
            for part in parts:
                part.target = mapped(part.target, frame, region)
        return parts

    def _joined(self, node: Node) -> Node:
        """`node` with each operand that spells a drawn character replaced by that character, from
        the innermost out: ⿱艹⿰口南 as ⿱艹喃."""
        if type(node) is not tuple:
            return node
        operands = []
        for operand in node[1:]:
            operand = self._joined(operand)
            if type(operand) is tuple and key(operand) not in self.spelled:
                name = self.by_sequence.get(key(operand))
                if name is not None and name not in self.exclude:
                    operand = name
            operands.append(operand)
        return (node[0], *operands)

    def _foreign(self, char: str) -> bool:
        """Whether only a fallback font of another design draws `char`."""
        style = getattr(self.font, "style", None)
        own = getattr(self.font, "own", None)
        return style is not None and own is not None and not getattr(style, "kindred", True) and not own(char)

    def _node(self, node: Node, region: Box, at_root: bool = False, regroup: bool = True) -> list[Placed]:
        """`node` drawn into `region` (`_node_parts`), a dot held by ⿺ kept the size of a dot and a
        falling stroke at the head of a stack drawn as one is there."""
        if self.hosted and (node == "𧰧" or type(node) is tuple and node == ("㇯", "𧰧", "㇒")):
            lower = isinstance(node, tuple)
            if drawn := self._pig_branch(region, lower):
                return [drawn]
        if type(node) is tuple and node == ("⿱", "丆", "皿") and not self._shared_off:
            joined = self._barred_blood(region)
            if joined is not None:
                self._shared_frames.add(id(joined))
                return [joined]
        ticked = self._head_tick(node, region, at_root, regroup)
        if ticked is not None:
            return ticked
        fallen = (None if not self.hosted or any(fall in self.exclude for fall in FALLS)
                  else falling_top(node, lambda child: _is_stroke(_unwrap_variant(child))))
        if fallen is not None and (node[1] == "㇒" or self._leaf_glyph("㇒") is not None):
            from .stroke_donors import stroke_donor

            parts = self._node_parts(fallen, region, at_root, regroup)
            seat_falling_top(parts, fallen, self._cut_stroke(FALLING_TOP),
                             stroke_donor(FALLING_TOP, self._style_name), self.ink("㇒"))
            return parts
        # Characters are described with 辶 whichever walk they draw, so the counted walks take their cuts.
        walked = type(node) is tuple and node[0] == "⿺" and node[1] in (ONE_DOT_WALK, TWO_DOT_WALK)
        walk = renoded(node, ["辶", *node[2:]]) if walked else node
        parts = self._node_parts(walk, region, at_root, regroup)
        if ((walked and node[1] == ONE_DOT_WALK)
                or (type(node) is tuple and node[0] == "⿺" and node[1] == "辶")
                or (at_root and node == "辶")):
            seat_one_dot(parts)
        elif walked and not seat_two_dots(parts):
            parts = self._walk_apart(walk, parts, region, at_root, regroup)
        if (type(node) is tuple and node[0] in SPOTS and len(node) == 3
                and isinstance(node[1], str) and node[1] in DOT_HELD_PARTS
                and node[2] in LONE_DOTS and len(parts) > 1):
            return self._dot_held(node, parts, region, at_root)
        if type(node) is tuple and node[0] == "⿺" and node[1] != "乚" and node[2] in LONE_DOTS and len(parts) > 1:
            own = None if node[2] in self.exclude else self._leaf_glyph(node[2])
            if own is not None:
                parts[-1] = self._lone_dot(parts[-1], own, node[2], region)
        # 《篇海》 row 70 (⿱畾⿱㇒⿻一止): flatten 畾 slightly (~44% height) to open vertical room, then
        # seat each face's native slanting ㇒ (host 采) at 𡋨-like width (~42% of 一) and angle across 止's stem top.
        if (type(node) is tuple and node[0] == "⿱" and node[1] == "畾"
                and type(node[2]) is tuple and node[2][0] == "⿱" and node[2][1] in ("㇒", "丿")
                and type(node[2][2]) is tuple and node[2][2][0] == "⿻" and len(node[2][2]) == 3
                and node[2][2][1] in ("一", "㇐") and node[2][2][2] == "止" and len(parts) >= 4):
            slash_idx = len(parts) - 3
            slash, bar, stop = parts[slash_idx], parts[-2], parts[-1]
            if stop.origin == "glyph 止" and bar.origin in ("glyph 一", "glyph ㇐"):
                lei_parts = parts[:slash_idx]
                top_y1 = max(p.target[3] for p in lei_parts)
                lei_y0 = min(p.target[1] for p in lei_parts)
                bot_y0 = stop.target[1]
                total_h = top_y1 - bot_y0
                if total_h > 0 and top_y1 > lei_y0:
                    new_lei_y0 = top_y1 - 0.46 * total_h
                    if lei_y0 < new_lei_y0:
                        sy = (top_y1 - new_lei_y0) / (top_y1 - lei_y0)
                        for i in range(slash_idx):
                            p = parts[i]
                            parts[i] = replace(p, target=(p.target[0], new_lei_y0 + (p.target[1] - lei_y0) * sy,
                                                          p.target[2], new_lei_y0 + (p.target[3] - lei_y0) * sy))
                    lei_floor = max(lei_y0, new_lei_y0)
                    stem_x = (stop.target[0] + stop.target[2]) / 2.0
                    s_pts = np.vstack([c.light for c in stop.part.contours]) if stop.part.contours else np.empty((0, 2))
                    if len(s_pts) > 0:
                        min_y, max_y = float(s_pts[:, 1].min()), float(s_pts[:, 1].max())
                        head = s_pts[s_pts[:, 1] >= min_y + 0.85 * (max_y - min_y)]
                        sw0 = stop.source[2] - stop.source[0]
                        if len(head) > 0 and sw0 > 0:
                            stem_x = stop.target[0] + (float(head[:, 0].mean()) - stop.source[0]) * ((stop.target[2] - stop.target[0]) / sw0)
                    bar_w = bar.target[2] - bar.target[0]
                    src_w, src_h = slash.source[2] - slash.source[0], slash.source[3] - slash.source[1]
                    native_aspect = src_w / max(src_h, 1.0)
                    target_aspect = min(max(native_aspect, 2.0), 2.7)
                    new_w = 0.39 * bar_w
                    new_h = new_w / target_aspect
                    max_top = lei_floor - 0.02 * total_h
                    max_h = (max_top - stop.target[3]) / 0.62
                    if max_h <= 0:
                        new_h = max(0.05 * total_h, max_top - (stop.target[3] - 0.04 * total_h))
                        new_w = min(new_w, new_h * 3.3)
                    elif new_h > max_h:
                        new_h = max_h
                        new_w = min(new_w, new_h * 3.3)
                    foot_y = min(stop.target[3] - 0.38 * new_h, max_top - new_h)
                    parts[slash_idx] = replace(slash, target=(stem_x - 0.42 * new_w, foot_y, stem_x + 0.58 * new_w, foot_y + new_h))
        if (self._style_name == "regular" and type(node) is tuple and node[0] == "⿸"
                and node[1] in ("厂", "疒", "广") and isinstance(node[2], str) and len(parts) == 2):
            entry = _regular_latin().get(node[2])
            if entry is not None and entry[0] is parts[1].part:
                oy0 = parts[0].target[1]
                oh = parts[0].target[3] - oy0
                ix0, iy0, ix1, iy1 = parts[1].target
                roof = oy0 + (0.80 if node[1] == "厂" else 0.72) * oh
                new_y0 = max(iy0, oy0 - 8.0)
                new_y1 = min(roof, max(iy1 + (new_y0 - iy0), iy1))
                if new_y0 != iy0 or new_y1 != iy1:
                    parts[1] = replace(parts[1], target=fitted(parts[1].part.box, (ix0, new_y0, ix1, new_y1)))
        # Keep wide-base left bars (二/三/工/土) clear of sweeping right legs (欠/攵), and keep the top
        # pair's feet clear of a lower base (貝/心/皿) in stacks like ⿱⿰二欠貝.
        if (type(node) is tuple and node[0] == "⿱"
                and type(node[1]) is tuple and node[1][0] == "⿰"
                and node[1][1] in ("二", "三", "工", "土") and node[1][2] in ("欠", "攵")
                and node[2] in ("貝", "心", "皿") and len(parts) in (2, 3)):
            rw, rh = region[2] - region[0], region[3] - region[1]
            if rw > 0 and rh > 0:
                if len(parts) == 3:
                    left, right = parts[0], parts[1]
                    h_gap = 0.032 * rw
                    overlap = (left.target[2] + h_gap) - right.target[0]
                    if overlap > 0:
                        min_lw, min_rw = 0.26 * rw, 0.42 * rw
                        max_trim_l = max(0.0, (left.target[2] - left.target[0]) - min_lw)
                        trim_l = min(0.7 * overlap, max_trim_l)
                        max_nudge_r = max(0.0, (right.target[2] - right.target[0]) - min_rw)
                        nudge_r = min(overlap - trim_l, max_nudge_r)
                        extra_l = min(overlap - trim_l - nudge_r, max(0.0, max_trim_l - trim_l))
                        if trim_l + extra_l > 0:
                            parts[0] = replace(left, target=(left.target[0], left.target[1], left.target[2] - trim_l - extra_l, left.target[3]))
                        if nudge_r > 0:
                            parts[1] = replace(right, target=(right.target[0] + nudge_r, right.target[1], right.target[2], right.target[3]))
                top_parts, bot = parts[:-1], parts[-1]
                top_y0 = min(p.target[1] for p in top_parts)
                top_y1 = max(p.target[3] for p in top_parts)
                v_gap = 0.035 * rh
                need = v_gap - (top_y0 - bot.target[3])
                if need > 0 and top_y1 > top_y0 and bot.target[3] > bot.target[1]:
                    lift = min(0.65 * need, (top_y1 - top_y0) * 0.22)
                    drop = min(need - lift, (bot.target[3] - bot.target[1]) * 0.22)
                    new_top_y0 = top_y0 + lift
                    scale_y = (top_y1 - new_top_y0) / (top_y1 - top_y0)
                    for i, p in enumerate(top_parts):
                        parts[i] = replace(p, target=(p.target[0], new_top_y0 + (p.target[1] - top_y0) * scale_y,
                                                      p.target[2], new_top_y0 + (p.target[3] - top_y0) * scale_y))
                    parts[-1] = replace(bot, target=(bot.target[0], bot.target[1], bot.target[2], bot.target[3] - drop))
        if isinstance(node, tuple) and has_ga(node) and len(parts) > 1:
            bare = strip_ga(node)
            bare_encoded = self.by_sequence.get(key(bare)) or self.by_sequence.get(key(self._joined(bare)))
            if bare_encoded is not None and bare_encoded not in self.exclude and not self._foreign(bare_encoded):
                bare_glyph = self.font.glyph(bare_encoded)
                if bare_glyph is not None:
                    want_box = fitted(bare_glyph.box, region)
                    got_box = _ink_box(parts)
                    if got_box[2] > got_box[0] and got_box[3] > got_box[1] and want_box[2] > want_box[0] and want_box[3] > want_box[1]:
                        for p in parts:
                            p.target = mapped(p.target, got_box, want_box)
        return parts

    def _walk_apart(self, node: Node, parts: list[Placed], region: Box, at_root: bool, regroup: bool) -> list[Placed]:
        """`parts` with two dots on their walk, where they are a character's own glyph that joins the walk to what
        it holds (近 in Fangsong): the character is drawn from its parts instead."""
        whole = whole_glyph(parts)
        if whole is None or whole in self._expanding:
            return parts
        self._expanding.add(whole)
        try:
            apart = self._node_parts(node, region, at_root, regroup)
        except LookupError:
            return parts
        finally:
            self._expanding.discard(whole)
        return apart if seat_two_dots(apart) else parts

    def _lone_dot(self, dot: Placed, own: Part, char: str, region: Box) -> Placed:
        """The dot a ⿺ holds (⿺光丶, ⿺元丶), redrawn from the face's own where it was drawn larger than
        a face draws one (尤, 犬): in the glyph's proportions, at the head of the box it filled and in
        its middle. A bay is given to a part to fill, and a dot that fills one is a heavy slanting stroke."""
        box, width, height = _ink_box([dot]), region[2] - region[0], region[3] - region[1]
        if box[2] - box[0] <= DOT_MOST * width and box[3] - box[1] <= DOT_MOST * height:
            return dot
        w, h = own.box[2] - own.box[0], own.box[3] - own.box[1]
        scale = DOT_SIZE * min(width, height) / max(w, h)
        middle = min((box[0] + box[2]) / 2, region[2] - w * scale / 2)
        target = (middle - w * scale / 2, box[3] - h * scale, middle + w * scale / 2, box[3])
        fixed = getattr(getattr(self.font, "style", None), "name", None) in ("regular", "fangsong", "pen-writing")
        return Placed(own, own.box, target, native=self.ink(char), origin=f"glyph {char}", fixed=fixed)

    def _dot_held(self, node: Node, parts: list[Placed], region: Box, at_root: bool) -> list[Placed]:
        """The `parts` of a part and the dot it holds at a corner (⿺光丶, ⿸中丶), the dot kept the size of one
        and the other part the size it has alone (`dot_seat`)."""
        char = node[2]
        own = None if char in self.exclude else self._leaf_glyph(char)
        # The held part is drawn again at several widths, so a dot nested in two such drawings keeps its first
        # place. In a frame laid out as a row or a stack the dot is no last part, and has a cell of its own.
        if own is None or len(parts[-1].part.contours) > 1 or self._dots_deep > 1:
            return parts
        # Where the frame is spelled as such a row, a mark in the dot's place tells whether it comes last.
        if not key(self._respelled(renoded(node, [node[1], "〓"]))).endswith("〓"):
            return parts
        self._dots_deep += 1
        try:
            return self._dot_seated(node, parts, own, region, at_root)
        finally:
            self._dots_deep -= 1

    def _dot_seated(self, node: Node, parts: list[Placed], own: Part, region: Box, at_root: bool) -> list[Placed]:
        """The drawing `_dot_held` asks for, `own` the face's own dot."""
        op, held, char = node
        full = self._node(held, region, at_root)
        if not full:
            return parts

        def ink(group: list[Placed], size: int = SEAT_GRID, box: Box = region) -> np.ndarray:
            return fill([ring for p in group for ring in _rings(p.part.contours, p.contours())], size, box)

        kept, box = parts[:-1], _ink_box(parts[-1:])
        redrawn = (squeezed(_ink_box(kept), _ink_box(full))
                   # An opened frame gives its strokes to a bay the dot does not need.
                   or any(p.origin.startswith("enclosure glyph") for p in kept))
        if not redrawn and well_seated(op, box, region) and not touching(ink(kept), ink(parts[-1:])):
            return parts
        shape = ink([Placed(own, own.box, own.box, native=self.ink(char))], SHAPE_GRID, own.box)
        near = (None if redrawn or op == "⿺" or not on_side(op, box, region)
                else ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2))
        # A brush dot's width is no stem's: balanced by it, Pen's comes out a hairline.
        fixed = getattr(getattr(self.font, "style", None), "name", None) in ("regular", "fangsong", "pen-writing")
        shares = WIDTHS if redrawn else (0, *WIDTHS)
        candidates = [(share, kept if not share else full if share == 1 else self._node(held, narrowed(op, region, share))) for share in shares]
        # Prefer a full-size dot near the operator's corner across widths before shrinking or letting it drift.
        for share, outer in candidates:
            seat = dot_seat(op, ink(outer), shape, own.box, region, None if share else near, tries=(TRIES[0],), reach=TIGHT_REACH if share else None)
            if seat is not None:
                return [*outer, Placed(own, own.box, seat, native=self.ink(char), origin=f"glyph {char}", fixed=fixed)]
        for share, outer in candidates:
            seat = dot_seat(op, ink(outer), shape, own.box, region, None if share else near, share == WIDTHS[-1])
            if seat is not None:
                return [*outer, Placed(own, own.box, seat, native=self.ink(char), origin=f"glyph {char}", fixed=fixed)]
        return parts

    def _node_parts(self, node: Node, region: Box, at_root: bool = False, regroup: bool = True) -> list[Placed]:
        """`node` drawn into `region`; at the root, the whole character, laid out in the em. A row or
        column of three is also drawn as each pairing of its neighbours (⿲氵木目 as ⿰氵⿰木目 and
        ⿰⿰氵木目) unless `regroup` is off, and the drawing that scales its parts most evenly is kept."""
        text = key(node)
        style = getattr(getattr(self.font, "style", None), "name", None)
        if text == _BOW_FRAME:
            frame = _bow_frames().get(style)
            if (not frame or frame["sha256"] != getattr(self.font, "sha256", None)
                    or self._excludes_leaf(node) or any(self.exclude.intersection(r["donors"]) for r in frame["parts"])):
                raise LookupError(f"No primary strokes for {text}.")
            layers = []
            for record in frame["parts"]:
                part = _decode_packed_part(record)
                target = mapped(part.box, self.face, region)
                layers.append(Placed(part, part.box, target, native=self.ink("", part),
                                     origin=f"components {record['donors']}", fixed=True))
            return layers
        if style == "woodblock" and text in ("𰺿", "⿺𰺿口", "⿺𰺿刂") and not self.font.own("𰺿"):
            from .woodblock_cart import cart_parts

            if (cart := cart_parts(self, text, region, at_root)) is None:
                raise LookupError(f"Missing native Woodblock cuts for {text}.")
            return cart
        lid = jiong_lid(node)
        if (lid is not None and not self.exclude & {"冂", "𰀃", "亠", "丄", "円", "一", "丶"}
                and all(self._leaf_glyph(ch) is not None for ch in ("円", "一", "丶") if ch in key(lid))):
            return self._node(lid, region, at_root)
        if (on_foot := self._yen_foot_parts(node, region, at_root)) is not None:
            return on_foot
        if (part := rate_part(text, style, self.exclude)) is not None:
            return [Placed(part, part.box, part.box if at_root else region, origin=f"率 {text}", fixed=True)]
        # 𭕿 lacks the first segment of 𠃍. Removing a whole 一 takes the base of 䖝.
        if text == "㇯䖝一" and "𭕿" not in self.exclude and not self._excludes_leaf(node):
            cut = _open_chong(style) if style else None
            if cut and not any(d in self.exclude for d in cut[0]):
                part = cut[1]
                return [Placed(part, part.box, region, origin=f"{cut[0][0]} → 𭕿", fixed=True)]
            if (glyph := self.font.glyph("𭕿")) is not None:
                return [self._place(glyph, region, self.ink("𭕿"), "glyph 𭕿")]
        recorded = recorded_chain_char(text)
        if (recorded == "㠯" and style == "regular" and isinstance(node, str) and node.startswith("#(")
                and recorded not in self.exclude and (cut := self._host_chain(node, region, at_root))):
            # A component can close a counter its freestanding character leaves open: Kai 㠯 as 官 draws it.
            return cut
        # Only the style's own font draws the attested glyph: a fallback's is another design.
        if (recorded and recorded not in self.exclude and not self._excludes_leaf(node) and self.font.own(recorded)
                and (glyph := self.font.glyph(recorded)) is not None):
            return [self._place(glyph, region, self.ink(recorded), f"chain {text}, glyph {recorded}")]
        if isinstance(node, str) and node.startswith("#(") and (
                drawn := self._host_chain(node, region, at_root) or self._you_chain(node, region, at_root)
                or self._bent_stroke(node, region) or self._chain_form(node, region, at_root)):
            return drawn
        if (isinstance(node, tuple) and len(node) == 3 and node[:2] == ("⿹", THREE)
                and (three := self._bent_stroke(THREE, region))):
            return [*three, *self._node(node[2], bent_seat(region))]
        if node == ("⿺", ("⿱", "𡗗", "夂"), "面") and (parts := self._wheat_face(region)):
            return parts
        if isinstance(node, tuple) and key(node) in _BIANG_INTERIORS and (parts := self._biang_interior(region)):
            return parts
        if isinstance(node, str) and is_jamo_run(node):
            return self._jamo_syllable(node, region)
        encoded = node if isinstance(node, str) else None if key(node) in self.spelled else self.by_sequence.get(key(node))
        if encoded is None and type(node) is tuple and key(node) not in self.spelled:
            # A character written with an operand spelled out (𬞑 as ⿱艹⿰口南, where its own
            # sequence is ⿱艹喃) is that character.
            encoded = self.by_sequence.get(key(self._joined(node)))
        if encoded is None and isinstance(node, tuple) and key(node) not in self.spelled and has_ga(node):
            bare = strip_ga(node)
            bare_encoded = self.by_sequence.get(key(bare)) or self.by_sequence.get(key(self._joined(bare)))
            if bare_encoded is not None and bare_encoded not in self.exclude and bare_encoded not in self._expanding and not self._foreign(bare_encoded):
                bare_glyph = self.font.glyph(bare_encoded)
                if bare_glyph is not None:
                    if self._native_satisfies_ga(bare_glyph, node):
                        encoded = bare_encoded
                    else:
                        adjusted = self._adjust_native_ga(bare_glyph, node)
                        if adjusted is not None:
                            return [self._place(adjusted, region, self.ink(bare_encoded), f"glyph {bare_encoded}")]
        if encoded is None and type(node) is tuple and key(node) not in self.spelled:
            base = self._base_surround(node)
            if base is not None:
                encoded = self.by_sequence.get(key(base)) or self.by_sequence.get(key(self._joined(base)))
        if at_root and not isinstance(node, str):
            # Characters sharing a sequence (申 由 甲 are all ⿻日丨): the one redrawn is the one
            # excluded, never another that happens to have the same sequence.
            redrawn = [ch for ch in self.exclude if self.sequences.get(ch) == key(node)]
            if redrawn:
                encoded = redrawn[0]
        if at_root and encoded in self.atomic and encoded in self.exclude:
            # An atomic character redrawn without its glyph (日, not ⿴囗一): whole, from another
            # character that draws it, where it stands alone.
            alone = self._alone(encoded)
            if alone is not None:
                return [alone]
        yu_mismatch = (
            isinstance(node, tuple)
            and yu_forms.yu_glyph_disagrees(node, encoded, style or "sans")
        )
        door_mismatch = (
            isinstance(node, tuple) and encoded is not None
            and not self._door_agrees(node, encoded)
        )
        # 𥩚 (U+25A5A) draws ⿰立玄 (with final dot 丶) across faces, not the Kangxi taboo form ⿰立𤣥.
        taboo_xuan_mismatch = (
            isinstance(node, tuple)
            and encoded == "𥩚"
            and ("𤣥" in key(node) or "㇯玄丶" in key(node) or "𤣥" in key(self._joined(node)))
        )
        if encoded is not None and encoded not in self._expanding and (isinstance(node, str) or encoded not in self.exclude):
            glyph = self._leaf_glyph(encoded) if isinstance(node, str) else self.font.glyph(encoded)
            tree = node if isinstance(node, tuple) else None
            if tree is None and encoded in self.sequences and encoded not in self.exclude:
                try:
                    tree = parse(self.sequences[encoded])
                except ValueError as error:
                    if glyph is None:
                        raise LookupError(f"{encoded} has no glyph, and its sequence is malformed: {error}") from error
            if (tree is None and glyph is None and encoded == "𤣥"
                    and not ({"𤣥", "玄", "丶"} & self.exclude)):
                tree = parse("㇯玄丶")
            if (isinstance(node, tuple) and glyph is not None and tree is not None
                    and (not self._er_agrees(glyph, tree) or not self._xiao_agrees(glyph, tree)
                         or not self._shu_agrees(glyph, tree)
                         or yu_mismatch or door_mismatch or taboo_xuan_mismatch)):
                glyph = None
            # A glyph that would be squeezed out of shape is drawn from its sequence instead, whose
            # parts come from characters that draw them in such a box (鮮 flat on top as ⿰魚羊).
            squeezed = glyph is not None and self.hosted and self._stretch(glyph.box, region) > STRETCH
            # A sequence of bare strokes (𠂊 as ⿱𠂆㇇) names no designed parts, and an atomic
            # character (日 as ⿴囗一) is a part in its own right: the glyph stays.
            squeezed_strokes = (not at_root and isinstance(node, tuple) and not _names_stroke(node)
                                and all(_is_stroke(_unwrap_variant(c)) for c in node[1:]))
            if not squeezed_strokes and (encoded in self.atomic or self.stroked(tree if tree is not None else encoded)):
                squeezed = False
            crossing = tree is not None and self.hosted and _crossing_strokes(tree) and self._foreign(encoded)
            if crossing and isinstance(node, str) and encoded not in self.exclude:
                # Bare strokes drawn across each other (𠂇) are one shape: a cut of the face comes before a layout.
                cut = self._instance(encoded, region)
                if cut is not None:
                    return [cut]
            # No layout crosses two slanting strokes (乂, 㐅): the fallback's glyph stays.
            slanting = crossing and all(_unwrap_variant(c) in SLANTING for c in tree[1:])
            if tree is not None and glyph is not None and self.hosted and self._foreign(encoded) and not _names_stroke(tree) and not slanting:
                # A character only a fallback of another design draws (靇 in Jigmo's Mincho, in a
                # Fangsong drawing) is drawn from its sequence in the main font; its fallback
                # glyph stays where the sequence names a CJK stroke or cannot be drawn. `stroked`
                # is no test here: a brush face draws 走 as one outline.
                squeezed = True
            if glyph is not None and squeezed and tree is None and not at_root and encoded not in self.spelled:
                # A squeezed leaf without an IDS decomposition still reuses a non-sided host cut
                # (such as 惠 from 穗) rather than collapsing its height inside `fitted(..., STRETCH)`.
                leaf_instance = self._instance(encoded, region)
                if leaf_instance is not None:
                    return [leaf_instance]
            native_ink: float | None = None
            if encoded not in self.exclude and (yu_synth := self._yu_form_glyph(encoded)) is not None:
                glyph, _ = yu_synth
                native_ink = self.ink("", glyph)
            elif glyph is None and encoded == "羽\U000e0100" and "羽" not in self.exclude:
                glyph = self.font.glyph("羽")
                native_ink = self.ink("羽")
            elif encoded == "夊" and glyph is not None and self._style_name == "serif":
                glyph = self._sui_unhooked(glyph)
            elif encoded == "吝" and glyph is not None and node == ("⿱", "文", "口") and self._style_name == "serif":
                glyph = self._lin_unhooked(glyph)
            elif glyph is None and encoded == "&VR-5902-02;" and "夊" not in self.exclude:
                glyph = self._sui_leaf_glyph("&VR-5902-02;")
                native_ink = self.ink("夊")
            elif glyph is None and encoded == "&VR-5902-06;" and "文" not in self.exclude:
                glyph = self._sui_leaf_glyph("&VR-5902-06;")
                native_ink = self.ink("文")
            if glyph is not None and not (squeezed and tree is not None):
                return [self._place(glyph, region, self.ink(encoded) if native_ink is None else native_ink, f"glyph {encoded}")]
            if tree is None:
                raise LookupError(f"No glyph or sequence draws {encoded}.")
            # The two strokes 〢 hang from the frame's bar; laid out as a part of their own they float in it.
            # So does the bar 艹 lays across them in 𠕁.
            hung = None
            if node in ("𦉫", BAR_HELD, "𠀃") and (glyph is None or self._foreign(encoded)):
                hung = (self._barred_frame(encoded, region) if node == "𦉫" else
                        self._held_frame(region) if node == BAR_HELD else self._stand_frame(region))
            if hung is not None:
                return hung
            # A character whose sequence leads back to itself is not expanded again.
            self._expanding.add(encoded)
            try:
                return self._node(tree, region, at_root)
            except LookupError:
                if glyph is None:
                    raise
                return [self._place(glyph, region, self.ink(encoded), f"glyph {encoded}")]
            finally:
                self._expanding.discard(encoded)
        if isinstance(node, str):
            glyph = self._leaf_glyph(node)
            native_ink = None
            if node not in self.exclude and (yu_synth := self._yu_form_glyph(node)) is not None:
                glyph, _ = yu_synth
                native_ink = self.ink("", glyph)
            elif glyph is None and node == "羽\U000e0100" and "羽" not in self.exclude:
                glyph = self.font.glyph("羽")
                native_ink = self.ink("羽")
            elif node == "夊" and glyph is not None and self._style_name == "serif":
                glyph = self._sui_unhooked(glyph)
            elif glyph is None and node == "&VR-5902-02;" and "夊" not in self.exclude:
                glyph = self._sui_leaf_glyph("&VR-5902-02;")
                native_ink = self.ink("夊")
            elif glyph is None and node == "&VR-5902-06;" and "文" not in self.exclude:
                glyph = self._sui_leaf_glyph("&VR-5902-06;")
                native_ink = self.ink("文")
            if glyph is None:
                raise LookupError(f"No glyph or sequence draws {node}.")
            return [self._place(glyph, region, self.ink(node) if native_ink is None else native_ink, f"glyph {node}")]
        # A description headed by a cover draws its cover and what stands under it: a whole
        # instance scaled into the box skips the roof's own rules (冗 from a cut of 殻).
        cover_head = isinstance(node[1], str) and node[1] in covers()
        # A row of the same part keeps each part's own shape (双 as 又 twice, over a cut of 㧐).
        repeated_row = node[0] in ("⿰", "⿲") and all(key(c) == key(node[1]) for c in node[2:])
        instance = (None if key(node) in self.spelled or cover_head or repeated_row or yu_mismatch
                    else self._instance(node, region))
        if instance is not None:
            return [instance]
        # A run of corners over one frame is measured on the bare frame before anything is drawn.
        shared = self._shared_rooms(node, region)
        if shared is not None:
            return shared
        si_sib = self._si_sibling(node, region)
        if si_sib is not None:
            return si_sib
        # Resolve each node's original identity before changing its rendering layout.
        node = self._respelled(node)
        op, children = node[0], list(node[1:])
        beside = id(node) in self._beside_rows
        # A pair aligned along the axis of the row it is an operand of stands beside that row's other
        # parts: its operand list is marked for `_narrow_row`, and so are such pairs among its operands.
        if beside:
            self._beside_rows[id(children)] = children
        if op in AXIS:
            for child in children:
                # A variant mark draws its operand as it is (`VARIANT`): the pair under it is marked.
                while isinstance(child, tuple) and len(child) == 2 and child[0] == VARIANT:
                    child = child[1]
                if isinstance(child, tuple) and len(child) == 3 and AXIS.get(child[0]) == AXIS[op]:
                    self._beside_rows[id(child)] = child
        flanking_pair = (op == "⿲" and len(children) == 3
                         and isinstance(children[0], str) and isinstance(children[2], str)
                         and bool(self.by_sequence.get(key(("⿰", children[0], children[2])))))
        if (regroup and self.hosted and not flanking_pair and _barred_body(children) is None and op in ("⿲", "⿳") and len(children) == 3
                and len({key(c) for c in children}) == len(children)):
            # Few characters hold a part in the middle of three, so it often has no host and its
            # whole glyph is squeezed into the slot (木 a third as wide in ⿲氵木目). Two operands
            # have hosts and a learned layout: the same row is drawn through them as well.
            pair = "⿰" if op == "⿲" else "⿱"
            first, middle, last = children
            drawings = [self._node(node, region, at_root, regroup=False)]
            for tree in ((pair, first, (pair, middle, last)), (pair, (pair, first, middle), last)):
                try:
                    drawings.append(self._node(tree, region, at_root))
                except LookupError:
                    continue
            # A known body at one end may share a row with the two operands of the
            # opposite pair. Keeping that extra split avoids allocating half the height
            # to each pair when only one of them is a designed body.
            for run, tail, leading in (((pair, first, middle), last, True),
                                       ((pair, middle, last), first, False)):
                encoded_run = self.by_sequence.get(key(run))
                if (encoded_run not in self.exclude and encoded_run is not None
                        and self.font.own(encoded_run) and isinstance(tail, tuple)
                        and len(tail) == 3 and tail[0] == pair):
                    rotated = (op, run, *tail[1:]) if leading else (op, *tail[1:], run)
                    try:
                        drawings.append(self._node(rotated, region, at_root, regroup=False))
                    except LookupError:
                        pass
            return max(drawings, key=_evenness)
        if op == VARIANT:
            return self._node(children[0], region, at_root)
        if op in ("⿾", "⿿"):
            # Reflect both masters in each part's frame, then move the part's target
            # within the node's region. A half-turn reflects both axes.
            child = children[0]
            if at_root:
                # A transformed whole character gets the same standalone drawing as
                # its untransformed operand before its outlines are turned.
                child = self._standalone_expanded_overlay(self._standalone_pyramid(
                    self._standalone_repeated_grid(child)))
            angle = turn_angle(node.note) if isinstance(node, Noted) else 180
            if angle != 180:
                out = self._node(child, turned_room(region, angle), at_root)
                self._stand_on_yen(child, out)
                if angle:
                    # The strokes that wait for their part's last box take the one they are turned in.
                    fit_nested_host_chains(out)
                    turn_parts(out, region, angle)
                    self._spaced = turned_spacing(self._spaced, out, angle)
                return out
            out = self._node(child, region, at_root)
            self._stand_on_yen(child, out)
            for item in out:
                axes = (0,) if op == "⿾" else (0, 1)
                def reflect(points, item=item, axes=axes):
                    reflected = points.copy()
                    for axis in axes:
                        reflected[:, axis] = item.source[axis] + item.source[axis + 2] - reflected[:, axis]
                    return reflected
                middle = tuple((item.source[axis] + item.source[axis + 2]) / 2 for axis in (0, 1))
                item.part = Part([replace(c, light=light, heavy=reflect(c.heavy), upright=mirrored(c, light, middle, axes))
                                  for c in item.part.contours for light in (reflect(c.light),)])
                target = list(item.target)
                for axis in axes:
                    target[axis], target[axis + 2] = (region[axis] + region[axis + 2] - target[axis + 2],
                                                       region[axis] + region[axis + 2] - target[axis])
                item.target = tuple(target)
            self._spaced = turned_spacing(self._spaced, out, 0 if op == "⿾" else 180)
            return out
        if op == SUBTRACT:
            return self._subtracted(node, region, at_root)
        if op not in AXIS and op not in ENCLOSE and op != OVERLAY:
            raise LookupError(f"{op} is not laid out.")
        if op == OVERLAY:
            plain = not isinstance(node, Noted) or node.note.strip() in ("", ":", "x")
            if not plain and node.note == HELD_NOTE and children == ["𦉫", "二"]:
                barred = self._barred_frames([BAR_HELD, "一"], region)
                if barred is not None:
                    return barred
            return self._overlay(children, region, plain=plain)
        if op == "⿺":
            sibling = self._form_sibling(op, children, region, at_root)
            if sibling is not None:
                return sibling
        contact = parse_contact_modifier(node.ga) if isinstance(node, Noted) and node.ga else None
        if op in ENCLOSE and isinstance(node, Noted) and node.note:
            seated = self._gap_enclosure(op, children, node.note, region)
            if seated is not None:
                if contact is not None and len(seated) >= 2:
                    self._apply_contact(op, [[seated[0]], seated[1:]], region, contact)
                return seated
        joined = self._joined_bars(op, children, region)
        if joined is None and not isinstance(node, Noted):
            joined = (self._touching_inner(op, children, region, at_root)
                      or self._barred_stand(op, children, region, at_root))
        if joined is not None:
            return joined
        if op == "⿵" and not isinstance(node, Noted):
            penetrated = self._shang_jiong_penetrate(children, region)
            if penetrated is not None:
                return penetrated
            halberd = self._halberd_frame(children, region)
            if halberd is not None:
                frame, room, tall = halberd
                inner = [tall] if tall is not None else self._node(children[1], room)
                if len(inner) == 2:
                    inner[1].target = aired_box(children[1], room, inner[0].target, inner[1].target)
                self._fit_halberd(frame, room, children[1], inner, region)
                if len(inner) == 1:
                    inner[0].target = inset_box(children[1], inner[0].target)
                return [frame, *inner]
        if op == "⿵":
            filled = self._filled_frame(children, region)
            if filled is not None:
                return filled
        quadrant = self._quadrant_surround(op, children, region)
        if quadrant is not None:
            return quadrant
        if op in AXIS:
            compound_strokes = (at_root and any(isinstance(_unwrap_variant(c), tuple) for c in children)
                                and all(_aligned_strokes(c, AXIS[op]) for c in children))
            # A compound stroke row uses the face's extent. Feeding its synthetic child
            # shapes into a full-character layout makes its size depend on its own fitting.
            if compound_strokes or beside and all(_is_stroke(_unwrap_variant(c)) for c in children):
                return self._shares(op, children, region, at_root, contact=contact)
        # An unreadable row (or an unreadable stack holding one) can expand far beyond a single glyph's horizontal footprint.
        def _expands_row(n: Node) -> bool:
            return self._unknown_aligned(n, 0) or (
                self._unknown_aligned(n, 1) and any(_expands_row(k) for k in n[1:])
            )
        unknown = not at_root and op == "⿰" and any(_expands_row(c) for c in children)
        sibling = None if op == "⿺" else self._form_sibling(op, children, region, at_root)
        if sibling is not None:
            return sibling
        if self.hosted and self.layout is not None and len(children) == 2 and (
                op in self.layout.ops if at_root else op in ("⿰", "⿱") and not unknown):
            learned = self._learned(op, children, None if at_root else region, contact=contact)
            if learned is not None:
                return learned
        if contact is None and at_root and op in AXIS and self.hosted and not yu_mismatch:
            transplanted = self._transplant(op, children)
            if transplanted is not None:
                return transplanted
        if op == "⿵" and children[0] == "冂" and is_dot_bar(children[1]):
            # No host holds 丶㇐ in 冂: a template would lend it 亠 from another part.
            return self._shares(op, children, region, at_root, contact=contact)
        own_frame = self._lower_right_frame(op, children[0], region) is not None or self._door_form(op, children[0]) is not None
        found = None if unknown or own_frame else self._template(op, children, region, absolute=at_root)
        if found is None:
            return self._shares(op, children, region, at_root, contact=contact)
        host, same = found
        groups: list[list[Placed]] = []
        inner_room: Box | None = None
        for i, (child, piece) in enumerate(zip(children, host.pieces)):
            if host.layout:
                box = mapped(host.layout[i], (0, 0, 1, 1), (0.0, ASCENT - EM, EM, ASCENT) if at_root else region)
            else:
                box = mapped(piece.box, host.frame, region)
            if op == "⿺" and i == 1 and not same[0] and self._swept_under(children, groups[0], region) is not None:
                # The teacher's enclosing part gives no place over a glyph's own foot.
                return self._shares(op, children, region, at_root)
            if op in ENCLOSE and i == 1 and not same[0]:
                # The teacher's room was left by another enclosing part: the room is found in this one.
                box = self._room(op, groups[0], region) or box
                inner_room = box
                # A stroke squeezed into that room becomes a wedge: 一 of 与 in ⿺⿱止口一.
                squeezed = _is_stroke(child) and self._stretch(piece.box, box) > STRETCH
            else:
                squeezed = False
            if same[i] and not squeezed:
                groups.append([Placed(piece, piece.box, box, native=self.ink(host.char), origin=f"teacher {host.char}")])
                continue
            part = self._host(op, i, child, children[:i] + children[i + 1:], box)
            if part is None:
                group = self._row(child, box, children)
                if op in AXIS and len(group) == 1 and group[0].origin.startswith("glyph "):
                    across = 1 - AXIS[op]
                    target = group[0].target
                    if target[across + 2] - target[across] < box[across + 2] - box[across]:
                        # The teacher leaves too little axial room for this bare glyph to retain
                        # its cross-axis extent within STRETCH. Allocate both operands together.
                        return self._shares(op, children, region, at_root)
                groups.append(group)
                continue
            drawn, k = part
            source = drawn.pieces[k]
            if op in AXIS:
                # Along the axis the teacher's share; across it, the extent the part's own host gave
                # it: where that host drew it in the em, for a whole character drawn from a whole one.
                axis = AXIS[op]
                frame, target = drawn.frame, list(box)
                if at_root and drawn.whole:
                    target[1 - axis], target[3 - axis] = source.box[1 - axis], source.box[3 - axis]
                else:
                    lo, span = region[1 - axis], region[3 - axis] - region[1 - axis]
                    width = frame[3 - axis] - frame[1 - axis]
                    target[1 - axis] = lo + (source.box[1 - axis] - frame[1 - axis]) / width * span
                    target[3 - axis] = lo + (source.box[3 - axis] - frame[1 - axis]) / width * span
                target = tuple(target)
            else:
                target = fitted(source.box, box)
            groups.append([Placed(source, source.box, target, native=self.ink(drawn.char), origin=f"host {drawn.char}")])
        if op in AXIS:
            self._space(AXIS[op], groups)
        elif not same[0]:
            if op == "⿽" and inner_room is not None:
                _fit_inside(groups[0], groups[1], region, self.font.stem[0][0], room=inner_room, bounds=inner_room)
            else:
                _fit_inside(groups[0], groups[1], region, self.font.stem[0][0])
        self._under_cover(op, children, groups, region)
        if contact is not None:
            self._apply_contact(op, groups, region, contact)
        return [p for group in groups for p in group]

    def _enclosed_room(self, op: str, outer: Node, placed: list[Placed]) -> Box | None:
        """The room the characters written `op` round `outer` give what they enclose, carried onto
        `outer` as placed: the lower quartile of their enclosed parts' left and foot and the upper
        quartile of their right and head, as shares of the enclosing part's own box. None with fewer than `ROOM_HOSTS` such characters cut
        cleanly."""
        share = self._enclosed_share(op, key(outer))
        if share is None:
            return None
        around = (min(p.target[0] for p in placed), min(p.target[1] for p in placed),
                  max(p.target[2] for p in placed), max(p.target[3] for p in placed))
        return mapped(share, (0.0, 0.0, 1.0, 1.0), around)

    _CHUO_VARIANTS = frozenset(("⻌", "⻍", "⻎"))

    def _enclosed_share(self, op: str, outer: str) -> Box | None:
        if op == "⿺" and outer in self._CHUO_VARIANTS and not self._written_round.get((op, outer)):
            return self._enclosed_share(op, "辶")
        found = self._enclosed_shares.get((op, outer), False)
        if found is not False and not self.exclude:
            return found
        rooms = []
        for char in self._written_round.get((op, outer), ()):
            if char in self.exclude or not self.font.own(char) or self.wrong_cut(char):
                continue
            try:
                host = self._host_node(char, parse(self.sequences[char]), ())
            except (ValueError, LookupError):
                continue
            if host is None or len(host.pieces) != 2:
                continue
            around, held = host.pieces[0].box, host.pieces[1].box
            width, height = around[2] - around[0], around[3] - around[1]
            if width > 0 and height > 0:
                rooms.append(((held[0] - around[0]) / width, (held[1] - around[1]) / height,
                              (held[2] - around[0]) / width, (held[3] - around[1]) / height))
        share = None
        if len(rooms) >= ROOM_HOSTS:
            # The outer quartile of each edge: one character's stray stroke (勿's 丿 past 勹's foot)
            # widens no room, and the room is no smaller than most of these characters use.
            share = tuple(float(np.percentile([r[k] for r in rooms], 25 if k < 2 else 75)) for k in range(4))
        if share is None and op == "⿺" and outer in self._CHUO_VARIANTS:
            share = self._enclosed_share(op, "辶")
        if not self.exclude:
            self._enclosed_shares[(op, outer)] = share
        return share

    @cached_property
    def _enclosed_shares(self) -> dict[tuple[str, str], Box | None]:
        return {}

    @cached_property
    def _written_round(self) -> dict[tuple[str, str], list[str]]:
        """(enclosing operator, enclosing part) → the characters whose sequence is written so."""
        out: dict[tuple[str, str], list[str]] = {}
        for char, sequence in self.sequences.items():
            if sequence[:1] in ENCLOSE:
                try:
                    tree = parse(sequence)
                except (ValueError, StopIteration):
                    continue
                if isinstance(tree, tuple) and len(tree) == 3:
                    out.setdefault((tree[0], key(tree[1])), []).append(char)
        return out

    def _learned_boxes(self, op: str, keys: list[str], region: Box | None) -> list[Box] | None:
        """The boxes the learned layout gives a node's two operands (`_learned`), carried into
        `region` when nested; None when one has no extent."""
        tested = next(iter(self.exclude)) if len(self.exclude) == 1 else None
        # A positional form the layout has hardly seen in its place is laid out as its base: ⿱X朩
        # takes the boxes of ⿱X木, and a compound built with one (⿺朩丶) as the character writing
        # its base (术).
        predict_keys = [
            "𢦏" if (k.startswith(("⿽弋", "⿽戈")) and "𢦏" not in self.exclude
                     and k[1] not in self.exclude and (len(k) != 3 or k[2] not in self.exclude)
                     and self._lower_right_frame("⿽", k[1], self.face) is not None)
            else "羽" if k in self._KANGXI_YU
            else self._barred_proxy(k) or self._form_proxy(k) or next(iter(self._form_bases(op, i, k)), k)
            for i, k in enumerate(keys)
        ]
        boxes = self.layout.predict(self, op, predict_keys, tested)
        if region is not None:
            frame = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
            boxes = [mapped(b, frame, region) for b in boxes]
        if op in ENCLOSE and region is None:
            unseen_outer = op in COVERING and not self.layout.saw(self, slot(op, 0), predict_keys[0], tested)
            jiong_bar_inner = (op == "⿵" and keys[0] == "冂"
                               and keys[1] in ("亠", "⿱丶㇐", "⿱丶一"))
            face_w, face_h = self.face[2] - self.face[0], self.face[3] - self.face[1]
            outer_w, outer_h = boxes[0][2] - boxes[0][0], boxes[0][3] - boxes[0][1]
            if (_area(boxes[0]) < ENCLOSING_LEAST * _area(self.face)
                    or (unseen_outer and (outer_w < 0.85 * face_w or outer_h < 0.85 * face_h))
                    or (jiong_bar_inner and outer_h < 0.80 * face_h)):
                # An enclosing part spans most of a character; a smaller box is the network guessing at
                # a shape it was never shown (⿷ around ⿱甶儿 in 鬼).
                boxes[0] = self.face
        if op in COVERING:
            # An enclosing part closed on three sides holds the part it encloses: a network box for
            # 乃 that stops above 子 is 乃 squeezed atop another part (盈), not wrapped round one
            # (孕). Under a corner (君's 口 below 尹) the enclosed part may reach past it.
            boxes[0] = (min(boxes[0][0], boxes[1][0]), min(boxes[0][1], boxes[1][1]),
                        max(boxes[0][2], boxes[1][2]), max(boxes[0][3], boxes[1][3]))
        if any(b[2] <= b[0] or b[3] <= b[1] for b in boxes):
            return None
        return boxes

    def _barred_proxy(self, written: str) -> str | None:
        """The character whose place in the layout an overlay of frames and bars takes: 冊 for 𦉫, 册
        for frames in a row. None for a lone 冂 or ⺆, for 凵, and for anything else."""
        if not written.startswith(OVERLAY):
            return None
        try:
            tree = parse(written)
        except (ValueError, StopIteration):
            return None
        if not isinstance(tree, tuple) or isinstance(tree, Noted):
            return None
        stems = _stem_pair(list(tree[1:]))
        found = _barred_frame_parts(list(tree[1:]))
        if stems is None and (found is None or found[0][0] == "凵"):
            return None
        like = ("卌" if stems[1] == "legs" else "冊") if stems is not None else "冊" if found[0][0] == "𦉫" else "册" if len(found[0]) > 1 else None
        return None if like in self.exclude else like

    def _frame_halves(self, glyph: Part | None, char: str, region: Box) -> tuple[list[Placed], Box] | None:
        """A frame the font draws as a left half and a right half cut down the middle: each half
        takes a side of the cell and the enclosed part takes the space between them."""
        if glyph is None or len(glyph.contours) < 2:
            return None
        middle = (glyph.box[0] + glyph.box[2]) / 2.0
        left, right = [], []
        for c in glyph.contours:
            b = Part([c]).box
            (left if (b[0] + b[2]) / 2.0 < middle else right).append(c)
        if not left or not right:
            return None
        w, h = region[2] - region[0], region[3] - region[1]
        share, left_gap, right_gap = 0.25, 0.025, 0.025
        side_stretch = min(ROW_STRETCH, 2.5)

        def side(contours: list[Contour], box: Box) -> Placed:
            part = Part(contours)
            return Placed(part, part.box, fitted(part.box, box, side_stretch), native=self.ink(char), origin=f"glyph {char} half")

        room = (
            region[0] + w * (share + left_gap),
            region[1] + h * 0.05,
            region[2] - w * (share + right_gap),
            region[3] - h * 0.05,
        )
        sides = [
            side(left, (region[0], region[1], region[0] + w * share, region[3])),
            side(right, (region[2] - w * share, region[1], region[2], region[3])),
        ]
        return sides, room

    def _split_frame(self, op: str, children: list[Node], region: Box) -> list[Placed] | None:
        """A frame drawn as two halves with its inner part between them (𦥑 in ⿴𦥑囟 / ⿴𦥑𦣻)."""
        if op != "⿴" or not isinstance(children[0], str) or children[0] not in SPLIT_FRAMES:
            return None
        found = self._frame_halves(self.font.glyph(children[0]), children[0], region)
        if found is None:
            return None
        sides, room = found
        return sides + self._node(children[1], room)

    def _learned(self, op: str, children: list[Node], region: Box | None = None,
                 contact: ContactSpec | None = None) -> list[Placed] | None:
        """Two operands in the boxes the learned layout gives them, each cut from the host that fits
        its box best, or drawn into it. A whole character's boxes stand in the em; a nested node's
        are those of a whole character laid out alike, carried into its region. An enclosed part cut
        from a host stays in its predicted box: fitting it into the opening afterwards scored worse
        (0.562 against 0.601 on 238 jōyō enclosures). One drawn on its own is drawn into the room
        its enclosing part leaves and fitted there, since nothing placed it beside that part.
        None when a linear layout would deform a hosted operand beyond STRETCH, or when the network
        gives an operand no extent (a thin 丨 beside a tall ⿳工臣口 came out −5 units wide)."""
        split = self._split_frame(op, children, region or self.face)
        if split is not None:
            return split
        boxes = self._learned_boxes(op, [key(c) for c in children], region)
        if boxes is None:
            return None
        groups = []
        outer_hosted = False
        outer_bay = None
        inner_fitted = False
        for i, child in enumerate(children):
            box = boxes[i]
            # A ⿴ frame with a single closed counter (such as 尸, 戸, 巳) has one unambiguous
            # interior box: placing the inner operand outside belongs to ⿸.
            has_kept_room = outer_hosted and self._enclosed_room(op, children[0], groups[0]) is not None
            if i == 1 and op == "⿵":
                jiong_inner = self._jiong_bar_inner(children, groups[0], region or self.face)
                if jiong_inner is not None:
                    groups.append(jiong_inner)
                    continue
            single_cavity = (
                self._single_closed_cavity(groups[0], region or self.face)
                if op == "⿴" and i == 1 and not has_kept_room else None
            )
            use_single_cavity = single_cavity is not None and _within(box, single_cavity) < ROOM_TRUST
            if use_single_cavity:
                box = single_cavity
            # Under a cover, a child whose own glyph fits the box is drawn from it: a host cut can
            # meet the cover's bar through a turning stroke and leave a wedge (定's 𤴓 cut from 是).
            if (i == 1 and op == "⿱" and isinstance(children[0], str) and children[0] in COVER_ROOTS
                    and isinstance(child, str) and child not in self.exclude and child in self.sequences):
                own = self.font.glyph(child)
                if own is not None and self._stretch(own.box, box) <= STRETCH:
                    groups.append([self._place(own, box, self.ink(child), f"glyph {child}")])
                    continue
            if op == "⿸" and i == 1 and len(groups[0]) == 1 and self._door_form(op, children[0]) is not None:
                style = getattr(getattr(self.font, "style", None), "name", None) or "sans"
                seat = door_frames.under_door(box, door_frames.door_frame(style, children[0]),
                                              groups[0][0].source, groups[0][0].target)
                cut = self._host(op, i, child, children[:1], seat, placed=region is None)
                piece = cut[0].pieces[cut[1]] if cut is not None else None
                if cut is not None and self._stretch(piece.box, seat) <= STRETCH:
                    groups.append([Placed(piece, piece.box, seat, native=self.ink(cut[0].char), origin=f"learned {cut[0].char}")])
                else:
                    groups.append(self._node(child, seat))
                if _collision(groups[0], groups[1], region or self.face, size=256) > COLLIDE:
                    _fit_inside(groups[0], groups[1], region or self.face, self.font.stem[0][0], size=256, room=seat)
                continue
            part = self._host(op, i, child, children[:i] + children[i + 1:], box, placed=region is None)
            if i == 0 and part is not None and part[0].left and len(boxes) > 1:
                part = self._open_frame(op, children, box, boxes[1], region or self.face, region is None) or part
            if part is not None and child == "円" and self._yen_fits(box):
                part = None
            if (part is None and child == "円" and op == "⿱" and i == 1 and region is None and self.font.own("靑")
                    and not self._yen_fits(box) and (yen := self._yen_for_feet()) is not None
                    and yen[1][2] - yen[1][0] < box[2] - box[0]):
                # With no cut to draw, 円 comes from the foot of the face's own 靑, unless drawn far larger.
                seat, tall = yen_spread(yen[1], box), (box[3] - box[1]) / (yen[1][3] - yen[1][1])
                if max(tall, self._stretch(yen[1], seat)) <= STRETCH:
                    groups.append([Placed(yen[0], yen[1], seat, native=self.ink("靑"), origin="learned 靑")])
                    continue
            if (part is not None and op in ENCLOSE and i == 0 and isinstance(child, str) and self.font.own(child)
                    and self._stretch(part[0].pieces[part[1]].box, box) > ENCLOSING_STRETCH):
                # An enclosing part every host draws squeezed (夂 atop 口 in 咎, for 処) is drawn
                # from its own glyph, which keeps the sweep its full height.
                part = None
            if part is None:
                if op in ENCLOSE and i == 1:
                    room = None
                    chuo_outer = op == "⿺" and key(children[0]) in self._CHUO_VARIANTS
                    if (outer_hosted or chuo_outer) and (op == "⿴" or not isinstance(child, str)):
                        # The network places a compound or closed-box part it never saw enclosed by
                        # guess: it stays in the room this enclosing part's own characters give.
                        # Single-character leaves in open enclosures keep their predicted box and
                        # rely on _fit_inside for any real ink clearance (e.g. 包 ⿹勹己, 凰 ⿵𠘨皇).
                        room = self._enclosed_room(op, children[0], groups[0])
                        if room is not None:
                            box = _moved_into(box, room)
                    opening = self._room(op, groups[0], region or self.face)
                    unseen_inner = (op in COVERING and room is None and opening is not None
                                    and not self.layout.saw(self, slot(op, 1), key(child),
                                                            next(iter(self.exclude)) if len(self.exclude) == 1 else None))
                    undersized = unseen_inner and (_area(box) < 0.35 * _area(opening) or _within(box, opening) < ROOM_TRUST)
                    inner_box = _shrunk(opening, OPENING_SHARE) if undersized else box
                    # Drawn into its learned box, then kept clear of the enclosing strokes (面
                    # beside 麦's sweep in 麺), growing up to the opening where that is larger
                    # (目 fills the room under 龵 in 看).
                    if use_single_cavity:
                        groups.append(self._node(child, box))
                        opening = single_cavity
                        limit = box
                    else:
                        placed_inner = self._node(child, inner_box)
                        _cap_flat_inner(placed_inner, inner_box)
                        groups.append(placed_inner)
                        # The opening already includes stroke clearance from _room.
                        limit = inner_box if undersized or opening is None or _area(opening) <= _area(inner_box) else opening
                    if (outer_hosted or chuo_outer) and room is not None:
                        # The opening reaches wherever no stroke lies; the part stays in its room.
                        limit = box
                    fit_anchor = ((single_cavity[0] + single_cavity[2]) / 2, (single_cavity[1] + single_cavity[3]) / 2) if use_single_cavity else None
                    feasible = _fit_inside(
                        groups[0], groups[1], region or self.face, self.font.stem[0][0],
                        room=limit, anchor=fit_anchor, bounds=single_cavity if use_single_cavity else None,
                    )
                    if op == "⿺" and outer_hosted:
                        self._descend_enclosure_stem(groups[0], groups[1], region or self.face)
                    inner_fitted = (feasible and region is None and outer_hosted and self.reuse and self.standalone is not None
                                    and isinstance(child, str) and child not in self.exclude and len(groups[1]) == 1
                                    and groups[1][0].part is self.font.glyph(child))
                else:
                    kin = self._kin(op, child) if op in ENCLOSE and i == 0 else None
                    placed = None
                    if kin is not None and isinstance(child, str):
                        placed = self._kin_outer(op, child, kin, children[1], box, boxes[1])
                    elif kin is not None:
                        # A description the layout never saw stands where the kin's character puts
                        # both parts: 面 low in 麥's opening, as in 麵, for ⿱𡗗夂 round it.
                        as_kin = self._learned_boxes(op, [kin[0], key(children[1])], region)
                        placed = as_kin and self._kin_outer(op, child, kin, children[1], as_kin[0], as_kin[1])
                        if placed:
                            boxes = as_kin
                    if not placed and op == "⿺" and _over_foot(child) is not None:
                        swept = self._described_sweep(op, child, box, children[1], boxes[1], region or self.face)
                        if swept is not None:
                            placed, held = swept
                            boxes = [boxes[0], held]
                    if placed:
                        groups.append(placed)
                    else:
                        group = self._node(child, box)
                        if op == "⿱" and isinstance(child, str) and len(group) == 1 and group[0].origin == f"glyph {child}":
                            stretch = _wide_band_stretch(group[0].source, box)
                            if stretch > STRETCH:
                                group[0].target = fitted(group[0].source, box, stretch)
                        groups.append(self._fill_cell(child, group, box, children) if op in AXIS and self._narrow_row(children) else group)
                continue
            drawn, k = part
            source = drawn.pieces[k]
            if (op == "⿺" and i == 1 and len(groups[0]) == 1 and groups[0][0].origin.startswith("glyph")
                    and key(children[0]) not in ("辶", *self._CHUO_VARIANTS)):
                edge = box[0] - FACING[0]
                swept = _swept_foot(groups[0][0], edge) or _swept(groups[0][0], edge)
                if swept is not None:
                    # The part fills the room the sweep leaves, within its learned box's right and top.
                    groups[0] = swept
                    getattr(self, "_sweeps", []).append(groups)
                    opening = self._room(op, groups[0], region or self.face)
                    if opening is not None:
                        box = (opening[0], opening[1], min(opening[2], box[2]), min(opening[3], box[3]))
                else:
                    # A part drawn alone that does not sweep under the other (瓜, whose last stroke
                    # falls short of 交 in 㼎) stands beside it.
                    # The enclosure owns the clearance of this substitute row.
                    count = len(self._columns)
                    pair = self._node(("⿰", *children), region or self.face)
                    del self._columns[count:]
                    return pair
            if op in ENCLOSE and i == 1 and all(p.origin.startswith("glyph") for p in groups[0]):
                # The enclosing part is a bare glyph, drawn for standing alone: the opening its
                # strokes leave is far smaller than a designer's (龵's sweep over 目 in 看). The
                # part keeps its learned box, kept clear of those strokes.
                if use_single_cavity and self._stretch(source.box, box) > STRETCH:
                    groups.append(self._node(child, box))
                else:
                    groups.append([Placed(source, source.box, fitted(source.box, box), native=self.ink(drawn.char), origin=f"learned {drawn.char}")])
                fit_anchor = ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2) if use_single_cavity else None
                _fit_inside(
                    groups[0], groups[1], region or self.face, self.font.stem[0][0],
                    room=box, anchor=fit_anchor, bounds=box if use_single_cavity else None,
                )
                continue
            if op in ENCLOSE and i == 1:
                room = single_cavity if use_single_cavity else self._room(op, groups[0], region or self.face)
                inset = room and _shrunk(room, OPENING_SHARE)
                room = room if use_single_cavity else (room and (opened_room(room, box) if op == "⿸" else inset))
                # A seat that is trusted only for its open sides still keeps clear of the strokes above it (虍).
                touches = (op == "⿸" and room is not None and _within(box, inset) < ROOM_TRUST
                           and _collision(groups[0], [self._place(source, box, self.ink(drawn.char), f"learned {drawn.char}")],
                                          region or self.face, 256) > OPEN_SEAT_TOUCH)
                if room is not None and (use_single_cavity or touches or _within(box, room) < ROOM_TRUST or self._stretch(source.box, box) > STRETCH):
                    # The box reaches well into the enclosing part's ink, or would pull the part out
                    # of shape, as for an operator seldom cut (⿴口口): the part goes into the
                    # opening, from the host that best fits the opening, its proportions kept
                    # within `STRETCH`.
                    drawn, k = self._host(op, i, child, children[:1], room) or (drawn, k)
                    source = drawn.pieces[k]
                    anchor = ((room[0] + room[2]) / 2, (room[1] + room[3]) / 2) if use_single_cavity else None
                    if self._stretch(source.box, room) > STRETCH:
                        # No host draws it in a shape the opening takes (a flat 口 for 回's square one).
                        groups.append(self._node(child, room))
                        inner_fitted = (region is None and outer_hosted and self.reuse and self.standalone is not None
                                        and isinstance(child, str) and child not in self.exclude and len(groups[1]) == 1
                                        and groups[1][0].part is self.font.glyph(child))
                        anchor = anchor or ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
                    else:
                        groups.append([self._place(source, room, self.ink(drawn.char), f"learned {drawn.char}")])
                    feasible = _fit_inside(
                        groups[0], groups[1], region or self.face, self.font.stem[0][0],
                        room=room, anchor=anchor, bounds=room if use_single_cavity else None,
                    )
                    inner_fitted = inner_fitted and feasible
                    continue
            host_op = getattr(drawn, "op", "")
            same_slot = not host_op or slot(host_op, k) == slot(op, i)
            if region is None and op in AXIS and drawn.whole and same_slot and not HOST_SNAP < self._stretch(source.box, box) <= HOST_EXTENT:
                across = 1 - AXIS[op]
                box = (yen_spread(source.box, box) if child == "円" and op == "⿱"
                       else tuple(source.box[k] if k % 2 == across else box[k] for k in range(4)))
            if op in AXIS and self._stretch(source.box, box) > STRETCH:
                glyph_fn = getattr(self.font, "glyph", None)
                own = glyph_fn(child) if glyph_fn is not None and isinstance(child, str) and child not in self.exclude else None
                own_stretch = _wide_band_stretch(own.box, box) if op == "⿱" and own is not None else STRETCH
                if own is not None and self._stretch(own.box, box) <= own_stretch:
                    groups.append([Placed(own, own.box, fitted(own.box, box, own_stretch), native=self.ink(child), origin=f"glyph {child}")])
                    continue
                return None
            groups.append([Placed(source, source.box, box, native=self.ink(drawn.char), origin=f"learned {drawn.char}")])
            if i == 0:
                outer_hosted = True
                if op == "⿺" and len(drawn.pieces) == 2 and k == 0:
                    outer_bay = mapped(drawn.pieces[1].box, source.box, box)
            if op == "⿺" and i == 1 and outer_hosted:
                bay = self._enclosed_room(op, children[0], groups[0]) or outer_bay
                if bay is not None and self._stretch(source.box, bay) <= STRETCH:
                    frame_box = region or self.face
                    cur_col = _collision(groups[0], groups[1], frame_box)
                    floats_high = box[1] - bay[1] > 0.09 * max(bay[3] - bay[1], 1.0)
                    if cur_col > 0.005 or floats_high:
                        cand = [Placed(source, source.box, bay, native=self.ink(drawn.char), origin=f"learned {drawn.char}")]
                        if _collision(groups[0], cand, frame_box) > 0.005:
                            _fit_inside(groups[0], cand, frame_box, self.font.stem[0][0], room=bay)
                        cand_col256 = _collision(groups[0], cand, frame_box, size=256)
                        cur_col256 = _collision(groups[0], groups[1], frame_box, size=256)
                        if (cur_col > 0.005 and cand_col256 < cur_col256) or (floats_high and cand_col256 <= 0.005):
                            groups[1] = cand
                            box = cand[0].target
                self._descend_enclosure_stem(groups[0], groups[1], region or self.face)
                box = groups[1][0].target
            if (op == "⿸" and isinstance(children[0], tuple) and i == 1
                    and _collision(groups[0], groups[1], region or self.face, size=256) > COLLIDE):
                _fit_inside(groups[0], groups[1], region or self.face, self.font.stem[0][0],
                            size=256, room=box)
            if op in CLEARED and i == 1 and _collision(groups[0], groups[1], region or self.face) > COLLIDE:
                # Its box runs into the enclosing strokes (帀 over 走's 土 in 䞙): it is fitted
                # clear of them, within that box or the opening where that is larger (子 under 乃's
                # fold in 孕).
                opening = self._room(op, groups[0], region or self.face)
                limit = box if opening is None or _area(opening) <= _area(box) else _shrunk(opening, OPENING_SHARE)
                _fit_inside(groups[0], groups[1], region or self.face, self.font.stem[0][0], room=limit)
        if op == "⿰" and len(children) == 2 and children[0] != children[1] and self._rank_pick == 0:
            self._pair_horizontal_donors(children, boxes, groups, region)
        if op in AXIS:
            self._space(AXIS[op], groups)
        self._under_cover(op, children, groups, region)
        if op == "⿱" and children[-1] in BARRED_FEET:
            self._clear_of_legs(children[-1], groups)
        if contact is not None:
            self._apply_contact(op, groups, region or self.face, contact)
        placed = [p for group in groups for p in group]
        if (region is None and op in ENCLOSE and outer_hosted and inner_fitted
                and _visible_inside(groups[1], self.face)
                and _collision(groups[0], groups[1], self.face, size=256) <= COLLIDE):
            return _FittedEnclosure(placed)
        return placed

    def _pair_horizontal_donors(self, children: list[Node], boxes: list[Box],
                                groups: list[list[Placed]], region: Box | None) -> None:
        """Re-pair a ⿰ node's top-ranked donors when independent selection creates a facing-edge
        pinch or an excessively wide seam, choosing a bounded pair whose facing profiles interlock
        cleanly near the style's native spacing."""
        if len(groups) != 2 or not groups[0] or not groups[1]:
            return
        if all(len(g) != 1 or not g[0].origin.startswith("learned ") for g in groups):
            return
        style_name = getattr(getattr(self.font, "style", None), "name", None)
        least = getattr(getattr(self.font, "style", None), "facing_least", FACING_LEAST)[0]
        broad = COLUMN_CLEARANCE.get(style_name, (FACING_PAIR_BROAD.get(style_name, 0.088), 0.016))[0]
        re0 = _facing_edge(groups[0], 0, FACING_PAIR_SIZE)
        le0 = _facing_edge(groups[1], 1, FACING_PAIR_SIZE)
        g0 = _gaps_from_edges(re0, le0, FACING_PAIR_SIZE)
        if g0 is None:
            return
        ba0 = (min(p.target[0] for p in groups[0]), min(p.target[1] for p in groups[0]),
               max(p.target[2] for p in groups[0]), max(p.target[3] for p in groups[0]))
        bb0 = (min(p.target[0] for p in groups[1]), min(p.target[1] for p in groups[1]),
               max(p.target[2] for p in groups[1]), max(p.target[3] for p in groups[1]))
        w0 = max(bb0[2] - ba0[0], 1.0)
        push0 = max(0.0, least - float(g0.min()), FACING[0] - float(np.median(g0)))
        pg0 = _post_apart_gaps(re0, le0, ba0, bb0, push0, FACING_PAIR_SIZE) if push0 > 0 else g0
        post_p10_0 = float(np.percentile(pg0, 10))
        post_p25_0 = float(np.percentile(pg0, 25))
        if post_p10_0 <= broad * w0 and push0 < FACING_PAIR_MIN_PUSH and post_p25_0 <= 1.55 * broad * w0:
            return

        cands: list[list[tuple[float, list[Placed], Box]]] = []
        for i in (0, 1):
            child = children[i]
            box = boxes[i]
            default_box = ba0 if i == 0 else bb0
            pool: list[tuple[float, list[Placed], Box]] = [(0.0, groups[i], default_box)]
            if len(groups[i]) == 1 and groups[i][0].origin.startswith("learned "):
                ranked = self._ranked("⿰", i, child, [children[1 - i]], box, placed=region is None)
                if ranked and ranked[0][1].char == groups[i][0].origin[8:]:
                    base_sc = float(ranked[0][0][1])
                    base_own = self.font.own(ranked[0][1].char)
                    for sc, drawn, k in ranked[1:FACING_PAIR_HOSTS]:
                        dr = max(0.0, float(sc[1]) - base_sc)
                        if dr > FACING_PAIR_RANK_DELTA:
                            continue
                        if base_own and not self.font.own(drawn.char):
                            continue
                        source = drawn.pieces[k]
                        b = box
                        host_op = getattr(drawn, "op", "")
                        same_slot = not host_op or slot(host_op, k) == slot("⿰", i)
                        if region is None and drawn.whole and same_slot and not HOST_SNAP < self._stretch(source.box, b) <= HOST_EXTENT:
                            b = (b[0], source.box[1], b[2], source.box[3])
                        if self._stretch(source.box, b) > STRETCH:
                            continue
                        pool.append((dr, [Placed(source, source.box, b, native=self.ink(drawn.char),
                                                 origin=f"learned {drawn.char}")], b))
                    if (i == 1 and len(ranked) <= 3 and isinstance(child, str)
                            and child not in self.exclude and self.font.own(child)):
                        own = self.font.glyph(child)
                        if own is not None and self._stretch(own.box, box) <= STRETCH * 1.05:
                            fit_box = fitted(own.box, box)
                            pool.append((FACING_PAIR_GLYPH_COST,
                                         [Placed(own, own.box, fit_box, native=self.ink(child), origin=f"glyph {child}")],
                                         fit_box))
            cands.append(pool)

        if len(cands[0]) <= 1 and len(cands[1]) <= 1:
            return
        prof0 = [re0] + [_facing_edge(grp, 0, FACING_PAIR_SIZE) for _, grp, _ in cands[0][1:]]
        prof1 = [le0] + [_facing_edge(grp, 1, FACING_PAIR_SIZE) for _, grp, _ in cands[1][1:]]

        def seam_cost(re: np.ndarray, le: np.ndarray, gaps: np.ndarray, ba: Box, bb: Box) -> float:
            width = max(bb[2] - ba[0], 1.0)
            push = max(0.0, least - float(gaps.min()), FACING[0] - float(np.median(gaps)))
            pg = _post_apart_gaps(re, le, ba, bb, push, FACING_PAIR_SIZE) if push > 0 else gaps
            post_min = float(pg.min())
            overlap_pen = 1e6 - 100.0 * post_min if post_min < 0.0 else 0.0
            post_p10 = float(np.percentile(pg, 10))
            post_p25 = float(np.percentile(pg, 25))
            post_med = float(np.median(pg))
            target = 0.78 * broad * width
            return (overlap_pen + max(0.0, post_p10 - target) + 0.5 * max(0.0, post_p25 - 1.55 * target)
                    + 0.3 * max(0.0, post_med - 2.4 * target)
                    + 0.35 * max(0.0, push - FACING_PAIR_MIN_PUSH))

        base_cost = seam_cost(re0, le0, g0, ba0, bb0)
        best_cost = base_cost
        best_ij = (0, 0)
        for a, (dr0, _, ba) in enumerate(cands[0]):
            for b, (dr1, _, bb) in enumerate(cands[1]):
                if a == 0 and b == 0:
                    continue
                gaps = _gaps_from_edges(prof0[a], prof1[b], FACING_PAIR_SIZE)
                if gaps is None:
                    continue
                cost = seam_cost(prof0[a], prof1[b], gaps, ba, bb) + FACING_PAIR_RANK_WEIGHT * (dr0 + dr1)
                if cost < best_cost:
                    best_cost = cost
                    best_ij = (a, b)
        if best_ij != (0, 0) and best_cost < base_cost - FACING_PAIR_MIN_GAIN:
            groups[0] = cands[0][best_ij[0]][1]
            groups[1] = cands[1][best_ij[1]][1]

    def _descend_enclosure_stem(self, outer: list[Placed], inner: list[Placed], region: Box) -> None:
        """Let a narrow descending bottom stem (e.g. 十 in 率/畢/奉/卓/軍) under a ⿺ sweep descend
        to normal stem clearance above the sweep directly beneath it, without moving wide-bottom
        inner parts that must stay higher to clear the rising left curve."""
        if len(inner) != 1:
            return
        size = 128
        X0, Y0, X1, Y1 = region
        w, h = X1 - X0, Y1 - Y0
        if w <= 0 or h <= 0:
            return
        a = fill([r for p in outer for r in _rings(p.part.contours, p.contours())], size, region)
        b = fill([r for p in inner for r in _rings(p.part.contours, p.contours())], size, region)
        b_rows, b_cols = np.nonzero(b)
        if not len(b_rows):
            return
        b_rmin, b_rmax = int(b_rows.min()), int(b_rows.max())
        b_cmin, b_cmax = int(b_cols.min()), int(b_cols.max())
        cut_row = int(b_rmax - 0.12 * (b_rmax - b_rmin))
        low_cols = b_cols[b_rows >= cut_row]
        if not len(low_cols):
            return
        low_w = (int(low_cols.max()) - int(low_cols.min()) + 1) / max(b_cmax - b_cmin + 1, 1)
        if low_w >= 0.25:
            return
        tip_row = int(b_rmax - 0.03 * (b_rmax - b_rmin))
        tip_cols = b_cols[b_rows >= tip_row]
        stem_x = X0 + (float(np.median(tip_cols)) + 0.5) / size * w
        in_y0 = Y1 - (b_rmax + 0.5) / size * h
        col_lo = max(0, int((stem_x - 15.0 - X0) / w * size))
        col_hi = min(size - 1, int((stem_x + 15.0 - X0) / w * size))
        br, _ = np.nonzero(a[b_rmax:, col_lo:col_hi + 1])
        if not len(br):
            return
        sweep_y = Y1 - (b_rmax + int(br.min()) + 0.5) / size * h
        v_gap = in_y0 - sweep_y
        want_gap = max(32.0, 0.52 * self.font.stem[0][0])
        drop = v_gap - want_gap
        if drop <= 10.0:
            return
        p = inner[0]
        for frac in (1.0, 0.85, 0.7, 0.55, 0.4):
            t = (p.target[0], p.target[1] - drop * frac, p.target[2], p.target[3])
            if self._stretch(p.source, t) > STRETCH:
                continue
            cand = replace(p, target=t)
            if _collision(outer, [cand], region, size=256) <= 0.005:
                inner[0] = cand
                return

    def _form_bases(self, op: str, index: int, child: Node) -> list[str]:
        """The bases an operand stands for when it is a positional form the learned layout has
        hardly seen in its place (木 for 朩 below or enclosing ⿺), in the table's order; none for
        any other operand. A form the layout has seen written there (訁 on the left) is laid out by
        it, as counted by the model `_learned_boxes` asks. A compatibility ideograph (U+FA5D 艹)
        stands for no base: it is the unified character it equals, not a form the layout never saw."""
        if (not isinstance(child, str) or child not in radical_places()
                or unicodedata.normalize("NFC", child) != child):
            return []
        place = slot(op, index)
        if self.layout is not None:
            tested = next(iter(self.exclude)) if len(self.exclude) == 1 else None
            if self.layout.tables[self.layout.table_for(tested)].counts.get((place, child), 0) >= FORM_LEARNED:
                return []
        bases = [base for base, where in radical_places().get(child, ()) if where == place]
        if not bases and place == "⿺0" and child == "朩":
            bases = ["𣎳", "木"]
        return bases

    def _form_proxy(self, written: str) -> str | None:
        """The character a compound written with a rare positional form stands for in the
        learned layout (朩 for ⿺朩丶 so outer rows keep 朩's bar clearance, 棊 for ⿱其朩),
        or None."""
        if self.by_sequence.get(written) is not None:
            return None
        parsed = _parsed(written)
        if not isinstance(parsed, tuple):
            return None
        sub_op, *sub_children = parsed
        if sub_op == "⿺" and len(sub_children) == 2 and sub_children == ["朩", "丶"]:
            return "朩" if "朩" not in self.exclude else None
        for j, sub_child in enumerate(sub_children):
            for base in self._form_bases(sub_op, j, sub_child):
                char = self.by_sequence.get(key((sub_op, *sub_children[:j], base, *sub_children[j + 1:])))
                if char is not None and char not in self.exclude:
                    return char
        return None

    def _stack_with_odd_base(self, op: str, j: int, tree: tuple, char: str) -> Host | None:
        """The cut of a stack whose operand `j` is not drawn, only stood in for (`_form_sibling`): it may
        be unlike its fellows, as 棊's 木 keeps its bar between the legs of 其, but holds all its strokes.
        The operands above and below it are drawn, and pass the checks of any host."""
        if op not in ("⿱", "⿳"):
            return None
        host = self._host_node(char, tree, (), strict=False)
        if host is None or len(host.pieces) != len(tree) - 1:
            return None
        if self._strokes_kept(host.pieces[j], slot(op, j), tree[j + 1], char) and all(
                self._counted(piece, op, k, operand, char) and self._shape_agrees(piece, operand)
                for k, (piece, operand) in enumerate(zip(host.pieces, tree[1:])) if k != j):
            return host
        return None

    def _form_sibling(self, op: str, children: list[Node], region: Box, at_root: bool) -> list[Placed] | None:
        """A row or ⿺ enclosure with one operand written in a positional form the learned layout
        has hardly seen there (朩, 木 written below or in ⿺朩丶) laid out as the character that
        writes the base form instead (棊 for ⿱其朩, 术 for ⿺朩丶): its other operands are used as
        its designer drew and placed them, and the form is drawn into the box of the base it stands
        for. None when no such character is drawn, or the form is drawn nowhere in about the
        proportions of that box."""
        if not self.hosted or (op not in AXIS and op != "⿺"):
            return None
        best_enclose = None
        for j, child in enumerate(children):
            for base in self._form_bases(op, j, child):
                swapped = (op, *children[:j], base, *children[j + 1:])
                swapped_key = key(swapped)
                char = self.by_sequence.get(swapped_key)
                if char is None and swapped_key == "⿺𣎳丶":
                    char = self.by_sequence.get("⿺⿻十儿丶")
                if char is None or char in self.exclude or not self.font.own(char):
                    continue
                host = self._host_node(char, swapped, ())
                odd = host is None
                if odd:
                    host = self._stack_with_odd_base(op, j, swapped, char)
                if host is None or len(host.pieces) != len(children):
                    continue
                boxes = [piece.box if at_root else mapped(piece.box, host.frame, region) for piece in host.pieces]
                kept = [Placed(piece, piece.box, box, native=self.ink(char), origin=f"teacher {char}")
                        for piece, box in zip(host.pieces, boxes)]
                stand_in = kept.pop(j)
                found = self._host(op, j, child, children[:j] + children[j + 1:], boxes[j], placed=at_root)
                if found is not None:
                    form, native, origin = found[0].pieces[found[1]], self.ink(found[0].char), f"host {found[0].char}"
                else:
                    form, native, origin = self.font.glyph(child), self.ink(child), f"glyph {child}"
                if op == "⿺":
                    if form is not None:
                        outer_group = [Placed(form, form.box, boxes[j], native=native, origin=origin)]
                    else:
                        outer_group = self._node(child, boxes[j])
                        if not outer_group:
                            continue
                    frame = host.frame if at_root else region
                    scale = _clear_upward(outer_group, kept, frame, self.font.stem[0][0])
                    score = (-scale, min(p.target[1] for p in kept))
                    if best_enclose is None or score < best_enclose[0]:
                        best_enclose = (score, outer_group + kept if j == 0 else kept + outer_group)
                    continue
                if form is None or self._stretch(form.box, boxes[j]) > HOST_EXTENT:
                    continue
                # The bar of 木 or 朩 under a stack stands clear of the legs above it where some width lets it;
                # where none does, it crosses them no more than the base, unless the base is an odd one.
                barred = AXIS[op] == 1 and j == len(children) - 1 and child in BARRED_FEET
                stood = self._stood_clear(form, form.box, child, stand_in, kept) if barred else None
                target = stood[1] if stood is not None else None
                if stood is not None and stood[0] is not form:
                    form, native, origin = stood[0], self.ink(child), f"glyph {child}"
                if target is None and not (barred and odd):
                    target = _no_more_crossing(form, stand_in, kept, 1 - AXIS[op], FORM_CLEAR if odd else 0)
                if target is None:
                    continue
                kept.insert(j, Placed(form, form.box, target, native=native, origin=origin))
                return kept
        return best_enclose[1] if best_enclose is not None else None

    def _clear_of_legs(self, child: Node, groups: list[list[Placed]]) -> None:
        """木 or 朩 at the foot of a stack, whose bar runs into or against the legs of the part above it (其,
        共), narrowed about its centre until it stands clear of them: as it was cut, or in the face's own
        glyph where that cut is too flat. Left as laid out where neither does, and where it meets no legs."""
        if len(groups[-1]) != 1 or groups[-1][0].cut:
            return
        foot, above = groups[-1][0], [p for group in groups[:-1] for p in group]
        clear = FORM_CLEAR if self.font.static else FORM_CLEAR_THIN
        met = np.nonzero((_grown_mask(raster(above, FORM_SIZE), clear) & raster([foot], FORM_SIZE)).any(0))[0]
        middle, half = (foot.target[0] + foot.target[2]) / 2, (foot.target[2] - foot.target[0]) / 2
        if not len(met) or (np.abs((met + 0.5) * EM / FORM_SIZE - middle) < LEGLESS * half).any():
            return
        stood = self._stood_clear(foot.part, foot.source, child, foot, above)
        if stood is not None and stood[0] is foot.part:
            foot.target = stood[1]
        elif stood is not None:
            groups[-1][0] = Placed(stood[0], stood[0].box, stood[1], native=self.ink(child), origin=f"glyph {child}")

    def _stood_clear(self, form: Part, source: Box, child: Node, base: Placed, above: list[Placed]) -> tuple[Part, Box] | None:
        """`form`, or the face's own glyph of `child` where a cut from under a wide part is too flat for the
        room between two legs, with the box of `base` narrowed until it stands clear of `above`."""
        own = self.font.glyph(child) if isinstance(child, str) and child not in self.exclude and self.font.own(child) else None
        for clear in range(FORM_CLEAR if self.font.static else FORM_CLEAR_THIN, FORM_CLEAR - 1, -1):
            for part, box in ((form, source), (own, own.box if own is not None else None)):
                target = _no_more_crossing(part, base, above, 0, clear, box) if part is not None else None
                if target is not None:
                    return part, target
        return None

    def _transplant(self, op: str, children: list[Node]) -> list[Placed] | None:
        """A whole character's operands each taken unscaled, where a designer put them in the em, from
        characters that hold them in the same place: chosen together so that each pair of
        neighbours stands as far apart as their own characters keep their parts. Nothing is
        stretched, so every stroke keeps its drawn shape; None when no choice fits within
        `TRANSPLANT_TOLERANCE`."""
        axis = AXIS[op]
        hosts, _ = self._index
        options = []
        for i, child in enumerate(children):
            siblings = children[:i] + children[i + 1:]
            want = sum(self.ink(s) for s in siblings)
            found = []
            for written in self.alternatives(child, slot(op, i)):
                for char, tree, path, k in hosts.get((slot(op, i), written), [])[:TRANSPLANT_HOSTS]:
                    if (path or char in self.exclude or tree[0] != op or len(tree) != len(children) + 1
                            or not self._door_agrees(child, char)):
                        continue
                    others = [n for j, n in enumerate(tree[1:]) if j != k]
                    ratio = abs(math.log(max(sum(self.ink(n) for n in others), 1) / max(want, 1)))
                    found.append((ratio, char, tree, k))
            found.sort(key=lambda r: r[0])
            pieces = []
            for ratio, char, tree, k in found:
                cut = self._host_node(char, tree, ())
                if cut is not None:
                    pieces.append((ratio, char, cut.pieces[k], cut.gap))
                if len(pieces) >= TRANSPLANT_CANDIDATES:
                    break
            if not pieces:
                return None
            options.append(pieces)

        def misfit(a, b) -> float:
            # a stands before b along the axis: left of it, or above it (y is up).
            gap = b[2].box[0] - a[2].box[2] if axis == 0 else a[2].box[1] - b[2].box[3]
            return abs(gap - (a[3] + b[3]) / 2) + 40 * (a[0] + b[0])

        # The best chain of choices, operand by operand.
        best = [(0.0, [p]) for p in options[0]]
        for row in options[1:]:
            best = [min(((cost + misfit(chain[-1], p), chain + [p]) for cost, chain in best), key=lambda r: r[0]) for p in row]
        cost, chain = min(best, key=lambda r: r[0])
        if cost > TRANSPLANT_TOLERANCE * (len(children) - 1):
            return None
        return [Placed(piece, piece.box, piece.box, native=self.ink(char), origin=f"transplant {char}")
                for _, char, piece, _ in chain]

    def stroked(self, node: Node) -> bool:
        """Whether a sequence names a bare stroke among its operands: a CJK Strokes character, or an
        ideograph drawn as one outline (丿, 丶, 𠃌)."""
        if isinstance(node, str):
            return 0x31C0 <= ord(node[0]) <= 0x31EF or self._outlines(node) == 1
        return any(self.stroked(n) for n in node[1:])

    def _own_outlines(self, node: Node, depth: int = 0, seen: frozenset[str] = frozenset()) -> int | None:
        """Native outline count, estimated from permitted operands for excluded or fallback glyphs;
        None when any operand's count is unknown."""
        self._reference_context()
        if isinstance(node, tuple):
            counts = [self._own_outlines(n, depth + 1, seen) for n in node[1:]]
            return None if any(n is None for n in counts) else sum(counts)
        if node not in self.exclude and self.font.own(node):
            if node not in self._own_counts:
                glyph = self.font.glyph(node)
                self._own_counts[node] = len(glyph.contours) if glyph is not None else None
            return self._own_counts[node]
        if depth <= 4 and node in self.sequences and node not in seen:
            try:
                tree = parse(self.sequences[node])
            except ValueError:
                return None
            return self._own_outlines(tree, depth, seen | {node})
        return None

    def _outlines(self, node: Node, seen: frozenset[str] = frozenset()) -> int:
        """Total permitted outline count; zero means that at least one operand is unknown."""
        if (rate := self._rate_metric(node)) is not None:
            return len(rate.contours)
        self._reference_context()
        if isinstance(node, str):
            if node not in self.exclude:
                glyph = self._leaf_glyph(node) if node == "𮝾" else self.font.glyph(node)
                return len(glyph.contours) if glyph else 0
            if node in self.sequences and node not in seen:
                try:
                    return self._outlines(parse(self.sequences[node]), seen | {node})
                except ValueError:
                    pass
            return 0
        name = None if key(node) in self.spelled else self.by_sequence.get(key(self._joined(node)))
        if name is not None and name not in seen and name not in self.exclude:
            glyph = self.font.glyph(name)
            if glyph is not None:
                return len(glyph.contours)
        counts = [self._outlines(n, seen) for n in node[1:]]
        return sum(counts) if all(counts) else 0

    def _yi_zhi_crossing(self, bar_char: str, region: Box) -> list[Placed] | None:
        """Draw ⿻一止 as 𡋨 / 𢓩 / 《篇海》 row 70 (⿱畾⿱㇒⿻一止) do: 一 spans the region a third of the
        way down 止's stem, with 止's right bar 46% down the gap below 一 and left stroke starting
        28.5% down that gap (matching JS `COMPONENT_FIXES['⿻一止']`)."""
        if self.exclude.intersection((bar_char, "止", f"⿻{bar_char}止")):
            return None
        rx0, ry0, rx1, ry1 = region
        rw, rh = rx1 - rx0, ry1 - ry0
        if rw <= 0 or rh <= 0:
            return None
        bar_glyph = self._leaf_glyph(bar_char)
        stop_glyph = self._leaf_glyph("止")
        if bar_glyph is None or stop_glyph is None:
            return None
        stop = self._place(stop_glyph, region, self.ink("止"), "glyph 止")
        _, ty0, _, ty1 = stop.target
        th = ty1 - ty0
        if th <= 0:
            return None
        pts = np.vstack([c.light for c in stop.part.contours])
        x0, y0 = float(pts[:, 0].min()), float(pts[:, 1].min())
        x1, y1 = float(pts[:, 0].max()), float(pts[:, 1].max())
        width, height = x1 - x0, y1 - y0
        if width <= 0 or height <= 0:
            return None
        head = pts[pts[:, 1] > y0 + 0.85 * height]
        if len(head) == 0:
            return None
        head_x = float(head[:, 0].mean())
        # Rasterize 止 in its own units to find the stem span at 80% height and base top below 20% height.
        size = 256
        rings = _rings(stop.part.contours, [c.light for c in stop.part.contours])
        mask = fill(rings, size, (x0, y0, x1, y1))
        row_80 = int(np.clip(round((1.0 - 0.8) * (size - 1)), 0, size - 1))
        cols = np.flatnonzero(mask[row_80])
        if len(cols) == 0:
            return None
        splits = np.where(np.diff(cols) > 1)[0] + 1
        spans = [(x0 + float(seg[0]) / (size - 1) * width, x0 + float(seg[-1]) / (size - 1) * width)
                 for seg in np.split(cols, splits)]
        span = min(spans, key=lambda s: max(s[0] - head_x, head_x - s[1], 0.0))
        stem = (span[0] + span[1]) / 2.0
        right = pts[(pts[:, 0] > stem + 0.1 * width) & (pts[:, 1] > y0 + 0.2 * height) & (pts[:, 1] < y0 + 0.8 * height)]
        left = pts[(pts[:, 0] < stem - 0.1 * width) & (pts[:, 1] > y0 + 0.3 * height)]
        if len(right) == 0 or len(left) == 0:
            return None
        between_x = (float(left[:, 0].max()) + span[0]) / 2.0
        col_b = int(np.clip(round((between_x - x0) / width * (size - 1)), 0, size - 1))
        row_20 = int(np.clip(round((1.0 - 0.2) * (size - 1)), 0, size - 1))
        below = np.flatnonzero(mask[row_20:, col_b])
        if len(below) == 0:
            return None
        base_top = y0 + (1.0 - float(row_20 + below[0]) / (size - 1)) * height
        low, high = float(right[:, 1].min()), float(right[:, 1].max())
        left_top = float(left[:, 1].max())
        band = (high - low) / 2.0

        # Span 一 horizontally across the region (96% width) and keep 止's base proportional (~88% of bar width)
        # when composed in a wide horizontal band (e.g. under 畾 in ⿱畾⿱㇒⿻一止).
        wide_band = rw > 1.3 * rh
        bar_l = rx0 + 0.02 * rw if wide_band else stop.target[0]
        bar_r = rx1 - 0.02 * rw if wide_band else stop.target[2]
        bar_w = bar_r - bar_l
        if wide_band:
            stop_l = min(stop.target[0], bar_l + 0.06 * bar_w)
            stop_r = max(stop.target[2], bar_r - 0.06 * bar_w)
            if stop_l != stop.target[0] or stop_r != stop.target[2]:
                stop = replace(stop, target=(stop_l, stop.target[1], stop_r, stop.target[3]))
        # Preserve 一's natural stroke thickness scaled to the crossing height.
        bx0, by0, bx1, by1 = bar_glyph.box
        bar_aspect = (by1 - by0) / max(bx1 - bx0, 1.0)
        thickness = min(max((bar_r - bar_l) * bar_aspect, 0.07 * th), 0.16 * th)
        cy = ty1 - 0.33 * th
        bar_target = (bar_l, cy - thickness / 2.0, bar_r, cy + thickness / 2.0)
        bar_placed = Placed(bar_glyph, bar_glyph.box, bar_target, native=self.ink(bar_char), origin=f"glyph {bar_char}")

        sy = th / height
        under = stop.source[1] + (bar_target[1] - ty0) / sy
        gap = under - base_top
        if gap <= 0:
            return None
        drop = (low + high) / 2.0 - (under - 0.46 * gap)
        rise = under - 0.285 * gap - left_top
        neck = left_top - 0.15 * (left_top - base_top)
        stretch = (neck + rise - base_top) / max(neck - base_top, 1e-6) - 1.0

        new_contours = []
        for c in stop.part.contours:
            light = c.light.copy()
            heavy = c.heavy.copy()
            cb = c.box
            for idx in range(len(light)):
                px, py = float(light[idx, 0]), float(light[idx, 1])
                dy = 0.0
                if low - band < py < high + band and (px > stem or (cb[1] > low - band and cb[3] < high + band)):
                    dy = -drop
                elif py > base_top and (px < stem - 0.1 * width or cb[2] < stem):
                    dy = rise if py >= neck else (py - base_top) * stretch
                light[idx, 1] += dy
                heavy[idx, 1] += dy
            new_contours.append(replace(c, light=light, heavy=heavy))
        body = replace(stop, part=Part(new_contours))
        return [bar_placed, body]

    def _overlay(self, children: list[Node], region: Box, plain: bool = True) -> list[Placed]:
        """Operands drawn across each other (⿻), where characters that overlay like operands put
        them: each operand's box as a share of the node's, averaged over up to `TEACHERS_OVERLAY`
        teachers, taken from those overlaying the same first operand, else the same second one,
        else any overlay the font draws. An operand a teacher draws is taken from it; another is
        drawn into its box. A side-by-side pair over a middle stem, with no modifier (`plain`),
        is seated either side of it (`_stem_seated`)."""
        if self.hosted and self.kvg is not None and key((OVERLAY, *children)) not in self.spelled:
            # The overlay drawn whole in another character, where KanjiVG groups its components.
            from .kanjivg_cuts import groups_like

            found = sorted(((self._stretch(p.box, region), char, p) for char, p in groups_like(self.kvg, (OVERLAY, *children), self.exclude)),
                           key=lambda r: r[0])
            if found and found[0][0] <= STRETCH:
                _, char, piece = found[0]
                return [Placed(piece, piece.box, region, native=self.ink(char), origin=f"instance {char}")]
        pierced = self._jiu_jiong_pierce(children, region) if plain else None
        if pierced is not None:
            return pierced
        barred = self._barred_frames(children, region) if plain else None
        if barred is None and plain:
            barred = self._stems_between(children, region)
        if barred is not None:
            return barred
        seated = self._stem_seated(children, region) if plain else None
        if seated is not None:
            return self._node(seated, region)
        if plain and len(children) == 2 and children[0] in ("一", "㇐") and children[1] == "止":
            crossed = self._yi_zhi_crossing(children[0], region)
            if crossed is not None:
                return crossed
        keys = [key(c) for c in children]
        teachers = []
        if self.hosted:
            # A teacher sharing one operand speaks for the other only when that is about as large
            # (求 overlays 一 on 氺; 様 overlays 兰, five times its ink).
            seen_hosts: set[str] = set()
            teachers = []
            for t in self._overlays(0, keys[0]) + self._overlays(1, keys[1]):
                if t[0] in seen_hosts:
                    continue
                if all(w == k or w == _variant_base(k) or 1 / OVERLAY_INK <= self.ink(k) / max(self.ink(w), 1) <= OVERLAY_INK
                       for k, w in zip(keys, t[2])):
                    seen_hosts.add(t[0])
                    teachers.append(t)
            if not teachers and len(children) == 2:
                # No overlay to follow. A first operand whose glyph is open above or below holds
                # the other in that opening (山 around 𢆶 in 幽, as ⿶); otherwise they are stacked,
                # as overlaid parts mostly are (羊 over 氺 in 様).
                outer = self._node(children[0], region)
                rooms = {op: self._room(op, outer, region) for op in ("⿶", "⿵")}
                share = {op: _area(r) / _area(region) if r is not None else 0.0 for op, r in rooms.items()}
                for op, other in (("⿶", "⿵"), ("⿵", "⿶")):
                    # Open on that side only: a closed shape (口 of 中) holds nothing across it.
                    if share[op] >= OPEN_ROOM and share[op] >= OPEN_ONE_SIDE * share[other]:
                        cells = self._cells(op, outer, region, children[1])
                        if cells is not None:
                            return outer + cells
                        # Laid out as that enclosure, the parts drawn across each other as an
                        # overlay is, not fitted around each other's strokes.
                        if self.layout is not None and op in self.layout.ops:
                            boxes = self.layout.predict(self, op, [key(c) for c in children])
                            frame = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
                            return [p for child, b in zip(children, boxes) for p in self._node(child, mapped(b, frame, region))]
                        return self._node((op, *children), region)
                # Crosses have no upper or lower enclosure posture; their operands share the em.
                if len(outer) != 1 or not _crossed_bars(outer[0].part):
                    return self._node((AXIS_STACK, *children), region)
        if not teachers:
            em = (0.0, ASCENT - EM, EM, ASCENT)
            out = []
            for child in children:
                glyph = self.font.glyph(child) if isinstance(child, str) else None
                out.extend(self._node(child, mapped(glyph.box, em, region) if glyph is not None else region))
            return out
        # Teachers sharing more of the operands first.
        teachers = sorted(teachers, key=lambda t: -sum(k == w for k, w in zip(keys, t[2])))[:TEACHERS_OVERLAY]
        shares = np.mean([[_share(p.box, h.frame) for p in h.pieces] for _, h, _ in teachers], axis=0)
        out = []
        for i, child in enumerate(children):
            box = mapped(tuple(shares[i]), (0, 0, 1, 1), region)
            donor = next(((c, h) for c, h, written in teachers if written[i] == keys[i]), None)
            if donor is not None:
                char, host = donor
                piece = host.pieces[i]
                out.append(Placed(piece, piece.box, box, native=self.ink(char), origin=f"overlay {char}"))
            else:
                out.extend(self._node(child, box))
        return out

    def _halberd_frame(self, children: list[Node], region: Box) -> tuple[Placed, Box, Placed | None] | None:
        """戊 as it stands round another part, the room it leaves that part, wider for a dense one, and
        the part itself where a taller cut of it is taken; None where the face's donor is not to be used."""
        form = HALBERD_FRAMES.get(self._style_name)
        if (form is None or children[0] != "戊" or len(children) != 2 or children[1] in OWN_STROKES
                or {"戊", form.char} & set(self.exclude)):
            return None
        from .stroke_donors import _digest
        glyph = self.font.glyph(form.char)
        if glyph is None or _digest(glyph) != form.digest:
            return None
        piece, seat = Part([glyph.contours[i] for i in form.contours]), form.seat
        if is_dense(children[1]):
            x0, _, x1, _ = piece.box

            def opened(points: np.ndarray) -> np.ndarray:
                return np.column_stack([x0 + opened_across(seat[2], (points[:, 0] - x0) / (x1 - x0)) * (x1 - x0), points[:, 1]])

            piece = Part([replace(c, light=opened(c.light), heavy=opened(c.heavy), width=c.width, weigh=None) for c in piece.contours])
            seat = (seat[0], seat[1], float(opened_across(seat[2], np.array(seat[2]))), seat[3])
        frame = Placed(piece, piece.box, fitted(piece.box, region, STRETCH), native=self.ink(form.char), origin=f"host {form.char}")

        full, (_, foot, _, head) = mapped(seat, (0.0, 0.0, 1.0, 1.0), frame.target), frame.target
        cut = self._tall_cut(children[1], full)

        def box_of(leaf: str) -> Box | None:
            drawn = cut[0] if cut is not None else self._leaf_glyph(leaf)
            return None if drawn is None else drawn.box

        room = room_for(children[1], full, (foot, foot + form.bar * (head - foot)), box_of)
        tall = None if cut is None else Placed(cut[0], cut[0].box, room, native=self.ink(cut[1]), origin=f"host {cut[1]}")
        return frame, room, tall

    def _fit_halberd(self, frame: Placed, room: Box, node: Node, inner: list[Placed], region: Box) -> None:
        """The part 戊 holds, moved clear of its strokes. A lone part whose feet meet them is drawn
        narrower where it stands taller for it."""
        middle = ((room[0] + room[2]) / 2, (room[1] + room[3]) / 2)
        start = [p.target for p in inner]
        best, tallest = start, 0.0
        for width in NARROWER if isinstance(node, str) and node not in BOXES else (1.0,):
            for p, (x0, y0, x1, y1) in zip(inner, start):
                p.target = (middle[0] + (x0 - middle[0]) * width, y0, middle[0] + (x1 - middle[0]) * width, y1)
            _fit_inside([frame], inner, region, self.font.stem[0][0], room=room, anchor=middle, bounds=room)
            height = max(p.target[3] for p in inner) - min(p.target[1] for p in inner)
            if height > GAINED * tallest:
                best, tallest = [p.target for p in inner], height
        for p, target in zip(inner, best):
            p.target = target

    def _tall_cut(self, node: Node, seat: Box) -> tuple[Part, str] | None:
        """The cut of a lone part as characters draw it at the right of a row (吴 in 娱), narrower and
        taller than its glyph, with its character, where the glyph is too flat for the seat."""
        own = self._leaf_glyph(node) if isinstance(node, str) and node not in BOXES else None
        if own is None or not is_flat(own.box, seat):
            return None
        found = self._host("⿰", 1, node, ["女"], seat)
        if found is None:
            return None
        piece = found[0].pieces[found[1]]

        def shape(box: Box) -> float:
            return (box[3] - box[1]) / (box[2] - box[0])

        return (piece, found[0].char) if shape(piece.box) > shape(own.box) else None

    def _shang_jiong_penetrate(self, children: list[Node], region: Box) -> list[Placed] | None:
        """Draw ⿵冂⿱丄X (such as ⿵冂⿱丄乂) with 冂 in the lower 85% of `region`, 丄's vertical
        stem penetrating upward through 冂's top bar, and X seated in 冂's lower cavity."""
        if len(children) != 2 or children[0] != "冂":
            return None
        inner = children[1]
        if (not isinstance(inner, tuple) or isinstance(inner, Noted)
                or len(inner) != 3 or inner[0] != "⿱" or inner[1] != "丄"):
            return None
        jiong_box = mapped((0.00, 0.00, 1.00, 0.85), (0.0, 0.0, 1.0, 1.0), region)
        outer = self._node("冂", jiong_box)
        opening = self._room("⿵", outer, jiong_box)
        if opening is None:
            opening = mapped((0.18, 0.08, 0.82, 0.82), (0.0, 0.0, 1.0, 1.0), jiong_box)
        ox0, oy0, ox1, oy1 = opening
        oh = max(oy1 - oy0, 1.0)
        mid_y = oy0 + 0.56 * oh
        shang_box = (ox0, mid_y, ox1, region[3])
        upper = self._node("丄", shang_box)
        shang_bottom = mid_y
        if upper:
            upper_top = max(p.target[3] for p in upper)
            upper_bot = min(p.target[1] for p in upper)
            dy = region[3] - upper_top if upper_top < region[3] - 1 else 0.0
            if dy > 0:
                upper = [
                    replace(p, target=(p.target[0], p.target[1] + dy, p.target[2], p.target[3] + dy))
                    for p in upper
                ]
            shang_bottom = upper_bot + dy
        gap = max(22.0, 0.036 * (region[3] - region[1]))
        lower_top = max(oy0 + 0.20 * oh, shang_bottom - gap)
        lower_box = (ox0, oy0 + 0.04 * oh, ox1, lower_top)
        lower = self._node(inner[2], lower_box)
        return outer + upper + lower

    def _jiu_jiong_pierce(self, children: list[Node], region: Box) -> list[Placed] | None:
        """Draw ⿻久冂 (and symmetric ⿻冂久, the 肉 variant 𮌇) with 冂 in the lower 87% of
        `region` and 久 seated in 冂's measured cavity so its first 撇 pierces above 冂's top bar."""
        if len(children) != 2:
            return None
        if children[0] == "久" and children[1] == "冂":
            jiu_idx = 0
        elif children[0] == "冂" and children[1] == "久":
            jiu_idx = 1
        else:
            return None
        jiong_box = mapped((0.00, 0.00, 1.00, 0.87), (0.0, 0.0, 1.0, 1.0), region)
        outer = self._node("冂", jiong_box)
        opening = self._room("⿵", outer, jiong_box)
        if opening is not None:
            h = jiong_box[3] - jiong_box[1]
            jiu_box = (opening[0], max(opening[1], jiong_box[1] + 0.11 * h), opening[2], region[3])
        else:
            jiu_box = mapped((0.16, 0.11, 0.84, 1.00), (0.0, 0.0, 1.0, 1.0), region)
        inner = self._node("久", jiu_box)
        if inner:
            inner_top = max(p.target[3] for p in inner)
            if inner_top < region[3] - 1:
                dy = region[3] - inner_top
                inner = [
                    replace(p, target=(p.target[0], p.target[1] + dy, p.target[2], p.target[3] + dy))
                    for p in inner
                ]
        return (inner + outer) if jiu_idx == 0 else (outer + inner)

    def _barred_frame(self, ch: str, box: Box) -> list[Placed] | None:
        """One frame of a barred row drawn to fill `box`. A face with no ⺆ draws 冂 for it, and one
        with no 𦉫 sets two stems (丨) in 冂. None where the glyphs are excluded or missing."""
        def whole(name: str) -> Placed | None:
            glyph = None if name in self.exclude else self.font.glyph(name)
            return None if glyph is None else Placed(glyph, glyph.box, box, native=self.ink(name), origin=f"glyph {name}")

        # Strokes of the face's own design go before another design's frame.
        own = None if ch in ("⺆", "𦉫") and self._foreign(ch) else whole(ch)
        if own is not None:
            return [own]
        if ch in self.exclude or ch not in ("⺆", "𦉫"):
            return None
        frame = whole("冂")
        if frame is None or ch == "⺆":
            return None if frame is None else [frame]
        h = box[3] - box[1]
        press = min(1.0, (box[2] - box[0]) / (frame.source[2] - frame.source[0]))
        stems = self._inner_stems(INNER_STEMS, self._between(frame, box), box[1] + INNER_STEM_FOOT * h, self._hang_from(frame), press)
        return None if stems is None else [self._clear_hook(frame, stems[1]), *stems]

    def _clear_hook(self, frame: Placed, stem: Placed) -> Placed:
        """`frame` with the hook of its right leg drawn in to stop short of the stem beside it, as in 冊."""
        sx0, sy0, sx1, sy1 = frame.source
        tx0, _, tx1, _ = frame.target
        h = sy1 - sy0
        at = lambda x: sx0 + (x - tx0) * (sx1 - sx0) / (tx1 - tx0)
        legs = ink_across([Placed(frame.part, frame.source, frame.source)], 1, sy0 + LEGS_AT * h)
        if legs is None:
            return frame
        leg, right, inner = legs[1] - self._stroke_width("冂", 0), at(stem.target[2]), at((stem.target[0] + tx0) / 2)
        clear = right + HOOK_CLEAR * (leg - right)

        def in_hook(points: np.ndarray) -> np.ndarray:
            return (points[:, 1] < sy0 + 0.35 * h) & (points[:, 0] < leg) & (points[:, 0] > inner)

        tips = [c.light[in_hook(c.light), 0] for c in frame.part.contours]
        tip = min((float(t.min()) for t in tips if len(t)), default=leg)
        if not tip < clear < leg:
            return frame
        share = (leg - clear) / (leg - tip)

        def draw(points: np.ndarray, light: np.ndarray) -> np.ndarray:
            out = points.copy()
            hook = in_hook(light)
            out[hook, 0] = leg - (leg - points[hook, 0]) * share
            return out

        part = Part([Contour(c.ops, draw(c.light, c.light), draw(c.heavy, c.light), c.width, foreign=c.foreign, scaled=c.scaled,
                             kindred=c.kindred) for c in frame.part.contours])
        return replace(frame, part=part)

    def _stroke_width(self, char: str, axis: int) -> float:
        """How wide the face draws the uprights (`axis` 0) or the bars (1) of the glyph of `char`."""
        glyph = self.font.glyph(char)
        measured = None if glyph is None else glyph.contours[0].width
        return self.font.width(self.ink(char), axis) if measured is None else measured[axis]

    def _hang_from(self, frame: Placed):
        """The height at which a stem at x hangs from the top bar of `frame`: inside the bar, whose top a
        brush draws rising to the right."""
        bar = self._stroke_width("冂", 1) * frame.scale[1]

        def hang(x: float) -> float:
            across = ink_across([frame], 0, x)
            return (frame.target[3] if across is None else across[1]) - 0.6 * bar

        return hang

    @staticmethod
    def _between(frame: Placed, box: Box) -> Box:
        """`box` from the outer edge of one leg of `frame` to that of the other."""
        _, y0, _, y1 = frame.target
        legs = ink_across([frame], 1, y0 + LEGS_AT * (y1 - y0))
        return box if legs is None else (legs[0], box[1], legs[1], box[3])

    def _inner_stems(self, shares: tuple[float, ...], box: Box, foot: float, top, press: float) -> list[Placed] | None:
        """Upright stems (丨) at `shares` of the width of `box`, from `foot` up to `top` (or `top(x)`), as
        heavy as the stems of the face's own 冊 at `press` of its width. None where 丨 is excluded or
        missing."""
        stem = None if "丨" in self.exclude else self.font.glyph("丨")
        if stem is None:
            return None
        # Weighting draws a part at a power of its scale, so the narrowing is what that power brings to 冊's stem.
        kin = "冊" not in self.exclude and self.font.glyph("冊") is not None
        lighter = min(1.0, self._stroke_width("冊", 0) / self._stroke_width("丨", 0)) if kin else 1.0
        powers = getattr(getattr(self.font, "style", None), "part_stems", None)
        half = (stem.box[2] - stem.box[0]) * press * lighter ** (1 / (powers[0] if powers else 1)) / 2
        at = [box[0] + share * (box[2] - box[0]) for share in shares]
        # A bare stem in a box of its own is brought to a freestanding one's width.
        return [Placed(stem, stem.box, (x - half, foot, x + half, top(x) if callable(top) else top), native=self.ink("丨"),
                       origin="glyph 丨", balance_box=self.face) for x in at]

    def _barred_blood(self, region: Box) -> Placed | None:
        """𮕜 (⿱丆皿) shares the short falling stroke of 血. Seat 一 on its tip before
        the stack under 宀 is spaced, so the cover cannot open either joint."""
        if not self.hosted or any(ch in self.exclude for ch in "丆皿一血"):
            return None
        body, bar = self.font.glyph("血"), self.font.glyph("一")
        if body is None or bar is None:
            return None
        l, b, r, t = body.box
        width = r - l
        x0, y0, x1, y1 = bar.box
        if width <= 0 or b >= t or x0 >= x1 or y0 >= y1:
            return None
        # The witness (R+222D) has a bar four fifths as wide as the foot of 皿.
        scale = 0.8 * width / (x1 - x0)
        target = (l + 0.1 * width, t, r - 0.1 * width, t + scale * (y1 - y0))
        tip = ink_across([Placed(body, body.box, body.box)], 1, t - 0.02 * (t - b))
        if tip is None:
            return None
        cross = ink_across([Placed(bar, bar.box, target)], 0, sum(tip) / 2)
        if cross is None:
            return None
        drop = sum(cross) / 2 - t
        target = (target[0], t - drop, target[2], target[3] - drop)
        top = [self._map_contour_to_box(c, mapped(c.box, bar.box, target)) for c in bar.contours]
        part = Part(top + body.contours)
        return self._place(part, region, self.ink("血", part), "一 over 血")

    def _head_tick(self, node: Node, region: Box, at_root: bool, regroup: bool) -> list[Placed] | None:
        """A falling stroke over a frame drawn as the short tick the face gives 舟 (`head_tick`), or None for
        any other node and where the face's 舟 has no cut or is excluded."""
        def is_frame(child: Node) -> bool:
            if isinstance(child, str):
                return child in TICKED_FRAMES or child not in ("罒", "四") and self.sequences.get(child, "").startswith("⿴囗")
            if child[0] in ("⿵", "⿴"):
                return is_frame(child[1])
            if child[0] != OVERLAY or isinstance(child, Noted):
                return False
            pair, barred = _stem_pair(list(child[1:])), _barred_frame_parts(list(child[1:]))
            return pair is not None and pair[1] == "hung" or barred is not None and len(barred[0]) == 1 and barred[0][0] != "凵"

        frame = ticked_frame(node, is_frame) if self.hosted else None
        if frame is None or node[1] in self.exclude or TICK_HOST in self.exclude:
            return None
        # A stack that is a character the face draws (囟) is that character's glyph, with its head as drawn.
        # One that is being drawn from its parts takes the tick.
        named = self.by_sequence.get(key(node)) if key(node) not in self.spelled else None
        if (named is not None and named not in self._expanding and named not in self.exclude
                and self.font.glyph(named) is not None and not self._foreign(named)):
            return self._node_parts(node, region, at_root, regroup)
        tick, host = self._cut_stroke(TICK), self.font.glyph(TICK_HOST)
        if tick is None or host is None:
            return None
        outer = frame
        while isinstance(outer, tuple) and outer[0] in ("⿵", "⿴"):
            outer = outer[1]
        barred = outer[0] == OVERLAY or outer in BARRED_CHARACTERS
        reach = BAR_REACH * (region[2] - region[0]) if barred else 0
        return seat_tick(region, (region[0] + reach, region[2] - reach), lambda box: self._node(frame, box), tick, host.box,
                         self.ink(TICK_HOST), self._stroke_width(TICK_HOST, 1))

    def _stems_between(self, children: list[Node], region: Box) -> list[Placed] | None:
        """Two stems laid over a part whose legs they stand between (`_stem_pair`), which are
        otherwise spread over its full width and land on the legs. None for any other overlay."""
        found = _stem_pair(children)
        if found is None or found[0] in self.exclude:
            return None
        name, way, first = found
        x0, y0, x1, y1 = region
        w, h = x1 - x0, y1 - y0
        if way == "legs":
            # Four in a row, crossed by one bar; the first of 廾's legs sweeps left (㇓).
            bar = None if "一" in self.exclude else self.font.glyph("一")
            if bar is None:
                return None
            press = min(1.0, w / (bar.box[2] - bar.box[0]))
            short = 0 if self._style_name in ("sans", "serif") else h
            outer = self._inner_stems((FOUR_LEGS[0], FOUR_LEGS[3]), region, y0, y1, press)
            inner = self._inner_stems(FOUR_LEGS[1:3], region, y0 + INNER_FOOT * short, y1 - INNER_HEAD * short, press)
            if outer is None or inner is None:
                return None
            row = [outer[0], *inner, outer[1]]
            if name == "廾":
                # A face with no ㇓ has the same stroke as ㇒.
                stroke = next((ch for ch in "㇓㇒" if ch not in self.exclude and self._leaf_glyph(ch) is not None), None)
                if stroke is None:
                    return None
                sweep = self._leaf_glyph(stroke)
                row[0] = Placed(sweep, sweep.box, (x0, y0, row[0].target[2], y1), native=self.ink(stroke), origin=f"glyph {stroke}")
            half, cy = (bar.box[3] - bar.box[1]) / 2, y0 + FOUR_LEGS_BAR * h
            crossing = Placed(bar, bar.box, (x0, cy - half, x1, cy + half), native=self.ink("一"), origin="glyph 一")
            # Written ⿰〢〢 and 一, the bar alone is the other operand.
            own, across = (row, [crossing]) if "一" in children else ([row[0], row[3], crossing], [row[1], row[2]])
            return [*own, *across] if first else [*across, *own]
        if way == "bars":
            at, over, under = BARRED_BODIES[name]
            box = (x0, y0 + under * h, x1, y1 - over * h)
            body = None
            # For flat 𫜹/彐/⺕ (such as the top of 𭵄) or faces lacking native 𫜹, prefer a native flat Han
            # host cut (e.g. 雪, 寻) over katakana コ+一 or a vertically squashed tall glyph.
            own_fn = getattr(self.font, "own", None)
            if (name in ("𫜹", "彐", "⺕") and self.hosted
                    and ((box[2] - box[0]) > 1.35 * (box[3] - box[1]) or (callable(own_fn) and not own_fn(name)))):
                cands = [
                    c for c in (
                        self._host("⿱", 1, name, ["雨"], box, placed=False),
                        self._host("⿱", 0, name, ["兀"], box, placed=False),
                        self._host("⿱", 0, name, ["寸"], box, placed=False),
                    )
                    if c is not None and self._stretch(c[0].pieces[c[1]].box, box) <= STRETCH
                ]
                if cands:
                    best = min(cands, key=lambda c: self._stretch(c[0].pieces[c[1]].box, box))
                    piece = best[0].pieces[best[1]]
                    body = [Placed(piece, piece.box, fitted(piece.box, box), native=self.ink(best[0].char), origin=f"learned {best[0].char}")]
            if body is None:
                body = self._node(name, box)
            if not body:
                return None
            body_box = (
                min(p.target[0] for p in body),
                min(p.target[1] for p in body),
                max(p.target[2] for p in body),
                max(p.target[3] for p in body),
            )
            src_w = body[0].source[2] - body[0].source[0]
            press = min(1.0, (body_box[2] - body_box[0]) / src_w) if src_w > 0 else 1.0
            pierced = self._inner_stems(at, body_box, y0 if under else y0 + INNER_STEM_FOOT * h, y1, press)
            if pierced and not under:
                _fit_barred_stems(body, body_box, pierced, at, close_top=not over, boxed=name in ("口", "𠮛", "吕"))
            return pierced and ([*body, *pierced] if first else [*pierced, *body])
        through = way == "through"
        host = self._barred_frames(["冂", "二"] if through else [name, "一"], (x0, y0, x1, y1 - STEM_RISE * h if through else y1))
        if host is None:
            return None
        frame = (x0 + BAR_REACH * w, y0, x1 - BAR_REACH * w, y1)
        press = min(1.0, (frame[2] - frame[0]) / (host[0].source[2] - host[0].source[0]))
        top = y1 if through else self._hang_from(host[0])
        stems = self._inner_stems(INNER_STEMS, self._between(host[0], frame), y0 + INNER_STEM_FOOT * h, top, press)
        if stems is None:
            return None
        host[0] = self._clear_hook(host[0], stems[1])
        # The bar across ⺆ belongs to 卄, those of 冄 to 冄.
        own, across = (host, stems) if through else (host[:-1], [host[-1], *stems])
        return [*own, *across] if first else [*across, *own]

    def _stand_frame(self, region: Box) -> list[Placed] | None:
        """𠀃 for a face without it: the face's own 且 with its rooms opened into one, or without its inner bars
        where the face draws each stroke apart. None where 且 is excluded or drawn in another way."""
        glyph = None if "且" in self.exclude else self.font.glyph("且")
        if glyph is None or len(glyph.contours) < 2:
            return None
        spans = [np.concatenate([c.light.min(axis=0), c.light.max(axis=0)]) for c in glyph.contours]
        whole = np.concatenate([np.min(spans, axis=0)[:2], np.max(spans, axis=0)[2:]])
        outline = next((c for c, b in zip(glyph.contours, spans) if np.all(np.abs(b - whole) < 1)), None)
        if outline is None:
            return self._stand_strokes(glyph, spans, whole, region)
        rooms = [c for c in glyph.contours if c is not outline]
        light, heavy = np.concatenate([c.light for c in rooms]), np.concatenate([c.heavy for c in rooms])
        # The four corners of all rooms together, by the same points in both weights.
        ways = ([(-1, 1), (1, 1), (1, -1), (-1, -1)] if _signed_area(rooms[0].light) < 0
                else [(-1, -1), (1, -1), (1, 1), (-1, 1)])
        at = [int(np.argmax(light @ np.array(way))) for way in ways]
        room = replace(rooms[0], ops=[("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, light=light[at], heavy=heavy[at])
        part = Part([outline, room])
        return [Placed(part, part.box, region, native=self.ink("且"), origin="glyph 𠀃")]

    def _stand_strokes(self, glyph: Part, spans: list[np.ndarray], whole: np.ndarray, region: Box) -> list[Placed] | None:
        """The frame and the base of a 且 drawn stroke by stroke: the outline that reaches its top and the one
        that spans its width at the foot, with the other bars inside the frame."""
        frame = next((i for i, b in enumerate(spans) if abs(b[3] - whole[3]) < 1), None)
        base = next((i for i, b in enumerate(spans) if i != frame and np.all(np.abs(b[:3] - whole[:3]) < 1)), None)
        if frame is None or base is None:
            return None
        x0, y0, x1, y1 = spans[frame]
        if y0 > spans[base][3] or not all(x0 <= b[0] and b[2] <= x1 and y0 < b[1] and b[3] < y1
                                          for i, b in enumerate(spans) if i not in (frame, base)):
            return None
        part = Part([glyph.contours[frame], glyph.contours[base]])
        return [Placed(part, part.box, region, native=self.ink("且"), origin="glyph 𠀃")]

    def _joined_bars(self, op: str, children: list[Node], region: Box) -> list[Placed] | None:
        """Bare bars that run from leg to leg of the frame round them (`JOINED_BARS`), evenly under its top
        bar, or None for any other enclosure. Each starts and ends in the middle of a leg at its own height,
        so that it meets a slanted leg too."""
        if len(children) != 2 or not all(isinstance(c, str) for c in children):
            return None
        outer, inner = children
        if inner not in JOINED_BARS.get((op, outer), "") or self.exclude & {outer, inner, "一"}:
            return None
        bar = self.font.glyph("一")
        frame = self._raised_grass(region) if outer == "艹" else self._node(outer, region)
        if bar is None or not frame:
            return None
        if op == "⿹" and len(frame) == 1:
            # Each half of 羽 stands as high as its cell, its open side clear of the half before it.
            half = region[2] - region[0] < 0.75 * (self.face[2] - self.face[0])
            frame[0].target = (region[0] + (OPEN_SIDE * self._stroke_width("冂", 0) if half else 0), *region[1:])
        x0, y0 = min(p.target[0] for p in frame), min(p.target[1] for p in frame)
        x1, y1 = max(p.target[2] for p in frame), max(p.target[3] for p in frame)
        thick = self._stroke_width("冂", 1)
        leg = self._stroke_width("冂", 0) * min(1.0, (x1 - x0) / (region[2] - region[0]))
        count, foot = BAR_COUNTS[inner], y0 + thick / 2 if op == "⿴" else y0
        head = y1 - GRASS_HEADS * (y1 - y0) if outer == "艹" else y1 - thick / 2
        bx0, by0, bx1, by1 = bar.box
        # As thin beside a 一 as the bars the face draws in 目, and thinner in a low frame.
        lone = self._stroke_width("一", 1)
        inside = lone if "目" in self.exclude or self.font.glyph("目") is None else min(lone, self._stroke_width("目", 1))
        thin = min(inside, BAR_PITCH * (head - foot) / (count + 1)) / lone
        flat = self.font.style.name in TRIANGLE_ENDS
        contours = []
        for k in range(1, count + 1):
            cy = head + (foot - head) * k / (count + 1)
            legs = ink_across(frame, 1, cy)
            if legs is None:
                return None
            start, end = x0 if op == "⿹" else legs[0] + leg / 2, legs[1] - leg / 2
            if end <= start or thin <= 0:
                return None
            sx = (end - start) / max(bx1 - bx0, 1)
            scale = np.array([sx, thin])

            def move(points: np.ndarray) -> np.ndarray:
                out, middle = points.astype(float), (by0 + by1) / 2
                if flat:
                    # The top of the bar left of its triangle.
                    plain = float(out[out[:, 0] < (bx0 + bx1) / 2, 1].max())
                    out[:, 1], middle = np.minimum(out[:, 1], plain), (by0 + plain) / 2
                return (out - np.array([bx0, middle])) * scale + np.array([start, cy])

            contours += [Contour(c.ops, move(c.light), move(c.heavy),
                                 None if c.width is None else (c.width[0] * scale[0], c.width[1] * scale[1]),
                                 foreign=c.foreign, scaled=(c.scaled[0] * scale[0], c.scaled[1] * scale[1]),
                                 kindred=c.kindred) for c in bar.contours]
        bars = Part(contours)
        return [*frame, Placed(bars, bars.box, bars.box, native=self.ink("一"), origin="glyph 一", fixed=True)]

    def _apart(self, node: tuple, region: Box) -> list[Placed]:
        """`node` laid out from its parts, never as one piece out of a character that holds it whole."""
        spelled = self.spelled
        self.spelled = spelled | {key(node)}
        try:
            return self._node(node, region)
        finally:
            self.spelled = spelled

    def _barred_stand(self, op: str, children: list[Node], region: Box, at_root: bool) -> list[Placed] | None:
        """The body of 具 and 眞 in a stack: 三 in 冂 with a 一 right under it, whose legs stand on that bar. The
        frame is the face's 𠀃 without the ends of its base, which has no hook and leaves the bar its reach on
        both sides. None for any other node, or where the face has no such frame."""
        if op not in ("⿱", "⿳") or self.exclude & {"冂", "三", "一", "𠀃"}:
            return None
        at = _barred_body(children)
        bar = None if at is None else self.font.glyph("一")
        if bar is None:
            return None
        # A face without 𠀃 or 且 has no such frame, and one beside it (且) could be taken for it.
        if (self.font.glyph("𠀃") is None and not self._stand_frame(region)
                or any("𠀃" in key(child) for child in children)):
            return None
        stand = ("⿴", "𠀃", "三")
        kept = [*children[:at], stand, *children[at + 2:]]
        # In a stack too the frame and its bars are drawn from their parts, never as one borrowed piece.
        spelled = self.spelled
        self.spelled = spelled | {key(stand)}
        try:
            parts = (self._node(stand, region) if len(kept) == 1
                     else self._node(("⿱" if len(kept) == 2 else "⿳", *kept), region, at_root))
        finally:
            self.spelled = spelled
        found = next((i for i, (a, b) in enumerate(zip(parts, parts[1:]))
                      if a.origin == "glyph 𠀃" and b.origin == "glyph 一"), None)
        if found is None:
            return None
        frame = parts[found]
        box = frame.part.box
        x0, y0, x1, y1 = box
        low = y0 + 0.25 * (y1 - y0)
        legs = ink_across([Placed(frame.part, box, box)], 1, low)
        if legs is None:
            return None
        # The base is the widest part of the frame; its top is that of its ends, outside the legs.
        points = np.concatenate([c.light for c in frame.part.contours])
        ends = points[(points[:, 1] < low) & ((points[:, 0] < legs[0] - 1) | (points[:, 0] > legs[1] + 1))]
        if not len(ends) or not ends[:, 1].max() > y0:
            return None
        top = float(ends[:, 1].max())
        end = y0 + 0.35 * (top - y0)

        # The base outside the legs is what the 一 draws, and the legs end inside it.
        # The room between the legs reaches down to the same height.
        def draw(points: np.ndarray, light: np.ndarray) -> np.ndarray:
            out = points.astype(float)
            foot = light[:, 1] <= low
            out[foot, 0] = np.clip(out[foot, 0], *legs)
            out[:, 1] = np.maximum(out[:, 1], end)
            if light[:, 0].min() > legs[0] + 1:
                out[foot, 1] = end
            return out

        # A base drawn as a stroke of its own is left to the 一, and the legs reach into it already.
        standing = [c for c in frame.part.contours if c.light[:, 1].max() > low]
        part = Part([replace(c, light=draw(c.light, c.light), heavy=draw(c.heavy, c.light)) for c in standing]
                    if len(standing) == len(frame.part.contours) else standing)
        # The box stays that of the whole frame, by which the legs are placed.
        legs_only = Placed(part, part.box, mapped(part.box, box, frame.target), native=self.ink("冂"), origin="glyph 冂")
        foot = Placed(bar, bar.box, mapped((x0, y0, x1, top), box, frame.target), native=self.ink("一"), origin="glyph 一")
        return [*parts[:found], legs_only, parts[found + 1], foot, *parts[found + 2:]]

    def _raised_grass(self, region: Box) -> list[Placed] | None:
        """艹 with its bar raised to leave room between its stems, or None where the face draws none. A face
        that writes 艹 as two crosses lends its 卄, which has one bar."""
        for written in ("艹", "卄"):
            glyph = None if written in self.exclude else self.font.glyph(written)
            if glyph is None:
                continue
            x0, y0, x1, y1 = glyph.box
            across = ink_across([Placed(glyph, glyph.box, glyph.box)], 0, (x0 + x1) / 2)
            if across is not None:
                break
        else:
            return None
        # What lies in the bar moves with it; the stems over and under it are drawn in and out.
        (low, high), h = across, y1 - y0
        half, middle = (high - low) / 2, y1 - GRASS_HEADS * h
        over, under = (y1 - middle - half) / max(y1 - high, 1), (middle - half - y0) / max(low - y0, 1)

        def move(points: np.ndarray) -> np.ndarray:
            out, y = points.astype(float), points[:, 1]
            out[:, 1] = np.where(y >= high, middle + half + (y - high) * over,
                                 np.where(y <= low, middle - half - (low - y) * under, middle + y - (low + high) / 2))
            return out

        part = Part([replace(c, light=move(c.light), heavy=move(c.heavy)) for c in glyph.contours])
        return [Placed(part, part.box, region, native=self.ink(written), origin="glyph 艹")]

    def _touching_inner(self, op: str, children: list[Node], region: Box, at_root: bool) -> list[Placed] | None:
        """An enclosure whose inner part starts on the frame (`TOUCHING`) or, at the foot of what 冂 holds, is
        a 丅 whose bar runs from leg to leg (鬲), laid out as any other and then drawn out to the middle of
        the leg it meets; None for any other node."""
        if len(children) != 2:
            return None
        outer, inner = children
        crossed = op == "⿵" and (outer == "冈" and inner == "丅" or outer == "冂" and isinstance(inner, tuple)
                                 and not isinstance(inner, Noted) and inner[0] == "⿱" and inner[-1] == "丅")
        if crossed and ("丅" in self.exclude or self.font.glyph("丅") is None):
            return None
        spelled = (op, outer, inner)
        if spelled in self._touched or not crossed and spelled not in TOUCHING:
            return None
        self._touched.add(spelled)
        try:
            parts = self._node(spelled, region, at_root)
        finally:
            self._touched.discard(spelled)
        # A コ drawn from its strokes is two pieces, which stay together.
        last, frame = parts[-1], parts[:1] if crossed or inner == "コ" else parts[:-1]
        if not frame:
            return parts
        width = max(p.target[2] for p in frame) - min(p.target[0] for p in frame)
        leg = self._stroke_width("冂", 0) * min(1.0, width / (region[2] - region[0]))
        if inner == "月":
            self._seat_moon(frame, last, leg)
            return parts
        x0, y0, x1, y1 = last.target
        legs = ink_across(frame, 1, (y0 + y1) / 2 if inner == "コ" else y1 - self._stroke_width("冂", 1) / 2)
        if legs is not None and inner == "コ":
            held = parts[1:]
            box = (min(p.target[0] for p in held), min(p.target[1] for p in held),
                   max(p.target[2] for p in held), max(p.target[3] for p in held))
            # It stands at the middle of the stem, no taller than the コ of 巨.
            middle, half = (box[1] + box[3]) / 2, min(box[3] - box[1], HELD_KO * (region[3] - region[1])) / 2
            into = (min(box[0], legs[0] + leg / 2), middle - half, box[2], middle + half)
            for p in held:
                p.target = mapped(p.target, box, into)
        elif legs is not None:
            last.target = (min(x0, legs[0] + leg / 2), y0, max(x1, legs[1] - leg / 2) if crossed else x1, y1)
        return parts

    def _seat_moon(self, frame: list[Placed], moon: Placed, leg: float) -> None:
        """月 under 𠂇: as low as the ⺝ of 有, its swept leg beginning beside the sweep of 𠂇."""
        x0, y0 = min(p.target[0] for p in frame), min(p.target[1] for p in frame)
        x1, y1 = max(p.target[2] for p in frame), max(p.target[3] for p in frame)
        left, low, right, high = moon.target
        top, side = y1 - MOON_TOP * (y1 - y0), x0 + MOON_RIGHT * (x1 - x0)
        sweep, own = ink_across(frame, 1, top), ink_across([moon], 1, high - 0.2 * (high - low))
        if sweep is None or own is None or top <= low:
            return
        # Where its leg begins, as a share of its width.
        start = (own[0] - left) / (right - left)
        begin = sweep[1] + 0.4 * leg
        if start < 0.6 and begin < side - 2 * leg:
            moon.target = ((begin - start * side) / (1 - start), low, side, top)

    def _held_frame(self, region: Box) -> list[Placed] | None:
        """𠕁 for a face without it: two stems hung in a frame whose one bar ends at the legs, which fill
        `region`."""
        frames, bars = BARRED_CHARACTERS[BAR_HELD]
        out = BAR_REACH / (1 - 2 * BAR_REACH) * (region[2] - region[0])
        return self._barred_frames([], (region[0] - out, region[1], region[2] + out, region[3]), (frames, bars, False, BAR_HELD))

    def _barred_frames(self, children: list[Node], region: Box, found: tuple | None = None) -> list[Placed] | None:
        """Frames open to one side, crossed by horizontal bars (⿻⿰冂冂𠄠, the left of 𠛹): the frames
        stand level in equal cells, and each bar runs through every leg and past the outer two, as in
        册 and 冄. A character that is such frames and bars already takes the new bars among its own
        (⿻册一). None for any other overlay."""
        found = found or _barred_frame_parts(children)
        if found is None:
            return None
        names, count, bars_first, whole = found
        if "一" in self.exclude or whole in self.exclude:
            return None
        bar = self.font.glyph("一")
        if bar is None:
            return None
        x0, y0, x1, y1 = region
        w, h, n = x1 - x0, y1 - y0, len(names)
        cell = w * (1 - 2 * BAR_REACH) / (n + FRAME_GAP * (n - 1))
        frames = []
        for i, ch in enumerate(names):
            at = x0 + BAR_REACH * w + i * cell * (1 + FRAME_GAP)
            drawn = self._barred_frame(ch, (at, y0, at + cell, y1))
            if drawn is None:
                return None
            frames += drawn
        bx0, by0, bx1, by1 = bar.box
        sx = w / max(bx1 - bx0, 1)
        # A held bar runs from the middle of one outer leg to the middle of the other.
        leg = None if "丨" in self.exclude else self.font.glyph("丨")
        leg_width = 0 if leg is None else (leg.box[2] - leg.box[0]) * min(1.0, sx)
        inset, right = BAR_REACH * w + leg_width * HELD_INSET, BAR_REACH * w + leg_width * HELD_INSET_RIGHT
        contours = []
        for k, share in enumerate((BAR_HEIGHTS_OPEN_ABOVE if names[0] == "凵" else BAR_HEIGHTS)[count]):
            held = whole == BAR_HELD and k == 0
            start = x0 + inset if held else x0
            scale = np.array([(w - inset - right) / max(bx1 - bx0, 1) if held else sx, min(1.0, math.sqrt(sx))])
            shift = np.array([start, y0 + share * h]) - np.array([bx0, (by0 + by1) / 2]) * scale
            contours += [Contour(c.ops, c.light * scale + shift, c.heavy * scale + shift,
                                 None if c.width is None else (c.width[0] * scale[0], c.width[1] * scale[1]),
                                 foreign=c.foreign, scaled=(c.scaled[0] * scale[0], c.scaled[1] * scale[1]),
                                 kindred=c.kindred) for c in bar.contours]
        bars = Part(contours)
        # Bars in a narrow box keep their length, which reaches both legs.
        crossing = Placed(bars, bars.box, bars.box, native=self.ink("一"), origin="glyph 一",
                          balance_box=(bx0, bars.box[1], bx1, bars.box[3]))
        return [crossing, *frames] if bars_first else [*frames, crossing]

    def _stem_seated(self, children: list[Node], region: Box) -> Node | None:
        """A side-by-side pair drawn across a part with one stem down its middle (⿻丅⿰ab), spelled
        as its halves seated either side of the stem: under a T's bar (⿸⿹丅ab), over a ⊥'s
        (⿺⿽丄ab), or beside a bare stem (⿲a丨b), so that both spellings are drawn alike. None for
        any other overlay."""
        if len(children) != 2:
            return None
        for i in (0, 1):
            stem, pair = children[i], children[1 - i]
            if not isinstance(pair, tuple) or pair[0] != "⿰" or len(pair) != 3 or isinstance(pair, Noted):
                continue
            found = self._stem_rooms(stem, region)
            shape = found[0] if found is not None else None
            if shape == "T":
                return ("⿸", ("⿹", stem, pair[1]), pair[2])
            if shape == "⊥":
                return ("⿺", ("⿽", stem, pair[1]), pair[2])
            if shape == "|":
                return ("⿲", pair[1], stem, pair[2])
        return None

    def _stem_rooms(self, stem: Node, region: Box) -> tuple[str, list[Placed], tuple[Box, Box] | None] | None:
        """How the space beside a part's middle stem opens, the part drawn in `region`, and the room
        left and right of the stem: "T" below a bar the stem hangs from, "⊥" above one it stands on,
        "|" all along a bare stem (no rooms). None where the stem is closed in, off centre or absent.
        A cross (十) opens both ways and takes the larger side."""
        outer = self._node(stem, region)
        if not outer:
            return None
        ink = _ink_box(outer)
        width, height = ink[2] - ink[0], ink[3] - ink[1]
        mid, reach = (ink[0] + ink[2]) / 2, STEM_REACH * (region[2] - region[0])
        if width <= STEM_ASPECT * height:
            return ("|", outer, None) if abs(mid - (region[0] + region[2]) / 2) <= reach else None
        left, right = (region[0], region[1], mid, region[3]), (mid, region[1], region[2], region[3])
        least = CELL_ROOM * _area(region)
        best = None
        for shape, ops in (("T", ("⿹", "⿸")), ("⊥", ("⿽", "⿺"))):
            rooms = (self._ink_room(ops[0], outer, left), self._ink_room(ops[1], outer, right))
            if any(r is None or _area(r) < least or r[3] - r[1] < STEM_ROOM * height for r in rooms):
                continue
            # Each room runs from the stem out past the part's own edge on its side.
            if rooms[0][2] < mid - reach or rooms[1][0] > mid + reach or rooms[0][0] > ink[0] + reach or rooms[1][2] < ink[2] - reach:
                continue
            size = sum(_area(r) for r in rooms)
            if best is None or size > best[0]:
                best = (size, shape, rooms)
        return None if best is None else (best[1], outer, best[2])

    def _shared_rooms(self, node: Node, region: Box) -> list[Placed] | None:
        """A run of distinct corners over one frame (⿸⿹丅ab, ⿹⿸牛口口): the frame's glyph, and each
        operand drawn into its own corner of it, every corner measured on the bare frame so that a
        part already placed opens no room for the next. A part written twice stands level where its
        rooms share a band. None for any other node, or where a corner finds no room."""
        run = None if self._shared_off else _enclosure_run(node)
        if run is None:
            return None
        base, slots = run
        ops = [op for op, _ in slots]
        if len(set(ops)) != len(ops) or not all(op in CORNERS for op in ops):
            return None
        if not isinstance(base, str) or base in self.exclude:
            return None
        if slots[0][0] == "⿽" and self._lower_right_frame("⿽", base, region) is not None:
            # 弋 and 戈 under ⿹⿽ take the frame designed from 𢦏, whose lowered crossbar the bare
            # glyph lacks.
            return None
        glyph = self.font.glyph(base)
        if glyph is None:
            return None
        frame = self._place(glyph, region, self.ink(base), f"glyph {base}")
        self._shared_frames.add(id(frame))
        rooms = []
        for op in ops:
            # Corners on a common side (⿸ and ⿹ under one bar) each keep to their quadrant.
            adjacent = any(other != op and set(ENCLOSE[op]) & set(ENCLOSE[other]) for other in ops)
            room = self._ink_room(op, [frame], frame.target, 80, "quadrant" if adjacent else "side")
            if room is None or any(room[0] < b[2] and room[2] > b[0] and room[1] < b[3] and room[3] > b[1] for b in rooms):
                return None
            rooms.append(room)
        rooms = [_shrunk(room, OPENING_SHARE) for room in rooms]
        if len(slots) == 2 and key(slots[0][1]) == key(slots[1][1]):
            low, high = max(r[1] for r in rooms), min(r[3] for r in rooms)
            if high - low >= 0.75 * min(r[3] - r[1] for r in rooms):
                rooms = [(r[0], low, r[2], high) for r in rooms]
        out = [frame]
        for (_, child), room in zip(slots, rooms):
            out.extend(self._node(child, room))
        return out

    def _ink_room(self, op: str, outer: list[Placed], region: Box, size: int = 48, corner: str | None = None) -> Box | None:
        """The largest empty box inside `region` that the placed part closes on the sides `op`
        closes, `ROOM_MARGIN` stroke widths clear of its ink. On an open side the box stops at the
        part's own ink, so a part sits between arms (凵, 門) and not over their tips. A `corner`
        room lies on its own side of the frame's middle, and with "quadrant" in its own half
        across too, at least `CORNER_SIDE` of the raster each way."""
        rings = [ring for p in outer for ring in _rings(p.part.contours, p.contours())]
        ink = fill(rings, size, region)
        rows, cols = np.nonzero(ink)
        if not len(rows):
            return None
        margin = max(1, round(ROOM_MARGIN * self.font.stem[0][0] / ((region[2] - region[0]) / size)))
        blocked = ink.copy()
        for _ in range(margin):
            step = blocked.copy()
            step[1:] |= blocked[:-1]
            step[:-1] |= blocked[1:]
            step[:, 1:] |= blocked[:, :-1]
            step[:, :-1] |= blocked[:, 1:]
            blocked = step
        pre = np.zeros((size + 1, size + 1), int)
        pre[1:, 1:] = ink.astype(int).cumsum(0).cumsum(1)

        def inked(r0: int, r1: int, c0: int, c1: int) -> int:
            if r1 <= r0 or c1 <= c0:
                return 0
            return int(pre[r1, c1] - pre[r0, c1] - pre[r1, c0] + pre[r0, c0])

        sides = ENCLOSE[op]
        first_row, last_row = (0 if "T" in sides else int(rows.min())), (size if "B" in sides else int(rows.max()) + 1)
        first_col, last_col = (0 if "L" in sides else int(cols.min())), (size if "R" in sides else int(cols.max()) + 1)
        best = best_open = None
        heights = np.zeros(size, int)
        for row in range(first_row, last_row):
            heights = np.where(blocked[row], 0, heights + 1)
            stack: list[int] = []
            for col in range(first_col, last_col + 1):
                h = heights[col] if col < last_col else 0
                while stack and heights[stack[-1]] >= h:
                    top = stack.pop()
                    height, left = int(heights[top]), (stack[-1] + 1 if stack else first_col)
                    width = col - left
                    if not height or not width:
                        continue
                    r0, r1, c0, c1 = row - height + 1, row + 1, left, col
                    if corner:
                        if min(width, height) < size * CORNER_SIDE:
                            continue
                        if (c0 + c1 <= size) if "L" in sides else (c0 + c1 >= size):
                            continue
                        if corner == "quadrant" and ((r0 + r1 <= size) if "T" in sides else (r0 + r1 >= size)):
                            continue
                    closed = {"L": inked(r0, r1, 0, c0), "R": inked(r0, r1, c1, size),
                              "T": inked(0, r0, c0, c1), "B": inked(r1, size, c0, c1)}
                    if all(closed[side] > 0 for side in sides):
                        area = height * width
                        if best is None or area > best[0]:
                            best = (area, r0, r1, c0, c1)
                        # A lower-right enclosure (⿽) opens above and to the left: prefer a room
                        # whose open sides have no enclosing ink (above 弋/戈's bar, not under it).
                        if op == "⿽" and not closed["T"] and not closed["L"] and (best_open is None or area > best_open[0]):
                            best_open = (area, r0, r1, c0, c1)
                stack.append(col)
        if best_open is not None:
            best = best_open
        if best is None:
            return None
        _, r0, r1, c0, c1 = best
        w, h = (region[2] - region[0]) / size, (region[3] - region[1]) / size
        return (region[0] + c0 * w, region[3] - r1 * h, region[0] + c1 * w, region[3] - r0 * h)

    def _overlays(self, index: int | None, operand: str | None) -> list[tuple[str, Host, list[str]]]:
        """Two-operand overlays the font draws, cut into their operands: with `operand` at `index`,
        or any when `index` is None (the first `OVERLAY_ANY` found, cached)."""
        self._reference_context()
        hosts, _ = self._index
        if index is None:
            keys = [k for k in hosts if k[0] == slot(OVERLAY, 0)]
            found = self._memo(self._any_overlays, None, lambda: [r for k in keys for r in self._overlays(0, k[1])][:OVERLAY_ANY])
            return [r for r in found if r[0] not in self.exclude]
        def collect(entries: list) -> list[tuple[str, Host, list[str]]]:
            out = []
            for char, tree, path, i in entries[:OVERLAY_HOSTS]:
                if char in self.exclude:
                    continue
                node = tree
                for step in path:
                    node = node[1 + step]
                if not isinstance(node, tuple) or node[0] != OVERLAY or len(node) != 3:
                    continue
                host = self._host_node(char, tree, path)
                if host is not None:
                    out.append((char, host, [key(n) for n in node[1:]]))
                if len(out) >= OVERLAY_HOSTS:
                    break
            return out

        found = collect(hosts.get((slot(OVERLAY, index), operand), []))
        if not found and isinstance(operand, str):
            base = _variant_base(operand)
            if base is not None:
                found = collect(hosts.get((slot(OVERLAY, index), base), []))
        return found

    _SIBLING_GROUPS = (
        ("巳", "己", "已", "㔾"),
        ("夂", "夊", "&VR-5902-02;", "攵", "文", "&VR-5902-06;", "攴"),
    )

    _SIBLING_RADICAL_TWINS = {
        "糹": "糸",
        "糸": "糹",
        "訁": "言",
        "釒": "金",
        "飠": "食",
        "⺮": "竹",
        "⺼": "月",
        "⺾": "艹",
        "⻌": "辶",
        "⻍": "辶",
        "⻎": "辶",
        "⻖": "阝",
    }

    @staticmethod
    def _is_sui_hook(c: Contour, box: Box) -> bool:
        gx0, gy0, gx1, gy1 = box
        gw, gh = max(gx1 - gx0, 1.0), max(gy1 - gy0, 1.0)
        return (
            c.box[2] < gx0 + 0.35 * gw
            and c.box[1] > gy0 + 0.50 * gh
            and (c.box[2] - c.box[0]) < 0.30 * gw
            and (c.box[3] - c.box[1]) < 0.35 * gh
        )

    @staticmethod
    def _is_lin_hook(c: Contour, box: Box) -> bool:
        gx0, gy0, gx1, gy1 = box
        gw, gh = max(gx1 - gx0, 1.0), max(gy1 - gy0, 1.0)
        return (
            c.box[2] < gx0 + 0.42 * gw
            and c.box[1] > gy0 + 0.50 * gh
            and c.box[3] < gy0 + 0.88 * gh
            and (c.box[2] - c.box[0]) < 0.25 * gw
            and (c.box[3] - c.box[1]) < 0.25 * gh
        )

    @classmethod
    def _lin_unhooked(cls, part: Part) -> Part:
        """Strip Noto Serif JP's hooked-文 contour from 吝 when explicit hookless ⿱文口 is requested."""
        if len(part.contours) != 8:
            return part
        kept = [c for c in part.contours if not cls._is_lin_hook(c, part.box)]
        return Part(contours=kept) if len(kept) == 7 else part

    @classmethod
    def _lin_hook_contour(cls, part: Part | None) -> Contour | None:
        if part is None or len(part.contours) != 8:
            return None
        hooks = [c for c in part.contours if cls._is_lin_hook(c, part.box)]
        return hooks[0] if len(hooks) == 1 else None

    @staticmethod
    def _sans_hooked_na(na: Contour, reach: float) -> list[Contour]:
        """A Sans ㇏ whose head turns down-left into a tick `reach` long. The tick continues the
        stroke's own end cap, so it takes the stroke's weight and winding in each master."""
        count = len(na.light)
        mid = [na.light[i] + na.light[(i + 1) % count] for i in range(count)]
        first = max(range(count), key=lambda i: mid[i][1] - mid[i][0])
        right, left = first, (first + 1) % count
        if na.light[right][0] < na.light[left][0]:
            right, left = left, right
        beside = (2 * left - right) % count if abs(left - right) == 1 else (left - 1 if left else 1)
        slant = np.array([-0.77, -0.64])
        across = np.array([0.64, -0.77])

        def _turn(pts: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
            head, corner = pts[right], pts[left]
            edge = pts[beside] - corner
            det = slant[1] * edge[0] - slant[0] * edge[1]
            out = pts.copy()
            along = 0.0
            if abs(det) > 1e-6:
                gap = corner - head
                along = (gap[1] * edge[0] - gap[0] * edge[1]) / det
                down = (slant[0] * gap[1] - slant[1] * gap[0]) / det
                if along > 0 and 0 <= down <= 1:
                    out[left] = head + slant * along
            weight = 0.9 * float(np.hypot(*(corner - head)))
            tip = head + slant * (max(along, weight) + reach)
            quad = np.array([head, out[left] + across * weight, tip + across * weight, tip])
            return out, quad

        light, tick_light = _turn(na.light)
        heavy, tick_heavy = _turn(na.heavy)

        def _area(pts: np.ndarray) -> float:
            return float(np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - pts[:, 1] * np.roll(pts[:, 0], -1)))

        if _area(light) * _area(tick_light) < 0:
            tick_light, tick_heavy = tick_light[::-1].copy(), tick_heavy[::-1].copy()
        ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
        return [replace(na, light=light, heavy=heavy), Contour(ops=ops, light=tick_light, heavy=tick_heavy)]

    @classmethod
    def _sui_unhooked(cls, part: Part) -> Part:
        """Strip Noto Serif JP's upper-left calligraphic hook contour from 夊 (5 contours -> 4)
        so plain 夊 draws hookless while &VR-5902-02; preserves the hooked form."""
        if len(part.contours) != 5:
            return part
        kept = [c for c in part.contours if not cls._is_sui_hook(c, part.box)]
        return Part(contours=kept) if len(kept) == 4 else part

    @classmethod
    def _sui_hook_contour(cls, part: Part | None) -> Contour | None:
        if part is None or len(part.contours) != 5:
            return None
        hooks = [c for c in part.contours if cls._is_sui_hook(c, part.box)]
        return hooks[0] if len(hooks) == 1 else None

    @staticmethod
    def _map_contour_to_box(c: Contour, target: Box) -> Contour:
        sx0, sy0, sx1, sy1 = c.box
        tx0, ty0, tx1, ty1 = target
        sw, sh = max(sx1 - sx0, 1.0), max(sy1 - sy0, 1.0)
        tw, th = tx1 - tx0, ty1 - ty0

        def _xf(pts: np.ndarray) -> np.ndarray:
            out = pts.copy()
            out[:, 0] = tx0 + (out[:, 0] - sx0) * tw / sw
            out[:, 1] = ty0 + (out[:, 1] - sy0) * th / sh
            return out

        return Contour(
            ops=c.ops,
            light=_xf(c.light),
            heavy=_xf(c.heavy),
            width=c.width,
            foreign=c.foreign,
            scaled=c.scaled,
            kindred=c.kindred,
        )

    @staticmethod
    def _underside(part: Part | None, master: str, x0: float, x1: float) -> float:
        """The lowest ink of one master of `part` between `x0` and `x1`; infinite where it has none."""
        low = float("inf")
        for c in part.contours if part is not None else ():
            pts = getattr(c, master)
            for (ax, ay), (bx, by) in zip(pts, np.roll(pts, -1, axis=0)):
                start, end = max(x0, min(ax, bx)), min(x1, max(ax, bx))
                if start > end:
                    continue
                if ax == bx:
                    low = min(low, ay, by)
                else:
                    low = min(low, *(ay + (by - ay) * (x - ax) / (bx - ax) for x in (start, end)))
        return float(low)

    def _zhi_to_sui(self, zhi_part: Part, hooked: bool, above: Part | None = None) -> Part | None:
        """Redraw 夊 (hookless or hooked) directly from a host's native 夂 cut by extending
        its right-falling ㇏ stroke smoothly up-left across the ㇇ horizontal bar while preserving
        the host's native width, foot position, and horizontal stroke thickness. The head stops
        short of `above`, the host's own cut over the slot."""
        if len(zhi_part.contours) < 3:
            return None
        gx0, gy0, gx1, gy1 = zhi_part.box
        gw, gh = max(gx1 - gx0, 1.0), max(gy1 - gy0, 1.0)
        bar_candidates = [
            i for i, c in enumerate(zhi_part.contours)
            if (c.box[2] - c.box[0]) > 0.25 * gw
            and (c.box[3] - c.box[1]) < 0.35 * gh
            and c.box[1] > gy0 + 0.45 * gh
        ]
        if not bar_candidates:
            return None
        bar_i = min(bar_candidates, key=lambda i: zhi_part.contours[i].box[3] - zhi_part.contours[i].box[1])
        na_candidates = [
            i for i, c in enumerate(zhi_part.contours)
            if i != bar_i and c.box[1] < gy0 + 0.35 * gh
        ]
        if not na_candidates:
            return None
        na_i = max(na_candidates, key=lambda i: zhi_part.contours[i].box[2])
        na = zhi_part.contours[na_i]
        nx0, ny0, nx1, ny1 = na.box
        bar_y1 = zhi_part.contours[bar_i].box[3]
        rise = 0.08 if hooked and self._style_name == "sans" else 0.14
        target_ny1 = min(gy1 - 0.02 * gh, max(ny1, bar_y1 + rise * gh))
        dy = target_ny1 - ny1
        if dy <= 1.0:
            return None
        dx = -dy * (nx1 - nx0) / max(ny1 - ny0, 1.0) * 0.75
        if hooked and self._style_name == "sans":
            # The tick needs room between the head of ㇏ and the slot's left edge.
            dx = min(0.0, max(dx, gx0 + 0.17 * gw - nx0))
        # Under a low foot the head keeps its reach to the left, where it crosses ㇒, and gives up
        # height, each master as much as its own weight needs.
        crested = hooked and self._style_name == "serif"
        start, end = nx0 + dx - (0.13 * gw if crested else 0.0), nx0 + dx + 0.08 * gw

        def _rise_of(master: str) -> float:
            room = self._underside(above, master, start, end) - float(getattr(na, master)[:, 1].max())
            return min(dy, max(-0.35 * dy, room - (0.09 if crested else 0.02) * gh))

        up_light, up_heavy = _rise_of("light"), _rise_of("heavy")

        def _extend(pts: np.ndarray, lift: float) -> np.ndarray:
            out = pts.copy()
            t = np.clip((out[:, 1] - ny0) / max(ny1 - ny0, 1.0), 0.0, 1.0)
            out[:, 0] = out[:, 0] + t * dx
            out[:, 1] = out[:, 1] + t * lift
            return out

        new_contours = list(zhi_part.contours)
        new_contours[na_i] = Contour(
            ops=na.ops,
            light=_extend(na.light, up_light),
            heavy=_extend(na.heavy, up_heavy),
            width=na.width,
            foreign=na.foreign,
            scaled=na.scaled,
            kindred=na.kindred,
        )
        if hooked:
            new_nx0 = nx0 + dx
            if self._style_name == "serif":
                hook = self._sui_hook_contour(None if "夊" in self.exclude else self._leaf_glyph("夊"))
                if hook is None:
                    return None
                hook_w = 0.20 * gw
                hook_h = 0.24 * gh
                tx0 = max(gx0, new_nx0 - 0.13 * gw)

                def _seated(lift: float) -> Contour:
                    ty1 = min(gy1, ny1 + lift + 0.07 * gh)
                    return self._map_contour_to_box(hook, (tx0, ty1 - hook_h, tx0 + hook_w, ty1))

                new_contours.append(replace(_seated(up_light), heavy=_seated(up_heavy).heavy))
            elif self._style_name == "sans":
                new_contours[na_i:na_i + 1] = self._sans_hooked_na(new_contours[na_i], 0.09 * gw)
        return Part(contours=new_contours)

    def _sui_hooked_sans(self, sui_part: Part) -> Part:
        """夊 with the head of its ㇏ turned into a tick, for &VR-5902-02; in Sans."""
        if len(sui_part.contours) < 4:
            return sui_part
        contours = list(sui_part.contours)
        na_i = max(range(len(contours)), key=lambda i: contours[i].box[2])
        contours[na_i:na_i + 1] = self._sans_hooked_na(contours[na_i], 0.09 * (sui_part.box[2] - sui_part.box[0]))
        return Part(contours=contours)

    def _wen_hooked(self, wen_part: Part) -> Part | None:
        """文 with a hooked ㇏ for &VR-5902-06;, seated as Noto Serif JP's 吝 seats it: ㇏ starts
        just under 一 and the hook never rises past the bar. None when no permitted character lends the hook."""
        if self._style_name not in ("sans", "serif") or len(wen_part.contours) < 4:
            return wen_part
        gx0, gy0, gx1, gy1 = wen_part.box
        gw, gh = max(gx1 - gx0, 1.0), max(gy1 - gy0, 1.0)
        contours = list(wen_part.contours)
        bars = [c for c in contours if c.box[1] > gy0 + 0.50 * gh]
        if not bars:
            return wen_part
        bar = max(bars, key=lambda c: c.box[2] - c.box[0])
        na_i = max(range(len(contours)), key=lambda i: (contours[i].box[2], -contours[i].box[1]))
        na = contours[na_i]
        gap = (0.045 if self._style_name == "serif" else 0.035) * gh

        def _lowered(pts: np.ndarray, bar_pts: np.ndarray) -> np.ndarray:
            foot, head = float(pts[:, 1].min()), float(pts[:, 1].max())
            scale = (float(bar_pts[:, 1].min()) - gap - foot) / max(head - foot, 1.0)
            out = pts.copy()
            out[:, 1] = foot + (out[:, 1] - foot) * min(scale, 1.0)
            return out

        na = replace(na, light=_lowered(na.light, bar.light), heavy=_lowered(na.heavy, bar.heavy))
        if self._style_name == "sans":
            contours[na_i:na_i + 1] = self._sans_hooked_na(na, 0.09 * gw)
            return Part(contours=contours)
        hook = self._lin_hook_contour(None if "吝" in self.exclude else self.font.glyph("吝"))
        if hook is None:
            hook = self._sui_hook_contour(None if "夊" in self.exclude else self._leaf_glyph("夊"))
        if hook is None:
            return None
        contours[na_i] = na
        tx0, ty1 = na.box[0] - 0.146 * gw, na.box[3] + 0.057 * gh
        contours.append(self._map_contour_to_box(hook, (tx0, ty1 - 0.22 * gh, tx0 + 0.208 * gw, ty1)))
        return Part(contours=contours)

    def _sui_leaf_glyph(self, leaf: str) -> Part | None:
        if leaf == "&VR-5902-02;":
            g = self._leaf_glyph("夊")
            if g is not None and self._style_name == "sans":
                return self._sui_hooked_sans(g)
            return g
        if leaf == "&VR-5902-06;":
            g = self._leaf_glyph("文")
            return self._wen_hooked(g) if g is not None else None
        g = self._leaf_glyph(leaf)
        if g is not None and leaf == "夊" and self._style_name == "serif":
            return self._sui_unhooked(g)
        return g

    def _si_sibling(self, node: tuple, region: Box) -> list[Placed] | None:
        """When a compound with leaves from a sibling variant group (巳/己/已/㔾 or 夂/夊/攵/文/攴)
        has no glyph of its own, borrow the native frame and unchanged pieces of a sibling character
        that differs only in those leaves (e.g. ⿻[l,l,.]勹已 from 包, ⿱共已 from 巷, ⿰已攵 from 改,
        ⿱龹巳 from 巻, ⿱⿰㔾巳共 from 巽, ⿱夊⺀ from 冬, ⿰正攴 from 政), placing each changed
        leaf into its sibling's exact slot box."""
        if not self.hosted or not isinstance(node, tuple) or key(node) in self.spelled:
            return None
        for group in self._SIBLING_GROUPS:
            result = self._sibling_for_group(node, region, group)
            if result is not None:
                return result
        return None

    def _place_sibling_leaf(
        self, op: str, slot_i: int, want: str, siblings: list[Node], target: Box, before: Placed | None = None
    ) -> Placed | None:
        if (
            want in self.exclude
            or (want == "&VR-5902-02;" and "夊" in self.exclude)
            or (want == "&VR-5902-06;" and "文" in self.exclude)
        ):
            return None
        if op == "⿰" and before is not None and want in ("&VR-5902-02;", "&VR-5902-06;"):
            # The hook fills the corner 攵 leaves open, so the slot starts clear of the neighbour's
            # ink at the hook's height, giving up at most a tenth of its width.
            x0, y0, x1, y1 = target
            (sx0, sy0, sx1, sy1), (tx0, ty0, tx1, ty1) = before.source, before.target
            pts = np.concatenate([c.light for c in before.part.contours])
            xs = tx0 + (pts[:, 0] - sx0) * (tx1 - tx0) / max(sx1 - sx0, 1.0)
            ys = ty0 + (pts[:, 1] - sy0) * (ty1 - ty0) / max(sy1 - sy0, 1.0)
            beside = xs[(ys > y0 + 0.55 * (y1 - y0)) & (ys < y0 + 0.92 * (y1 - y0))]
            if beside.size:
                clear = float(beside.max()) - 0.1 * (x1 - x0)
                target = (max(x0, min(clear, x0 + 0.1 * (x1 - x0))), y0, x1, y1)
        # Positional host cuts for 攵/文/攴 (skipped for 巳/己/已/㔾, for 夂/夊/&VR-5902-02; whose
        # font hosts frequently conflate 夂/夊/攵 such as 𣱂/後/䒘, for hooked &VR-5902-06;, and for Serif vertical 文 hosts).
        use_host = (
            op != OVERLAY
            and want in ("攵", "文", "攴")
            and not (want == "文" and op == "⿱" and self._style_name == "serif")
        )
        cut = self._host(op, slot_i, want, siblings, target) if use_host else None
        if cut is not None:
            host_obj, piece_i = cut
            part = host_obj.pieces[piece_i]
            return Placed(part, part.box, fitted(part.box, target, stretch=2.3), native=self.ink(host_obj.char), origin=f"host {host_obj.char}")
        g = self._sui_leaf_glyph(want)
        if g is None:
            return None
        ink_key = "夊" if want == "&VR-5902-02;" else ("文" if want == "&VR-5902-06;" else want)
        return Placed(g, g.box, fitted(g.box, target, stretch=2.3), native=self.ink(ink_key), origin=f"glyph {want}")

    def _sibling_for_group(self, node: tuple, region: Box, group: tuple[str, ...]) -> list[Placed] | None:
        sites: list[tuple[tuple[int, ...], str]] = []
        for i, child in enumerate(node[1:]):
            if isinstance(child, str) and child in group:
                sites.append(((i,), child))
            elif isinstance(child, tuple) and len(child) >= 3:
                for j, grand in enumerate(child[1:]):
                    if isinstance(grand, str) and grand in group:
                        sites.append(((i, j), grand))
        if not sites or len(sites) > 2:
            return None
        candidates: list[tuple[str, ...]] = [(f,) * len(sites) for f in group]
        if len(sites) == 2:
            candidates.extend((a, b) for a in group for b in group if a != b)
        orig = tuple(leaf for _, leaf in sites)
        for repl in candidates:
            if repl == orig:
                continue
            sib_tree: Node = node
            for (path, _), ch in zip(sites, repl):
                sib_tree = _replaced(sib_tree, path, ch)
            lookup_tree: Node = sib_tree
            sib_char = self.by_sequence.get(key(lookup_tree))
            if not sib_char:
                collapsed_children = list(sib_tree[1:])
                collapsed = False
                for idx, child in enumerate(collapsed_children):
                    if isinstance(child, tuple):
                        sub_char = self.by_sequence.get(key(child))
                        if sub_char:
                            collapsed_children[idx] = sub_char
                            collapsed = True
                    elif isinstance(child, str) and child in self._SIBLING_RADICAL_TWINS:
                        collapsed_children[idx] = self._SIBLING_RADICAL_TWINS[child]
                        collapsed = True
                if collapsed:
                    lookup_tree = (sib_tree[0], *collapsed_children)
                    sib_char = self.by_sequence.get(key(lookup_tree))
            if not sib_char or sib_char in self.exclude or not self.font.own(sib_char):
                continue
            root_host = self._host_node(sib_char, lookup_tree, (), strict=False)
            if root_host is None or len(root_host.pieces) != len(node) - 1:
                continue
            frame = root_host.frame
            ink = self.ink(sib_char)
            placed_parts: list[Placed] = []
            changed_by_top: dict[int, list[tuple[tuple[int, ...], str, str]]] = {}
            for (path, want), orig_sib in zip(sites, repl):
                changed_by_top.setdefault(path[0], []).append((path, want, orig_sib))
            ok = True
            for i, piece in enumerate(root_host.pieces):
                entries = changed_by_top.get(i)
                if not entries:
                    placed_parts.append(Placed(piece, piece.box, mapped(piece.box, frame, region), native=ink, origin=f"host {sib_char}"))
                    continue
                if len(entries) == 1 and len(entries[0][0]) == 1:
                    _, want, orig_sib = entries[0]
                    if want == orig_sib:
                        placed_parts.append(Placed(piece, piece.box, mapped(piece.box, frame, region), native=ink, origin=f"host {sib_char}"))
                    elif orig_sib == "夂" and want in ("夊", "&VR-5902-02;") and (redrawn := self._zhi_to_sui(piece, want == "&VR-5902-02;", root_host.pieces[i - 1] if node[0] == "⿱" and i else None)) is not None:
                        placed_parts.append(Placed(redrawn, redrawn.box, mapped(redrawn.box, frame, region), native=ink, origin=f"host {sib_char}"))
                    else:
                        target = mapped(piece.box, frame, region)
                        siblings = [c for k, c in enumerate(node[1:]) if k != i]
                        placed_leaf = self._place_sibling_leaf(node[0], i, want, siblings, target, placed_parts[-1] if i else None)
                        if placed_leaf is None:
                            ok = False
                            break
                        placed_parts.append(placed_leaf)
                else:
                    sub_tree = sib_tree[1 + i]
                    node_sub = node[1 + i]
                    sub_host = self._host_node(sib_char, sib_tree, (i,), strict=False)
                    if sub_host is not None:
                        sub_pieces = sub_host.pieces
                    else:
                        cut_sub = self._cut(piece, sub_tree, False, sib_char)
                        sub_pieces = cut_sub[0] if cut_sub is not None else None
                    if sub_pieces is None or len(sub_pieces) != len(node_sub) - 1:
                        ok = False
                        break
                    by_j = {path[1]: (want, orig_sib) for path, want, orig_sib in entries}
                    for j, sub_piece in enumerate(sub_pieces):
                        pair = by_j.get(j)
                        if not pair or pair[0] == pair[1]:
                            placed_parts.append(Placed(sub_piece, sub_piece.box, mapped(sub_piece.box, frame, region), native=ink, origin=f"host {sib_char}"))
                        elif pair[1] == "夂" and pair[0] in ("夊", "&VR-5902-02;") and (redrawn := self._zhi_to_sui(sub_piece, pair[0] == "&VR-5902-02;", sub_pieces[j - 1] if node_sub[0] == "⿱" and j else None)) is not None:
                            placed_parts.append(Placed(redrawn, redrawn.box, mapped(redrawn.box, frame, region), native=ink, origin=f"host {sib_char}"))
                        else:
                            want = pair[0]
                            target = mapped(sub_piece.box, frame, region)
                            sub_siblings = [c for k, c in enumerate(node_sub[1:]) if k != j]
                            placed_leaf = self._place_sibling_leaf(node_sub[0], j, want, sub_siblings, target, placed_parts[-1] if j else None)
                            if placed_leaf is None:
                                ok = False
                                break
                            placed_parts.append(placed_leaf)
                    if not ok:
                        break
            if ok:
                return placed_parts
        return None

    def _instance(self, node: Node, region: Box) -> Placed | None:
        """A sequence or undecomposed leaf drawn whole somewhere in the font, in any non-sided place:
        爫 (⿱㇒𭕄) over 采, 丘 in 岳, 惠 in 穗. The instance closest to the region's proportions is
        used, if it needs no more than `STRETCH`."""
        if not self.hosted:
            return None
        names = {key(node)} | ({self.by_sequence[key(node)]} if key(node) in self.by_sequence else set())
        if names & self.exclude and not self.stroked(node):
            # A character redrawn to test is not taken from where another character draws it whole,
            # unless its sequence names bare strokes (失 as ⿰㇒夫): no layout of parts makes that
            # shape, and drawn inside another character (鉄) is the only way to have it.
            return None
        best = None
        is_leaf = isinstance(node, str)
        need = self._outlines(node)
        placed = [k for name in names for k in self._places.get(name, ())]
        # What a frame's uncut hosts leave (`_left_frames`) is read only where no cut serves.
        for place, written, last in [(*k, last) for last in (False, True) for k in placed]:
            if last and best is not None and not best[3]:
                break
            left = None
            if last:
                left = self._left_frames(place[:-1], self._index[0][(place, written)], written) if place.endswith("0") and place[:-1] in ENCLOSE else {}
            if place in SIDED_PLACES:
                # A part written on the left or on top takes a positional form (皿's last stroke
                # rising on the left of 鹽): it does not stand for the sequence elsewhere.
                continue
            entries = self._index[0][(place, written)]
            for char, tree, path, i in entries[:INSTANCE_HOSTS] if left is None else [(char, parse(self.sequences[char]), (), 0) for char in left]:
                if char in self.exclude or not self._door_agrees(node, char):
                    continue
                if under_halberd(place, tree, path):
                    continue
                if is_leaf and not self.font.own(char):
                    continue
                host = self._host_node(char, tree, path) if left is None else left[char]
                if host is None:
                    continue
                piece = host.pieces[i]
                if self.stroked(node) and len(piece.contours) != need:
                    # A sequence of strokes says how many it has: 刀 (⿹𠃌丿) is two, not 𠃌 alone.
                    continue
                if len(piece.contours) < INSTANCE_KEPT * need:
                    # A piece short of a quarter of its parts' outlines lost a part (⿱田月 cut
                    # from 䬑 as 田 alone).
                    continue
                if is_leaf and need and len(piece.contours) > need + EXTRA_OUTLINES:
                    continue
                stretch = self._stretch(piece.box, region)
                if stretch <= STRETCH and (best is None or stretch < best[0]):
                    best = (stretch, piece, char, last)
        if best is None:
            return None
        _, piece, char, _ = best
        return Placed(piece, piece.box, region, native=self.ink(char), origin=f"instance {char}")

    def _unhosted(self, tree: Node) -> bool:
        """Whether an operand of `tree` that is not held inside another (the frame of 看, not the 井 of
        囲) is drawn in its place by no character of the main font but the one redrawn: such a
        character is better taken whole from the fallback font than built around a bare glyph."""
        if not isinstance(tree, tuple):
            return False
        hosts, _ = self._index
        op = tree[0]
        for i, child in enumerate(tree[1:]):
            if op in ENCLOSE and i == 1:
                continue
            place = slot(op, i)
            if not any(char not in self.exclude and self.font.own(char)
                       for written in self.alternatives(child, place) for char, *_ in hosts.get((place, written), [])):
                return True
        return False

    def _instances(self, char: str, forms: bool = True) -> list[tuple[Part, Box, str]]:
        """Where other characters hold `char` whole, on the right, below or inside: each piece, the
        box the standalone model gives it, and its host. Positional and enclosing forms count only
        when no other place yields one the variable font draws, and never without `forms`."""
        hosts, _ = self._index
        tree = parse(self.sequences[char]) if char in self.sequences else None
        found = []
        # A positional or enclosing form only when no other place yields one (片 is cut only from
        # the left of 版 and 牌): it is still the character's own design, not strokes.
        for sided in (False, True) if forms else (False,):
            for place, written in self._places.get(char, ()):
                if (place in SIDED_PLACES or place in ENCLOSING_PLACES) != sided:
                    continue
                if place in COMBINING_PLACES:
                    # Round another part it takes a combining form (走 sweeping under 召 in 超); a
                    # character held nowhere else is built from its own parts (⿱土龰).
                    continue
                for host_char, tree_, path, i in hosts[(place, written)][:INSTANCE_HOSTS]:
                    if host_char in self.exclude or not self._door_agrees(char, host_char):
                        continue
                    if under_halberd(place, tree_, path):
                        continue
                    host = self._host_node(host_char, tree_, path)
                    if host is None:
                        continue
                    piece = host.pieces[i]
                    if tree is not None and not isinstance(tree, str) and not self._kept(piece, tree):
                        continue
                    box = self.standalone.nearest(place, piece.box, leave=char)
                    if box is not None:
                        found.append((piece, box, host_char))
            if any(self.font.own(f[2]) for f in found):
                break
        return found

    def _alone(self, char: str, fallback: bool = False, found: list | None = None) -> Placed | None:
        """`char` taken whole from another character that holds it, on the right, below or inside
        (on the left or on top it takes a positional form, `SIDED_PLACES`). Of its instances, those with
        the stroke count most of them have, and of these the one whose shape is closest to their
        average: a positional form (工 on the left, its last stroke rising) loses to the shape most
        places keep. It goes in the median of the boxes the standalone model gives all its
        instances, its proportions kept within `STRETCH`. `found` is `_instances(char)`, when already gathered."""
        if self.standalone is None or not self.hosted:
            return None
        if found is None:
            found = self._instances(char)
        # Every instance says where the character stands alone; only the variable font's are drawn,
        # unless `fallback`: a fallback glyph's strokes, enlarged, come out heavier than weighting
        # brings back (囲 from Plangothic's 𡈇).
        boxes = [b for _, b, _ in found]
        found = [f for f in found if self.font.own(f[2])] or (found if fallback else [])
        # Japanese characters write it in the form Japan does (免 in 勉, not the stroke-short 免 of 睌).
        found = [f for f in found if f[2] in self.japanese] or found
        if not found:
            return None
        counts = Counter(len(p.contours) for p, _, _ in found)
        most = max(counts.values())
        found = [f for f in found if counts[len(f[0].contours)] == most]
        shapes = [_shape(p, 24).astype(float) for p, _, _ in found]
        mean = np.mean(shapes, axis=0)
        box = tuple(float(v) for v in np.median(np.array(boxes), axis=0))
        # Unlike the average shape, or drawn small (下 inside 門, whose strokes, enlarged, are too
        # thick for any weight to bring back): each counts against an instance.
        unlike = np.array([np.abs(s - mean).mean() for s in shapes])
        grown = np.array([math.log(max(_area(box) / max(_area(p.box), 1), 1)) for p, _, _ in found])
        # Stretched to stand alone (上 cut from atop 𠀝): its proportions were drawn for elsewhere.
        stretched = np.array([math.log(self._stretch(p.box, box)) for p, _, _ in found])
        k = int(np.argmin(unlike / max(float(np.median(unlike)), 1e-6) + GROWN * grown + STRETCHED * stretched))
        piece, _, host_char = found[k]
        return Placed(piece, piece.box, fitted(piece.box, box, ALONE_STRETCH), native=self.ink(host_char), origin=f"alone {host_char}")

    def _cells(self, op: str, outer: list[Placed], region: Box, inner: Node) -> list[Placed] | None:
        """A side-by-side pair (⿰幺幺, written 𢆶) in the two cells a stroke down the middle of the
        enclosing part's opening makes (山's in 幽): each half in the room left of that stroke and
        right of it. None when the inner part is no such pair or the opening is not divided."""
        tree = inner if isinstance(inner, tuple) else (parse(self.sequences[inner]) if inner in self.sequences else None)
        if not isinstance(tree, tuple) or tree[0] != "⿰" or len(tree) != 3:
            return None
        middle = (region[0] + region[2]) / 2
        halves = [(region[0], region[1], middle, region[3]), (middle, region[1], region[2], region[3])]
        rooms = [self._room(op, outer, half) for half in halves]
        if any(r is None or _area(r) < CELL_ROOM * _area(region) for r in rooms):
            return None
        out = []
        grow = ROOM_MARGIN * self.font.stem[0][0]
        for i, (child, room) in enumerate(zip(tree[1:], rooms)):
            # Filling its cell as in a side-by-side pair, up to the strokes around it (the room
            # keeps a margin clear of them): narrow, from a host writing it in that place.
            room = (room[0] - grow, room[1], room[2] + grow, room[3])
            found = self._host("⿰", i, child, [tree[2 - i]], room)
            if found is None:
                out.extend(self._node(child, room))
                continue
            drawn, k = found
            piece = drawn.pieces[k]
            out.append(Placed(piece, piece.box, fitted(piece.box, room, CELL_STRETCH), native=self.ink(drawn.char), origin=f"host {drawn.char}"))
        return out

    def _quadrant_surround(self, op: str, children: list[Node], region: Box) -> list[Placed] | None:
        """A cross or T keeps its full glyph; the operand fits proportionally in its open quadrant.

        Enclosure teachers and swept feet describe frames. Two crossing bars have no such posture:
        their actual opening determines both placement and size, before those fallbacks run.
        """
        if op not in ("⿸", "⿹", "⿺", "⿽") or not isinstance(children[0], str):
            return None
        if children[0] in self.exclude:
            return None
        glyph = self.font.glyph(children[0])
        if glyph is None or not _crossed_bars(glyph):
            return None
        outer = [self._place(glyph, region, self.ink(children[0]), f"glyph {children[0]}")]
        room = self._room(op, outer, region)
        if room is None:
            return None
        room = _shrunk(room, OPENING_SHARE)
        own = self.font.glyph(children[1]) if isinstance(children[1], str) and children[1] not in self.exclude else None
        inner = self._node(children[1], own.box if own is not None else self.face)
        source = _ink_box(inner)
        target = fitted(source, room, 1.0)
        for part in inner:
            part.target = mapped(part.target, source, target)
        for part in outer + inner:
            part.fixed = True
        return outer + inner

    def _single_closed_cavity(self, outer: list[Placed], region: Box, size: int = 96) -> Box | None:
        """The largest inscribed rectangle inside the sole closed counter of `outer`, clear of its
        ink. Returns None when `outer` has zero or multiple closed counters (ambiguous for ⿴)."""
        rings = [ring for p in outer for ring in _rings(p.part.contours, p.contours())]
        ink = fill(rings, size, region)
        visited = np.zeros((size, size), dtype=bool)
        queue: list[tuple[int, int]] = []
        for i in range(size):
            for r, c in ((0, i), (size - 1, i), (i, 0), (i, size - 1)):
                if not ink[r, c] and not visited[r, c]:
                    visited[r, c] = True
                    queue.append((r, c))
        head = 0
        while head < len(queue):
            r, c = queue[head]
            head += 1
            for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                if 0 <= nr < size and 0 <= nc < size and not ink[nr, nc] and not visited[nr, nc]:
                    visited[nr, nc] = True
                    queue.append((nr, nc))
        min_pixels = max(12, round(size * size * 0.0018))
        hole_count = 0
        sole_hole: list[tuple[int, int]] | None = None
        for r0 in range(size):
            for c0 in range(size):
                if ink[r0, c0] or visited[r0, c0]:
                    continue
                comp: list[tuple[int, int]] = [(r0, c0)]
                visited[r0, c0] = True
                h = 0
                while h < len(comp):
                    r, c = comp[h]
                    h += 1
                    for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                        if 0 <= nr < size and 0 <= nc < size and not ink[nr, nc] and not visited[nr, nc]:
                            visited[nr, nc] = True
                            comp.append((nr, nc))
                if len(comp) >= min_pixels:
                    hole_count += 1
                    if hole_count > 1:
                        return None
                    sole_hole = comp
        if sole_hole is None:
            return None
        hole = np.zeros((size, size), dtype=bool)
        for r, c in sole_hole:
            hole[r, c] = True
        best = None
        heights = np.zeros(size, int)
        for row in range(size):
            heights = np.where(hole[row], heights + 1, 0)
            stack: list[int] = []
            for col in range(size + 1):
                h = int(heights[col]) if col < size else 0
                while stack and heights[stack[-1]] >= h:
                    top = stack.pop()
                    height = int(heights[top])
                    left = stack[-1] + 1 if stack else 0
                    width = col - left
                    if not height or not width:
                        continue
                    area_px = height * width
                    if best is None or area_px > best[0]:
                        best = (area_px, row - height + 1, row + 1, left, col)
                stack.append(col)
        if best is None:
            return None
        _, r0, r1, c0, c1 = best
        w = (region[2] - region[0]) / size
        h = (region[3] - region[1]) / size
        margin_x = ROOM_MARGIN * self.font.stem[0][0] / max(w, 1e-6)
        margin_y = ROOM_MARGIN * self.font.stem[0][0] / max(h, 1e-6)
        pad_x = min(margin_x, (c1 - c0) * 0.2)
        pad_y = min(margin_y, (r1 - r0) * 0.2)
        return (
            region[0] + (c0 + pad_x) * w,
            region[3] - (r1 - pad_y) * h,
            region[0] + (c1 - pad_x) * w,
            region[3] - (r0 + pad_y) * h,
        )

    def _room(self, op: str, outer: list[Placed], region: Box, size: int = 48) -> Box | None:
        """The largest empty box inside `region` that the placed enclosing part closes on its
        closed sides (`ENCLOSE`), at least `ROOM_MARGIN` stroke widths clear of its ink."""
        rings = [ring for p in outer for ring in _rings(p.part.contours, p.contours())]
        ink = fill(rings, size, region)
        margin = max(1, round(ROOM_MARGIN * self.font.stem[0][0] / ((region[2] - region[0]) / size)))
        best = _mask_room(ink, margin, ENCLOSE[op], op == "⿽")
        if best is None:
            return None
        r0, r1, c0, c1 = best
        w, h = (region[2] - region[0]) / size, (region[3] - region[1]) / size
        return (region[0] + c0 * w, region[3] - r1 * h, region[0] + c1 * w, region[3] - r0 * h)

    def _gaps(self, op: str, outer: list[Placed], region: Box, size: int = 48) -> list[Box]:
        """The gaps of the placed frame that `op` closes, as a numbered enclosure counts them."""
        ink = fill([ring for p in outer for ring in _rings(p.part.contours, p.contours())], size, region)
        w, h = (region[2] - region[0]) / size, (region[3] - region[1]) / size
        margin = max(1, round(ROOM_MARGIN * self.font.stem[0][0] / w))
        return [(region[0] + g.c0 * w, region[3] - g.r1 * h, region[0] + g.c1 * w, region[3] - g.r0 * h)
                for g in enclosure_gaps(ink, _grown_mask(ink, margin), op, ENCLOSE[op])]

    def _gap_enclosure(self, op: str, children: list[Node], note: str, region: Box) -> list[Placed] | None:
        """⿴[k], ⿵[k], ⿶[k], ⿷[k] and ⿼[k]: the second part in gap `k` of the first. None where the
        modifier is no number, the frame has no such gap, or its only gap is the one asked for."""
        index = gap_index(note)
        if index is None or len(children) != 2:
            return None
        chain = self._gap_chain(Noted((op, *children), note), region)
        if chain is not None:
            return chain
        outer = self._node(children[0], region)
        gaps = self._gaps(op, outer, region)
        if index >= len(gaps) or len(gaps) == 1:
            return None
        return [*outer, *self._node(children[1], gaps[index])]

    def _gap_chain(self, node: Node, region: Box) -> list[Placed] | None:
        """Numbered enclosures nested over one frame (⿴[1]⿴[0]日口一): every gap is measured on the bare
        frame, so that a part already placed opens no gap for the next. None for any other node, or
        where two parts ask for one gap or a gap is missing."""
        slots: list[tuple[str, int, Node]] = []
        while isinstance(node, Noted) and node[0] in ENCLOSE and len(node) == 3:
            index = gap_index(node.note)
            if index is None:
                return None
            slots.append((node[0], index, node[2]))
            node = node[1]
        if len(slots) < 2 or not isinstance(node, str) or node in self.exclude or (glyph := self.font.glyph(node)) is None:
            return None
        frame = self._place(glyph, region, self.ink(node), f"glyph {node}")
        gaps = {op: self._gaps(op, [frame], frame.target) for op in {op for op, _, _ in slots}}
        if any(index >= len(gaps[op]) for op, index, _ in slots):
            return None
        rooms = [gaps[op][index] for op, index, _ in slots]
        if any(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
               for i, a in enumerate(rooms) for b in rooms[:i]):
            return None
        self._shared_frames.add(id(frame))
        out = [frame]
        for (_, _, child), room in reversed(list(zip(slots, rooms))):
            out.extend(self._node(child, _shrunk(room, OPENING_SHARE)))
        return out

    def _connect_stems_to_bar(self, a: list[Placed], b: list[Placed]) -> bool:
        """When stacked operands place sparse vertical stem bottoms (丨) directly over a wide flat
        horizontal bar (一), extend the upper group's bottom to plug cleanly into the bar instead of
        pushing them apart with a floating air gap."""
        if len(b) != 1:
            return False
        bar = b[0].target
        face_h = max(self.face[3] - self.face[1], 1.0)
        bar_h = bar[3] - bar[1]
        bar_w = bar[2] - bar[0]
        if not (bar_h > 0 and bar_h < 0.14 * face_h and bar_w > 3 * bar_h):
            return False
        box_a = (
            min(p.target[0] for p in a),
            min(p.target[1] for p in a),
            max(p.target[2] for p in a),
            max(p.target[3] for p in a),
        )
        a_h = box_a[3] - box_a[1]
        a_w = box_a[2] - box_a[0]
        if not (a_h > 120 and a_w > 80):
            return False
        gap = box_a[1] - bar[3]
        if gap < -0.5 * bar_h or gap > 0.14 * face_h:
            return False
        rings_a = [r for p in a for r in _rings(p.part.contours, p.contours())]
        if not rings_a:
            return False
        n = 64
        mask = fill(rings_a, n, box_a)
        bot = mask[n - 5:n, :].any(axis=0)
        bot_cols = int(bot.sum())
        if not bot_cols or bot_cols / n >= 0.45:
            return False
        up = mask[n - 11:n - 5, :].any(axis=0)
        stem_cols = int((bot & up).sum())
        if stem_cols / bot_cols < 0.65:
            return False
        cols = np.flatnonzero(bot)
        stem_x0 = box_a[0] + (int(cols[0]) / n) * a_w
        stem_x1 = box_a[0] + ((int(cols[-1]) + 1) / n) * a_w
        if bar[0] > stem_x0 + 0.05 * bar_w or bar[2] < stem_x1 - 0.05 * bar_w:
            return False
        want_bot = bar[3] - 0.35 * bar_h
        if box_a[1] <= want_bot:
            return True
        to = (box_a[0], want_bot, box_a[2], box_a[3])
        for part in a:
            part.target = mapped(part.target, box_a, to)
        return True

    def _space(self, axis: int, groups: list[list[Placed]]) -> None:
        """Neighbouring parts moved apart where they face each other closer than `FACING`, the gap
        nineteen in twenty drawn characters keep: each gives up half the shortfall on its facing side."""
        if axis == 0 and getattr(getattr(self.font, "style", None), "name", None) in COLUMN_CLEARANCE:
            self._columns.append(groups)
        for a, b in pairwise(groups):
            if axis == 1 and a and b and self._connect_stems_to_bar(a, b):
                continue
            self._spaced.append((axis, a, b))
            gaps = _facing_gaps(a, b, axis)
            if gaps is None:
                continue
            # The median misses one stroke reaching its neighbour (the foot of 艹 on the head of
            # 南): the closest pair of strokes keeps the style's least gap as well.
            least = getattr(getattr(self.font, "style", None), "facing_least", FACING_LEAST)[axis]
            short = max(FACING[axis] - float(np.median(gaps)), least - float(gaps.min()))
            if short <= 0:
                continue
            _apart(a, b, axis, short)

    def _clear(self, placed: list[Placed]) -> None:
        """The style's least gap kept between neighbouring parts once they carry their weights:
        `_space` measures them as laid out, and a part weighted afterwards grows into the gap."""
        drawn = {id(p) for p in placed}
        least = getattr(getattr(self.font, "style", None), "facing_least", FACING_LEAST)
        for axis, a, b in self._spaced:
            if not all(id(p) in drawn and not p.fixed and not p.cut for p in (*a, *b)):
                continue
            if not any(is_weighted(p) for p in (*a, *b)):
                continue
            gaps = _facing_gaps(a, b, axis)
            if gaps is not None and least[axis] > gaps.min():
                _apart(a, b, axis, least[axis] - float(gaps.min()))

    @staticmethod
    def _stretch(source: Box, target: Box) -> float:
        """How much a part from `source` changes its proportions in `target`."""
        sx = (target[2] - target[0]) / max(source[2] - source[0], 1)
        sy = (target[3] - target[1]) / max(source[3] - source[1], 1)
        return max(sx / sy, sy / sx)

    def _subtracted(self, node: tuple, region: Box, at_root: bool) -> list[Placed]:
        """Select a stroke before choosing how to cut it. Each successive ㇯
        counts the occurrences that remain after the preceding cut."""
        _, first, taken = node
        stroke = _is_stroke(taken) or taken == "乀"
        base, indices = node, []
        while isinstance(base, tuple) and base[0] == SUBTRACT and base[2] == taken:
            note = base.note if isinstance(base, Noted) else ""
            if note and not note.isdecimal() and note not in ("首", "末"):
                return self._node(first, region, at_root)
            # IDS indices start at zero, KanjiVG cut numbers at one.
            indices.append(int(note) + 1 if note.isdecimal() else 1 if note == "首" else None)
            base = base[1]
            if not stroke:
                break
        index = indices[0]
        name = base if isinstance(base, str) else None if key(base) in self.spelled else self.by_sequence.get(key(base))
        if name and self.hosted:
            order = tuple(reversed(indices))
            if len(indices) > 1:
                kept = None
                if self.kvg and not self.wrong_cut(name) and name not in self.exclude:
                    if self.font.own(name):
                        kept = self.kvg.less(name, taken, order)
                    if kept is None:
                        kept = self.kvg.less_overlap(name, taken, order)
            else:
                kept = self._without(name, taken, index)
            if kept is not None:
                # Surviving strokes keep their place in the original glyph's frame.
                source = self.font.glyph(name).box
                return [Placed(kept, source, fitted(source, region), native=self.ink(name), origin=f"glyph {name}")]
            if stroke:
                matches = self.kvg.occurrences(name, taken, indexed=True) if self.kvg else []
                if len(matches) > 1:
                    return self._node(first, region, at_root)
                if not matches:
                    opened = self._omit_strokes(name, taken, order, region, at_root)
                    if opened:
                        return opened
        out = self._node(first, region, at_root)
        # A centred mask cannot identify a numbered occurrence.
        if index is not None:
            return out
        mask = self._node(taken, region)
        for item in mask:
            item.cut = True
        return type(out)([*out, *mask])

    def _omit_strokes(self, name: str, taken: str, order: tuple[int | None, ...],
                      region: Box, at_root: bool) -> list[Placed] | None:
        """An aligned IDS can name a stroke even in a fused glyph outside
        KanjiVG. Leave its slot empty, as for the final 丨 of 𣶒."""
        tree = _parsed(self.sequences.get(name, ""))
        if type(tree) is not tuple or tree[0] not in AXIS or name in self.exclude:
            return None
        axis = AXIS[tree[0]]

        def _flat(node: Node) -> list[Node]:
            if type(node) is tuple and node[0] in AXIS and AXIS[node[0]] == axis:
                return [leaf for child in node[1:] for leaf in _flat(child)]
            return [node]

        children = _flat(tree)
        matches = [i for i, part in enumerate(children) if part == taken]
        omit = frozenset(matches[k] for k in _selected_strokes(len(matches), order))
        if not omit or len(omit) >= len(children):
            return None
        op = ("⿲" if axis == 0 else "⿳") if len(children) == 3 else tree[0]
        try:
            return self._shares(op, children, region, at_root, omit=omit)
        except LookupError:
            return None

    def _pig_branch(self, region: Box, lower: bool) -> Placed | None:
        """Use native 豕 for both 𧰧 and the cut, even when a fallback has 𧰧."""
        from .web_export import outline_digest, part_record

        if {"𧰧", "豕", "㇒"} & self.exclude or self.font.own("𧰧"):
            return None
        if self.sequences.get("𧰧") not in (None, "㇯豕㇒", "⿸丆⿲丿㇁⿺乀丿"):
            return None
        spec = _pig_branches().get(self._style_name)
        glyph = self._own_glyph("豕")
        if not spec or not glyph or outline_digest(part_record(glyph)["p"]) != spec["digest"]:
            return None
        if "contours" in spec:
            # The branches overlap the stem. Removing just their contours keeps it intact.
            gone = spec["contours"][:2 if lower else 1]
            body = Part([c for i, c in enumerate(glyph.contours) if i not in gone])
        else:
            contour = self._pig_stem(glyph.contours[0], spec["ranges"])
            for first, last in sorted(spec["ranges"][:2 if lower else 1], reverse=True):
                contour = self._close_branch(contour, first, last)
            body = Part([contour, *glyph.contours[1:]])
        return Placed(body, glyph.box, fitted(glyph.box, region), native=self.ink("豕"), origin="glyph 豕 minus ㇒")

    @staticmethod
    def _pig_stem(contour: Contour, ranges: list[list[int]]) -> Contour:
        """Keep the stem moving forward at concave joints in synthetic heavy masters."""
        light, heavy = contour.light, contour.heavy.copy()
        ends = np.cumsum([n for _, n, _ in contour.ops]) - 1
        for first, last in ranges:
            for i, step in ((ends[first - 1], -1), (ends[last], 1)):
                j = i + step
                if (light[i] - light[j]) @ (heavy[i] - heavy[j]) < 0:
                    for k in (i, i - step):
                        heavy[k] = light[k] + heavy[j] - light[j]
        return replace(contour, heavy=heavy)

    @staticmethod
    def _close_branch(contour: Contour, first: int, last: int) -> Contour:
        """Bridge the two joints along the tangents of the surviving stem."""
        a = sum(n for _, n, _ in contour.ops[:first]) - 1
        b = a + sum(n for _, n, _ in contour.ops[first:last + 1])

        def bridge(points):
            radius = np.linalg.norm(points[b] - points[a]) / 3

            def handle(i, j):
                delta = points[i] - points[j]
                return points[i] + delta * (radius / (np.linalg.norm(delta) or 1))

            return np.vstack((points[:a + 1], handle(a, a - 1), handle(b, b + 1), points[b:]))

        ops = [*contour.ops[:first], ("curveTo", 3, False), *contour.ops[last + 1:]]
        return replace(contour, ops=ops, light=bridge(contour.light), heavy=bridge(contour.heavy))

    def _without(self, char: str, taken: Node, index: int | None = None) -> Part | None:
        """`char`'s glyph less the component `taken`: where the character's sequence names it, as
        written or with its compound components written out, the glyph is cut level by level down
        to it and its outlines are left out (明 less 月); of several the sequence names, the piece
        most like `taken` goes, the later of two alike. A character the variable font draws whose
        sequence does not name it is cut along the group KanjiVG names so (鹿 less 比). None when
        the character is excluded or has no glyph, or neither names `taken` in a way the glyph cuts."""
        glyph = self.font.glyph(char)
        if glyph is None or char in self.exclude or self.wrong_cut(char):
            return None
        # A sequence can name only one of several typed strokes (日 is ⿴囗一).
        # Use the complete writing order for a bare stroke too.
        if index is not None and index < 1:
            return None
        stroke = _is_stroke(taken) or taken == "乀"
        if ((stroke or index is not None) and self.kvg is not None and isinstance(taken, str)
                and self.kvg.occurrences(char, taken, indexed=index is not None)):
            named = []
        else:
            named = self._named(char, key(taken))
            if index is not None:
                named = named[index - 1:index]
            elif stroke:
                named = named[-1:]
        best = None
        for tree, path in named:
            host = self._host_node(char, tree, path[:-1]) or self._host_node(char, tree, path[:-1], strict=False)
            if host is None:
                continue
            gone = {id(c) for c in host.pieces[path[-1]].contours}
            rest = [c for c in glyph.contours if id(c) not in gone]
            if not rest or len(rest) + len(gone) != len(glyph.contours):
                continue
            like = self.likeness(host.pieces[path[-1]], taken)
            if best is None or like >= best[0]:
                best = (like, Part(rest))
        if best is not None:
            return best[1]
        if self.kvg is None or not isinstance(taken, str):
            return None
        if self.font.own(char):
            clean = self.kvg.less(char, taken, index)
            if clean is not None:
                return clean
        return self.kvg.less_overlap(char, taken, index)

    def _named(self, char: str, wanted: str) -> list[tuple[tuple, tuple[int, ...]]]:
        """`char`'s sequence with the path to each node of it written as `wanted`: as the sequence
        is written (語 ⿰訁吾 names 吾), then with its compound components written out (and 五);
        empty where the character has no sequence to read."""
        try:
            tree = parse(self.sequences[char]) if char in self.sequences else None
        except ValueError:
            tree = None
        if not isinstance(tree, tuple):
            return []
        out = [(tree, path) for path in _paths(tree, wanted)]
        written = self._expanded(tree, char, {}, EXPAND_DEPTH)
        if written != tree:
            seen = {path for _, path in out}
            out.extend((written, path) for path in _paths(written, wanted) if path not in seen)
        return out

    def _place(self, part: Part, target: Box, native: float, origin: str) -> Placed:
        """A whole glyph drawn into `target`, its proportions changed by at most `STRETCH`."""
        box = target
        if self._style_name == "regular" and origin.startswith("glyph "):
            entry = _regular_latin().get(origin[6:])
            if entry is not None and entry[0] is part and 0.0 < entry[1] < 1.0:
                dx = (target[2] - target[0]) * (1.0 - entry[1]) / 2.0
                dy = (target[3] - target[1]) * (1.0 - entry[1]) / 2.0
                box = (target[0] + dx, target[1] + dy, target[2] - dx, target[3] - dy)
        return Placed(part, part.box, fitted(part.box, box), native=native, origin=origin)

    def _row(self, child: Node, box: Box, children: list[Node]) -> list[Placed]:
        """`child` drawn into `box` as one of the aligned operands `children`; in a narrow row
        (`_narrow_row`) it fills its cell (`_fill_cell`)."""
        group = self._node(child, box)
        return self._fill_cell(child, group, box, children) if self._narrow_row(children) else group

    def _narrow_row(self, children: list[Node]) -> bool:
        """Whether the cells of the aligned operands `children` are as narrow as a row of three's:
        three operands, or a pair written as an operand of a row along its own axis (丗 and 木 in
        ⿳亠厶⿱丗木, the four columns of ⿰⿰週末⿰農場). A pair in a stack beside a row, or in the room
        of an enclosure, is neither."""
        return len(children) >= 3 or id(children) in self._beside_rows

    def _fill_cell(self, child: Node, group: list[Placed], box: Box, children: list[Node]) -> list[Placed]:
        """What `_node` drew for `child` in a narrow row's cell, filling the cell: a whole glyph may
        change its proportions by up to `ROW_STRETCH`. In a pair beside another part, a character
        drawn from its description whose parts cover under `CELL_FILLED` of the cell is drawn from its
        glyph after all (辶 under 周 in a quarter column, 曲 and 辰 apart in theirs), so one column of
        the row is not smaller than the next."""
        if (len(group) == 1 and _can_fill_stroke(child, box)
                and (group[0].origin.startswith("glyph ")
                     or (_is_stroke(_unwrap_variant(child)) and group[0].origin.startswith("host ")))):
            group[0].target = fitted(group[0].source, box, ROW_STRETCH)
        elif (id(children) in self._beside_rows and len(group) > 1 and isinstance(child, str)
              and child not in self.exclude and not (self.hosted and self._foreign(child))
              and (glyph := self.font.glyph(child)) is not None
              and _covered([p.target for p in group if not p.cut]) < CELL_FILLED * _area(box)):
            limit = ROW_STRETCH if _can_fill_stroke(child, box) else STRETCH
            return [Placed(glyph, glyph.box, fitted(glyph.box, box, limit), native=self.ink(child), origin=f"glyph {child}")]
        return group

    def _dot_box(self, source: Box, region: Box, cell: Box, axis: int) -> Box:
        """Fit a dot once along the row, keeping its host's cross-axis size and position."""
        cross = 1 - axis
        native = mapped(source, self.face, region)
        size = [source[k + 2] - source[k] for k in (0, 1)]
        scale = min((region[cross + 2] - region[cross]) / (self.face[cross + 2] - self.face[cross]),
                    *((cell[k + 2] - cell[k]) / max(size[k], 1) for k in (0, 1)))
        half = [v * scale / 2 for v in size]
        at = [(cell[k] + cell[k + 2]) / 2 for k in (0, 1)]
        at[cross] = max(cell[cross] + half[cross],
                        min(cell[cross + 2] - half[cross], (native[cross] + native[cross + 2]) / 2))
        return (at[0] - half[0], at[1] - half[1], at[0] + half[0], at[1] + half[1])

    def _anchor_corners(self, children: list[Node], groups: list[list[Placed]], region: Box, axis: int) -> None:
        """A short bottom-turn stroke starts at its native height beside an upright stroke.
        Its horizontal foot may shorten in a narrow column without lowering its vertical start."""
        if axis != 0 or not self._narrow_row(children):
            return
        for child, group in zip(children, groups):
            if _unwrap_variant(child) not in CORNER_STROKES or len(group) != 1:
                continue
            part = group[0]
            if not part.origin.startswith("glyph "):
                continue
            left, _, right, _ = part.target
            # The bend keeps a stricter aspect limit than a straight row-filling stroke.
            fit = fitted(part.source, (left, region[1], right, region[3]), CELL_STRETCH)
            height = fit[3] - fit[1]
            start = mapped(part.source, self.face, region)[3]
            start = min(region[3], max(region[1] + height, start))
            part.target = (left, start - height, right, start)

    @staticmethod
    def _stroke_edges(part: Placed, axis: int, at: float) -> list[float]:
        """Outline intersections across one stroke; ambiguous or disconnected runs stay separate."""
        edges = []
        cross = 1 - axis
        for points in _rings(part.part.contours, part.contours()):
            other = np.roll(points, -1, axis=0)
            crosses = (points[:, axis] <= at) != (other[:, axis] <= at)
            a, b = points[crosses], other[crosses]
            edges.extend(a[:, cross] + (at - a[:, axis]) / (b[:, axis] - a[:, axis]) * (b[:, cross] - a[:, cross]))
        return sorted(float(v) for v in edges)

    def _join_corner_strokes(self, children: list[Node], groups: list[list[Placed]], region: Box) -> bool:
        """Extend a bottom turn's arm to the adjacent upright ink at the foot's height."""
        if len(children) != 2 or any(len(g) != 1 for g in groups):
            return False
        left, right = map(_unwrap_variant, children)
        index = (0 if left in ("𠃊", "㇄", "㇗") and right in VERTICAL_STROKES else
                 1 if right in ("𠃎", "」") and left in VERTICAL_STROKES else -1)
        if index < 0:
            return False
        corner, upright = groups[index][0], groups[1 - index][0]
        box = corner.target
        arm = self._stroke_edges(corner, 0, (box[0] + box[2]) / 2)
        if len(arm) != 2 or arm[1] >= (box[1] + box[3]) / 2:
            return False
        ends = self._stroke_edges(upright, 1, sum(arm) / 2)
        if len(ends) != 2:
            return False
        end = sum(ends) / 2
        if not region[0] <= end <= region[2] or (end <= box[2] if index == 0 else end >= box[0]):
            return False
        corner.target = (box[0], box[1], end, box[3]) if index == 0 else (end, box[1], box[2], box[3])
        return True

    def _lower_right_frame(self, op: str, outer: Node, region: Box) -> list[Placed] | None:
        """Designed lowered-crossbar, right-shifted ⿽ outer frame for 弋 and 戈, cut from 𢦏."""
        if op != "⿽" or not isinstance(outer, str) or outer not in ("弋", "戈"):
            return None
        style = getattr(getattr(self.font, "style", None), "name", None)
        indices_by_style = {
            "sans": {"弋": (0, 1, 2), "戈": (0, 1, 2, 5)},
            "serif": {"弋": (0, 2, 3), "戈": (0, 2, 3, 4)},
        }
        indices = indices_by_style.get(style, {}).get(outer)
        if not indices or "𢦏" in self.exclude or outer in self.exclude:
            return None
        donor = self.font.glyph("𢦏")
        if donor is None or len(donor.contours) != 6:
            return None
        part = Part([donor.contours[i] for i in indices])
        target = mapped(part.box, donor.box, region)
        return [Placed(part, part.box, target, native=self.ink("𢦏"), origin=f"{outer} from 𢦏")]

    def _swept_under(self, children: list[Node], outer: list[Placed], region: Box) -> tuple[list[Placed], Box] | None:
        """A glyph round the lower left of another part inside a larger description, swept under it as
        it is at the root (⿺尧丶 beside 火): its parts, and the box the layout gives the part it
        holds. None where `outer` is no single glyph or has no foot to sweep."""
        if (self.layout is None or not self.hosted or len(outer) != 1 or not outer[0].origin.startswith("glyph")
                or (isinstance(children[0], str) and "\u31c0" <= children[0] <= "\u31ef")):
            return None
        boxes = self._learned_boxes("⿺", [key(c) for c in children], region)
        if boxes is None:
            return None
        edge = boxes[1][0] - FACING[0]
        swept = _swept_foot(outer[0], edge) or _swept(outer[0], edge)
        return None if swept is None else (swept, boxes[1])

    def _yen_for_feet(self) -> tuple[Part, Box] | None:
        """The 円 a part of this face stands on: the foot of its 靑 where that is one, or its own glyph."""
        if self.exclude & {"円", "靑"}:
            return None
        qing = self.font.glyph("靑")
        if qing is not None:
            cut = yen_foot([c.light for c in qing.contours], [_rings([c], [c.light]) for c in qing.contours])
            if cut is not None and cut[2] is not None:
                return qing.split(cut[0])[0], cut[1]
        own = self._leaf_glyph("円")
        return (own, own.box) if own is not None else None

    def _stand_on_yen(self, tree: Node, placed: list[Placed]) -> None:
        """Wherever `tree` stands a part on 円 and the glyph or the cut drawing it stands on 月 instead
        (箐 and 精 in several faces), its foot becomes 円, so that every face draws what is written."""
        cells = yen_cells(tree)
        if not cells or (yen := self._yen_for_feet()) is None:
            return

        frame = _ink_box(placed)
        width, height = frame[2] - frame[0], frame[3] - frame[1]
        for x0, y0, x1, y1 in cells:
            held: list[tuple[float, int, int]] = []
            for n, p in enumerate(placed):
                if p.cut:
                    continue
                for i, contour in enumerate(p.part.contours):
                    box = mapped(contour.box, p.source, p.target)
                    across = ((box[0] + box[2]) / 2 - frame[0]) / width
                    # A cover's outline reaches past the cell it shelters (广 beside the foot of 靑).
                    if (x0 < across < x1 and ((box[1] + box[3]) / 2 - frame[1]) / height > y0
                            and (box[3] - frame[1]) / height < y1):
                        held.append((box[1], n, i))
            held.sort()
            # The lowest frame is the foot: what a neighbour or a crossing stroke puts below it is passed over.
            cut = None
            for at, (_, n, _) in enumerate(held):
                low, whole = placed[n], placed[n].part
                cut = yen_foot([c.light for c in whole.contours], [_rings([c], [c.light]) for c in whole.contours],
                               [i for _, m, i in held[at:] if m == n])
                if cut is not None:
                    break
            if cut is None or cut[2] is not None:
                continue
            old, top = whole.split(cut[0])
            drawn = on_yen(_masters(old), cut[1], _masters(yen[0]), yen[1])
            if drawn is None:
                continue
            foot = [replace(c, light=light, heavy=heavy, width=old.contours[0].width, weigh=None)
                    for c, light, heavy in zip(yen[0].contours, *drawn)]
            swapped = Part([*top.contours, *foot])
            if low.source == whole.box:
                low.target, low.source = mapped(swapped.box, low.source, low.target), swapped.box
            low.part = swapped

    def _yen_foot_parts(self, node: Node, region: Box, at_root: bool) -> list[Placed] | None:
        """⿵冂亠 as large as 円, and a stack on it with the strokes and the proportions of its twin on
        円 (⿱艹⿱龶⿵冂亠 beside 菁), whose foot gives the new one its box, its bar and its weight."""
        twin = yen_twin(node)
        if twin is None or self.exclude & {"冂", "亠", "丄", "円", "一", "丶", "𦬒", "𰀃"}:
            return None
        try:
            parts = self._node(twin[0], region, at_root)
        except LookupError:
            return None
        if twin[1] == "円":
            return parts
        # The foot is the lowest part's: 呂 over 円 has a lower 口 that is none.
        floor = min(p.target[1] for p in parts)
        for at, whole in enumerate(parts):
            contours = whole.part.contours
            if whole.target[1] != floor or not contours:
                continue
            light = [c.light for c in contours]
            if whole.origin.startswith("glyph ") and (cut := yen_foot(light, [_rings([c], [c.light]) for c in contours])) is not None:
                (old, top), box, bar = whole.part.split(cut[0]), cut[1], cut[2]
                break
            if (bar := yen_bar(_rings(contours, light), whole.part.box)) is not None:
                old, top, box = whole.part, None, whole.part.box
                break
        else:
            return None
        if bar is None and (own := self._yen_for_feet()) is not None:
            # A 月 there becomes the 円 of the face, whose bar then stands where 円 has it.
            bar = yen_bar(_rings(own[0].contours, [c.light for c in own[0].contours]), own[1])
        frame = self.font.glyph("冂")
        if frame is None:
            return None
        seat = mapped(box, whole.source, whole.target)
        drawn = on_yen(_masters(old), box, _masters(frame), frame.box)
        if drawn is None:
            outer = [Placed(frame, frame.box, seat, native=self.ink("冂"), origin="glyph 冂")]
        else:
            part = Part([replace(c, light=thin, heavy=thick, width=old.contours[0].width, weigh=None)
                         for c, thin, thick in zip(frame.contours, *drawn)])
            outer = [replace(whole, part=part, source=part.box, target=mapped(part.box, whole.source, whole.target), origin="glyph 冂")]
        inner = self._jiong_bar_inner(list(twin[1][1:]), outer, seat, bar)
        if inner is None:
            return None
        above = [] if top is None else [
            replace(whole, part=top, source=top.box, target=mapped(top.box, whole.source, whole.target))]
        return [*parts[:at], *above, *parts[at + 1:], *outer, *inner]

    def _jiong_bar_inner(self, children: list[Node], outer: list[Placed], region: Box,
                         bar_at: float | None = None) -> list[Placed] | None:
        """Inside 冂, seat ⿱丶㇐ / ⿱丶一 with a middle wall-to-wall crossbar and a centered dot in the
        upper compartment (matching 箐/丹), and seat 亠 as a middle crossbar reaching up to 冂's top bar (円).
        `bar_at` is how high in 冂 the bar under a dot stands, where a glyph tells it."""
        if len(children) != 2 or children[0] != "冂" or not outer:
            return None
        child = children[1]
        dot_bar = (isinstance(child, tuple) and len(child) == 3 and child[0] == "⿱"
                   and child[1] == "丶" and child[2] in ("㇐", "一"))
        if not dot_bar and child != "亠":
            return None
        room = self._room("⿵", outer, region)
        if room is None:
            return None
        outer_box = (min(p.target[0] for p in outer), min(p.target[1] for p in outer),
                     max(p.target[2] for p in outer), max(p.target[3] for p in outer))
        outer_w = max(outer_box[2] - outer_box[0], 1.0)
        outer_h = max(outer_box[3] - outer_box[1], 1.0)
        rx0, ry0, rx1, ry1 = room
        rw, rh = rx1 - rx0, ry1 - ry0
        if not (rw > 0 and rh > 0):
            return None
        stem_v = self.font.stem[0][0] * (outer_w / 800.0)
        pad = min(0.65 * stem_v, 0.14 * outer_w)
        bx0 = max(outer_box[0] + 0.30 * stem_v, rx0 - pad)
        bx1 = min(outer_box[2] - 0.30 * stem_v, rx1 + pad)
        if dot_bar:
            bar_char = self._face_stroke(child[2])
            plain = self.font.glyph("一") if "一" not in self.exclude else None
            bar_glyph = (plain or self.font.glyph(bar_char)) if bar_char not in self.exclude else None
            # The dot of 丹 is drawn for such an opening; 丶 pressed into it would be thin.
            dan = None if self.exclude & {"丶", "丹"} else self.font.glyph("丹")
            at = dan_dot([c.light for c in dan.contours]) if dan is not None else None
            own = dan.split([at])[0] if at is not None else None
            dot_glyph = own or (self.font.glyph("丶") if "丶" not in self.exclude else None)
            if bar_glyph is None or dot_glyph is None:
                return None
            bar_cy = ry0 + 0.48 * rh if bar_at is None else outer_box[1] + bar_at * outer_h
            stroke, (scale_x, scale_y) = bar_glyph.contours, outer[0].scale
            light, heavy = ([c.light for c in stroke], [c.heavy for c in stroke])
            bar = wall_bar((_rings(stroke, light), light), (_rings(stroke, heavy), heavy),
                           [ring for p in outer for ring in _rings(p.part.contours, p.contours())],
                           outer_box, bar_cy, min(1.0, outer_h / 760.0), scale_y / scale_x)
            if bar is None:
                return None
            thin, thick, bar_box = bar
            if np.sign(_signed_area(thin)) != _winding(outer[0].part):
                # Ink overlapping the other way round cancels out.
                thin, thick = thin[::-1], thick[::-1]
            ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 3
            bar_part = Part([replace(stroke[0], ops=ops, light=thin, heavy=thick)])
            bar_part = Placed(bar_part, bar_part.box, bar_box, native=self.ink(bar_char), origin=f"glyph {bar_char}", fixed=True)
            by1 = bar_box[3]
            uh = max(ry1 - by1, 1.0)
            dot_w = max(dot_glyph.box[2] - dot_glyph.box[0], 1.0)
            dot_h = max(dot_glyph.box[3] - dot_glyph.box[1], 1.0)
            scale = (min((0.45 * rw) / dot_w, (dot_share(uh / self.font.stem[1][0]) * uh) / dot_h, 1.15) if own is not None
                     else min((0.38 * rw) / dot_w, (0.58 * uh) / dot_h))
            w, h = dot_w * scale, dot_h * scale
            cx, cy = (rx0 + rx1) / 2.0, by1 + 0.52 * uh
            dot_part = Placed(dot_glyph, dot_glyph.box, (cx - w / 2.0, cy - h / 2.0, cx + w / 2.0, cy + h / 2.0), native=self.ink("丶"), origin="glyph 丶")
            return [dot_part, bar_part]
        if child == "亠" and "亠" not in self.exclude:
            lid_glyph = self.font.glyph("亠")
            if lid_glyph is None:
                return None
            stem_h = self.font.stem[1][0] * (outer_h / 800.0)
            by0 = ry0 + 0.44 * rh
            style_name = getattr(getattr(self.font, "style", None), "name", None)
            top_y = ry1 - 0.04 * rh if style_name in ("fangsong", "regular") else min(outer_box[3] - 0.25 * stem_h, ry1 + 0.15 * stem_h)
            return [Placed(lid_glyph, lid_glyph.box, (bx0, by0, bx1, top_y), native=self.ink("亠"), origin="glyph 亠")]
        return None

    def _filled_frame(self, children: list[Node], region: Box) -> list[Placed] | None:
        """A part under the raised inside of a frame that its own strokes fill (⿵両林): the frame with
        that inside flattened under its bar, and the part in the room below."""
        barred = FILLED_FRAMES.get(children[0]) if isinstance(children[0], str) else None
        if barred is None:
            return None
        outer = self._node(children[0], region)
        drawn = [part.contours() for part in outer]
        raised = raised_inside([ring for part, points in zip(outer, drawn) for ring in _rings(part.part.contours, points)], barred)
        if raised is None:
            return None
        for part, outlines in zip(outer, drawn):
            contours = []
            for contour, points in zip(part.part.contours, outlines):
                whole = raised.within(points)
                moved = np.array([raised.move(x, y, whole) for x, y in points.tolist()]) / part.scale
                contours.append(replace(contour, light=contour.light + moved, heavy=contour.heavy + moved, width=contour.width, weigh=None))
            part.part = Part(contours)
        inner = self._node(children[1], raised.room)
        _cap_flat_inner(inner, raised.room)
        # The room is wide and low: the part takes more of its width, in lighter strokes.
        targets = np.array([part.target for part in inner])
        box = (*targets[:, :2].min(axis=0).tolist(), *targets[:, 2:].max(axis=0).tolist())
        wide = held_box(box, raised.room)
        for part in inner:
            part.target, part.lighter = mapped(part.target, box, wide), HELD_STROKE
        return outer + inner

    def _shares(self, op: str, children: list[Node], region: Box, at_root: bool = False,
                contact: ContactSpec | None = None, *, omit: frozenset[int] = frozenset()) -> list[Placed]:
        """With no drawn character to follow, operands share the region along an aligned operator:
        `SHARES` for nested unreadable linear operands, `SHARES_OLD` for references and other cases (an
        ink-only split fitted on drawn characters, the top of a drawing included), each part still
        cut from a host in its place where one exists; an enclosed operand takes the room its
        enclosing part leaves."""
        if op in ENCLOSE:
            split = self._split_frame(op, children, region)
            if split is not None:
                return split
            if op == "⿽":
                outer_tree = children[0]
                if isinstance(outer_tree, str) and (seq := self.sequences.get(outer_tree)):
                    try:
                        outer_tree = parse(seq)
                    except ValueError:
                        outer_tree = children[0]
                if (isinstance(outer_tree, tuple) and len(outer_tree) == 3 and outer_tree[0] == "⿹"
                        and outer_tree[1] in ("戈", "弋")
                        and self._lower_right_frame("⿽", outer_tree[1], region) is not None):
                    return self._node(("⿹", ("⿽", outer_tree[1], children[1]), outer_tree[2]), region)
            designed = self._lower_right_frame(op, children[0], region)
            if designed is not None and children[0] == "弋" and children[1] == "十" and "十" not in self.exclude:
                style = getattr(getattr(self.font, "style", None), "name", None)
                ten_idx = {"sans": (3, 4), "serif": (1, 5)}.get(style)
                donor = self.font.glyph("𢦏")
                if ten_idx and donor is not None and len(donor.contours) == 6:
                    ten = Part([donor.contours[i] for i in ten_idx])
                    ten_target = mapped(ten.box, donor.box, region)
                    return designed + [Placed(ten, ten.box, ten_target, native=self.ink("𢦏"), origin="十 from 𢦏")]
            door = self._door_form(op, children[0]) if self.hosted else None
            outer = designed or (
                [Placed(door, door.box, region, native=self.ink(children[0]), origin=f"host {children[0]}")]
                if door is not None else self._node(children[0], region))
            if op == "⿵":
                jiong_inner = self._jiong_bar_inner(children, outer, region)
                if jiong_inner is not None:
                    return outer + jiong_inner
            single_cavity = self._single_closed_cavity(outer, region) if op == "⿴" else None
            under = self._swept_under(children, outer, region) if op == "⿺" else None
            if under is not None:
                outer, held = under
            room = single_cavity or self._room(op, outer, region)
            if under is not None:
                # Over a swept foot the part stands where the layout puts it, inside the opening.
                cut = held if room is None else (max(room[0], held[0]), max(room[1], held[1]),
                                                 min(room[2], held[2]), min(room[3], held[3]))
                room = cut if cut[0] < cut[2] and cut[1] < cut[3] else room or held

            fallback = room is None
            fit_bounds = room
            if room is None:
                x0, y0, x1, y1 = INSIDE[op]
                w, h = region[2] - region[0], region[3] - region[1]
                room = (region[0] + x0 * w, region[1] + y0 * h, region[0] + x1 * w, region[1] + y1 * h)
                fit_bounds = room
            elif designed is not None:
                rw, rh = region[2] - region[0], region[3] - region[1]
                # Measure the crossbar's highest ink within room's x-span so sloped serif bars keep even clearance.
                bar_top = region[1]
                for part in outer:
                    for pts in part.contours():
                        xs, ys = pts[:, 0], pts[:, 1]
                        if xs.max() - xs.min() > 0.65 * rw:
                            in_x = xs <= room[2]
                            if in_x.any():
                                bar_top = max(bar_top, float(ys[in_x].max()))
                floor_y = max(room[1], bar_top + 0.06 * rh)
                top_y = room[3] - 0.03 * rh
                if children[1] == "二":
                    # Keep 二's internal bar gap equal to its gap above the crossbar, matching native 𧑰/貳.
                    floor_y = max(floor_y, bar_top + 0.08 * rh)
                    top_y = min(top_y, floor_y + 0.185 * rh)
                room = (room[0] + 0.03 * rw, floor_y, room[2] - 0.015 * rw, top_y)
                # Pad bounds by one raster cell so 64x64 grid quantization does not shrink inner below room.
                fit_bounds = (room[0] - 0.02 * rw, floor_y - 0.02 * rh, room[2] + 0.02 * rw, top_y + 0.02 * rh)
            covering_room = _shrunk(room, OPENING_SHARE) if not fallback and single_cavity is None and op in COVERING else None
            inner_room = covering_room or room
            host = self._host("⿱", 0, children[1], [children[0]], inner_room) if designed is not None else None
            if host is not None:
                drawn, k = host
                source = drawn.pieces[k]
                inner = [Placed(source, source.box, fitted(source.box, inner_room), native=self.ink(drawn.char), origin=f"host {drawn.char}")]
            else:
                inner = self._node(children[1], inner_room)
            _cap_flat_inner(inner, inner_room)
            if covering_room is not None:
                _fit_inside(outer, inner, region, self.font.stem[0][0], room=covering_room)
            elif op == "⿽":
                _fit_inside(outer, inner, region, self.font.stem[0][0], room=room, bounds=fit_bounds)
            elif single_cavity is not None:
                anchor = ((single_cavity[0] + single_cavity[2]) / 2, (single_cavity[1] + single_cavity[3]) / 2)
                _fit_inside(outer, inner, region, self.font.stem[0][0], room=single_cavity, anchor=anchor, bounds=single_cavity)
            elif under is not None:
                _fit_inside(outer, inner, region, self.font.stem[0][0], room=room)
                getattr(self, "_sweeps", []).append([outer, inner])
            else:
                _fit_inside(outer, inner, region, self.font.stem[0][0])
            if contact is not None:
                self._apply_contact(op, [outer, inner], region, contact)
            return outer + inner
        axis = AXIS[op]
        def band_ink(c: Node) -> float:
            if axis == 1 and isinstance(c, tuple) and c[0] == "⿴" and isinstance(c[1], str) and c[1] in SPLIT_FRAMES:
                return max(self.ink(c[1]), self.ink(c[2]))
            return self.ink(c)
        if not self._reference_only and (len(children) == 3 or (not at_root and any(map(self._unknown_aligned, children)))) and (op, len(children)) in SHARES:
            power, crossed, middle, gap = SHARES[(op, len(children))]
            weights = [band_ink(c) ** power * self.crossings(c, axis) ** crossed
                       * (middle if 0 < k < len(children) - 1 else 1.0) for k, c in enumerate(children)]
        else:
            power, middle = SHARES_OLD.get((op, len(children)), (0.5, 1.0))
            weights = [band_ink(c) ** power * (middle if 0 < k < len(children) - 1 else 1.0)
                       for k, c in enumerate(children)]
            gap = 0.04
        # Cap compact bottom feet (k == 2, median B host height < 0.32, e.g. 八, 灬) in ternary ⿳
        # stacks by their empirical median host height, returning the surplus to the upper bands.
        if (not self._reference_only and op == "⿳" and len(children) == 3
                and children[0] != children[2] and isinstance(children[2], str) and self.hosted):
            face_span = max(self.face[3] - self.face[1], 1.0)
            total = sum(weights)
            ch = children[2]
            g = self.font.glyph(ch)
            gh = (g.box[3] - g.box[1]) if g is not None else 0.0
            gw = (g.box[2] - g.box[0]) if g is not None else 0.0
            g_ratio = gh / face_span
            is_flat_bar = 0 < g_ratio < 0.14 and gw > 3 * gh
            if not is_flat_bar:
                hosts_map, _ = self._index
                hs: list[float] = []
                for h_char, h_tree, h_path, idx in hosts_map.get(("B", ch), ())[:INSTANCE_HOSTS]:
                    if h_char in self.exclude:
                        continue
                    h = self._host_node(h_char, h_tree, h_path)
                    if h is None or idx >= len(h.pieces) or h.pieces[idx] is None:
                        continue
                    ratio = (h.pieces[idx].box[3] - h.pieces[idx].box[1]) / face_span
                    if 0 < ratio < 0.9:
                        hs.append(ratio)
                hs.sort()
                if len(hs) >= 3:
                    med = hs[len(hs) // 2]
                    if med < 0.32:
                        cap = max(med, g_ratio if g_ratio < 0.32 else med) * total
                        if weights[2] > cap:
                            surplus = weights[2] - cap
                            weights[2] = cap
                            mid = children[1]
                            mg = self.font.glyph(mid) if isinstance(mid, str) else None
                            mg_h = (mg.box[3] - mg.box[1]) if mg is not None else 0.0
                            mg_w = (mg.box[2] - mg.box[0]) if mg is not None else 0.0
                            mid_is_flat_bar = mg_h > 0 and (mg_h / face_span) < 0.14 and mg_w > 3 * mg_h
                            if mid_is_flat_bar:
                                weights[0] += surplus
                            else:
                                other_sum = weights[0] + weights[1]
                                if other_sum > 0:
                                    weights[0] += surplus * (weights[0] / other_sum)
                                    weights[1] += surplus * (weights[1] / other_sum)
        # A thin single-stroke bar on the top or bottom of a ⿳ stack (e.g. 一 in 坙, 亜, 鿗, 佥)
        # does not receive `middle` compression; cap its share to its own glyph's height ratio.
        if not self._reference_only and op == "⿳" and len(children) == 3:
            face_span = max(self.face[3] - self.face[1], 1.0)
            total = sum(weights)
            caps = []
            for k, c in enumerate(children):
                g = self.font.glyph(c) if k != 1 and isinstance(c, str) else None
                h = (g.box[3] - g.box[1]) if g is not None else 0.0
                w = (g.box[2] - g.box[0]) if g is not None else 0.0
                ratio = h / face_span
                caps.append(ratio * total if 0 < ratio < 0.14 and w > 3 * h else None)
            surplus = 0.0
            other_sum = 0.0
            for k in range(3):
                if caps[k] is not None and weights[k] > caps[k]:
                    surplus += weights[k] - caps[k]
                    weights[k] = caps[k]
                elif caps[k] is None:
                    other_sum += weights[k]
            if surplus > 0 and other_sum > 0:
                for k in range(3):
                    if caps[k] is None:
                        weights[k] += surplus * (weights[k] / other_sum)
        fit = (1 - gap * (len(children) - 1)) / sum(weights)
        lo, span = region[axis], region[axis + 2] - region[axis]
        across_boxes = None
        interlock = None
        tested = next(iter(self.exclude)) if len(self.exclude) == 1 else None
        if (not self._reference_only and op in ("⿳", "⿲") and len(children) == 3
                and self.layout is not None
                and not any(isinstance(c, str) and c.startswith("\u2b1a") for c in children)):
            bin_op = "⿱" if axis == 1 else "⿰"
            p01 = self.layout.predict(self, bin_op, [key(children[0]), key(children[1])], tested)
            p12 = self.layout.predict(self, bin_op, [key(children[1]), key(children[2])], tested)
            if p01 and p12:
                across_boxes = [
                    p01[0],
                    tuple((p01[1][k] + p12[0][k]) / 2 for k in range(4)),
                    p12[1],
                ]
                if op == "⿳":
                    def _pair_overlap(pair, w0, w1):
                        top_y = max(pair[0][3], pair[1][3])
                        bot_y = min(pair[0][1], pair[1][1])
                        raw = (pair[1][3] - pair[0][1]) / max(top_y - bot_y, 1.0)
                        if raw <= 0.08:
                            return 0.0
                        pair_span = (w0 + w1) * fit + gap
                        return min(0.22, raw) * pair_span + gap
                    interlock = (
                        _pair_overlap(p01, weights[0], weights[1]),
                        _pair_overlap(p12, weights[1], weights[2]),
                    )
        groups, at = [], 0.0
        for i, (child, share) in enumerate(zip(children, weights)):
            a, b = at, at + share * fit
            at = b + gap
            if axis == 1:
                a, b = 1 - b, 1 - a
            box = list(region)
            box[axis], box[axis + 2] = lo + a * span, lo + b * span
            if interlock is not None:
                if i < 2 and interlock[i] > 0:
                    box[1] = max(region[1], box[1] - 0.5 * interlock[i] * span)
                if i > 0 and interlock[i - 1] > 0:
                    box[3] = min(region[3], box[3] + 0.5 * interlock[i - 1] * span)
            col_places = ("L",) if i == 0 else ("R",) if i == 2 else ("L", "R")
            col_key = self.by_sequence.get(key(child), key(child)) if isinstance(child, tuple) else child
            table = (self.layout.tables.get(self.layout.table_for(tested))
                     if self.layout is not None and hasattr(self.layout, "tables") else None)
            has_usual = table is not None and any((p, col_key) in table.counts for p in col_places)
            unrecorded_stack = op == "⿲" and isinstance(child, tuple) and AXIS.get(child[0]) == 1 and not has_usual
            if across_boxes is not None and not unrecorded_stack:
                across = 1 - axis
                mb = mapped(across_boxes[i], self.face, region)
                ac_lo = max(region[across], mb[across])
                ac_hi = min(region[across + 2], mb[across + 2])
                if ac_hi > ac_lo + 10:
                    box[across], box[across + 2] = ac_lo, ac_hi
            box = tuple(box)
            plain_line = (self._narrow_row(children) and all(_is_stroke(_unwrap_variant(c)) for c in children)
                          and _unwrap_variant(child) in ("丨", "一", "㇑", "㇐")
                          and _unwrap_variant(child) not in self.exclude
                          and self.font.own(_unwrap_variant(child)))
            part = None if plain_line else self._host(op, i, child, children[:i] + children[i + 1:], box)
            if part is None and not plain_line and op == "⿳" and i == 1 and interlock is not None and interlock[1] > 0:
                part = self._host("⿱", 0, child, [children[2]], box)
            if part is not None:
                drawn, k = part
                source = drawn.pieces[k]
                limit = ROW_STRETCH if self._narrow_row(children) and _is_stroke(_unwrap_variant(child)) and _can_fill_stroke(child, box) else STRETCH
                target = fitted(source.box, box, limit)
                if _unwrap_variant(child) in DOT_STROKES:
                    target = self._dot_box(source.box, region, box, axis)
                groups.append([Placed(source, source.box, target, native=self.ink(drawn.char), origin=f"host {drawn.char}")])
            else:
                groups.append(self._row(child, box, children))
        self._anchor_corners(children, groups, region, axis)
        stroke_pair = (axis == 0 and self._narrow_row(children) and len(children) == 2
                       and _unwrap_variant(children[0]) in CORNER_STROKES | DOT_STROKES
                       and _unwrap_variant(children[1]) in FALLING_STROKES
                       and all(len(g) == 1 for g in groups))
        sweeping = False
        if stroke_pair:
            left, falling = groups[0][0], groups[1][0]
            candidate = replace(falling, target=fitted(falling.source, region, ROW_STRETCH))
            arm = (self._stroke_edges(left, 0, (left.target[0] + left.target[2]) / 2)
                   if _unwrap_variant(children[0]) in CORNER_STROKES else [])
            contact_top = arm[1] if len(arm) == 2 and arm[1] < (left.target[1] + left.target[3]) / 2 else -math.inf
            size = 96
            masks = [fill(_rings(p.part.contours, p.contours()), size, region) for p in (left, candidate)]
            heights = region[3] - (np.arange(size) + 0.5) / size * (region[3] - region[1])
            if not np.any(masks[0] & masks[1] & (heights[:, None] > contact_top)):
                falling.target = candidate.target
                sweeping = True
        joined = (axis == 0 and self._narrow_row(children)
                  and self._join_corner_strokes(children, groups, region))
        if not sweeping and not joined:
            self._space(axis, groups)
        self._under_cover(op, children, groups, region)
        if contact is not None:
            self._apply_contact(op, groups, region, contact)
        return [p for i, group in enumerate(groups) if i not in omit for p in group]

    def _collect_ga_nodes(self, node: Node, box: Box, out: list[tuple[str, ContactSpec, Box, Node]] | None = None) -> list[tuple[str, ContactSpec, Box, Node]]:
        if out is None:
            out = []
        if not isinstance(node, tuple):
            return out
        op, kids = node[0], node[1:]
        if isinstance(node, Noted) and node.ga:
            contact = parse_contact_modifier(node.ga)
            if contact is not None:
                out.append((op, contact, box, node))
        x0, y0, x1, y1 = box
        w, h = x1 - x0, y1 - y0
        for i, child in enumerate(kids):
            if op == "⿱" and len(kids) == 2:
                cbox = (x0, y0 + 0.45 * h, x1, y1) if i == 0 else (x0, y0, x1, y0 + 0.65 * h)
            elif op == "⿳" and len(kids) == 3:
                cbox = (x0, y0 + 0.65 * h, x1, y1) if i == 0 else (x0, y0 + 0.30 * h, x1, y0 + 0.75 * h) if i == 1 else (x0, y0, x1, y0 + 0.65 * h)
            elif op == "⿰" and len(kids) == 2:
                cbox = (x0, y0, x0 + 0.55 * w, y1) if i == 0 else (x0 + 0.45 * w, y0, x1, y1)
            elif op == "⿲" and len(kids) == 3:
                cbox = (x0, y0, x0 + 0.38 * w, y1) if i == 0 else (x0 + 0.30 * w, y0, x0 + 0.70 * w, y1) if i == 1 else (x0 + 0.62 * w, y0, x1, y1)
            elif op in ENCLOSE and len(kids) == 2:
                if has_ga(child):
                    out.append(("nested-enclose", parse_contact_modifier("c"), box, child))
                continue
            else:
                cbox = box
            self._collect_ga_nodes(child, cbox, out)
        return out

    def _native_satisfies_ga(self, glyph: Part, node: Node) -> bool:
        """Whether a native glyph already satisfies all GA-IDS enclosure contact constraints in `node`."""
        items = self._collect_ga_nodes(node, glyph.box)
        if not items:
            return False
        stem = self.font.stem[0][0]
        touch_tol = detach_tol = 0.25 * stem
        placed_g = Placed(glyph, glyph.box, glyph.box, native=1.0, origin="")
        rings = _rings(glyph.contours, placed_g.contours())
        for op, contact, sub, _ in items:
            if op not in ENCLOSE:
                return False
            if contact.pairs:
                return False
            if contact.vector and not (len(contact.boundaries) == 1 and len(contact.vector) == 4):
                return False
            sx0, sy0, sx1, sy1 = sub
            sw, sh = sx1 - sx0, sy1 - sy0
            if not (sw > 0 and sh > 0):
                return False
            size = 96
            ink = fill(rings, size, sub)
            dx, dy = sw / size, sh / size
            closed = ENCLOSE[op]
            sides = contact.sides
            col_cov = lambda c, r0, r1: float(ink[r0:r1, c].sum()) / max(1, r1 - r0)
            row_cov = lambda r, c0, c1: float(ink[r, c0:c1].sum()) / max(1, c1 - c0)
            r_mid0, r_mid1 = int(size * 0.35), int(size * 0.85)
            leg_l = 0
            if "L" in closed:
                for c in range(int(size * 0.35)):
                    if col_cov(c, r_mid0, r_mid1) > 0.45:
                        leg_l = c
                    elif leg_l > 0:
                        break
            leg_r = size - 1
            if "R" in closed:
                for c in range(size - 1, int(size * 0.65), -1):
                    if col_cov(c, r_mid0, r_mid1) > 0.45:
                        leg_r = c
                    elif leg_r < size - 1:
                        break
            pad = max(2, round(size * 0.04))
            in_l = min(size - 2, leg_l + pad)
            in_r = max(in_l + 1, leg_r - pad)

            def check_h_wall(from_top: bool, want: bool) -> bool:
                w_start = w_end = -1
                rng = range(int(size * 0.50)) if from_top else range(size - 1, int(size * 0.50), -1)
                for r in rng:
                    if row_cov(r, in_l, in_r + 1) > 0.55:
                        if w_start < 0:
                            w_start = r
                        w_end = r
                    elif w_start >= 0:
                        break
                if w_start < 0:
                    return False
                runs_list: list[int] = []
                gaps_list: list[int] = []
                for c in range(in_l, in_r + 1):
                    r0 = r1 = -1
                    if from_top:
                        for r in range(max(0, w_start - 2), size):
                            if ink[r, c]:
                                if r0 < 0:
                                    r0 = r
                                r1 = r
                            elif r0 >= 0:
                                break
                        if 0 <= r0 <= w_end + 2:
                            runs_list.append(r1 - r0 + 1)
                            r2 = next((r for r in range(r1 + 1, size) if ink[r, c]), -1)
                            gaps_list.append(r2 - r1 - 1 if r2 >= 0 else size)
                    else:
                        for r in range(min(size - 1, w_start + 2), -1, -1):
                            if ink[r, c]:
                                if r0 < 0:
                                    r0 = r
                                r1 = r
                            elif r0 >= 0:
                                break
                        if r0 >= 0 and r0 >= w_end - 2:
                            runs_list.append(r0 - r1 + 1)
                            r2 = next((r for r in range(r1 - 1, -1, -1) if ink[r, c]), -1)
                            gaps_list.append(r1 - r2 - 1 if r2 >= 0 else size)
                if not runs_list:
                    return False
                s_runs = sorted(runs_list)
                wall_thick = min(s_runs[int(len(s_runs) * 0.4)] or 1, max(2, round(1.8 * stem / dy)))
                joined = max(runs_list) > max(wall_thick * 2.2, wall_thick + 4)
                eff_gap = 0.0 if joined else min(gaps_list) * dy
                return (joined or eff_gap <= touch_tol) if want else (not joined and eff_gap >= detach_tol)

            top_wall = 0
            if "T" in closed:
                for r in range(int(size * 0.45)):
                    if row_cov(r, in_l, in_r + 1) > 0.55:
                        top_wall = r
                    elif top_wall > 0:
                        break
            bot_wall = size - 1
            if "B" in closed:
                for r in range(size - 1, int(size * 0.55), -1):
                    if row_cov(r, in_l, in_r + 1) > 0.55:
                        bot_wall = r
                    elif bot_wall < size - 1:
                        break
            corner_pad = max(pad, round(size * 0.12))
            in_t = min(size - 2, top_wall + (corner_pad if "T" in closed else pad))
            in_b = max(in_t + 1, bot_wall - corner_pad) if "B" in closed else max(in_t + 1, int(size * 0.78))

            def check_v_wall(from_left: bool, want: bool) -> bool:
                w_start = w_end = -1
                rng = range(int(size * 0.40)) if from_left else range(size - 1, int(size * 0.60), -1)
                for c in rng:
                    if col_cov(c, in_t, in_b + 1) > 0.45:
                        if w_start < 0:
                            w_start = c
                        w_end = c
                    elif w_start >= 0:
                        break
                if w_start < 0:
                    return False
                runs_list: list[int] = []
                gaps_list: list[int] = []
                for r in range(in_t, in_b + 1):
                    c0 = c1 = -1
                    if from_left:
                        for c in range(max(0, w_start - 2), size):
                            if ink[r, c]:
                                if c0 < 0:
                                    c0 = c
                                c1 = c
                            elif c0 >= 0:
                                break
                        if 0 <= c0 <= w_end + 2:
                            runs_list.append(c1 - c0 + 1)
                            c2 = next((c for c in range(c1 + 1, size) if ink[r, c]), -1)
                            gaps_list.append(c2 - c1 - 1 if c2 >= 0 else size)
                    else:
                        for c in range(min(size - 1, w_start + 2), -1, -1):
                            if ink[r, c]:
                                if c0 < 0:
                                    c0 = c
                                c1 = c
                            elif c0 >= 0:
                                break
                        if c0 >= 0 and c0 >= w_end - 2:
                            runs_list.append(c0 - c1 + 1)
                            c2 = next((c for c in range(c1 - 1, -1, -1) if ink[r, c]), -1)
                            gaps_list.append(c1 - c2 - 1 if c2 >= 0 else size)
                if not runs_list:
                    return False
                s_runs = sorted(runs_list)
                wall_thick = min(s_runs[int(len(s_runs) * 0.4)] or 1, max(2, round(1.8 * stem / dx)))
                joined = max(runs_list) > max(wall_thick * 2.2, wall_thick + 4)
                eff_gap = 0.0 if joined else min(gaps_list) * dx
                return (joined or eff_gap <= touch_tol) if want else (not joined and eff_gap >= detach_tol)

            if "T" in closed and sides.top is not None and not check_h_wall(True, sides.top):
                return False
            if "B" in closed and sides.bottom is not None and not check_h_wall(False, sides.bottom):
                return False
            if "L" in closed and sides.left is not None and not check_v_wall(True, sides.left):
                return False
            if "R" in closed and sides.right is not None and not check_v_wall(False, sides.right):
                return False
        return True

    @staticmethod
    def _detach_sans_gu(inner: list[Contour], drop: float) -> bool:
        """Shorten the Sans stem and share the lost space around 一 without scaling 一 or 口."""
        if len(inner) < 3 or drop <= 0 or any(not len(c.light) or not len(c.heavy) for c in inner):
            return False
        shaft, bar, *mouth = sorted(inner, key=lambda c: c.light[:, 1].max(), reverse=True)
        if any(len(c.ops) != 4 or any(op not in ("moveTo", "lineTo") for op, *_ in c.ops) for c in (shaft, bar)):
            return False
        moves = []
        for master in ("light", "heavy"):
            upright, rail = getattr(shaft, master), getattr(bar, master)
            for points in (upright, rail):
                if len(points) != 4 or not (np.count_nonzero(points - np.roll(points, 1, axis=0), axis=1) == 1).all():
                    return False
            x0, y0 = upright.min(axis=0)
            x1, y1 = upright.max(axis=0)
            l, b = rail.min(axis=0)
            r, t = rail.max(axis=0)
            lip = max(getattr(c, master)[:, 1].max() for c in mouth)
            gap = (y1 - drop - lip - (t - b)) / 2
            if not (l < x0 < x1 < r and b < t and y0 <= lip and gap > 0):
                return False
            moves.append((upright, rail, y1, lip + gap - b))
        for upright, rail, tip, shift in moves:
            upright[upright[:, 1] == tip, 1] -= drop
            rail[:, 1] += shift
        return True

    def _adjust_native_ga(self, glyph: Part, node: Node) -> Part | None:
        """Adjust only separable inner contours of a native glyph to satisfy GA-IDS enclosure
        contact constraints, keeping the outer frame and surrounding components identical to bare."""
        items = self._collect_ga_nodes(node, glyph.box)
        if not items:
            return None
        stem = self.font.stem[0][0]
        touch_tol, detach_tol = 0.25 * stem, 0.40 * stem
        contours = [replace(c, light=c.light.copy(), heavy=c.heavy.copy()) for c in glyph.contours]
        changed = False
        placed_g = Placed(glyph, glyph.box, glyph.box, native=1.0, origin="")
        rings = _rings(glyph.contours, placed_g.contours())
        for op, contact, sub, local in items:
            if op not in ENCLOSE or contact.pairs:
                return None
            if contact.vector and not (len(contact.boundaries) == 1 and len(contact.vector) == 4):
                return None
            sx0, sy0, sx1, sy1 = sub
            sw, sh = sx1 - sx0, sy1 - sy0
            if not (sw > 0 and sh > 0):
                return None
            size = 96
            ink = fill(rings, size, sub)
            dx, dy = sw / size, sh / size
            closed = ENCLOSE[op]
            sides = contact.sides
            col_cov = lambda c, r0, r1: float(ink[r0:r1, c].sum()) / max(1, r1 - r0)
            row_cov = lambda r, c0, c1: float(ink[r, c0:c1].sum()) / max(1, c1 - c0)
            r_mid0, r_mid1 = int(size * 0.35), int(size * 0.85)
            leg_l = 0
            if "L" in closed:
                for c in range(int(size * 0.35)):
                    if col_cov(c, r_mid0, r_mid1) > 0.45:
                        leg_l = c
                    elif leg_l > 0:
                        break
            leg_r = size - 1
            if "R" in closed:
                for c in range(size - 1, int(size * 0.65), -1):
                    if col_cov(c, r_mid0, r_mid1) > 0.45:
                        leg_r = c
                    elif leg_r < size - 1:
                        break
            pad = max(2, round(size * 0.04))
            in_l = min(size - 2, leg_l + pad)
            in_r = max(in_l + 1, leg_r - pad)
            top_s = top_e = -1
            if "T" in closed:
                for r in range(int(size * 0.50)):
                    if row_cov(r, in_l, in_r + 1) > 0.55:
                        if top_s < 0:
                            top_s = r
                        top_e = r
                    elif top_s >= 0:
                        break
                if top_s < 0:
                    return None
            bot_s = bot_e = -1
            if "B" in closed:
                for r in range(size - 1, int(size * 0.50), -1):
                    if row_cov(r, in_l, in_r + 1) > 0.55:
                        if bot_s < 0:
                            bot_s = r
                        bot_e = r
                    elif bot_s >= 0:
                        break
                if bot_s < 0:
                    return None
            leg_lx = sx0 + (leg_l + 1) * dx if "L" in closed else sx0
            leg_rx = sx0 + leg_r * dx if "R" in closed else sx1
            wall_top_inner_y = sy1 - (top_e + 1) * dy if top_e >= 0 else sy1
            wall_top_outer_y = sy1 - top_s * dy if top_s >= 0 else sy1
            wall_bot_inner_y = sy1 - bot_e * dy if bot_e >= 0 else sy0
            wall_bot_outer_y = sy1 - (bot_s + 1) * dy if bot_s >= 0 else sy0
            if not (leg_rx > leg_lx and wall_top_inner_y > wall_bot_inner_y):
                return None

            inner_idx: list[int] = []
            ix0 = iy0 = float("inf")
            ix1 = iy1 = float("-inf")
            for idx, c in enumerate(contours):
                cx0, cy0 = float(c.light[:, 0].min()), float(c.light[:, 1].min())
                cx1, cy1 = float(c.light[:, 0].max()), float(c.light[:, 1].max())
                if (cx0 >= leg_lx - 0.15 * stem and cx1 <= leg_rx + 0.15 * stem
                        and cy1 <= wall_top_outer_y + 0.15 * stem and cy0 >= wall_bot_outer_y - 0.15 * stem):
                    inner_idx.append(idx)
                    ix0, iy0 = min(ix0, cx0), min(iy0, cy0)
                    ix1, iy1 = max(ix1, cx1), max(iy1, cy1)
            open_w, open_h = leg_rx - leg_lx, wall_top_inner_y - wall_bot_inner_y
            if not inner_idx or len(inner_idx) == len(contours) or ix1 - ix0 < 0.30 * open_w or iy1 - iy0 < 0.35 * open_h:
                if "T" not in closed or sides.top is not False:
                    return None
                merged_idx = -1
                for idx, c in enumerate(contours):
                    cx0, cy0 = float(c.light[:, 0].min()), float(c.light[:, 1].min())
                    cx1, cy1 = float(c.light[:, 0].max()), float(c.light[:, 1].max())
                    if cx0 < leg_lx and cx1 > leg_rx and cy1 >= wall_top_outer_y:
                        merged_idx = idx
                        break
                if merged_idx < 0:
                    return None
                # Split the merged stem at the ends of the ceiling underside.
                merged = contours[merged_idx]
                for a, b in self._bar_gaps(merged, stem):
                    inner = self._contour_arc(merged, a, b)
                    l, bottom = inner.light.min(axis=0)
                    r, top = inner.light.max(axis=0)
                    if (wall_top_inner_y - top >= detach_tol or top - wall_top_inner_y > 0.5 * stem
                            or min(inner.light[0, 1], inner.light[-1, 1]) < top - 0.45 * stem
                            or l < leg_lx or r > leg_rx or bottom < wall_bot_outer_y - 0.15 * stem
                            or r - l < 0.25 * open_w or top - bottom < 0.30 * open_h):
                        continue
                    contours[merged_idx] = self._contour_arc(merged, b, a)
                    inner_idx.append(len(contours))
                    contours.append(inner)
                    ix0, ix1 = min(ix0, l), max(ix1, r)
                    iy0, iy1 = min(iy0, bottom), max(iy1, top)
                    break
                else:
                    return None

            ib = (ix0, iy0, ix1, iy1)
            style_name = getattr(getattr(self.font, "style", None), "name", None)
            if (style_name not in (None, "sans") and "T" in closed and sides.top is True
                    and (ib[3] < wall_top_inner_y - touch_tol or ib[3] > wall_top_outer_y)
                    and not ("B" in closed and sides.bottom is True)
                    and not ("L" in closed and sides.left is True)
                    and not ("R" in closed and sides.right is True)):
                target_top_y = min(wall_top_outer_y - 0.15 * stem, wall_top_inner_y + 0.45 * stem)
                if self._replace_stem_top(contours, inner_idx, target_top_y, stem, True):
                    changed = True
                    ib = (*ib[:3], target_top_y)
            nx0, ny0, nx1, ny1 = ib
            gap_y, gap_x = max(0.09 * sh, 1.0 * stem), max(0.07 * sw, 0.9 * stem)
            detach_top_cap = False
            if "T" in closed and sides.top is not None:
                if sides.top:
                    if ib[3] < wall_top_inner_y - touch_tol or ib[3] > wall_top_outer_y:
                        ny1 = min(wall_top_outer_y - 0.15 * stem, wall_top_inner_y + 0.50 * stem)
                elif wall_top_inner_y - ib[3] < detach_tol:
                    ny1 = wall_top_inner_y - gap_y
                    detach_top_cap = style_name not in (None, "sans")
            if "B" in closed and sides.bottom is not None:
                if sides.bottom:
                    if ib[1] > wall_bot_inner_y + touch_tol:
                        ny0 = max(wall_bot_outer_y + 0.15 * stem, wall_bot_inner_y - 0.50 * stem)
                elif ib[1] - wall_bot_inner_y < detach_tol:
                    ny0 = max(ny0, wall_bot_inner_y + gap_y)
            if "L" in closed and sides.left is not None:
                if sides.left:
                    if ib[0] > leg_lx + touch_tol:
                        nx0 = max(sx0 + 0.15 * stem, leg_lx - 0.50 * stem)
                elif ib[0] - leg_lx < touch_tol:
                    nx0 = max(nx0, leg_lx + gap_x)
            if "R" in closed and sides.right is not None:
                if sides.right:
                    if ib[2] < leg_rx - touch_tol:
                        nx1 = min(sx1 - 0.15 * stem, leg_rx + 0.50 * stem)
                elif leg_rx - ib[2] < touch_tol:
                    nx1 = min(nx1, leg_rx - gap_x)
            if (nx0, ny0, nx1, ny1) == ib:
                continue
            if not (nx1 - nx0 > 0.15 * open_w and ny1 - ny0 > 0.15 * open_h):
                return None
            hook_rise = 0.0
            if (op == "⿵" and sides.top is False and ny1 < ib[3] and (nx0, ny0, nx1) == ib[:3]
                    and key(strip_ga(local)) == "⿵冂古"):
                drop = ib[3] - wall_top_inner_y + 0.55 * stem
                if style_name == "sans" and self._detach_sans_gu([contours[i] for i in inner_idx], drop):
                    changed = True
                    continue
                # The heavy hook rises by another horizontal stroke increment. Hold the tip fixed.
                if style_name == "serif":
                    ny0 += 0.35 * stem
                    ny1 += 0.35 * stem
                    hook_rise = min(0.15 * (ny1 - ny0), max(0.0, self.font.stem[1][1] - self.font.stem[1][0]))
            sx = (nx1 - nx0) / max(ib[2] - ib[0], 1.0)
            sy = (ny1 - ny0) / max(ib[3] - ib[1], 1.0)
            # Find shoulders before compression so the cap follows both side corrections.
            if detach_top_cap:
                self._replace_stem_top(contours, inner_idx, ib[3], stem, False, sx / sy)
            for idx in inner_idx:
                c = contours[idx]
                for arr in (c.light, c.heavy):
                    arr[:, 0] = nx0 + (arr[:, 0] - ib[0]) * sx
                    y = ny0 + (arr[:, 1] - ib[1]) * sy
                    if hook_rise and arr is c.heavy:
                        y += hook_rise * (ib[3] - arr[:, 1]) / (ib[3] - ib[1])
                    arr[:, 1] = y
            changed = True
        return Part(contours) if changed else None

    @staticmethod
    def _bar_gaps(c: Contour, stem: float) -> Iterator[tuple[int, int]]:
        """Pairs of nearly level corners where a stem interrupts a horizontal stroke.
        Leave short bevels on the discarded head. Use the same indices in both masters."""
        points = [pts[-1] for _, pts in _segments(c.ops, c.light)]
        n = len(points)
        arms = {}
        for i, p in enumerate(points):
            dx, dy = points[(i + 1) % n] - p
            if abs(dx) >= 0.45 * stem and abs(dy) <= 0.4 * abs(dx):
                arms[i] = dx
        for i, incoming in arms.items():
            a = (i + 1) % n
            for b, outgoing in arms.items():
                dx, dy = points[b] - points[a]
                if (incoming * outgoing > 0 and dx * incoming > 0
                        and 0.3 * stem <= abs(dx) <= 1.8 * stem and abs(dy) < 0.45 * stem):
                    yield a, b

    @staticmethod
    def _contour_arc(c: Contour, start: int, end: int) -> Contour:
        """Keep the original curves along a directed arc, including across closePath."""
        def arc(points: np.ndarray) -> list[tuple[str, list[np.ndarray]]]:
            path = _segments(c.ops, points)
            out = [("M", [path[start][1][-1]])]
            i = start
            while i != end:
                i = (i + 1) % len(path)
                out.append(("L", path[i][1]) if path[i][0] == "M" else path[i])
            return out

        light = arc(c.light)
        names = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo", "C": "curveTo"}
        return replace(c, ops=[(names[op], len(pts), False) for op, pts in light],
                       light=np.vstack([pts for _, pts in light]), heavy=np.vstack([pts for _, pts in arc(c.heavy)]))

    def _stem_body(self, c: Contour, stem: float) -> Contour | None:
        """The open body runs between the two shoulders, or the foot of a separate vertical."""
        x0, y0 = c.light.min(axis=0)
        x1, y1 = c.light.max(axis=0)
        # A separate upright can have a flared entry (Serif 古). Find the foot
        # between its two long vertical sides independently of the head.
        if x1 - x0 <= 2.4 * stem and y1 - y0 > 2 * (x1 - x0):
            path = _segments(c.ops, c.light)
            p = [pts[-1] for _, pts in path]
            n = len(p)
            for i in range(n):
                j = (i + 1) % n
                prev, after = p[i - 1], p[(j + 1) % n]
                if (p[i][1] == p[j][1] == y0 and p[i][0] != p[j][0]
                        and p[i][0] == prev[0] and p[j][0] == after[0] and min(prev[1], after[1]) > (y0 + y1) / 2
                        and all(path[k][0] in ("M", "L") for k in (i, j, (j + 1) % n))):
                    return self._contour_arc(c, i, j)
        for a, b in self._bar_gaps(c, stem):
            head = self._contour_arc(c, a, b).light
            l, bottom = head.min(axis=0)
            r, top = head.max(axis=0)
            if (top != y1 or r - l > 2.4 * stem or top - bottom < 0.5 * stem
                    or bottom < min(head[0, 1], head[-1, 1]) - 0.15 * stem):
                continue
            body = self._contour_arc(c, b, a)
            if body.light[:, 1].max() <= top - 0.2 * stem:
                return body
        return None

    @staticmethod
    def _stroke_entry(shu: Contour, body: np.ndarray, top: float, aspect: float) -> np.ndarray | None:
        """Map the two intersections of 丨 with a shaft cut to the body's two walls."""
        rings = _rings([shu], [shu.light], 12)
        if not rings:
            return None
        flat = rings[0]
        low, high = flat[:, 1].min(), flat[:, 1].max()
        cut = high - 0.14 * (high - low)
        above = flat[:, 1] > cut
        starts = np.flatnonzero(above & ~np.roll(above, 1))
        if len(starts) != 1:
            return None
        pts = np.roll(flat, -int(starts[0]), axis=0)
        n = int(above.sum())

        def hit(a: np.ndarray, b: np.ndarray) -> tuple[float, float]:
            return a[0] + (cut - a[1]) * (b[0] - a[0]) / (b[1] - a[1]), cut

        arc = np.vstack([hit(pts[-1], pts[0]), pts[:n], hit(pts[n - 1], pts[n])])
        left, right = sorted((arc[0, 0], arc[-1, 0]))
        start, end = body[-1, 0], body[0, 0]
        room = top - max(body[-1, 1], body[0, 1])
        if right - left <= 1 or abs(end - start) <= 1 or room <= 1:
            return None
        if (end - start) * (arc[-1, 0] - arc[0, 0]) < 0:
            arc = arc[::-1]
        sx = abs(end - start) / (right - left)
        arc[:, 0] = min(start, end) + (arc[:, 0] - left) * sx
        # Fit each side to its shoulder on a sloping crossbar.
        t = np.clip((arc[:, 0] - start) / (end - start), 0, 1)
        base = body[-1, 1] + t * (body[0, 1] - body[-1, 1])
        arc[:, 1] = top + (arc[:, 1] - high) * np.minimum(sx * aspect, (top - base) / (high - cut))
        return arc

    def _replace_stem_top(self, contours: list[Contour], indices: list[int], top: float, stem: float, attach: bool,
                          aspect: float = 1.0) -> bool:
        if not indices:
            return False
        highest = max(contours[i].light[:, 1].max() for i in indices)
        candidates = [i for i in indices if contours[i].light[:, 1].max() == highest]
        if len(candidates) != 1:
            return False
        idx = candidates[0]
        body = self._stem_body(contours[idx], stem)
        if body is None or top <= max(body.light[0, 1], body.light[-1, 1], body.heavy[0, 1], body.heavy[-1, 1]):
            return False
        if attach:
            light = np.array([[body.light[-1, 0], top], [body.light[0, 0], top]])
            heavy = np.array([[body.heavy[-1, 0], top], [body.heavy[0, 0], top]])
        else:
            if "丨" in self.exclude:
                return False
            shu = self.font.glyph("丨")
            if shu is None or not shu.contours:
                return False
            light = self._stroke_entry(shu.contours[0], body.light, top, aspect)
            heavy = self._stroke_entry(shu.contours[0], body.heavy, top, aspect)
            if light is None or heavy is None:
                return False
        contours[idx] = replace(body, ops=body.ops + [("lineTo", 1, False)] * len(light),
                                light=np.vstack([body.light, light]), heavy=np.vstack([body.heavy, heavy]))
        return True

    def _apply_contact(self, op: str, groups: list[list[Placed]], frame_of: Box, contact: ContactSpec) -> None:
        """Apply GA-IDS [@…] contact geometry to placed operand groups (`[outer, inner]` or `[a, b]`)."""
        if len(groups) < 2 or not groups[0] or not groups[1]:
            return
        stem = self.font.stem[0][0]
        fw, fh = frame_of[2] - frame_of[0], frame_of[3] - frame_of[1]
        if not (fw > 0 and fh > 0):
            return
        sides = contact.sides
        def _box_union(parts: list[Placed]) -> Box:
            return (
                min(p.target[0] for p in parts),
                min(p.target[1] for p in parts),
                max(p.target[2] for p in parts),
                max(p.target[3] for p in parts),
            )

        if op in ENCLOSE:
            outer, inner = groups[0], groups[1]
            ob = _box_union(outer)
            ib = _box_union(inner)
            ow, oh = ob[2] - ob[0], ob[3] - ob[1]
            if not (ow > 0 and oh > 0 and ib[2] > ib[0] and ib[3] > ib[1]):
                return
            closed = ENCLOSE[op]
            size = 96
            rings = [r for p in outer for r in _rings(p.part.contours, p.contours())]
            ink = fill(rings, size, ob)
            dx, dy = ow / size, oh / size
            col_of = lambda x: max(0, min(size - 1, int((x - ob[0]) / dx)))
            row_of = lambda y: max(0, min(size - 1, int((ob[3] - y) / dy)))
            cx_mid, cx_span = (ib[0] + ib[2]) / 2, (ib[2] - ib[0]) * 0.25
            cx0, cx1 = col_of(cx_mid - cx_span), col_of(cx_mid + cx_span)
            ry_mid, ry_span = (ib[1] + ib[3]) / 2, (ib[3] - ib[1]) * 0.25
            ry0, ry1 = row_of(ry_mid + ry_span), row_of(ry_mid - ry_span)
            has_row = lambda r: bool(ink[r, cx0:cx1 + 1].any())
            has_col = lambda c: bool(ink[ry0:ry1 + 1, c].any())

            nx0, ny0, nx1, ny1 = ib
            gap_y = max(0.09 * fh, 1.0 * stem)
            gap_x = max(0.07 * fw, 0.9 * stem)
            touch_tol, detach_tol = 0.25 * stem, 0.40 * stem

            if "T" in closed and sides.top is not None:
                r_inner = r_outer = -1
                for r in range(int(size * 0.45), -1, -1):
                    if has_row(r):
                        if r_inner < 0:
                            r_inner = r
                        r_outer = r
                    elif r_inner >= 0:
                        break
                wall_inner_y = ob[3] - (r_inner + 1) * dy if r_inner >= 0 else ob[3] - stem
                wall_outer_y = ob[3] - r_outer * dy if r_outer >= 0 else ob[3]
                if sides.top:
                    if ib[3] < wall_inner_y - touch_tol or ib[3] > wall_outer_y:
                        target_top_y = min(wall_outer_y - 0.15 * stem, wall_inner_y + 0.45 * stem)
                        style_name = getattr(getattr(self.font, "style", None), "name", None)
                        extended = False
                        if (style_name not in (None, "sans") and len(inner) == 1
                                and not ("B" in closed and sides.bottom is True)
                                and not ("L" in closed and sides.left is True)
                                and not ("R" in closed and sides.right is True)):
                            part = inner[0]
                            sx0, sy0, sx1, sy1 = part.source
                            tx0, ty0, tx1, ty1 = part.target
                            scale_x = (tx1 - tx0) / max(sx1 - sx0, 1.0)
                            scale_y = (ty1 - ty0) / max(sy1 - sy0, 1.0)
                            local_target_y = sy0 + (target_top_y - ty0) / max(scale_y, 1e-6)
                            local_stem = stem / max(scale_x, 1e-6)
                            next_contours = [replace(c, light=c.light.copy(), heavy=c.heavy.copy()) for c in part.part.contours]
                            if self._replace_stem_top(next_contours, list(range(len(next_contours))), local_target_y, local_stem, True):
                                part.part = Part(next_contours)
                                extended = True
                        if not extended:
                            ny1 = min(wall_outer_y - 0.15 * stem, wall_inner_y + 0.50 * stem)
                elif wall_inner_y - ib[3] < detach_tol:
                    ny1 = wall_inner_y - gap_y
                    if "B" not in closed and ny1 - ny0 < 0.72 * (ib[3] - ib[1]):
                        ny0 = max(ob[1] + 0.04 * oh, ny1 - 0.72 * (ib[3] - ib[1]))

            if "B" in closed and sides.bottom is not None:
                r_inner = r_outer = -1
                for r in range(int(size * 0.55), size):
                    if has_row(r):
                        if r_inner < 0:
                            r_inner = r
                        r_outer = r
                    elif r_inner >= 0:
                        break
                wall_inner_y = ob[3] - r_inner * dy if r_inner >= 0 else ob[1] + stem
                wall_outer_y = ob[3] - (r_outer + 1) * dy if r_outer >= 0 else ob[1]
                if sides.bottom:
                    if ib[1] > wall_inner_y + touch_tol or ib[1] < wall_outer_y:
                        ny0 = max(wall_outer_y + 0.15 * stem, wall_inner_y - 0.50 * stem)
                elif ib[1] - wall_inner_y < detach_tol:
                    ny0 = max(ny0, wall_inner_y + gap_y)

            if "L" in closed and sides.left is not None:
                c_inner = c_outer = -1
                for c in range(int(size * 0.45), -1, -1):
                    if has_col(c):
                        if c_inner < 0:
                            c_inner = c
                        c_outer = c
                    elif c_inner >= 0:
                        break
                wall_inner_x = ob[0] + (c_inner + 1) * dx if c_inner >= 0 else ob[0] + stem
                wall_outer_x = ob[0] + c_outer * dx if c_outer >= 0 else ob[0]
                if sides.left:
                    if ib[0] > wall_inner_x + touch_tol or ib[0] < wall_outer_x:
                        nx0 = max(wall_outer_x + 0.15 * stem, wall_inner_x - 0.50 * stem)
                elif ib[0] - wall_inner_x < detach_tol:
                    nx0 = max(nx0, wall_inner_x + gap_x)

            if "R" in closed and sides.right is not None:
                c_inner = c_outer = -1
                for c in range(int(size * 0.55), size):
                    if has_col(c):
                        if c_inner < 0:
                            c_inner = c
                        c_outer = c
                    elif c_inner >= 0:
                        break
                wall_inner_x = ob[0] + c_inner * dx if c_inner >= 0 else ob[2] - stem
                wall_outer_x = ob[0] + (c_outer + 1) * dx if c_outer >= 0 else ob[2]
                if sides.right:
                    if ib[2] < wall_inner_x - touch_tol or ib[2] > wall_outer_x:
                        nx1 = min(wall_outer_x - 0.15 * stem, wall_inner_x + 0.50 * stem)
                elif wall_inner_x - ib[2] < detach_tol:
                    nx1 = min(nx1, wall_inner_x - gap_x)

            if (nx0, ny0, nx1, ny1) == ib:
                return

            if nx1 - nx0 > 0.15 * fw and ny1 - ny0 > 0.15 * fh:
                next_box = (nx0, ny0, nx1, ny1)
                for p in inner:
                    p.target = mapped(p.target, ib, next_box)
            return

        if op == "⿰":
            left, right = groups[0], groups[1]
            lb = _box_union(left)
            rb = _box_union(right)
            gap_x = max(0.10 * fw, 1.2 * stem)
            pair_bits = (
                "".join("1" if any(j == idx for _, j in contact.pairs) else "?" for idx in range(len(right[0].part.contours)))
                if contact.pairs and len(right) == 1 else None
            )
            active_vec = contact.vector or pair_bits
            if active_vec and len(right) == 1 and len(right[0].part.contours) == len(active_vec):
                part = right[0]
                drawn = part.contours()
                order = sorted(
                    range(len(drawn)),
                    key=lambda idx: float(drawn[idx][:, 1].mean()) if len(drawn[idx]) else 0.0,
                    reverse=True,
                )
                sx0, _, sx1, _ = part.source
                tx0, _, tx1, _ = part.target
                scale_x = (tx1 - tx0) / max(sx1 - sx0, 1.0)
                new_contours = list(part.part.contours)
                for k, idx in enumerate(order):
                    bit = active_vec[k]
                    if bit not in ("0", "1") or not len(drawn[idx]):
                        continue
                    min_x = float(drawn[idx][:, 0].min())
                    max_x = float(drawn[idx][:, 0].max())
                    want_x = lb[2] - 0.35 * stem if bit == "1" else max(min_x, lb[2] + gap_x)
                    span = max_x - min_x
                    if not (span > 0) or max_x - want_x < 0.15 * fw:
                        continue
                    c = new_contours[idx]
                    def _shift_pts(arr):
                        out = arr.copy()
                        x_drawn = tx0 + (out[:, 0] - sx0) * scale_x
                        t = np.clip((max_x - x_drawn) / span, 0.0, 1.0)
                        next_drawn = x_drawn + (want_x - min_x) * t
                        out[:, 0] = sx0 + (next_drawn - tx0) / scale_x
                        return out
                    new_light = _shift_pts(c.light)
                    new_heavy = _shift_pts(c.heavy) if c.heavy is not LATER else LATER
                    new_contours[idx] = Contour(
                        c.ops,
                        new_light,
                        new_heavy,
                        c.width,
                        foreign=c.foreign,
                        scaled=c.scaled,
                        kindred=c.kindred,
                        upright=c.upright,
                    )
                part.part = Part(new_contours)
                return
            if sides.left is True or sides.right is True:
                next_left = lb[2] - 0.35 * stem
                if rb[2] - next_left > 0.15 * fw:
                    next_box = (next_left, rb[1], rb[2], rb[3])
                    for p in right:
                        p.target = mapped(p.target, rb, next_box)
            elif sides.left is False and sides.right is False:
                next_left = max(rb[0], lb[2] + gap_x)
                if rb[2] - next_left > 0.15 * fw:
                    next_box = (next_left, rb[1], rb[2], rb[3])
                    for p in right:
                        p.target = mapped(p.target, rb, next_box)
            return

        if op == "⿱":
            top, bottom = groups[0], groups[1]
            tb = _box_union(top)
            bb = _box_union(bottom)
            gap_y = max(0.10 * fh, 1.2 * stem)
            def _shift_y(grp: list[Placed], dy: float) -> None:
                for p in grp:
                    p.target = (p.target[0], p.target[1] + dy, p.target[2], p.target[3] + dy)
            if sides.top is True or sides.bottom is True:
                dy = (tb[1] + 0.35 * stem) - bb[3]
                if abs(dy) > 1.0:
                    _shift_y(bottom, dy)
            elif sides.top is False and sides.bottom is False:
                want_top = tb[1] - gap_y
                if bb[3] > want_top:
                    dy = max(frame_of[1] - bb[1], want_top - bb[3])
                    if dy < 0:
                        _shift_y(bottom, dy)
                    remaining = (tb[1] - gap_y) - (bb[3] + dy)
                    if remaining < 0:
                        up = min(frame_of[3] - tb[3], -remaining)
                        if up > 0:
                            _shift_y(top, up)
            return

        if op in ("⿳", "⿲") and len(groups) == 3 and groups[2]:
            if len(contact.boundaries) == 2:
                b_specs = contact.boundaries
            elif sides.top is True:
                b_specs = ("1", "1")
            elif sides.top is False:
                b_specs = ("0", "0")
            else:
                return
            vertical = op == "⿳"
            gap = max(0.08 * (fh if vertical else fw), 1.0 * stem)
            def _shift(grp: list[Placed], d: float) -> None:
                for p in grp:
                    p.target = (
                        (p.target[0], p.target[1] + d, p.target[2], p.target[3] + d)
                        if vertical else
                        (p.target[0] + d, p.target[1], p.target[2] + d, p.target[3])
                    )
            ba = _box_union(groups[0])
            bb = _box_union(groups[1])
            bc = _box_union(groups[2])
            if b_specs[0] == "1":
                d = (bb[3] - 0.35 * stem) - ba[1] if vertical else (bb[0] + 0.35 * stem) - ba[2]
                _shift(groups[0], d)
            elif b_specs[0] == "0":
                d = (
                    max(0.0, min(frame_of[3] - ba[3], (bb[3] + gap) - ba[1]))
                    if vertical else
                    min(0.0, max(frame_of[0] - ba[0], (bb[0] - gap) - ba[2]))
                )
                if d:
                    _shift(groups[0], d)
            elif not vertical and len(b_specs[0]) > 1 and len(groups[1]) == 1 and len(groups[1][0].part.contours) == len(b_specs[0]):
                sub = ContactSpec(contact.raw, contact.flags, contact.sides, b_specs[0], (b_specs[0],), contact.pairs)
                self._apply_contact("⿰", [groups[0], groups[1]], frame_of, sub)
            if b_specs[1] == "1":
                d = (bb[1] + 0.35 * stem) - bc[3] if vertical else (bb[2] - 0.35 * stem) - bc[0]
                _shift(groups[2], d)
            elif b_specs[1] == "0":
                d = (
                    min(0.0, max(frame_of[1] - bc[1], (bb[1] - gap) - bc[3]))
                    if vertical else
                    max(0.0, min(frame_of[2] - bc[2], (bb[2] + gap) - bc[0]))
                )
                if d:
                    _shift(groups[2], d)
            elif not vertical and len(b_specs[1]) > 1 and len(groups[2]) == 1 and len(groups[2][0].part.contours) == len(b_specs[1]):
                sub = ContactSpec(contact.raw, contact.flags, contact.sides, b_specs[1], (b_specs[1],), contact.pairs)
                self._apply_contact("⿰", [groups[1], groups[2]], frame_of, sub)


#: The room between a lying bent stroke and the part under it, in stems, how far that part grows, the
#: share of it the stroke spans, how far its last leg reaches into the bar, in stems, and how far ink may
#: stand over that bar, in the width of a level stroke.
WAVE_GAP, WAVE_GROWTH, WAVE_WIDTH, WAVE_REACH, WAVE_LEVEL = 0.8, 1.7, 0.88, 0.08, 0.4


def _first_ink(column: np.ndarray) -> int:
    """The first row holding ink, or the number of rows."""
    rows = np.flatnonzero(column)
    return int(rows[0]) if len(rows) else len(column)


def _top_bar(group: list[Placed]) -> tuple[float, float, float, float, float, float] | None:
    """The first bar of `group` from the top that runs across most of it: its ends, its top edge, and
    the top of the ink at its right end, for a bar may slant. None where that is no stroke of its own:
    the heads of two parts side by side (福), or the lid of a box (是). Last, how far ink stands over the
    bar (the dot of 康)."""
    size, box = 256, _ink_box(group)
    mask = fill([ring for p in group for ring in _rings(p.part.contours, p.contours())], size, box)
    deep = math.floor(size * 0.11 + 0.5)

    def across(k: int) -> tuple[int, int, int, int] | None:
        columns = np.flatnonzero(mask[k:k + deep].any(axis=0))
        if len(columns) < size * 0.45:
            return None
        first, last = int(columns[0]), int(columns[-1])
        gap = int(np.diff(columns).max()) - 1
        return (k, first, last, gap) if len(columns) >= (last - first) * 0.9 else None

    for k in range(size):
        bar = across(k)
        if bar is None:
            continue
        for d in range(1, int(size * 0.12) + 1):
            following = across(k + d) if k + d < size else None
            if following and following[2] - following[1] > bar[2] - bar[1]:
                bar = following
        row, first, last, gap = bar
        edge = max(first, math.floor(last - size * 0.03 + 0.5))
        below = np.flatnonzero(mask[k:, edge])
        right = k + int(below[0]) if len(below) else size
        # The side of a box, at either end, can stand a little in from the corner of its lid.
        longest = 0
        for i in range(first, edge + 1):
            if first + size * 0.1 < i < math.floor(last - size * 0.1 + 0.5):
                continue
            start = right if i == edge else _first_ink(mask[:, i])
            clear = np.flatnonzero(~mask[start:, i].astype(bool))
            longest = max(longest, int(clear[0]) if len(clear) else size - start)
        if gap > size * 0.02 or longest > size * 0.2:
            return None
        # The top edge along the bar against the line between its ends, which passes over a slant and over
        # the triangle at its right end: what rises above it stands on the bar.
        def at(t: float) -> int:
            return math.floor(first + (last - first) * t)

        def level(low: float, high: float) -> int:
            tops = sorted(_first_ink(mask[:, i]) for i in range(at(low), at(high) + 1))
            return tops[len(tops) >> 1]

        start, end, left, far = at(0.05), at(0.84), level(0.05, 0.18), level(0.74, 0.84)
        rise = 0.0
        for i in range(start, last + 1):
            top = _first_ink(mask[:, i])
            over = left + (far - left) * (i - start) / max(1, end - start) - top
            # Over the right end only what stands free of the bar counts: the triangle there is the bar's own.
            if i > end:
                clear = np.flatnonzero(~mask[top:, i].astype(bool))
                if (int(clear[0]) if len(clear) else size - top) >= over:
                    continue
            rise = max(rise, over)

        def x(i: int) -> float:
            return box[0] + (box[2] - box[0]) * i / size

        def y(i: int) -> float:
            return box[3] - (box[3] - box[1]) * i / size

        return x(first), y(row + deep), x(last + 1), y(row), y(right), (box[3] - box[1]) * rise / size
    return None


def _fit_under_cover(op: str, children: list[Node], groups: list[list[Placed]]) -> None:
    """A horizontal bar just under an open canopy cover (宀, 冖, 穴) is drawn at `COVER_BAR` of
    the cover's width, centred on it: 定's 疋 bar and 甍's 瓦 bar are about 0.70 and 0.72 of the
    cover in the font, where a full-width donor cut overshoots both sides. 雨 is excluded because
    it is a filled crown whose lower parts (雫, 雼, 需) keep their natural bar width."""
    canopy = canopy_covers()
    if op == "⿱":
        pairs = [(0, 1)] if isinstance(children[0], str) and children[0] in canopy else []
    elif op == "⿳":
        pairs = [(i, i + 1) for i in (0, 1) if i + 1 < len(children)
                 and isinstance(children[i], str) and children[i] in canopy]
    else:
        pairs = []
    if op == "⿳" and len(groups) >= 3 and isinstance(children[0], str) and children[1] == "冖":
        # A cover in the middle closes on the part above it too; the lower parts move with it.
        above, cover = groups[0], groups[1]
        a, b = _ink_box(above), _ink_box(cover)
        gap = a[1] - b[3]
        if (b[2] - b[0]) >= 0.9 * (a[2] - a[0]) and gap > COVER_GAP:
            shift = min(gap - COVER_GAP, 0.25 * (b[3] - b[1]))
            if shift > 0:
                for group in groups[1:]:
                    for placed in group:
                        placed.target = (placed.target[0], placed.target[1] + shift,
                                         placed.target[2], placed.target[3] + shift)
    for above, below in pairs:
        cover, lower = groups[above], groups[below]
        if not cover or not lower:
            continue
        cover_box = (min(p.target[0] for p in cover), min(p.target[1] for p in cover),
                     max(p.target[2] for p in cover), max(p.target[3] for p in cover))
        lower_box = (min(p.target[0] for p in lower), min(p.target[1] for p in lower),
                     max(p.target[2] for p in lower), max(p.target[3] for p in lower))
        width, height = lower_box[2] - lower_box[0], lower_box[3] - lower_box[1]
        if width <= 0 or height <= 0:
            continue
        for placed in lower:
            drawn = [(*points.min(axis=0), *points.max(axis=0)) for points in placed.contours()]
            def within(a, b):
                return a[0] > b[0] and a[1] > b[1] and a[2] < b[2] and a[3] < b[3]

            flat = [x1 - x0 >= 0.5 * width and y1 - y0 <= 0.2 * width and y1 >= lower_box[3] - 0.12 * height
                    for x0, y0, x1, y1 in drawn]
            # A flat contour with another inside it is the frame of a squashed box head (罒 over 維
            # in 羅): neither it nor its counters make a bar, and narrowing one alone parts them.
            frames = [box for i, box in enumerate(drawn)
                      if flat[i] and any(j != i and within(o, box) for j, o in enumerate(drawn))]
            best = None
            for index, (contour, box) in enumerate(zip(placed.part.contours, drawn)):
                if not flat[index] or any(frame is box or within(box, frame) for frame in frames):
                    continue
                x0, _, x1, _ = box
                w = x1 - x0
                if best is None or w > best[0]:
                    best = (w, contour, x0, x1, (x0 + x1) / 2)
            if best is None:
                continue
            bar_width, contour, _, _, bar_centre = best
            cover_width = cover_box[2] - cover_box[0]
            want = COVER_BAR * cover_width
            if cover_width <= 0 or bar_width <= 0 or want >= bar_width:
                continue
            factor = want / bar_width
            source = contour.light
            source_centre = (source[:, 0].min() + source[:, 0].max()) / 2
            scale = (placed.target[2] - placed.target[0]) / max(placed.source[2] - placed.source[0], 1)
            shift = ((cover_box[0] + cover_box[2]) / 2 - bar_centre) / scale
            move = lambda points, source_centre=source_centre, shift=shift, factor=factor: np.column_stack([
                source_centre + shift + (points[:, 0] - source_centre) * factor, points[:, 1]])
            replacement = Contour(contour.ops, move(contour.light), move(contour.heavy), contour.width,
                                  kindred=contour.kindred, foreign=contour.foreign, scaled=contour.scaled)
            contours = [replacement if c is contour else c for c in placed.part.contours]
            placed.part = Part(contours)
            break
        cover_ink = _ink_box(cover)
        lower_ink = _ink_box(lower)
        gap = cover_ink[1] - lower_ink[3]
        if (op == "⿳" and cover is groups[1] and isinstance(children[1], str)
                and children[1] == "冖"
                and (lower_ink[2] - lower_ink[0]) >= 0.9 * (cover_ink[2] - cover_ink[0])
                and gap > COVER_GAP):
            shift = min(gap - COVER_GAP, 0.25 * (lower_ink[3] - lower_ink[1]))
            for placed in lower:
                placed.target = (placed.target[0], placed.target[1] + shift,
                                 placed.target[2], placed.target[3] + shift)


def _enclosure_run(node: Node) -> tuple[Node, list[tuple[str, Node]]] | None:
    """A run of enclosures nested down their first operand (⿸⿹丅ab): the innermost frame and each
    enclosure's operator and held operand, from the frame outwards. None where the node is no such
    run of two or more, a corner carries a modifier, or the frame is a stroke chain."""
    if not isinstance(node, tuple) or node[0] not in ENCLOSURES or not isinstance(node[1], tuple):
        return None
    slots = []
    while isinstance(node, tuple):
        if node[0] not in ENCLOSURES or len(node) != 3 or isinstance(node, Noted):
            return None
        slots.append((node[0], node[2]))
        node = node[1]
    if node.startswith("#("):
        return None
    return node, slots[::-1]


def _open_frames(node: Node) -> list[str] | None:
    """The frames that `node` sets in a row, all open to one side, or None for any other node."""
    if node in ("冂", "⺆", "𦉫", "凵"):
        return [node]
    if not isinstance(node, tuple) or isinstance(node, Noted) or node[0] not in ("⿰", "⿲"):
        return None
    rows = [_open_frames(child) for child in node[1:]]
    if any(row is None for row in rows):
        return None
    row = [ch for frames in rows for ch in frames]
    return row if len({ch == "凵" for ch in row}) == 1 else None


def _barred_frame_parts(children: list[Node]) -> tuple[list[str], int, bool, str | None] | None:
    """An overlay's operands read as frames crossed by bars: the frames, how many bars, whether the
    bars are written first, and the operand that is such frames and bars already (册), whose own bars
    are counted. None for any other pair."""
    if len(children) != 2:
        return None
    for at in (0, 1):
        count = BAR_COUNTS.get(children[at], 0) if isinstance(children[at], str) else 0
        if not count:
            continue
        other = children[1 - at]
        known = BARRED_CHARACTERS.get(other) if isinstance(other, str) else None
        if known is not None and count + known[1] <= 3:
            return known[0], count + known[1], at == 0, other
        frames = _open_frames(other)
        if frames:
            return frames, count, at == 0, None
    return None


#: Bodies made of bars that two stems pierce between their sides (⿻𫜹⿰丨丨, the middle of 𭵄): where the
#: stems stand, as shares of the body's width, and how far they run past its top and foot, as shares of
#: the height. Those of a closed body stop on its lowest bar. Read off GlyphWiki's 𭵄, 𠙐, 𬻇, 覀, 𠀎.
BARRED_BODIES = {
    "𫜹": ((0.36, 0.67), 0.2, 0.0),
    "彐": ((0.36, 0.67), 0.2, 0.0),
    "⺕": ((0.31, 0.6), 0.2, 0.0),
    "口": ((0.35, 0.65), 0.0, 0.0),
    "𠮛": ((0.36, 0.64), 0.14, 0.0),
    "吕": ((0.36, 0.64), 0.1, 0.0),
    "二": ((0.32, 0.68), 0.22, 0.22),
    "三": ((0.32, 0.68), 0.14, 0.14),
    "𠄠": ((0.32, 0.68), 0.22, 0.22),
}


def _stem_shaft_span(part: Part) -> tuple[float, float]:
    """Measure the horizontal span `(left, right)` of a vertical stem's clean mid-shaft."""
    x0, y0, x1, y1 = part.box
    if len(part.contours) != 1 or not (y1 > y0):
        return x0, x1
    c = part.contours[0]
    rings_l = _rings([c], [c.light], steps=12)
    if not rings_l or len(rings_l[0]) < 3:
        return x0, x1
    flat = rings_l[0]
    y_mid = (y0 + y1) / 2.0
    xs: list[float] = []
    n = len(flat)
    for i in range(n):
        ax, ay = float(flat[i, 0]), float(flat[i, 1])
        bx, by = float(flat[(i + 1) % n, 0]), float(flat[(i + 1) % n, 1])
        if (ay - y_mid) * (by - y_mid) <= 0 and ay != by:
            xs.append(ax + (y_mid - ay) * (bx - ax) / (by - ay))
    return (min(xs), max(xs)) if len(xs) >= 2 and max(xs) > min(xs) else (x0, x1)


def _trim_stem_ends(part: Part, trim_bottom: bool, trim_top: bool) -> Part:
    """Trim seated terminal flare(s) off a vertical stem (丨) while keeping free ends and both masters intact."""
    if (not trim_bottom and not trim_top) or len(part.contours) != 1:
        return part
    c = part.contours[0]
    rings_l = _rings([c], [c.light], steps=12)
    rings_h = _rings([c], [c.heavy], steps=12)
    if not rings_l or not rings_h:
        return part
    flat_l, flat_h = rings_l[0], rings_h[0]
    if len(flat_l) < 3 or len(flat_l) != len(flat_h):
        return part
    _, y0, _, y1 = part.box
    h = y1 - y0
    if not (h > 1.0):
        return part

    def clip(pts_l: list[tuple[float, float]], pts_h: list[tuple[float, float]], y_cut: float, keep_above: bool) -> tuple[list[tuple[float, float]], list[tuple[float, float]]]:
        out_l: list[tuple[float, float]] = []
        out_h: list[tuple[float, float]] = []
        n = len(pts_l)
        for i in range(n):
            j = (i + 1) % n
            ax_l, ay_l = pts_l[i]
            bx_l, by_l = pts_l[j]
            ax_h, ay_h = pts_h[i]
            bx_h, by_h = pts_h[j]
            a_in = ay_l >= y_cut if keep_above else ay_l <= y_cut
            b_in = by_l >= y_cut if keep_above else by_l <= y_cut
            clamp_h = (max(by_h, y_cut) if keep_above else min(by_h, y_cut))
            if a_in and b_in:
                out_l.append((bx_l, by_l))
                out_h.append((bx_h, clamp_h))
            elif a_in and not b_in:
                t = (y_cut - ay_l) / (by_l - ay_l)
                out_l.append((ax_l + t * (bx_l - ax_l), y_cut))
                out_h.append((ax_h + t * (bx_h - ax_h), y_cut))
            elif not a_in and b_in:
                t = (y_cut - ay_l) / (by_l - ay_l)
                out_l.append((ax_l + t * (bx_l - ax_l), y_cut))
                out_l.append((bx_l, by_l))
                out_h.append((ax_h + t * (bx_h - ax_h), y_cut))
                out_h.append((bx_h, clamp_h))
        return out_l, out_h

    pts_l = [(float(p[0]), float(p[1])) for p in flat_l]
    pts_h = [(float(p[0]), float(p[1])) for p in flat_h]
    if trim_bottom:
        pts_l, pts_h = clip(pts_l, pts_h, y0 + 0.28 * h, keep_above=True)
    if trim_top and len(pts_l) >= 3:
        pts_l, pts_h = clip(pts_l, pts_h, y1 - 0.25 * h, keep_above=False)
    if len(pts_l) < 3:
        return part
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts_l) - 1)
    contour = replace(c, ops=ops, light=np.array(pts_l, dtype=float), heavy=np.array(pts_h, dtype=float))
    return Part([contour])


def _fit_barred_stems(body: list[Placed], box: Box, stems: list[Placed], shares: tuple[float, float], close_top: bool, boxed: bool) -> None:
    """Divide a shared opening into three counters and seat each end in its local bar."""
    x0, y0, x1, y1 = box
    if not (x1 > x0 and y1 > y0):
        return
    n = 128
    ink = fill([r for p in body for r in _rings(p.part.contours, p.contours())], n, box)
    # Across the middle 60%, bars through the centre hide the wall. Allow a tenth
    # of the width for a normal wall and bound the influence of interior marks.
    right = ink[26:102, n // 2:]
    gaps = right[~right[:, 0] & right.any(axis=1)]
    scale = 1.0
    if len(gaps) >= 8:
        wall = (n // 2 + float(np.median(gaps.argmax(axis=1)))) / n
        scale = max(0.8, min(1.0, wall / 0.9))

    # A long top bar in 𠮛 can overhang both walls. Read the common opening
    # of the two boxes of 吕 too, ignoring the outer fifth of each sample.
    left_rows = ink[26:102, :n // 2][:, ::-1]
    both = ~right[:, 0] & right.any(axis=1) & left_rows.any(axis=1)
    lefts = n // 2 - left_rows[both].argmax(axis=1)
    rights = n // 2 + right[both].argmax(axis=1)
    open_rows = rights - lefts + 1 > n / 3
    room = None
    if boxed and open_rows.sum() >= 8:
        inset = int(open_rows.sum()) // 5
        l = np.sort(lefts[open_rows])[-1 - inset] / n
        r = np.sort(rights[open_rows])[inset] / n
        if r - l > 1 / 3:
            room = (l, r)

    def spans(row: int, col: int, step: int) -> bool:
        # Trace even a hairline that slopes by up to one pixel per column.
        for _ in range(6):
            col += step
            if ink[row, col]:
                continue
            if row and ink[row - 1, col]:
                row -= 1
            elif row + 1 < n and ink[row + 1, col]:
                row += 1
            else:
                return False
        return True

    def seat(rows: np.ndarray, col: int, edge: float, direction: int) -> float | None:
        # Scan inward through the outer 30%. A bar crosses the stem on both
        # sides and has a visible inner edge within the band.
        start = 0
        while start < 38:
            if not rows[start, col]:
                start += 1
                continue
            end = start + 1
            while end <= 38 and rows[end, col]:
                end += 1
            if end > 38:
                break
            indices = range(start, end) if direction < 0 else range(n - 1 - start, n - 1 - end, -1)
            if any(spans(i, col, -1) and spans(i, col, 1) for i in indices):
                return edge + direction * (start + end) * (y1 - y0) / (2 * n)
            start = end
        return None

    for i, (stem, share) in enumerate(zip(stems, shares, strict=True)):
        left, foot, right_edge, top = stem.target
        half = (right_edge - left) / 2
        has_part = len(stem.part.contours) == 1
        orig_w = stem.source[2] - stem.source[0] if has_part else 0.0
        scale_x = (right_edge - left) / orig_w if orig_w > 0 else 0.0
        shaft_l, shaft_r = _stem_shaft_span(stem.part) if has_part and scale_x > 0 else (0.0, 0.0)
        width = (shaft_r - shaft_l) * scale_x / (x1 - x0) if shaft_r > shaft_l else 2 * half / (x1 - x0)
        if room:
            span = room[1] - room[0]
            width = min(width, 0.24 * span)
            share = room[i] + (1 if not i else -1) * (span / 3 - width / 6)
        else:
            share *= scale
            # Broad stems have room to move toward the open side of 𫜹.
            if not boxed and len(gaps) >= 8 and width > 0.05:
                share -= min(0.035, (width - 0.05) / 2)
        x = x0 + share * (x1 - x0)
        col = int(share * n)
        seated_foot = seat(ink[::-1], col, y0, 1)
        seated_top = seat(ink, col, y1, -1) if close_top else None
        new_foot = seated_foot if seated_foot is not None else foot
        new_top = seated_top if seated_top is not None else top
        if has_part and scale_x > 0 and shaft_r > shaft_l:
            trimmed = _trim_stem_ends(stem.part, seated_foot is not None, seated_top is not None)
            t_l, t_r = _stem_shaft_span(trimmed)
            t_w = t_r - t_l
            t_cx = (t_l + t_r) / 2.0
            final_scale_x = (width * (x1 - x0)) / t_w if t_w > 0 else scale_x
            stem.part = trimmed
            stem.source = trimmed.box
            stem.target = (
                x - (t_cx - trimmed.box[0]) * final_scale_x,
                new_foot,
                x + (trimmed.box[2] - t_cx) * final_scale_x,
                new_top,
            )
        else:
            half = width * (x1 - x0) / 2
            stem.target = (x - half, new_foot, x + half, new_top)


def _stem_pair(children: list[Node]) -> tuple[str, str, bool] | None:
    """Two stems laid over a part whose legs they stand between: the part, how the stems meet it, and
    whether it is written first. They hang in a frame that 卄 crosses (⿻⺆卄, the foot of 𠂨: "hung"),
    rise through 冄 (𨱸: "through"), or stand between the legs of 廾 (𢦫) or 卄, which ⿻⿰〢〢一 (卌)
    says too ("legs"), or pierce a body of bars (𫜹: "bars"). None for any other pair."""
    if len(children) != 2:
        return None
    for at in (0, 1):
        host, other = children[at], children[1 - at]
        if other == "一" and key(host) == "⿰〢〢":
            return "卄", "legs", at == 0
        if not isinstance(host, str):
            continue
        if host in ("冂", "⺆") and other == "卄":
            return host, "hung", at == 0
        if other != "〢" and key(other) != "⿰丨丨":
            continue
        if host == "冄":
            return host, "through", at == 0
        if host in ("廾", "卄"):
            return host, "legs", at == 0
        if host in BARRED_BODIES:
            return host, "bars", at == 0
    return None


def _crossed_bars(glyph: Part) -> bool:
    """Two long bars meeting away from at least one edge, allowing brush lean and serif terminals."""
    ink = fill(_rings(glyph.contours, [c.light for c in glyph.contours]), 64, glyph.box)
    rows, cols = (np.flatnonzero(ink.sum(axis=axis) >= 0.65 * 64) for axis in (1, 0))
    if not len(rows) or not len(cols):
        return False
    if rows[-1] - rows[0] >= 16 or cols[-1] - cols[0] >= 16:
        return False
    # A junction on both edges is an ordinary corner, such as 厂 or 广.
    if not any(16 <= (band[0] + band[-1]) / 2 <= 48 for band in (rows, cols)):
        return False
    rest = ink.copy()
    rest[max(0, rows[0] - 4):min(64, rows[-1] + 5)] = False
    rest[:, max(0, cols[0] - 4):min(64, cols[-1] + 5)] = False
    return rest.sum() <= 0.12 * ink.sum()


def _ink_box(group: list[Placed]) -> Box:
    """The ink's bounding box, not the box the part was fitted into."""
    boxes = [(c[:, 0].min(), c[:, 1].min(), c[:, 0].max(), c[:, 1].max())
             for placed in group for c in placed.contours()]
    return (min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes))


def _keep_wave_inside(placed: list[Placed]) -> None:
    """Fit the final weighted drawing as one, including the wave's Bézier controls."""
    inked = [p for p in placed if not p.cut and p.part.contours]
    if not inked:
        return
    box = _ink_box(inked)
    room = list(box)
    # Match keepInside in JS. Leave four units on an axis that would clip after SVG rounding.
    for axis, low in enumerate((0, ASCENT - EM)):
        high = low + EM
        if box[axis] <= low + 0.05 or box[axis + 2] >= high - 0.05:
            room[axis] = max(box[axis], low + 4)
            room[axis + 2] = min(box[axis + 2], high - 4)
    if tuple(room) != box:
        for p in placed:
            p.target = mapped(p.target, box, tuple(room))


def _masters(part: Part) -> tuple:
    """A part's rings and points in both weight masters, light first."""
    light, heavy = [c.light for c in part.contours], [c.heavy for c in part.contours]
    return (_rings(part.contours, light), light), (_rings(part.contours, heavy), heavy)


def _over_foot(node: Node) -> tuple | None:
    """A stack as its upper part over its foot, `("⿱", upper, foot)`: of three parts the last is the foot,
    so ⿳十日九 is ⿱十日 over 九. None for any other node."""
    if type(node) is not tuple:
        return None
    if node[0] == "⿳" and len(node) == 4:
        return "⿱", ("⿱", node[1], node[2]), node[3]
    return node if node[0] == "⿱" and len(node) == 3 else None


def _shrunk(box: Box, share: float) -> Box:
    """`box` scaled by `share` about its centre."""
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    hw, hh = (box[2] - box[0]) * share / 2, (box[3] - box[1]) * share / 2
    return (cx - hw, cy - hh, cx + hw, cy + hh)


def _area(box: Box) -> float:
    return max(box[2] - box[0], 0) * max(box[3] - box[1], 0)


def _covered(boxes: list[Box]) -> float:
    """The area `boxes` cover together, an overlap counted once."""
    xs = sorted({x for b in boxes for x in (b[0], b[2])})
    total = 0.0
    for x0, x1 in zip(xs, xs[1:]):
        spans = sorted((b[1], b[3]) for b in boxes if b[0] <= x0 and b[2] >= x1)
        high, height = float("-inf"), 0.0
        for y0, y1 in spans:
            if y1 > high:
                height += y1 - max(y0, high)
                high = y1
        total += height * (x1 - x0)
    return total


def _within(box: Box, room: Box) -> float:
    """The share of `box` lying inside `room`."""
    w = max(0.0, min(box[2], room[2]) - max(box[0], room[0]))
    h = max(0.0, min(box[3], room[3]) - max(box[1], room[1]))
    return w * h / max((box[2] - box[0]) * (box[3] - box[1]), 1)


def _replaced(tree: Node, path: tuple, node: Node) -> Node:
    """`tree` with the node at `path` (operand positions from the root) replaced by `node`."""
    if not path:
        return node
    kids = list(tree[1:])
    kids[path[0]] = _replaced(kids[path[0]], path[1:], node)
    return renoded(tree, kids)


def _swept_foot(placed: Placed, edge: float) -> list[Placed] | None:
    """A glyph round the lower left of another part: everything but its foot (`foot_of`) pressed left
    of `edge`, the foot drawn out from where it leaves the pressed strokes to where the glyph ended.
    None where the glyph has no foot falling or turning to its lower right."""
    contours = placed.contours()
    boxes = [(c[:, 0].min(), c[:, 1].min(), c[:, 0].max(), c[:, 1].max()) for c in contours]
    x0, y0, x1, y1 = min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)
    w, h = x1 - x0, y1 - y0
    if not (w > 0 and h > 0) or edge <= x0 + w / 4:
        return None
    n = FOOT_SIZE
    foot = foot_of(fill(_rings(placed.part.contours, contours), n, (x0, y0, x1, y1)))
    if foot is None:
        return None
    turn, end = x0 + foot.start * w / n, x0 + foot.end * w / n
    near = np.pad(foot.cells, 3)
    near = np.lib.stride_tricks.sliding_window_view(near, (7, 7)).any(axis=(2, 3))

    def marked(contour: Contour, points: np.ndarray) -> np.ndarray:
        right = points[:, 0] > turn
        col = np.clip(np.floor((points[:, 0] - x0) / w * n), 0, foot.tip).astype(int)
        row = np.clip(np.floor((y1 - points[:, 1]) / h * n), 0, n - 1).astype(int)
        on = right & near[row, col]
        # A control point can stand well off the curve it bends: it goes with the points it runs between.
        drawn = np.array([i == count and not implied for _, count, implied in contour.ops for i in range(1, count + 1)])
        ends = np.flatnonzero(drawn)
        if not len(ends):
            return on
        at = np.arange(len(points))
        before = ends[(np.searchsorted(ends, at) - 1) % len(ends)]
        after = ends[np.searchsorted(ends, at, side="right") % len(ends)]
        return on | (~drawn & right & on[before] & on[after])

    marks = [marked(c, points) for c, points in zip(placed.part.contours, contours)]
    # The stroke the foot belongs to holds its tip; what only touches the foot is pressed with the rest.
    reach = [points[on, 0].max() if on.any() else -np.inf for points, on in zip(contours, marks)]
    sweep = int(np.argmax(reach))
    if not reach[sweep] > turn:
        return None
    others = [points[~on, 0] if k == sweep else points[:, 0] for k, (points, on) in enumerate(zip(contours, marks))]
    head = max((x.max() for x in others if len(x)), default=-np.inf)
    if head <= edge:
        return None
    edge = max(edge, x0 + SWEEP_PRESSED * (head - x0))
    pressed = (edge - x0) / (head - x0)

    def press(x):
        return x0 + (x - x0) * pressed

    # The foot leaves the pressed strokes at their own slope, runs out flatter, and keeps the shape of
    # its end.
    # A stem that stands alone over its foot (㇟) moves without narrowing, by its left edge.
    own = boxes[sweep]
    stem = turn - own[0] <= STEM_SPAN * 1.5 * placed.scale[0]
    shift = press(own[0]) - own[0] if stem else 0.0
    start, length = turn + shift if stem else press(turn), end - turn
    swell = (end - start) / length - (pressed + 1) / 2

    def drawn_out(x: np.ndarray) -> np.ndarray:
        u = (x - turn) / length
        return np.where(x >= end, x, start + length * (pressed * u + (1 - pressed) * u * u / 2 + swell * u * u * (3 - 2 * u)))

    inside = [k != sweep and b[0] >= own[0] and b[1] >= own[1] and b[2] <= own[2] and b[3] <= own[3]
              and holds(contours[sweep], passed(contours[k], placed.part.contours[k].ops)) for k, b in enumerate(boxes)]
    scale = np.array(placed.scale)
    centre = np.array([(placed.source[0] + placed.source[2]) / 2, (placed.source[1] + placed.source[3]) / 2])
    goal = np.array([(placed.target[0] + placed.target[2]) / 2, (placed.target[1] + placed.target[3]) / 2])

    def bake(k: int, moves: bool) -> Contour:
        # The contours stand at the size they are drawn at, so the widths they state are the scaled ones.
        c, x = placed.part.contours[k], contours[k][:, 0]
        narrow = np.array([pressed if moves and not stem else 1.0, 1.0])
        light = (c.light - centre) * scale + goal
        if moves:
            rest = np.full_like(x, shift) if stem else press(x) - x
            light[:, 0] += np.where(marks[k], drawn_out(x) - x, rest) if k == sweep else rest
        heavy = light + (c.heavy - c.light) * scale * narrow
        by = scale * narrow
        width = None if c.width is None else (c.width[0] * by[0], c.width[1] * by[1])
        return Contour(c.ops, light, heavy, width, kindred=c.kindred, foreign=c.foreign,
                       scaled=(c.scaled[0] * by[0], c.scaled[1] * by[1]))

    origin = f"swept {placed.origin}"
    drawn = Part([bake(k, True) for k in range(len(contours)) if k == sweep or inside[k]])
    parts = [Placed(drawn, drawn.box, drawn.box, placed.weight, placed.native, origin)]
    kept = [k for k in range(len(contours)) if k != sweep and not inside[k]]
    if kept:
        # Pressed by their target box, so that weighting thickens their stems back.
        strokes = Part([bake(k, False) for k in kept])
        box = strokes.box
        parts.insert(0, Placed(strokes, box, (press(box[0]), box[1], press(box[2]), box[3]), placed.weight, placed.native, origin))
    return parts


def _swept(placed: Placed, edge: float) -> list[Placed] | None:
    """A glyph drawn round the lower left of another part as a designer draws it there: its strokes
    pressed left of `edge`, where the other part starts, and the stroke that sweeps along its foot
    to the right (毛's, 尢's) drawn out under that part to where the glyph ended (毛 in 毺). None
    when it has no such stroke or already ends left of `edge`."""
    contours = placed.contours()
    boxes = [(c[:, 0].min(), c[:, 1].min(), c[:, 0].max(), c[:, 1].max()) for c in contours]
    x0, y0, x1, y1 = min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)
    reach, foot = SWEEP_REACH
    # It rises from its foot by its stem (乚), unlike a flat stroke along the foot (土's).
    sweeps = [k for k, b in enumerate(boxes) if b[2] >= x1 - reach * (x1 - x0) and b[1] <= y0 + foot * (y1 - y0)
              and b[3] - b[1] >= SWEEP_RISE * (y1 - y0)]
    if len(sweeps) != 1 or len(contours) < 2:
        return None
    sweep = sweeps[0]
    # A counter pressed apart from the outline round it would fill in.
    if any(holds(contours[sweep], passed(c, placed.part.contours[k].ops)) for k, c in enumerate(contours) if k != sweep):
        return None
    low = contours[sweep][contours[sweep][:, 1] <= y0 + 0.2 * (y1 - y0)]
    if not len(low) or low[:, 0].max() - low[:, 0].min() < SWEEP_FOOT * (x1 - x0):
        return None
    head = max(b[2] for k, b in enumerate(boxes) if k != sweep)
    if head <= edge or edge <= x0 + (x1 - x0) / 4:
        return None
    edge = max(edge, x0 + SWEEP_PRESSED * (head - x0))
    pressed = (edge - x0) / (head - x0)
    # The sweep's stem moves with the pressed strokes, keeping its width; past the turn along its
    # foot it is drawn out to its hook, which keeps its shape.
    left = boxes[sweep][0]
    turn, end = left + STEM_SPAN, x1 - SWEEP_END * (x1 - x0)
    shift = (left - x0) * pressed - (left - x0)
    if end <= turn + shift:
        return None

    # Each point's displacement is read from the stroke as drawn and added to both masters, so the
    # stem and the hook keep their own width in each: the inner edges of the heavy ones lie between
    # `turn` and `end`, where the foot is drawn out.
    x = contours[sweep][:, 0]
    start = turn + shift
    dx = np.select([x <= turn, x <= end], [np.full_like(x, shift), start + (x - turn) * (end - start) / (end - turn) - x], 0.0)

    def drawn_out(points: np.ndarray) -> np.ndarray:
        out = points.copy()
        out[:, 0] += dx
        return out

    scale = np.array(placed.scale)
    centre = np.array([(placed.source[0] + placed.source[2]) / 2, (placed.source[1] + placed.source[3]) / 2])
    goal = np.array([(placed.target[0] + placed.target[2]) / 2, (placed.target[1] + placed.target[3]) / 2])

    def at(c: Contour, move) -> Contour:
        # The contours stand at the size they are drawn at, so the stroke widths they state are the
        # scaled ones: `_balance` reads them against a scale of one.
        width = None if c.width is None else (c.width[0] * scale[0], c.width[1] * scale[1])
        return Contour(c.ops, move((c.light - centre) * scale + goal), move((c.heavy - centre) * scale + goal), width,
                       kindred=c.kindred, foreign=c.foreign, scaled=(c.scaled[0] * scale[0], c.scaled[1] * scale[1]))

    # The other strokes pressed by their target box, so that weighting thickens their stems back.
    strokes = Part([at(c, lambda p: p) for k, c in enumerate(placed.part.contours) if k != sweep])
    box = strokes.box
    pressed_box = (x0 + (box[0] - x0) * pressed, box[1], x0 + (box[2] - x0) * pressed, box[3])
    drawn = Part([at(placed.part.contours[sweep], drawn_out)])
    return [Placed(strokes, strokes.box, pressed_box, placed.weight, placed.native, f"swept {placed.origin}"),
            Placed(drawn, drawn.box, drawn.box, placed.weight, placed.native, f"swept {placed.origin}")]


def _collision(outer: list[Placed], inner: list[Placed], region: Box, size: int = 64) -> float:
    """The share of the inner parts' ink lying on the enclosing part's."""
    a = fill([r for p in outer for r in _rings(p.part.contours, p.contours())], size, region)
    b = fill([r for p in inner for r in _rings(p.part.contours, p.contours())], size, region)
    return float((a & b).sum()) / max(float(b.sum()), 1.0)


def _visible_inside(group: list[Placed], region: Box, size: int = 256) -> bool:
    """Every part has finite, positive bounds and visible ink wholly inside the region.

    Control-point bounds conservatively include curved outlines.
    """
    if not group or not np.isfinite(region).all() or region[2] <= region[0] or region[3] <= region[1]:
        return False
    for p in group:
        for box in (p.source, p.target):
            if not np.isfinite(box).all() or box[2] <= box[0] or box[3] <= box[1]:
                return False
        points = p.contours()
        if not points or not any(len(q) for q in points):
            return False
        all_points = np.concatenate(points)
        if not np.isfinite(all_points).all():
            return False
        low, high = all_points.min(axis=0), all_points.max(axis=0)
        if np.any(low < np.asarray(region[:2]) - 1e-7) or np.any(high > np.asarray(region[2:]) + 1e-7):
            return False
        if not fill(_rings(p.part.contours, points), size, region).any():
            return False
    return True


def _wide_band_stretch(source: Box, target: Box) -> float:
    """A square-ish standalone glyph placed into a wide vertical-stack (`⿱`) band may widen up to
    `CELL_STRETCH` so it fills the band width instead of pinching narrower than its sibling."""
    sw = max(source[2] - source[0], 1.0)
    sh = max(source[3] - source[1], 1.0)
    sx = (target[2] - target[0]) / sw
    sy = (target[3] - target[1]) / sh
    return max(STRETCH, CELL_STRETCH) if sw / sh >= 0.65 and sx > sy else STRETCH


def _cap_flat_inner(inner: list[Placed], room: Box) -> None:
    """Keep a naturally wide, flat single glyph (such as `亠`, `一`, `冖`) from stretching vertically
    to fill an enclosure opening taller than its own proportions."""
    if len(inner) != 1:
        return
    p = inner[0]
    sw = max(p.source[2] - p.source[0], 1.0)
    sh = max(p.source[3] - p.source[1], 1.0)
    if sw / sh < 1.5:
        return
    sx = (p.target[2] - p.target[0]) / sw
    sy = (p.target[3] - p.target[1]) / sh
    if sy > sx * 1.15:
        p.target = fitted(p.source, room, 1.15)


def _fit_inside(outer: list[Placed], inner: list[Placed], region: Box, stem: float, size: int = 64,
                room: Box | None = None, anchor: tuple[float, float] | None = None,
                bounds: Box | None = None, floor: float = 0.45) -> bool:
    """The enclosed parts moved and scaled, together and in proportion, to the largest size at which
    their ink fits the enclosing part's opening, clear of its ink by `ROOM_MARGIN` stems, at the
    place nearest where they stand. Their own outline is fitted, not their box, so a part may tuck
    under a roof or into a corner its box would overlap. Given a `room`, they grow no larger than it.
    An `anchor` sets the preferred centre without changing the scale search, which ends above `floor`.
    Return True when the raster search selects and applies a free placement; False
    means no placement was found. Full-ink visibility and bounds require a separate check."""
    w = (region[2] - region[0]) / size
    h = (region[3] - region[1]) / size
    ink = fill([r for p in outer for r in _rings(p.part.contours, p.contours())], size, region)
    margin = max(1, round(ROOM_MARGIN * stem / max(w, h) / 2))
    for _ in range(margin):
        grown = ink.copy()
        grown[1:] |= ink[:-1]
        grown[:-1] |= ink[1:]
        grown[:, 1:] |= ink[:, :-1]
        grown[:, :-1] |= ink[:, 1:]
        ink = grown
    x0 = min(p.target[0] for p in inner)
    y0 = min(p.target[1] for p in inner)
    x1 = max(p.target[2] for p in inner)
    y1 = max(p.target[3] for p in inner)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # Weighted ink stands out of its box: the raster it is read from is wider by the cells that takes.
    own = _ink_box(inner)
    out = max(x0 - own[0], own[2] - x1, y0 - own[1], own[3] - y1)
    pad = math.ceil(1.6 * out / min(w, h)) if out > 1e-6 * EM else 0
    blocked = np.fft.rfft2(ink.astype(float), s=(2 * size, 2 * size))
    top = 1.6 if room is None else min(1.6, (room[2] - room[0]) / max(x1 - x0, 1), (room[3] - room[1]) / max(y1 - y0, 1))
    for scale in np.arange(top, floor, -0.05):
        hw, hh = (x1 - x0) * scale / 2, (y1 - y0) * scale / 2
        box = (cx - hw, cy - hh, cx + hw, cy + hh)
        # The inner ink, scaled about its centre, rasterised in the region's grid.
        rings = []
        for p in inner:
            t = p.target
            moved = Placed(p.part, p.source, (cx + (t[0] - cx) * scale, cy + (t[1] - cy) * scale,
                                              cx + (t[2] - cx) * scale, cy + (t[3] - cy) * scale), p.weight)
            rings += _rings(p.part.contours, moved.contours())
        # A window of the region's pixel size whose top-left corner is the scaled box's, `pad` cells out.
        mask = fill(rings, size + 2 * pad, (box[0] - pad * w, box[3] - (size + pad) * h, box[0] + (size + pad) * w, box[3] + pad * h))
        rows, cols = np.nonzero(mask)
        if not len(rows):
            return False
        r0, c0 = rows.min(), cols.min()
        mask = mask[r0: rows.max() + 1, c0: cols.max() + 1]
        r0, c0 = r0 - pad, c0 - pad
        mh, mw = mask.shape
        if mh > size or mw > size:
            continue
        kernel = np.fft.rfft2(mask[::-1, ::-1].astype(float), s=(2 * size, 2 * size))
        overlap = np.fft.irfft2(blocked * kernel, s=(2 * size, 2 * size))[mh - 1:size, mw - 1:size]
        free = overlap < 0.5
        if bounds is not None:
            rr_all, cc_all = np.indices(free.shape)
            in_bounds = (
                (region[0] + cc_all * w >= bounds[0])
                & (region[0] + (cc_all + mw) * w <= bounds[2])
                & (region[3] - (rr_all + mh) * h >= bounds[1])
                & (region[3] - rr_all * h <= bounds[3])
            )
            free = free & in_bounds
        if not free.any():
            continue
        # The free top-left corners nearest the preferred centre, in grid coordinates.
        ax, ay = anchor if anchor is not None else (cx, cy)
        want_row = (region[3] - (ay + hh)) / h + r0
        want_col = (ax - hw - region[0]) / w + c0
        rr, cc = np.nonzero(free)
        k = int(np.argmin((rr - want_row) ** 2 + (cc - want_col) ** 2))
        top, left = region[3] - (rr[k] - r0) * h, region[0] + (cc[k] - c0) * w
        dx, dy = left - (cx - hw), top - (cy + hh)
        for p in inner:
            t = p.target
            p.target = (cx + (t[0] - cx) * scale + dx, cy + (t[1] - cy) * scale + dy,
                        cx + (t[2] - cx) * scale + dx, cy + (t[3] - cy) * scale + dy)
        return True
    return False


def _settle_sweeps(pairs: list[list[list[Placed]]], placed: list[Placed], stem: float) -> bool:
    """A part held over a swept foot is fitted on a coarse grid, before the drawing is weighted. Where its
    ink then stands within `ROOM_MARGIN` of a stroke or `SWEEP_CLEAR` of the foot, it is fitted again, no
    larger than it stood and inside the box its ink stood in. Returns whether a part was made smaller."""
    drawn, resized = {id(p) for p in placed}, False
    for outer, inner in (pair[:2] for pair in pairs if len(pair) > 1):
        if not outer or not inner or any(id(p) not in drawn for p in (*outer, *inner)):
            continue
        foot, stood = _ink_box(outer), _ink_box(inner)
        margin = max(ROOM_MARGIN * stem, SWEEP_CLEAR * min(foot[2] - foot[0], foot[3] - foot[1]))
        # The grid covers the part and twice the margin round it, square so that its cells are.
        side = max(stood[2] - stood[0], stood[3] - stood[1]) + 4 * margin
        cx, cy, cell = (stood[0] + stood[2]) / 2, (stood[1] + stood[3]) / 2, side / SETTLE_SIZE
        region = (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2)
        ink, held = (fill([r for p in group for r in _rings(p.part.contours, p.contours())], SETTLE_SIZE, region)
                     for group in (outer, inner))
        reach = math.ceil(margin / cell)
        near = np.lib.stride_tricks.sliding_window_view(np.pad(ink, reach), (2 * reach + 1,) * 2).any(axis=(2, 3))
        if not (near & held).any():
            continue
        # `_fit_inside` clears half of `ROOM_MARGIN` of the width it is given, to the nearest cell, and counts
        # its cells along rows and columns, which is √2 short of the way to a slanted foot.
        room = tuple(f(p.target[k] for p in inner) for k, f in enumerate((min, min, max, max)))
        before = [p.target for p in inner]
        if not _fit_inside(outer, inner, region, (2 * margin * math.sqrt(2) + cell) / ROOM_MARGIN, size=SETTLE_SIZE, floor=0.34,
                           room=room, bounds=(stood[0] - cell, stood[1] - cell, stood[2] + cell, stood[3] + cell)):
            continue
        # A placement under a cell from where the part stood is the grid's rounding, not a move.
        if max(abs(a - b) for p, old in zip(inner, before) for a, b in zip(p.target, old)) < cell:
            for p, old in zip(inner, before):
                p.target = old
            continue
        width = max(p.target[2] for p in inner) - min(p.target[0] for p in inner)
        resized |= width < 0.98 * (room[2] - room[0])
    return resized


# Tenth-percentile and nearest clearances relative to a native pair's width (`calibrate-columns`).
COLUMN_CLEARANCE = {
    "sans": (0.084, 0.016),
    "serif": (0.088, 0.011),
    "fangsong": (0.080, 0.016),
    "regular": (0.104, 0.024),
    "pen-writing": (0.096, 0.028),
    "woodblock": (0.120, 0.027),
}
# Calibrated 75th-percentile horizontal clearances across all faces for facing-aware donor pairing.
FACING_PAIR_BROAD = {
    "sans": 0.084,
    "serif": 0.088,
    "fangsong": 0.080,
    "regular": 0.104,
    "pen-writing": 0.096,
    "woodblock": 0.120,
}
FACING_PAIR_HOSTS = 20
FACING_PAIR_SIZE = 128
FACING_PAIR_RANK_DELTA = 1.8
FACING_PAIR_RANK_WEIGHT = 25.0
FACING_PAIR_MIN_GAIN = 4.0
FACING_PAIR_MIN_PUSH = 16.0
FACING_PAIR_GLYPH_COST = 0.35


def _facing_edge(group: list[Placed], side: int, size: int = 128) -> np.ndarray:
    """Per-row rightmost (side=0) or leftmost (side=1) ink column of `group` on the em grid."""
    box = (0.0, ASCENT - EM, EM, ASCENT)
    mask = fill([r for p in group for r in _rings(p.part.contours, p.contours())], size, box)
    edges = np.full(size, -1, dtype=np.int16)
    occupied = np.any(mask, axis=1)
    if occupied.any():
        if side == 0:
            edges[occupied] = (size - 1) - np.argmax(mask[occupied, ::-1], axis=1)
        else:
            edges[occupied] = np.argmax(mask[occupied], axis=1)
    return edges


def _gaps_from_edges(right_edge: np.ndarray, left_edge: np.ndarray, size: int = 128) -> np.ndarray | None:
    """Row-wise horizontal ink gaps in font units from precomputed 1D edge profiles."""
    both = (right_edge >= 0) & (left_edge >= 0)
    if int(both.sum()) < 5:
        return None
    return (left_edge[both] - right_edge[both]).astype(float) * EM / size


def _post_apart_gaps(right_edge: np.ndarray, left_edge: np.ndarray, ba: Box, bb: Box,
                     push: float, size: int = 128) -> np.ndarray:
    """Row-wise horizontal gaps after the bounded affine squeeze `_apart(a, b, 0, push)`."""
    both = (right_edge >= 0) & (left_edge >= 0)
    scale = EM / size
    re = right_edge[both].astype(float)
    le = left_edge[both].astype(float)
    aw = max(ba[2] - ba[0], 1.0)
    bw = max(bb[2] - bb[0], 1.0)
    half = push / 2.0
    da = min(half, SQUEEZE * aw)
    db = min(half, SQUEEZE * bw)
    ta = np.clip(((re + 0.5) * scale - ba[0]) / aw, 0.0, 1.0)
    tb = np.clip((bb[2] - (le + 0.5) * scale) / bw, 0.0, 1.0)
    return (le - re) * scale + da * ta + db * tb


def _column_profile(left: list[Placed], right: list[Placed]) -> tuple | None:
    """Ink boxes and width, relative tenth-percentile and nearest gaps, and room between strokes."""
    size = 250
    rings = [[r for part in group for r in _rings(part.part.contours, part.contours(), 24)]
             for group in (left, right)]
    if not all(rings):
        return None
    points = [np.concatenate(group) for group in rings]
    boxes = [(v[:, 0].min(), v[:, 1].min(), v[:, 0].max(), v[:, 1].max()) for v in points]
    a, b = boxes
    width = b[2] - a[0]
    frame = (a[0], min(a[1], b[1]), b[2], max(a[3], b[3]))
    if not (width > 0 and frame[3] > frame[1] and a[0] < b[0] and a[2] < b[2]):
        return None
    first, second = (fill(group, size, frame) for group in rings)
    shared = np.any(first, axis=1) & np.any(second, axis=1)
    if np.sum(shared) < 5:
        return None
    gaps = np.sort(np.argmax(second[shared], axis=1) + np.argmax(first[shared, ::-1], axis=1) - (size - 1))
    def has_counters(mask):
        occupied = np.any(mask, axis=1)
        starts = mask[:, 0].astype(int) + np.count_nonzero(mask[:, 1:] & ~mask[:, :-1].astype(bool), axis=1)
        return 4 * np.count_nonzero(starts >= 2) >= np.count_nonzero(occupied)

    return boxes, width, gaps[len(gaps) // 10] / size, gaps[0] / size, (has_counters(first), has_counters(second))


def _clear_upward(outer: list[Placed], inner: list[Placed], region: Box, stem: float, size: int = 96) -> float:
    """Lift an upper-right enclosed part (such as 朮/术's 丶 over 朩) clear of the outer bar and
    stem inside `region`, using wider horizontal stem clearance than vertical bar clearance,
    nudging right and up before shrinking proportionally around its top edge. Returns the applied
    scale (1.0 when unshrunk)."""
    if not outer or not inner:
        return 1.0
    rw = max(region[2] - region[0], 1.0)
    rh = max(region[3] - region[1], 1.0)
    reach_x = max(stem * 0.55, 34.0) * min(1.0, rw / 800.0)
    reach_y = max(stem * 0.16, 10.0)
    a = fill([r for p in outer for r in _rings(p.part.contours, p.contours())], size, region)
    across = max(1, math.ceil(reach_x * size / rw))
    down = max(1, math.ceil(reach_y * size / rh))
    blocked = a.copy()
    for _ in range(down):
        g = blocked.copy()
        g[1:] |= blocked[:-1]
        g[:-1] |= blocked[1:]
        blocked = g
    for _ in range(across):
        g = blocked.copy()
        g[:, 1:] |= blocked[:, :-1]
        g[:, :-1] |= blocked[:, 1:]
        blocked = g

    def overlap() -> int:
        b = fill([r for p in inner for r in _rings(p.part.contours, p.contours())], size, region)
        return int((b & blocked).sum())

    best_ov = overlap()
    if best_ov == 0:
        return 1.0
    orig = [p.target for p in inner]
    x0 = min(t[0] for t in orig)
    x1 = max(t[2] for t in orig)
    y1 = max(t[3] for t in orig)
    best_targets = orig
    best_scale = 1.0
    step_y = max(rh * 0.012, 5.0)
    step_x = max(rw * 0.015, 6.0)
    for dx_idx in range(11):
        dx = dx_idx * step_x
        if x1 + dx > region[2] + 2.0:
            break
        dy = 0.0
        while y1 + dy <= region[3] + 2.0:
            if dx > 0.0 or dy > 0.0:
                for p, t in zip(inner, orig):
                    p.target = (t[0] + dx, t[1] + dy, t[2] + dx, t[3] + dy)
                ov = overlap()
                if ov == 0:
                    return 1.0
                if ov < best_ov:
                    best_ov, best_targets, best_scale = ov, [p.target for p in inner], 1.0
            dy += step_y
    cx = (x0 + x1) / 2
    for k in range(1, 7):
        s = 1.0 - 0.04 * k
        for p, t in zip(inner, orig):
            p.target = (cx + (t[0] - cx) * s, region[3] - (y1 - t[1]) * s,
                        cx + (t[2] - cx) * s, region[3] - (y1 - t[3]) * s)
        ov = overlap()
        if ov == 0:
            return s
        if ov < best_ov:
            best_ov, best_targets, best_scale = ov, [p.target for p in inner], s
    for p, t in zip(inner, best_targets):
        p.target = t
    return best_scale


def _no_more_crossing(form: Part, base: Placed, others: list[Placed], across: int, clear: int = 0,
                      source: Box | None = None) -> Box | None:
    """The box of `base` narrowed along `across` about its centre, a `FORM_NARROW` share at a time,
    until `form` drawn in it crosses the ink of `others` no more than `base` does: 朩's bar, which
    spans its box, stays between 其's legs as 木's shorter bar does in 棊. Never past `STRETCH`; the
    least crossing found where no width crosses as little. With `clear` the ink within that many
    cells of `others` counts as theirs for `form`, so that it stands clear of them, and there is no box
    where no width does. `source` is the box of `form` carried into the one found, its own by default."""
    source = source or form.box
    ink = raster(others, FORM_SIZE)
    allowed = 0 if clear else int((raster([base], FORM_SIZE) & ink).sum())
    if clear:
        ink = _grown_mask(ink, clear)
    box, best, least = base.target, base.target, None
    middle, half = (box[across] + box[across + 2]) / 2, (box[across + 2] - box[across]) / 2
    for step in range(round(1 / FORM_NARROW)):
        share = 1 - step * FORM_NARROW
        target = list(box)
        target[across], target[across + 2] = middle - half * share, middle + half * share
        target = tuple(target)
        if Composer._stretch(source, target) > STRETCH:
            if clear and source[across + 2] - source[across] < (target[across + 2] - target[across]) * (
                    source[3 - across] - source[1 - across]) / max(target[3 - across] - target[1 - across], 1):
                continue  # Too wide yet for the form's proportions.
            break
        crossing = int((raster([Placed(form, source, target)], FORM_SIZE) & ink).sum())
        if crossing <= allowed:
            return target
        if least is None or crossing < least:
            best, least = target, crossing
    return None if clear else best


def _settle_columns(rows: list, placed: list[Placed], clearance: tuple[float, float], least: float = 0.0) -> None:
    """Fit independent columns horizontally, keeping their final weights and visible outer edges."""
    if any(p.cut for p in placed):
        return
    widths = {id(p): p.target[2] - p.target[0] for p in placed}
    broad, nearest = clearance
    for groups in rows:
        run = []
        for i in range(1, len(groups) + 1):
            if i < len(groups):
                left, right = groups[i-1:i+1]
                parts = [*left, *right]
                eligible = left and right and all(id(p) in widths and not p.fixed and not p.cut for p in parts)
                same_host = eligible and parts[0].origin.startswith(("learned ", "host ", "teacher ")) and all(
                    p.origin == parts[0].origin for p in parts)
                profile = _column_profile(left, right) if eligible and not same_host else None
                if profile is not None:
                    boxes, width, low, closest, counters = profile
                    floor = max(width * nearest, least + width / 250) if least > 0 else width * nearest
                    distance = min(width * (low - broad), width * closest - floor)
                    if any(counters) and distance > 0:
                        run.append((boxes, distance, counters))
                        continue
            if run:
                _fit_column_run(groups[i-len(run)-1:i], run, widths)
                run = []


def _fit_column_run(groups: list, seams: list, widths: dict) -> None:
    """Close all excess seams in the run together, keeping single-stroke columns unstretched."""
    boxes = [seams[0][0][0], *(pair[1] for pair, _, _ in seams)]
    stretchable = [seams[0][2][0], *(c[1] for _, _, c in seams)]
    for idx, (_, _, c) in enumerate(seams):
        stretchable[idx] = stretchable[idx] and c[0]
        stretchable[idx + 1] = stretchable[idx + 1] and c[1]
    left, right = boxes[0][0], boxes[-1][2]
    width = right - left
    distances = [distance for _, distance, _ in seams] + [0.]
    total = sum(distances)
    if all(stretchable):
        scale, offset = 1., 0.
        for group, box, distance in zip(groups, boxes, distances, strict=True):
            if offset > 0:
                scale = min(scale, (box[0] - left) / offset)
            if total > offset:
                scale = min(scale, (right - box[2]) / (total - offset))
            for p in group:
                current, original = p.target[2] - p.target[0], widths[id(p)]
                if original <= 0:
                    return
                scale = min(scale, width / total * (1 - current / (original * 1.06)))
            offset += distance
        if scale <= 0:
            return
        stretch, offset = width / (width - scale * total), 0.
        for group, distance in zip(groups, distances, strict=True):
            for p in group:
                x0, y0, x1, y1 = p.target
                p.target = (left + (x0 - left - offset) * stretch, y0, left + (x1 - left - offset) * stretch, y1)
            offset += scale * distance
        return
    # Only columns with internal white space expand; single-stroke columns translate unchanged.
    col_widths = [b[2] - b[0] for b in boxes]
    flex_span = sum(w for w, ok in zip(col_widths, stretchable, strict=True) if ok)
    if flex_span <= 0 or total <= 0:
        return
    scale, flex_before, dist_before = 1., 0., 0.
    for group, box, w, ok, distance in zip(groups, boxes, col_widths, stretchable, distances, strict=True):
        flex_after = flex_before + (w if ok else 0.)
        d_left = total * (flex_before / flex_span) - dist_before
        d_right = total * (flex_after / flex_span) - dist_before
        if d_left < 0:
            scale = min(scale, (box[0] - left) / (-d_left))
        if d_right > 0:
            scale = min(scale, (right - box[2]) / d_right)
        if ok:
            for p in group:
                current, original = p.target[2] - p.target[0], widths[id(p)]
                if original <= 0 or current <= 0:
                    return
                scale = min(scale, flex_span / total * (original * 1.06 / current - 1))
        flex_before = flex_after
        dist_before += distance
    if scale <= 0:
        return
    stretch = 1. + scale * total / flex_span
    new_left = left
    for i, (group, box, ok) in enumerate(zip(groups, boxes, stretchable, strict=True)):
        w = box[2] - box[0]
        if i > 0:
            prev_box = boxes[i - 1]
            new_left = prev_right + (box[0] - prev_box[2]) - scale * distances[i - 1]
        new_w = w * stretch if ok else w
        prev_right = new_left + new_w
        if not ok and new_left == box[0]:
            continue
        factor = stretch if ok else 1.
        for p in group:
            x0, y0, x1, y1 = p.target
            p.target = (new_left + (x0 - box[0]) * factor, y0, new_left + (x1 - box[0]) * factor, y1)


def _squeeze(group: list[Placed], axis: int, low: float, high: float) -> None:
    """A group of placed parts moved in from its low and high edges along `axis`, together."""
    lo = min(p.target[axis] for p in group)
    hi = max(p.target[axis + 2] for p in group)
    new_lo, new_hi = lo + low, hi + high
    scale = (new_hi - new_lo) / max(hi - lo, 1)
    for p in group:
        t = list(p.target)
        t[axis], t[axis + 2] = new_lo + (t[axis] - lo) * scale, new_lo + (t[axis + 2] - lo) * scale
        p.target = tuple(t)


def _facing(a: list[Placed], b: list[Placed], axis: int, size: int = 250) -> float | None:
    """The median gap between two groups along their facing edges (`_facing_gaps`)."""
    gaps = _facing_gaps(a, b, axis, size)
    return None if gaps is None else float(np.median(gaps))


def _apart(a: list[Placed], b: list[Placed], axis: int, short: float) -> None:
    """Two neighbouring groups moved `short` apart, each giving up half on its facing side. `a` is
    the left or upper group."""
    half = short / 2
    first, second = (a, b) if axis == 0 else (b, a)  # lower x first; y is up, so the stacked lower part first
    # No part gives up more than `SQUEEZE` of its length: parts drawn into each other are a
    # layout fault this pass does not mend.
    limit = lambda group: SQUEEZE * (max(p.target[axis + 2] for p in group) - min(p.target[axis] for p in group))
    _squeeze(first, axis, 0.0, -min(half, limit(first)))
    _squeeze(second, axis, min(half, limit(second)), 0.0)


def _facing_gaps(a: list[Placed], b: list[Placed], axis: int, size: int = 250) -> np.ndarray | None:
    """The gaps between two groups along their facing edges, in font units: per row (side by
    side) or column (stacked) where both have ink, from the end of the first to the start of the
    second. `a` is the left or upper group. None where fewer than five lines hold both."""
    box = (0.0, ASCENT - EM, EM, ASCENT)
    ma = fill([r for p in a for r in _rings(p.part.contours, p.contours())], size, box)
    mb = fill([r for p in b for r in _rings(p.part.contours, p.contours())], size, box)
    gaps = _mask_gaps(ma, mb, axis)
    return gaps * EM / size if gaps is not None else None


# ------------------------------------------------------------------ output
def _segments(ops: list[tuple[str, int, bool]], points: np.ndarray) -> list[tuple[str, list[np.ndarray]]]:
    """A contour as SVG path segments, with TrueType's implied on-curve points made explicit."""
    at, out = 0, []
    for op, n, implied in ops:
        pts = [np.asarray(p) for p in points[at:at + n]]
        at += n
        if op == "moveTo":
            out.append(("M", [pts[0]]))
        elif op == "lineTo":
            out.append(("L", [pts[0]]))
        elif op == "curveTo":
            out.append(("C", pts))
        elif op == "qCurveTo":
            if implied:
                # Only off-curve points: the contour starts midway between the last and the first.
                start = (pts[-1] + pts[0]) / 2
                out.append(("M", [start]))
                pts = pts + [start]
            *offs, end = pts
            for k, off in enumerate(offs):
                out.append(("Q", [off, (off + offs[k + 1]) / 2 if k + 1 < len(offs) else end]))
        else:
            raise ValueError(f"{op} outlines are not read.")
    return out


def _backwards(segments: list[tuple[str, list[np.ndarray]]]) -> list[tuple[str, list[np.ndarray]]]:
    """A contour's segments drawn the other way round: the same outline, wound oppositely."""
    ends = [points[-1] for _, points in segments]
    out = [("M", [ends[0]]), ("L", [ends[-1]])]
    for k in range(len(segments) - 1, 0, -1):
        kind, points = segments[k]
        out.append((kind, [*points[-2::-1], ends[k - 1]]))
    return out


def svg_path(placed: list[Placed], cut: bool = False) -> str:
    """The composed outlines as one SVG path, in a 1000 × 1000 box with y down from the em's top.
    Fill it with the nonzero rule: strokes and parts overlap. A part whose largest outline runs
    anticlockwise (y up) is drawn backwards, so that every part winds alike and no crossing cancels
    out, whichever font a glyph came from. `cut` gives the path of what ㇯ takes
    away instead, to mask out of the ink; it is empty where nothing is taken."""
    flip = lambda p: f"{p[0]:.1f} {ASCENT - p[1]:.1f}"
    out = []
    for item in placed:
        if item.cut != cut:
            continue
        drawn = item.contours()
        turn = _backwards if max(map(_signed_area, drawn), key=abs, default=0) > 0 else list
        for contour, points in zip(item.part.contours, drawn):
            out.extend(kind + " ".join(map(flip, pts)) for kind, pts in turn(_segments(contour.ops, points)))
            out.append("Z")
    return "".join(out)


def svg(placed: list[Placed]) -> str:
    """The drawing as an SVG document: its ink, with what ㇯ takes away masked out of it."""
    ink, taken = svg_path(placed), svg_path(placed, cut=True)
    head = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {EM} {EM}">'
    if not taken:
        return f'{head}<path d="{ink}"/></svg>'
    return (f'{head}<mask id="cut"><rect x="0" y="0" width="{EM}" height="{EM}" fill="#fff"/>'
            f'<path d="{taken}" fill="#000"/></mask><path d="{ink}" mask="url(#cut)"/></svg>')


@cache
def _steps(steps: int) -> np.ndarray:
    """The positions along a quadratic segment at which `_rings` samples it, the start left out."""
    return np.linspace(0, 1, steps + 1)[1:, None]


@lru_cache(maxsize=1 << 16)
def _ring_plan(ops: tuple[tuple[str, int, bool], ...], steps: int) -> tuple:
    """How `_rings` reads a contour of `ops`. Every node of the contour ends on the mean of two of its
    points (one point twice, or the two a TrueType implied point lies between). `curved` lists the
    nodes that are quadratic segments, each starting on the node before it, and `offs` their control
    points. `lines` and `samples` say where straight nodes and curve samples fall in the ring."""
    first, second, off_points, curved, at = [], [], [], [], 0
    if ops and ops[0][0] == "qCurveTo" and not ops[0][2]:
        # A contour opening on a curve starts it from the point the contour closes on, its last.
        last = sum(n for _, n, _ in ops) - 1
        first.append(last)
        second.append(last)
    for op, n, implied in ops:
        indices = list(range(at, at + n))
        at += n
        if op in ("moveTo", "lineTo"):
            first.append(indices[0])
            second.append(indices[0])
        elif op == "qCurveTo":
            if implied:
                first.append(indices[-1])
                second.append(indices[0])
            offs = indices if implied else indices[:-1]
            for k, off in enumerate(offs):
                curved.append(len(first))
                off_points.append(off)
                if k + 1 < len(offs):
                    first.append(off)
                    second.append(offs[k + 1])
                elif implied:
                    first.append(indices[-1])
                    second.append(indices[0])
                else:
                    first.append(indices[-1])
                    second.append(indices[-1])
        else:
            raise ValueError(f"{op} outlines are not read.")
    curved_nodes = np.array(curved, dtype=np.intp)
    is_curved = np.zeros(len(first), bool)
    is_curved[curved_nodes] = True
    starts = np.concatenate([[0], np.cumsum(np.where(is_curved, steps, 1))])
    samples = (starts[curved_nodes, None] + np.arange(steps)).ravel()
    return (np.array(first, dtype=np.intp), np.array(second, dtype=np.intp), curved_nodes,
            np.array(off_points, dtype=np.intp), starts[:-1][~is_curved], samples, int(starts[-1]))


def _rings(contours: list[Contour], points: list[np.ndarray], steps: int = 6) -> list[np.ndarray]:
    rings = []
    t = _steps(steps).ravel()
    for contour, pts in zip(contours, points):
        if contour.has_cubic:
            ring = []
            for command, points_in_segment in _segments(contour.ops, pts):
                if command in ("M", "L"):
                    ring.append(points_in_segment[0])
                    continue
                # De Casteljau evaluates both quadratic and cubic Béziers.
                controls = np.stack([ring[-1], *points_in_segment])[:, None, :]
                for _ in points_in_segment:
                    controls = (1 - t[:, None]) * controls[:-1] + t[:, None] * controls[1:]
                ring.extend(controls[0])
            if len(ring) >= 3:
                rings.append(np.asarray(ring))
            continue
        first, second, curved, offs, lines, samples, size = _ring_plan(tuple(contour.ops), steps)
        if size >= 3:
            rings.append(_ring(pts, first, second, curved, offs, lines, samples, size, t))
    return rings


def raster(placed: list[Placed], size: int = 128) -> np.ndarray:
    """A size × size mask of the em, the parts filled and joined, less what ㇯ takes away."""
    box = (0.0, ASCENT - EM, EM, ASCENT)
    mask, taken = np.zeros((size, size), bool), np.zeros((size, size), bool)
    for item in placed:
        if item.cut:
            taken |= fill(_rings(item.part.contours, item.contours()), size, box)
        else:
            mask |= fill(_rings(item.part.contours, item.contours()), size, box)
    return mask & ~taken


def _crossings(part: Part, axis: int) -> float:
    """The most strokes of `part` a line along `axis` crosses, on its glyph drawn in the em at `CROSSING_SIZE` px."""
    mask = raster([Placed(part, part.box, part.box)], CROSSING_SIZE)
    lines = mask if axis == 1 else mask.T
    starts = lines[0].astype(int) + (lines[1:] & ~lines[:-1]).sum(axis=0)
    return float(max(starts.max(), 1))


def _square(part: Part, size: int = TYPICAL_SIZE) -> np.ndarray:
    """A part's ink stretched to fill a size × size square."""
    return fill(_rings(part.contours, [c.light for c in part.contours], steps=2), size, part.box)


_TOP_ER_DONORS: tuple[tuple[str, str, tuple[str, ...], str], ...] = (
    ("鎫", "⿳", ("𠬦", "夊"), "mid"),
    ("沿", "⿱", ("口",), "top"),
    ("船", "⿱", ("口",), "top"),
    ("鉛", "⿱", ("口",), "top"),
)


def _cut_top_er_donor(part: Part | None, mode: str) -> Part | None:
    """Cut the two strokes of a compact right-side 儿 from a donor glyph (`top` for ⿰X㕣,
    `mid` for ⿰釒⿳𠬦儿夊). Returns None when the strokes do not separate into two contours."""
    if part is None or not part.contours:
        return None
    x0, y0, x1, y1 = part.box
    w, h = x1 - x0, y1 - y0
    if w <= 0 or h <= 0:
        return None
    kept = []
    for contour in part.contours:
        pts = contour.light
        cx = 0.5 * (float(pts[:, 0].min()) + float(pts[:, 0].max()))
        cy = 0.5 * (float(pts[:, 1].min()) + float(pts[:, 1].max()))
        if mode == "mid":
            if cx > x0 + 0.42 * w and y0 + 0.32 * h < cy < y0 + 0.65 * h:
                kept.append(contour)
        elif cx > x0 + 0.38 * w and cy > y0 + 0.50 * h:
            kept.append(contour)
    return Part(kept) if len(kept) == 2 else None


def _has_xiao(node: Node) -> bool:
    """Whether `node` contains 小 or 𡭔 anywhere in its tree."""
    if node in ("小", "𡭔"):
        return True
    if not isinstance(node, tuple) or len(node) < 2:
        return False
    return any(_has_xiao(child) for child in node[1:])


def _xiao_enclosure_inner(op: str, box: Box) -> Box | None:
    """Approximate inner sub-box of an enclosure operator for whole-glyph 小/𡭔 checking."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    if op == "⿴":
        return (x0 + 0.15 * w, y0 + 0.15 * h, x1 - 0.15 * w, y1 - 0.15 * h)
    if op == "⿵":
        return (x0 + 0.15 * w, y0, x1 - 0.15 * w, y1 - 0.15 * h)
    if op == "⿶":
        return (x0 + 0.15 * w, y0 + 0.15 * h, x1 - 0.15 * w, y1)
    if op == "⿷":
        return (x0 + 0.15 * w, y0 + 0.15 * h, x1, y1 - 0.15 * h)
    if op == "⿸":
        return (x0 + 0.18 * w, y0, x1, y1 - 0.18 * h)
    if op == "⿹":
        return (x0, y0, x1 - 0.18 * w, y1 - 0.18 * h)
    if op == "⿺":
        return (x0 + 0.18 * w, y0 + 0.18 * h, x1, y1)
    if op == "⿼":
        return (x0, y0 + 0.15 * h, x1 - 0.15 * w, y1 - 0.15 * h)
    if op == "⿽":
        return (x0, y0 + 0.18 * h, x1 - 0.18 * w, y1)
    return None


def _xiao_hook(part: Part, box: Box) -> float | None:
    """Leftward hook protrusion at the bottom of the center vertical stroke of 小/𡭔 in `box`,
    as a share of the ink width. Traces the center stem downward and stops before any horizontal
    crossbar (such as 冋's top bar in 尙)."""
    if not part.contours or box[2] <= box[0] or box[3] <= box[1]:
        return None
    mask = fill(_rings(part.contours, [c.light for c in part.contours], steps=6), ER_RASTER, box).astype(bool)
    ys, xs = np.nonzero(mask)
    if not len(ys):
        return None
    ink = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    rows, cols = ink.shape
    if rows < 4 or cols < 4:
        return None
    row_at = np.linspace(0, rows - 1, ER_SIZE).astype(int)
    col_at = np.linspace(0, cols - 1, ER_SIZE).astype(int)
    grid = ink[np.ix_(row_at, col_at)]

    def runs_in(r: int) -> list[tuple[int, int]]:
        out: list[tuple[int, int]] = []
        c = 0
        while c < ER_SIZE:
            if not grid[r, c]:
                c += 1
                continue
            start = c
            while c < ER_SIZE and grid[r, c]:
                c += 1
            out.append((start, c - 1))
        return out

    seed: tuple[int, tuple[int, int]] | None = None
    for r in range(int(0.35 * ER_SIZE)):
        cands = [
            run for run in runs_in(r)
            if 0.32 * ER_SIZE <= (run[0] + run[1]) / 2 <= 0.68 * ER_SIZE
            and (run[1] - run[0]) <= 0.35 * ER_SIZE
        ]
        if cands:
            cands.sort(key=lambda run: abs((run[0] + run[1]) / 2 - ER_SIZE / 2))
            seed = (r, cands[0])
            break
    if seed is None:
        return None
    r0, cur = seed
    traced: list[tuple[int, int, int]] = [(r0, cur[0], cur[1])]
    for r in range(r0 + 1, ER_SIZE):
        ov = [run for run in runs_in(r) if run[1] >= cur[0] - 1 and run[0] <= cur[1] + 1]
        if not ov:
            break
        cur = (min(x[0] for x in ov), max(x[1] for x in ov))
        traced.append((r, cur[0], cur[1]))
    if len(traced) < int(0.30 * ER_SIZE):
        return None
    n = len(traced)
    shaft = traced[int(0.15 * n):max(int(0.15 * n) + 1, int(0.50 * n))]
    shaft_l = float(np.median([x[1] for x in shaft]))
    shaft_r = float(np.median([x[2] for x in shaft]))
    max_ext = 0.0
    for _, rl, rr in traced[int(0.45 * n):]:
        if rr - shaft_r > 0.12 * ER_SIZE:
            break
        ext = (shaft_l - rl) / ER_SIZE
        if ext > max_ext:
            max_ext = ext
    return max_ext


def _has_top_er(node: Node) -> bool:
    """Whether a linear node holds a 儿 at a split whose box is reliable: its own topmost (or
    leftmost) path, or the topmost path of a compound operand beside or below it."""
    if node == "儿":
        return True
    if not isinstance(node, tuple) or node[0] not in AXIS or len(node) < 2:
        return False
    return _has_top_er(node[1]) or any(
        isinstance(child, tuple) and _has_top_er(child) for child in node[2:])


def _er_foot(part: Part, box: Box) -> float | None:
    """The width across the foot of the rightmost top stroke in `part`'s `box`, as a share of its
    ink width. 儿 turns its right stroke into a horizontal foot; 八 and 谷-top 八 taper to a point."""
    if not part.contours or box[2] <= box[0] or box[3] <= box[1]:
        return None
    mask = fill(_rings(part.contours, [c.light for c in part.contours], steps=6), ER_RASTER, box).astype(bool)
    ys, xs = np.nonzero(mask)
    if not len(ys):
        return None
    ink = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    rows, cols = ink.shape
    if rows < 2 or cols < 2:
        return None
    row_at = np.linspace(0, rows - 1, ER_SIZE).astype(int)
    col_at = np.linspace(0, cols - 1, ER_SIZE).astype(int)
    grid = ink[np.ix_(row_at, col_at)]
    seen = np.zeros_like(grid, dtype=bool)
    components = []
    for y in range(ER_SIZE):
        for x in range(ER_SIZE):
            if not grid[y, x] or seen[y, x]:
                continue
            stack = [(y, x)]
            seen[y, x] = True
            cells = []
            while stack:
                cy, cx = stack.pop()
                cells.append((cy, cx))
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < ER_SIZE and 0 <= nx < ER_SIZE and grid[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
            components.append(cells)
    if not components:
        return None
    top = min(y for cells in components for y, _ in cells)
    band = max(2, int(ER_TOP * ER_SIZE))
    top_components = [cells for cells in components if min(y for y, _ in cells) <= top + band]
    right = max(top_components, key=lambda cells: np.mean([x for _, x in cells]))
    bottom = max(y for y, _ in right)
    top_y = min(y for y, _ in right)
    height = bottom - top_y + 1
    widths = {}
    for y, x in right:
        widths.setdefault(y, []).append(x)
    n = max(1, round(ER_FOOT * height))
    foot = np.mean([max(widths[y]) - min(widths[y]) + 1 if y in widths else 0
                    for y in range(bottom - n + 1, bottom + 1)])
    return float(foot) / ER_SIZE


def _er_curved(part: Part, box: Box) -> bool | None:
    """Whether the rightmost contour whose center falls inside `box` contains any curve command
    (`qCurveTo` or `curveTo`), as opposed to a sharp pure-polygon L-corner (e.g. Plangothic's 𱦎).
    Returns None when no contour center falls inside `box`."""
    if not part.contours or box[2] <= box[0] or box[3] <= box[1]:
        return None
    right = None
    right_cx = -math.inf
    for contour in part.contours:
        if len(contour.light) < 3:
            continue
        if not any(op in ("lineTo", "qCurveTo", "curveTo") for op, _, _ in contour.ops):
            continue
        x0, y0, x1, y1 = contour.box
        if not (x1 > x0 and y1 > y0):
            continue
        cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
        if cx < box[0] or cx > box[2] or cy < box[1] or cy > box[3]:
            continue
        if cx > right_cx:
            right, right_cx = contour, cx
    if right is None:
        return None
    return any(op in ("qCurveTo", "curveTo") for op, _, _ in right.ops)


def _aspect_of(part: Part) -> float:
    """A part's width over its height."""
    box = part.box
    return max(box[2] - box[0], 1) / max(box[3] - box[1], 1)


def _stroke_sign(part: Part) -> tuple:
    """What tells one cut piece from another: the box of each of its outlines."""
    return tuple(tuple(round(float(v), 1) for v in c.box) for c in part.contours)


#: The most drawings `_stroke_drawing` keeps: an export weighs hundreds of thousands of pieces.
STROKE_DRAWINGS = 8192
_stroke_drawings: OrderedDict[tuple[int, int], tuple[weakref.ref[Part], stroke_check.Drawing]] = OrderedDict()


def _stroke_drawing(part: Part, key: int) -> stroke_check.Drawing:
    """A part drawn in a frame of the aspect `key` names, the latest `STROKE_DRAWINGS` kept as
    long as their parts are. A part held here would hold its whole font, which its outlines read their
    heavy points from, and another part can take the id of one that is gone."""
    at = id(part), key
    found = _stroke_drawings.get(at)
    if found is not None and found[0]() is part:
        _stroke_drawings.move_to_end(at)
        return found[1]

    def forget(gone: weakref.ref) -> None:
        if (kept := _stroke_drawings.get(at)) is not None and kept[0] is gone:
            del _stroke_drawings[at]

    rings = _rings(part.contours, [c.light for c in part.contours], steps=2)
    drawing = stroke_check.Drawing(stroke_check.framed(rings, part.box, stroke_check.keyed_aspect(key), fill))
    _stroke_drawings[at] = (weakref.ref(part, forget), drawing)
    _stroke_drawings.move_to_end(at)
    if len(_stroke_drawings) > STROKE_DRAWINGS:
        _stroke_drawings.popitem(last=False)
    return drawing


def _extra_bar(part: Part, mask: np.ndarray, references: list[np.ndarray]) -> bool:
    """A detached four-point horizontal spanning half the part, with over a quarter of its ink
    unsupported by every expanded reference. Counters contain no ink and are ignored."""
    width, height = part.box[2] - part.box[0], part.box[3] - part.box[1]
    for contour in part.contours:
        points = contour.light
        if len(points) != 4 or np.ptp(points[:, 0]) < .5 * width or np.ptp(points[:, 1]) > .15 * height:
            continue
        bar = fill(_rings([contour], [points], steps=2), mask.shape[0], part.box) & mask
        if not bar.any() or not references:
            continue
        others = [c for c in part.contours if c is not contour]
        rest = fill(_rings(others, [c.light for c in others], steps=2), mask.shape[0], part.box) & mask
        if (_grown_mask(bar, 1) & rest).any():
            continue
        if all((bar & ~ref).sum() > .25 * bar.sum() for ref in references):
            return True
    return False


def _shape(part: Part, size: int = 40) -> np.ndarray:
    """A part's ink stretched to fill a size × size square, thickened by a pixel so that a narrowed
    copy of a stroke still meets the stroke it copies."""
    mask = fill(_rings(part.contours, [c.light for c in part.contours], steps=2), size, part.box)
    grown = mask.copy()
    grown[1:] |= mask[:-1]
    grown[:-1] |= mask[1:]
    grown[:, 1:] |= grown[:, :-1].copy()
    grown[:, :-1] |= grown[:, 1:].copy()
    return grown


def stems(mask: np.ndarray, unit: float) -> tuple[float, float]:
    """The usual stroke width in a mask, in font units (`unit` per pixel): across x (the stems that
    run along y) and across y. Each is the most common length of the short ink runs along rows or
    columns, refined by its neighbours; long runs are strokes seen lengthwise."""
    out = []
    for lines in (mask, mask.T):
        edges = np.diff(np.pad(lines.astype(np.int8), ((0, 0), (1, 1))), axis=1)
        lengths = (np.nonzero(edges == -1)[1] - np.nonzero(edges == 1)[1])
        lengths = lengths[(lengths >= 2) & (lengths <= 40)]
        if not len(lengths):
            out.append(float("nan"))
            continue
        counts = np.bincount(lengths)
        mode = int(np.argmax(counts))
        near = np.arange(max(mode - 2, 0), min(mode + 3, len(counts)))
        out.append(float((near * counts[near]).sum() / counts[near].sum()) * unit)
    return out[0], out[1]
