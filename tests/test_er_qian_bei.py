"""Regression tests for clearance in ⿱⿰{二,三,工,土}{欠,攵}{貝,心,皿} stacks across all six faces."""

from han_compose import compose as C

CASES = ("⿱⿰二欠貝", "⿱⿰三欠貝", "⿱⿰工欠貝", "⿱⿰土欠貝", "⿱⿰二攵貝", "⿱⿰二欠心", "⿱⿰二欠皿")


def test_bar_foot_stack_clearances_across_all_six_faces() -> None:
    for style in ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing"):
        font = C.Font.of(style)
        c = C.Composer(font, C.drawn_sequences(style))
        for seq in CASES:
            parts = c.compose(seq)
            assert len(parts) in (2, 3), f"{style} {seq}: unexpected part count {len(parts)}"
            if len(parts) == 3:
                left, right = parts[0], parts[1]
                h_gap = right.target[0] - left.target[2]
                assert h_gap >= 20.0, f"{style} {seq}: horizontal collision/tight gap {h_gap:.1f}"
            top_y0 = min(p.target[1] for p in parts[:-1])
            bot_y1 = parts[-1].target[3]
            v_gap = top_y0 - bot_y1
            assert v_gap >= 20.0, f"{style} {seq}: vertical collision/tight gap {v_gap:.1f}"
