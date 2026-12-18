from diagnoscope.banned import banned_lines

NAMES = ("sort", "sorted")


def test_finds_the_builtin_and_the_method():
    source = "def top_k(lst, k):\n    lst.sort()\n    return sorted(lst)[::-1][:k]\n"
    assert banned_lines(source, NAMES) == [2, 3]


def test_finds_a_reference_that_is_not_called():
    assert banned_lines("f = sorted\n", NAMES) == [1]


def test_ignores_names_the_program_binds():
    variable = "def top_k(lst, k):\n    sorted = []\n    return sorted[:k]\n"
    helper = "def top_k(lst, k):\n    def sort(xs):\n        return xs\n    return sort(lst)[:k]\n"
    argument = "def top_k(sort, k):\n    return sort[:k]\n"
    assert banned_lines(variable, NAMES) == []
    assert banned_lines(helper, NAMES) == []
    assert banned_lines(argument, NAMES) == []


def test_ignores_comments_and_strings():
    assert banned_lines("# not sorted yet\nx = 'sort'\n", NAMES) == []


def test_unparsable_code_has_no_banned_lines():
    assert banned_lines("def top_k(lst, k)\n    return sorted(lst)\n", NAMES) == []
