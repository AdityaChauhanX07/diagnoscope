"""Built-ins a task forbids, found by reading the code rather than running it.

Question 5 says "you are not allowed to use sort and sorted", but also "you may
use any sorting algorithm you wish", so a student's own helper called sort is
fine. A name only counts when the program never binds it itself.
"""

import ast

BANNED = {5: ("sort", "sorted")}


def _bound(tree: ast.AST) -> set[str]:
    names = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and not isinstance(node.ctx, ast.Load):
            names.add(node.id)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names.add(node.name)
        elif isinstance(node, ast.arg):
            names.add(node.arg)
        elif isinstance(node, ast.alias):
            names.add((node.asname or node.name).split(".")[0])
    return names


def banned_lines(source: str, names: tuple[str, ...]) -> list[int]:
    """Line numbers that reach one of `names` as a built-in or a method."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return []
    own = _bound(tree)
    lines = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Attribute) and node.attr in names:
            lines.add(node.lineno)
        elif isinstance(node, ast.Name) and node.id in names and node.id not in own:
            lines.add(node.lineno)
    return sorted(lines)
