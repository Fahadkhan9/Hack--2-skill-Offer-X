import { describe, expect, it } from "vitest";
import { allowedNextStatuses, canReview, canTransition, isExpired } from "@/server/domain/offer-status";

describe("offer lifecycle state machine", () => {
  it("lets the candidate accept or decline an open offer", () => {
    expect(allowedNextStatuses("OFFERED", "CANDIDATE").sort()).toEqual(["ACCEPTED", "DECLINED"]);
  });

  it("lets the organization withdraw or confirm joining", () => {
    expect(allowedNextStatuses("OFFERED", "HR")).toEqual(["WITHDRAWN"]);
    expect(allowedNextStatuses("ACCEPTED", "COMPANY_ADMIN").sort()).toEqual(["JOINED", "WITHDRAWN"]);
  });

  it("does not let a candidate mark themselves as joined", () => {
    expect(canTransition("ACCEPTED", "JOINED", "CANDIDATE", "VERIFIED")).toBe(false);
  });

  it("treats terminal states as final", () => {
    for (const status of ["DECLINED", "WITHDRAWN", "JOINED"] as const) {
      expect(allowedNextStatuses(status, "CANDIDATE")).toEqual([]);
      expect(allowedNextStatuses(status, "HR")).toEqual([]);
    }
  });

  it("freezes rejected and expired offers", () => {
    expect(canTransition("OFFERED", "ACCEPTED", "CANDIDATE", "REJECTED")).toBe(false);
    expect(canTransition("OFFERED", "ACCEPTED", "CANDIDATE", "EXPIRED")).toBe(false);
    expect(canTransition("OFFERED", "ACCEPTED", "CANDIDATE", "PENDING_VERIFICATION")).toBe(true);
  });

  it("gives admins and coordinators no lifecycle powers", () => {
    expect(allowedNextStatuses("OFFERED", "ADMIN")).toEqual([]);
    expect(allowedNextStatuses("OFFERED", "COORDINATOR")).toEqual([]);
  });

  it("only allows reviewing pending offers", () => {
    expect(canReview("PENDING_VERIFICATION")).toBe(true);
    expect(canReview("VERIFIED")).toBe(false);
    expect(canReview("REJECTED")).toBe(false);
  });
});

describe("offer expiry", () => {
  const now = new Date("2026-11-29T00:00:00Z");
  const past = new Date("2026-11-01T00:00:00Z");
  const future = new Date("2026-12-31T00:00:00Z");

  it("expires an unanswered offer after its deadline", () => {
    expect(isExpired({ validUntil: past, status: "OFFERED", verificationStatus: "VERIFIED" }, now)).toBe(true);
  });

  it("does not expire before the deadline or without one", () => {
    expect(isExpired({ validUntil: future, status: "OFFERED", verificationStatus: "VERIFIED" }, now)).toBe(false);
    expect(isExpired({ validUntil: null, status: "OFFERED", verificationStatus: "VERIFIED" }, now)).toBe(false);
  });

  it("never expires accepted offers or already-closed verifications", () => {
    expect(isExpired({ validUntil: past, status: "ACCEPTED", verificationStatus: "VERIFIED" }, now)).toBe(false);
    expect(isExpired({ validUntil: past, status: "OFFERED", verificationStatus: "REJECTED" }, now)).toBe(false);
  });
});
