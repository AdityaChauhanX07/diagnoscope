import pytest

from diagnoscope.parse import CallError, format_call, parse_call

ALLOWED = {"remove_extras"}


@pytest.mark.parametrize(
    "src, args",
    [
        ("remove_extras([1, 1, 2])", [[1, 1, 2]]),
        ("  remove_extras([])\n", [[]]),
        ("remove_extras([-3, 0, 7])", [[-3, 0, 7]]),
        ("remove_extras((1, 'a'), 2)", [(1, "a"), 2]),
    ],
)
def test_accepts_literal_calls(src, args):
    assert parse_call(src, ALLOWED) == ("remove_extras", args)


@pytest.mark.parametrize(
    "src",
    [
        "__import__('os').system('id')",
        "remove_extras(__import__('os'))",
        "remove_extras(open('/etc/passwd').read())",
        "remove_extras([1] * 10**8)",
        "remove_extras([x for x in range(5)])",
        "remove_extras(lst=[1, 2])",
        "remove_extras(*[[1, 2]])",
        "remove_extras(remove_extras([1]))",
        "os.remove_extras([1])",
        "top_k([1, 2], 1)",
        "remove_extras([1]); print(1)",
        "remove_extras(lambda: 0)",
        "remove_extras({[1]})",
        "remove_extras(" + "[" * 500 + "]" * 500 + ")",
        "remove_extras([" + "1, " * 2000 + "])",
        "remove_extras",
        "",
    ],
)
def test_rejects_everything_else(src):
    with pytest.raises(CallError):
        parse_call(src, ALLOWED)


def test_format_call_round_trips():
    src = format_call("remove_extras", [[10, 3]])
    assert src == "remove_extras([10, 3])"
    assert parse_call(src, ALLOWED) == ("remove_extras", [[10, 3]])
