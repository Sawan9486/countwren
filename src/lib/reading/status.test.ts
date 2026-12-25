import { expect, test } from "vitest";
import { documentStatus } from "../db/schema";
import { before, canMove } from "./status";

test("only the moves in the plan are possible", () => {
  const all = documentStatus.enumValues;
  const moves = all.flatMap((from) =>
    all.filter((to) => canMove(from, to)).map((to) => `${from} > ${to}`),
  );
  expect(moves).toEqual([
    "uploaded > extracting",
    "extracting > failed",
    "extracting > needs_review",
    "failed > extracting",
    "failed > needs_review",
    "needs_review > ready",
    "needs_review > rejected",
    "ready > needs_review",
    "ready > exported",
    "exported > needs_review",
    "rejected > needs_review",
  ]);
  expect(before("extracting")).toEqual(["uploaded", "failed"]);
});
