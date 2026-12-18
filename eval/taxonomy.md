# Error-pattern taxonomy

Codes used to hand-label buggy attempts for the evaluation. Drafted on
Dec 18, 2026 from the task statements and the 10 buggy programs per question
marked `taxonomy` in `sample.csv`. None of the programs marked `label` were
read while writing it.

## Labeling rules

- One primary code per program.
- If a program has more than one mistake, label the one the student would have
  to fix first: a crash on ordinary input beats a logic error, and a logic
  error beats an edge case such as the empty list or `k = 0`.
- Use `other` when the mistake is clear but no code fits, and describe it in
  the note. If three or more `other` notes describe the same thing, add a code
  here and relabel those programs. That is only allowed before any grouping
  output exists.
- Use `unsure` when the mistake is still unclear after about two minutes.
- Don't run anything while labeling. Refactory's repair diff is a hint, not
  ground truth: repairs are not always minimal.
- Using `sort` or `sorted` in question 5 is banned by the task but is not a
  label. It is tracked as a separate static signal.

## Question 3: Duplicate elimination (`remove_extras`)

Keep the first occurrence of each element, in the original order.

| Code | Pattern | What it looks like |
| --- | --- | --- |
| `crash` | Crashes on ordinary input | `append[x]` instead of `append(x)`, undefined names, `int + list`; fails before any logic runs |
| `empty-input` | Fails only on `[]` | Starts from `lst[0]` or similar without checking for an empty list; otherwise right |
| `order-lost` | Right elements, wrong order | `list(set(lst))`, sorting, or a dict/set that doesn't keep insertion order |
| `keeps-last` | Keeps the last occurrence instead of the first | Tests `lst[i] not in lst[i+1:]`, or walks from the back |
| `drops-all-repeats` | Removes every copy of a repeated element | Keeps only elements with `count(x) == 1` |
| `partial-dedup` | Removes only some duplicates | Compares against the first element only, removes adjacent duplicates only, or removes one extra copy |
| `mutate-while-iterating` | Removes from the list it is looping over | `lst.remove(...)` inside `for x in lst`, so elements get skipped |
| `lost-result` | Computes the answer but doesn't return it | Returns the wrong variable, an empty accumulator, `None`, or prints instead of returning |
| `other` | Clear mistake that fits no code above | Describe it in the note |

## Question 5: Top-K (`top_k`)

Return the `k` largest values, duplicates included, in descending order,
without `sort` or `sorted`.

| Code | Pattern | What it looks like |
| --- | --- | --- |
| `crash` | Crashes on ordinary input | Undefined names (`oldest`, `new_lst`), `pop[0]`, calling a helper that doesn't exist |
| `off-by-one-k` | Returns one value too many or too few | `while k >= 0`, `range(k + 1)`, or wrong on `k = 0` only |
| `ignores-k` | Result length doesn't depend on `k` | Hardcoded slice such as `lst[:4]`, or returns the whole list |
| `duplicates` | Mishandles repeated values | Removes every copy of the maximum, skips values already taken, or uses a set |
| `max-search` | The search for the largest value is wrong | Indexes by value (`lst[n]` for `n in lst`), updates the wrong variable, compares wrongly |
| `order` | Right values, wrong order | Ascending order, or the original order of the input |
| `no-termination` | Loop or recursion never ends | Loop counter never changes, condition never becomes false |
| `lost-result` | Computes the answer but doesn't return it | Discards a recursive call's result, returns from the emptied input list |
| `other` | Clear mistake that fits no code above | Describe it in the note |

## Question 3 cause codes (added Dec 18, after the first engine run)

`crash` and `order-lost` describe what a program does, not what the student
got wrong. The first engine run on question 3 showed that they hide different
mistakes: the 58-attempt group whose 10 labeled members are all `crash` mixes
students who add an integer to a list with students who keep the `None` that
`append()` returns. `causes.csv` recodes the 50 question 3 labels by cause.

These codes were written after the question 3 groups and the engine's splits
had been seen, so results on them are always reported next to results on the
original labels, never instead of them. They were assigned from the labeling
notes, which were written blind, by these rules:

- Codes that already name a cause stay: `keeps-last`, `lost-result`,
  `partial-dedup`, `mutate-while-iterating`, `other`.
- A `crash` or `order-lost` program gets the cause its note describes. If that
  cause already has a code, that code is used: a crash from deleting inside an
  index loop becomes `mutate-while-iterating`.
- A cause that only one program has, and that the table above doesn't name as
  an example, goes to `other`.

| Code | Cause | Replaces |
| --- | --- | --- |
| `undefined-name` | Uses a name that was never assigned: a typo, `==` for `=`, use before assignment | `crash` |
| `element-as-list` | Treats one element as a list: `result += x`, `list(x)`, `extend(x)`, `for j in x` | `crash` |
| `mutator-result` | Keeps the `None` that `append()` or `remove()` returns | `crash` |
| `method-syntax` | Names a method without calling it, or calls it wrongly: `new.copy`, `lst.reverse`, `append.item` | `crash`, `order-lost` |
| `wrong-iterable` | Loops over the wrong object: `for i in list`, `for i in len(lst)` | `crash` |
| `bad-accumulator` | Starts the result as an element or a tuple instead of a list | `crash` |
| `order-set` | Goes through a set, which loses the original order | `order-lost` |
| `order-sorted` | Sorts the list, which loses the original order | `order-lost` |

## Question 5 cause codes (added Dec 18, before the full engine run)

The same rules as question 3, applied to the question 5 codes that describe
what a program does: `crash` and `no-termination`. Every other code already
names a cause and stays. These were written after the baseline and
random-only runs existed, but from the labeling notes alone, without looking
at which group any labeled program landed in.

- `method-syntax` stays a code with one program because the table above names
  its example (`pop[0]`); a crash from slicing the `None` that `reverse()`
  returns, and an `IndexError` only when `k` equals the list length, go to
  `other`.
- A hang whose note traces it to the search range skipping the last element
  becomes `max-search`.

| Code | Cause | Replaces |
| --- | --- | --- |
| `undefined-name` | Uses a name that was never assigned | `crash` |
| `element-as-list` | Treats one element as a list: `x += y` with an integer, `i[1]` | `crash` |
| `method-syntax` | Calls a method with square brackets: `append[x]`, `pop[0]` | `crash` |
| `loop-never-stops` | The loop's exit never comes: the counter never moves, nothing is removed, or the condition is always true. It hangs, or crashes once `max()` empties the list | `crash`, `no-termination` |
