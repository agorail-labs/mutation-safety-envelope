# Change notes — timestamp constraint comparator requires an offset (2026-12-06)

Prepared from public main `1fea3376137dfcd3ea86f8765bbce7740806aff3`
(2026-11-14). Not pushed.

One correction in `src/core/validate.ts`: the timestamp case of
`compareComparableValues` now applies `isIsoDateTime` — the same
form gate the wire timestamps (`evaluatedAt`, `finalizedAt`,
`validUntil`, `settledAt`) already carry — to both the effect
value and the constraint bound before parsing. A bound or value
with no zone offset, or a date alone, is refused (the comparison
returns null, and a null comparison makes the constraint violated:
fail closed, as an unparseable value already was).

Before this change the comparator used bare `Date.parse`, which
accepts both forms core rejects elsewhere: an offset-free value is
read as local time (so the constraint's meaning depended on the
machine's time zone), and a date-only string is read as UTC
midnight.

Cases added: `test/timestamp-comparator-offset.test.ts` (7 tests:
cross-offset equality and ordering preserved; no-offset bound
refused; no-offset value refused; date-only bound and value
refused; both refusals make the constraint violated; a well-formed
offset bound still decides both ways). On the pre-correction code
4 of the 7 fail; on this tree all 7 pass.

No existing result changes: the full suite is 332/332 on this
tree (325 pre-existing tests, all passing unchanged, plus the 7
new ones), against 325/325 on the unmodified main.
