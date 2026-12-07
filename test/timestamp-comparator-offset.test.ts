import { describe, it, expect } from "vitest";
import {
  evaluateAcceptanceConstraints,
  compareComparableValues,
} from "../src/core/validate";
import type {
  MutationQuote,
  CommittingUnit,
  AcceptanceConstraint,
  ComparableValue,
} from "../src/core/types";

// Timestamp constraint comparator — the offset gate (2026-12-06).
//
// Wire timestamps (evaluatedAt, finalizedAt, validUntil, settledAt)
// must carry a zone offset under isIsoDateTime. The timestamp
// constraint comparator previously used bare Date.parse, which
// accepts an offset-free value (reading it as LOCAL time) and a
// date-only string — so a constraint bound core would reject as a
// wire time could decide a constraint, with a meaning that depended
// on the machine's time zone. The comparator now applies the same
// gate: no offset, or a date alone, is refused (comparison null →
// the constraint is violated, fail closed).

const ts = (value: string): ComparableValue => ({ type: "timestamp", value });

function unit(unitRef: string, effects: CommittingUnit["effects"] = []): CommittingUnit {
  return {
    unitRef,
    unitLocator: { scopeRef: "test:scope", unitKey: unitRef },
    transition: { operation: "TEST" },
    effects,
  };
}

function quoteWith(effectValue: ComparableValue): MutationQuote {
  return {
    quoteId: "q1",
    target: { orderId: "order_1" },
    units: [unit("unit_a", [{ effectId: "eff_1", type: "x:test", value: effectValue, guarantee: { mode: "EXACT" } }])],
    admissionRelations: [],
  };
}

describe("compareComparableValues — timestamp offset gate", () => {
  it("still compares two offset-carrying timestamps as instants, across offsets", () => {
    expect(compareComparableValues(ts("2026-06-01T12:00:00Z"), ts("2026-06-01T14:00:00+02:00"))).toBe(0);
    expect(compareComparableValues(ts("2026-06-01T12:00:00Z"), ts("2026-06-01T12:00:01Z"))).toBe(-1);
    expect(compareComparableValues(ts("2026-06-01T12:00:00.500Z"), ts("2026-06-01T12:00:00Z"))).toBe(1);
  });

  it("refuses a bound with no zone offset", () => {
    expect(compareComparableValues(ts("2026-06-01T12:00:00Z"), ts("2026-06-01T12:00:00"))).toBeNull();
  });

  it("refuses a value with no zone offset", () => {
    expect(compareComparableValues(ts("2026-06-01T12:00:00"), ts("2026-06-01T12:00:00Z"))).toBeNull();
  });

  it("refuses a date-only bound and a date-only value", () => {
    expect(compareComparableValues(ts("2026-06-01T12:00:00Z"), ts("2026-06-01"))).toBeNull();
    expect(compareComparableValues(ts("2026-06-01"), ts("2026-06-01T12:00:00Z"))).toBeNull();
  });

  it("a constraint whose bound has no offset is violated (fail closed), even when the local-time reading would satisfy it", () => {
    const constraints: AcceptanceConstraint[] = [
      { effectId: "eff_1", operator: "<=", value: ts("2026-06-01T12:00:00") },
    ];
    expect(evaluateAcceptanceConstraints(quoteWith(ts("2026-06-01T11:00:00Z")), constraints)).toHaveLength(1);
  });

  it("a constraint whose bound is a date alone is violated (fail closed)", () => {
    const constraints: AcceptanceConstraint[] = [
      { effectId: "eff_1", operator: "<=", value: ts("2026-06-02") },
    ];
    expect(evaluateAcceptanceConstraints(quoteWith(ts("2026-06-01T11:00:00Z")), constraints)).toHaveLength(1);
  });

  it("a well-formed offset bound still decides the constraint both ways", () => {
    const ok: AcceptanceConstraint[] = [
      { effectId: "eff_1", operator: "<=", value: ts("2026-06-01T13:00:00+01:00") },
    ];
    expect(evaluateAcceptanceConstraints(quoteWith(ts("2026-06-01T11:00:00Z")), ok)).toEqual([]);
    const violated: AcceptanceConstraint[] = [
      { effectId: "eff_1", operator: "<=", value: ts("2026-06-01T10:00:00Z") },
    ];
    expect(evaluateAcceptanceConstraints(quoteWith(ts("2026-06-01T11:00:00Z")), violated)).toHaveLength(1);
  });
});
