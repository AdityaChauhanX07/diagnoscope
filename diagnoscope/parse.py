import ast

# The longest original test call is about 100 characters. Anything far beyond
# that is either a mistake or an attempt to blow up the parser.
MAX_CALL_LENGTH = 2000


class CallError(ValueError):
    pass


def parse_call(src: str, allowed) -> tuple[str, list]:
    """Parse `f(a, b)` where f is in `allowed` and every argument is a literal.

    Candidate inputs come from an LLM, so this is the only way their text is
    ever turned into values: no eval, no names, no operators, no comprehensions.
    """
    text = src.strip()
    if len(text) > MAX_CALL_LENGTH:
        raise CallError(f"call is {len(text)} characters long")
    try:
        node = ast.parse(text, mode="eval").body
    except (SyntaxError, RecursionError) as exc:
        raise CallError(f"does not parse: {exc}") from None

    if not (isinstance(node, ast.Call) and isinstance(node.func, ast.Name)):
        raise CallError("not a plain function call")
    if node.func.id not in allowed:
        raise CallError(f"calls {node.func.id}, expected one of {sorted(allowed)}")
    if node.keywords:
        raise CallError("keyword arguments are not allowed")

    try:
        args = [ast.literal_eval(a) for a in node.args]
    except (ValueError, TypeError, RecursionError):
        # TypeError covers things like {[1]}: a literal that can't be built
        raise CallError("arguments must be plain literals") from None
    return node.func.id, args


def format_call(name: str, args) -> str:
    # Canonical text for a call, so [10,3] and [10, 3] count as the same test.
    return f"{name}({', '.join(repr(a) for a in args)})"
