from han_compose import compose


def test_shared_counts_components_of_the_hosts_neighbours_once_each() -> None:
    # ⿳士冖一 beside the 王 of 瑴 holds both 士 and 冖.
    assert compose._leaves(("⿳", "士", "冖", "一")) == ["士", "冖", "一"]
    assert compose._shared(["士", "冖"], ["士", "冖", "一"]) == 1.0
    # A component in more than one neighbour fills only one place in the part's own list.
    assert compose._shared(["口", "口"], ["口"]) == 0.5
    assert compose._shared(["士", "冖"], ["士", "冖", "一", "木"]) == 1.0
    assert compose._shared(["口"], ["儿"]) == 0.0
