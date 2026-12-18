export const paths = {
  mistakes: (q: number) => `/q/${q}`,
  mistake: (q: number, group: number) => `/q/${q}/mistakes/${group}`,
  check: (q: number) => `/q/${q}/check`,
  evidence: (q: number) => `/q/${q}/evidence`,
  test: (q: number, round: number) => `/q/${q}/evidence/tests/${round}`,
  compare: (q: number) => `/q/${q}/evidence/compare`,
  accuracy: (q: number) => `/q/${q}/evidence/accuracy`,
};
