test('adds', () => {
  expect(1 + 1).toBe(2);
});

test.each([
  [1, 2],
  [2, 3],
])('adds one to %i', (given, wanted) => {
  expect(given + 1).toBe(wanted);
});
