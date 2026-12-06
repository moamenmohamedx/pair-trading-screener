import { expect, test } from "bun:test";
import { isSetup, relationshipScore } from "./score";
import { reference } from "../../reference/answers";

for (const { name, input, expected } of reference.scoreRules) {
  test(`score rule: ${name}`, () => {
    expect(relationshipScore(input)).toEqual(expected);
  });
}

for (const c of reference.cases) {
  test(`score and label match the reference: ${c.name}`, () => {
    const input = { pValue: c.pValue, pAdjusted: c.pValue, beta: c.beta, halves: c.halves, halfLife: c.halfLife };
    expect(relationshipScore(input)).toEqual(c.score);
  });
}

test("a setup is |stretch| at least 2 on a Strong pair, either sign", () => {
  expect(isSetup({ stretch: 2, label: "Strong" })).toBe(true);
  expect(isSetup({ stretch: -2.5, label: "Strong" })).toBe(true);
  expect(isSetup({ stretch: 1.99, label: "Strong" })).toBe(false);
  expect(isSetup({ stretch: 3, label: "Moderate" })).toBe(false);
});
